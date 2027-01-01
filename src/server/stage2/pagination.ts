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
import { getCurrentUser, type AuthSession } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import {
  communities,
  departments,
  eventReports,
  eventStage2Approvals,
  events,
  users,
  venues,
} from "@/db/schema";
import { formatCampusEvent, type DrizzleStage2ApprovalRow } from "@/db/adapters";
import { escapeLikePattern } from "@/lib/utils";
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
} from "@/server/admin/cursor";

export type Stage2Scope = "hod" | "fic";

const stage2EventsQuerySchema = z.object({
  view: z
    .enum(["inbox", "reports", "reports_completed", "history"])
    .default("inbox"),
  status: z
    .enum(["all", "active", "completed", "declined"])
    .default("all"),
  search: z.string().max(200).default(""),
  sortDir: z.enum(["asc", "desc"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(512).optional(),
});

const creators = aliasedTable(users, "creators");

function hasStage2ScopeAccess(
  session: AuthSession,
  scope: Stage2Scope,
): boolean {
  return scope === "hod" ? session.isHod || session.isActingHod : session.isFic;
}

function getOwnedEntityIds(session: AuthSession, scope: Stage2Scope): string[] {
  return scope === "hod"
    ? session.hodDepartments.map((d) => d.id)
    : session.ficCommunities.map((c) => c.id);
}

/**
 * Matches events linked to any of the caller's scoped entities via
 * `event_stage2_approvals`. Explicitly qualifies `"events"."id"` so single-table
 * Drizzle queries never bind `id` to the inner table.
 */
function buildScopeMembershipSql(scope: Stage2Scope, ownedIds: string[]): SQL {
  const entityType = scope === "hod" ? "department" : "community";
  const fkCol =
    scope === "hod"
      ? sql.raw(`"s2"."department_id"`)
      : sql.raw(`"s2"."community_id"`);
  const idList = sql.join(
    ownedIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  return sql`EXISTS (
    SELECT 1 FROM "event_stage2_approvals" AS "s2"
    WHERE "s2"."event_id" = "events"."id"
      AND "s2"."entity_type" = ${entityType}
      AND ${fkCol} IN (${idList})
  )`;
}

/**
 * Matches events awaiting Stage 2 sign-off from at least one of the caller's
 * scoped entities. Explicitly qualifies `"events"."id"` and `"events"."status"`.
 */
function buildPendingMySignoffSql(scope: Stage2Scope, ownedIds: string[]): SQL {
  const entityType = scope === "hod" ? "department" : "community";
  const fkCol =
    scope === "hod"
      ? sql.raw(`"s2"."department_id"`)
      : sql.raw(`"s2"."community_id"`);
  const idList = sql.join(
    ownedIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  return sql`("events"."status" = 'pending_stage2' AND EXISTS (
    SELECT 1 FROM "event_stage2_approvals" AS "s2"
    WHERE "s2"."event_id" = "events"."id"
      AND "s2"."entity_type" = ${entityType}
      AND "s2"."approval_status" = 'pending'
      AND ${fkCol} IN (${idList})
  ))`;
}

const HAS_REPORT_SQL = sql`EXISTS (SELECT 1 FROM "event_reports" AS "er" WHERE "er"."event_id" = "events"."id")`;

function buildPendingMyReportSignoffSql(scope: Stage2Scope, ownedIds: string[]): SQL {
  const entityType = scope === "hod" ? "department" : "community";
  const fkCol =
    scope === "hod"
      ? sql.raw(`"s2"."department_id"`)
      : sql.raw(`"s2"."community_id"`);
  const idList = sql.join(
    ownedIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  return sql`("events"."status" = 'pending_report_verification' AND EXISTS (
    SELECT 1 FROM "event_stage2_approvals" AS "s2"
    WHERE "s2"."event_id" = "events"."id"
      AND "s2"."entity_type" = ${entityType}
      AND "s2"."report_verify_status" <> 'verified'
      AND ${fkCol} IN (${idList})
  ))`;
}

export async function handleStage2SummaryGet(scope: Stage2Scope) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
  if (!hasStage2ScopeAccess(session, scope)) {
    return NextResponse.json(
      { error: "Unauthorized access" },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const ownedIds = getOwnedEntityIds(session, scope);
  if (ownedIds.length === 0) {
    return NextResponse.json(
      {
        inbox: 0,
        reports: 0,
        reportsCompleted: 0,
        history: 0,
        departments: scope === "hod" ? session.hodDepartments.length : 0,
        communities: scope === "fic" ? session.ficCommunities.length : 0,
        byEntity: {},
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const scopeSql = buildScopeMembershipSql(scope, ownedIds);
  const pendingSql = buildPendingMySignoffSql(scope, ownedIds);
  const pendingReportSql = buildPendingMyReportSignoffSql(scope, ownedIds);
  const entityType = scope === "hod" ? "department" : "community";
  const entityCol =
    scope === "hod"
      ? eventStage2Approvals.departmentId
      : eventStage2Approvals.communityId;

  const [eventRows, entityRows] = await withDbRetry((client) =>
    Promise.all([
      client
        .select({
          inbox: sql<number>`COUNT(*) FILTER (WHERE ${pendingSql})::int`.mapWith(
            Number,
          ),
          reports: sql<number>`COUNT(*) FILTER (WHERE ${pendingReportSql} AND ${HAS_REPORT_SQL})::int`.mapWith(
            Number,
          ),
          reportsCompleted: sql<number>`COUNT(*) FILTER (WHERE "events"."status" = 'completed' AND ${HAS_REPORT_SQL})::int`.mapWith(
            Number,
          ),
          history: sql<number>`COUNT(*) FILTER (WHERE NOT (${pendingSql}) AND "events"."status" <> 'pending_report_verification')::int`.mapWith(
            Number,
          ),
        })
        .from(events)
        .where(scopeSql),
      client
        .select({
          entityId: entityCol,
          total: sql<number>`COUNT(DISTINCT ${eventStage2Approvals.eventId})::int`.mapWith(
            Number,
          ),
          pending: sql<number>`COUNT(DISTINCT ${eventStage2Approvals.eventId}) FILTER (WHERE ${eventStage2Approvals.approvalStatus} = 'pending' AND ${events.status} = 'pending_stage2')::int`.mapWith(
            Number,
          ),
        })
        .from(eventStage2Approvals)
        .innerJoin(events, eq(events.id, eventStage2Approvals.eventId))
        .where(
          and(
            eq(eventStage2Approvals.entityType, entityType),
            inArray(entityCol, ownedIds),
          ),
        )
        .groupBy(entityCol),
    ]),
  );

  const ev = eventRows[0];
  const byEntity: Record<string, { total: number; pending: number }> = {};
  for (const row of entityRows) {
    if (row.entityId) {
      byEntity[row.entityId] = {
        total: Number(row.total || 0),
        pending: Number(row.pending || 0),
      };
    }
  }

  return NextResponse.json(
    {
      inbox: Number(ev?.inbox || 0),
      reports: Number(ev?.reports || 0),
      reportsCompleted: Number(ev?.reportsCompleted || 0),
      history: Number(ev?.history || 0),
      departments: scope === "hod" ? session.hodDepartments.length : 0,
      communities: scope === "fic" ? session.ficCommunities.length : 0,
      byEntity,
    },
    { headers: PRIVATE_NO_STORE_HEADERS },
  );
}

export async function handleStage2EventsGet(
  request: Request,
  scope: Stage2Scope,
) {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
  if (!hasStage2ScopeAccess(session, scope)) {
    return NextResponse.json(
      { error: "Unauthorized access" },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const { searchParams } = new URL(request.url);
  const parsedQuery = stage2EventsQuerySchema.safeParse({
    view: searchParams.get("view") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    search: searchParams.get("search") ?? undefined,
    sortDir: searchParams.get("sortDir") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
    cursor: searchParams.get("cursor") ?? undefined,
  });
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: "Invalid query parameters" },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const {
    view,
    status: statusFilter,
    search: rawSearch,
    sortDir: sortDirParam,
    limit,
    cursor: cursorParam,
  } = parsedQuery.data;
  const search = rawSearch.trim();
  const sortDir = sortDirParam ?? (view === "inbox" ? "asc" : "desc");

  let cursorDate: Date | null = null;
  let cursorId: string | null = null;
  if (cursorParam) {
    const decoded = decodeKeysetCursor(cursorParam);
    const parsedDate = decoded ? new Date(decoded.v) : null;
    if (!decoded || !parsedDate || Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid cursor" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    cursorDate = parsedDate;
    cursorId = decoded.id;
  }

  const ownedIds = getOwnedEntityIds(session, scope);
  if (ownedIds.length === 0) {
    return NextResponse.json(
      { events: [], nextCursor: null, hasMore: false },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const conditions: SQL[] = [buildScopeMembershipSql(scope, ownedIds)];
  const pendingSql = buildPendingMySignoffSql(scope, ownedIds);
  const pendingReportSql = buildPendingMyReportSignoffSql(scope, ownedIds);

  if (view === "inbox") {
    conditions.push(pendingSql);
  } else if (view === "reports") {
    conditions.push(pendingReportSql);
    conditions.push(HAS_REPORT_SQL);
  } else if (view === "reports_completed") {
    conditions.push(eq(events.status, "completed"));
    conditions.push(HAS_REPORT_SQL);
  } else if (view === "history") {
    conditions.push(sql`NOT (${pendingSql})`);
    conditions.push(sql`"events"."status" <> 'pending_report_verification'`);
    if (statusFilter === "active") {
      conditions.push(
        inArray(events.status, [
          "published",
          "pending_executive",
          "pending_stage2",
          "needs_reschedule",
        ]),
      );
    } else if (statusFilter === "completed") {
      conditions.push(eq(events.status, "completed"));
    } else if (statusFilter === "declined") {
      conditions.push(inArray(events.status, ["rejected", "cancelled"]));
    }
  }

  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const searchOr = or(
      ilike(events.title, pattern),
      ilike(events.referenceNumber, pattern),
      ilike(events.locationName, pattern),
      ilike(venues.name, pattern),
      ilike(communities.name, pattern),
      ilike(communities.code, pattern),
      ilike(departments.name, pattern),
      ilike(departments.code, pattern),
      ilike(creators.fullName, pattern),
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

  const { pageRows, hasMore, stage2ByEventId } = await withDbRetry(
    async (client) => {
      const rows = await client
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
          },
          creator: {
            id: creators.id,
            fullName: creators.fullName,
            email: creators.email,
            role: creators.role,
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
        .leftJoin(eventReports, eq(eventReports.eventId, events.id))
        .where(and(...conditions))
        .orderBy(
          sortDir === "desc" ? desc(events.startTime) : asc(events.startTime),
          sortDir === "desc" ? desc(events.id) : asc(events.id),
        )
        .limit(limit + 1);

      const more = rows.length > limit;
      const sliced = more ? rows.slice(0, limit) : rows;
      const eventIds = sliced.map((r) => r.id);

      const approvalsMap = new Map<string, DrizzleStage2ApprovalRow[]>();
      if (eventIds.length > 0) {
        const s2Rows = await client.query.eventStage2Approvals.findMany({
          where: inArray(eventStage2Approvals.eventId, eventIds),
          with: {
            department: { columns: { id: true, name: true, code: true } },
            community: { columns: { id: true, name: true, code: true } },
          },
        });
        for (const s2 of s2Rows) {
          const list = approvalsMap.get(s2.eventId) ?? [];
          list.push(s2);
          approvalsMap.set(s2.eventId, list);
        }
      }

      return { pageRows: sliced, hasMore: more, stage2ByEventId: approvalsMap };
    },
  );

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
      events: pageRows.map((row) =>
        formatCampusEvent({
          ...row,
          stage2Approvals: stage2ByEventId.get(row.id) ?? [],
        }),
      ),
      nextCursor,
      hasMore,
    },
    { headers: PRIVATE_NO_STORE_HEADERS },
  );
}
