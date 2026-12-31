import { NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import {
  communityMembers,
  eventApprovals,
  eventMentors,
  eventStage2Approvals,
  events,
} from "@/db/schema";
import { formatCampusEvent } from "@/db/adapters";
import { isValidUuid, WorkspaceEventSchema } from "@/lib/validations";
import { validateAudienceDepartments } from "@/lib/validations/validate-audience";
import { safeRevalidatePath } from "@/lib/revalidate";
import {
  formatAudienceLabels,
  resolveEventAudience,
} from "@/lib/conflicts/audience";
import { assertVenueSlotAvailableForTx } from "@/server/conflicts";
import {
  buildStage2Entities,
  recordApprovalAudit,
  submitOrResubmitProposalToStage2Tx,
} from "@/server/workflows";
import {
  dispatchNotifications,
  getStage2NotificationUserIds,
} from "@/server/notifications";
import {
  canAccessWorkspaceEvent,
  canManageHostOrigin,
  canManageWorkspaceEvent,
  hasWorkspaceAccess,
  validateSubmissionPreconditions,
  verifyHostEntitiesExist,
} from "@/server/workspace";

const EDITABLE_STATUSES = [
  "draft",
  "rejected",
  "needs_reschedule",
  "pending_stage2",
] as const;
const DELETABLE_STATUSES = [
  "draft",
  "rejected",
  "needs_reschedule",
  "pending_stage2",
] as const;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    if (!hasWorkspaceAccess(session)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid event ID" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const row = await withDbRetry((client) =>
      client.query.events.findFirst({
        where: eq(events.id, id),
        with: {
          community: {
            columns: {
              id: true,
              name: true,
              slug: true,
              code: true,
              scope: true,
              category: true,
            },
            with: {
              members: {
                where: eq(communityMembers.role, "lead"),
                with: {
                  user: {
                    columns: { id: true, fullName: true, email: true },
                  },
                },
              },
            },
          },
          department: {
            columns: {
              id: true,
              name: true,
              code: true,
              isActingHodActive: true,
              isActive: true,
            },
          },
          venue: {
            columns: { id: true, name: true, building: true, capacity: true },
          },
          creator: {
            columns: { id: true, fullName: true, email: true, role: true },
          },
          reviewer: {
            columns: { id: true, fullName: true, email: true, role: true },
          },
          stage2Approvals: {
            with: {
              department: { columns: { id: true, name: true, code: true } },
              community: { columns: { id: true, name: true, code: true } },
            },
          },
          approvals: {
            orderBy: [asc(eventApprovals.createdAt)],
          },
          mentors: true,
          report: true,
        },
      }),
    );

    if (!row) {
      return NextResponse.json(
        { error: "Event not found" },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    if (!canAccessWorkspaceEvent(session, row)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { event: formatCampusEvent(row) },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[GET /api/workspace/events/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to load event" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 },
      );
    }
    if (!hasWorkspaceAccess(session)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 },
      );
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
    }
    const rawBody = await request.json().catch(() => null);
    const parsed = WorkspaceEventSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Invalid proposal update data",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const audience = resolveEventAudience({
      audience: data.audience,
      targetAudience: data.targetAudience,
    });
    const primaryCommunityId =
      data.originType === "community" ? data.communityId! : null;
    const primaryDepartmentId =
      data.originType === "department" ? data.departmentId! : null;

    if (
      !canManageHostOrigin(
        session,
        data.originType,
        primaryCommunityId,
        primaryDepartmentId,
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to assign this host." },
        { status: 403 },
      );
    }

    const isSubmitting = data.action !== "draft";
    const startDate = new Date(data.startTime);
    const endDate = new Date(data.endTime);

    const primaryHost =
      data.originType === "community"
        ? { entityType: "community" as const, id: primaryCommunityId! }
        : { entityType: "department" as const, id: primaryDepartmentId! };

    const audienceCheck = await validateAudienceDepartments(audience.departments);
    if (!audienceCheck.valid) {
      return NextResponse.json(
        {
          error: `Unknown or inactive department code(s) in target audience: ${audienceCheck.invalidCodes.join(", ")}`,
        },
        { status: 400 },
      );
    }

    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(events)
          .where(eq(events.id, id))
          .for("update")
          .limit(1);

        if (!existing) {
          return { ok: false as const, status: 404, error: "Event not found." };
        }
        if (!canManageWorkspaceEvent(session, existing)) {
          return {
            ok: false as const,
            status: 403,
            error: "Forbidden: You cannot modify this event proposal.",
          };
        }
        if (
          !EDITABLE_STATUSES.includes(
            existing.status as (typeof EDITABLE_STATUSES)[number],
          )
        ) {
          return {
            ok: false as const,
            status: 409,
            error: `Events in '${existing.status}' status cannot be edited directly.`,
          };
        }

        if (isSubmitting) {
          const precheck = await validateSubmissionPreconditions(
            tx,
            session,
            startDate,
          );
          if (!precheck.ok) {
            return {
              ok: false as const,
              status: precheck.status,
              error: precheck.error,
              code: precheck.code,
              overdueReports: precheck.overdueReports,
            };
          }
        }

        const missingErr = await verifyHostEntitiesExist(tx, [
          primaryHost,
          ...data.coHosts,
        ]);
        if (missingErr) {
          return { ok: false as const, status: 404, error: missingErr };
        }

        let locationName = "Online";
        const effectiveVenueId = data.isVirtual ? null : data.venueId || null;
        if (effectiveVenueId) {
          const slotCheck = await assertVenueSlotAvailableForTx(tx, {
            venueId: effectiveVenueId,
            startTime: startDate,
            endTime: endDate,
            excludeEventId: id,
          });
          if (!slotCheck.ok) {
            if (slotCheck.reason === "venue_not_found") {
              return {
                ok: false as const,
                status: 404,
                error: "Selected venue not found.",
              };
            }
            if (slotCheck.reason === "venue_inactive") {
              return {
                ok: false as const,
                status: 400,
                error: "Selected venue is inactive.",
              };
            }
            return {
              ok: false as const,
              status: 409,
              error: slotCheck.collidingEvent
                ? `Venue conflict: "${slotCheck.collidingEvent.title}" overlaps this slot.`
                : "This venue is already booked for the selected slot.",
            };
          }
          locationName = slotCheck.venueName;
        }

        await tx
          .update(events)
          .set({
            originType: data.originType,
            communityId: primaryCommunityId,
            departmentId: primaryDepartmentId,
            venueId: effectiveVenueId,
            title: data.title.trim(),
            description: data.description.trim(),
            category: data.category,
            audience,
            targetAudience: formatAudienceLabels(audience),
            startTime: startDate,
            endTime: endDate,
            locationName,
            isVirtual: Boolean(data.isVirtual),
            virtualLink: data.isVirtual ? data.virtualLink || null : null,
            coverImageUrl: data.coverImageUrl || null,
            externalRegistrationUrl: data.externalRegistrationUrl || null,
            estimatedBudget: String(data.estimatedBudget ?? 0),
            fundingSource: data.fundingSource || "No Cost",
            status: isSubmitting ? "pending_stage2" : "draft",
            rejectionReason: null,
            reviewedBy: null,
            updatedAt: new Date(),
          })
          .where(eq(events.id, id));

        await tx
          .delete(eventMentors)
          .where(
            and(
              eq(eventMentors.eventId, id),
              eq(eventMentors.phase, "planned"),
            ),
          );
        if (data.mentors.length > 0) {
          await tx.insert(eventMentors).values(
            data.mentors.map((m) => ({
              eventId: id,
              name: m.name.trim(),
              roleTitle: m.roleTitle.trim(),
              organization: m.organization.trim(),
              mentorType: m.mentorType,
              phase: "planned",
            })),
          );
        }

        const wasPendingStage2 = existing.status === "pending_stage2";
        const previousStage2Rows = wasPendingStage2
          ? await tx
              .select({
                entityType: eventStage2Approvals.entityType,
                departmentId: eventStage2Approvals.departmentId,
                communityId: eventStage2Approvals.communityId,
                approvalStatus: eventStage2Approvals.approvalStatus,
              })
              .from(eventStage2Approvals)
              .where(eq(eventStage2Approvals.eventId, id))
          : [];

        const stage2Entities = buildStage2Entities(primaryHost, data.coHosts);
        if (isSubmitting) {
          await submitOrResubmitProposalToStage2Tx(tx, {
            eventId: id,
            eventTitle: data.title.trim(),
            actorSession: session,
            stage2Entities,
          });

          const nextStage2Keys = new Set(
            stage2Entities.map((entity) =>
              entity.entityType === "community"
                ? `community:${entity.communityId}`
                : `department:${entity.departmentId}`,
            ),
          );
          const previouslyApprovedRows = previousStage2Rows.filter(
            (row) => row.approvalStatus === "approved",
          );
          const retainedApprovedRows = previouslyApprovedRows.filter((row) => {
            const key =
              row.entityType === "community"
                ? `community:${row.communityId}`
                : `department:${row.departmentId}`;
            return nextStage2Keys.has(key);
          });
          if (previouslyApprovedRows.length > 0) {
            await recordApprovalAudit(tx, {
              eventId: id,
              stage: "workspace",
              action: "stage2_approvals_reset",
              actorSession: session,
              remarks: `Edited pending proposal; reset ${previouslyApprovedRows.length} prior Stage 2 approval(s).`,
            });

            if (retainedApprovedRows.length > 0) {
              const resetRecipients = await getStage2NotificationUserIds(
                tx,
                retainedApprovedRows.map((row) => ({
                  entityType:
                    row.entityType === "community" ? "community" : "department",
                  departmentId: row.departmentId,
                  communityId: row.communityId,
                })),
              );
              await dispatchNotifications(
                tx,
                resetRecipients.map((userId) => ({
                  userId,
                  eventId: id,
                  type: "stage2_approval_reset",
                  title: "Proposal Edited — Re-Approval Needed",
                  message: `"${data.title.trim()}" was edited after your approval and needs your Stage 2 review again.`,
                })),
              );
            }
          }
        } else {
          await tx
            .delete(eventStage2Approvals)
            .where(eq(eventStage2Approvals.eventId, id));
          if (stage2Entities.length > 0) {
            await tx.insert(eventStage2Approvals).values(
              stage2Entities.map((entity) => ({
                eventId: id,
                entityType: entity.entityType,
                departmentId: entity.departmentId,
                communityId: entity.communityId,
                isPrimary: entity.isPrimary,
                approvalStatus: "pending",
                reportVerifyStatus: "pending",
              })),
            );
          }

          if (wasPendingStage2) {
            await recordApprovalAudit(tx, {
              eventId: id,
              stage: "workspace",
              action: "withdrawn_to_draft",
              actorSession: session,
              remarks: "Organizer moved pending proposal back to draft.",
            });

            const stage2Recipients = await getStage2NotificationUserIds(
              tx,
              previousStage2Rows.map((row) => ({
                entityType:
                  row.entityType === "community" ? "community" : "department",
                departmentId: row.departmentId,
                communityId: row.communityId,
              })),
            );
            await dispatchNotifications(
              tx,
              stage2Recipients.map((userId) => ({
                userId,
                eventId: id,
                type: "stage2_withdrawn",
                title: "Proposal Moved Back to Draft",
                message: `"${data.title.trim()}" was withdrawn from Stage 2 review by the organizer.`,
              })),
            );
          }
        }

        const [updated] = await tx
          .select()
          .from(events)
          .where(eq(events.id, id))
          .limit(1);
        return { ok: true as const, event: updated };
      }),
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          ...("code" in result && result.code ? { code: result.code } : {}),
          ...("overdueReports" in result && result.overdueReports
            ? { overdueReports: result.overdueReports }
            : {}),
        },
        { status: result.status },
      );
    }

    safeRevalidatePath("/lead");
    safeRevalidatePath("/hod");
    safeRevalidatePath("/fic");

    return NextResponse.json({
      success: true,
      event: formatCampusEvent(result.event),
    });
  } catch (err: unknown) {
    console.error("[PUT /api/workspace/events/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to update event proposal" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 },
      );
    }
    if (!hasWorkspaceAccess(session)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 },
      );
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
    }

    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const [existing] = await tx
          .select({
            id: events.id,
            title: events.title,
            createdBy: events.createdBy,
            coordinatorId: events.coordinatorId,
            communityId: events.communityId,
            departmentId: events.departmentId,
            status: events.status,
          })
          .from(events)
          .where(eq(events.id, id))
          .for("update")
          .limit(1);

        if (!existing) {
          return { ok: false as const, status: 404, error: "Event not found" };
        }
        if (!canManageWorkspaceEvent(session, existing)) {
          return {
            ok: false as const,
            status: 403,
            error: "Forbidden: You are not authorized to withdraw this proposal.",
          };
        }
        if (
          !DELETABLE_STATUSES.includes(
            existing.status as (typeof DELETABLE_STATUSES)[number],
          )
        ) {
          return {
            ok: false as const,
            status: 400,
            error: `Events in '${existing.status}' status cannot be deleted. Cancel published events instead.`,
          };
        }

        const pendingStage2Rows =
          existing.status === "pending_stage2"
            ? await tx
                .select({
                  entityType: eventStage2Approvals.entityType,
                  departmentId: eventStage2Approvals.departmentId,
                  communityId: eventStage2Approvals.communityId,
                })
                .from(eventStage2Approvals)
                .where(eq(eventStage2Approvals.eventId, id))
            : [];

        const stage2Recipients =
          pendingStage2Rows.length > 0
            ? await getStage2NotificationUserIds(
                tx,
                pendingStage2Rows.map((row) => ({
                  entityType:
                    row.entityType === "community" ? "community" : "department",
                  departmentId: row.departmentId,
                  communityId: row.communityId,
                })),
              )
            : [];

        const [deleted] = await tx
          .delete(events)
          .where(
            and(
              eq(events.id, id),
              inArray(events.status, [...DELETABLE_STATUSES]),
            ),
          )
          .returning({ id: events.id });

        if (!deleted) {
          return {
            ok: false as const,
            status: 404,
            error: "Event is no longer withdrawable.",
          };
        }

        if (stage2Recipients.length > 0) {
          await dispatchNotifications(
            tx,
            stage2Recipients.map((userId) => ({
              userId,
              // Event row was deleted, so omit eventId to avoid FK / cascade loss.
              eventId: null,
              type: "stage2_withdrawn",
              title: "Pending Proposal Withdrawn",
              message: `"${existing.title}" was withdrawn by the organizer and removed from your Stage 2 queue.`,
            })),
          );
        }

        return { ok: true as const };
      }),
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    safeRevalidatePath("/lead");
    safeRevalidatePath("/hod");
    safeRevalidatePath("/fic");

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: unknown) {
    console.error("[DELETE /api/workspace/events/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to withdraw proposal" },
      { status: 500 },
    );
  }
}
