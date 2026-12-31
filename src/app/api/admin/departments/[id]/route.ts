import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { recordAdminAudit } from "@/server/audit";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { departmentMembers, departments, eventStage2Approvals, events, users } from "@/db/schema";
import { formatDepartment } from "@/db/adapters";
import { isValidUuid, UpdateDepartmentSchema } from "@/lib/validations";
import { aliasedTable, and, asc, desc, eq } from "drizzle-orm";
import {
  mapDepartmentConstraintError,
  validateHodAssignments,
} from "@/server/departments/hod-validation";

const hodUsers = aliasedTable(users, "hod_users");
const actingHodUsers = aliasedTable(users, "acting_hod_users");

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid department ID" }, { status: 400 });
    }

    const result = await withDbRetry(async (client) => {
      const [deptRows, memberRows, userRows, eventRows] = await Promise.all([
        client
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
          .leftJoin(actingHodUsers, eq(actingHodUsers.id, departments.actingHodUserId))
          .where(eq(departments.id, id))
          .limit(1),
        client
          .select({
            id: departmentMembers.id,
            userId: departmentMembers.userId,
            role: departmentMembers.role,
            fullName: users.fullName,
            email: users.email,
            userRole: users.role,
            designation: users.designation,
          })
          .from(departmentMembers)
          .innerJoin(users, eq(users.id, departmentMembers.userId))
          .where(
            and(
              eq(departmentMembers.departmentId, id),
              eq(departmentMembers.status, "active")
            )
          )
          .orderBy(asc(users.fullName)),
        client
          .select({
            id: users.id,
            fullName: users.fullName,
            email: users.email,
            role: users.role,
            designation: users.designation,
            isActive: users.isActive,
          })
          .from(users)
          .where(eq(users.departmentId, id))
          .orderBy(asc(users.fullName))
          .limit(21),
        client
          .select({
            id: events.id,
            title: events.title,
            slug: events.slug,
            category: events.category,
            startTime: events.startTime,
            endTime: events.endTime,
            locationName: events.locationName,
            status: events.status,
          })
          .from(events)
          .where(eq(events.departmentId, id))
          .orderBy(desc(events.startTime))
          .limit(15),
      ]);

      return { deptRows, memberRows, userRows, eventRows };
    });

    const row = result.deptRows[0];
    if (!row) {
      return NextResponse.json({ error: "Department not found" }, { status: 404 });
    }

    const department = formatDepartment({
      ...row,
      hod: row.hod?.id ? row.hod : null,
      actingHod: row.actingHod?.id ? row.actingHod : null,
    });

    return NextResponse.json({
      department: {
        ...department,
        team_count: result.memberRows.length,
      },
      teamMembers: result.memberRows.map((m) => ({
        id: m.id,
        user_id: m.userId,
        role: m.role,
        full_name: m.fullName,
        email: m.email,
        user_role: m.userRole,
        designation: m.designation ?? null,
      })),
      users: result.userRows.slice(0, 20).map((u) => ({
        id: u.id,
        full_name: u.fullName,
        email: u.email,
        role: u.role,
        designation: u.designation ?? null,
        is_active: u.isActive,
      })),
      hasMoreUsers: result.userRows.length > 20,
      events: result.eventRows.map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug,
        category: e.category,
        start_time: e.startTime.toISOString(),
        end_time: e.endTime.toISOString(),
        location_name: e.locationName,
        status: e.status,
      })),
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/admin/departments/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to load department" }, { status: 500 });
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
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid department ID" }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    const parsed = UpdateDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid department update data" },
        { status: 400 }
      );
    }

    const [existing] = await withDbRetry((client) =>
      client.select().from(departments).where(eq(departments.id, id)).limit(1)
    );
    if (!existing) {
      return NextResponse.json({ error: "Department not found" }, { status: 404 });
    }

    // P/VP may only perform emergency Acting HOD toggle; structural edits belong to Admin
    if (!session.isAdmin) {
      if (
        parsed.data.isActingHodActive === undefined ||
        parsed.data.actingHodUserId !== undefined
      ) {
        return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
      }
      const toggleResult = await withDbRetry((client) =>
        client.transaction(async (tx) => {
          const [lockedDept] = await tx
            .select()
            .from(departments)
            .where(eq(departments.id, id))
            .for("update")
            .limit(1);
          if (!lockedDept) {
            return { ok: false as const, status: 404 as const, error: "Department not found" };
          }
          if (parsed.data.isActingHodActive && !lockedDept.actingHodUserId) {
            return {
              ok: false as const,
              status: 400 as const,
              error: "Cannot activate Acting HOD without an assigned Acting HOD user.",
            };
          }
          const [row] = await tx
            .update(departments)
            .set({
              isActingHodActive: parsed.data.isActingHodActive,
              actingHodToggledBy: session.userId,
              actingHodToggledAt: new Date(),
            })
            .where(eq(departments.id, id))
            .returning();
          await recordAdminAudit(tx, {
            actorSession: session,
            action: "department.acting_hod_toggled",
            targetType: "department",
            targetId: id,
            metadata: {
              code: row.code,
              isActingHodActive: parsed.data.isActingHodActive,
            },
          });
          return { ok: true as const, department: row };
        })
      );
      if (!toggleResult.ok) {
        return NextResponse.json(
          { error: toggleResult.error },
          { status: toggleResult.status }
        );
      }
      return NextResponse.json({
        success: true,
        department: formatDepartment(toggleResult.department),
      });
    }

    const updateData: Partial<typeof departments.$inferInsert> = {};
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name.trim();
    if (parsed.data.code !== undefined) updateData.code = parsed.data.code.trim().toUpperCase();
    if (parsed.data.hodUserId !== undefined) {
      updateData.hodUserId = parsed.data.hodUserId?.trim() || null;
    }
    if (parsed.data.actingHodUserId !== undefined) {
      updateData.actingHodUserId = parsed.data.actingHodUserId?.trim() || null;
    }
    if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
    if (parsed.data.isActingHodActive !== undefined) {
      const targetActingHod =
        parsed.data.actingHodUserId !== undefined
          ? parsed.data.actingHodUserId?.trim() || null
          : existing.actingHodUserId;
      if (parsed.data.isActingHodActive && !targetActingHod) {
        return NextResponse.json(
          { error: "Assign an Acting HOD user before activating Acting HOD mode." },
          { status: 400 }
        );
      }
      updateData.isActingHodActive = parsed.data.isActingHodActive;
      updateData.actingHodToggledBy = session.userId;
      updateData.actingHodToggledAt = new Date();
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    const shouldValidateHod =
      updateData.hodUserId !== undefined ||
      updateData.actingHodUserId !== undefined;

    const updateResult = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        if (shouldValidateHod) {
          const [freshDept] = await tx
            .select({
              hodUserId: departments.hodUserId,
              actingHodUserId: departments.actingHodUserId,
            })
            .from(departments)
            .where(eq(departments.id, id))
            .for("no key update")
            .limit(1);

          if (!freshDept) {
            return {
              ok: false as const,
              status: 404 as const,
              error: "Department not found",
            };
          }

          const effectiveHodUserId =
            updateData.hodUserId !== undefined
              ? updateData.hodUserId ?? null
              : freshDept.hodUserId ?? null;
          const effectiveActingHodUserId =
            updateData.actingHodUserId !== undefined
              ? updateData.actingHodUserId ?? null
              : freshDept.actingHodUserId ?? null;

          const validation = await validateHodAssignments({
            client: tx,
            departmentId: id,
            hodUserId: effectiveHodUserId,
            actingHodUserId: effectiveActingHodUserId,
          });
          if (!validation.ok) {
            return validation;
          }
        }

        const [updated] = await tx
          .update(departments)
          .set(updateData)
          .where(eq(departments.id, id))
          .returning();

        if (!updated) {
          return {
            ok: false as const,
            status: 404 as const,
            error: "Department not found",
          };
        }

        await recordAdminAudit(tx, {
          actorSession: session,
          action:
            parsed.data.isActingHodActive !== undefined
              ? "department.acting_hod_toggled"
              : "department.updated",
          targetType: "department",
          targetId: id,
          metadata: {
            code: updated.code,
            changedFields: Object.keys(updateData),
            ...(parsed.data.isActingHodActive !== undefined
              ? { isActingHodActive: parsed.data.isActingHodActive }
              : {}),
          },
        });

        return { ok: true as const, department: updated };
      })
    );

    if (!updateResult.ok) {
      return NextResponse.json(
        { error: updateResult.error },
        { status: updateResult.status }
      );
    }

    return NextResponse.json({
      success: true,
      department: formatDepartment(updateResult.department),
    });
  } catch (err: unknown) {
    const mapped = mapDepartmentConstraintError(err);
    if (mapped) {
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }
    console.error("[PATCH /api/admin/departments/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to update department" }, { status: 500 });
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
      return NextResponse.json({ error: "Invalid department ID" }, { status: 400 });
    }

    const deleteResult = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const [lockedDept] = await tx
          .select({ id: departments.id, code: departments.code })
          .from(departments)
          .where(eq(departments.id, id))
          .for("update")
          .limit(1);

        if (!lockedDept) {
          return { ok: false as const, status: 404 as const, error: "Department not found" };
        }

        const [linkedEvent] = await tx
          .select({ id: events.id })
          .from(events)
          .where(eq(events.departmentId, id))
          .limit(1);

        if (linkedEvent) {
          return {
            ok: false as const,
            status: 400 as const,
            error:
              "Cannot delete department with linked events. Deactivate the department instead.",
          };
        }

        const [linkedCoHost] = await tx
          .select({ id: eventStage2Approvals.id })
          .from(eventStage2Approvals)
          .where(eq(eventStage2Approvals.departmentId, id))
          .limit(1);

        if (linkedCoHost) {
          return {
            ok: false as const,
            status: 400 as const,
            error:
              "Cannot delete department with co-hosted event approval history. Deactivate the department instead.",
          };
        }

        await tx.delete(departments).where(eq(departments.id, id));
        await recordAdminAudit(tx, {
          actorSession: session,
          action: "department.deleted",
          targetType: "department",
          targetId: id,
          metadata: { code: lockedDept.code },
        });
        return { ok: true as const };
      })
    );

    if (!deleteResult.ok) {
      return NextResponse.json(
        { error: deleteResult.error },
        { status: deleteResult.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, deletedId: id },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/departments/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to delete department" }, { status: 500 });
  }
}
