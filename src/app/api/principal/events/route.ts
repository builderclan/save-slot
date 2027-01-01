import { NextResponse } from "next/server";
import { z } from "zod";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  lt,
  or,
  sql,
  getTableColumns,
  aliasedTable,
  type SQL,
} from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import {
  events,
  eventReports,
  communities,
  departments,
  venues,
  users,
  communityMembers,
} from "@/db/schema";
import { formatCampusEvent } from "@/db/adapters";
import { escapeLikePattern } from "@/lib/utils";
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
} from "@/server/admin/cursor";

const principalEventsQuerySchema = z.object({
  view: z.enum(["inbox", "reports", "schedule", "history"]).default("inbox"),
  category: z.string().max(64).default("all"),
  search: z.string().max(200).default(""),
  outcome: z.enum(["all", "published", "rejected"]).default("all"),
  reviewerId: z.uuid().optional(),
  includeCompleted: z.enum(["true", "false"]).optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(512).optional(),
});

const creators = aliasedTable(users, "creators");
const reviewers = aliasedTable(users, "reviewers");

export async function GET(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }
    if (!session.isPrincipal && !session.isVicePrincipal) {
      return NextResponse.json(
        { error: "Unauthorized executive access" },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const parsedQuery = principalEventsQuerySchema.safeParse({
      view: searchParams.get("view") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      outcome: searchParams.get("outcome") ?? undefined,
      reviewerId: searchParams.get("reviewerId") ?? undefined,
      includeCompleted: searchParams.get("includeCompleted") ?? undefined,
      sortDir: searchParams.get("sortDir") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });
    if (!parsedQuery.success) {
      return NextResponse.json(
        { error: "Invalid query parameters" },
        { status: 400 },
      );
    }

    const {
      view,
      category,
      search: rawSearch,
      outcome,
      reviewerId,
      includeCompleted: includeCompletedParam,
      sortDir: sortDirParam,
      limit,
      cursor: cursorParam,
    } = parsedQuery.data;
    const search = rawSearch.trim();
    const includeCompleted = includeCompletedParam === "true";
    const sortDir = sortDirParam ?? (view === "history" ? "desc" : "asc");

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
    if (view === "inbox") {
      conditions.push(eq(events.status, "pending_executive"));
    } else if (view === "reports") {
      conditions.push(eq(events.status, "pending_report_verification"));
      conditions.push(
        sql`(
          "events"."origin_type" = 'college'
          OR NOT EXISTS (
            SELECT 1
            FROM "event_stage2_approvals" AS "s2"
            WHERE "s2"."event_id" = "events"."id"
              AND "s2"."report_verify_status" <> 'verified'
          )
        )`,
      );
    } else if (view === "schedule") {
      if (includeCompleted) {
        conditions.push(inArray(events.status, ["published", "completed"]));
      } else {
        conditions.push(eq(events.status, "published"));
        conditions.push(sql`${events.endTime} > NOW()`);
      }
    } else if (view === "history") {
      if (outcome === "published") {
        conditions.push(inArray(events.status, ["published", "completed"]));
      } else if (outcome === "rejected") {
        conditions.push(eq(events.status, "rejected"));
      } else {
        conditions.push(
          inArray(events.status, ["published", "completed", "rejected"]),
        );
      }
      conditions.push(sql`${events.reviewedBy} IS NOT NULL`);
      if (reviewerId) {
        conditions.push(eq(events.reviewedBy, reviewerId));
      }
    }

    if (category && category !== "all") {
      conditions.push(eq(events.category, category));
    }

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      const searchOr = or(
        ilike(events.title, pattern),
        ilike(events.referenceNumber, pattern),
        ilike(communities.name, pattern),
        ilike(departments.name, pattern),
      );
      if (searchOr) conditions.push(searchOr);
    }

    if (cursorDate && cursorId) {
      const cursorClause =
        sortDir === "desc"
          ? or(
              lt(events.startTime, cursorDate),
              and(eq(events.startTime, cursorDate), lt(events.id, cursorId)),
            )
          : or(
              gt(events.startTime, cursorDate),
              and(eq(events.startTime, cursorDate), gt(events.id, cursorId)),
            );
      if (cursorClause) conditions.push(cursorClause);
    }

    const rows = await withDbRetry((client) =>
      client
        .select({
          ...getTableColumns(events),
          community: {
            id: communities.id,
            name: communities.name,
            slug: communities.slug,
            code: communities.code,
            scope: communities.scope,
            category: communities.category,
            logoUrl: communities.logoUrl,
            leadName: sql<
              string | null
            >`(SELECT u.full_name FROM ${communityMembers} cm JOIN ${users} u ON u.id = cm.user_id WHERE cm.community_id = ${communities.id} AND cm.role = 'lead' AND cm.status = 'active' LIMIT 1)`,
          },
          department: {
            id: departments.id,
            name: departments.name,
            code: departments.code,
            isActingHodActive: departments.isActingHodActive,
            isActive: departments.isActive,
          },
          venue: {
            id: venues.id,
            name: venues.name,
            building: venues.building,
            capacity: venues.capacity,
            address: venues.address,
            notes: venues.notes,
            isActive: venues.isActive,
          },
          creator: {
            id: creators.id,
            fullName: creators.fullName,
            role: creators.role,
          },
          reviewer: {
            id: reviewers.id,
            fullName: reviewers.fullName,
            role: reviewers.role,
          },
          report: {
            id: eventReports.id,
            eventId: eventReports.eventId,
            actualFundUsed: eventReports.actualFundUsed,
            fundingSource: eventReports.fundingSource,
            fundNotes: eventReports.fundNotes,
            studentCount: eventReports.studentCount,
            facultyCount: eventReports.facultyCount,
            externalCount: eventReports.externalCount,
            summary: eventReports.summary,
            outcomes: eventReports.outcomes,
            evidenceUrl: eventReports.evidenceUrl,
            submittedBy: eventReports.submittedBy,
            submittedAt: eventReports.submittedAt,
            updatedAt: eventReports.updatedAt,
          },
        })
        .from(events)
        .leftJoin(communities, eq(communities.id, events.communityId))
        .leftJoin(departments, eq(departments.id, events.departmentId))
        .leftJoin(venues, eq(venues.id, events.venueId))
        .leftJoin(creators, eq(creators.id, events.createdBy))
        .leftJoin(reviewers, eq(reviewers.id, events.reviewedBy))
        .leftJoin(eventReports, eq(eventReports.eventId, events.id))
        .where(and(...conditions))
        .orderBy(
          sortDir === "desc" ? desc(events.startTime) : asc(events.startTime),
          sortDir === "desc" ? desc(events.id) : asc(events.id),
        )
        .limit(limit + 1),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow
        ? encodeKeysetCursor({
            v:
              lastRow.startTime instanceof Date
                ? lastRow.startTime.toISOString()
                : String(lastRow.startTime),
            id: lastRow.id,
          })
        : null;

    return NextResponse.json(
      {
        events: pageRows.map(formatCampusEvent),
        nextCursor,
        hasMore,
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[GET /api/principal/events] Error:", err);
    return NextResponse.json(
      { error: "Failed to load executive events" },
      { status: 500 },
    );
  }
}
