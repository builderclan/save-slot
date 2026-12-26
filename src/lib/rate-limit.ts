import { createHash } from "node:crypto";
import { withDbRetry } from "@/lib/db";
import { authRateLimits } from "@/db/schema";
import { eq, lt, or, and, isNotNull, isNull, sql } from "drizzle-orm";

export interface RateLimitPolicy {
  maxAttempts: number;
  windowMs: number;
  cooldownMs: number;
}

export const MAX_FAILED_ATTEMPTS = 5;
export const COOLDOWN_DURATION_MS = 5 * 60 * 1000; // 5 minutes
export const WINDOW_DURATION_MS = 15 * 60 * 1000; // 15 minutes rolling window

export const LOGIN_PAIR_POLICY: RateLimitPolicy = {
  maxAttempts: MAX_FAILED_ATTEMPTS,
  windowMs: WINDOW_DURATION_MS,
  cooldownMs: COOLDOWN_DURATION_MS,
};

export const LOGIN_IP_POLICY: RateLimitPolicy = {
  maxAttempts: 25,
  windowMs: WINDOW_DURATION_MS,
  cooldownMs: COOLDOWN_DURATION_MS,
};

export const RESET_IP_POLICY: RateLimitPolicy = {
  maxAttempts: 10,
  windowMs: 15 * 60 * 1000,
  cooldownMs: 15 * 60 * 1000,
};

export const RESET_EMAIL_POLICY: RateLimitPolicy = {
  maxAttempts: 3,
  windowMs: 15 * 60 * 1000,
  cooldownMs: 15 * 60 * 1000,
};

export const VERIFY_IP_POLICY: RateLimitPolicy = {
  maxAttempts: 60,
  windowMs: 60 * 1000,
  cooldownMs: 60 * 1000,
};

const PRUNE_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
const STALE_UNCHECKED_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
let lastPruneAtMs = 0;
let isPruning = false;

// L1 in-memory cache for ultra-low latency on warm serverless instances
interface L1CacheEntry {
  count: number;
  firstFailedAt: number;
  windowMs: number;
  lockedUntil: number | null;
  lastAccessed: number;
}
export const MAX_L1_CACHE_SIZE = 1000;
const l1Cache = new Map<string, L1CacheEntry>();

function normalizeKey(key: string): string {
  if (key.length <= 255) return key;
  const hash = createHash("sha256").update(key).digest("hex");
  return `${key.slice(0, 190)}:${hash}`;
}

function setL1Cache(key: string, entry: L1CacheEntry): void {
  // Prune expired or oldest entries if cache exceeds bound
  if (l1Cache.size >= MAX_L1_CACHE_SIZE) {
    const now = Date.now();
    for (const [k, v] of l1Cache.entries()) {
      const isExpired =
        (!v.lockedUntil && now - v.firstFailedAt > v.windowMs) ||
        (v.lockedUntil !== null && v.lockedUntil < now);
      if (isExpired) {
        l1Cache.delete(k);
      }
    }
    // If still at capacity, evict the oldest accessed entry
    if (l1Cache.size >= MAX_L1_CACHE_SIZE) {
      const oldestKey = l1Cache.keys().next().value;
      if (oldestKey) l1Cache.delete(oldestKey);
    }
  }
  l1Cache.set(key, entry);
}

/**
 * Extracts the client IP from trusted proxy headers.
 * Assumes a single reverse proxy (e.g. Vercel or Nginx) that overwrites `x-real-ip` / `x-forwarded-for`.
 */
export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "127.0.0.1";
}

export function getClientRateLimitKey(request: Request, normalizedEmail: string): string {
  return `${getClientIp(request)}:${normalizedEmail}`;
}

export function clearRateLimitMemoryCacheForTesting(): void {
  l1Cache.clear();
  lastPruneAtMs = 0;
  isPruning = false;
}

export interface RateLimitCheckResult {
  isLocked: boolean;
  remainingSeconds: number;
  remainingMinutes: number;
}

function toLockResult(lockedUntilMs: number, now: number): RateLimitCheckResult {
  const remainingSeconds = Math.ceil((lockedUntilMs - now) / 1000);
  const remainingMinutes = Math.ceil(remainingSeconds / 60);
  return { isLocked: true, remainingSeconds, remainingMinutes };
}

export function pickLongestRateLimit(
  a: RateLimitCheckResult,
  b: RateLimitCheckResult
): RateLimitCheckResult {
  if (a.isLocked && b.isLocked) {
    return a.remainingSeconds >= b.remainingSeconds ? a : b;
  }
  return a.isLocked ? a : b;
}

/**
 * Opportunistically removes expired rows from `auth_rate_limits` at most once per 10 minutes.
 * Only advances `lastPruneAtMs` after the delete succeeds so transient failures retry on later traffic.
 */
export async function pruneExpiredRateLimitsIfDue(nowMs: number = Date.now()): Promise<void> {
  if (isPruning || nowMs - lastPruneAtMs < PRUNE_INTERVAL_MS) return;
  isPruning = true;

  const now = new Date(nowMs);
  const staleBefore = new Date(nowMs - STALE_UNCHECKED_WINDOW_MS);

  try {
    await withDbRetry((client) =>
      client
        .delete(authRateLimits)
        .where(
          or(
            and(isNotNull(authRateLimits.lockedUntil), lt(authRateLimits.lockedUntil, now)),
            and(isNull(authRateLimits.lockedUntil), lt(authRateLimits.firstFailedAt, staleBefore))
          )
        )
    );
    lastPruneAtMs = nowMs;
  } catch (err) {
    console.warn("[rate-limit] Error pruning expired rate limit rows:", err);
  } finally {
    isPruning = false;
  }
}

export async function checkRateLimit(rawKey: string): Promise<RateLimitCheckResult> {
  const key = normalizeKey(rawKey);
  const now = Date.now();

  // 1. Fast path: check L1 cache
  const cached = l1Cache.get(key);
  if (cached?.lockedUntil && cached.lockedUntil > now) {
    cached.lastAccessed = now;
    return toLockResult(cached.lockedUntil, now);
  }

  // 2. Persistent distributed path: check PostgreSQL
  try {
    const [row] = await withDbRetry((client) =>
      client
        .select({
          failedAttempts: authRateLimits.failedAttempts,
          firstFailedAt: authRateLimits.firstFailedAt,
          lockedUntil: authRateLimits.lockedUntil,
        })
        .from(authRateLimits)
        .where(eq(authRateLimits.key, key))
        .limit(1)
    );

    if (row?.lockedUntil) {
      const lockedUntilMs = new Date(row.lockedUntil).getTime();
      if (lockedUntilMs > now) {
        setL1Cache(key, {
          count: row.failedAttempts,
          firstFailedAt: row.firstFailedAt ? new Date(row.firstFailedAt).getTime() : now,
          windowMs: WINDOW_DURATION_MS,
          lockedUntil: lockedUntilMs,
          lastAccessed: now,
        });
        return toLockResult(lockedUntilMs, now);
      }
    }
  } catch (err) {
    console.error("[rate-limit] Error checking persistent rate limit:", err);
  }

  return { isLocked: false, remainingSeconds: 0, remainingMinutes: 0 };
}

export async function recordRateLimitAttempt(
  rawKey: string,
  policy: RateLimitPolicy = LOGIN_PAIR_POLICY,
  mode: "failure" | "consume" = "failure"
): Promise<RateLimitCheckResult> {
  const key = normalizeKey(rawKey);
  const now = new Date();
  const nowMs = now.getTime();
  const windowStart = new Date(nowMs - policy.windowMs);
  const lockUntil = new Date(nowMs + policy.cooldownMs);

  void pruneExpiredRateLimitsIfDue(nowMs);

  const nowIso = now.toISOString();
  const windowStartIso = windowStart.toISOString();
  const lockUntilIso = lockUntil.toISOString();
  const lockThresholdSql =
    mode === "consume"
      ? sql`${authRateLimits.failedAttempts} + 1 > ${policy.maxAttempts}`
      : sql`${authRateLimits.failedAttempts} + 1 >= ${policy.maxAttempts}`;

  try {
    const rows = await withDbRetry((client) =>
      client
        .insert(authRateLimits)
        .values({
          key,
          failedAttempts: 1,
          firstFailedAt: now,
          lockedUntil: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: authRateLimits.key,
          set: {
            failedAttempts: sql`CASE WHEN ${authRateLimits.lockedUntil} > ${nowIso}::timestamptz THEN ${authRateLimits.failedAttempts} WHEN ${authRateLimits.firstFailedAt} > ${windowStartIso}::timestamptz THEN ${authRateLimits.failedAttempts} + 1 ELSE 1 END`,
            firstFailedAt: sql`CASE WHEN ${authRateLimits.lockedUntil} > ${nowIso}::timestamptz THEN ${authRateLimits.firstFailedAt} WHEN ${authRateLimits.firstFailedAt} > ${windowStartIso}::timestamptz THEN ${authRateLimits.firstFailedAt} ELSE ${nowIso}::timestamptz END`,
            lockedUntil: sql`CASE WHEN ${authRateLimits.lockedUntil} > ${nowIso}::timestamptz THEN ${authRateLimits.lockedUntil} WHEN ${authRateLimits.firstFailedAt} > ${windowStartIso}::timestamptz AND ${lockThresholdSql} THEN ${lockUntilIso}::timestamptz ELSE NULL END`,
            updatedAt: now,
          },
        })
        .returning({
          failedAttempts: authRateLimits.failedAttempts,
          firstFailedAt: authRateLimits.firstFailedAt,
          lockedUntil: authRateLimits.lockedUntil,
        })
    );

    const row = rows && rows[0];
    if (row) {
      const lockedUntilMs = row.lockedUntil ? new Date(row.lockedUntil).getTime() : null;
      setL1Cache(key, {
        count: row.failedAttempts,
        firstFailedAt: row.firstFailedAt ? new Date(row.firstFailedAt).getTime() : nowMs,
        windowMs: policy.windowMs,
        lockedUntil: lockedUntilMs,
        lastAccessed: nowMs,
      });
      if (lockedUntilMs && lockedUntilMs > nowMs) {
        return toLockResult(lockedUntilMs, nowMs);
      }
    }
    return { isLocked: false, remainingSeconds: 0, remainingMinutes: 0 };
  } catch (err) {
    console.error("[rate-limit] Error recording rate limit attempt:", err);
    // Fallback to L1 cache on DB failure with rolling window (preserving active lock)
    const existing = l1Cache.get(key);
    if (existing?.lockedUntil && existing.lockedUntil > nowMs) {
      existing.lastAccessed = nowMs;
      return toLockResult(existing.lockedUntil, nowMs);
    }
    const isWithinWindow = existing && nowMs - existing.firstFailedAt <= policy.windowMs;
    const count = isWithinWindow ? existing.count + 1 : 1;
    const firstFailedAt = isWithinWindow ? existing.firstFailedAt : nowMs;
    const shouldLock =
      mode === "consume" ? count > policy.maxAttempts : count >= policy.maxAttempts;
    const lockedUntil = shouldLock ? nowMs + policy.cooldownMs : null;

    setL1Cache(key, {
      count,
      firstFailedAt,
      windowMs: policy.windowMs,
      lockedUntil,
      lastAccessed: nowMs,
    });
    return lockedUntil ? toLockResult(lockedUntil, nowMs) : { isLocked: false, remainingSeconds: 0, remainingMinutes: 0 };
  }
}

/**
 * Checks the L1 lock cache, then atomically consumes one attempt via a single DB upsert.
 * Allows attempts 1..maxAttempts and locks on the next request beyond quota.
 */
export async function consumeRateLimit(
  rawKey: string,
  policy: RateLimitPolicy
): Promise<RateLimitCheckResult> {
  const key = normalizeKey(rawKey);
  const now = Date.now();
  const cached = l1Cache.get(key);
  if (cached?.lockedUntil && cached.lockedUntil > now) {
    cached.lastAccessed = now;
    return toLockResult(cached.lockedUntil, now);
  }
  return recordRateLimitAttempt(rawKey, policy, "consume");
}

export async function checkAuthRateLimit(key: string): Promise<RateLimitCheckResult> {
  return checkRateLimit(key);
}

export async function recordFailedAuthAttempt(key: string): Promise<void> {
  await recordRateLimitAttempt(key, LOGIN_PAIR_POLICY);
}

export async function clearAuthRateLimit(rawKey: string): Promise<void> {
  const key = normalizeKey(rawKey);
  l1Cache.delete(key);
  try {
    await withDbRetry((client) =>
      client.delete(authRateLimits).where(eq(authRateLimits.key, key))
    );
  } catch (err) {
    console.error("[rate-limit] Error clearing rate limit:", err);
  }
}
