import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { addDays } from "date-fns";
import {
  resolveInitialReportFilter,
  Stage2ReportsView,
} from "../stage2-reports-view";
import type { CampusEvent } from "@/types/database";

function makeReportEvent(overrides: Partial<CampusEvent> = {}): CampusEvent {
  const start = addDays(new Date(), -2);
  const end = new Date(start.getTime() + 7200_000);
  return {
    id: "ev-rep-1",
    origin_type: "community",
    community_id: "comm-1",
    title: "AI Workshop",
    slug: "ai-workshop",
    description: "Hands-on AI session.",
    category: "Tech",
    status: "pending_report_verification",
    venue_id: "venue-1",
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    location_name: "Seminar Hall",
    reference_number: "EVT-2026-101",
    community: {
      id: "comm-1",
      name: "AI Club",
      slug: "ai-club",
      code: "AIC",
      scope: "internal",
      category: "Tech",
    },
    report: {
      id: "rep-1",
      event_id: "ev-rep-1",
      submitted_by: "user-1",
      student_count: 45,
      faculty_count: 3,
      external_count: 0,
      actual_fund_used: 0,
      funding_source: "No Cost",
      summary: "Great turnout.",
      outcomes: "All students completed the lab.",
      submitted_at: start.toISOString(),
    },
    ...overrides,
  };
}

describe("resolveInitialReportFilter", () => {
  it("defaults to pending when pending reports exist or both are empty", () => {
    expect(resolveInitialReportFilter(2, 5)).toBe("pending");
    expect(resolveInitialReportFilter(1, 0)).toBe("pending");
    expect(resolveInitialReportFilter(0, 0)).toBe("pending");
  });

  it("switches to completed only when pending is empty and completed reports exist", () => {
    expect(resolveInitialReportFilter(0, 3)).toBe("completed");
  });
});

describe("Stage2ReportsView (SSR)", () => {
  it("renders scoped pending empty state when no reports exist", () => {
    const html = renderToString(
      <Stage2ReportsView
        reportEvents={[]}
        completedReportEvents={[]}
        busyEventIds={new Set()}
        staleVerifiedReportIds={new Set()}
        refreshing={false}
        onRefresh={vi.fn()}
        onSelectEvent={vi.fn()}
        onVerifyReport={vi.fn()}
        onOpenRevision={vi.fn()}
        emptyPendingDescription="Submitted post-event reports from your department will appear here for sign-off."
      />
    );

    expect(html).toContain("No closure reports pending verification");
    expect(html).toContain(
      "Submitted post-event reports from your department will appear here for sign-off."
    );
  });

  it("renders completed report rows when pending is empty and completed reports exist initially", () => {
    const completed = makeReportEvent({
      id: "ev-rep-done",
      status: "completed",
      title: "Completed Design Sprint",
    });

    const html = renderToString(
      <Stage2ReportsView
        reportEvents={[]}
        completedReportEvents={[completed]}
        busyEventIds={new Set()}
        staleVerifiedReportIds={new Set()}
        refreshing={false}
        onRefresh={vi.fn()}
        onSelectEvent={vi.fn()}
        onVerifyReport={vi.fn()}
        onOpenRevision={vi.fn()}
        showCommunityBadge
      />
    );

    expect(html).toContain("Completed Design Sprint");
    expect(html).toContain("Completed &amp; Filed");
    expect(html).toMatch(/AIC(?:<!-- -->)? · (?:<!-- -->)?internal/);
  });

  it("renders Saved (Refresh Queue) instead of action buttons for stale verified reports", () => {
    const pending = makeReportEvent({ id: "ev-stale" });

    const html = renderToString(
      <Stage2ReportsView
        reportEvents={[pending]}
        completedReportEvents={[]}
        busyEventIds={new Set()}
        staleVerifiedReportIds={new Set(["ev-stale"])}
        refreshing={false}
        onRefresh={vi.fn()}
        onSelectEvent={vi.fn()}
        onVerifyReport={vi.fn()}
        onOpenRevision={vi.fn()}
      />
    );

    expect(html).toContain("Saved (Refresh Queue)");
    expect(html).not.toContain(">Verify Report<");
    expect(html).not.toContain(">Request Revision<");
  });
});
