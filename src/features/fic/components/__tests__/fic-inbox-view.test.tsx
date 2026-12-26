import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { addDays } from "date-fns";
import { FicInboxView } from "../fic-inbox-view";
import { FicCommunitiesView } from "../fic-communities-view";
import type { CampusEvent, Community } from "@/types/database";

function makeEvent(overrides: Partial<CampusEvent> = {}): CampusEvent {
  const start = addDays(new Date(), 7);
  const end = new Date(start.getTime() + 7200_000);
  return {
    id: "ev-fic-1",
    origin_type: "community",
    community_id: "comm-1",
    title: "Robotics Showcase",
    slug: "robotics-showcase",
    description: "Student robotics demo day.",
    category: "Tech",
    status: "pending_stage2",
    venue_id: "venue-1",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    location_name: "Main Auditorium",
    reference_number: "EVT-2026-042",
    estimated_budget: 5000,
    funding_source: "Community Fund",
    target_audience: ["All Students"],
    community: {
      id: "comm-1",
      name: "Robotics Club",
      slug: "robotics-club",
      code: "ROBO",
      scope: "internal",
      category: "Tech",
    },
    venue: {
      id: "venue-1",
      name: "Main Auditorium",
      building: "Block A",
      capacity: 300,
      is_active: true,
    },
    stage2_approvals: [
      {
        id: "s2-1",
        event_id: "ev-fic-1",
        entity_type: "community",
        community_id: "comm-1",
        entity_code: "ROBO",
        is_primary: true,
        approval_status: "pending",
        report_verify_status: "pending",
      },
      {
        id: "s2-2",
        event_id: "ev-fic-1",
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

function stripReactComments(html: string): string {
  return html.replace(/<!--\s*-->/g, "");
}

function renderInbox(
  pendingEvents: CampusEvent[],
  busyEventIds: Set<string> = new Set(),
  reportCount = 2,
  historyCount = 5
) {
  return stripReactComments(
    renderToString(
      <FicInboxView
        pendingEvents={pendingEvents}
        busyEventIds={busyEventIds}
        refreshing={false}
        onRefresh={vi.fn()}
        onSelectEvent={vi.fn()}
        onApprove={vi.fn()}
        onOpenReject={vi.fn()}
        onNavigateReports={vi.fn()}
        onNavigateHistory={vi.fn()}
        reportCount={reportCount}
        historyCount={historyCount}
      />
    )
  );
}

describe("FicInboxView", () => {
  it("renders empty state with cross-navigation buttons and counts", () => {
    const html = renderInbox([], new Set(), 3, 8);
    expect(html).toContain("All caught up");
    expect(html).toContain("No community proposals awaiting your Stage 2 sign-off.");
    expect(html).toContain("Closure Reports");
    expect(html).toContain("(3)");
    expect(html).toContain("Reviewed History");
    expect(html).toContain("(8)");
  });

  it("renders pending event metadata and capitalized Stage 2 status badges for co-hosted events", () => {
    const html = renderInbox([makeEvent()]);
    expect(html).toContain("Robotics Showcase");
    expect(html).toContain("ROBO · internal");
    expect(html).toContain("EVT-2026-042");
    expect(html).toContain("ROBO: Pending");
    expect(html).toContain("CSE: Approved");
    expect(html).toContain(">Approve<");
    expect(html).toContain(">Reject<");
  });

  it("hides redundant Stage 2 pill for single-community pending events and shows No cost when budget is zero", () => {
    const ev = makeEvent({
      estimated_budget: 0,
      funding_source: "No Cost",
      stage2_approvals: [
        {
          id: "s2-only",
          event_id: "ev-fic-1",
          entity_type: "community",
          community_id: "comm-1",
          entity_code: "ROBO",
          is_primary: true,
          approval_status: "pending",
          report_verify_status: "pending",
        },
      ],
    });
    const html = renderInbox([ev]);
    expect(html).toContain("No cost");
    expect(html).not.toContain("ROBO: Pending");
  });

  it("disables action buttons and shows Saving... when event is busy", () => {
    const ev = makeEvent();
    const html = renderInbox([ev], new Set([ev.id]));
    expect(html).toContain("Saving...");
    expect(html).toContain("disabled=\"\"");
  });
});

describe("FicCommunitiesView", () => {
  it("renders read-only community list with pending and total counts", () => {
    const community: Community = {
      id: "comm-1",
      name: "Robotics Club",
      slug: "robotics-club",
      code: "ROBO",
      scope: "internal",
      category: "Tech",
      lead_name: "Asha Nair",
      lead_email: "asha@college.edu",
    };
    const pending = makeEvent();
    const completed = makeEvent({
      id: "ev-fic-2",
      status: "completed",
      stage2_approvals: [
        {
          id: "s2-3",
          event_id: "ev-fic-2",
          entity_type: "community",
          community_id: "comm-1",
          entity_code: "ROBO",
          is_primary: true,
          approval_status: "approved",
          report_verify_status: "verified",
        },
      ],
    });

    const html = stripReactComments(
      renderToString(
        <FicCommunitiesView
          communities={[community]}
          events={[pending, completed]}
          pendingEvents={[pending]}
          refreshing={false}
          onRefresh={vi.fn()}
        />
      )
    );

    expect(html).toContain("Robotics Club");
    expect(html).toContain("ROBO");
    expect(html).toContain("Asha Nair");
    expect(html).toContain("1 assigned");
    expect(html).toContain(">1<");
    expect(html).toContain(">2<");
  });
});
