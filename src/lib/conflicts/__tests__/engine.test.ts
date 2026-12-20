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
          reject?: (e: unknown) => unknown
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
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) => op(mockDbClient),
  };
});

describe("Conflict Detection Engine (checkEventConflicts)", () => {
  const venueId = "11111111-2222-3333-4444-555555555555";
  const mockVenue = {
    id: venueId,
    campus_id: "campus-uuid-1",
    name: "Turing Auditorium",
    building: "Computer Science Center",
    capacity: 250,
    is_active: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetQueryQueue();
  });

  it("verifies a completely clean slot (no clashes and >= 7 days notice)", async () => {
    const futureDate = addDays(new Date(), 10);
    const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

    // 1st query: target venue lookup
    // 2nd query: clash search (empty rows = no collision)
    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
    });

    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(false);
    expect(result.conflictingEvent).toBeNull();
    expect(result.message).toContain("verified and completely clash-free");
    expect(result.safeSlots).toHaveLength(0);
  });

  it("flags a lead-time policy violation when event is less than 7 days in advance", async () => {
    const nearDate = addDays(new Date(), 3); // 3 days away (< 7)
    const startTime = new Date(nearDate.setHours(10, 0, 0, 0)).toISOString();
    const endTime = new Date(nearDate.setHours(12, 0, 0, 0)).toISOString();

    queueQueryResults(
      [mockVenue], // venue
      [], // no venue collision
      [], // earliest safe date check
      [], // alt venues query
      [] // following day check
    );

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
    });

    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(true);
    expect(result.message).toContain("must be submitted at least 7 days in advance");
    expect(result.leadTimeDays).toBeLessThan(7);
    expect(result.safeSlots.length).toBeGreaterThan(0);
    // Verified that suggestions are policy-cleared safe dates (>= 7 days in advance)
    expect(result.safeSlots[0].label).toContain("Earliest Safe Date");
  });

  it("uses calendar-day notice so that 7 calendar days in advance is compliant regardless of hour", async () => {
    const calendarDate = addDays(new Date(), 7);
    calendarDate.setHours(8, 0, 0, 0);
    const startTime = calendarDate.toISOString();
    calendarDate.setHours(10, 0, 0, 0);
    const endTime = calendarDate.toISOString();

    queueQueryResults([mockVenue], []);

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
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

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
    });

    expect(result.hasConflict).toBe(false);
    expect(result.hasLeadTimeViolation).toBe(false);
    expect(result.message).toContain("verified and completely clash-free");
  });

  it("computes calendar-day notice in campus timezone across UTC midnight boundary", () => {
    // 2027-01-09T19:00:00Z is 2027-01-10 00:30 IST (7 calendar days after 2027-01-03 IST,
    // even though in UTC it is only 6 calendar days after 2027-01-03).
    const now = new Date("2027-01-03T10:00:00.000Z");
    const start = new Date("2027-01-09T19:00:00.000Z");

    expect(differenceInCampusCalendarDays(start, now, "Asia/Kolkata")).toBe(7);
    expect(differenceInCampusCalendarDays(start, now, "UTC")).toBe(6);
  });

  it("applies campus timezone to checkEventConflicts lead-time evaluation", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-03T10:00:00.000Z"));
      const startTime = "2027-01-09T19:00:00.000Z"; // 2027-01-10 00:30 IST
      const endTime = "2027-01-09T21:00:00.000Z";

      queueQueryResults([mockVenue], [], []);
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

      queueQueryResults([mockVenue], [], [], [], [], []);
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
    expect(
      formatInCampusTz(sample, "Invalid/Timezone_Name", "time"),
    ).toMatch(/AM|PM/);
  });

  it("rejects zero-duration requests where startTime equals endTime", async () => {
    const futureDate = addDays(new Date(), 10);
    const ts = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();

    await expect(
      checkEventConflicts({
        venueId,
        startTime: ts,
        endTime: ts,
      }),
    ).rejects.toThrow("End time must be different from start time.");
  });

  it("detects a hard collision when another event occupies the same venue at overlapping time", async () => {
    const futureDate = addDays(new Date(), 12);
    const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
    const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

    const conflictingEvent = {
      id: "event-clash-123",
      campus_id: "campus-uuid-1",
      community_id: "comm-1",
      title: "Robotics Workshop",
      slug: "robotics-workshop",
      description: "Hands-on robotics session",
      start_time: startTime,
      end_time: endTime,
      location_name: "Turing Auditorium",
      category: "Tech" as const,
      status: "published" as const,
      venue_id: venueId,
      community: { id: "comm-1", campus_id: "campus-uuid-1", name: "IEEE Student Branch", slug: "ieee", category: "Tech" as const },
      venue: mockVenue,
    };

    queueQueryResults(
      [mockVenue], // venue lookup
      [conflictingEvent], // collision found
      [], // slot1 later same day check (clean)
      [], // alt venues query
      [] // next day check
    );

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
    });

    expect(result.hasConflict).toBe(true);
    expect(result.conflictingEvent?.id).toBe("event-clash-123");
    expect(result.message).toContain('Turing Auditorium is already booked for "Robotics Workshop" by IEEE Student Branch');
    expect(result.safeSlots.length).toBeGreaterThan(0);
    // Should suggest same venue later
    const sameVenueLater = result.safeSlots.find((s) => s.type === "same_venue_later");
    expect(sameVenueLater).toBeDefined();
    expect(sameVenueLater?.reason).toContain("30-minute buffer after IEEE Student Branch concludes");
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

    // Verify Drizzle condition included excludeEventId
    const clashWhereCall = mockSelectWhereCalls[1];
    expect(util.inspect(clashWhereCall, { depth: null })).toContain(currentEventId);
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
      const eceAllYears = {
        ...eceFirstYear,
        studentYears: [],
      };
      const cseFirstYear = {
        ...eceFirstYear,
        departments: ["CSE"],
      };
      const eceSecondYear = {
        ...eceFirstYear,
        studentYears: ["2nd Year"] as EventAudience["studentYears"],
      };

      expect(doAudiencesOverlap(eceFirstYear, eceSecondYear)).toBe(false);
      expect(doAudiencesOverlap(eceFirstYear, cseFirstYear)).toBe(false);
      expect(doAudiencesOverlap(eceFirstYear, eceAllYears)).toBe(true);
      expect(
        doAudiencesOverlap(eceFirstYear, {
          ...eceFirstYear,
          departments: [],
        }),
      ).toBe(true);

      const eceFaculty = {
        departments: ["ECE"],
        students: false,
        studentYears: [],
        faculty: true,
        staff: false,
      };
      const cseFaculty = { ...eceFaculty, departments: ["CSE"] };
      const eceStaff = { ...eceFaculty, faculty: false, staff: true };

      expect(doAudiencesOverlap(eceFaculty, cseFaculty)).toBe(false);
      expect(doAudiencesOverlap(eceFaculty, eceStaff)).toBe(false);
      expect(doAudiencesOverlap(eceFaculty, { ...eceFaculty })).toBe(true);
    });

    it("reports the specific intersecting student population", () => {
      expect(
        getOverlappingAudience(
          {
            departments: ["ECE"],
            students: true,
            studentYears: ["1st Year"],
            faculty: false,
            staff: false,
          },
          {
            departments: ["ECE"],
            students: true,
            studentYears: [],
            faculty: false,
            staff: false,
          },
        ),
      ).toEqual(["ECE 1st Year Students"]);
    });

    it("does not warn for ECE 1st years against an overlapping-time ECE 2nd-year event", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();
      const otherEvent = {
        id: "ece-second-year-event",
        title: "ECE Second-Year Workshop",
        slug: "ece-second-year-workshop",
        description: "Department workshop",
        category: "Tech",
        status: "published",
        venue_id: "different-venue-uuid",
        start_time: startTime,
        end_time: endTime,
        location_name: "ECE Seminar Hall",
        audience: {
          departments: ["ECE"],
          students: true,
          studentYears: ["2nd Year"],
          faculty: false,
          staff: false,
        },
      };

      queueQueryResults([mockVenue], [], [otherEvent]);
      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        audience: {
          departments: ["ECE"],
          students: true,
          studentYears: ["1st Year"],
          faculty: false,
          staff: false,
        },
      });

      expect(result.hasAudienceConflict).toBe(false);
      expect(result.conflictingAudienceEvent).toBeNull();
    });

    it("detects an audience collision when another event shares the target audience concurrently in a different venue", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

      const competingEvent = {
        id: "competing-event-456",
        campus_id: "campus-uuid-1",
        community_id: "comm-2",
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
        community: { id: "comm-2", campus_id: "campus-uuid-1", name: "Web Dev Society", slug: "web-dev", category: "Tech" as const },
        venue: { id: "different-venue-uuid", name: "Ada Lovelace Lab", capacity: 50 },
      };

      queueQueryResults(
        [mockVenue], // 1: venue lookup
        [], // 2: venue clash (clean: no one in Turing Auditorium)
        [competingEvent], // 3: concurrent audience check (found event sharing 2nd Year)
        [], // 4: safe slot same venue later check
        [] // 5: safe slot next day check
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["2nd Year"],
      });

      expect(result.hasConflict).toBe(false); // No venue clash
      expect(result.hasVenueConflict).toBe(false);
      expect(result.hasAudienceConflict).toBe(true);
      expect(result.conflictingAudienceEvent?.id).toBe("competing-event-456");
      expect(result.overlappingAudience).toEqual(["2nd Year Students"]);
      expect(result.message).toContain('"Web Dev Bootcamp" (Web Dev Society) is scheduled at the same time for 2nd Year');
      // Safe slot should suggest same venue later (after competing event concludes) or next day
      expect(result.safeSlots.length).toBeGreaterThan(0);
      // Alternative venue at the SAME TIME should NOT be suggested because audience clash exists at this time window
      const altSameTime = result.safeSlots.find((s) => s.type === "alternative_venue");
      expect(altSameTime).toBeUndefined();
    });

    it("reports completely clash-free when concurrent event has completely disjoint target audience", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

      const nonCompetingEvent = {
        id: "senior-event-789",
        campus_id: "campus-uuid-1",
        community_id: "comm-3",
        title: "Final Year Placement Prep",
        slug: "final-year-placement-prep",
        description: "Placement preparation",
        start_time: startTime,
        end_time: endTime,
        location_name: "Seminar Hall B",
        category: "Career" as const,
        status: "published" as const,
        venue_id: "diff-venue-2",
        target_audience: ["Final Year"],
        community: { id: "comm-3", campus_id: "campus-uuid-1", name: "Placement Cell", slug: "placements", category: "Career" as const },
        venue: { id: "diff-venue-2", name: "Seminar Hall B", capacity: 80 },
      };

      queueQueryResults(
        [mockVenue], // venue lookup
        [], // venue clash (clean)
        [nonCompetingEvent] // concurrent events query (returns non-competing event)
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["1st Year"], // 1st Year != Final Year -> Disjoint!
      });

      expect(result.hasConflict).toBe(false);
      expect(result.hasAudienceConflict).toBe(false);
      expect(result.conflictingAudienceEvent).toBeNull();
      expect(result.message).toContain("verified and completely clash-free");
    });

    it("treats distinct department codes (CSE vs ECE) as disjoint", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

      const eceEvent = {
        id: "ece-event-1",
        campus_id: "campus-uuid-1",
        community_id: "comm-4",
        title: "ECE Embedded Workshop",
        slug: "ece-embedded-workshop",
        description: "Embedded systems session",
        start_time: startTime,
        end_time: endTime,
        location_name: "ECE Seminar Hall",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: "diff-venue-3",
        target_audience: ["ECE"],
        community: { id: "comm-4", campus_id: "campus-uuid-1", name: "ECE Society", slug: "ece-soc", category: "Tech" as const },
        venue: { id: "diff-venue-3", name: "ECE Seminar Hall", capacity: 60 },
      };

      queueQueryResults([mockVenue], [], [eceEvent]);

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["CSE"],
      });

      expect(result.hasVenueConflict).toBe(false);
      expect(result.hasAudienceConflict).toBe(false);
    });

    it("flags audience conflict when All Students overlaps a department-specific event", async () => {
      const futureDate = addDays(new Date(), 10);
      const startTime = new Date(futureDate.setHours(14, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(17, 0, 0, 0)).toISOString();

      const cseEvent = {
        id: "cse-event-1",
        campus_id: "campus-uuid-1",
        community_id: "comm-5",
        title: "CSE Systems Talk",
        slug: "cse-systems-talk",
        description: "Department seminar",
        start_time: startTime,
        end_time: endTime,
        location_name: "CSE Lab",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: "diff-venue-4",
        target_audience: ["CSE"],
        community: { id: "comm-5", campus_id: "campus-uuid-1", name: "CSE Club", slug: "cse-club", category: "Tech" as const },
        venue: { id: "diff-venue-4", name: "CSE Lab", capacity: 60 },
      };

      queueQueryResults([mockVenue], [], [cseEvent], [], []);

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["All Students"],
      });

      expect(result.hasVenueConflict).toBe(false);
      expect(result.hasAudienceConflict).toBe(true);
      expect(result.overlappingAudience).toEqual(["CSE Students"]);
    });

    it("flags Sunday events without blocking when allowSundays is false", async () => {
      // 2027-01-10 is a Sunday
      const startTime = "2027-01-10T04:30:00.000Z"; // 10:00 IST
      const endTime = "2027-01-10T06:30:00.000Z"; // 12:00 IST

      queueQueryResults([mockVenue], [], []);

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
      expect(result.hasSundayViolation).toBe(true);
      expect(result.hasAfterHoursViolation).toBe(false);
      expect(result.policyWarnings?.some((w) => w.includes("Sunday"))).toBe(true);
      // Suggested safe slot should skip Sunday and land on Monday (2027-01-11)
      expect(result.safeSlots.length).toBeGreaterThan(0);
      for (const slot of result.safeSlots) {
        expect(new Date(slot.start_time).toISOString().startsWith("2027-01-11")).toBe(true);
      }
    });

    it("does not flag Sunday events when allowSundays is true", async () => {
      const startTime = "2027-01-10T04:30:00.000Z"; // 10:00 IST
      const endTime = "2027-01-10T06:30:00.000Z"; // 12:00 IST

      queueQueryResults([mockVenue], [], []);

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: true,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.hasConflict).toBe(false);
      expect(result.hasSundayViolation).toBe(false);
      expect(result.policyWarnings).toHaveLength(0);
    });

    it("flags after-hours and overnight events without blocking", async () => {
      // 2027-01-11 is a Monday; 21:00 - 23:00 IST
      const startTime = "2027-01-11T15:30:00.000Z"; // 21:00 IST
      const endTime = "2027-01-11T17:30:00.000Z"; // 23:00 IST

      queueQueryResults([mockVenue], [], []);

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
      expect(result.hasSundayViolation).toBe(false);
      expect(result.hasAfterHoursViolation).toBe(true);
      expect(result.policyWarnings?.some((w) => w.includes("08:00–18:00"))).toBe(true);
      // Suggested safe slot should be clamped inside working hours (08:00-10:00 IST = 02:30-04:30 UTC)
      expect(result.safeSlots.length).toBeGreaterThan(0);
      expect(result.safeSlots[0].start_time).toBe("2027-01-11T02:30:00.000Z");
      expect(result.safeSlots[0].end_time).toBe("2027-01-11T04:30:00.000Z");
    });

    it("omits aligned slot3 safe slot when target audience overlaps at the aligned time", async () => {
      // 2027-01-11 is a Monday; 21:00 - 23:00 IST -> aligned to 08:00 - 10:00 IST
      const startTime = "2027-01-11T15:30:00.000Z";
      const endTime = "2027-01-11T17:30:00.000Z";

      queueQueryResults(
        [mockVenue], // 1. target venue lookup
        [],          // 2. target venue clash
        [],          // 3. initial audience overlap
        [],          // 4. slot3 venue clash (free)
        [{ targetAudience: ["All Students"] }] // 5. slot3 audience clash
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["1st Year"],
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: false,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.hasAfterHoursViolation).toBe(true);
      expect(result.safeSlots).toHaveLength(0);
    });

    it("formats Safe-Slot labels in policyTz independently of server timezone", async () => {
      // 2027-01-11T15:30:00Z is 21:00 IST on Mon Jan 11 (after hours in Asia/Kolkata -> aligns to 08:00 AM IST)
      // In America/New_York (UTC-5), 2027-01-11T15:30:00Z is 10:30 AM EST on Mon Jan 11 (within 08:00-18:00)
      const startTime = "2027-01-11T15:30:00.000Z";
      const endTime = "2027-01-11T17:30:00.000Z";

      queueQueryResults([mockVenue], [], [], [], []);

      const istResult = await checkEventConflicts({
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

      expect(istResult.hasAfterHoursViolation).toBe(true);
      expect(istResult.safeSlots[0]?.label).toContain("8:00 AM");
    });

    it("filters Scenario A safe slots when target audience overlaps at the suggested date", async () => {
      const tomorrow = addDays(new Date(), 1);
      const startTime = new Date(tomorrow.setHours(10, 0, 0, 0)).toISOString();
      const endTime = new Date(tomorrow.setHours(12, 0, 0, 0)).toISOString();

      queueQueryResults(
        [mockVenue], // 1. target venue lookup
        [],          // 2. target venue clash
        [],          // 3. initial audience overlap
        [{ targetAudience: ["All Students"] }], // 4. safeStart1 audience clash
        [],          // 5. safeStart3 venue clash (free)
        [{ targetAudience: ["All Students"] }]  // 6. safeStart3 audience clash
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["1st Year"],
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: false,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.hasLeadTimeViolation).toBe(true);
      expect(result.safeSlots).toHaveLength(0);
    });

    it("filters Scenario B same_venue_later safe slot when target audience overlaps", async () => {
      const futureDate = addDays(new Date(), 12);
      const startTime = new Date(futureDate.setHours(10, 0, 0, 0)).toISOString();
      const endTime = new Date(futureDate.setHours(12, 0, 0, 0)).toISOString();

      const conflictingEvent = {
        id: "event-clash-123",
        campus_id: "campus-uuid-1",
        community_id: "comm-1",
        title: "Morning Talk",
        slug: "morning-talk",
        description: "Talk",
        start_time: startTime,
        end_time: endTime,
        location_name: "Turing Auditorium",
        category: "Tech" as const,
        status: "published" as const,
        venue_id: venueId,
        target_audience: ["Faculty & Staff"],
        community: { id: "comm-1", campus_id: "campus-uuid-1", name: "IEEE", slug: "ieee", category: "Tech" as const },
        venue: mockVenue,
      };

      queueQueryResults(
        [mockVenue], // 1. target venue lookup
        [conflictingEvent], // 2. venue clash
        [],          // 3. initial audience overlap
        [],          // 4. slot1 later same day venue clash (free)
        [{ targetAudience: ["All Students"] }], // 5. slot1 audience clash
        [],          // 6. alt venues
        [],          // 7. slot3 next day venue clash
        []           // 8. slot3 next day audience overlap
      );

      const result = await checkEventConflicts({
        venueId,
        startTime,
        endTime,
        targetAudience: ["1st Year"],
        schedulingPolicy: {
          timezone: "Asia/Kolkata",
          allowSundays: false,
          campusOpenTime: "08:00",
          campusCloseTime: "18:00",
        },
      });

      expect(result.safeSlots.find((s) => s.type === "same_venue_later")).toBeUndefined();
    });
  });
});
