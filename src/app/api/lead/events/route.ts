import { NextResponse } from "next/server";
import { safeRevalidatePath } from "@/lib/revalidate";
import { getCurrentUser } from "@/lib/auth";
import { withDbRetry } from "@/lib/db";
import { events, communityMembers } from "@/db/schema";
import { eq, desc, inArray } from "drizzle-orm";
import { formatCampusEvent } from "@/db/adapters";
import { ProposeEventSchema } from "@/lib/validations";
import { validateTargetAudienceAgainstDb } from "@/lib/validations/validate-audience";
import { assertVenueSlotAvailableForTx } from "@/server/conflicts";
import { validateSubmissionPreconditions } from "@/server/workspace";
import { buildStage2Entities, submitOrResubmitProposalToStage2Tx } from "@/server/workflows";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function GET(request?: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }
    if (!session.isLead && !session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const url = request ? new URL(request.url) : null;
    const rawLimit = Number(url?.searchParams.get("limit"));
    const rawOffset = Number(url?.searchParams.get("offset"));
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 500) : 100;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

    const communityIds = session.leadCommunities.map((c) => c.id);

    if (!session.isAdmin && !session.isPrincipal && communityIds.length === 0) {
      return NextResponse.json({ events: [] });
    }

    const whereClause =
      session.isAdmin || session.isPrincipal
        ? undefined
        : inArray(events.communityId, communityIds);

    const rows = await withDbRetry((client) =>
      client.query.events.findMany({
        ...(whereClause ? { where: whereClause } : {}),
        orderBy: [desc(events.startTime)],
        limit,
        offset,
        with: {
          community: {
            columns: {
              id: true,
              name: true,
              slug: true,
              code: true,
              scope: true,
            },
            with: {
              members: {
                where: eq(communityMembers.role, "lead"),
                with: {
                  user: {
                    columns: {
                      id: true,
                      fullName: true,
                      email: true,
                    },
                  },
                },
              },
            },
          },
          venue: {
            columns: {
              id: true,
              name: true,
              building: true,
              capacity: true,
            },
          },
          creator: {
            columns: {
              id: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
          reviewer: {
            columns: {
              id: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
        },
      })
    );

    return NextResponse.json({ events: rows.map(formatCampusEvent) });
  } catch (err: unknown) {
    console.error("[GET /api/lead/events] Error:", err);
    return NextResponse.json({ error: "Failed to load lead events" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }
    if (!session.isLead && !session.isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = ProposeEventSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMsg = parsed.error.issues[0]?.message || "Invalid event proposal data";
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
      communityId: providedCommunityId,
    } = parsed.data;

    // Determine community id and enforce authorization if not admin
    let targetCommunityId = providedCommunityId;
    if (targetCommunityId) {
      if (!session.isAdmin && !session.leadCommunities.some((c) => c.id === targetCommunityId)) {
        return NextResponse.json(
          { error: "Forbidden: You are not authorized to propose events for this community." },
          { status: 403 }
        );
      }
    } else if (session.leadCommunities.length > 0) {
      targetCommunityId = session.leadCommunities[0].id;
    }

    if (!targetCommunityId) {
      return NextResponse.json(
        { error: "No community assigned to this lead." },
        { status: 400 }
      );
    }

    const audienceCheck = await validateTargetAudienceAgainstDb(targetAudience);
    if (!audienceCheck.valid) {
      return NextResponse.json(
        {
          error: `Unknown or inactive department code(s) in target audience: ${audienceCheck.invalidCodes.join(", ")}`,
        },
        { status: 400 },
      );
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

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

    // Generate unique slug
    let baseSlug = slugify(title);
    if (!baseSlug) baseSlug = "campus-event";
    const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const slotCheck = await assertVenueSlotAvailableForTx(tx, {
          venueId,
          startTime: startDate,
          endTime: endDate,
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

        const [inserted] = await tx
          .insert(events)
          .values({
            originType: "community",
            communityId: targetCommunityId,
            venueId,
            createdBy: session.userId,
            title: title.trim(),
            slug: uniqueSlug,
            description: description.trim(),
            category,
            targetAudience: targetAudience || ["All Students"],
            startTime: startDate,
            endTime: endDate,
            locationName: slotCheck.venueName,
            status: "pending_stage2",
            coverImageUrl: coverImageUrl || null,
            externalRegistrationUrl: externalRegistrationUrl || null,
          })
          .returning();

        const stage2Entities = buildStage2Entities(
          { entityType: "community", id: targetCommunityId },
          []
        );
        await submitOrResubmitProposalToStage2Tx(tx, {
          eventId: inserted.id,
          eventTitle: inserted.title,
          actorSession: session,
          stage2Entities,
        });

        return { ok: true as const, event: inserted };
      })
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    safeRevalidatePath("/admin");
    safeRevalidatePath("/lead");

    return NextResponse.json({ success: true, event: formatCampusEvent(result.event) });
  } catch (err: unknown) {
    console.error("[POST /api/lead/events] Error:", err);
    return NextResponse.json({ error: "Failed to submit event proposal" }, { status: 500 });
  }
}
