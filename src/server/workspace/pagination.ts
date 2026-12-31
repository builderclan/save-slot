import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
  getTableColumns,
  aliasedTable,
  type SQL,
} from "drizzle-orm";
import {
  communities,
  departments,
  eventApprovals,
  eventMentors,
  eventReports,
  eventStage2Approvals,
  events,
  users,
  venues,
} from "@/db/schema";
import type { DrizzleEventRow } from "@/db/adapters";
import { escapeLikePattern } from "@/lib/utils";
import { AuthSession } from "@/server/auth";
import { encodeKeysetCursor } from "@/server/admin/cursor";
import type { DbClientOrTx } from "./index";

export type WorkspaceStatusParam =
  | "all"
  | "action"
  | "pending"
  | "published"
  | "draft"
  | "completed"
  | "cancelled";

export interface WorkspaceEventCounts {
  all: number;
  action: number;
  pending: number;
  draft: number;
  published: number;
  completed: number;
  cancelled: number;
}

export type WorkspaceSortParam =
  | "priority"
  | "date-desc"
  | "date-asc"
  | "created-desc"
  | "title-asc";

export interface FetchWorkspaceEventsPageParams {
  status?: WorkspaceStatusParam;
  category?: string;
  search?: string;
  communityId?: string;
  sortDir?: "asc" | "desc";
  sort?: WorkspaceSortParam;
  limit: number;
  cursorValue?: string | null;
  cursorId?: string | null;
}

const creators = aliasedTable(users, "creators");
const reviewers = aliasedTable(users, "reviewers");

const HAS_REPORT_SQL = sql`EXISTS (SELECT 1 FROM "event_reports" AS "er" WHERE "er"."event_id" = "events"."id")`;
const IS_REPORT_DUE_SQL = sql`("events"."status" = 'published' AND "events"."end_time" <= NOW() AND NOT (${HAS_REPORT_SQL}))`;
const IS_ACTION_SQL = sql`("events"."status" IN ('rejected', 'needs_reschedule') OR ${IS_REPORT_DUE_SQL})`;
const IS_PAST_SQL = sql`("events"."status" IN ('completed', 'cancelled') OR ("events"."status" = 'published' AND "events"."end_time" <= NOW()))`;
const PRIORITY_RANK_SQL = sql<number>`CASE WHEN ${IS_ACTION_SQL} THEN 0 WHEN ${IS_PAST_SQL} THEN 2 ELSE 1 END`;
const IS_PENDING_SQL = sql`("events"."status" IN ('pending_stage2', 'pending_executive', 'pending_report_verification'))`;
const IS_LIVE_PUBLISHED_SQL = sql`("events"."status" = 'published' AND NOT (${IS_REPORT_DUE_SQL}))`;

function buildOwnershipSql(
  session: AuthSession,
  readableDepartmentIds: string[],
): SQL | null {
  if (session.isPrincipal || session.isVicePrincipal) return null;
  const leadCommunityIds = session.leadCommunities.map((c) => c.id);
  const filters: SQL[] = [
    eq(events.createdBy, session.userId),
    eq(events.coordinatorId, session.userId),
  ];
  if (leadCommunityIds.length > 0) {
    filters.push(inArray(events.communityId, leadCommunityIds));
  }
  if (readableDepartmentIds.length > 0) {
    filters.push(inArray(events.departmentId, readableDepartmentIds));
  }
  return or(...filters) ?? null;
}

function buildCommunityScopeSql(
  session: AuthSession,
  communityId?: string,
): SQL | null {
  if (!communityId || session.leadCommunities.length <= 1) return null;
  const allowed = session.leadCommunities.some((c) => c.id === communityId);
  if (!allowed) return sql`FALSE`;
  const parts: SQL[] = [
    eq(events.communityId, communityId),
    and(isNull(events.communityId), eq(events.createdBy, session.userId))!,
  ];
  if (session.profile.department_id) {
    parts.push(
      and(
        isNull(events.communityId),
        eq(events.originType, "department"),
        eq(events.departmentId, session.profile.department_id),
      )!,
    );
  }
  return or(...parts) ?? null;
}

export async function fetchWorkspaceEventsPage(
  client: DbClientOrTx,
  session: AuthSession,
  readableDepartmentIds: string[],
  params: FetchWorkspaceEventsPageParams,
): Promise<{
  rows: DrizzleEventRow[];
  nextCursor: string | null;
  hasMore: boolean;
  counts: WorkspaceEventCounts;
}> {
  const {
    status = "all",
    category = "all",
    search = "",
    communityId,
    sortDir = "desc",
    sort,
    limit,
    cursorValue = null,
    cursorId = null,
  } = params;
  const effectiveSort: WorkspaceSortParam =
    sort ?? (sortDir === "asc" ? "date-asc" : "date-desc");

  const baseConditions: SQL[] = [];
  const ownershipSql = buildOwnershipSql(session, readableDepartmentIds);
  if (ownershipSql) baseConditions.push(ownershipSql);
  const communitySql = buildCommunityScopeSql(session, communityId);
  if (communitySql) baseConditions.push(communitySql);

  const listConditions: SQL[] = [...baseConditions];

  if (status === "action") {
    listConditions.push(IS_ACTION_SQL);
  } else if (status === "pending") {
    listConditions.push(IS_PENDING_SQL);
  } else if (status === "published") {
    listConditions.push(IS_LIVE_PUBLISHED_SQL);
  } else if (status === "draft") {
    listConditions.push(eq(events.status, "draft"));
  } else if (status === "completed") {
    listConditions.push(eq(events.status, "completed"));
  } else if (status === "cancelled") {
    listConditions.push(eq(events.status, "cancelled"));
  }

  if (category && category !== "all") {
    listConditions.push(eq(events.category, category));
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    const pattern = `%${escapeLikePattern(trimmedSearch)}%`;
    const searchOr = or(
      ilike(events.title, pattern),
      ilike(events.referenceNumber, pattern),
      ilike(events.locationName, pattern),
      ilike(events.description, pattern),
      ilike(venues.name, pattern),
      ilike(communities.name, pattern),
      ilike(departments.name, pattern),
    );
    if (searchOr) listConditions.push(searchOr);
  }

  if (cursorValue !== null && cursorId) {
    if (effectiveSort === "priority") {
      const sepIdx = cursorValue.indexOf("|");
      const cursorRank = Number(cursorValue.slice(0, sepIdx));
      const cursorDate = new Date(cursorValue.slice(sepIdx + 1));
      if (
        sepIdx !== -1 &&
        Number.isInteger(cursorRank) &&
        !Number.isNaN(cursorDate.getTime())
      ) {
        const tieBreak =
          cursorRank === 1
            ? or(
                gt(events.startTime, cursorDate),
                and(eq(events.startTime, cursorDate), gt(events.id, cursorId)),
              )
            : or(
                lt(events.startTime, cursorDate),
                and(eq(events.startTime, cursorDate), lt(events.id, cursorId)),
              );
        listConditions.push(
          sql`(${PRIORITY_RANK_SQL} > ${cursorRank} OR (${PRIORITY_RANK_SQL} = ${cursorRank} AND ${tieBreak}))`,
        );
      }
    } else if (effectiveSort === "title-asc") {
      const cursorClause = or(
        gt(events.title, cursorValue),
        and(eq(events.title, cursorValue), gt(events.id, cursorId)),
      );
      if (cursorClause) listConditions.push(cursorClause);
    } else if (effectiveSort === "created-desc") {
      const cursorDate = new Date(cursorValue);
      const cursorClause = or(
        lt(events.createdAt, cursorDate),
        and(eq(events.createdAt, cursorDate), lt(events.id, cursorId)),
      );
      if (cursorClause) listConditions.push(cursorClause);
    } else if (effectiveSort === "date-asc") {
      const cursorDate = new Date(cursorValue);
      const cursorClause = or(
        gt(events.startTime, cursorDate),
        and(eq(events.startTime, cursorDate), gt(events.id, cursorId)),
      );
      if (cursorClause) listConditions.push(cursorClause);
    } else {
      const cursorDate = new Date(cursorValue);
      const cursorClause = or(
        lt(events.startTime, cursorDate),
        and(eq(events.startTime, cursorDate), lt(events.id, cursorId)),
      );
      if (cursorClause) listConditions.push(cursorClause);
    }
  }

  const countsQuery = client
    .select({
      all: sql<number>`COUNT(*)::int`.mapWith(Number),
      action: sql<number>`COUNT(*) FILTER (WHERE ${IS_ACTION_SQL})::int`.mapWith(
        Number,
      ),
      pending: sql<number>`COUNT(*) FILTER (WHERE ${IS_PENDING_SQL})::int`.mapWith(
        Number,
      ),
      draft: sql<number>`COUNT(*) FILTER (WHERE "events"."status" = 'draft')::int`.mapWith(
        Number,
      ),
      published: sql<number>`COUNT(*) FILTER (WHERE ${IS_LIVE_PUBLISHED_SQL})::int`.mapWith(
        Number,
      ),
      completed: sql<number>`COUNT(*) FILTER (WHERE "events"."status" = 'completed')::int`.mapWith(
        Number,
      ),
      cancelled: sql<number>`COUNT(*) FILTER (WHERE "events"."status" = 'cancelled')::int`.mapWith(
        Number,
      ),
    })
    .from(events);

  const filteredCountsQuery =
    baseConditions.length > 0
      ? countsQuery.where(and(...baseConditions))
      : countsQuery;

  const listQuery = client
    .select({
      ...getTableColumns(events),
      community: {
        id: communities.id,
        name: communities.name,
        slug: communities.slug,
        code: communities.code,
        scope: communities.scope,
        category: communities.category,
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
      reviewer: {
        id: reviewers.id,
        fullName: reviewers.fullName,
        email: reviewers.email,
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
    .leftJoin(eventReports, eq(eventReports.eventId, events.id));

  const filteredListQuery =
    listConditions.length > 0
      ? listQuery.where(and(...listConditions))
      : listQuery;

  const orderByClauses =
    effectiveSort === "priority"
      ? [
          asc(PRIORITY_RANK_SQL),
          sql`CASE WHEN ${PRIORITY_RANK_SQL} = 1 THEN ${events.startTime} END ASC NULLS LAST`,
          sql`CASE WHEN ${PRIORITY_RANK_SQL} <> 1 THEN ${events.startTime} END DESC NULLS LAST`,
          sql`CASE WHEN ${PRIORITY_RANK_SQL} = 1 THEN ${events.id} END ASC NULLS LAST`,
          sql`CASE WHEN ${PRIORITY_RANK_SQL} <> 1 THEN ${events.id} END DESC NULLS LAST`,
        ]
      : effectiveSort === "title-asc"
      ? [asc(events.title), asc(events.id)]
      : effectiveSort === "created-desc"
      ? [desc(events.createdAt), desc(events.id)]
      : effectiveSort === "date-asc"
      ? [asc(events.startTime), asc(events.id)]
      : [desc(events.startTime), desc(events.id)];

  const [countRows, rawRows] = await Promise.all([
    filteredCountsQuery,
    filteredListQuery
      .orderBy(...orderByClauses)
      .limit(limit + 1),
  ]);

  const hasMore = rawRows.length > limit;
  const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;
  const eventIds = pageRows.map((r) => r.id);

  const stage2ByEvent = new Map<string, DrizzleEventRow["stage2Approvals"]>();
  const approvalsByEvent = new Map<string, DrizzleEventRow["approvals"]>();
  const mentorsByEvent = new Map<string, DrizzleEventRow["mentors"]>();

  if (eventIds.length > 0) {
    const [s2Rows, approvalRows, mentorRows] = await Promise.all([
      client.query.eventStage2Approvals.findMany({
        where: inArray(eventStage2Approvals.eventId, eventIds),
        with: {
          department: { columns: { id: true, name: true, code: true } },
          community: { columns: { id: true, name: true, code: true } },
        },
      }),
      client.query.eventApprovals.findMany({
        where: inArray(eventApprovals.eventId, eventIds),
        orderBy: [asc(eventApprovals.createdAt)],
      }),
      client.query.eventMentors.findMany({
        where: inArray(eventMentors.eventId, eventIds),
      }),
    ]);

    for (const row of s2Rows) {
      const list = stage2ByEvent.get(row.eventId) ?? [];
      list.push(row);
      stage2ByEvent.set(row.eventId, list);
    }
    for (const row of approvalRows) {
      const list = approvalsByEvent.get(row.eventId) ?? [];
      list.push(row);
      approvalsByEvent.set(row.eventId, list);
    }
    for (const row of mentorRows) {
      const list = mentorsByEvent.get(row.eventId) ?? [];
      list.push(row);
      mentorsByEvent.set(row.eventId, list);
    }
  }

  const lastRow = pageRows[pageRows.length - 1];
  const lastStartIso = lastRow
    ? lastRow.startTime instanceof Date
      ? lastRow.startTime.toISOString()
      : String(lastRow.startTime)
    : "";
  const lastCreatedIso = lastRow
    ? lastRow.createdAt instanceof Date
      ? lastRow.createdAt.toISOString()
      : String(lastRow.createdAt ?? lastStartIso)
    : "";
  const lastRank = lastRow
    ? lastRow.status === "rejected" ||
      lastRow.status === "needs_reschedule" ||
      (lastRow.status === "published" &&
        !lastRow.report &&
        new Date(lastRow.endTime).getTime() <= Date.now())
      ? 0
      : lastRow.status === "completed" ||
        lastRow.status === "cancelled" ||
        (lastRow.status === "published" &&
          new Date(lastRow.endTime).getTime() <= Date.now())
      ? 2
      : 1
    : 0;
  const cursorPayloadValue =
    effectiveSort === "priority"
      ? `${lastRank}|${lastStartIso}`
      : effectiveSort === "title-asc"
      ? (lastRow?.title ?? "")
      : effectiveSort === "created-desc"
      ? lastCreatedIso
      : lastStartIso;
  const nextCursor =
    hasMore && lastRow
      ? encodeKeysetCursor({
          v: cursorPayloadValue,
          id: lastRow.id,
        })
      : null;

  const c = countRows[0];
  return {
    rows: pageRows.map((row) => ({
      ...row,
      stage2Approvals: stage2ByEvent.get(row.id) ?? [],
      approvals: approvalsByEvent.get(row.id) ?? [],
      mentors: mentorsByEvent.get(row.id) ?? [],
    })),
    nextCursor,
    hasMore,
    counts: {
      all: Number(c?.all || 0),
      action: Number(c?.action || 0),
      pending: Number(c?.pending || 0),
      draft: Number(c?.draft || 0),
      published: Number(c?.published || 0),
      completed: Number(c?.completed || 0),
      cancelled: Number(c?.cancelled || 0),
    },
  };
}
