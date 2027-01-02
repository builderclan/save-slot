import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  checkEventConflicts,
  doAudiencesOverlap,
  getOverlappingAudience,
} from "../engine";
import {
  differenceInCampusCalendarDays,
  formatInCampusTz,
  getCampusDateParts,
} from "../timezone";
import { addDays } from "date-fns";
import util from "util";
import type { EventAudience } from "@/types/database";

const {
  mockSelect,
  mockSelectWhereCalls,
  queueQueryResults,
  resetQueryQueue,
} = vi.hoisted(() => {
  let queryQueue: unknown[][] = [];
  const mockSelectWhereCalls: unknown[] = [];

  const queueQueryResults = (...results: unknown[][]) => {
    queryQueue.push(...results);
  };

  const resetQueryQueue = () => {
    queryQueue = [];
    mockSelectWhereCalls.length = 0;
  };

  const mockSelect = vi.fn().mockImplementation(() => {
    const createChain = () => {
      const getNext = () => queryQueue.shift() ?? [];
      interface MockSelectChain {
        from: (table: unknown) => MockSelectChain;
        innerJoin: (...args: unknown[]) => MockSelectChain;
        leftJoin: (...args: unknown[]) => MockSelectChain;
        where: (...args: unknown[]) => MockSelectChain;
        orderBy: (...args: unknown[]) => MockSelectChain;
        limit: (...args: unknown[]) => Promise<unknown[]>;
        then: (
          resolve: (v: unknown[]) => unknown,
          reject?: (e: unknown) => unknown,
        ) => Promise<unknown>;
      }

      const chain: MockSelectChain = {
        from: vi.fn().mockImplementation(() => chain),
        innerJoin: vi.fn().mockImplementation(() => chain),
        leftJoin: vi.fn().mockImplementation(() => chain),
        where: vi.fn().mockImplementation((...args: unknown[]) => {
          mockSelectWhereCalls.push(args[0]);
          return chain;
        }),
        orderBy: vi.fn().mockImplementation(() => chain),
        limit: vi.fn().mockImplementation(() => Promise.resolve(getNext())),
        then: (resolve, reject) =>
          Promise.resolve(getNext()).then(resolve, reject),
      };
      return chain;
    };
    return createChain();
  });

  return {
    mockSelect,
    mockSelectWhereCalls,
    queueQueryResults,
    resetQueryQueue,
  };
});

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
  };

  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) =>
      op(mockDbClient),
  };
});

describe("Conflict Detection Engine v2 (checkEventConflicts)", () => {
  const venueId = "11111111-2222-3333-4444-555555555555";
  const mockVenue = {
    id: venueId,
    name: "Turing Auditorium",
    building: "Computer Science Center",
    capacity: 250,
    isActive: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetQueryQueue();
  });

  it("verifies a completely clean slot with 2 batched queries", async () => {
    const futureDate = addDays(new Date(), 10);
    const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
    });

    expect(mockSelect).toHaveBeenCalledTimes(2);
    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(false);
    expect(result.severity).toBe("none");
    expect(result.reasons).toEqual([]);
    expect(result.conflictingEvent).toBeNull();
    expect(result.conflictingEvents).toEqual([]);
    expect(result.message).toContain("verified and completely clash-free");
    expect(result.safeSlots).toHaveLength(0);
  });

  it("flags VENUE_NOT_FOUND as a blocker when the venue does not exist", async () => {
    const futureDate = addDays(new Date(), 10);
    const startTime = new Date(futureDate.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([], []);

    const result = await checkEventConflicts({ venueId, startTime, endTime });

    expect(result.severity).toBe("blocker");
    expect(result.reasons?.some((r) => r.code === "VENUE_NOT_FOUND")).toBe(true);
    expect(result.safeSlots).toHaveLength(0);
  });

  it("flags VENUE_INACTIVE as a blocker and suggests active alternative venues", async () => {
    const futureDate = addDays(new Date(), 10);
    const startTime = new Date(futureDate.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults(
      [
        { ...mockVenue, isActive: false },
        {
          id: "alt-1",
          name: "Innovation Hall",
          building: "Block B",
          capacity: 260,
          isActive: true,
        },
      ],
      [],
    );

    const result = await checkEventConflicts({ venueId, startTime, endTime });

    expect(result.severity).toBe("blocker");
    expect(result.reasons?.some((r) => r.code === "VENUE_INACTIVE")).toBe(true);
    expect(result.safeSlots[0]?.venue_id).toBe("alt-1");
    expect(result.safeSlots[0]?.fixes).toContain("Active venue");
  });

  it("flags PAST_DATE as a blocker distinct from LEAD_TIME_VIOLATION", async () => {
    const pastDate = addDays(new Date(), -2);
    const startTime = new Date(pastDate.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(pastDate.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({ venueId, startTime, endTime });

    expect(result.severity).toBe("blocker");
    expect(result.reasons?.some((r) => r.code === "PAST_DATE")).toBe(true);
    expect(result.reasons?.some((r) => r.code === "LEAD_TIME_VIOLATION")).toBe(
      false,
    );
  });

  it("flags a lead-time policy violation when event is less than 7 days in advance", async () => {
    const nearDate = addDays(new Date(), 3);
    const startTime = new Date(nearDate.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(nearDate.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({ venueId, startTime, endTime });

    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(true);
    expect(result.severity).toBe("overrideable");
    expect(result.message).toContain(
      "must be submitted at least 7 days in advance",
    );
    expect(result.leadTimeDays).toBeLessThan(7);
    expect(result.safeSlots.length).toBeGreaterThan(0);
    expect(result.safeSlots[0].label).toContain("Earliest Safe Date");
    expect(result.safeSlots[0].fixes).toContain("Meets 7-day notice");
  });

  it("skips lead-time violation when leadTimeEnabled is false while still blocking PAST_DATE", async () => {
    const tomorrow = addDays(new Date(), 1);
    const startTime = new Date(tomorrow.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(tomorrow.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);
    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
      schedulingPolicy: { leadTimeEnabled: false, leadTimeDays: 14 },
    });

    expect(result.hasLeadTimeViolation).toBe(false);
    expect(result.leadTimeEnabled).toBe(false);
    expect(result.requiredLeadTimeDays).toBe(14);
    expect(result.severity).toBe("none");

    const yesterday = addDays(new Date(), -1);
    const pastStart = new Date(yesterday.setHours(10, 0, 0, 0)).toISOString();
    const pastEnd = new Date(yesterday.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);
    const pastResult = await checkEventConflicts({
      venueId,
      startTime: pastStart,
      endTime: pastEnd,
      schedulingPolicy: { leadTimeEnabled: false, leadTimeDays: 14 },
    });

    expect(pastResult.severity).toBe("blocker");
    expect(pastResult.reasons?.some((r) => r.code === "PAST_DATE")).toBe(true);
    expect(pastResult.hasLeadTimeViolation).toBe(false);
  });

  it("enforces custom leadTimeDays (14 and 2 days) and reports them in messages", async () => {
    const tenDaysOut = addDays(new Date(), 10);
    const startTime = new Date(tenDaysOut.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(tenDaysOut.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);
    const strict = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
      schedulingPolicy: { leadTimeEnabled: true, leadTimeDays: 14 },
    });
    expect(strict.hasLeadTimeViolation).toBe(true);
    expect(strict.requiredLeadTimeDays).toBe(14);
    expect(strict.message).toContain("at least 14 days in advance");

    const threeDaysOut = addDays(new Date(), 3);
    const s2 = new Date(threeDaysOut.setHours(10, 0, 0, 0)).toISOString();
    const e2 = new Date(threeDaysOut.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);
    const relaxed = await checkEventConflicts({
      venueId,
      startTime: s2,
      endTime: e2,
      schedulingPolicy: { leadTimeEnabled: true, leadTimeDays: 2 },
    });
    expect(relaxed.hasLeadTimeViolation).toBe(false);
    expect(relaxed.requiredLeadTimeDays).toBe(2);
  });

  it("uses calendar-day notice so 7 calendar days in advance is compliant", async () => {
    const calendarDate = addDays(new Date(), 7);
    calendarDate.setUTCHours(8, 0, 0, 0);
    const startTime = calendarDate.toISOString();
    calendarDate.setUTCHours(10, 0, 0, 0);
    const endTime = calendarDate.toISOString();

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
      schedulingPolicy: { timezone: "UTC" },
    });

    expect(result.hasLeadTimeViolation).toBe(false);
    expect(result.leadTimeDays).toBe(7);
  });

  it("handles overnight events ending the following day with positive duration", async () => {
    const futureDate = addDays(new Date(), 10);
    const startTime = new Date(futureDate.setHours(21, 0, 0, 0)).toISOString();
    const nextDay = addDays(futureDate, 1);
    const endTime = new Date(nextDay.setHours(2, 0, 0, 0)).toISOString();

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({ venueId, startTime, endTime });

    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(false);
    expect(result.message).toContain("verified and completely clash-free");
  });

  it("computes calendar-day notice in campus timezone across UTC midnight boundary", () => {
    const now = new Date("2027-01-03T10:00:00.000Z");
    const start = new Date("2027-01-09T19:00:00.000Z");

    expect(differenceInCampusCalendarDays(start, now, "Asia/Kolkata")).toBe(7);
    expect(differenceInCampusCalendarDays(start, now, "UTC")).toBe(6);
  });

  it("applies campus timezone to checkEventConflicts lead-time evaluation", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-03T10:00:00.000Z"));
      const startTime = "2027-01-09T19:00:00.000Z";
      const endTime = "2027-01-09T21:00:00.000Z";

      queueQueryResults([mockVenue], []);
      const istResult = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: true,
          campusOpenTime: null,
          campusCloseTime: null,
        },
      });
      expect(istResult.leadTimeDays).toBe(7);
      expect(istResult.hasLeadTimeViolation).toBe(false);

      queueQueryResults([mockVenue], []);
      const utcResult = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        schedulingPolicy: {
          timezone: "UTC",
          allowSundays: true,
          campusOpenTime: null,
          campusCloseTime: null,
        },
      });
      expect(utcResult.leadTimeDays).toBe(6);
      expect(utcResult.hasLeadTimeViolation).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back safely when given an invalid IANA timezone string", () => {
    const sample = new Date("2027-01-11T10:30:00.000Z");
    const parts = getCampusDateParts(sample, "Invalid/Timezone_Name");
    expect(parts.dateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(parts.hhmm).toMatch(/^\d{2}:\d{2}$/);
    expect(formatInCampusTz(sample, "Invalid/Timezone_Name", "time")).toMatch(
      /AM|PM/,
    );
  });

  it("rejects zero-duration requests where startTime equals endTime", async () => {
    const futureDate = addDays(new Date(), 10);
    const ts = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();

    await expect(
      checkEventConflicts({ venueId, startTime: ts, endTime: ts }),
    ).rejects.toThrow("End time must be different from start time.");
  });

  it("distinguishes VENUE_SOFT_HOLD from VENUE_HARD_CONFLICT and returns all overlaps", async () => {
    const futureDate = addDays(new Date(), 12);
    const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(16, 0, 0, 0)).toISOString();
    const endTimeLater = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

    const softHoldEvent = {
      id: "pending-1",
      title: "Pending AI Talk",
      slug: "pending-ai-talk",
      description: "Waiting approval",
      start_time: startTime,
      end_time: endTime,
      location_name: "Turing Auditorium",
      category: "Tech" as const,
      status: "pending_stage2" as const,
      venue_id: venueId,
      community: { id: "comm-1", name: "AI Club", slug: "ai", code: "AI", scope: "internal", category: "Tech" as const },
      venue: mockVenue,
    };

    const hardEvent = {
      id: "pub-2",
      title: "Robotics Workshop",
      slug: "robotics-workshop",
      description: "Confirmed",
      start_time: startTime,
      end_time: endTimeLater,
      location_name: "Turing Auditorium",
      category: "Tech" as const,
      status: "published" as const,
      venue_id: venueId,
      community: { id: "comm-2", name: "IEEE Student Branch", slug: "ieee", code: "IEEE", scope: "external", category: "Tech" as const },
      venue: mockVenue,
    };

    queueQueryResults([mockVenue], [softHoldEvent, hardEvent]);

    const result = await checkEventConflicts({ venueId, startTime, endTime });

    expect(result.hasConflict).toBe(true);
    expect(result.severity).toBe("blocker");
    expect(result.conflictingEvents).toHaveLength(2);
    expect(result.reasons?.map((r) => r.code)).toContain("VENUE_SOFT_HOLD");
    expect(result.reasons?.map((r) => r.code)).toContain("VENUE_HARD_CONFLICT");
    expect(result.message).toContain("already booked");
  });

  it("ignores self when excludeEventId is supplied during rescheduling", async () => {
    const futureDate = addDays(new Date(), 10);
    const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();
    const currentEventId = "my-current-event-uuid";

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
      excludeEventId: currentEventId,
    });

    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(false);
    const bookingWhereCall = mockSelectWhereCalls[1];
    expect(util.inspect(bookingWhereCall, { depth: null })).toContain(
      currentEventId,
    );
  });

  describe("Target Audience Conflict Detection", () => {
    it("evaluates audience overlap correctly", () => {
      expect(doAudiencesOverlap(["All Students"], ["All Students"])).toBe(true);
      expect(doAudiencesOverlap(["All Students"], ["1st Year", "2nd Year"])).toBe(true);
      expect(doAudiencesOverlap(["3rd Year"], ["All Students"])).toBe(true);
      expect(doAudiencesOverlap(["2nd Year"], ["2nd Year", "3rd Year"])).toBe(true);
      expect(doAudiencesOverlap(["1st Year"], ["Final Year"])).toBe(false);
      expect(doAudiencesOverlap(["Faculty & Staff"], ["1st Year"])).toBe(false);
    });

    it("extracts overlapping audience cohorts correctly", () => {
      expect(getOverlappingAudience(["All Students"], ["All Students"])).toEqual(["All Students"]);
      expect(getOverlappingAudience(["All Students"], ["2nd Year"])).toEqual([
        "2nd Year Students",
      ]);
      expect(
        getOverlappingAudience(
          ["1st Year", "2nd Year"],
          ["2nd Year", "3rd Year"],
        ),
      ).toEqual(["2nd Year Students"]);
      expect(getOverlappingAudience(["1st Year"], ["3rd Year"])).toEqual([]);
    });

    it("uses department AND year intersections for students and scopes faculty/staff by department", () => {
      const eceFirstYear: EventAudience = {
        departments: ["ECE"],
        students: true,
        studentYears: ["1st Year"],
        faculty: false,
        staff: false,
      };
      expect(
        doAudiencesOverlap(eceFirstYear, {
          ...eceFirstYear,
          studentYears: ["2nd Year"],
        }),
      ).toBe(false);
      expect(
        doAudiencesOverlap(eceFirstYear, {
          ...eceFirstYear,
          departments: ["CSE"],
        }),
      ).toBe(false);
      expect(
        doAudiencesOverlap(eceFirstYear, { ...eceFirstYear, studentYears: [] }),
      ).toBe(true);
    });

    it("detects audience collision in another venue and omits same-time alternative venues", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

      const competingEvent = {
        id: "competing-event-456",
        title: "Web Dev Bootcamp",
        slug: "web-dev-bootcamp",
        description: "Hands-on web dev",
        start_time: startTime,
        end_time: endTime,
        location_name: "Ada Lovelace Lab",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: "different-venue-uuid",
        target_audience: ["2nd Year", "3rd Year"],
        community: { id: "comm-2", name: "Web Dev Society", slug: "web-dev", code: "WDS", scope: "internal", category: "Tech" as const },
        venue: { id: "different-venue-uuid", name: "Ada Lovelace Lab", capacity: 50, isActive: true },
      };

      queueQueryResults(
        [
          mockVenue,
          { id: "alt-1", name: "Seminar Hall", building: "Block B", capacity: 250, isActive: true },
        ],
        [competingEvent],
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["2nd Year"],
      });

      expect(result.hasConflict).toBe(false);
      expect(result.hasAudienceConflict).toBe(true);
      expect(result.severity).toBe("advisory");
      expect(result.conflictingAudienceEvent?.id).toBe("competing-event-456");
      expect(result.overlappingAudience).toEqual(["2nd Year Students"]);
      expect(
        result.safeSlots.find((s) => s.type === "alternative_venue"),
      ).toBeUndefined();
    });

    it("flags Sunday and after-hours policy warnings and aligns safe slots in policyTz", async () => {
      // 2027-01-11 is Monday; 21:00–23:00 IST
      const startTime = "2027-01-11T15:30:00.000Z";
      const endTime = "2027-01-11T17:30:00.000Z";

      queueQueryResults([mockVenue], []);

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: false,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.hasConflict).toBe(false);
      expect(result.hasAfterHoursViolation).toBe(true);
      expect(result.severity).toBe("advisory");
      expect(result.safeSlots[0]?.start_time).toBe("2027-01-11T02:30:00.000Z");
      expect(result.safeSlots[0]?.label).toContain("8:00 AM");
    });

    it("does not recommend an occupied alternative venue even with a disjoint audience", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(16, 0, 0, 0)).toISOString();

      const targetClash = {
        id: "target-clash-1",
        title: "Target Room Event",
        slug: "target-room-event",
        description: "Occupied target",
        start_time: startTime,
        end_time: endTime,
        location_name: "Turing Auditorium",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: venueId,
        target_audience: ["1st Year"],
      };
      const altClashDisjointAudience = {
        id: "alt-clash-disjoint",
        title: "Faculty Meeting",
        slug: "faculty-meeting",
        description: "Occupied alt venue",
        start_time: startTime,
        end_time: endTime,
        location_name: "Innovation Hall",
        category: "Academic" as const,
        status: "published" as const,
        venue_id: "alt-occupied",
        audience: {
          departments: [],
          students: false,
          studentYears: [],
          faculty: true,
          staff: false,
        },
      };

      queueQueryResults(
        [
          mockVenue,
          { id: "alt-occupied", name: "Innovation Hall", building: "Block B", capacity: 250, isActive: true },
        ],
        [targetClash, altClashDisjointAudience],
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        audience: {
          departments: [],
          students: true,
          studentYears: ["1st Year"],
          faculty: false,
          staff: false,
        },
      });

      expect(
        result.safeSlots.find((s) => s.venue_id === "alt-occupied"),
      ).toBeUndefined();
    });

    it("does not suggest an occupied morning slot when aligning an after-hours request", async () => {
      // 2027-01-11 is Monday; request is 21:00–23:00 IST, morning 08:00–10:00 IST is already booked
      const startTime = "2027-01-11T15:30:00.000Z";
      const endTime = "2027-01-11T17:30:00.000Z";
      const morningBooking = {
        id: "morning-busy",
        title: "Morning Seminar",
        slug: "morning-seminar",
        description: "Blocks 08:00–10:00 IST",
        start_time: "2027-01-11T02:30:00.000Z", // 08:00 IST
        end_time: "2027-01-11T04:30:00.000Z", // 10:00 IST
        location_name: "Turing Auditorium",
        category: "Academic" as const,
        status: "published" as const,
        venue_id: venueId,
        target_audience: ["Faculty"],
      };

      queueQueryResults([mockVenue], [morningBooking]);

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: false,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.hasAfterHoursViolation).toBe(true);
      expect(
        result.safeSlots.find((s) => s.start_time === "2027-01-11T02:30:00.000Z"),
      ).toBeUndefined();
      // Should advance to Tue 2027-01-12 08:00 IST
      expect(result.safeSlots[0]?.start_time).toBe("2027-01-12T02:30:00.000Z");
    });

    it("caps conflictingEvents at MAX_CONFLICT_RESULTS (5)", async () => {
      const futureDate = addDays(new Date(), 12);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(16, 0, 0, 0)).toISOString();

      const sevenClashes = Array.from({ length: 7 }, (_, i) => ({
        id: `clash-${i}`,
        title: `Event ${i}`,
        slug: `event-${i}`,
        description: "Overlap",
        start_time: startTime,
        end_time: endTime,
        location_name: "Turing Auditorium",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: venueId,
        target_audience: ["All Students"],
      }));

      queueQueryResults([mockVenue], sevenClashes);

      const result = await checkEventConflicts({ venueId, startTime, endTime });

      expect(result.conflictingEvents).toHaveLength(5);
      expect(result.conflictingAudienceEvents).toHaveLength(5);
    });

    it("preserves VENUE_HARD_CONFLICT classification when 5 soft holds precede a published booking", async () => {
      const futureDate = addDays(new Date(), 12);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(16, 0, 0, 0)).toISOString();

      const fiveSoftHolds = Array.from({ length: 5 }, (_, i) => ({
        id: `soft-${i}`,
        title: `Pending ${i}`,
        slug: `pending-${i}`,
        description: "Pending hold",
        start_time: startTime,
        end_time: endTime,
        location_name: "Turing Auditorium",
        category: "Tech" as const,
        status: "pending_stage2" as const,
        venue_id: venueId,
        target_audience: ["All Students"],
      }));
      const publishedAfter = {
        id: "hard-6",
        title: "Confirmed Summit",
        slug: "confirmed-summit",
        description: "Confirmed booking",
        start_time: startTime,
        end_time: endTime,
        location_name: "Turing Auditorium",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: venueId,
        target_audience: ["All Students"],
      };

      queueQueryResults([mockVenue], [...fiveSoftHolds, publishedAfter]);

      const result = await checkEventConflicts({ venueId, startTime, endTime });

      expect(result.conflictingEvents).toHaveLength(5);
      expect(result.conflictingEvent?.id).toBe("hard-6");
      expect(result.reasons?.some((r) => r.code === "VENUE_HARD_CONFLICT")).toBe(true);
      expect(result.message).toContain("already booked");
    });

    it("returns lightweight dayBookings scoped to the target venue and campus date", async () => {
      const startTime = "2027-01-12T04:30:00.000Z"; // 10:00 IST
      const endTime = "2027-01-12T06:30:00.000Z"; // 12:00 IST

      queueQueryResults(
        [mockVenue],
        [
          {
            id: "same-day-soft",
            title: "Afternoon Sync",
            slug: "afternoon-sync",
            description: "Soft hold",
            start_time: "2027-01-12T08:30:00.000Z", // 14:00 IST
            end_time: "2027-01-12T10:30:00.000Z", // 16:00 IST
            location_name: "Turing Auditorium",
            category: "Tech" as const,
            status: "pending_stage2" as const,
            venue_id: venueId,
            target_audience: ["Faculty"],
          },
          {
            id: "ends-at-midnight",
            title: "Ends At Midnight",
            slug: "ends-at-midnight",
            description: "Ends exactly at 00:00 IST on Jan 12",
            start_time: "2027-01-11T16:30:00.000Z", // Jan 11 22:00 IST
            end_time: "2027-01-11T18:30:00.000Z", // Jan 12 00:00 IST
            location_name: "Turing Auditorium",
            category: "Tech" as const,
            status: "published" as const,
            venue_id: venueId,
            target_audience: ["Faculty"],
          },
          {
            id: "next-day",
            title: "Tomorrow Event",
            slug: "tomorrow-event",
            description: "Different day",
            start_time: "2027-01-13T04:30:00.000Z",
            end_time: "2027-01-13T06:30:00.000Z",
            location_name: "Turing Auditorium",
            category: "Tech" as const,
            status: "published" as const,
            venue_id: venueId,
            target_audience: ["Faculty"],
          },
        ],
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: false,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.dayBookings).toHaveLength(1);
      expect(result.dayBookings?.[0]).toMatchObject({
        id: "same-day-soft",
        title: "Afternoon Sync",
        is_soft_hold: true,
      });
    });

    it("caches Intl.DateTimeFormat safely and falls back cleanly on invalid timezones", () => {
      const sample = new Date("2026-06-30T19:00:00.000Z"); // 2026-07-01 00:30 IST
      const first = getCampusDateParts(sample, "Asia/Kolkata");
      const second = getCampusDateParts(sample, "Asia/Kolkata");
      expect(second).toEqual(first);
      expect(first.dateKey).toBe("2026-07-01");
      expect(first.hhmm).toBe("00:30");

      const formatted1 = formatInCampusTz(sample, "Asia/Kolkata", "month_day");
      const formatted2 = formatInCampusTz(sample, "Asia/Kolkata", "month_day");
      expect(formatted2).toBe(formatted1);
      expect(formatted1).toBe("Jul 1");

      // Invalid timezone should fall back without throwing or poisoning subsequent calls
      expect(() => getCampusDateParts(sample, "Invalid/Zone")).not.toThrow();
      expect(() => formatInCampusTz(sample, "Invalid/Zone", "month_day")).not.toThrow();
      expect(formatInCampusTz(sample, "Invalid/Zone", "month_day")).toBe("Jun 30");
      expect(getCampusDateParts(sample, "Asia/Kolkata").dateKey).toBe("2026-07-01");
    });
  });
});
