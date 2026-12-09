import { describe, it, expect } from "vitest";
import type { CampusEvent } from "@/types/database";
import { filterWorkspaceCommunityEvents } from "../use-lead-workspace";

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
