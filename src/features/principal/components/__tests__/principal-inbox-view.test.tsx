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
  campusTimezone?: string,
  onSuggestReschedule?: (ev: CampusEvent, note: string) => void,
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
      campusTimezone={campusTimezone}
      onInspectLiveNotice={vi.fn()}
      onOpenReject={vi.fn()}
      onSuggestReschedule={onSuggestReschedule}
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

  it("renders blocker-only reason (e.g. VENUE_INACTIVE) instead of All clear", () => {
    const html = renderInbox({
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      policyWarnings: [],
      severity: "blocker",
      reasons: [
        {
          code: "VENUE_INACTIVE",
          severity: "blocker",
          title: "Venue Unavailable",
          message: "Turing Auditorium is currently inactive and cannot be booked.",
        },
      ],
      leadTimeDays: 10,
      message: "Turing Auditorium is currently inactive and cannot be booked.",
      safeSlots: [],
    });
    expect(html).toContain("Venue Unavailable");
    expect(html).not.toContain("All clear");
  });

  it("evaluates lead-notice badges using the provided campusTimezone prop", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-03T10:00:00.000Z"));
      const boundaryEvent = makeEvent({
        start_time: "2027-01-09T19:00:00.000Z", // 2027-01-10 00:30 IST (7d IST, 6d UTC)
        end_time: "2027-01-09T21:00:00.000Z",
      });

      const istHtml = renderInbox(null, null, boundaryEvent, "Asia/Kolkata").replaceAll("<!-- -->", "");
      expect(istHtml).toContain("7d lead notice");
      expect(istHtml).toContain("7d notice");
      expect(istHtml).not.toContain("✓ Safe Slot");

      const utcHtml = renderInbox(null, null, boundaryEvent, "UTC").replaceAll("<!-- -->", "");
      expect(utcHtml).toContain("6d lead notice");
      expect(utcHtml).toContain("6d notice");
    } finally {
      vi.useRealTimers();
    }
  });

  it("matches the selected queue badge to live audience overlap, policy warnings, and clean results", () => {
    const overlapHtml = renderInbox({
      hasConflict: false,
      hasAudienceConflict: true,
      hasLeadTimeViolation: false,
      policyWarnings: [],
      leadTimeDays: 10,
      message: "Overlaps with another department event.",
      safeSlots: [],
    });
    expect(overlapHtml).toContain(">Overlap<");
    expect(overlapHtml).not.toContain("✓ Safe Slot");

    const policyHtml = renderInbox({
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      policyWarnings: ["Event ends after campus closing time."],
      leadTimeDays: 10,
      message: "After-hours policy warning",
      safeSlots: [],
    });
    expect(policyHtml).toContain(">Policy notice<");
    expect(policyHtml).not.toContain("✓ Safe Slot");

    const cleanHtml = renderInbox({
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      policyWarnings: [],
      leadTimeDays: 10,
      message: "Clean",
      safeSlots: [],
    });
    expect(cleanHtml).toContain("✓ Safe Slot");
  });

  it("renders Suggest Safe Slot only when flagged and safeSlots are available", () => {
    const flaggedWithSlot = renderInbox(
      {
        hasConflict: true,
        hasLeadTimeViolation: false,
        leadTimeDays: 10,
        message: "Venue clash",
        safeSlots: [
          {
            type: "alternative_venue",
            label: "Innovation Hall (Same Time)",
            venue_id: "v-2",
            venue_name: "Innovation Hall",
            start_time: "2027-01-12T04:30:00.000Z",
            end_time: "2027-01-12T06:30:00.000Z",
            reason: "Unoccupied.",
          },
        ],
      },
      null,
      makeEvent(),
      undefined,
      vi.fn(),
    );
    expect(flaggedWithSlot).toContain("Suggest Safe Slot");

    const cleanHtml = renderInbox(
      {
        hasConflict: false,
        hasLeadTimeViolation: false,
        leadTimeDays: 10,
        message: "Clean",
        safeSlots: [],
      },
      null,
      makeEvent(),
      undefined,
      vi.fn(),
    );
    expect(cleanHtml).not.toContain("Suggest Safe Slot");
  });

  it("renders Online / Virtual format and Short Notice banner for virtual events without a conflict check result", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-02T10:00:00.000Z"));
      const virtualEvent = {
        ...makeEvent(),
        is_virtual: true,
        venue_id: null,
        venue: undefined,
        start_time: "2027-01-05T10:00:00.000Z", // 3 days out (< 7d)
        end_time: "2027-01-05T12:00:00.000Z",
      };
      const html = renderInbox(null, null, virtualEvent);
      expect(html).toContain("Online / Virtual");
      expect(html).not.toContain("Capacity: N/A");
      expect(html).toContain("No physical venue reservation required");
      expect(html).toContain("Short Notice:");
      expect(html).toContain("policy asks for");
      expect(html).toContain("7d");
    } finally {
      vi.useRealTimers();
    }
  });
});
