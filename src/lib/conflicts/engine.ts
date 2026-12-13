import { withDbRetry } from "@/lib/db";
import { events, venues, communities, departments } from "@/db/schema";
import {
  eq,
  ne,
  and,
  inArray,
  lt,
  gt,
  desc,
  notExists,
  getTableColumns,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { formatCampusEvent, formatVenue } from "@/db/adapters";
import {
  CampusEvent,
  ConflictCheckResult,
  SafeSlotSuggestion,
  Venue,
  EventAudience,
} from "@/types/database";
import {
  addDays,
  addMinutes,
  differenceInCalendarDays,
} from "date-fns";
import {
  doAudiencesOverlap,
  getOverlappingAudience,
  getPotentiallyOverlappingCohorts,
  resolveEventAudience,
} from "./audience";

export {
  doAudiencesOverlap,
  getOverlappingAudience,
  getPotentiallyOverlappingCohorts,
};

const ACTIVE_BOOKING_STATUSES = [
  "pending_stage2",
  "pending_executive",
  "published",
  "pending_report_verification",
  "completed",
];

export interface SchedulingPolicy {
  timezone?: string;
  allowSundays?: boolean;
  campusOpenTime?: string | null;
  campusCloseTime?: string | null;
}

function getCampusDateParts(date: Date, timeZone: string) {
  try {
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
    }).format(date);
    const dateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const hhmm = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    return {
      isSunday: weekday === "Sun",
      dateKey,
      hhmm: hhmm.startsWith("24:") ? `00:${hhmm.slice(3)}` : hhmm,
    };
  } catch {
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      isSunday: date.getDay() === 0,
      dateKey: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      hhmm: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    };
  }
}

function isSlotWithinCampusHours(
  slotStart: Date,
  slotEnd: Date,
  campusOpenTime: string | null,
  campusCloseTime: string | null,
  timeZone: string,
): boolean {
  if (!campusOpenTime || !campusCloseTime) return true;
  const s = getCampusDateParts(slotStart, timeZone);
  const e = getCampusDateParts(slotEnd, timeZone);
  return (
    s.dateKey === e.dateKey &&
    s.hhmm >= campusOpenTime &&
    e.hhmm <= campusCloseTime
  );
}

function skipSundayIfDisallowed(
  date: Date,
  allowSundays: boolean,
  timeZone: string,
): Date {
  if (!allowSundays && getCampusDateParts(date, timeZone).isSunday) {
    return addDays(date, 1);
  }
  return date;
}

function alignSlotToWorkingWindow(
  candidateStart: Date,
  durationMinutes: number,
  allowSundays: boolean,
  campusOpenTime: string | null,
  campusCloseTime: string | null,
  timeZone: string,
): { start: Date; end: Date } {
  let alignedStart = skipSundayIfDisallowed(candidateStart, allowSundays, timeZone);
  let alignedEnd = addMinutes(alignedStart, durationMinutes);

  if (
    campusOpenTime &&
    campusCloseTime &&
    !isSlotWithinCampusHours(
      alignedStart,
      alignedEnd,
      campusOpenTime,
      campusCloseTime,
      timeZone,
    )
  ) {
    // Shift start to campus opening time in the campus timezone by adjusting by minute offset
    const s = getCampusDateParts(alignedStart, timeZone);
    const [openH, openM] = campusOpenTime.split(":").map(Number);
    const [curH, curM] = s.hhmm.split(":").map(Number);
    if (
      Number.isFinite(openH) &&
      Number.isFinite(openM) &&
      Number.isFinite(curH) &&
      Number.isFinite(curM)
    ) {
      const deltaMinutes = openH * 60 + openM - (curH * 60 + curM);
      alignedStart = addMinutes(alignedStart, deltaMinutes);
      alignedStart = skipSundayIfDisallowed(alignedStart, allowSundays, timeZone);
      alignedEnd = addMinutes(alignedStart, durationMinutes);
    }
  }

  return { start: alignedStart, end: alignedEnd };
}

function formatInCampusTz(
  date: Date,
  timeZone: string,
  style: "weekday_month_day" | "month_day" | "time",
): string {
  const options: Intl.DateTimeFormatOptions =
    style === "weekday_month_day"
      ? { timeZone, weekday: "short", month: "short", day: "numeric" }
      : style === "month_day"
      ? { timeZone, month: "short", day: "numeric" }
      : { timeZone, hour: "numeric", minute: "2-digit", hour12: true };

  try {
    return new Intl.DateTimeFormat("en-US", options).format(date);
  } catch {
    const fallbackOptions = { ...options, timeZone: "UTC" };
    return new Intl.DateTimeFormat("en-US", fallbackOptions).format(date);
  }
}

function buildAudienceOverlapFilter(
  audience: EventAudience,
): SQL {
  const departmentOverlap =
    audience.departments.length === 0
      ? sql`true`
      : sql`(
          jsonb_array_length(${events.audience}->'departments') = 0
          OR (${events.audience}->'departments') ?| ARRAY[
            ${sql.join(
              audience.departments.map((department) => sql`${department}`),
              sql`, `,
            )}
          ]::text[]
        )`;
  const studentYearOverlap =
    audience.studentYears.length === 0
      ? sql`true`
      : sql`(
          jsonb_array_length(${events.audience}->'studentYears') = 0
          OR (${events.audience}->'studentYears') ?| ARRAY[
            ${sql.join(
              audience.studentYears.map((year) => sql`${year}`),
              sql`, `,
            )}
          ]::text[]
        )`;
  const overlappingGroups: SQL[] = [];

  if (audience.students) {
    overlappingGroups.push(sql`(
      COALESCE((${events.audience}->>'students')::boolean, false)
      AND ${departmentOverlap}
      AND ${studentYearOverlap}
    )`);
  }
  if (audience.faculty) {
    overlappingGroups.push(sql`(
      COALESCE((${events.audience}->>'faculty')::boolean, false)
      AND ${departmentOverlap}
    )`);
  }
  if (audience.staff) {
    overlappingGroups.push(sql`(
      COALESCE((${events.audience}->>'staff')::boolean, false)
      AND ${departmentOverlap}
    )`);
  }

  return overlappingGroups.length > 1
    ? or(...overlappingGroups)!
    : overlappingGroups[0] ?? sql`false`;
}

async function hasAudienceClashAtSlot(params: {
  slotStart: Date;
  slotEnd: Date;
  audience: EventAudience;
  excludeEventId?: string;
}): Promise<boolean> {
  const conditions = [
    inArray(events.status, ACTIVE_BOOKING_STATUSES),
    lt(events.startTime, params.slotEnd),
    gt(events.endTime, params.slotStart),
    buildAudienceOverlapFilter(params.audience),
  ];
  if (params.excludeEventId) {
    conditions.push(ne(events.id, params.excludeEventId));
  }

  const rows = await withDbRetry((client) =>
    client
      .select({ id: events.id })
      .from(events)
      .where(and(...conditions))
      .limit(1),
  );

  return rows.length > 0;
}

export async function checkEventConflicts(params: {
  venueId: string;
  startTime: string; // ISO string
  endTime: string; // ISO string
  excludeEventId?: string;
  category?: string;
  audience?: EventAudience;
  targetAudience?: string[];
  schedulingPolicy?: SchedulingPolicy;
}): Promise<ConflictCheckResult> {
  const { venueId, startTime, endTime, excludeEventId } = params;
  const audience = resolveEventAudience({
    audience: params.audience,
    targetAudience: params.targetAudience,
  });

  const start = new Date(startTime);
  let end = new Date(endTime);
  const now = new Date();

  // If end <= start (e.g. overnight 21:00 to 02:00), adjust end to next day
  if (end.getTime() <= start.getTime()) {
    end = addDays(end, 1);
  }

  // 1. Check Lead-Time Policy (7 Calendar Days Advance Notice Rule)
  const diffDays = differenceInCalendarDays(start, now);
  const minRequiredDays = 7;
  const hasLeadTimeViolation = diffDays < minRequiredDays;

  // 1b. Advisory Scheduling Policy (Sundays & Campus Hours — applied when schedulingPolicy is provided)
  const policyTz = params.schedulingPolicy?.timezone || "Asia/Kolkata";
  const allowSundays = params.schedulingPolicy?.allowSundays ?? true;
  const campusOpenTime = params.schedulingPolicy?.campusOpenTime ?? null;
  const campusCloseTime = params.schedulingPolicy?.campusCloseTime ?? null;

  const startParts = getCampusDateParts(start, policyTz);
  const endParts = getCampusDateParts(end, policyTz);

  const hasSundayViolation = !allowSundays && startParts.isSunday;
  let hasAfterHoursViolation = false;
  if (campusOpenTime && campusCloseTime) {
    const crossesMidnight = endParts.dateKey !== startParts.dateKey;
    hasAfterHoursViolation =
      crossesMidnight ||
      startParts.hhmm < campusOpenTime ||
      endParts.hhmm > campusCloseTime;
  }

  const policyWarnings: string[] = [];
  if (hasSundayViolation) {
    policyWarnings.push(
      "Scheduled on a Sunday — campus policy flags Sunday events for review.",
    );
  }
  if (hasAfterHoursViolation && campusOpenTime && campusCloseTime) {
    policyWarnings.push(
      `Scheduled outside campus hours (${campusOpenTime}–${campusCloseTime}) — flagged for review.`,
    );
  }

  // 2. Query target venue info
  const targetVenueRows = await withDbRetry((client) =>
    client
      .select({
        id: venues.id,
        name: venues.name,
        building: venues.building,
        capacity: venues.capacity,
        address: venues.address,
        notes: venues.notes,
        isActive: venues.isActive,
        createdAt: venues.createdAt,
      })
      .from(venues)
      .where(eq(venues.id, venueId))
      .limit(1),
  );
  const targetVenue: Venue | null = targetVenueRows[0]
    ? formatVenue(targetVenueRows[0])
    : null;

  // 3. Query Colliding Events in the Same Venue (Soft + Hard Reservations)
  const clashConditions = [
    eq(events.venueId, venueId),
    inArray(events.status, ACTIVE_BOOKING_STATUSES),
    lt(events.startTime, end),
    gt(events.endTime, start),
  ];
  if (excludeEventId) {
    clashConditions.push(ne(events.id, excludeEventId));
  }

  const clashRows = await withDbRetry((client) =>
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
      })
      .from(events)
      .leftJoin(communities, eq(communities.id, events.communityId))
      .leftJoin(departments, eq(departments.id, events.departmentId))
      .leftJoin(venues, eq(venues.id, events.venueId))
      .where(and(...clashConditions))
      .limit(1),
  );

  const conflictingEvent: CampusEvent | null = clashRows[0]
    ? formatCampusEvent(clashRows[0])
    : null;
  const hasVenueConflict = clashRows.length > 0;
  const hasConflict = hasVenueConflict;

  // 4. Query Concurrent Active Events with an actual audience intersection.
  const audienceConditions = [
    inArray(events.status, ACTIVE_BOOKING_STATUSES),
    lt(events.startTime, end),
    gt(events.endTime, start),
    buildAudienceOverlapFilter(audience),
  ];
  if (excludeEventId) {
    audienceConditions.push(ne(events.id, excludeEventId));
  }
  if (conflictingEvent?.id) {
    audienceConditions.push(ne(events.id, conflictingEvent.id));
  }

  const concurrentAudienceRows = await withDbRetry((client) =>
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
      })
      .from(events)
      .leftJoin(communities, eq(communities.id, events.communityId))
      .leftJoin(departments, eq(departments.id, events.departmentId))
      .leftJoin(venues, eq(venues.id, events.venueId))
      .where(and(...audienceConditions))
      .limit(1),
  );

  let conflictingAudienceEvent: CampusEvent | null = null;
  let overlappingAudience: string[] = [];

  // Check if conflictingEvent in the same venue also overlaps audience
  if (
    conflictingEvent &&
    doAudiencesOverlap(audience, conflictingEvent.audience)
  ) {
    conflictingAudienceEvent = conflictingEvent;
    overlappingAudience = getOverlappingAudience(
      audience,
      conflictingEvent.audience,
    );
  }

  // Otherwise, inspect concurrent events in other campus venues
  if (!conflictingAudienceEvent) {
    for (const row of concurrentAudienceRows) {
      const candidate = formatCampusEvent(row);
      if (doAudiencesOverlap(audience, candidate.audience)) {
        conflictingAudienceEvent = candidate;
        overlappingAudience = getOverlappingAudience(
          audience,
          candidate.audience,
        );
        break;
      }
    }
  }

  const hasAudienceConflict = conflictingAudienceEvent !== null;

  // 5. Generate Safe Slot Suggestions if conflict, violation, or audience overlap exists
  const safeSlots: SafeSlotSuggestion[] = [];

  if (
    hasConflict ||
    hasLeadTimeViolation ||
    hasAudienceConflict ||
    hasSundayViolation ||
    hasAfterHoursViolation
  ) {
    const durationMinutes = Math.max(
      30,
      Math.round((end.getTime() - start.getTime()) / 60000),
    );
    const isSlotCompliant = (s: Date, e: Date) =>
      (allowSundays || !getCampusDateParts(s, policyTz).isSunday) &&
      isSlotWithinCampusHours(s, e, campusOpenTime, campusCloseTime, policyTz);

    if (hasLeadTimeViolation) {
      // SCENARIO A: Lead-time policy violation (< 7 days)
      // All suggested slots MUST comply with the 7-day rule (>= 8 days in advance)
      const baseSafeRaw = addDays(now, 8);
      const baseParts = getCampusDateParts(baseSafeRaw, policyTz);
      const [startH, startM] = startParts.hhmm.split(":").map(Number);
      const [baseH, baseM] = baseParts.hhmm.split(":").map(Number);
      const baseSafeDay = addMinutes(
        baseSafeRaw,
        startH * 60 + startM - (baseH * 60 + baseM),
      );
      baseSafeDay.setUTCSeconds(0, 0);

      // Option 1: Earliest Safe Working Date & Hours in Target Venue
      const { start: safeStart1, end: safeEnd1 } = alignSlotToWorkingWindow(
        baseSafeDay,
        durationMinutes,
        allowSundays,
        campusOpenTime,
        campusCloseTime,
        policyTz,
      );

      const safe1Compliant = isSlotCompliant(safeStart1, safeEnd1);
      const safe1HasAudienceClash = safe1Compliant
        ? await hasAudienceClashAtSlot({
            slotStart: safeStart1,
            slotEnd: safeEnd1,
            audience,
            excludeEventId,
          })
        : false;

      if (safe1Compliant && !safe1HasAudienceClash) {
        const slot1Conditions = [
          eq(events.venueId, venueId),
          inArray(events.status, ACTIVE_BOOKING_STATUSES),
          lt(events.startTime, safeEnd1),
          gt(events.endTime, safeStart1),
        ];
        if (excludeEventId) {
          slot1Conditions.push(ne(events.id, excludeEventId));
        }

        const slot1Clash = await withDbRetry((client) =>
          client
            .select({ id: events.id })
            .from(events)
            .where(and(...slot1Conditions))
            .limit(1),
        );

        if (slot1Clash.length === 0) {
          safeSlots.push({
            type: "next_day",
            label: `Earliest Safe Date (${formatInCampusTz(safeStart1, policyTz, "weekday_month_day")})`,
            venue_id: venueId,
            venue_name: targetVenue ? targetVenue.name : "Target Venue",
            start_time: safeStart1.toISOString(),
            end_time: safeEnd1.toISOString(),
            reason: `Complies with 7-day notice and working hours in ${targetVenue?.name || "your venue"}.`,
          });
        }
      }

      // Option 2: Alternative Active Venue on the Earliest Safe Date
      if (targetVenue && safe1Compliant && !safe1HasAudienceClash) {
        const altEventConditions = [
          eq(events.venueId, venues.id),
          inArray(events.status, ACTIVE_BOOKING_STATUSES),
          lt(events.startTime, safeEnd1),
          gt(events.endTime, safeStart1),
        ];
        if (excludeEventId) {
          altEventConditions.push(ne(events.id, excludeEventId));
        }

        const altVenuesRes = await withDbRetry((client) =>
          client
            .select({
              id: venues.id,
              name: venues.name,
              building: venues.building,
              capacity: venues.capacity,
              address: venues.address,
              notes: venues.notes,
              isActive: venues.isActive,
            })
            .from(venues)
            .where(
              and(
                ne(venues.id, venueId),
                eq(venues.isActive, true),
                notExists(
                  client
                    .select({ id: events.id })
                    .from(events)
                    .where(and(...altEventConditions)),
                ),
              ),
            )
            .orderBy(desc(venues.capacity))
            .limit(1),
        );

        for (const altV of altVenuesRes) {
          safeSlots.push({
            type: "alternative_venue",
            label: `${altV.name} (${formatInCampusTz(safeStart1, policyTz, "month_day")})`,
            venue_id: altV.id,
            venue_name: altV.name,
            start_time: safeStart1.toISOString(),
            end_time: safeEnd1.toISOString(),
            reason: `Policy-cleared alternative venue available during this time window.`,
          });
        }
      }

      // Option 3: Following Safe Working Day in Target Venue
      const safeStart3 = skipSundayIfDisallowed(
        addDays(safeStart1, 1),
        allowSundays,
        policyTz,
      );
      const safeEnd3 = addMinutes(safeStart3, durationMinutes);

      if (isSlotCompliant(safeStart3, safeEnd3)) {
        const slot3Conditions = [
          eq(events.venueId, venueId),
          inArray(events.status, ACTIVE_BOOKING_STATUSES),
          lt(events.startTime, safeEnd3),
          gt(events.endTime, safeStart3),
        ];
        if (excludeEventId) {
          slot3Conditions.push(ne(events.id, excludeEventId));
        }

        const slot3Clash = await withDbRetry((client) =>
          client
            .select({ id: events.id })
            .from(events)
            .where(and(...slot3Conditions))
            .limit(1),
        );

        const safe3HasAudienceClash =
          slot3Clash.length === 0
            ? await hasAudienceClashAtSlot({
                slotStart: safeStart3,
                slotEnd: safeEnd3,
                audience,
                excludeEventId,
              })
            : false;

        if (slot3Clash.length === 0 && !safe3HasAudienceClash) {
          safeSlots.push({
            type: "next_day",
            label: `Following Day (${formatInCampusTz(safeStart3, policyTz, "weekday_month_day")})`,
            venue_id: venueId,
            venue_name: targetVenue ? targetVenue.name : "Target Venue",
            start_time: safeStart3.toISOString(),
            end_time: safeEnd3.toISOString(),
            reason: `Clash-free working-day date with full 7+ days campus notice.`,
          });
        }
      }
    } else {
      // SCENARIO B: No lead-time violation (>= 7 days)
      // Option 1: Same Venue Later in the Day (within campus working hours & non-Sunday)
      const eventToClear = conflictingEvent || conflictingAudienceEvent;
      if (eventToClear) {
        const clashEnd = new Date(eventToClear.end_time);
        const slot1Start = addMinutes(clashEnd, 30); // 30-min buffer
        const slot1End = addMinutes(slot1Start, durationMinutes);

        if (isSlotCompliant(slot1Start, slot1End)) {
          const slot1Conditions = [
            eq(events.venueId, venueId),
            inArray(events.status, ACTIVE_BOOKING_STATUSES),
            lt(events.startTime, slot1End),
            gt(events.endTime, slot1Start),
          ];
          if (excludeEventId) {
            slot1Conditions.push(ne(events.id, excludeEventId));
          }

          const slot1Clash = await withDbRetry((client) =>
            client
              .select({ id: events.id })
              .from(events)
              .where(and(...slot1Conditions))
              .limit(1),
          );

          const slot1HasAudienceClash =
            slot1Clash.length === 0
              ? await hasAudienceClashAtSlot({
                  slotStart: slot1Start,
                  slotEnd: slot1End,
                  audience,
                  excludeEventId,
                })
              : false;

          if (slot1Clash.length === 0 && !slot1HasAudienceClash) {
            safeSlots.push({
              type: "same_venue_later",
              label: `Same Day Later (${formatInCampusTz(slot1Start, policyTz, "time")})`,
              venue_id: venueId,
              venue_name: targetVenue ? targetVenue.name : "Target Venue",
              start_time: slot1Start.toISOString(),
              end_time: slot1End.toISOString(),
              reason: `30-minute buffer after ${
                eventToClear.community?.name ||
                eventToClear.department?.name ||
                "prior event"
              } concludes.`,
            });
          }
        }
      }

      // Option 2: Alternative Active Venue at the Exact Same Time (only if free of audience & policy flags)
      if (targetVenue && !hasAudienceConflict && isSlotCompliant(start, end)) {
        const altEventConditions = [
          eq(events.venueId, venues.id),
          inArray(events.status, ACTIVE_BOOKING_STATUSES),
          lt(events.startTime, end),
          gt(events.endTime, start),
        ];
        if (excludeEventId) {
          altEventConditions.push(ne(events.id, excludeEventId));
        }

        const altVenuesRes = await withDbRetry((client) =>
          client
            .select({
              id: venues.id,
              name: venues.name,
              building: venues.building,
              capacity: venues.capacity,
              address: venues.address,
              notes: venues.notes,
              isActive: venues.isActive,
            })
            .from(venues)
            .where(
              and(
                ne(venues.id, venueId),
                eq(venues.isActive, true),
                notExists(
                  client
                    .select({ id: events.id })
                    .from(events)
                    .where(and(...altEventConditions)),
                ),
              ),
            )
            .orderBy(desc(venues.capacity))
            .limit(2),
        );

        for (const altV of altVenuesRes) {
          safeSlots.push({
            type: "alternative_venue",
            label: `${altV.name} (Same Time)`,
            venue_id: altV.id,
            venue_name: altV.name,
            start_time: start.toISOString(),
            end_time: end.toISOString(),
            reason: `Unoccupied during this time window (Capacity: ${altV.capacity}).`,
          });
        }
      }

      // Option 3: Next Working Day Within Campus Hours in Target Venue
      const nextDayCandidate =
        hasAfterHoursViolation && !hasSundayViolation && !hasConflict && !hasAudienceConflict
          ? start
          : addDays(start, 1);
      const { start: slot3Start, end: slot3End } = alignSlotToWorkingWindow(
        nextDayCandidate,
        durationMinutes,
        allowSundays,
        campusOpenTime,
        campusCloseTime,
        policyTz,
      );

      if (isSlotCompliant(slot3Start, slot3End)) {
        const slot3Conditions = [
          eq(events.venueId, venueId),
          inArray(events.status, ACTIVE_BOOKING_STATUSES),
          lt(events.startTime, slot3End),
          gt(events.endTime, slot3Start),
        ];
        if (excludeEventId) {
          slot3Conditions.push(ne(events.id, excludeEventId));
        }

        const slot3Clash = await withDbRetry((client) =>
          client
            .select({ id: events.id })
            .from(events)
            .where(and(...slot3Conditions))
            .limit(1),
        );

        if (slot3Clash.length === 0) {
          const hasSlot3AudienceClash = await hasAudienceClashAtSlot({
            slotStart: slot3Start,
            slotEnd: slot3End,
            audience,
            excludeEventId,
          });

          if (!hasSlot3AudienceClash) {
            safeSlots.push({
              type: "next_day",
              label: `${formatInCampusTz(slot3Start, policyTz, "weekday_month_day")} (${formatInCampusTz(slot3Start, policyTz, "time")})`,
              venue_id: venueId,
              venue_name: targetVenue ? targetVenue.name : "Target Venue",
              start_time: slot3Start.toISOString(),
              end_time: slot3End.toISOString(),
              reason: "Clash-free working-day slot within campus operating hours.",
            });
          }
        }
      }
    }
  }

  let message = "This slot is verified and completely clash-free.";
  const messages: string[] = [];

  if (hasConflict) {
    messages.push(
      `${targetVenue?.name || "This venue"} is already booked for "${conflictingEvent?.title}" by ${
        conflictingEvent?.community?.name ||
        conflictingEvent?.department?.name ||
        "another organizer"
      }.`,
    );
  }

  if (
    hasAudienceConflict &&
    conflictingAudienceEvent &&
    conflictingAudienceEvent.id !== conflictingEvent?.id
  ) {
    const cohortsStr =
      overlappingAudience.length > 0
        ? overlappingAudience.join(", ")
        : "your target audience";
    messages.push(
      `"${conflictingAudienceEvent.title}" (${
        conflictingAudienceEvent.community?.name ||
        conflictingAudienceEvent.department?.name ||
        "another organizer"
      }) is scheduled at the same time for ${cohortsStr}. Student turnout may be divided.`,
    );
  }

  if (hasLeadTimeViolation) {
    messages.push(
      `Events must be submitted at least 7 days in advance (this date is in ${diffDays} day${
        diffDays === 1 ? "" : "s"
      }).`,
    );
  }

  if (messages.length > 0) {
    message =
      messages.join(" ") +
      (safeSlots.length > 0 ? " Choose a recommended safe slot below." : "");
  } else if (policyWarnings.length > 0) {
    message =
      policyWarnings.join(" ") +
      (safeSlots.length > 0 ? " Choose a recommended safe slot below." : "");
  }

  return {
    hasConflict,
    hasVenueConflict,
    hasAudienceConflict,
    hasLeadTimeViolation,
    hasSundayViolation,
    hasAfterHoursViolation,
    policyWarnings,
    leadTimeDays: diffDays,
    conflictingEvent,
    conflictingAudienceEvent,
    overlappingAudience,
    message,
    safeSlots: safeSlots.slice(0, 3), // Return top 3 policy-cleared options
  };
}
