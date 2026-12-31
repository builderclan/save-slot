import { and, desc, eq, gte, ilike, inArray, lt, or, type SQL } from "drizzle-orm";
import {
  collegeSettings,
  communities,
  departments,
  eventReports,
  events,
  venues,
} from "@/db/schema";
import { formatCollegeSettings } from "@/db/adapters";
import { withDbRetry } from "@/lib/db";
import { escapeLikePattern } from "@/lib/utils";
import type { AuthSession } from "@/server/auth";
import type { WorkflowActionResult } from "@/server/workflows";
import {
  defaultCollegeSettings,
  type SummaryRegisterFilters,
  type SummaryRegisterPayload,
  type SummaryRegisterRow,
} from "./shared";

/**
 * Checks whether `session` can access the consolidated summary register.
 */
export function hasSummaryRegisterAccess(session: AuthSession): boolean {
  return (
    session.isPrincipal ||
    session.isVicePrincipal ||
    session.isAdmin ||
    session.isHod ||
    session.isActingHod ||
    session.isFic
  );
}

/**
 * Loads the consolidated NAAC/NBA summary register scoped to the caller's authority.
 */
export function zonedDateMidnightToUtc(
  dateStr: string,
  timeZone: string,
  addDays = 0
): Date | null {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  let year: number;
  let month: number;
  let day: number;
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    const parsed = new Date(dateStr);
    if (isNaN(parsed.getTime())) return null;
    year = parsed.getUTCFullYear();
    month = parsed.getUTCMonth() + 1;
    day = parsed.getUTCDate();
  }

  const targetUtc = Date.UTC(year, month - 1, day + addDays, 0, 0, 0);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(targetUtc));
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const zonedHour = map.hour === "24" ? 0 : Number(map.hour);
    const asUtc = Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      zonedHour,
      Number(map.minute),
      Number(map.second)
    );
    return new Date(targetUtc - (asUtc - targetUtc));
  } catch {
    return new Date(targetUtc);
  }
}

export async function getSummaryRegister(
  filters: SummaryRegisterFilters,
  session: AuthSession
): Promise<WorkflowActionResult<SummaryRegisterPayload>> {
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
    const collegeTimezone = settingsRow?.timezone || "Asia/Kolkata";

    const isGlobalViewer =
      session.isPrincipal || session.isVicePrincipal || session.isAdmin;
    const hodIds = session.hodDepartments.map((d) => d.id);
    const ficIds = session.ficCommunities.map((c) => c.id);

    const scopeConditions: SQL[] = [];
    if (!isGlobalViewer) {
      if (hodIds.length === 0 && ficIds.length === 0) {
        return {
          ok: true,
          data: {
            collegeSettings: settingsRow
              ? formatCollegeSettings(settingsRow)
              : defaultCollegeSettings(),
            rows: [],
            totals: {
              totalEvents: 0,
              totalParticipants: 0,
              totalEstimatedBudget: 0,
              totalActualFundUsed: 0,
            },
            availableAcademicYears: [],
          },
        };
      }
      const unitPredicates: SQL[] = [];
      if (hodIds.length > 0) unitPredicates.push(inArray(events.departmentId, hodIds));
      if (ficIds.length > 0) unitPredicates.push(inArray(events.communityId, ficIds));
      scopeConditions.push(
        unitPredicates.length === 1 ? unitPredicates[0] : or(...unitPredicates)!
      );
    }

    const conditions: SQL[] = [...scopeConditions];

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
      const scopedCommIds = scopedCommunities.map((c) => c.id);
      if (scopedCommIds.length === 0) {
        const distinctYears = await client
          .selectDistinct({ academicYear: events.academicYear })
          .from(events)
          .where(scopeConditions.length > 0 ? and(...scopeConditions) : undefined);
        return {
          ok: true,
          data: {
            collegeSettings: settingsRow
              ? formatCollegeSettings(settingsRow)
              : defaultCollegeSettings(),
            rows: [],
            totals: {
              totalEvents: 0,
              totalParticipants: 0,
              totalEstimatedBudget: 0,
              totalActualFundUsed: 0,
            },
            availableAcademicYears: distinctYears
              .map((r) => r.academicYear)
              .filter((y): y is string => Boolean(y))
              .sort((a, b) => b.localeCompare(a)),
          },
        };
      }
      conditions.push(eq(events.originType, "community"));
      conditions.push(inArray(events.communityId, scopedCommIds));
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

    const [eventRows, distinctYearRows] = await Promise.all([
      client
        .select({
          id: events.id,
          referenceNumber: events.referenceNumber,
          academicYear: events.academicYear,
          title: events.title,
          originType: events.originType,
          category: events.category,
          locationName: events.locationName,
          startTime: events.startTime,
          endTime: events.endTime,
          status: events.status,
          estimatedBudget: events.estimatedBudget,
          fundingSource: events.fundingSource,
          communityName: communities.name,
          communityCode: communities.code,
          communityScope: communities.scope,
          departmentName: departments.name,
          departmentCode: departments.code,
          venueName: venues.name,
          reportActualFundUsed: eventReports.actualFundUsed,
          reportFundingSource: eventReports.fundingSource,
          reportStudentCount: eventReports.studentCount,
          reportFacultyCount: eventReports.facultyCount,
          reportExternalCount: eventReports.externalCount,
        })
        .from(events)
        .leftJoin(communities, eq(communities.id, events.communityId))
        .leftJoin(departments, eq(departments.id, events.departmentId))
        .leftJoin(venues, eq(venues.id, events.venueId))
        .leftJoin(eventReports, eq(eventReports.eventId, events.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(events.startTime))
        .limit(500),
      client
        .selectDistinct({ academicYear: events.academicYear })
        .from(events)
        .where(scopeConditions.length > 0 ? and(...scopeConditions) : undefined),
    ]);

    const summaryRows: SummaryRegisterRow[] = eventRows.map((row) => {
      const studentCount = Number(row.reportStudentCount ?? 0);
      const facultyCount = Number(row.reportFacultyCount ?? 0);
      const externalCount = Number(row.reportExternalCount ?? 0);
      const hostName =
        row.originType === "college"
          ? settingsRow?.shortCode || "College"
          : row.originType === "department"
          ? row.departmentName || "Department"
          : row.communityName || "Community";
      const hostCode =
        row.originType === "college"
          ? settingsRow?.shortCode || "COLLEGE"
          : row.originType === "department"
          ? row.departmentCode || null
          : row.communityCode || null;

      return {
        id: row.id,
        reference_number: row.referenceNumber ?? null,
        academic_year: row.academicYear ?? null,
        title: row.title,
        origin_type: row.originType,
        host_name: hostName,
        host_code: hostCode,
        community_scope: row.communityScope ?? null,
        category: row.category,
        venue_name: row.venueName ?? row.locationName ?? null,
        start_time:
          row.startTime instanceof Date
            ? row.startTime.toISOString()
            : String(row.startTime),
        end_time:
          row.endTime instanceof Date
            ? row.endTime.toISOString()
            : String(row.endTime),
        status: row.status,
        estimated_budget: Number(row.estimatedBudget ?? 0),
        actual_fund_used: Number(row.reportActualFundUsed ?? 0),
        funding_source: row.reportFundingSource || row.fundingSource || "No Cost",
        student_count: studentCount,
        faculty_count: facultyCount,
        external_count: externalCount,
        total_participants: studentCount + facultyCount + externalCount,
      };
    });

    const totals = summaryRows.reduce(
      (acc, r) => ({
        totalEvents: acc.totalEvents + 1,
        totalParticipants: acc.totalParticipants + r.total_participants,
        totalEstimatedBudget: acc.totalEstimatedBudget + r.estimated_budget,
        totalActualFundUsed: acc.totalActualFundUsed + r.actual_fund_used,
      }),
      {
        totalEvents: 0,
        totalParticipants: 0,
        totalEstimatedBudget: 0,
        totalActualFundUsed: 0,
      }
    );

    const availableAcademicYears = Array.from(
      new Set(
        distinctYearRows
          .map((r) => r.academicYear)
          .filter((y): y is string => Boolean(y))
      )
    ).sort((a, b) => b.localeCompare(a));

    return {
      ok: true,
      data: {
        collegeSettings: settingsRow
          ? formatCollegeSettings(settingsRow)
          : defaultCollegeSettings(),
        rows: summaryRows,
        totals,
        availableAcademicYears,
      },
    };
  });
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Mitigate spreadsheet formula injection (including whitespace/tab/CR-prefixed formulas)
  const safe = /^[\s\t\r]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Formats summary register rows as RFC-4180 CSV with formula-injection protection.
 */
export function formatSummaryCsv(rows: SummaryRegisterRow[]): string {
  const headers = [
    "Reference Number",
    "Academic Year",
    "Event Title",
    "Origin",
    "Host",
    "Community Scope",
    "Category",
    "Venue",
    "Start Time",
    "End Time",
    "Status",
    "Estimated Budget (INR)",
    "Actual Fund Used (INR)",
    "Funding Source",
    "Students",
    "Faculty",
    "External",
    "Total Participants",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.reference_number || "",
        row.academic_year || "",
        row.title,
        row.origin_type,
        row.host_name,
        row.community_scope || "",
        row.category,
        row.venue_name || "",
        row.start_time,
        row.end_time,
        row.status,
        row.estimated_budget,
        row.actual_fund_used,
        row.funding_source,
        row.student_count,
        row.faculty_count,
        row.external_count,
        row.total_participants,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return lines.join("\r\n");
}
