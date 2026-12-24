import { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/schema";
import { adminAuditLogs } from "@/db/schema";
import type { AuthSession } from "@/server/auth";

export type AuditDbExecutor = Pick<NodePgDatabase<typeof schema>, "insert">;

export type AdminAuditTargetType = "user" | "department" | "settings" | "event";

const SENSITIVE_KEY_PATTERN = /password|token|secret|key|credential|authorization/i;

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return sanitizeAuditMetadata(value as Record<string, unknown>);
  }
  return value;
}

function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> {
  if (!metadata) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) continue;
    clean[k] = sanitizeValue(v);
  }
  return clean;
}

/**
 * Inserts an immutable administrative audit entry inside the enclosing DB transaction.
 * Defensively strips sensitive keys from metadata before persisting.
 */
export async function recordAdminAudit(
  tx: AuditDbExecutor,
  params: {
    actorSession: AuthSession;
    action: string;
    targetType: AdminAuditTargetType;
    targetId?: string | number | null;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  await tx.insert(adminAuditLogs).values({
    actorId: params.actorSession.userId,
    actorNameSnapshot:
      params.actorSession.profile.full_name || params.actorSession.email,
    actorRoleSnapshot: params.actorSession.profile.role,
    action: params.action,
    targetType: params.targetType,
    targetId:
      params.targetId === undefined || params.targetId === null
        ? null
        : String(params.targetId),
    metadata: sanitizeAuditMetadata(params.metadata),
  });
}
