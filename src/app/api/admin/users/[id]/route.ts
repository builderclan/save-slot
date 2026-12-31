import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { recordAdminAudit } from "@/server/audit";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { withDbRetry } from "@/lib/db";
import { users, communityMembers, communities, departments } from "@/db/schema";
import { formatAdminUser, resolveCommunityAssignments } from "@/db/adapters";
import { isValidUuid, UpdateUserSchema } from "@/lib/validations";
import { and, eq, or, sql } from "drizzle-orm";
import { lockHodUsers } from "@/server/departments/hod-validation";
import { randomUUID } from "node:crypto";

function isAuthUserNotFound(error: { message?: string; status?: number }): boolean {
  const lower = (error.message || "").toLowerCase();
  return error.status === 404 || lower.includes("not found");
}

const DELETION_CLAIM_RECOVERY_DELAY_MS = 2 * 60 * 1000;
const AUTH_DELETE_TIMEOUT_MS = 30_000;

const fetchWithAuthDeleteTimeout: typeof fetch = (input, init) => {
  const timeoutSignal = AbortSignal.timeout(AUTH_DELETE_TIMEOUT_MS);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, timeoutSignal])
    : timeoutSignal;
  return fetch(input, { ...init, signal });
};

export const maxDuration = 60;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin) {
      return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    const [userRow] = await withDbRetry((client) => {
      const memberSubquery = client
        .select({
          userId: communityMembers.userId,
          communityId: sql<string>`(ARRAY_AGG(${communityMembers.communityId} ORDER BY ${communityMembers.createdAt} ASC))[1]`.as("community_id"),
          communityName: sql<string>`string_agg(${communities.name}, ', ' ORDER BY ${communities.name})`.as("community_name"),
          communityMemberRole: sql<string>`(ARRAY_AGG(${communityMembers.role} ORDER BY ${communityMembers.createdAt} ASC))[1]`.as("community_member_role"),
          communityMemberships: sql<unknown>`COALESCE(json_agg(json_build_object('community_id', ${communityMembers.communityId}, 'community_name', ${communities.name}, 'community_code', ${communities.code}, 'role', ${communityMembers.role}) ORDER BY ${communities.name} ASC), '[]'::json)`.as("community_memberships"),
        })
        .from(communityMembers)
        .innerJoin(communities, eq(communities.id, communityMembers.communityId))
        .where(
          and(
            eq(communityMembers.status, "active"),
            eq(communityMembers.userId, id)
          )
        )
        .groupBy(communityMembers.userId)
        .as("user_memberships");

      return client
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          designation: users.designation,
          departmentId: users.departmentId,
          avatarUrl: users.avatarUrl,
          isActive: users.isActive,
          createdAt: users.createdAt,
          departmentName: departments.name,
          departmentCode: departments.code,
          communityId: memberSubquery.communityId,
          communityName: memberSubquery.communityName,
          communityMemberRole: memberSubquery.communityMemberRole,
          communityMemberships: memberSubquery.communityMemberships,
        })
        .from(users)
        .leftJoin(departments, eq(departments.id, users.departmentId))
        .leftJoin(memberSubquery, eq(memberSubquery.userId, users.id))
        .where(eq(users.id, id))
        .limit(1);
    });

    if (!userRow) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(
      { user: formatAdminUser(userRow) },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[GET /api/admin/users/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to load user" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin) {
      return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    const parsed = UpdateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const {
      fullName,
      role,
      designation,
      departmentId,
      communityId,
      communityMemberRole,
      communityAssignments,
      isActive,
    } = parsed.data;

    if (session.userId.toLowerCase() === id.toLowerCase() && isActive === false) {
      return NextResponse.json(
        { error: "Cannot deactivate your own active administrator account." },
        { status: 400 }
      );
    }

    const [existingUser] = await withDbRetry((client) =>
      client
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, id))
        .limit(1)
    );

    if (!existingUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const nextDepartmentId =
      departmentId !== undefined
        ? departmentId?.trim().toLowerCase() || null
        : undefined;

    const authUpdates: {
      user_metadata?: Record<string, string>;
      ban_duration?: string;
    } = {};
    const metaUpdates: Record<string, string> = {};
    if (fullName !== undefined) metaUpdates.full_name = fullName.trim();
    if (role !== undefined) metaUpdates.role = role;
    if (Object.keys(metaUpdates).length > 0) {
      authUpdates.user_metadata = metaUpdates;
    }
    if (isActive !== undefined) {
      authUpdates.ban_duration = isActive ? "none" : "876000h";
    }

    // Fail fast on missing SUPABASE_SERVICE_ROLE_KEY before writing to Postgres
    const supabaseAdmin =
      Object.keys(authUpdates).length > 0 ? createAdminClient() : null;

    const patchResult = await withDbRetry(async (client) => {
      return client.transaction(async (tx) => {
        await lockHodUsers(tx, [id]);

        const [currentUser] = await tx
          .select({
            id: users.id,
            role: users.role,
            departmentId: users.departmentId,
            isActive: users.isActive,
            isDeleting: users.isDeleting,
          })
          .from(users)
          .where(eq(users.id, id))
          .for("update")
          .limit(1);

        if (!currentUser) {
          return {
            ok: false as const,
            status: 404 as const,
            error: "User not found",
          };
        }
        if (currentUser.isDeleting) {
          return {
            ok: false as const,
            status: 409 as const,
            error: "Cannot update a user while their account is being deleted.",
          };
        }

        if (nextDepartmentId !== undefined) {

          const [leadingDept] = await tx
            .select({
              id: departments.id,
              code: departments.code,
              hodUserId: departments.hodUserId,
              actingHodUserId: departments.actingHodUserId,
            })
            .from(departments)
            .where(
              or(
                eq(departments.hodUserId, currentUser.id),
                eq(departments.actingHodUserId, currentUser.id)
              )
            )
            .limit(1);

          if (
            leadingDept &&
            leadingDept.id.toLowerCase() !== nextDepartmentId
          ) {
            const deptRole =
              leadingDept.hodUserId === currentUser.id ? "HOD" : "Acting HOD";
            return {
              ok: false as const,
              status: 409 as const,
              error: `Cannot change department while this user is assigned as ${deptRole} of ${leadingDept.code}. Unassign them from the department first.`,
            };
          }
        }

        const userUpdates: Partial<typeof users.$inferInsert> = {};
        if (fullName !== undefined) userUpdates.fullName = fullName.trim();
        if (role !== undefined) userUpdates.role = role;
        if (designation !== undefined) userUpdates.designation = designation?.trim() || null;
        if (departmentId !== undefined) userUpdates.departmentId = departmentId?.trim() || null;
        if (isActive !== undefined) userUpdates.isActive = isActive;

        if (Object.keys(userUpdates).length > 0) {
          await tx.update(users).set(userUpdates).where(eq(users.id, id));
        }

        const effectiveRole = role ?? currentUser.role;
        const resolvedAssignments = resolveCommunityAssignments(
          communityAssignments,
          communityId,
          communityMemberRole,
          effectiveRole
        );
        if (resolvedAssignments !== undefined) {
          await tx.delete(communityMembers).where(eq(communityMembers.userId, id));
          for (const assignment of resolvedAssignments) {
            await tx
              .insert(communityMembers)
              .values({
                communityId: assignment.communityId,
                userId: id,
                role: assignment.role,
                status: "active",
              })
              .onConflictDoUpdate({
                target: [communityMembers.communityId, communityMembers.userId],
                set: { role: assignment.role, status: "active" },
              });
          }
        }

        const changedFields = Object.keys(parsed.data).filter(
          (key) => parsed.data[key as keyof typeof parsed.data] !== undefined
        );
        const auditAction =
          isActive === false && currentUser.isActive !== false
            ? "user.deactivated"
            : isActive === true && currentUser.isActive !== true
              ? "user.reactivated"
              : "user.updated";

        if (supabaseAdmin && Object.keys(authUpdates).length > 0) {
          const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
            id,
            authUpdates
          );
          if (authUpdateError) {
            console.error(
              "[PATCH /api/admin/users/[id]] Auth updateUserById failed:",
              authUpdateError.message
            );
            await recordAdminAudit(tx, {
              actorSession: session,
              action: auditAction,
              targetType: "user",
              targetId: id,
              metadata: { changedFields, authSyncFailed: true },
            });
            return {
              ok: false as const,
              status: 500 as const,
              error: "Profile updated, but failed to sync authentication status.",
            };
          }
        }

        await recordAdminAudit(tx, {
          actorSession: session,
          action: auditAction,
          targetType: "user",
          targetId: id,
          metadata: { changedFields },
        });

        return { ok: true as const };
      });
    });

    if (!patchResult.ok) {
      return NextResponse.json(
        { error: patchResult.error },
        { status: patchResult.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, id },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[PATCH /api/admin/users/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin) {
      return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    if (session.userId.toLowerCase() === id.toLowerCase()) {
      return NextResponse.json(
        { error: "Cannot delete your own active administrator account." },
        { status: 400 }
      );
    }

    const [targetUser] = await withDbRetry((client) =>
      client.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, id)).limit(1)
    );

    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const supabaseAdmin = createAdminClient(fetchWithAuthDeleteTimeout);
    const deletionClaimId = randomUUID();
    const deleteCheck = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        await lockHodUsers(tx, [id]);
        const [dept] = await tx
          .select({
            id: departments.id,
            code: departments.code,
            hodUserId: departments.hodUserId,
            actingHodUserId: departments.actingHodUserId,
          })
          .from(departments)
          .where(
            or(
              eq(departments.hodUserId, id),
              eq(departments.actingHodUserId, id)
            )
          )
          .limit(1);

        if (dept) {
          return { ok: false as const, department: dept };
        }

        const [lockedUser] = await tx
          .select({
            id: users.id,
            isDeleting: users.isDeleting,
            deletionStartedAt: users.deletionStartedAt,
          })
          .from(users)
          .where(eq(users.id, id))
          .for("update")
          .limit(1);
        if (!lockedUser) {
          return { ok: false as const, reason: "missing" as const };
        }

        if (
          lockedUser.isDeleting &&
          lockedUser.deletionStartedAt &&
          Date.now() - lockedUser.deletionStartedAt.getTime() <
            DELETION_CLAIM_RECOVERY_DELAY_MS
        ) {
          return { ok: false as const, reason: "in_progress" as const };
        }

        await tx
          .update(users)
          .set({
            isDeleting: true,
            deletionClaimId,
            deletionStartedAt: new Date(),
          })
          .where(eq(users.id, id));
        return { ok: true as const };
      })
    );
    if (!deleteCheck.ok && deleteCheck.department) {
      const deptRole =
        deleteCheck.department.hodUserId === id ? "HOD" : "Acting HOD";
      return NextResponse.json(
        {
          error: `Cannot delete user while assigned as ${deptRole} of ${deleteCheck.department.code}. Unassign them from the department first.`,
        },
        { status: 409, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
    if (!deleteCheck.ok) {
      if (deleteCheck.reason === "in_progress") {
        return NextResponse.json(
          { error: "Another deletion is already in progress. Try again shortly." },
          { status: 409, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Keep the deletion marker while Auth is called so HOD assignments cannot race this operation.
    let authDeleteError: { message?: string; status?: number } | null;
    let authDeleteException: unknown;
    try {
      ({ error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(id));
    } catch (err: unknown) {
      authDeleteException = err;
      authDeleteError = {
        message: err instanceof Error ? err.message : "Auth deletion request failed.",
      };
    }
    if (authDeleteException) {
      console.error(
        "[DELETE /api/admin/users/[id]] Auth deleteUser request failed:",
        authDeleteException
      );
      return NextResponse.json(
        { error: "Failed to delete authentication account. Retry after the deletion claim expires." },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
    if (authDeleteError && !isAuthUserNotFound(authDeleteError)) {
      console.error(
        "[DELETE /api/admin/users/[id]] Auth deleteUser failed:",
        authDeleteError.message
      );
      if (
        authDeleteError.status !== undefined &&
        authDeleteError.status >= 400 &&
        authDeleteError.status < 500
      ) {
        try {
          await withDbRetry((client) =>
            client.transaction(async (tx) => {
              await lockHodUsers(tx, [id]);
              await tx
                .update(users)
                .set({
                  isDeleting: false,
                  deletionClaimId: null,
                  deletionStartedAt: null,
                })
                .where(and(eq(users.id, id), eq(users.deletionClaimId, deletionClaimId)));
            })
          );
        } catch (resetError: unknown) {
          console.error(
            "[DELETE /api/admin/users/[id]] Failed to clear deletion marker:",
            resetError
          );
        }
      }
      return NextResponse.json(
        {
          error:
            authDeleteError.status !== undefined && authDeleteError.status < 500
              ? "Failed to delete authentication account."
              : "Could not confirm authentication deletion. Retry after the deletion claim expires.",
        },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const dbDeleteResult = await withDbRetry(async (client) => {
      return client.transaction(async (tx) => {
        await lockHodUsers(tx, [id]);
        const [lockedUser] = await tx
          .select({ deletionClaimId: users.deletionClaimId })
          .from(users)
          .where(eq(users.id, id))
          .for("update")
          .limit(1);
        if (!lockedUser) {
          return {
            ok: false as const,
            status: 404 as const,
            error: "User not found",
          };
        }
        if (lockedUser.deletionClaimId !== deletionClaimId) {
          return {
            ok: false as const,
            status: 409 as const,
            error: "The deletion claim changed. Retry the deletion.",
          };
        }

        const [concurrentDept] = await tx
          .select({
            id: departments.id,
            code: departments.code,
            hodUserId: departments.hodUserId,
            actingHodUserId: departments.actingHodUserId,
          })
          .from(departments)
          .where(
            or(
              eq(departments.hodUserId, id),
              eq(departments.actingHodUserId, id)
            )
          )
          .limit(1);
        if (concurrentDept) {
          const deptRole = concurrentDept.hodUserId === id ? "HOD" : "Acting HOD";
          return {
            ok: false as const,
            status: 409 as const,
            error: `Cannot delete user while assigned as ${deptRole} of ${concurrentDept.code}. Unassign them from the department first.`,
          };
        }

        await tx.delete(communityMembers).where(eq(communityMembers.userId, id));
        await tx
          .delete(users)
          .where(and(eq(users.id, id), eq(users.deletionClaimId, deletionClaimId)));
        await recordAdminAudit(tx, {
          actorSession: session,
          action: "user.deleted",
          targetType: "user",
          targetId: id,
          metadata: { email: targetUser.email },
        });
        return { ok: true as const };
      });
    });

    if (!dbDeleteResult.ok) {
      return NextResponse.json(
        { error: dbDeleteResult.error },
        { status: dbDeleteResult.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, deletedId: id },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/users/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
  }
}
