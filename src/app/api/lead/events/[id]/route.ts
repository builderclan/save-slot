import { NextResponse } from "next/server";
import { safeRevalidatePath } from "@/lib/revalidate";
import { getCurrentUser } from "@/lib/auth";
import { withDbRetry } from "@/lib/db";
import { events } from "@/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { formatCampusEvent } from "@/db/adapters";
import { ProposeEventSchema } from "@/lib/validations";
import { validateTargetAudienceAgainstDb } from "@/lib/validations/validate-audience";
import { assertVenueSlotAvailableForTx } from "@/server/conflicts";
import { validateSubmissionPreconditions } from "@/server/workspace";
import { buildStage2Entities, submitOrResubmitProposalToStage2Tx } from "@/server/workflows";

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
    if (!session.isLead && !session.isAdmin) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 },
      );
    }

    const { id } = await params;

    // Check if event exists and lead is authorized
    const [existingEvent] = await withDbRetry((client) =>
      client.select().from(events).where(eq(events.id, id)).limit(1),
    );

    if (!existingEvent) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    // Authorize lead for this event's community
    if (
      !session.isAdmin &&
      !session.leadCommunities.some((c) => c.id === existingEvent.communityId)
    ) {
      return NextResponse.json(
        {
          error:
            "Forbidden: You are not authorized to edit events for this community.",
        },
        { status: 403 },
      );
    }

    // Published events cannot be modified directly by leads
    if (existingEvent.status === "published") {
      return NextResponse.json(
        {
          error:
            "Published events cannot be modified directly. Please contact a campus administrator.",
        },
        { status: 400 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = ProposeEventSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMsg =
        parsed.error.issues[0]?.message || "Invalid event proposal data";
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    const {
      title,
      category,
      targetAudience,
      venueId,
      startTime,
      endTime,
      description,
      coverImageUrl,
      externalRegistrationUrl,
    } = parsed.data;

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

    const audienceCheck = await validateTargetAudienceAgainstDb(targetAudience);
    if (!audienceCheck.valid) {
      return NextResponse.json(
        {
          error: `Unknown or inactive department code(s) in target audience: ${audienceCheck.invalidCodes.join(", ")}`,
        },
        { status: 400 },
      );
    }

    const precheck = await withDbRetry((client) =>
      validateSubmissionPreconditions(client, session, startDate)
    );
    if (!precheck.ok) {
      return NextResponse.json(
        {
          error: precheck.error,
          code: precheck.code,
          ...(precheck.overdueReports ? { overdueReports: precheck.overdueReports } : {}),
        },
        { status: precheck.status }
      );
    }

    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const slotCheck = await assertVenueSlotAvailableForTx(tx, {
          venueId,
          startTime: startDate,
          endTime: endDate,
          excludeEventId: id,
        });

        if (!slotCheck.ok) {
          if (slotCheck.reason === "venue_not_found") {
            return { ok: false as const, status: 404, error: "Selected venue not found." };
          }
          if (slotCheck.reason === "venue_inactive") {
            return { ok: false as const, status: 400, error: "Selected venue is inactive." };
          }
          return {
            ok: false as const,
            status: 409,
            error: "Conflict: This venue is already booked for the selected time slot.",
          };
        }

        const [updated] = await tx
          .update(events)
          .set({
            title: title.trim(),
            description: description.trim(),
            category,
            targetAudience: targetAudience || ["All Students"],
            venueId,
            startTime: startDate,
            endTime: endDate,
            locationName: slotCheck.venueName,
            coverImageUrl: coverImageUrl || null,
            externalRegistrationUrl: externalRegistrationUrl || null,
            status: "pending_stage2",
            rejectionReason: null,
            reviewedBy: null,
            updatedAt: new Date(),
          })
          .where(and(eq(events.id, id), ne(events.status, "published")))
          .returning();

        if (!updated) {
          return { ok: false as const, status: 404, error: "Event not found" };
        }

        if (updated.communityId) {
          const stage2Entities = buildStage2Entities(
            { entityType: "community", id: updated.communityId },
            []
          );
          await submitOrResubmitProposalToStage2Tx(tx, {
            eventId: id,
            eventTitle: updated.title,
            actorSession: session,
            stage2Entities,
          });
        }

        return { ok: true as const, event: updated };
      })
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    safeRevalidatePath("/");
    safeRevalidatePath("/lead");
    safeRevalidatePath("/admin");

    return NextResponse.json({
      success: true,
      event: formatCampusEvent(result.event),
    });
  } catch (err: unknown) {
    console.error("[PUT /api/lead/events/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to update event proposal" },
      { status: 500 },
    );
  }
}

export async function DELETE(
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
    if (!session.isLead && !session.isAdmin) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 },
      );
    }

    const { id } = await params;

    // Check if event exists and lead is authorized
    const [existingEvent] = await withDbRetry((client) =>
      client
        .select({
          id: events.id,
          communityId: events.communityId,
          status: events.status,
        })
        .from(events)
        .where(eq(events.id, id))
        .limit(1),
    );

    if (!existingEvent) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    // Authorize lead for this event's community
    if (
      !session.isAdmin &&
      !session.leadCommunities.some((c) => c.id === existingEvent.communityId)
    ) {
      return NextResponse.json(
        {
          error:
            "Forbidden: You are not authorized to withdraw events for this community.",
        },
        { status: 403 },
      );
    }

    // Prevent deletion of published events
    if (existingEvent.status === "published") {
      return NextResponse.json(
        {
          error:
            "Published events cannot be withdrawn. Please request cancellation from administration.",
        },
        { status: 400 },
      );
    }

    const [deleted] = await withDbRetry((client) =>
      client
        .delete(events)
        .where(and(eq(events.id, id), ne(events.status, "published")))
        .returning({ id: events.id }),
    );

    if (!deleted) {
      return NextResponse.json(
        { error: "Event not found or no longer withdrawable" },
        { status: 404 },
      );
    }

    safeRevalidatePath("/");
    safeRevalidatePath("/lead");
    safeRevalidatePath("/admin");

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: unknown) {
    console.error("[DELETE /api/lead/events/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to withdraw event proposal" },
      { status: 500 },
    );
  }
}
