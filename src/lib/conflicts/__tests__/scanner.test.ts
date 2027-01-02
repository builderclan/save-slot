import { describe, it, expect } from "vitest";
import type { CampusEvent, EventAudience, Venue } from "@/types/database";
import { findSafeSlots, rankAlternativeVenues } from "../scanner";

const targetVenue: Venue = {
  id: "v-target",
  name: "Main Seminar Hall",
  building: "Block A",
  capacity: 100,
  is_active: true,
};

const activeVenues: Venue[] = [
  targetVenue,
  {
    id: "v-huge",
    name: "Grand Auditorium",
    building: "Block C",
    capacity: 500,
    is_active: true,
  },
  {
    id: "v-best-fit",
    name: "Innovation Hall",
    building: "Block B",
    capacity: 120,
    is_active: true,
  },
  {
    id: "v-small",
    name: "Lab 101",
    building: "Block A",
    capacity: 40,
    is_active: true,
  },
];

const defaultAudience: EventAudience = {
  departments: [],
  students: true,
  studentYears: [],
  faculty: false,
  staff: false,
};

const defaultPolicy = {
  timezone: "Asia/Kolkata",
  allowSundays: false,
  campusOpenTime: "08:00",
  campusCloseTime: "18:00",
};

function makeBooking(overrides: Partial<CampusEvent>): CampusEvent {
  return {
    id: "b-1",
    origin_type: "community",
    title: "Existing Event",
    slug: "existing-event",
    description: "Booked event",
    category: "Tech",
    status: "published",
    venue_id: "v-target",
    start_time: "2027-01-12T04:30:00.000Z", // 10:00 IST
    end_time: "2027-01-12T06:30:00.000Z", // 12:00 IST
    location_name: "Main Seminar Hall",
    audience: {
      departments: [],
      students: false,
      studentYears: [],
      faculty: true,
      staff: false,
    },
    ...overrides,
  };
}

describe("Safe-Slot Scanner", () => {
  it("ranks best-fit alternative venues before oversized auditoriums", () => {
    const start = new Date("2027-01-12T04:30:00.000Z");
    const end = new Date("2027-01-12T06:30:00.000Z");

    const ranked = rankAlternativeVenues(targetVenue, activeVenues, [], start, end);
    expect(ranked.map((v) => v.id)).toEqual(["v-best-fit", "v-huge", "v-small"]);
  });

  it("places same_venue_later 30 minutes after the LATEST overlapping event", () => {
    const earlier = makeBooking({
      id: "b-1",
      start_time: "2027-01-12T04:30:00.000Z", // 10:00 IST
      end_time: "2027-01-12T05:30:00.000Z", // 11:00 IST
      community: {
        id: "c-1",
        name: "Club A",
        slug: "club-a",
        code: "CA",
        scope: "internal",
        category: "Tech",
      },
    });
    const later = makeBooking({
      id: "b-2",
      start_time: "2027-01-12T05:00:00.000Z", // 10:30 IST
      end_time: "2027-01-12T07:00:00.000Z", // 12:30 IST
      community: {
        id: "c-2",
        name: "Club B",
        slug: "club-b",
        code: "CB",
        scope: "internal",
        category: "Tech",
      },
    });

    const slots = findSafeSlots({
      targetVenue,
      activeVenues,
      windowBookings: [earlier, later],
      requestedStart: new Date("2027-01-12T04:30:00.000Z"),
      requestedEnd: new Date("2027-01-12T06:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: false,
      hasLeadTimeViolation: false,
      hasVenueConflict: true,
      hasAudienceConflict: false,
      hasSundayViolation: false,
      hasAfterHoursViolation: false,
      overlappingEvents: [earlier, later],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    const sameDay = slots.find((s) => s.type === "same_venue_later");
    expect(sameDay).toBeDefined();
    expect(sameDay?.start_time).toBe("2027-01-12T07:30:00.000Z"); // 13:00 IST = 12:30 + 30m
    expect(sameDay?.reason).toContain("Club B");
    expect(sameDay?.fixes).toContain("30m buffer");
  });

  it("omits same-time alternative venues when an audience conflict exists", () => {
    const competing = makeBooking({
      id: "aud-1",
      venue_id: "v-best-fit",
      audience: defaultAudience,
    });

    const slots = findSafeSlots({
      targetVenue,
      activeVenues,
      windowBookings: [competing],
      requestedStart: new Date("2027-01-12T04:30:00.000Z"),
      requestedEnd: new Date("2027-01-12T06:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: false,
      hasLeadTimeViolation: false,
      hasVenueConflict: false,
      hasAudienceConflict: true,
      hasSundayViolation: false,
      hasAfterHoursViolation: false,
      overlappingEvents: [competing],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    expect(slots.find((s) => s.type === "alternative_venue")).toBeUndefined();
    expect(slots.length).toBeGreaterThan(0);
  });

  it("skips disallowed Sunday and aligns after-hours requests within campus hours", () => {
    // 2027-01-10 is Sunday in IST; 21:00–23:00 IST
    const slots = findSafeSlots({
      targetVenue,
      activeVenues,
      windowBookings: [],
      requestedStart: new Date("2027-01-10T15:30:00.000Z"),
      requestedEnd: new Date("2027-01-10T17:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: false,
      hasLeadTimeViolation: false,
      hasVenueConflict: false,
      hasAudienceConflict: false,
      hasSundayViolation: true,
      hasAfterHoursViolation: true,
      overlappingEvents: [],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].start_time).toBe("2027-01-11T02:30:00.000Z"); // Mon 08:00 IST
    expect(slots[0].fixes).toContain("Skips Sunday");
    expect(slots[0].fixes).toContain("Within campus hours");
  });

  it("falls back to largest smaller venues when no alternative meets target capacity", () => {
    const start = new Date("2027-01-12T04:30:00.000Z");
    const end = new Date("2027-01-12T06:30:00.000Z");
    const smallerOnly: Venue[] = [
      targetVenue,
      { id: "v-tiny", name: "Room 1", building: "Block A", capacity: 25, is_active: true },
      { id: "v-med", name: "Room 2", building: "Block A", capacity: 80, is_active: true },
      { id: "v-small", name: "Room 3", building: "Block A", capacity: 50, is_active: true },
    ];

    const ranked = rankAlternativeVenues(targetVenue, smallerOnly, [], start, end);
    expect(ranked.map((v) => v.id)).toEqual(["v-med", "v-small", "v-tiny"]);
  });

  it("returns empty safeSlots when all candidate slots across the 5-day scan are occupied", () => {
    const allWeekBookings = Array.from({ length: 7 }, (_, i) =>
      makeBooking({
        id: `busy-${i}`,
        venue_id: "v-target",
        start_time: new Date(`2027-01-${11 + i}T02:30:00.000Z`).toISOString(),
        end_time: new Date(`2027-01-${11 + i}T12:30:00.000Z`).toISOString(),
      }),
    );

    const slots = findSafeSlots({
      targetVenue,
      activeVenues: [targetVenue],
      windowBookings: allWeekBookings,
      requestedStart: new Date("2027-01-11T04:30:00.000Z"),
      requestedEnd: new Date("2027-01-11T06:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: false,
      hasLeadTimeViolation: false,
      hasVenueConflict: true,
      hasAudienceConflict: false,
      hasSundayViolation: false,
      hasAfterHoursViolation: false,
      overlappingEvents: [allWeekBookings[0]],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    expect(slots).toEqual([]);
  });

  it("skips an occupied earliest safe date in Scenario A and picks the next open working day", () => {
    // now = 2027-01-01 10:00 IST -> earliest safe raw = 2027-01-09 (Saturday) 10:00 IST
    // 2027-01-09 is occupied; 2027-01-10 is Sunday (disallowed); should land on Mon 2027-01-11
    const saturdayBusy = makeBooking({
      id: "sat-busy",
      venue_id: "v-target",
      start_time: "2027-01-09T04:30:00.000Z", // Sat 10:00 IST
      end_time: "2027-01-09T06:30:00.000Z", // Sat 12:00 IST
    });

    const slots = findSafeSlots({
      targetVenue,
      activeVenues: [targetVenue],
      windowBookings: [saturdayBusy],
      requestedStart: new Date("2027-01-03T04:30:00.000Z"),
      requestedEnd: new Date("2027-01-03T06:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: false,
      hasLeadTimeViolation: true,
      hasVenueConflict: false,
      hasAudienceConflict: false,
      hasSundayViolation: false,
      hasAfterHoursViolation: false,
      overlappingEvents: [],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].start_time.startsWith("2027-01-11")).toBe(true);
    expect(slots[0].fixes).toContain("Meets 7-day notice");
  });

  it("uses custom requiredLeadTimeDays in Scenario A offset and strings", () => {
    const slots = findSafeSlots({
      targetVenue,
      activeVenues: [targetVenue],
      windowBookings: [],
      requestedStart: new Date("2027-01-03T04:30:00.000Z"),
      requestedEnd: new Date("2027-01-03T06:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: false,
      hasLeadTimeViolation: true,
      hasVenueConflict: false,
      hasAudienceConflict: false,
      hasSundayViolation: false,
      hasAfterHoursViolation: false,
      leadTimeEnabled: true,
      requiredLeadTimeDays: 14,
      overlappingEvents: [],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].start_time.startsWith("2027-01-16")).toBe(true);
    expect(slots[0].fixes).toContain("Meets 14-day notice");
    expect(slots[0].reason).toContain("14-day notice");
    if (slots[1]) {
      expect(slots[1].reason).toContain("14+ days campus notice");
    }
  });

  it("omits notice pills and uses +1 day offset when leadTimeEnabled is false", () => {
    const slots = findSafeSlots({
      targetVenue,
      activeVenues: [targetVenue],
      windowBookings: [],
      requestedStart: new Date("2026-12-30T04:30:00.000Z"),
      requestedEnd: new Date("2026-12-30T06:30:00.000Z"),
      durationMinutes: 120,
      audience: defaultAudience,
      policy: defaultPolicy,
      hasPastDate: true,
      hasLeadTimeViolation: false,
      hasVenueConflict: false,
      hasAudienceConflict: false,
      hasSundayViolation: false,
      hasAfterHoursViolation: false,
      leadTimeEnabled: false,
      requiredLeadTimeDays: 14,
      overlappingEvents: [],
      now: new Date("2027-01-01T04:30:00.000Z"),
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].start_time.startsWith("2027-01-02")).toBe(true);
    expect(slots[0].fixes?.some((f) => f.includes("notice"))).toBe(false);
    expect(slots[0].reason).not.toContain("notice");
  });
});
