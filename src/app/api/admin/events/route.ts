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
import { isValidUuid } from "@/lib/validations";
import {
  events,
  communities,
  departments,
  venues,
  users,
  communityMembers,
} from "@/db/schema";
import { formatCampusEvent } from "@/db/adapters";
import { escapeLikePattern } from "@/lib/utils";
import { getAdminArchivedSql } from "@/server/admin/events-sql";

const adminEventsQuerySchema = z.object({
  scope: z.enum(["active", "archive", "all"]).default("active"),
  group: z.enum(["attention", "upcoming"]).optional(),
  status: z.enum(["all", "published", "pending", "rejected"]).default("all"),
  category: z.string().max(64).default("all"),
  search: z.string().max(200).default(""),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(512).optional(),
});

const creators = aliasedTable(users, "creators");
const reviewers = aliasedTable(users, "reviewers");

interface EventsCursor {
  t: string;
  id: string;
}

function encodeCursor(cursor: EventsCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeCursor(raw: string): EventsCursor | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as unknown;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as EventsCursor).t !== "string" ||
      typeof (parsed as EventsCursor).id !== "string"
    ) {
      return null;
    }
    const dt = new Date((parsed as EventsCursor).t);
    if (Number.isNaN(dt.getTime())) return null;
    if (!isValidUuid((parsed as EventsCursor).id)) return null;
    return { t: dt.toISOString(), id: (parsed as EventsCursor).id };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json(
        { error: "Unauthorized admin access" },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const parsedQuery = adminEventsQuerySchema.safeParse({
      scope: searchParams.get("scope") ?? undefined,
      group: searchParams.get("group") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      search: searchParams.get("search") ?? undefined,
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
      scope,
      group,
      status: statusFilter,
      category,
      search,
      sortDir,
      limit,
      cursor: cursorParam,
    } = parsedQuery.data;

    let decodedCursor: EventsCursor | null = null;
    if (cursorParam) {
      decodedCursor = decodeCursor(cursorParam);
      if (!decodedCursor) {
        return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
      }
    }

    const conditions: SQL[] = [];

    const isArchivedSql = getAdminArchivedSql();
    if (scope === "archive") {
      conditions.push(isArchivedSql);
    } else if (scope === "active") {
      conditions.push(sql`NOT ${isArchivedSql}`);
    }

    if (group === "attention") {
      conditions.push(
        inArray(events.status, [
          "needs_reschedule",
          "pending_report_verification",
        ]),
      );
    } else if (group === "upcoming") {
      conditions.push(
        sql`${events.status} NOT IN ('needs_reschedule', 'pending_report_verification')`,
      );
    }

    if (statusFilter === "published") {
      conditions.push(inArray(events.status, ["published", "completed"]));
    } else if (statusFilter === "pending") {
      conditions.push(
        inArray(events.status, [
          "pending_stage2",
          "pending_executive",
          "needs_reschedule",
          "pending_report_verification",
        ]),
      );
    } else if (statusFilter === "rejected") {
      conditions.push(inArray(events.status, ["rejected", "cancelled"]));
    }

    if (category && category !== "all") {
      conditions.push(eq(events.category, category));
    }

    if (search.trim() !== "") {
      const searchPattern = `%${escapeLikePattern(search.trim())}%`;
      const searchOr = or(
        ilike(events.title, searchPattern),
        ilike(events.description, searchPattern),
        ilike(events.referenceNumber, searchPattern),
        ilike(communities.name, searchPattern),
        ilike(departments.name, searchPattern),
      );
      if (searchOr) conditions.push(searchOr);
    }

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.t);
      const cursorClause =
        sortDir === "desc"
          ? or(
              lt(events.startTime, cursorDate),
              and(
                eq(events.startTime, cursorDate),
                lt(events.id, decodedCursor.id),
              ),
            )
          : or(
              gt(events.startTime, cursorDate),
              and(
                eq(events.startTime, cursorDate),
                gt(events.id, decodedCursor.id),
              ),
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
        })
        .from(events)
        .leftJoin(communities, eq(communities.id, events.communityId))
        .leftJoin(departments, eq(departments.id, events.departmentId))
        .leftJoin(venues, eq(venues.id, events.venueId))
        .leftJoin(creators, eq(creators.id, events.createdBy))
        .leftJoin(reviewers, eq(reviewers.id, events.reviewedBy))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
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
        ? encodeCursor({
            t:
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
    console.error("[GET /api/admin/events] Error:", err);
    return NextResponse.json(
      { error: "Failed to load events" },
      { status: 500 },
    );
  }
}
