import { inArray, or, sql } from "drizzle-orm";
import { departments, users } from "@/db/schema";
import type { db } from "@/lib/db";

type DbExecutor = Pick<typeof db, "select" | "execute">;

/**
 * Acquires transaction-scoped advisory locks in sorted order for each user ID
 * so concurrent department creation, department HOD updates, and user department
 * moves serialize cleanly without deadlocks.
 */
export async function lockHodUsers(
  tx: Pick<typeof db, "execute">,
  userIds: Array<string | null | undefined>
): Promise<void> {
  const uniqueSorted = Array.from(
    new Set(
      userIds
        .filter((id): id is string => Boolean(id))
        .map((id) => id.trim().toLowerCase())
    )
  ).sort();

  for (const userId of uniqueSorted) {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`hod_assignment:${userId}`}))`
    );
  }
}

export type HodValidationResult =
  | { ok: true }
  | { ok: false; status: 400 | 409; error: string };

/**
 * Validates 1-to-1 HOD / Acting HOD uniqueness (including cross-column
 * exclusivity across departments) and verifies that assigned users belong
 * to the target department.
 */
export async function validateHodAssignments(params: {
  client: DbExecutor;
  departmentId: string | null;
  hodUserId: string | null;
  actingHodUserId: string | null;
}): Promise<HodValidationResult> {
  const { client, departmentId, hodUserId, actingHodUserId } = params;

  if (hodUserId && actingHodUserId && hodUserId === actingHodUserId) {
    return {
      ok: false,
      status: 400,
      error: "The same user cannot be both HOD and Acting HOD of a department.",
    };
  }

  const candidateIds = Array.from(
    new Set([hodUserId, actingHodUserId].filter((id): id is string => Boolean(id)))
  );

  if (candidateIds.length === 0) {
    return { ok: true };
  }

  await lockHodUsers(client, candidateIds);

  const [userRows, assignedDepts] = await Promise.all([
    client
      .select({
        id: users.id,
        fullName: users.fullName,
        departmentId: users.departmentId,
        isDeleting: users.isDeleting,
      })
      .from(users)
      .where(inArray(users.id, candidateIds)),
    client
      .select({
        id: departments.id,
        code: departments.code,
        name: departments.name,
        hodUserId: departments.hodUserId,
        actingHodUserId: departments.actingHodUserId,
      })
      .from(departments)
      .where(
        or(
          inArray(departments.hodUserId, candidateIds),
          inArray(departments.actingHodUserId, candidateIds)
        )
      ),
  ]);

  const usersById = new Map(userRows.map((u) => [u.id, u]));

  const checks: Array<{ userId: string | null; label: string }> = [
    { userId: hodUserId, label: "HOD" },
    { userId: actingHodUserId, label: "Acting HOD" },
  ];

  for (const { userId, label } of checks) {
    if (!userId) continue;

    const user = usersById.get(userId);
    if (!user) {
      return {
        ok: false,
        status: 400,
        error: `Selected ${label} user was not found.`,
      };
    }

    if (user.isDeleting) {
      return {
        ok: false,
        status: 409,
        error: `Cannot assign ${user.fullName} as ${label} while their account is being deleted.`,
      };
    }

    if (departmentId === null) {
      if (user.departmentId !== null) {
        return {
          ok: false,
          status: 400,
          error: `${user.fullName} already belongs to another department. Unassign or move them before assigning as ${label}.`,
        };
      }
    } else if (user.departmentId !== departmentId) {
      return {
        ok: false,
        status: 400,
        error: `${user.fullName} must belong to this department before being assigned as ${label}.`,
      };
    }

    const conflictDept = assignedDepts.find(
      (d) =>
        d.id !== departmentId &&
        (d.hodUserId === userId || d.actingHodUserId === userId)
    );

    if (conflictDept) {
      const existingRole =
        conflictDept.hodUserId === userId ? "HOD" : "Acting HOD";
      return {
        ok: false,
        status: 409,
        error: `${user.fullName} is already assigned as ${existingRole} of ${conflictDept.code}. Each user can hold an HOD or Acting HOD role in only one department.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Extracts PostgreSQL error code and constraint name from Drizzle-wrapped errors.
 */
function extractPgErrorInfo(err: unknown): { code?: string; constraint?: string } {
  if (typeof err !== "object" || err === null) return {};
  const record = err as { code?: unknown; constraint?: unknown; cause?: unknown };
  if (typeof record.code === "string") {
    return {
      code: record.code,
      constraint:
        typeof record.constraint === "string" ? record.constraint : undefined,
    };
  }
  if (record.cause) {
    return extractPgErrorInfo(record.cause);
  }
  return {};
}

export function mapDepartmentConstraintError(
  err: unknown
): { status: 400 | 409; error: string } | null {
  const { code, constraint } = extractPgErrorInfo(err);
  if (code === "23505") {
    if (constraint === "departments_hod_user_id_unique") {
      return {
        status: 409,
        error: "This user is already assigned as the primary HOD of another department.",
      };
    }
    if (constraint === "departments_acting_hod_user_id_unique") {
      return {
        status: 409,
        error: "This user is already assigned as the Acting HOD of another department.",
      };
    }
    return {
      status: 400,
      error: "A department with this code already exists.",
    };
  }
  if (code === "23514" && constraint === "departments_hod_ne_acting_hod_check") {
    return {
      status: 400,
      error: "The same user cannot be both HOD and Acting HOD of a department.",
    };
  }
  return null;
}
