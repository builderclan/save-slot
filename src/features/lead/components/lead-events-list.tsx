"use client";

import { useState } from "react";
import Link from "next/link";
import { format, parseISO, differenceInCalendarDays } from "date-fns";
import {
  Calendar,
  MapPin,
  Pencil,
  Send,
  FileCheck2,
  X,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import {
  getEventGroup,
  isReportDue,
  type LeadEventGroup,
  type LeadSortOption,
  type LeadStatusFilter,
} from "../hooks/use-lead-workspace";
import { LeadRowActionsMenu } from "./lead-row-actions-menu";

export interface LeadEventsListProps {
  events: CampusEvent[];
  hasActiveFilters: boolean;
  statusFilter?: LeadStatusFilter;
  categoryFilter?: string;
  searchQuery?: string;
  sortBy?: LeadSortOption;
  now?: number;
  onClearStatusFilter?: () => void;
  onClearCategoryFilter?: () => void;
  onClearSearch?: () => void;
  onSelectEvent?: (event: CampusEvent) => void;
  onEdit: (event: CampusEvent) => void;
  onDuplicate?: (event: CampusEvent) => void;
  onWithdraw: (event: CampusEvent) => void;
  onShowRejectionNotice?: (event: CampusEvent) => void;
  onSubmitDraft?: (event: CampusEvent) => void;
  onCancelPublished?: (event: CampusEvent) => void;
  onFileReport?: (event: CampusEvent) => void;
  onCopyLink?: (event: CampusEvent) => void;
  onProposeNew: () => void;
  onResetFilters: () => void;
  canPropose?: boolean;
  canManageEvent?: (event: CampusEvent) => boolean;
  canFileReport?: (event: CampusEvent) => boolean;
}

export function hasEventEnded(endTime: string): boolean {
  return parseISO(endTime).getTime() <= Date.now();
}

export function getRelativeDateBadge(startTime: string) {
  const date = parseISO(startTime);
  const today = new Date();
  const daysUntil = differenceInCalendarDays(date, today);

  if (daysUntil < 0) {
    return {
      label: "Past",
      className: "text-zinc-500",
    };
  }
  if (daysUntil === 0) {
    return {
      label: "Today",
      className: "text-zinc-900 font-semibold",
    };
  }
  if (daysUntil === 1) {
    return {
      label: "Tomorrow",
      className: "text-zinc-700 font-medium",
    };
  }
  return {
    label: `In ${daysUntil}d`,
    className: "text-zinc-500",
  };
}

function getStatusKeyAndLabel(
  ev: CampusEvent,
  now: number,
): { status: StatusType; label: string } {
  if (isReportDue(ev, now)) {
    return { status: "report_due", label: "Report due" };
  }
  switch (ev.status) {
    case "published":
      return { status: "published", label: "Live" };
    case "pending_stage2": {
      const pending = (ev.stage2_approvals || []).filter(
        (s) => s.approval_status === "pending",
      );
      const types = new Set(pending.map((s) => s.entity_type));
      const label =
        types.size === 1 && types.has("community")
          ? "FIC review"
          : types.size === 1 && types.has("department")
          ? "HOD review"
          : "Host review";
      return { status: "pending_stage2", label };
    }
    case "pending_executive":
      return { status: "pending_executive", label: "Executive review" };
    case "needs_reschedule":
      return { status: "needs_reschedule", label: "Reschedule needed" };
    case "rejected":
      return { status: "rejected", label: "Needs revision" };
    case "pending_report_verification":
      return { status: "pending_report_verification", label: "Report verifying" };
    case "completed":
      return { status: "completed", label: "Completed" };
    case "cancelled":
      return { status: "cancelled", label: "Cancelled" };
    case "draft":
    default:
      return { status: "draft", label: "Draft" };
  }
}

function getBlockerText(ev: CampusEvent): string | null {
  if (ev.status === "pending_stage2") {
    const pendingApprovers = (ev.stage2_approvals || [])
      .filter((s) => s.approval_status === "pending")
      .map((s) => {
        const name = s.entity_code || s.entity_name;
        const role =
          s.entity_type === "community"
            ? "FIC"
            : s.entity_type === "department"
            ? "HOD"
            : null;
        if (name && role) return `${name} ${role}`;
        return name || role || s.entity_type;
      });
    if (pendingApprovers.length > 0) {
      return `Waiting on: ${pendingApprovers.join(", ")}`;
    }
    return "Waiting on host review";
  }
  if (ev.status === "pending_executive") {
    return "Waiting on: Principal / VP";
  }
  if (ev.status === "pending_report_verification") {
    return "Waiting on report verification";
  }
  return null;
}

const STATUS_LABELS: Record<LeadStatusFilter, string> = {
  all: "All",
  action: "Needs action",
  pending: "In review",
  published: "Live",
  draft: "Drafts",
  completed: "Completed",
  cancelled: "Cancelled",
};

const GROUP_META: Array<{ key: LeadEventGroup; label: string }> = [
  { key: "action", label: "Needs your action" },
  { key: "active", label: "Upcoming & in review" },
  { key: "past", label: "Past & archived" },
];

export function LeadEventsList({
  events,
  hasActiveFilters,
  statusFilter = "all",
  categoryFilter = "all",
  searchQuery = "",
  sortBy = "priority",
  now: nowProp,
  onClearStatusFilter,
  onClearCategoryFilter,
  onClearSearch,
  onSelectEvent,
  onEdit,
  onDuplicate,
  onWithdraw,
  onShowRejectionNotice,
  onSubmitDraft,
  onCancelPublished,
  onFileReport,
  onCopyLink,
  onProposeNew,
  onResetFilters,
  canPropose = true,
  canManageEvent,
  canFileReport,
}: LeadEventsListProps) {
  const [fallbackNow] = useState<number>(() => Date.now());
  const now = nowProp ?? fallbackNow;

  if (events.length === 0) {
    if (hasActiveFilters) {
      const filterChips: Array<{
        key: string;
        label: string;
        onClear?: () => void;
      }> = [];
      if (statusFilter !== "all") {
        filterChips.push({
          key: "status",
          label: `Status: ${STATUS_LABELS[statusFilter]}`,
          onClear: onClearStatusFilter,
        });
      }
      if (categoryFilter !== "all") {
        filterChips.push({
          key: "category",
          label: `Category: ${categoryFilter}`,
          onClear: onClearCategoryFilter,
        });
      }
      if (searchQuery.trim()) {
        filterChips.push({
          key: "search",
          label: `Search: “${searchQuery.trim()}”`,
          onClear: onClearSearch,
        });
      }

      return (
        <EmptyState
          variant="plain"
          icon={<Calendar className="w-9 h-9 text-zinc-300 mx-auto" aria-hidden="true" />}
          title="No matching proposals"
          description="Nothing matched your current filters. Remove a filter below to see more events."
          action={
            <div className="flex flex-col items-center gap-3">
              {filterChips.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {filterChips.map((chip) =>
                    chip.onClear ? (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={chip.onClear}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs text-zinc-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15"
                      >
                        <span>{chip.label}</span>
                        <X className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                      </button>
                    ) : (
                      <span
                        key={chip.key}
                        className="inline-flex items-center px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-600"
                      >
                        {chip.label}
                      </span>
                    ),
                  )}
                </div>
              )}
              <Button variant="secondary" size="sm" onClick={onResetFilters}>
                Reset all filters
              </Button>
            </div>
          }
          className="py-14"
        />
      );
    }

    return (
      <div className="py-14 px-5 text-center">
        <EmptyState
          variant="plain"
          icon={<Calendar className="w-9 h-9 text-zinc-300 mx-auto" aria-hidden="true" />}
          title="No event proposals yet"
          description="Propose your first event here. SaveSlot checks venue conflicts automatically and tracks approvals from submission through post-event reporting."
          className="p-0 sm:p-0"
        />

        <ol className="mt-6 mb-6 max-w-xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
          <li className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70">
            <div className="text-[11px] font-semibold text-zinc-900">
              1. Draft &amp; check venue
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
              Pick a room and time slot with live conflict checks.
            </p>
          </li>
          <li className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70">
            <div className="text-[11px] font-semibold text-zinc-900">
              2. Review &amp; approve
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
              Stage 2 host review followed by executive sign-off.
            </p>
          </li>
          <li className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70">
            <div className="text-[11px] font-semibold text-zinc-900">
              3. Go live &amp; close out
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
              Publish to campus and file the closure report after.
            </p>
          </li>
        </ol>

        {canPropose && (
          <Button
            variant="primary"
            size="md"
            onClick={onProposeNew}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Propose your first event
          </Button>
        )}
      </div>
    );
  }

  const shouldGroup = statusFilter === "all" && sortBy === "priority";

  const renderRow = (ev: CampusEvent) => {
    const startDate = parseISO(ev.start_time);
    const endDate = parseISO(ev.end_time);
    const venueName = ev.venue?.name || ev.location_name;
    const canManage = canManageEvent ? canManageEvent(ev) : true;
    const canReport = canFileReport ? canFileReport(ev) : canManage;
    const reportDue = isReportDue(ev, now);
    const statusBadge = getStatusKeyAndLabel(ev, now);
    const blockerText = getBlockerText(ev);
    const rel = getRelativeDateBadge(ev.start_time);
    const showInlineEdit =
      canManage &&
      (ev.status === "draft" || ev.status === "pending_stage2");

    return (
      <div
        key={ev.id}
        onClick={(e) => {
          if (!onSelectEvent) return;
          const target = e.target as HTMLElement;
          if (target.closest('button, a, [role="menu"], [role="menuitem"]')) {
            return;
          }
          onSelectEvent(ev);
        }}
        className={`px-4 py-3.5 sm:px-5 sm:py-4 flex items-start sm:items-center gap-3.5 sm:gap-4 hover:bg-zinc-50/70 transition-colors ${
          onSelectEvent ? "cursor-pointer" : ""
        }`}
      >
        {/* Left Date Rail */}
        <div
          className={`w-11 shrink-0 text-center rounded-lg py-1.5 border tabular-nums ${
            reportDue || ev.status === "rejected" || ev.status === "needs_reschedule"
              ? "bg-rose-50/60 border-rose-200/70 text-rose-800"
              : rel.label === "Today"
                ? "bg-zinc-900 border-zinc-900 text-white"
                : "bg-zinc-50 border-zinc-200/70 text-zinc-700"
          }`}
          aria-label={format(startDate, "MMMM d, yyyy")}
        >
          <div className="text-[10px] font-medium uppercase leading-none opacity-75">
            {format(startDate, "MMM")}
          </div>
          <div className="text-[15px] font-semibold leading-tight mt-0.5">
            {format(startDate, "d")}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Link
                href={onSelectEvent ? `/lead?event=${ev.id}` : `/events/${ev.id}`}
                onClick={(e) => {
                  if (
                    onSelectEvent &&
                    !e.metaKey &&
                    !e.ctrlKey &&
                    !e.shiftKey &&
                    !e.altKey &&
                    e.button === 0
                  ) {
                    e.preventDefault();
                    onSelectEvent(ev);
                  }
                }}
                className="text-sm font-semibold text-zinc-900 hover:text-zinc-600 transition-colors leading-snug line-clamp-2 sm:line-clamp-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15 rounded-xs"
              >
                {ev.title}
              </Link>

              {/* Compact Metadata Line (reference ID lives quietly here) */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 mt-1 tabular-nums">
                <span>
                  {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")}
                </span>
                <span className="inline-flex items-center gap-1 min-w-0">
                  <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[180px] sm:max-w-[240px]">
                    {venueName}
                  </span>
                  {ev.venue?.capacity ? (
                    <span className="hidden sm:inline text-zinc-400">
                      ({ev.venue.capacity})
                    </span>
                  ) : null}
                </span>
                <span className="hidden sm:inline text-zinc-400">{ev.category}</span>
                {ev.reference_number && (
                  <span className="hidden md:inline font-mono text-[11px] text-zinc-400">
                    {ev.reference_number}
                  </span>
                )}
                {rel.label === "Today" || rel.label === "Tomorrow" ? (
                  <span className={rel.className}>{rel.label}</span>
                ) : null}
              </div>

              {/* Blocker-Aware Status Hint */}
              {blockerText && (
                <p className="text-xs text-amber-800 mt-1 leading-snug">
                  {blockerText}
                </p>
              )}

              {/* Reviewer Feedback Snippet */}
              {(ev.status === "rejected" || ev.status === "needs_reschedule") &&
                ev.rejection_reason && (
                  <button
                    type="button"
                    onClick={() => onShowRejectionNotice?.(ev)}
                    className="mt-2 w-full sm:w-auto max-w-2xl text-left pl-3 pr-3 py-1.5 border-l-2 border-rose-400 bg-rose-50/50 hover:bg-rose-50 rounded-r-lg text-xs text-rose-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/30"
                  >
                    <span className="inline-flex items-center gap-1 font-medium text-rose-950 mr-1.5">
                      <ShieldAlert className="w-3 h-3 text-rose-600 shrink-0" aria-hidden="true" />
                      {ev.status === "needs_reschedule"
                        ? "Reschedule note:"
                        : "Reviewer:"}
                    </span>
                    <span className="line-clamp-2 text-rose-900/90">
                      {ev.rejection_reason}
                    </span>
                  </button>
                )}
            </div>

            {/* Right-aligned Fixed Columns (Desktop) — left-aligned status aligns dots vertically */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex items-center justify-start w-36 shrink-0">
                <StatusBadge
                  status={statusBadge.status}
                  label={statusBadge.label}
                  variant="dot"
                  size="sm"
                />
              </div>

              <div className="hidden sm:flex items-center justify-end gap-1.5 min-w-[84px] shrink-0">
                {(reportDue || ev.status === "pending_report_verification") &&
                  canReport &&
                  onFileReport && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onFileReport(ev)}
                      leftIcon={<FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      {ev.status === "pending_report_verification"
                        ? "Update report"
                        : "File report"}
                    </Button>
                  )}

                {ev.status === "draft" && canManage && onSubmitDraft && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onSubmitDraft(ev)}
                    leftIcon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Submit
                  </Button>
                )}

                {(ev.status === "rejected" || ev.status === "needs_reschedule") &&
                  canManage && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onEdit(ev)}
                    >
                      {ev.status === "needs_reschedule"
                        ? "Reschedule"
                        : "Revise"}
                    </Button>
                  )}

                {showInlineEdit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onEdit(ev)}
                    leftIcon={<Pencil className="w-3 h-3 text-zinc-400" aria-hidden="true" />}
                  >
                    Edit
                  </Button>
                )}

                {ev.status === "completed" && (
                  <Link
                    href={`/reports/events/${ev.id}`}
                    className="inline-flex items-center justify-center h-8 px-2.5 text-xs font-medium rounded-lg border border-zinc-200/90 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 shadow-2xs transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/30"
                  >
                    Dossier
                  </Link>
                )}
              </div>

              <LeadRowActionsMenu
                event={ev}
                canManage={canManage}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onWithdraw={onWithdraw}
                onCancelPublished={onCancelPublished}
                onShowRejectionNotice={onShowRejectionNotice}
                onCopyLink={onCopyLink}
              />
            </div>
          </div>

          {/* Mobile Status + Single Primary Action Row */}
          <div className="flex sm:hidden items-center justify-between gap-2 mt-2.5">
            <StatusBadge
              status={statusBadge.status}
              label={statusBadge.label}
              variant="dot"
              size="sm"
            />

            {(reportDue || ev.status === "pending_report_verification") &&
            canReport &&
            onFileReport ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onFileReport(ev)}
                className="min-h-0 h-8 py-1"
              >
                {ev.status === "pending_report_verification"
                  ? "Update report"
                  : "File report"}
              </Button>
            ) : ev.status === "draft" && canManage && onSubmitDraft ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onSubmitDraft(ev)}
                className="min-h-0 h-8 py-1"
              >
                Submit
              </Button>
            ) : (ev.status === "rejected" || ev.status === "needs_reschedule") &&
              canManage ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onEdit(ev)}
                className="min-h-0 h-8 py-1"
              >
                {ev.status === "needs_reschedule" ? "Reschedule" : "Revise"}
              </Button>
            ) : ev.status === "completed" ? (
              <Link
                href={`/reports/events/${ev.id}`}
                className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 whitespace-nowrap"
              >
                Dossier
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  if (!shouldGroup) {
    return (
      <div className="divide-y divide-zinc-100">
        {events.map(renderRow)}
      </div>
    );
  }

  const sections = GROUP_META.map(({ key, label }) => ({
    key,
    label,
    items: events.filter((ev) => getEventGroup(ev, now) === key),
  })).filter((s) => s.items.length > 0);

  return (
    <div>
      {sections.map((section, idx) => (
        <section
          key={section.key}
          aria-label={section.label}
          className={idx > 0 ? "border-t border-zinc-200/80" : ""}
        >
          <div className="px-4 py-2 sm:px-5 bg-zinc-50/80 border-b border-zinc-100 flex items-center justify-between">
            <h3
              className={`text-xs font-medium ${
                section.key === "action" ? "text-rose-800" : "text-zinc-600"
              }`}
            >
              {section.label}
            </h3>
            <span className="text-[11px] text-zinc-400 tabular-nums">
              {section.items.length}
            </span>
          </div>
          <div className="divide-y divide-zinc-100">
            {section.items.map(renderRow)}
          </div>
        </section>
      ))}
    </div>
  );
}
