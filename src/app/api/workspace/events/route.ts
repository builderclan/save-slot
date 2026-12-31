import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { eventMentors, eventStage2Approvals, events } from "@/db/schema";
import { formatCampusEvent } from "@/db/adapters";
import { WorkspaceEventSchema } from "@/lib/validations";
import { validateAudienceDepartments } from "@/lib/validations/validate-audience";
import { safeRevalidatePath } from "@/lib/revalidate";
import {
  formatAudienceLabels,
  resolveEventAudience,
} from "@/lib/conflicts/audience";
import { decodeKeysetCursor } from "@/server/admin/cursor";
import { getOverdueClosureEvents } from "@/server/reports/overdue";
import { assertVenueSlotAvailableForTx } from "@/server/conflicts";
import {
  buildStage2Entities,
  submitOrResubmitProposalToStage2Tx,
} from "@/server/workflows";
import {
  canManageHostOrigin,
  canSubmitClosureReport,
  fetchWorkspaceEvents,
  fetchWorkspaceEventsPage,
  getReadableDepartmentIds,
  hasWorkspaceAccess,
  slugifyTitle,
  validateSubmissionPreconditions,
  verifyHostEntitiesExist,
} from "@/server/workspace";

const workspaceListQuerySchema = z.object({
  status: z
    .enum([
      "all",
      "action",
      "pending",
      "published",
      "draft",
      "completed",
      "cancelled",
    ])
    .default("all"),
  category: z.string().max(64).default("all"),
  search: z.string().max(200).default(""),
  communityId: z.string().uuid().optional(),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  sort: z
    .enum(["priority", "date-desc", "date-asc", "created-desc", "title-asc"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(512).optional(),
});

export async function GET(request?: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }
    if (!hasWorkspaceAccess(session)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const searchParams = request ? new URL(request.url).searchParams : null;
    const isPaginated = Boolean(
      searchParams &&
        (searchParams.has("limit") ||
          searchParams.has("cursor") ||
          searchParams.has("status") ||
          searchParams.has("category") ||
          searchParams.has("search") ||
          searchParams.has("communityId") ||
          searchParams.has("sortDir") ||
          searchParams.has("sort")),
    );

    if (isPaginated && searchParams) {
      const parsed = workspaceListQuerySchema.safeParse({
        status: searchParams.get("status") ?? undefined,
        category: searchParams.get("category") ?? undefined,
        search: searchParams.get("search") ?? undefined,
        communityId: searchParams.get("communityId") ?? undefined,
        sortDir: searchParams.get("sortDir") ?? undefined,
        sort: searchParams.get("sort") ?? undefined,
        limit: searchParams.get("limit") ?? undefined,
        cursor: searchParams.get("cursor") ?? undefined,
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid query parameters" },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }

      const effectiveSort =
        parsed.data.sort ??
        (parsed.data.sortDir === "asc" ? "date-asc" : "date-desc");
      let cursorValue: string | null = null;
      let cursorId: string | null = null;
      if (parsed.data.cursor) {
        const decoded = decodeKeysetCursor(parsed.data.cursor);
        if (!decoded) {
          return NextResponse.json(
            { error: "Invalid cursor" },
            { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
          );
        }
        if (effectiveSort === "priority") {
          const sepIdx = decoded.v.indexOf("|");
          const rank = Number(decoded.v.slice(0, sepIdx));
          const parsedDate =
            sepIdx !== -1 ? new Date(decoded.v.slice(sepIdx + 1)) : null;
          if (
            !Number.isInteger(rank) ||
            rank < 0 ||
            rank > 2 ||
            !parsedDate ||
            Number.isNaN(parsedDate.getTime())
          ) {
            return NextResponse.json(
              { error: "Invalid cursor" },
              { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
            );
          }
        } else if (effectiveSort !== "title-asc") {
          const parsedDate = new Date(decoded.v);
          if (Number.isNaN(parsedDate.getTime())) {
            return NextResponse.json(
              { error: "Invalid cursor" },
              { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
            );
          }
        }
        cursorValue = decoded.v;
        cursorId = decoded.id;
      }

      const readableDepartmentIds = getReadableDepartmentIds(session);
      const [page, overdueReports] = await withDbRetry((client) =>
        Promise.all([
          fetchWorkspaceEventsPage(client, session, readableDepartmentIds, {
            status: parsed.data.status,
            category: parsed.data.category,
            search: parsed.data.search,
            communityId: parsed.data.communityId,
            sortDir: parsed.data.sortDir,
            sort: parsed.data.sort,
            limit: parsed.data.limit,
            cursorValue,
            cursorId,
          }),
          getOverdueClosureEvents(client, session.userId, new Date(), {
            canSubmit: (row) => canSubmitClosureReport(session, row),
          }),
        ]),
      );

      return NextResponse.json(
        {
          events: page.rows.map(formatCampusEvent),
          overdueReports,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          counts: page.counts,
        },
        { headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const [rows, overdueReports] = await withDbRetry((client) =>
      Promise.all([
        fetchWorkspaceEvents(client, session),
        getOverdueClosureEvents(client, session.userId, new Date(), {
          canSubmit: (row) => canSubmitClosureReport(session, row),
        }),
      ])
    );

    return NextResponse.json({
      events: rows.map(formatCampusEvent),
      overdueReports,
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/workspace/events] Error:", err);
    return NextResponse.json(
      { error: "Failed to load workspace events" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }
    if (!hasWorkspaceAccess(session)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = WorkspaceEventSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid event proposal data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const audience = resolveEventAudience({
      audience: data.audience,
      targetAudience: data.targetAudience,
    });
    const primaryCommunityId = data.originType === "community" ? data.communityId! : null;
    const primaryDepartmentId = data.originType === "department" ? data.departmentId! : null;

    if (!canManageHostOrigin(session, data.originType, primaryCommunityId, primaryDepartmentId)) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to propose events for this host." },
        { status: 403 }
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
        if (isSubmitting) {
          const precheck = await validateSubmissionPreconditions(
            tx,
            session,
            startDate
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

        const missingErr = await verifyHostEntitiesExist(tx, [primaryHost, ...data.coHosts]);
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
              error: slotCheck.collidingEvent
                ? `Venue conflict: "${slotCheck.collidingEvent.title}" overlaps this slot.`
                : "This venue is already booked for the selected slot.",
            };
          }
          locationName = slotCheck.venueName;
        }

        const [inserted] = await tx
          .insert(events)
          .values({
            originType: data.originType,
            communityId: primaryCommunityId,
            departmentId: primaryDepartmentId,
            venueId: effectiveVenueId,
            createdBy: session.userId,
            title: data.title.trim(),
            slug: slugifyTitle(data.title),
            description: data.description.trim(),
            category: data.category,
            audience,
            targetAudience: formatAudienceLabels(audience),
            startTime: startDate,
            endTime: endDate,
            locationName,
            isVirtual: Boolean(data.isVirtual),
            virtualLink: data.isVirtual ? data.virtualLink || null : null,
            status: isSubmitting ? "pending_stage2" : "draft",
            coverImageUrl: data.coverImageUrl || null,
            externalRegistrationUrl: data.externalRegistrationUrl || null,
            estimatedBudget: String(data.estimatedBudget ?? 0),
            fundingSource: data.fundingSource || "No Cost",
          })
          .returning();

        if (data.mentors.length > 0) {
          await tx.insert(eventMentors).values(
            data.mentors.map((m) => ({
              eventId: inserted.id,
              name: m.name.trim(),
              roleTitle: m.roleTitle.trim(),
              organization: m.organization.trim(),
              mentorType: m.mentorType,
              phase: "planned",
            }))
          );
        }

        const stage2Entities = buildStage2Entities(primaryHost, data.coHosts);
        if (isSubmitting) {
          await submitOrResubmitProposalToStage2Tx(tx, {
            eventId: inserted.id,
            eventTitle: inserted.title,
            actorSession: session,
            stage2Entities,
          });
        } else if (stage2Entities.length > 0) {
          await tx.insert(eventStage2Approvals).values(
            stage2Entities.map((entity) => ({
              eventId: inserted.id,
              entityType: entity.entityType,
              departmentId: entity.departmentId,
              communityId: entity.communityId,
              isPrimary: entity.isPrimary,
              approvalStatus: "pending",
              reportVerifyStatus: "pending",
            }))
          );
        }

        const [fresh] = await tx
          .select()
          .from(events)
          .where(eq(events.id, inserted.id))
          .limit(1);

        return { ok: true as const, event: fresh || inserted };
      })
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
        { status: result.status }
      );
    }

    safeRevalidatePath("/lead");
    safeRevalidatePath("/hod");
    safeRevalidatePath("/fic");

    return NextResponse.json(
      { success: true, event: formatCampusEvent(result.event) },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("[POST /api/workspace/events] Error:", err);
    return NextResponse.json(
      { error: "Failed to save event proposal" },
      { status: 500 }
    );
  }
}
