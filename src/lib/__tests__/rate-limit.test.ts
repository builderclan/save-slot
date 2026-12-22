import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getClientIp,
  getClientRateLimitKey,
  checkAuthRateLimit,
  recordFailedAuthAttempt,
  consumeRateLimit,
  pruneExpiredRateLimitsIfDue,
  clearAuthRateLimit,
  clearRateLimitMemoryCacheForTesting,
  LOGIN_IP_POLICY,
  VERIFY_IP_POLICY,
} from "../rate-limit";

const {
  mockSelect,
  mockSelectLimit,
  mockInsert,
  mockInsertValues,
  mockInsertOnConflict,
  mockInsertReturning,
  mockDelete,
  mockDeleteWhere,
} = vi.hoisted(() => {
  const mockSelectLimit = vi.fn();
  const mockSelectWhere = vi.fn();
  const mockSelectFrom = vi.fn();
  const mockSelect = vi.fn();

  const mockInsertReturning = vi.fn();
  const mockInsertOnConflict = vi.fn();
  const mockInsertValues = vi.fn();
  const mockInsert = vi.fn();

  const mockDeleteWhere = vi.fn();
  const mockDelete = vi.fn();

  mockSelectWhere.mockReturnValue({ limit: mockSelectLimit });
  mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
  mockSelect.mockReturnValue({ from: mockSelectFrom });

  mockInsertOnConflict.mockReturnValue({ returning: mockInsertReturning });
  mockInsertValues.mockReturnValue({ onConflictDoUpdate: mockInsertOnConflict });
  mockInsert.mockReturnValue({ values: mockInsertValues });

  mockDelete.mockReturnValue({ where: mockDeleteWhere });

  return {
    mockSelect,
    mockSelectFrom,
    mockSelectWhere,
    mockSelectLimit,
    mockInsert,
    mockInsertValues,
    mockInsertOnConflict,
    mockInsertReturning,
    mockDelete,
    mockDeleteWhere,
  };
});

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
    insert: mockInsert,
    delete: mockDelete,
  };

  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) => op(mockDbClient),
  };
});

describe("Persistent Auth Rate Limiter (src/lib/rate-limit.ts)", () => {
  const testKey = "192.168.1.1:user@campus.edu";

  beforeEach(() => {
    vi.clearAllMocks();
    clearRateLimitMemoryCacheForTesting();
  });

  describe("getClientRateLimitKey()", () => {
    it("extracts client IP from x-real-ip header", () => {
      const req = new Request("http://localhost/api/auth/login", {
        headers: { "x-real-ip": "10.0.0.5" },
      });
      const key = getClientRateLimitKey(req, "user@campus.edu");
      expect(key).toBe("10.0.0.5:user@campus.edu");
    });

    it("prioritizes x-real-ip over x-forwarded-for header", () => {
      const req = new Request("http://localhost/api/auth/login", {
        headers: {
          "x-real-ip": "10.0.0.5",
          "x-forwarded-for": "203.0.113.195",
        },
      });
      const key = getClientRateLimitKey(req, "user@campus.edu");
      expect(key).toBe("10.0.0.5:user@campus.edu");
    });

    it("falls back to x-forwarded-for when x-real-ip is missing", () => {
      const req = new Request("http://localhost/api/auth/login", {
        headers: { "x-forwarded-for": "203.0.113.195, 70.41.3.18" },
      });
      const key = getClientRateLimitKey(req, "admin@campus.edu");
      expect(key).toBe("203.0.113.195:admin@campus.edu");
    });

    it("falls back to 127.0.0.1 when no IP headers are present", () => {
      const req = new Request("http://localhost/api/auth/login");
      const key = getClientRateLimitKey(req, "local@campus.edu");
      expect(key).toBe("127.0.0.1:local@campus.edu");
    });
  });

  describe("checkAuthRateLimit()", () => {
    it("returns isLocked: false when no record exists", async () => {
      mockSelectLimit.mockResolvedValueOnce([]);

      const result = await checkAuthRateLimit(testKey);
      expect(result.isLocked).toBe(false);
      expect(result.remainingSeconds).toBe(0);
    });

    it("returns isLocked: true when lockedUntil is in the future", async () => {
      const futureLock = new Date(Date.now() + 180 * 1000); // 3 minutes in future
      mockSelectLimit.mockResolvedValueOnce([
        {
          failedAttempts: 3,
          firstFailedAt: new Date(),
          lockedUntil: futureLock,
        },
      ]);

      const result = await checkAuthRateLimit(testKey);
      expect(result.isLocked).toBe(true);
      expect(result.remainingMinutes).toBe(3);
      expect(result.remainingSeconds).toBeGreaterThan(0);
    });

    it("uses L1 cache on second lookup without hitting the database", async () => {
      const futureLock = new Date(Date.now() + 240 * 1000); // 4 minutes
      mockSelectLimit.mockResolvedValueOnce([
        {
          failedAttempts: 3,
          firstFailedAt: new Date(),
          lockedUntil: futureLock,
        },
      ]);

      // First check populates L1 cache
      const firstCheck = await checkAuthRateLimit(testKey);
      expect(firstCheck.isLocked).toBe(true);

      // Second check should use L1 memory cache directly
      const secondCheck = await checkAuthRateLimit(testKey);
      expect(secondCheck.isLocked).toBe(true);
      expect(mockSelectLimit).toHaveBeenCalledTimes(1);
    });
  });

  describe("recordFailedAuthAttempt()", () => {
    it("inserts initial failure when no prior record exists", async () => {
      mockInsertReturning.mockResolvedValueOnce([
        { failedAttempts: 1, firstFailedAt: new Date(), lockedUntil: null },
      ]);

      await recordFailedAuthAttempt(testKey);

      expect(mockInsert).toHaveBeenCalledTimes(1);
      expect(mockInsertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          key: testKey,
          failedAttempts: 1,
          lockedUntil: null,
        })
      );
    });

    it("locks the account on reaching MAX_FAILED_ATTEMPTS", async () => {
      const futureLock = new Date(Date.now() + 300 * 1000);
      mockInsertReturning.mockResolvedValueOnce([
        {
          failedAttempts: 3,
          firstFailedAt: new Date(),
          lockedUntil: futureLock,
        },
      ]);

      await recordFailedAuthAttempt(testKey);

      expect(mockInsert).toHaveBeenCalledTimes(1);
      expect(mockInsertOnConflict).toHaveBeenCalledTimes(1);

      // Verify L1 is locked
      const check = await checkAuthRateLimit(testKey);
      expect(check.isLocked).toBe(true);
    });
  });

  describe("getClientIp()", () => {
    it("prefers x-real-ip, then first x-forwarded-for, then 127.0.0.1", () => {
      expect(
        getClientIp(new Request("http://localhost", { headers: { "x-real-ip": "10.0.0.9" } }))
      ).toBe("10.0.0.9");
      expect(
        getClientIp(
          new Request("http://localhost", {
            headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
          })
        )
      ).toBe("203.0.113.10");
      expect(getClientIp(new Request("http://localhost"))).toBe("127.0.0.1");
    });
  });

  describe("consumeRateLimit() & pruneExpiredRateLimitsIfDue()", () => {
    it("allows the final request within quota and locks on the next request beyond maxAttempts", async () => {
      mockInsertReturning.mockResolvedValueOnce([
        {
          failedAttempts: VERIFY_IP_POLICY.maxAttempts,
          firstFailedAt: new Date(),
          lockedUntil: null,
        },
      ]);

      const finalAllowed = await consumeRateLimit("verify:ip:10.0.0.2", VERIFY_IP_POLICY);
      expect(finalAllowed.isLocked).toBe(false);
      expect(mockSelect).not.toHaveBeenCalled();

      const futureLock = new Date(Date.now() + 60 * 1000);
      mockInsertReturning.mockResolvedValueOnce([
        {
          failedAttempts: VERIFY_IP_POLICY.maxAttempts + 1,
          firstFailedAt: new Date(),
          lockedUntil: futureLock,
        },
      ]);

      const overQuota = await consumeRateLimit("verify:ip:10.0.0.2", VERIFY_IP_POLICY);
      expect(overQuota.isLocked).toBe(true);
      expect(overQuota.remainingSeconds).toBeGreaterThan(0);
      expect(mockInsert).toHaveBeenCalledTimes(2);
    });

    it("prunes expired rows at most once per 10-minute interval", async () => {
      mockDeleteWhere.mockResolvedValue([]);
      const t0 = 1_700_000_000_000;

      await pruneExpiredRateLimitsIfDue(t0);
      await pruneExpiredRateLimitsIfDue(t0 + 60_000);
      expect(mockDelete).toHaveBeenCalledTimes(1);

      await pruneExpiredRateLimitsIfDue(t0 + 11 * 60_000);
      expect(mockDelete).toHaveBeenCalledTimes(2);
    });

    it("exports IP-only login policy with relaxed threshold for campus NAT", () => {
      expect(LOGIN_IP_POLICY.maxAttempts).toBe(25);
    });
  });

  describe("clearAuthRateLimit()", () => {
    it("deletes database row and clears L1 cache", async () => {
      mockDeleteWhere.mockResolvedValueOnce([]);

      await clearAuthRateLimit(testKey);

      expect(mockDelete).toHaveBeenCalledTimes(1);
    });
  });
});
