import { NextResponse } from "next/server";
import { and, asc, eq, notInArray } from "drizzle-orm";
import { getCurrentUser, type AuthSession } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { departmentMembers, departments, users } from "@/db/schema";
import { AssignDepartmentMemberSchema, isValidUuid } from "@/lib/validations";

function canManageDepartmentTeam(
  session: AuthSession,
  departmentId: string,
): boolean {
  if (session.isAdmin || session.isPrincipal || session.isVicePrincipal) {
    return true;
  }
  const normalizedId = departmentId.toLowerCase();
  return session.hodDepartments.some(
    (d) => d.id.toLowerCase() === normalizedId,
  );
}

async function authorizeDepartmentTeamRequest(
  departmentId: string,
): Promise<
  | { ok: true; departmentId: string }
  | { ok: false; response: NextResponse }
> {
  if (!isValidUuid(departmentId)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid department ID" },
        { status: 400 },
      ),
    };
  }

  const session = await getCurrentUser();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      ),
    };
  }

  if (!canManageDepartmentTeam(session, departmentId)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized access" },
        { status: 403 },
      ),
    };
  }

  return { ok: true, departmentId: departmentId.toLowerCase() };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: rawDepartmentId } = await params;
    const auth = await authorizeDepartmentTeamRequest(rawDepartmentId);
    if (!auth.ok) return auth.response;
    const { departmentId } = auth;

    const result = await withDbRetry(async (client) => {
      const [deptRows, memberRows, eligibleRows] = await Promise.all([
        client
          .select({ id: departments.id, name: departments.name, code: departments.code })
          .from(departments)
          .where(eq(departments.id, departmentId))
          .limit(1),
        client
          .select({
            id: departmentMembers.id,
            userId: departmentMembers.userId,
            role: departmentMembers.role,
            status: departmentMembers.status,
            createdAt: departmentMembers.createdAt,
            fullName: users.fullName,
            email: users.email,
            userRole: users.role,
            designation: users.designation,
            avatarUrl: users.avatarUrl,
          })
          .from(departmentMembers)
          .innerJoin(users, eq(users.id, departmentMembers.userId))
          .where(
            and(
              eq(departmentMembers.departmentId, departmentId),
              eq(departmentMembers.status, "active"),
            ),
          )
          .orderBy(asc(users.fullName)),
        client
          .select({
            id: users.id,
            fullName: users.fullName,
            email: users.email,
            role: users.role,
            designation: users.designation,
            departmentId: users.departmentId,
            avatarUrl: users.avatarUrl,
          })
          .from(users)
          .where(
            and(
              eq(users.isActive, true),
              eq(users.departmentId, departmentId),
              notInArray(users.role, ["admin", "principal", "vice_principal"]),
            ),
          )
          .orderBy(asc(users.fullName))
          .limit(500),
      ]);

      return {
        dept: deptRows[0] ?? null,
        members: memberRows,
        eligibleUsers: eligibleRows,
      };
    });

    if (!result.dept) {
      return NextResponse.json(
        { error: "Department not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      department: result.dept,
      members: result.members,
      eligibleUsers: result.eligibleUsers,
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/admin/departments/[id]/members] Error:", err);
    return NextResponse.json(
      { error: "Failed to load department team" },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: rawDepartmentId } = await params;
    const auth = await authorizeDepartmentTeamRequest(rawDepartmentId);
    if (!auth.ok) return auth.response;
    const { departmentId } = auth;

    const body = await request.json().catch(() => null);
    const parsed = AssignDepartmentMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member payload" },
        { status: 400 },
      );
    }

    const { userId, role } = parsed.data;

    const outcome = await withDbRetry(async (client) => {
      const [deptRows, userRows] = await Promise.all([
        client
          .select({ id: departments.id })
          .from(departments)
          .where(eq(departments.id, departmentId))
          .limit(1),
        client
          .select({
            id: users.id,
            isActive: users.isActive,
            departmentId: users.departmentId,
          })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1),
      ]);

      if (!deptRows[0]) {
        return { error: "Department not found", status: 404 as const };
      }
      if (!userRows[0] || userRows[0].isActive === false) {
        return { error: "Active user not found", status: 404 as const };
      }
      if (
        !userRows[0].departmentId ||
        userRows[0].departmentId.toLowerCase() !== departmentId
      ) {
        return {
          error: "Only users belonging to this department can be added to its team",
          status: 400 as const,
        };
      }

      const [member] = await client
        .insert(departmentMembers)
        .values({
          departmentId,
          userId,
          role,
          status: "active",
        })
        .onConflictDoUpdate({
          target: [departmentMembers.departmentId, departmentMembers.userId],
          set: { role, status: "active" },
        })
        .returning();

      return { member, status: 201 as const };
    });

    if ("error" in outcome) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status },
      );
    }

    return NextResponse.json(
      { success: true, member: outcome.member },
      { status: 201 },
    );
  } catch (err: unknown) {
    console.error("[POST /api/admin/departments/[id]/members] Error:", err);
    return NextResponse.json(
      { error: "Failed to assign department team member" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: rawDepartmentId } = await params;
    const auth = await authorizeDepartmentTeamRequest(rawDepartmentId);
    if (!auth.ok) return auth.response;
    const { departmentId } = auth;

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!userId || !isValidUuid(userId)) {
      return NextResponse.json(
        { error: "Valid userId query parameter is required" },
        { status: 400 },
      );
    }

    await withDbRetry((client) =>
      client
        .delete(departmentMembers)
        .where(
          and(
            eq(departmentMembers.departmentId, departmentId),
            eq(departmentMembers.userId, userId),
          ),
        ),
    );

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/departments/[id]/members] Error:", err);
    return NextResponse.json(
      { error: "Failed to remove department team member" },
      { status: 500 },
    );
  }
}
