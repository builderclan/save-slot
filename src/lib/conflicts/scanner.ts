import { addDays, addMinutes } from "date-fns";
import type {
  CampusEvent,
  EventAudience,
  SafeSlotSuggestion,
  Venue,
} from "@/types/database";
import { doAudiencesOverlap } from "./audience";
import {
  DEFAULT_LEAD_TIME_DAYS,
  SAFE_SLOT_BUFFER_MINUTES,
  SAFE_SLOT_SCAN_DAYS,
} from "./constants";
import { formatInCampusTz, getCampusDateParts } from "./timezone";

export interface ResolvedSchedulingPolicy {
  timezone: string;
  allowSundays: boolean;
  campusOpenTime: string | null;
  campusCloseTime: string | null;
}

export function isSlotWithinCampusHours(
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

export function skipSundayIfDisallowed(
  date: Date,
  allowSundays: boolean,
  timeZone: string,
): Date {
  if (!allowSundays && getCampusDateParts(date, timeZone).isSunday) {
    return addDays(date, 1);
  }
  return date;
}

export function alignSlotToWorkingWindow(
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

function overlapsWindow(
  bookingStart: number,
  bookingEnd: number,
  slotStart: Date,
  slotEnd: Date,
): boolean {
  return bookingStart < slotEnd.getTime() && bookingEnd > slotStart.getTime();
}

const bookingBoundsCache = new WeakMap<CampusEvent, [number, number]>();

function getBookingBounds(booking: CampusEvent): [number, number] {
  let bounds = bookingBoundsCache.get(booking);
  if (!bounds) {
    bounds = [
      new Date(booking.start_time).getTime(),
      new Date(booking.end_time).getTime(),
    ];
    bookingBoundsCache.set(booking, bounds);
  }
  return bounds;
}

function hasVenueClashInMemory(
  venueId: string,
  slotStart: Date,
  slotEnd: Date,
  bookings: CampusEvent[],
): boolean {
  return bookings.some((b) => {
    if (b.venue_id !== venueId) return false;
    const [bStart, bEnd] = getBookingBounds(b);
    return overlapsWindow(bStart, bEnd, slotStart, slotEnd);
  });
}

function hasAudienceClashInMemory(
  audience: EventAudience,
  slotStart: Date,
  slotEnd: Date,
  bookings: CampusEvent[],
): boolean {
  return bookings.some((b) => {
    const [bStart, bEnd] = getBookingBounds(b);
    if (!overlapsWindow(bStart, bEnd, slotStart, slotEnd)) {
      return false;
    }
    return doAudiencesOverlap(audience, b.audience ?? b.target_audience);
  });
}

/**
 * Ranks free active alternative venues by best-fit capacity relative to the target venue:
 * venues with `capacity >= targetCapacity` first (smallest sufficient room first),
 * then smaller venues descending by capacity.
 */
export function rankAlternativeVenues(
  targetVenue: Venue | null,
  activeVenues: Venue[],
  windowBookings: CampusEvent[],
  slotStart: Date,
  slotEnd: Date,
): Venue[] {
  const targetId = targetVenue?.id ?? null;
  const targetCap = targetVenue?.capacity ?? 0;

  const freeVenues = activeVenues.filter(
    (v) =>
      v.is_active &&
      v.id !== targetId &&
      !hasVenueClashInMemory(v.id, slotStart, slotEnd, windowBookings),
  );

  return freeVenues.sort((a, b) => {
    const aCap = a.capacity ?? 0;
    const bCap = b.capacity ?? 0;
    const aFits = aCap >= targetCap;
    const bFits = bCap >= targetCap;
    if (aFits !== bFits) return aFits ? -1 : 1;
    if (aFits) {
      if (aCap !== bCap) return aCap - bCap;
    } else {
      if (aCap !== bCap) return bCap - aCap;
    }
    return a.name.localeCompare(b.name);
  });
}

export interface FindSafeSlotsInput {
  targetVenue: Venue | null;
  activeVenues: Venue[];
  windowBookings: CampusEvent[];
  requestedStart: Date;
  requestedEnd: Date;
  durationMinutes: number;
  audience: EventAudience;
  policy: ResolvedSchedulingPolicy;
  hasPastDate: boolean;
  hasLeadTimeViolation: boolean;
  hasVenueConflict: boolean;
  hasAudienceConflict: boolean;
  hasSundayViolation: boolean;
  hasAfterHoursViolation: boolean;
  leadTimeEnabled?: boolean;
  requiredLeadTimeDays?: number;
  overlappingEvents: CampusEvent[];
  now: Date;
}

export function findSafeSlots(input: FindSafeSlotsInput): SafeSlotSuggestion[] {
  const {
    targetVenue,
    activeVenues,
    windowBookings,
    requestedStart,
    requestedEnd,
    durationMinutes,
    audience,
    policy,
    hasPastDate,
    hasLeadTimeViolation,
    hasVenueConflict,
    hasAudienceConflict,
    hasSundayViolation,
    hasAfterHoursViolation,
    leadTimeEnabled = true,
    requiredLeadTimeDays = DEFAULT_LEAD_TIME_DAYS,
    overlappingEvents,
    now,
  } = input;

  const { timezone: policyTz, allowSundays, campusOpenTime, campusCloseTime } =
    policy;

  const isSlotCompliant = (s: Date, e: Date) =>
    (allowSundays || !getCampusDateParts(s, policyTz).isSunday) &&
    isSlotWithinCampusHours(s, e, campusOpenTime, campusCloseTime, policyTz);

  const safeSlots: SafeSlotSuggestion[] = [];
  const canBookTarget = Boolean(targetVenue && targetVenue.is_active);
  const startParts = getCampusDateParts(requestedStart, policyTz);

  if (hasLeadTimeViolation || hasPastDate) {
    // SCENARIO A: Date is in the past or violates the advance notice rule.
    // Scan forward from now + (requiredLeadTimeDays + 1) days (or +1 day if disabled).
    const baseOffsetDays = leadTimeEnabled ? requiredLeadTimeDays + 1 : 1;
    const baseSafeRaw = addDays(now, baseOffsetDays);
    const baseParts = getCampusDateParts(baseSafeRaw, policyTz);
    const [startH, startM] = startParts.hhmm.split(":").map(Number);
    const [baseH, baseM] = baseParts.hhmm.split(":").map(Number);
    const baseSafeDay = addMinutes(
      baseSafeRaw,
      startH * 60 + startM - (baseH * 60 + baseM),
    );
    baseSafeDay.setUTCSeconds(0, 0);

    let earliestSafeSlot: { start: Date; end: Date } | null = null;
    let cursor = baseSafeDay;

    for (let dayOffset = 0; dayOffset < SAFE_SLOT_SCAN_DAYS; dayOffset++) {
      const { start: s, end: e } = alignSlotToWorkingWindow(
        dayOffset === 0 ? cursor : addDays(cursor, 1),
        durationMinutes,
        allowSundays,
        campusOpenTime,
        campusCloseTime,
        policyTz,
      );
      cursor = s;

      if (!isSlotCompliant(s, e)) continue;

      const audienceBusy = hasAudienceClashInMemory(
        audience,
        s,
        e,
        windowBookings,
      );
      if (audienceBusy) continue;

      if (!earliestSafeSlot) {
        earliestSafeSlot = { start: s, end: e };
      }

      if (
        canBookTarget &&
        targetVenue &&
        !hasVenueClashInMemory(targetVenue.id, s, e, windowBookings)
      ) {
        const isFirstMatch = safeSlots.length === 0;
        const noticeFix = `Meets ${requiredLeadTimeDays}-day notice`;
        const fixes = leadTimeEnabled ? [noticeFix] : [];
        if (hasVenueConflict) fixes.push("Avoids venue clash");
        else if (hasAudienceConflict) fixes.push("Avoids audience clash");

        safeSlots.push({
          type: "next_day",
          label: isFirstMatch
            ? `Earliest Safe Date (${formatInCampusTz(s, policyTz, "weekday_month_day")})`
            : `Following Day (${formatInCampusTz(s, policyTz, "weekday_month_day")})`,
          venue_id: targetVenue.id,
          venue_name: targetVenue.name,
          start_time: s.toISOString(),
          end_time: e.toISOString(),
          reason: leadTimeEnabled
            ? isFirstMatch
              ? `Complies with ${requiredLeadTimeDays}-day notice and working hours in ${targetVenue.name}.`
              : `Clash-free working-day date with full ${requiredLeadTimeDays}+ days campus notice.`
            : isFirstMatch
              ? `Complies with working hours in ${targetVenue.name}.`
              : `Clash-free upcoming working-day date.`,
          fixes,
        });

        // Also offer 1 best-fit alternative venue on the earliest safe date
        if (isFirstMatch && safeSlots.length < 3) {
          const alts = rankAlternativeVenues(
            targetVenue,
            activeVenues,
            windowBookings,
            s,
            e,
          );
          if (alts[0]) {
            safeSlots.push({
              type: "alternative_venue",
              label: `${alts[0].name} (${formatInCampusTz(s, policyTz, "month_day")})`,
              venue_id: alts[0].id,
              venue_name: alts[0].name,
              start_time: s.toISOString(),
              end_time: e.toISOString(),
              reason: `Policy-cleared alternative venue available during this time window (Capacity: ${alts[0].capacity}).`,
              fixes: [
                ...(leadTimeEnabled ? [noticeFix] : []),
                `Best-fit (${alts[0].capacity} seats)`,
              ],
            });
          }
        }
      } else if (!canBookTarget && earliestSafeSlot && safeSlots.length === 0) {
        const alts = rankAlternativeVenues(
          targetVenue,
          activeVenues,
          windowBookings,
          s,
          e,
        );
        if (alts[0]) {
          safeSlots.push({
            type: "alternative_venue",
            label: `${alts[0].name} (${formatInCampusTz(s, policyTz, "month_day")})`,
            venue_id: alts[0].id,
            venue_name: alts[0].name,
            start_time: s.toISOString(),
            end_time: e.toISOString(),
            reason: leadTimeEnabled
              ? `Active alternative venue available with full ${requiredLeadTimeDays}+ days notice (Capacity: ${alts[0].capacity}).`
              : `Active alternative venue available during this time window (Capacity: ${alts[0].capacity}).`,
            fixes: [
              ...(leadTimeEnabled ? [`Meets ${requiredLeadTimeDays}-day notice`] : []),
              `Active venue (${alts[0].capacity} seats)`,
            ],
          });
        }
      }

      if (safeSlots.length >= 3) break;
    }

    return safeSlots.slice(0, 3);
  }

  // SCENARIO B: Requested date meets the 7-day advance notice rule.
  // Option 1: Same Venue Later Today — clear past the LATEST overlapping event + 30m buffer.
  if (canBookTarget && targetVenue && overlappingEvents.length > 0) {
    const latestClash = overlappingEvents.reduce((latest, cur) =>
      new Date(cur.end_time).getTime() > new Date(latest.end_time).getTime()
        ? cur
        : latest,
    );
    const slot1Start = addMinutes(
      new Date(latestClash.end_time),
      SAFE_SLOT_BUFFER_MINUTES,
    );
    const slot1End = addMinutes(slot1Start, durationMinutes);

    if (
      isSlotCompliant(slot1Start, slot1End) &&
      !hasVenueClashInMemory(targetVenue.id, slot1Start, slot1End, windowBookings) &&
      !hasAudienceClashInMemory(audience, slot1Start, slot1End, windowBookings)
    ) {
      safeSlots.push({
        type: "same_venue_later",
        label: `Same Day Later (${formatInCampusTz(slot1Start, policyTz, "time")})`,
        venue_id: targetVenue.id,
        venue_name: targetVenue.name,
        start_time: slot1Start.toISOString(),
        end_time: slot1End.toISOString(),
        reason: `${SAFE_SLOT_BUFFER_MINUTES}-minute buffer after ${
          latestClash.community?.name ||
          latestClash.department?.name ||
          "prior event"
        } concludes.`,
        fixes: [
          hasVenueConflict ? "Avoids venue clash" : "Avoids audience clash",
          `${SAFE_SLOT_BUFFER_MINUTES}m buffer`,
        ],
      });
    }
  }

  // Option 2: Best-Fit Alternative Active Venue at the Exact Same Time
  if (
    !hasAudienceConflict &&
    isSlotCompliant(requestedStart, requestedEnd)
  ) {
    const alts = rankAlternativeVenues(
      targetVenue,
      activeVenues,
      windowBookings,
      requestedStart,
      requestedEnd,
    ).slice(0, 2);

    for (const altV of alts) {
      safeSlots.push({
        type: "alternative_venue",
        label: `${altV.name} (Same Time)`,
        venue_id: altV.id,
        venue_name: altV.name,
        start_time: requestedStart.toISOString(),
        end_time: requestedEnd.toISOString(),
        reason: `Unoccupied during this time window (Capacity: ${altV.capacity}).`,
        fixes: [
          !canBookTarget ? "Active venue" : "Avoids venue clash",
          `Best-fit (${altV.capacity} seats)`,
        ],
      });
      if (safeSlots.length >= 3) break;
    }
  }

  // Option 3: Next Working Day Within Campus Hours in Target Venue
  if (canBookTarget && targetVenue && safeSlots.length < 3) {
    let cursor =
      hasAfterHoursViolation &&
      !hasSundayViolation &&
      !hasVenueConflict &&
      !hasAudienceConflict
        ? requestedStart
        : addDays(requestedStart, 1);

    for (let dayOffset = 0; dayOffset < SAFE_SLOT_SCAN_DAYS; dayOffset++) {
      const candidate = dayOffset === 0 ? cursor : addDays(cursor, 1);
      const { start: s, end: e } = alignSlotToWorkingWindow(
        candidate,
        durationMinutes,
        allowSundays,
        campusOpenTime,
        campusCloseTime,
        policyTz,
      );
      cursor = s;

      if (!isSlotCompliant(s, e)) continue;
      if (
        hasVenueClashInMemory(targetVenue.id, s, e, windowBookings) ||
        hasAudienceClashInMemory(audience, s, e, windowBookings)
      ) {
        continue;
      }

      const fixes: string[] = [];
      if (hasVenueConflict) fixes.push("Avoids venue clash");
      else if (hasAudienceConflict) fixes.push("Avoids audience clash");
      if (hasSundayViolation) fixes.push("Skips Sunday");
      if (hasAfterHoursViolation) fixes.push("Within campus hours");
      if (fixes.length === 0) fixes.push("Clash-free slot");

      safeSlots.push({
        type: "next_day",
        label: `${formatInCampusTz(s, policyTz, "weekday_month_day")} (${formatInCampusTz(s, policyTz, "time")})`,
        venue_id: targetVenue.id,
        venue_name: targetVenue.name,
        start_time: s.toISOString(),
        end_time: e.toISOString(),
        reason: "Clash-free working-day slot within campus operating hours.",
        fixes,
      });
      break;
    }
  }

  return safeSlots.slice(0, 3);
}
