import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { addDays } from "date-fns";
import { PrincipalInboxView } from "../principal-inbox-view";
import type { CampusEvent, ConflictCheckResult } from "@/types/database";

function makeEvent(overrides: Partial<CampusEvent> = {}): CampusEvent {
  const start = addDays(new Date(), 10);
  const end = new Date(start.getTime() + 7200_000);
  return {
    id: "ev-1",
    origin_type: "community",
    title: "AI Workshop",
    slug: "ai-workshop",
    description: "Hands-on AI session.",
    category: "Tech",
    status: "pending_executive",
    venue_id: "venue-1",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    location_name: "Turing Auditorium",
    target_audience: ["All Students"],
    audience: {
      departments: ["CSE"],
      students: true,
      studentYears: ["2nd Year"],
      faculty: false,
      staff: false,
    },
    community: {
      id: "comm-1",
      name: "IEEE",
      slug: "ieee",
      code: "IEEE",
      scope: "external",
      category: "Tech",
    },
    venue: {
      id: "venue-1",
      name: "Turing Auditorium",
      building: "CS Block",
      capacity: 250,
      is_active: true,
    },
    ...overrides,
  };
}

function renderInbox(
  activeConflictResult: ConflictCheckResult | null,
  activeConflictError: string | null = null,
  event: CampusEvent = makeEvent(),
) {
  return renderToString(
    <PrincipalInboxView
      pendingEvents={[event]}
      activeEvent={event}
      onSelectEvent={vi.fn()}
      mobileDetailView={false}
      onSetMobileDetailView={vi.fn()}
      checkingActiveConflict={false}
      activeConflictResult={activeConflictResult}
      activeConflictError={activeConflictError}
      onInspectLiveNotice={vi.fn()}
      onOpenReject={vi.fn()}
      onApprove={vi.fn()}
      actionInProgress={null}
      onNavigateSchedule={vi.fn()}
      onNavigateHistory={vi.fn()}
      approvedCount={0}
      historyCount={0}
    />
  );
}

describe("PrincipalInboxView conflict & policy rendering", () => {
  it("renders Check Unavailable error instead of All clear when conflict check fails", () => {
    const html = renderInbox(null, "Could not verify venue occupancy right now.");
    expect(html).toContain("Check Unavailable");
    expect(html).toContain("Could not verify venue occupancy right now.");
    expect(html).not.toContain("All clear");
  });

  it("renders policy warnings and short notice together without showing All clear", () => {
    const html = renderInbox({
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: true,
      hasSundayViolation: true,
      policyWarnings: ["Scheduled on a Sunday — campus policy flags Sunday events for review."],
      leadTimeDays: 3,
      message: "Short notice and Sunday",
      safeSlots: [],
    });
    expect(html).toContain("Short Notice");
    expect(html).toContain("Scheduling Policy Notice");
    expect(html).toContain("Scheduled on a Sunday");
    expect(html).not.toContain("All clear");
  });

  it("renders structured audience labels instead of raw legacy target_audience", () => {
    const html = renderInbox({
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      policyWarnings: [],
      leadTimeDays: 10,
      message: "Clean",
      safeSlots: [],
    });
    expect(html).toContain("All clear");
    expect(html).toContain("2nd Year Students");
    expect(html).toContain("CSE");
  });
});
