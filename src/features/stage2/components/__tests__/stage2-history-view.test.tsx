import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { addDays } from "date-fns";
import { Stage2HistoryView } from "../stage2-history-view";
import type { CampusEvent } from "@/types/database";

function makeHistoryEvent(overrides: Partial<CampusEvent> = {}): CampusEvent {
  const start = addDays(new Date(), -5);
  const end = new Date(start.getTime() + 7200_000);
  return {
    id: "ev-hist-1",
    origin_type: "community",
    community_id: "comm-1",
    title: "Joint Tech Conclave",
    slug: "joint-tech-conclave",
    description: "Co-hosted summit.",
    category: "Tech",
    status: "published",
    venue_id: "venue-1",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    location_name: "Auditorium",
    community: {
      id: "comm-1",
      name: "Robotics Club",
      slug: "robotics-club",
      code: "ROBO",
      scope: "internal",
      category: "Tech",
    },
    department: {
      id: "dept-1",
      name: "Computer Science",
      code: "CSE",
      is_active: true,
      is_acting_hod_active: false,
    },
    stage2_approvals: [
      {
        id: "s2-1",
        event_id: "ev-hist-1",
        entity_type: "community",
        community_id: "comm-1",
        entity_code: "ROBO",
        is_primary: true,
        approval_status: "approved",
        report_verify_status: "pending",
      },
      {
        id: "s2-2",
        event_id: "ev-hist-1",
        entity_type: "department",
        department_id: "dept-1",
        entity_code: "CSE",
        is_primary: false,
        approval_status: "approved",
        report_verify_status: "pending",
      },
    ],
    ...overrides,
  };
}

describe("Stage2HistoryView (SSR)", () => {
  it("shows unfiltered empty copy when no history records exist and no filters are active", () => {
    const html = renderToString(
      <Stage2HistoryView
        scope="fic"
        historyEvents={[]}
        onSelectEvent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    expect(html).toContain("No reviewed proposals yet");
    expect(html).toContain('id="fic-history-search"');
    expect(html).toContain('name="fic-history-search"');
  });

  it("shows filtered empty copy when search or status filter yields zero rows", () => {
    const html = renderToString(
      <Stage2HistoryView
        scope="hod"
        historyEvents={[]}
        searchQuery="missing"
        statusFilter="declined"
        onSelectEvent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    expect(html).toContain("No matching history records");
    expect(html).toContain('id="hod-history-search"');
    expect(html).toContain('name="hod-history-search"');
  });

  it("collapses unanimous joint decisions into a single pill on both desktop and mobile", () => {
    const html = renderToString(
      <Stage2HistoryView
        scope="fic"
        historyEvents={[makeHistoryEvent()]}
        onSelectEvent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    const approvedMatches = html.match(/>Approved</g) ?? [];
    expect(approvedMatches.length).toBe(2);
    expect(html).not.toContain("ROBO: Approved");
    expect(html).not.toContain("CSE: Approved");
  });

  it("renders per-entity decision pills when co-host decisions differ", () => {
    const mixed = makeHistoryEvent({
      stage2_approvals: [
        {
          id: "s2-1",
          event_id: "ev-hist-1",
          entity_type: "community",
          community_id: "comm-1",
          entity_code: "ROBO",
          is_primary: true,
          approval_status: "approved",
          report_verify_status: "pending",
        },
        {
          id: "s2-2",
          event_id: "ev-hist-1",
          entity_type: "department",
          department_id: "dept-1",
          entity_code: "CSE",
          is_primary: false,
          approval_status: "pending",
          report_verify_status: "pending",
        },
      ],
    });

    const html = renderToString(
      <Stage2HistoryView
        scope="hod"
        historyEvents={[mixed]}
        onSelectEvent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    expect(html).toMatch(/ROBO(?:<!-- -->)?:(?:<!-- -->)? (?:<!-- -->)?Approved/);
    expect(html).toMatch(/CSE(?:<!-- -->)?:(?:<!-- -->)? (?:<!-- -->)?Pending/);
  });

  it("filters client-side by both community and department codes when unpaged", () => {
    const html = renderToString(
      <Stage2HistoryView
        scope="fic"
        historyEvents={[makeHistoryEvent()]}
        searchQuery="cse"
        onSelectEvent={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    expect(html).toContain("Joint Tech Conclave");
  });
});
