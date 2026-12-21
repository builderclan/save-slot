import { describe, it, expect } from "vitest";
import type { CampusEvent } from "@/types/database";
import {
  filterWorkspaceCommunityEvents,
  isReportDue,
  isActionRequired,
  getEventGroup,
  matchesStatusFilter,
  compareEventsBySort,
} from "../use-lead-workspace";

function makeEvent(overrides: Partial<CampusEvent>): CampusEvent {
  return {
    id: "ev-default",
    origin_type: "community",
    community_id: null,
    department_id: null,
    title: "Test Event",
    slug: "test-event",
    description: "Description",
    category: "Tech",
    start_time: "2026-12-10T10:00:00.000Z",
    end_time: "2026-12-10T12:00:00.000Z",
    location_name: "Auditorium",
    status: "pending_stage2",
    created_by: "lead-1",
    created_at: "2026-12-09T00:00:00.000Z",
    updated_at: "2026-12-09T00:00:00.000Z",
    ...overrides,
  };
}

const multiCommunityUser = {
  id: "lead-1",
  departmentId: "dept-1",
  leadCommunities: [
    { id: "comm-a", name: "Club A", slug: "club-a" },
    { id: "comm-b", name: "Club B", slug: "club-b" },
  ],
};

describe("filterWorkspaceCommunityEvents", () => {
  const clubAEventByLead = makeEvent({
    id: "ev-a1",
    community_id: "comm-a",
    created_by: "lead-1",
    title: "Club A Hackathon",
  });

  const clubAEventByCoLead = makeEvent({
    id: "ev-a2",
    community_id: "comm-a",
    created_by: "lead-2",
    title: "Club A Workshop",
  });

  const clubBEventByLead = makeEvent({
    id: "ev-b1",
    community_id: "comm-b",
    created_by: "lead-1",
    title: "Club B Meetup",
  });

  const deptEvent = makeEvent({
    id: "ev-dept",
    origin_type: "department",
    community_id: null,
    department_id: "dept-1",
    created_by: "other-user",
    title: "Dept Seminar",
  });

  const standaloneEventByLead = makeEvent({
    id: "ev-standalone",
    origin_type: "community",
    community_id: null,
    department_id: null,
    created_by: "lead-1",
    title: "Standalone Draft",
  });

  const allEvents = [
    clubAEventByLead,
    clubAEventByCoLead,
    clubBEventByLead,
    deptEvent,
    standaloneEventByLead,
  ];

  it("shows only the selected community's events when switching to Club A, without leaking Club B events created by the same lead", () => {
    const result = filterWorkspaceCommunityEvents(
      allEvents,
      multiCommunityUser,
      { id: "comm-a" },
    );

    expect(result.map((e) => e.id)).toEqual([
      "ev-a1",
      "ev-a2",
      "ev-dept",
      "ev-standalone",
    ]);
  });

  it("shows only Club B events when switching to Club B, without leaking Club A events created by the same lead", () => {
    const result = filterWorkspaceCommunityEvents(
      allEvents,
      multiCommunityUser,
      { id: "comm-b" },
    );

    expect(result.map((e) => e.id)).toEqual([
      "ev-b1",
      "ev-dept",
      "ev-standalone",
    ]);
  });

  it("returns all events unchanged for a single-community lead", () => {
    const singleCommunityUser = {
      id: "lead-1",
      departmentId: "dept-1",
      leadCommunities: [{ id: "comm-a", name: "Club A", slug: "club-a" }],
    };

    const result = filterWorkspaceCommunityEvents(
      allEvents,
      singleCommunityUser,
      { id: "comm-a" },
    );

    expect(result).toHaveLength(allEvents.length);
  });

  it("returns all events unchanged when user is null", () => {
    const result = filterWorkspaceCommunityEvents(allEvents, null, null);
    expect(result).toHaveLength(allEvents.length);
  });
});

describe("Lead workspace status helpers", () => {
  const fixedNow = new Date("2026-12-20T12:00:00.000Z").getTime();

  const pastLiveNoReport = makeEvent({
    id: "ev-report-due",
    status: "published",
    start_time: "2026-12-18T10:00:00.000Z",
    end_time: "2026-12-18T12:00:00.000Z",
    report: null,
  });

  const futureLive = makeEvent({
    id: "ev-live-future",
    status: "published",
    start_time: "2026-12-22T10:00:00.000Z",
    end_time: "2026-12-22T12:00:00.000Z",
  });

  const rejected = makeEvent({
    id: "ev-rejected",
    status: "rejected",
    start_time: "2026-12-25T10:00:00.000Z",
    end_time: "2026-12-25T12:00:00.000Z",
  });

  const needsReschedule = makeEvent({
    id: "ev-resched",
    status: "needs_reschedule",
    start_time: "2026-12-24T10:00:00.000Z",
    end_time: "2026-12-24T12:00:00.000Z",
  });

  const pendingStage2 = makeEvent({
    id: "ev-s2",
    status: "pending_stage2",
    start_time: "2026-12-21T10:00:00.000Z",
    end_time: "2026-12-21T12:00:00.000Z",
  });

  const draft = makeEvent({
    id: "ev-draft",
    status: "draft",
    start_time: "2026-12-28T10:00:00.000Z",
    end_time: "2026-12-28T12:00:00.000Z",
  });

  const completed = makeEvent({
    id: "ev-done",
    status: "completed",
    start_time: "2026-12-01T10:00:00.000Z",
    end_time: "2026-12-01T12:00:00.000Z",
  });

  const cancelled = makeEvent({
    id: "ev-cancelled",
    status: "cancelled",
    start_time: "2026-12-02T10:00:00.000Z",
    end_time: "2026-12-02T12:00:00.000Z",
  });

  it("flags ended published events without a report as report due and action required", () => {
    expect(isReportDue(pastLiveNoReport, fixedNow)).toBe(true);
    expect(isActionRequired(pastLiveNoReport, fixedNow)).toBe(true);
    expect(isReportDue(futureLive, fixedNow)).toBe(false);
    expect(isActionRequired(futureLive, fixedNow)).toBe(false);
  });

  it("groups events into action, active, and past accurately", () => {
    expect(getEventGroup(rejected, fixedNow)).toBe("action");
    expect(getEventGroup(needsReschedule, fixedNow)).toBe("action");
    expect(getEventGroup(pastLiveNoReport, fixedNow)).toBe("action");
    expect(getEventGroup(pendingStage2, fixedNow)).toBe("active");
    expect(getEventGroup(draft, fixedNow)).toBe("active");
    expect(getEventGroup(futureLive, fixedNow)).toBe("active");
    expect(getEventGroup(completed, fixedNow)).toBe("past");
    expect(getEventGroup(cancelled, fixedNow)).toBe("past");
  });

  it("matches every status filter cleanly", () => {
    expect(matchesStatusFilter(needsReschedule, "action", fixedNow)).toBe(true);
    expect(matchesStatusFilter(needsReschedule, "pending", fixedNow)).toBe(false);
    expect(matchesStatusFilter(pendingStage2, "pending", fixedNow)).toBe(true);
    expect(matchesStatusFilter(draft, "draft", fixedNow)).toBe(true);
    expect(matchesStatusFilter(completed, "completed", fixedNow)).toBe(true);
    expect(matchesStatusFilter(cancelled, "cancelled", fixedNow)).toBe(true);
  });

  it("sorts priority with action items first, then soonest active, then past", () => {
    const sorted = [completed, futureLive, draft, pendingStage2, rejected, pastLiveNoReport].sort(
      (a, b) => compareEventsBySort(a, b, "priority", fixedNow),
    );
    expect(sorted.map((e) => e.id)).toEqual([
      "ev-rejected",
      "ev-report-due",
      "ev-s2",
      "ev-live-future",
      "ev-draft",
      "ev-done",
    ]);
  });
});
