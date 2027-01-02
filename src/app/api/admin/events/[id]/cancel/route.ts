import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { recordAdminAudit } from "@/server/audit";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { eventStage2Approvals, events } from "@/db/schema";
import { formatCampusEvent } from "@/db/adapters";
import { CancelEventSchema, isValidUuid } from "@/lib/validations";
import { safeRevalidatePath } from "@/lib/revalidate";
import { recordApprovalAudit } from "@/server/workflows";
import {
  dispatchNotifications,
  getExecutiveUserIds,
  getStage2NotificationUserIds,
} from "@/server/notifications";

const ADMIN_CANCELLABLE_STATUSES = new Set(["published", "needs_reschedule"]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    if (!session.isAdmin) {
      return NextResponse.json(
        { error: "Unauthorized admin access" },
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

    const rawBody = await request.json().catch(() => null);
    const parsed = CancelEventSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Cancellation reason is required",
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const reason = parsed.data.cancellationReason.trim();

    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(events)
          .where(eq(events.id, id))
          .for("update")
          .limit(1);

        if (!existing) {
          return {
            ok: false as const,
            status: 404 as const,
            error: "Event not found.",
          };
        }

        if (!ADMIN_CANCELLABLE_STATUSES.has(existing.status)) {
          return {
            ok: false as const,
            status: 409 as const,
            error: `Only published or reschedule-pending events can be cancelled (currently '${existing.status}').`,
          };
        }

        const [updated] = await tx
          .update(events)
          .set({
            status: "cancelled",
            cancellationReason: reason,
            updatedAt: new Date(),
          })
          .where(eq(events.id, id))
          .returning();

        await recordApprovalAudit(tx, {
          eventId: id,
          stage: "workspace",
          action: "cancelled",
          actorSession: session,
          remarks: reason,
        });

        await recordAdminAudit(tx, {
          actorSession: session,
          action: "event.cancelled",
          targetType: "event",
          targetId: id,
          metadata: {
            title: existing.title,
            previousStatus: existing.status,
            referenceNumber: existing.referenceNumber,
            originType: existing.originType,
            reason,
          },
        });

        const stage2Rows = await tx
          .select({
            entityType: eventStage2Approvals.entityType,
            departmentId: eventStage2Approvals.departmentId,
            communityId: eventStage2Approvals.communityId,
          })
          .from(eventStage2Approvals)
          .where(eq(eventStage2Approvals.eventId, id));

        const [stage2Recipients, executiveRecipients] = await Promise.all([
          getStage2NotificationUserIds(
            tx,
            stage2Rows.map((s) => ({
              entityType:
                s.entityType === "community" ? "community" : "department",
              departmentId: s.departmentId,
              communityId: s.communityId,
            })),
          ),
          getExecutiveUserIds(tx),
        ]);

        const recipients = Array.from(
          new Set([
            ...stage2Recipients,
            ...executiveRecipients,
            ...(existing.createdBy ? [existing.createdBy] : []),
          ]),
        );

        if (recipients.length > 0) {
          await dispatchNotifications(
            tx,
            recipients.map((userId) => ({
              userId,
              eventId: id,
              type: "event_cancelled",
              title: "Event Cancelled by IT Admin",
              message: `"${existing.title}" was cancelled by IT Admin: ${reason}`,
            })),
          );
        }

        return { ok: true as const, event: updated };
      }),
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/lead");
    safeRevalidatePath("/principal");

    return NextResponse.json(
      { success: true, event: formatCampusEvent(result.event) },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[POST /api/admin/events/[id]/cancel] Error:", err);
    return NextResponse.json(
      { error: "Failed to cancel event" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
