import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { recordAdminAudit } from "@/server/audit";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { withDbRetry } from "@/lib/db";
import { users, communityMembers, communities, departments } from "@/db/schema";
import { formatUser, formatAdminUser, resolveCommunityAssignments } from "@/db/adapters";
import { CreateUserSchema } from "@/lib/validations";
import { eq, desc, sql, and, or, ilike, lt, type SQL } from "drizzle-orm";
import { escapeLikePattern } from "@/lib/utils";
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
  parsePageLimit,
} from "@/server/admin/cursor";

export async function GET(request?: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const searchParams = request ? new URL(request.url).searchParams : null;
    const isPaginated = Boolean(
      searchParams &&
        (searchParams.has("limit") ||
          searchParams.has("cursor") ||
          searchParams.has("search") ||
          searchParams.has("role")),
    );
    const limit = isPaginated
      ? parsePageLimit(searchParams?.get("limit") ?? null, 20, 100)
      : 500;
    const cursorParam = searchParams?.get("cursor") ?? null;
    const roleFilter = searchParams?.get("role") ?? "all";
    const search = (searchParams?.get("search") ?? "").trim();

    let cursorDate: Date | null = null;
    let cursorId: string | null = null;
    if (cursorParam) {
      const decoded = decodeKeysetCursor(cursorParam);
      const parsedDate = decoded ? new Date(decoded.v) : null;
      if (!decoded || !parsedDate || Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      }
      cursorDate = parsedDate;
      cursorId = decoded.id;
    }

    const conditions: SQL[] = [];
    if (roleFilter && roleFilter !== "all") {
      conditions.push(eq(users.role, roleFilter));
    }
    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      const searchOr = or(
        ilike(users.fullName, pattern),
        ilike(users.email, pattern),
        ilike(users.designation, pattern),
        ilike(departments.code, pattern),
        ilike(departments.name, pattern),
      );
      if (searchOr) conditions.push(searchOr);
    }
    if (cursorDate && cursorId) {
      const cursorClause = or(
        lt(users.createdAt, cursorDate),
        and(eq(users.createdAt, cursorDate), lt(users.id, cursorId)),
      );
      if (cursorClause) conditions.push(cursorClause);
    }

    const rows = await withDbRetry((client) => {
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
        .where(eq(communityMembers.status, "active"))
        .groupBy(communityMembers.userId)
        .as("user_memberships");

      const baseQuery = client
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
        .leftJoin(memberSubquery, eq(memberSubquery.userId, users.id));

      if (conditions.length > 0) {
        return baseQuery
          .where(and(...conditions))
          .orderBy(desc(users.createdAt), desc(users.id))
          .limit(isPaginated ? limit + 1 : limit);
      }

      return baseQuery
        .orderBy(desc(users.createdAt), desc(users.id))
        .limit(isPaginated ? limit + 1 : limit);
    });

    const hasMore = isPaginated && rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow && lastRow.createdAt
        ? encodeKeysetCursor({
            v:
              lastRow.createdAt instanceof Date
                ? lastRow.createdAt.toISOString()
                : String(lastRow.createdAt),
            id: lastRow.id,
          })
        : null;

    return NextResponse.json(
      { users: pageRows.map(formatAdminUser), nextCursor, hasMore },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[GET /api/admin/users] Error:", err);
    return NextResponse.json({ error: "Failed to load users" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin) {
      return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = CreateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user details", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const {
      fullName,
      email,
      password,
      role,
      designation,
      departmentId,
      communityId,
      communityMemberRole,
      communityAssignments,
    } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();

    const [existing] = await withDbRetry((client) =>
      client
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1)
    );
    if (existing) {
      return NextResponse.json({ error: "A user with this email already exists." }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();
    const { data: authCreated, error: authCreateError } =
      await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName.trim(),
          role,
        },
      });

    if (authCreateError || !authCreated?.user) {
      const errorCode =
        authCreateError && "code" in authCreateError
          ? String(authCreateError.code || "").toLowerCase()
          : "";
      const lowerMsg = (authCreateError?.message || "").toLowerCase();
      if (
        errorCode === "email_exists" ||
        lowerMsg.includes("already been registered") ||
        lowerMsg.includes("already registered") ||
        lowerMsg.includes("already exists") ||
        lowerMsg.includes("duplicate")
      ) {
        return NextResponse.json(
          { error: "A user with this email already exists." },
          { status: 400 }
        );
      }
      console.error("[POST /api/admin/users] Auth createUser failed:", authCreateError?.message);
      return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
    }

    const newUserId = authCreated.user.id;
    let createdUser;
    try {
      createdUser = await withDbRetry(async (client) => {
        return client.transaction(async (tx) => {
          const [insertedUser] = await tx
            .insert(users)
            .values({
              id: newUserId,
              email: normalizedEmail,
              fullName: fullName.trim(),
              role,
              designation: designation?.trim() || null,
              departmentId: departmentId?.trim() || null,
              isActive: true,
            })
            .returning();

          const resolvedAssignments = resolveCommunityAssignments(
            communityAssignments,
            communityId,
            communityMemberRole,
            role
          );
          if (resolvedAssignments && resolvedAssignments.length > 0) {
            for (const assignment of resolvedAssignments) {
              await tx
                .insert(communityMembers)
                .values({
                  communityId: assignment.communityId,
                  userId: newUserId,
                  role: assignment.role,
                  status: "active",
                })
                .onConflictDoUpdate({
                  target: [communityMembers.communityId, communityMembers.userId],
                  set: { role: assignment.role, status: "active" },
                });
            }
          }

          await recordAdminAudit(tx, {
            actorSession: session,
            action: "user.created",
            targetType: "user",
            targetId: newUserId,
            metadata: {
              email: normalizedEmail,
              role,
              departmentId: departmentId?.trim() || null,
            },
          });

          return insertedUser;
        });
      });
    } catch (dbErr) {
      // Only remove the Auth user if a successful query confirms the profile row was NOT committed
      let verificationSucceeded = false;
      let committedUser: { id: string } | undefined;
      try {
        const rows = await withDbRetry((client) =>
          client.select({ id: users.id }).from(users).where(eq(users.id, newUserId)).limit(1)
        );
        committedUser = rows[0];
        verificationSucceeded = true;
      } catch (verifyErr) {
        console.error(
          "[POST /api/admin/users] Failed to verify profile commit state; preserving Auth user for manual reconciliation:",
          { userId: newUserId, email: normalizedEmail, error: verifyErr }
        );
      }

      if (verificationSucceeded && !committedUser) {
        const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(newUserId);
        if (cleanupError) {
          console.error(
            "[POST /api/admin/users] Failed to roll back Auth user after DB error; manual reconciliation required:",
            { userId: newUserId, email: normalizedEmail, error: cleanupError.message }
          );
        }
      }
      throw dbErr;
    }

    return NextResponse.json(
      { success: true, user: formatUser(createdUser) },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "23505"
    ) {
      return NextResponse.json({ error: "A user with this email already exists." }, { status: 400 });
    }
    console.error("[POST /api/admin/users] Error:", err);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}
