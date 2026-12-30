import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { departmentMembers, departments, users } from "@/db/schema";
import { formatDepartment } from "@/db/adapters";
import { CreateDepartmentSchema } from "@/lib/validations";
import { aliasedTable, and, asc, eq, gt, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { escapeLikePattern } from "@/lib/utils";
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
  parsePageLimit,
} from "@/server/admin/cursor";
import {
  mapDepartmentConstraintError,
  validateHodAssignments,
} from "@/server/departments/hod-validation";

const hodUsers = aliasedTable(users, "hod_users");
const actingHodUsers = aliasedTable(users, "acting_hod_users");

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
          searchParams.has("search")),
    );
    const limit = isPaginated
      ? parsePageLimit(searchParams?.get("limit") ?? null, 20, 100)
      : 0;
    const cursorParam = searchParams?.get("cursor") ?? null;
    const search = (searchParams?.get("search") ?? "").trim();

    let cursorCode: string | null = null;
    let cursorId: string | null = null;
    if (cursorParam) {
      const decoded = decodeKeysetCursor(cursorParam);
      if (!decoded) {
        return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      }
      cursorCode = decoded.v;
      cursorId = decoded.id;
    }

    const conditions: SQL[] = [];
    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      const searchOr = or(
        ilike(departments.name, pattern),
        ilike(departments.code, pattern),
      );
      if (searchOr) conditions.push(searchOr);
    }
    if (cursorCode !== null && cursorId) {
      const cursorClause = or(
        gt(departments.code, cursorCode),
        and(eq(departments.code, cursorCode), gt(departments.id, cursorId)),
      );
      if (cursorClause) conditions.push(cursorClause);
    }

    const [rows, memberCounts] = await withDbRetry((client) => {
      const baseQuery = client
        .select({
          id: departments.id,
          name: departments.name,
          code: departments.code,
          hodUserId: departments.hodUserId,
          actingHodUserId: departments.actingHodUserId,
          isActingHodActive: departments.isActingHodActive,
          actingHodToggledBy: departments.actingHodToggledBy,
          actingHodToggledAt: departments.actingHodToggledAt,
          isActive: departments.isActive,
          createdAt: departments.createdAt,
          hod: {
            id: hodUsers.id,
            fullName: hodUsers.fullName,
            email: hodUsers.email,
          },
          actingHod: {
            id: actingHodUsers.id,
            fullName: actingHodUsers.fullName,
            email: actingHodUsers.email,
          },
        })
        .from(departments)
        .leftJoin(hodUsers, eq(hodUsers.id, departments.hodUserId))
        .leftJoin(actingHodUsers, eq(actingHodUsers.id, departments.actingHodUserId));

      const filteredQuery =
        conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;
      const orderedQuery = filteredQuery.orderBy(
        asc(departments.code),
        asc(departments.id),
      );

      return Promise.all([
        isPaginated ? orderedQuery.limit(limit + 1) : orderedQuery,
        client
          .select({
            departmentId: departmentMembers.departmentId,
            count: sql<number>`count(*)::int`,
          })
          .from(departmentMembers)
          .where(eq(departmentMembers.status, "active"))
          .groupBy(departmentMembers.departmentId),
      ]);
    });

    const hasMore = isPaginated && rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow
        ? encodeKeysetCursor({ v: lastRow.code, id: lastRow.id })
        : null;

    const countByDeptId = new Map<string, number>();
    for (const row of memberCounts) {
      countByDeptId.set(row.departmentId, row.count);
    }

    const formatted = pageRows.map((r) => ({
      ...formatDepartment({
        ...r,
        hod: r.hod?.id ? r.hod : null,
        actingHod: r.actingHod?.id ? r.actingHod : null,
      }),
      team_count: countByDeptId.get(r.id) ?? 0,
    }));

    return NextResponse.json(
      { departments: formatted, nextCursor, hasMore },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[GET /api/admin/departments] Error:", err);
    return NextResponse.json({ error: "Failed to load departments" }, { status: 500 });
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
    const parsed = CreateDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid department data" },
        { status: 400 }
      );
    }

    const { name, code, hodUserId, actingHodUserId, isActive } = parsed.data;
    const normalizedCode = code.trim().toUpperCase();
    const nextHodUserId = hodUserId?.trim() || null;
    const nextActingHodUserId = actingHodUserId?.trim() || null;

    const createResult = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const validation = await validateHodAssignments({
          client: tx,
          departmentId: null,
          hodUserId: nextHodUserId,
          actingHodUserId: nextActingHodUserId,
        });
        if (!validation.ok) {
          return validation;
        }

        const [created] = await tx
          .insert(departments)
          .values({
            name: name.trim(),
            code: normalizedCode,
            hodUserId: nextHodUserId,
            actingHodUserId: nextActingHodUserId,
            isActive: isActive ?? true,
          })
          .returning();

        const assignedUserIds = [nextHodUserId, nextActingHodUserId].filter(
          (uid): uid is string => Boolean(uid)
        );
        if (assignedUserIds.length > 0) {
          await tx
            .update(users)
            .set({ departmentId: created.id })
            .where(inArray(users.id, assignedUserIds));
        }

        return { ok: true as const, department: created };
      })
    );

    if (!createResult.ok) {
      return NextResponse.json(
        { error: createResult.error },
        { status: createResult.status }
      );
    }

    return NextResponse.json(
      { success: true, department: formatDepartment(createResult.department) },
      { status: 201 }
    );
  } catch (err: unknown) {
    const mapped = mapDepartmentConstraintError(err);
    if (mapped) {
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }
    console.error("[POST /api/admin/departments] Error:", err);
    return NextResponse.json({ error: "Failed to create department" }, { status: 500 });
  }
}
