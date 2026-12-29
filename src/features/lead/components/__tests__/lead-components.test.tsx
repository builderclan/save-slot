import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { LeadStatsRow } from "../lead-stats-row";
import { LeadFilterBar } from "../lead-filter-bar";
import { LeadEventsList, getRelativeDateBadge } from "../lead-events-list";
import { LeadRowActionsMenu } from "../lead-row-actions-menu";
import { LeadWithdrawModal } from "../lead-withdraw-modal";
import { LeadRejectionNoticeModal } from "../lead-rejection-notice-modal";
import { CampusEvent } from "@/types/database";

const mockEvents: CampusEvent[] = [
  {
    id: "ev-1",
    origin_type: "community",
    community_id: "comm-1",
    title: "Intro to Rust Workshop",
    slug: "intro-to-rust-workshop",
    description: "Hands-on systems programming session",
    category: "Tech",
    start_time: new Date(Date.now() + 86400000 * 2).toISOString(),
    end_time: new Date(Date.now() + 86400000 * 2 + 7200000).toISOString(),
    location_name: "Auditorium A",
    venue_id: "v-1",
    status: "published",
    created_by: "user-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    target_audience: ["CS Dept", "Engineering"],
    venue: {
      id: "v-1",
      name: "Main Auditorium",
      building: "Science Wing",
      capacity: 250,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  },
  {
    id: "ev-2",
    origin_type: "community",
    community_id: "comm-1",
    title: "Career Hackathon Proposal",
    slug: "career-hackathon-proposal",
    description: "Annual 24hr campus hackathon",
    category: "Career",
    start_time: new Date(Date.now() + 86400000 * 5).toISOString(),
    end_time: new Date(Date.now() + 86400000 * 5 + 14400000).toISOString(),
    location_name: "Innovation Lab",
    status: "pending_stage2",
    created_by: "user-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    stage2_approvals: [
      {
        id: "s2-1",
        event_id: "ev-2",
        entity_type: "department",
        department_id: "d-1",
        is_primary: false,
        approval_status: "pending",
        report_verify_status: "pending",
        entity_code: "CSE",
        entity_name: "Computer Science",
      },
    ],
  },
  {
    id: "ev-3",
    origin_type: "community",
    community_id: "comm-1",
    title: "Gaming Night",
    slug: "gaming-night",
    description: "Lan party in room 101",
    category: "Social",
    start_time: new Date(Date.now() + 86400000 * 7).toISOString(),
    end_time: new Date(Date.now() + 86400000 * 7 + 7200000).toISOString(),
    location_name: "Room 101",
    status: "rejected",
    rejection_reason: "Room 101 is undergoing maintenance.",
    created_by: "user-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

describe("LeadStatsRow Component", () => {
  it("renders underlined status tabs with accurate counts", () => {
    const html = renderToString(
      <LeadStatsRow
        communityEvents={mockEvents}
        statusFilter="all"
        onStatusFilterChange={vi.fn()}
      />
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain("All");
    expect(html).toContain("Needs action");
    expect(html).toContain("In review");
    expect(html).toContain("Live");
    expect(html).toContain("Drafts");
    expect(html).toContain("Completed");
    expect(html).toContain("3");
  });

  it("marks the active tab with aria-selected=true and active indicator", () => {
    const html = renderToString(
      <LeadStatsRow
        communityEvents={mockEvents}
        statusFilter="pending"
        onStatusFilterChange={vi.fn()}
      />
    );

    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("bg-white text-zinc-900 font-semibold shadow-xs");
  });
});

describe("LeadFilterBar Component", () => {
  it("renders search, category selector, sort dropdown, and reset when filtered", () => {
    const html = renderToString(
      <LeadFilterBar
        totalCount={3}
        filteredCount={1}
        searchQuery="hackathon"
        onSearchChange={vi.fn()}
        categoryFilter="Career"
        onCategoryChange={vi.fn()}
        sortBy="date-asc"
        onSortChange={vi.fn()}
        hasActiveFilters={true}
        onResetFilters={vi.fn()}
      />
    );

    expect(html).toContain("1 of 3");
    expect(html).toContain("Reset");
    expect(html).toContain("Search title, venue, or ref ID…");
    expect(html).toContain("Clear search");
    expect(html).toContain("Career");
  });

  it("hides reset button when no filters are active", () => {
    const html = renderToString(
      <LeadFilterBar
        totalCount={3}
        filteredCount={3}
        searchQuery=""
        onSearchChange={vi.fn()}
        categoryFilter="all"
        onCategoryChange={vi.fn()}
        sortBy="priority"
        onSortChange={vi.fn()}
        hasActiveFilters={false}
        onResetFilters={vi.fn()}
      />
    );

    expect(html).not.toContain(">Reset<");
  });
});

describe("LeadEventsList Component", () => {
  it("renders semantic Link titles, blocker-aware approver names, and grouped sections", () => {
    const html = renderToString(
      <LeadEventsList
        events={mockEvents}
        hasActiveFilters={false}
        statusFilter="all"
        sortBy="priority"
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onShowRejectionNotice={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );

    expect(html).toContain('href="/events/ev-1"');
    expect(html).toContain("Intro to Rust Workshop");
    expect(html).toContain("Career Hackathon Proposal");
    expect(html).toContain("Waiting on: CSE HOD");
    expect(html).toContain("Gaming Night");
    expect(html).toContain("Needs your action");
    expect(html).toContain("Upcoming &amp; in review");
    expect(html).toContain("Main Auditorium");
    expect(html).toContain("250");
    expect(html).toContain("Revise");
    expect(html).toContain("Edit");
    expect(html).toContain("More actions for Intro to Rust Workshop");
  });

  it("renders first-time lifecycle guide and smart zero-result state with filter chips", () => {
    const noEventsHtml = renderToString(
      <LeadEventsList
        events={[]}
        hasActiveFilters={false}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );

    expect(noEventsHtml).toContain("No event proposals yet");
    expect(noEventsHtml).toContain("1. Draft &amp; check venue");
    expect(noEventsHtml).toContain("Propose your first event");

    const filteredEmptyHtml = renderToString(
      <LeadEventsList
        events={[]}
        hasActiveFilters={true}
        statusFilter="published"
        categoryFilter="Tech"
        searchQuery="rust"
        onClearStatusFilter={vi.fn()}
        onClearCategoryFilter={vi.fn()}
        onClearSearch={vi.fn()}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );

    expect(filteredEmptyHtml).toContain("No matching proposals");
    expect(filteredEmptyHtml).toContain("Status: Live");
    expect(filteredEmptyHtml).toContain("Category: Tech");
    expect(filteredEmptyHtml).toContain("Reset all filters");
  });

  it("calculates relative date badges accurately", () => {
    const today = new Date().toISOString();
    expect(getRelativeDateBadge(today).label).toBe("Today");

    const pastDate = new Date(Date.now() - 86400000 * 2).toISOString();
    expect(getRelativeDateBadge(pastDate).label).toBe("Past");

    const futureDate = new Date(Date.now() + 86400000 * 4).toISOString();
    expect(getRelativeDateBadge(futureDate).label).toMatch(/In \d+d/);
  });

  it("flags ended published events without a report as Report due with File report CTA", () => {
    const pastEvent = {
      ...mockEvents[0],
      id: "ev-past",
      status: "published" as const,
      start_time: new Date(Date.now() - 86400000 * 2).toISOString(),
      end_time: new Date(Date.now() - 86400000 * 2 + 3600000).toISOString(),
    };
    const futureEvent = {
      ...mockEvents[0],
      id: "ev-future",
      status: "published" as const,
      start_time: new Date(Date.now() + 86400000 * 2).toISOString(),
      end_time: new Date(Date.now() + 86400000 * 2 + 3600000).toISOString(),
    };

    const pastHtml = renderToString(
      <LeadEventsList
        events={[pastEvent]}
        hasActiveFilters={false}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onFileReport={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );
    expect(pastHtml).toContain("Report due");
    expect(pastHtml).toContain("File report");

    const futureHtml = renderToString(
      <LeadEventsList
        events={[futureEvent]}
        hasActiveFilters={false}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onFileReport={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );
    expect(futureHtml).not.toContain("File report");

    const pendingReportHtml = renderToString(
      <LeadEventsList
        events={[
          {
            ...pastEvent,
            id: "ev-pending-report",
            status: "pending_report_verification",
          },
        ]}
        hasActiveFilters={false}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onFileReport={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );
    expect(pendingReportHtml).toContain("Update report");
  });
});

describe("LeadRowActionsMenu Component", () => {
  it("renders accessible overflow menu trigger with event title", () => {
    const html = renderToString(
      <LeadRowActionsMenu
        event={mockEvents[0]}
        canManage={true}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
      />
    );

    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("More actions for Intro to Rust Workshop");
  });
});

describe("LeadWithdrawModal Component", () => {
  it("renders event details and warning text", () => {
    const html = renderToString(
      <LeadWithdrawModal
        isOpen={true}
        event={mockEvents[1]}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        isWithdrawing={false}
      />
    );

    expect(html).toContain("Withdraw Event Proposal?");
    expect(html).toContain("Career Hackathon Proposal");
    expect(html).toContain("Confirm Withdrawal");
    expect(html).toContain("Cancel");
  });
});

describe("LeadRejectionNoticeModal Component", () => {
  it("renders administrator feedback and resubmit CTA", () => {
    const html = renderToString(
      <LeadRejectionNoticeModal
        isOpen={true}
        event={mockEvents[2]}
        onClose={vi.fn()}
        onRevise={vi.fn()}
      />
    );

    expect(html).toContain("Administrative Rejection Notice");
    expect(html).toContain("Room 101 is undergoing maintenance.");
    expect(html).toContain("Revise &amp; Resubmit");
    expect(html).toContain("Close");
  });

  it("hides Revise & Resubmit button when onRevise is omitted", () => {
    const html = renderToString(
      <LeadRejectionNoticeModal
        isOpen={true}
        event={mockEvents[2]}
        onClose={vi.fn()}
      />
    );

    expect(html).toContain("Room 101 is undergoing maintenance.");
    expect(html).not.toContain("Revise &amp; Resubmit");
    expect(html).toContain("Close");
  });
});

describe("LeadEventsList read-only permissions", () => {
  it("hides edit, submit, cancel, and revise actions when canManageEvent returns false", () => {
    const html = renderToString(
      <LeadEventsList
        events={mockEvents}
        hasActiveFilters={false}
        canPropose={false}
        canManageEvent={() => false}
        canFileReport={() => false}
        onEdit={vi.fn()}
        onWithdraw={vi.fn()}
        onCancelPublished={vi.fn()}
        onSubmitDraft={vi.fn()}
        onFileReport={vi.fn()}
        onProposeNew={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );

    expect(html).toContain('href="/events/ev-1"');
    expect(html).not.toContain(">Edit<");
    expect(html).not.toContain(">Revise<");
    expect(html).not.toContain(">Submit<");
    expect(html).not.toContain(">File report<");
  });
});
