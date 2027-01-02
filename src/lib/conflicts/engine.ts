import { withDbRetry } from "@/lib/db";
import { events, venues, communities, departments } from "@/db/schema";
import {
  eq,
  ne,
  and,
  asc,
  inArray,
  lt,
  gt,
  or,
  type SQL,
} from "drizzle-orm";
import { formatCampusEvent, formatVenue } from "@/db/adapters";
import type {
  CampusEvent,
  ConflictCheckResult,
  ConflictReason,
  ConflictSeverity,
  DayBookingSlot,
  Venue,
  EventAudience,
} from "@/types/database";
import { addDays } from "date-fns";
import {
  DEFAULT_SCHEDULING_POLICY,
  differenceInCampusCalendarDays,
  getCampusDateParts,
} from "./timezone";
import {
  doAudiencesOverlap,
  getOverlappingAudience,
  resolveEventAudience,
} from "./audience";
import {
  ACTIVE_BOOKING_STATUSES,
  DEFAULT_LEAD_TIME_DAYS,
  MAX_CONFLICT_RESULTS,
  SAFE_SLOT_SCAN_DAYS,
  isSoftHoldStatus,
} from "./constants";
import { findSafeSlots } from "./scanner";

export {
  ACTIVE_BOOKING_STATUSES,
  doAudiencesOverlap,
  getOverlappingAudience,
};

export interface SchedulingPolicy {
  timezone?: string;
  allowSundays?: boolean;
  campusOpenTime?: string | null;
  campusCloseTime?: string | null;
  leadTimeEnabled?: boolean;
  leadTimeDays?: number;
}

const SEVERITY_RANK: Record<ConflictSeverity, number> = {
  none: 0,
  advisory: 1,
  overrideable: 2,
  blocker: 3,
};

function maxSeverity(reasons: ConflictReason[]): ConflictSeverity {
  let highest: ConflictSeverity = "none";
  for (const r of reasons) {
    if (SEVERITY_RANK[r.severity] > SEVERITY_RANK[highest]) {
      highest = r.severity;
    }
  }
  return highest;
}

function overlapsRange(
  candidate: CampusEvent,
  start: Date,
  end: Date,
): boolean {
  const cStart = new Date(candidate.start_time).getTime();
  const cEnd = new Date(candidate.end_time).getTime();
  return cStart < end.getTime() && cEnd > start.getTime();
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

  if (end.getTime() === start.getTime()) {
    throw new Error("End time must be different from start time.");
  }

  // If end < start within 24h (explicit overnight event), adjust end by 24 elapsed hours;
  // reject clearly inverted multi-day ranges instead of silently reporting clash-free.
  if (end.getTime() < start.getTime()) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
    if (end.getTime() <= start.getTime()) {
      throw new Error("End time must be after start time.");
    }
  }

  const policyTz =
    params.schedulingPolicy?.timezone || DEFAULT_SCHEDULING_POLICY.timezone;
  const allowSundays =
    params.schedulingPolicy?.allowSundays ??
    DEFAULT_SCHEDULING_POLICY.allowSundays;
  const campusOpenTime =
    params.schedulingPolicy?.campusOpenTime === undefined
      ? DEFAULT_SCHEDULING_POLICY.campusOpenTime
      : params.schedulingPolicy.campusOpenTime;
  const campusCloseTime =
    params.schedulingPolicy?.campusCloseTime === undefined
      ? DEFAULT_SCHEDULING_POLICY.campusCloseTime
      : params.schedulingPolicy.campusCloseTime;

  const leadTimeEnabled = params.schedulingPolicy?.leadTimeEnabled ?? true;
  const requiredLeadTimeDays =
    params.schedulingPolicy?.leadTimeDays ?? DEFAULT_LEAD_TIME_DAYS;

  const diffDays = differenceInCampusCalendarDays(start, now, policyTz);
  const hasPastDate = start.getTime() < now.getTime();
  const hasLeadTimeViolation =
    leadTimeEnabled && diffDays < requiredLeadTimeDays;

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

  // Scan window starts 1 day before `start` so earlier same-day aligned slots (e.g., after-hours
  // 21:00 aligned back to 08:00 campus open) are always checked against existing bookings.
  const scanStart = addDays(start, -1);
  const earliestSafeHorizonEnd = addDays(
    now,
    (leadTimeEnabled ? requiredLeadTimeDays + 1 : 1) + SAFE_SLOT_SCAN_DAYS + 2,
  );
  const requestedHorizonEnd = addDays(end, SAFE_SLOT_SCAN_DAYS + 2);
  const scanEnd =
    (hasLeadTimeViolation || hasPastDate) &&
    earliestSafeHorizonEnd.getTime() > requestedHorizonEnd.getTime()
      ? earliestSafeHorizonEnd
      : requestedHorizonEnd;

  // Fetch all active bookings in the scan window (no venue/audience pre-filter) so
  // rankAlternativeVenues never recommends an occupied room with a disjoint audience.
  const bookingConditions: SQL[] = [
    inArray(events.status, [...ACTIVE_BOOKING_STATUSES]),
    lt(events.startTime, scanEnd),
    gt(events.endTime, scanStart),
  ];
  if (excludeEventId) {
    bookingConditions.push(ne(events.id, excludeEventId));
  }

  // 2 parallel batched queries (replaces 6–8 sequential round trips).
  const [venueRows, bookingRows] = await Promise.all([
    withDbRetry((client) =>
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
        .where(or(eq(venues.isActive, true), eq(venues.id, venueId))),
    ),
    withDbRetry((client) =>
      client
        .select({
          id: events.id,
          originType: events.originType,
          referenceNumber: events.referenceNumber,
          academicYear: events.academicYear,
          communityId: events.communityId,
          departmentId: events.departmentId,
          title: events.title,
          slug: events.slug,
          description: events.description,
          category: events.category,
          targetAudience: events.targetAudience,
          audience: events.audience,
          startTime: events.startTime,
          endTime: events.endTime,
          venueId: events.venueId,
          locationName: events.locationName,
          isVirtual: events.isVirtual,
          status: events.status,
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
        .where(and(...bookingConditions))
        .orderBy(asc(events.startTime)),
    ),
  ]);

  const allVenues: Venue[] = venueRows.map(formatVenue);
  const targetVenue: Venue | null =
    allVenues.find((v) => v.id === venueId) ?? null;
  const activeVenues: Venue[] = allVenues.filter((v) => v.is_active);
  const windowBookings: CampusEvent[] = bookingRows.map(formatCampusEvent);

  const reasons: ConflictReason[] = [];

  if (!targetVenue) {
    reasons.push({
      code: "VENUE_NOT_FOUND",
      severity: "blocker",
      title: "Venue Not Found",
      message: "The selected venue could not be found.",
    });
  } else if (!targetVenue.is_active) {
    reasons.push({
      code: "VENUE_INACTIVE",
      severity: "blocker",
      title: "Venue Unavailable",
      message: `${targetVenue.name} is currently inactive and cannot be booked.`,
    });
  }

  if (hasPastDate) {
    reasons.push({
      code: "PAST_DATE",
      severity: "blocker",
      title: "Past Date Selected",
      message: "This event start time is in the past. Please choose an upcoming date.",
    });
  }

  // Classify ALL overlapping venue bookings in deterministic start-time order before capping
  // returned arrays at MAX_CONFLICT_RESULTS, so a published clash is never masked by 5 earlier soft holds.
  const allConflictingEvents = windowBookings.filter(
    (candidate) =>
      candidate.venue_id === venueId && overlapsRange(candidate, start, end),
  );
  const hardConflicts = allConflictingEvents.filter(
    (e) => !isSoftHoldStatus(e.status),
  );
  const softHolds = allConflictingEvents.filter((e) =>
    isSoftHoldStatus(e.status),
  );
  const prioritizedConflictingEvents = [...hardConflicts, ...softHolds];
  const conflictingEvents = prioritizedConflictingEvents.slice(
    0,
    MAX_CONFLICT_RESULTS,
  );
  const conflictingEvent: CampusEvent | null = conflictingEvents[0] ?? null;
  const hasVenueConflict = allConflictingEvents.length > 0;
  const hasConflict = hasVenueConflict;

  for (const clash of conflictingEvents) {
    const softHold = isSoftHoldStatus(clash.status);
    const organizer =
      clash.community?.name || clash.department?.name || "another organizer";
    reasons.push({
      code: softHold ? "VENUE_SOFT_HOLD" : "VENUE_HARD_CONFLICT",
      severity: "blocker",
      title: softHold ? "Tentative Hold in Venue" : "Venue Already Booked",
      message: softHold
        ? `${targetVenue?.name || "This venue"} has a tentative hold for "${clash.title}" by ${organizer} (${clash.status === "pending_stage2" ? "pending Stage 2" : "pending executive approval"}).`
        : `${targetVenue?.name || "This venue"} is already booked for "${clash.title}" by ${organizer}.`,
      eventId: clash.id,
      eventStatus: clash.status,
    });
  }

  // All overlapping audience events (checking venue clashes first, then other venues)
  const conflictingAudienceEvents: CampusEvent[] = [];
  let overlappingAudience: string[] = [];

  for (const candidate of windowBookings) {
    if (!overlapsRange(candidate, start, end)) continue;
    if (!doAudiencesOverlap(audience, candidate.audience ?? candidate.target_audience)) {
      continue;
    }
    conflictingAudienceEvents.push(candidate);
    if (conflictingAudienceEvents.length === 1) {
      overlappingAudience = getOverlappingAudience(
        audience,
        candidate.audience ?? candidate.target_audience,
      );
    }
    if (conflictingAudienceEvents.length >= MAX_CONFLICT_RESULTS) break;
  }

  const conflictingAudienceEvent: CampusEvent | null =
    conflictingAudienceEvents[0] ?? null;
  const hasAudienceConflict = conflictingAudienceEvents.length > 0;

  const separateAudienceEvent =
    conflictingAudienceEvents.find(
      (candidate) => !conflictingEvents.some((e) => e.id === candidate.id),
    ) ?? null;

  if (separateAudienceEvent) {
    const separateOverlap = getOverlappingAudience(
      audience,
      separateAudienceEvent.audience ?? separateAudienceEvent.target_audience,
    );
    const cohortsStr =
      separateOverlap.length > 0
        ? separateOverlap.join(", ")
        : "your target audience";
    const organizer =
      separateAudienceEvent.community?.name ||
      separateAudienceEvent.department?.name ||
      "another organizer";
    reasons.push({
      code: "AUDIENCE_OVERLAP",
      severity: "advisory",
      title: "Audience Overlap",
      message: `"${separateAudienceEvent.title}" (${organizer}) is scheduled at the same time for ${cohortsStr}. Student turnout may be divided.`,
      eventId: separateAudienceEvent.id,
      eventStatus: separateAudienceEvent.status,
    });
  }

  if (hasLeadTimeViolation && !hasPastDate) {
    reasons.push({
      code: "LEAD_TIME_VIOLATION",
      severity: "overrideable",
      title: "Short Advance Notice",
      message: `Events must be submitted at least ${requiredLeadTimeDays} day${
        requiredLeadTimeDays === 1 ? "" : "s"
      } in advance (this date is in ${diffDays} day${
        diffDays === 1 ? "" : "s"
      }).`,
    });
  }

  if (hasSundayViolation) {
    reasons.push({
      code: "SUNDAY_POLICY",
      severity: "advisory",
      title: "Sunday Scheduling Notice",
      message:
        "Scheduled on a Sunday — campus policy flags Sunday events for review.",
    });
  }

  if (hasAfterHoursViolation && campusOpenTime && campusCloseTime) {
    reasons.push({
      code: "AFTER_HOURS_POLICY",
      severity: "advisory",
      title: "After-Hours Scheduling Notice",
      message: `Scheduled outside campus hours (${campusOpenTime}–${campusCloseTime}) — flagged for review.`,
    });
  }

  const needsSuggestions =
    (targetVenue !== null && !targetVenue.is_active) ||
    hasPastDate ||
    hasConflict ||
    hasLeadTimeViolation ||
    hasAudienceConflict ||
    hasSundayViolation ||
    hasAfterHoursViolation;

  const durationMinutes = Math.max(
    30,
    Math.round((end.getTime() - start.getTime()) / 60000),
  );

  const combinedOverlapping = [
    ...conflictingEvents,
    ...conflictingAudienceEvents.filter(
      (ae) => !conflictingEvents.some((ve) => ve.id === ae.id),
    ),
  ];

  const safeSlots =
    targetVenue && needsSuggestions
      ? findSafeSlots({
          targetVenue,
          activeVenues,
          windowBookings,
          requestedStart: start,
          requestedEnd: end,
          durationMinutes,
          audience,
          policy: {
            timezone: policyTz,
            allowSundays,
            campusOpenTime,
            campusCloseTime,
          },
          hasPastDate,
          hasLeadTimeViolation,
          hasVenueConflict,
          hasAudienceConflict,
          hasSundayViolation,
          hasAfterHoursViolation,
          leadTimeEnabled,
          requiredLeadTimeDays,
          overlappingEvents: combinedOverlapping,
          now,
        })
      : [];

  let message = "This slot is verified and completely clash-free.";
  const messages: string[] = [];

  if (!targetVenue) {
    messages.push("The selected venue could not be found.");
  } else if (!targetVenue.is_active) {
    messages.push(
      `${targetVenue.name} is currently inactive and cannot be booked.`,
    );
  }

  if (hasPastDate) {
    messages.push(
      "This event start time is in the past. Please choose an upcoming date.",
    );
  }

  if (hasConflict && conflictingEvent) {
    const softHold = isSoftHoldStatus(conflictingEvent.status);
    const organizer =
      conflictingEvent.community?.name ||
      conflictingEvent.department?.name ||
      "another organizer";
    messages.push(
      softHold
        ? `${targetVenue?.name || "This venue"} has a tentative hold for "${conflictingEvent.title}" by ${organizer}.`
        : `${targetVenue?.name || "This venue"} is already booked for "${conflictingEvent.title}" by ${organizer}.`,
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

  if (hasLeadTimeViolation && !hasPastDate) {
    messages.push(
      `Events must be submitted at least ${requiredLeadTimeDays} day${
        requiredLeadTimeDays === 1 ? "" : "s"
      } in advance (this date is in ${diffDays} day${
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

  const dayBookings: DayBookingSlot[] = windowBookings
    .filter((b) => {
      if (b.venue_id !== venueId) return false;
      const bEnd = new Date(b.end_time);
      const bStartParts = getCampusDateParts(new Date(b.start_time), policyTz);
      const bEndParts = getCampusDateParts(bEnd, policyTz);
      if (
        bEndParts.dateKey === startParts.dateKey &&
        bEndParts.hhmm === "00:00" &&
        bEnd.getUTCSeconds() === 0 &&
        bEnd.getUTCMilliseconds() === 0
      ) {
        return false;
      }
      return (
        bStartParts.dateKey <= startParts.dateKey &&
        bEndParts.dateKey >= startParts.dateKey
      );
    })
    .map((b) => ({
      id: b.id,
      title: b.title,
      start_time: b.start_time,
      end_time: b.end_time,
      status: b.status,
      is_soft_hold: isSoftHoldStatus(b.status),
    }));

  return {
    hasConflict,
    hasVenueConflict,
    hasAudienceConflict,
    hasLeadTimeViolation,
    leadTimeEnabled,
    requiredLeadTimeDays,
    hasSundayViolation,
    hasAfterHoursViolation,
    policyWarnings,
    leadTimeDays: diffDays,
    severity: maxSeverity(reasons),
    reasons,
    conflictingEvent,
    conflictingEvents,
    conflictingAudienceEvent,
    conflictingAudienceEvents,
    overlappingAudience,
    message,
    safeSlots,
    dayBookings,
  };
}
