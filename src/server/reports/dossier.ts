import { and, asc, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import {
  collegeSettings,
  communities,
  communityMembers,
  departments,
  eventApprovals,
  events,
  venues,
} from "@/db/schema";
import { formatCampusEvent, formatCollegeSettings } from "@/db/adapters";
import { withDbRetry } from "@/lib/db";
import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/conflicts/timezone";
import { escapeLikePattern } from "@/lib/utils";
import type { AuthSession } from "@/server/auth";
import type { WorkflowActionResult } from "@/server/workflows";
import { canAccessWorkspaceEvent } from "@/server/workspace";
import {
  defaultCollegeSettings,
  type BulkDossierPacketPayload,
  type DossierPayload,
  type SummaryRegisterFilters,
} from "./shared";
import { hasSummaryRegisterAccess, zonedDateMidnightToUtc } from "./summary";

export const MAX_BULK_DOSSIERS = 50;

/**
 * Checks if `session` can view the full printable dossier for `eventRow`.
 */
function canViewEventDossier(
  session: AuthSession,
  eventRow: {
    createdBy: string | null;
    coordinatorId: string | null;
    communityId: string | null;
    departmentId: string | null;
    stage2Approvals?: Array<{
      departmentId: string | null;
      communityId: string | null;
    }> | null;
  }
): boolean {
  if (session.isPrincipal || session.isVicePrincipal || session.isAdmin) {
    return true;
  }
  if (canAccessWorkspaceEvent(session, eventRow)) {
    return true;
  }
  const ficSet = new Set(session.ficCommunities.map((c) => c.id));
  const hodSet = new Set(session.hodDepartments.map((d) => d.id));
  if (eventRow.communityId && ficSet.has(eventRow.communityId)) return true;
  if (eventRow.departmentId && hodSet.has(eventRow.departmentId)) return true;
  return Boolean(
    eventRow.stage2Approvals?.some(
      (s) =>
        (s.communityId && ficSet.has(s.communityId)) ||
        (s.departmentId && hodSet.has(s.departmentId))
    )
  );
}

/**
 * Loads the complete dossier payload for `/reports/events/[id]`.
 */
export async function getDossierPayload(
  eventId: string,
  session: AuthSession
): Promise<WorkflowActionResult<DossierPayload>> {
  return withDbRetry(async (client) => {
    const [settingsRow, eventRow] = await Promise.all([
      client
        .select()
        .from(collegeSettings)
        .limit(1)
        .then((rows) => rows[0] ?? null),
      client.query.events.findFirst({
        where: eq(events.id, eventId),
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
                  user: { columns: { id: true, fullName: true, email: true } },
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
          coordinator: {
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
    ]);

    if (!eventRow) {
      return { ok: false, status: 404, error: "Event not found." };
    }

    if (!canViewEventDossier(session, eventRow)) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden: You do not have permission to view this event dossier.",
      };
    }

    return {
      ok: true,
      data: {
        collegeSettings: settingsRow
          ? formatCollegeSettings(settingsRow)
          : defaultCollegeSettings(),
        event: formatCampusEvent(eventRow),
        coordinator: eventRow.coordinator
          ? {
              id: eventRow.coordinator.id,
              full_name: eventRow.coordinator.fullName,
              email: eventRow.coordinator.email,
              role: eventRow.coordinator.role,
            }
          : null,
      },
    };
  });
}

/**
 * Loads up to `MAX_BULK_DOSSIERS` full dossiers scoped to the caller's authority
 * for the printable NAAC/NBA accreditation packet (`/reports/summary/print`).
 */
export async function getBulkDossierPayloads(
  filters: SummaryRegisterFilters,
  session: AuthSession
): Promise<WorkflowActionResult<BulkDossierPacketPayload>> {
  if (!hasSummaryRegisterAccess(session)) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: Executive, Admin, HOD, or FIC privileges required.",
    };
  }

  return withDbRetry(async (client) => {
    const settingsRow = await client
      .select()
      .from(collegeSettings)
      .limit(1)
      .then((rows) => rows[0] ?? null);
    const college = settingsRow
      ? formatCollegeSettings(settingsRow)
      : defaultCollegeSettings();
    const collegeTimezone = college.timezone || DEFAULT_CAMPUS_TIMEZONE;

    const isGlobalViewer =
      session.isPrincipal || session.isVicePrincipal || session.isAdmin;
    const hodIds = session.hodDepartments.map((d) => d.id);
    const ficIds = session.ficCommunities.map((c) => c.id);

    const conditions: SQL[] = [];
    if (!isGlobalViewer) {
      if (hodIds.length === 0 && ficIds.length === 0) {
        return {
          ok: true,
          data: {
            collegeSettings: college,
            dossiers: [],
            totalMatching: 0,
            truncated: false,
            limit: MAX_BULK_DOSSIERS,
          },
        };
      }
      const unitPredicates: SQL[] = [];
      if (hodIds.length > 0) unitPredicates.push(inArray(events.departmentId, hodIds));
      if (ficIds.length > 0) unitPredicates.push(inArray(events.communityId, ficIds));
      conditions.push(
        unitPredicates.length === 1 ? unitPredicates[0] : or(...unitPredicates)!
      );
    }

    if (filters.academicYear) {
      conditions.push(eq(events.academicYear, filters.academicYear));
    }
    if (filters.originType) {
      conditions.push(eq(events.originType, filters.originType));
    }
    if (filters.departmentId) {
      conditions.push(eq(events.departmentId, filters.departmentId));
    }
    if (filters.status) {
      conditions.push(eq(events.status, filters.status));
    }
    if (filters.startDate) {
      const start = zonedDateMidnightToUtc(filters.startDate, collegeTimezone, 0);
      if (start) {
        conditions.push(gte(events.startTime, start));
      }
    }
    if (filters.endDate) {
      const nextDayMidnight = zonedDateMidnightToUtc(
        filters.endDate,
        collegeTimezone,
        1
      );
      if (nextDayMidnight) {
        conditions.push(lt(events.endTime, nextDayMidnight));
      }
    }
    if (filters.communityScope) {
      const scopedCommunities = await client
        .select({ id: communities.id })
        .from(communities)
        .where(eq(communities.scope, filters.communityScope));
      if (scopedCommunities.length === 0) {
        return {
          ok: true,
          data: {
            collegeSettings: college,
            dossiers: [],
            totalMatching: 0,
            truncated: false,
            limit: MAX_BULK_DOSSIERS,
          },
        };
      }
      conditions.push(eq(events.originType, "community"));
      conditions.push(
        inArray(
          events.communityId,
          scopedCommunities.map((c) => c.id)
        )
      );
    }

    const searchTerm = filters.search?.trim() || "";
    if (searchTerm) {
      const pattern = `%${escapeLikePattern(searchTerm)}%`;
      const [matchingComms, matchingDepts, matchingVenues] = await Promise.all([
        client
          .select({ id: communities.id })
          .from(communities)
          .where(ilike(communities.name, pattern)),
        client
          .select({ id: departments.id })
          .from(departments)
          .where(ilike(departments.name, pattern)),
        client
          .select({ id: venues.id })
          .from(venues)
          .where(ilike(venues.name, pattern)),
      ]);
      const searchPredicates: SQL[] = [
        ilike(events.title, pattern),
        ilike(events.referenceNumber, pattern),
      ];
      if (matchingComms.length > 0) {
        searchPredicates.push(
          inArray(
            events.communityId,
            matchingComms.map((c) => c.id)
          )
        );
      }
      if (matchingDepts.length > 0) {
        searchPredicates.push(
          inArray(
            events.departmentId,
            matchingDepts.map((d) => d.id)
          )
        );
      }
      if (matchingVenues.length > 0) {
        searchPredicates.push(
          inArray(
            events.venueId,
            matchingVenues.map((v) => v.id)
          )
        );
      }
      conditions.push(or(...searchPredicates)!);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRows, matchingRows] = await Promise.all([
      client
        .select({ count: sql<number>`COUNT(*)::int`.mapWith(Number) })
        .from(events)
        .where(whereClause),
      client.query.events.findMany({
        ...(whereClause ? { where: whereClause } : {}),
        orderBy: [desc(events.startTime)],
        limit: MAX_BULK_DOSSIERS + 1,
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
                user: { columns: { id: true, fullName: true, email: true } },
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
        coordinator: {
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
    ]);

    const totalMatching = Number(countRows[0]?.count ?? matchingRows.length);
    const truncated = matchingRows.length > MAX_BULK_DOSSIERS;
    const sliced = truncated
      ? matchingRows.slice(0, MAX_BULK_DOSSIERS)
      : matchingRows;

    const dossiers: DossierPayload[] = sliced.map((eventRow) => ({
      collegeSettings: college,
      event: formatCampusEvent(eventRow),
      coordinator: eventRow.coordinator
        ? {
            id: eventRow.coordinator.id,
            full_name: eventRow.coordinator.fullName,
            email: eventRow.coordinator.email,
            role: eventRow.coordinator.role,
          }
        : null,
    }));

    return {
      ok: true,
      data: {
        collegeSettings: college,
        dossiers,
        totalMatching,
        truncated,
        limit: MAX_BULK_DOSSIERS,
      },
    };
  });
}
