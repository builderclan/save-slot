"use client";

import Link from "next/link";
import { format, parseISO } from "date-fns";
import { AlertCircle, ExternalLink, Eye, MapPin, Trash2 } from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { isAdminArchivedEvent } from "../utils/event-archive";

export interface AdminEventsListProps {
  events: CampusEvent[];
  onDeleteEvent: (event: CampusEvent) => void;
  onPreviewEvent?: (event: CampusEvent) => void;
  actionInProgress?: string | null;
  nowTimestamp?: number;
  hideSectionHeader?: boolean;
}

type AdminEventGroup = "attention" | "upcoming" | "archive";

function getAdminStatusMeta(ev: CampusEvent): {
  status: StatusType;
  label: string;
} {
  switch (ev.status) {
    case "published":
      return { status: "published", label: "Live" };
    case "pending_stage2":
      return { status: "pending_stage2", label: "Stage 2 review" };
    case "pending_executive":
      return { status: "pending_executive", label: "Executive review" };
    case "needs_reschedule":
      return { status: "needs_reschedule", label: "Reschedule needed" };
    case "pending_report_verification":
      return { status: "pending_report_verification", label: "Report verifying" };
    case "completed":
      return { status: "completed", label: "Completed" };
    case "rejected":
      return { status: "rejected", label: "Declined" };
    case "cancelled":
      return { status: "cancelled", label: "Cancelled" };
    case "draft":
    default:
      return { status: "draft", label: "Draft" };
  }
}

function getAdminEventGroup(
  ev: CampusEvent,
  nowTimestamp: number,
): AdminEventGroup {
  if (isAdminArchivedEvent(ev, nowTimestamp)) {
    return "archive";
  }
  if (
    ev.status === "needs_reschedule" ||
    ev.status === "pending_report_verification"
  ) {
    return "attention";
  }
  return "upcoming";
}

function getHostName(ev: CampusEvent): string {
  if (ev.origin_type === "department") {
    return ev.department?.name || "Department";
  }
  if (ev.origin_type === "college") {
    return "College-wide";
  }
  return ev.community?.name || "Campus Community";
}

function getBlockerHint(ev: CampusEvent): string | null {
  if (ev.status === "pending_executive") {
    return "Waiting on: Principal / VP";
  }
  if (ev.status === "pending_stage2") {
    return "Waiting on: Host review";
  }
  if (ev.status === "pending_report_verification") {
    return "Waiting on report verification";
  }
  if (ev.status === "needs_reschedule") {
    return "Action needed: reschedule slot";
  }
  return null;
}

const SECTION_META: Record<
  AdminEventGroup,
  {
    label: string;
    dotClass: string;
    titleClass: string;
    countClass: string;
    barClass: string;
  }
> = {
  upcoming: {
    label: "Live & upcoming",
    dotClass: "bg-emerald-500",
    titleClass: "text-zinc-800",
    countClass: "bg-zinc-200/80 text-zinc-700",
    barClass: "bg-zinc-100/90 border-y border-zinc-200/90",
  },
  attention: {
    label: "Awaiting report / reschedule",
    dotClass: "bg-amber-500",
    titleClass: "text-amber-900",
    countClass: "bg-amber-100/80 text-amber-800",
    barClass: "bg-amber-50/60 border-y border-amber-200/70",
  },
  archive: {
    label: "Past & archived",
    dotClass: "bg-zinc-400",
    titleClass: "text-zinc-600",
    countClass: "bg-zinc-200/70 text-zinc-600",
    barClass: "bg-zinc-100/70 border-y border-zinc-200/80",
  },
};

const GROUP_ORDER: AdminEventGroup[] = ["upcoming", "attention", "archive"];

export function AdminEventsList({
  events,
  onDeleteEvent,
  onPreviewEvent,
  actionInProgress,
  nowTimestamp = 0,
  hideSectionHeader = false,
}: AdminEventsListProps) {
  const renderRow = (ev: CampusEvent) => {
    const startDate = parseISO(ev.start_time);
    const endDate = ev.end_time ? parseISO(ev.end_time) : null;
    const venueName = ev.venue?.name || ev.location_name;
    const venueCapacity = ev.venue?.capacity;
    const hostName = getHostName(ev);
    const statusMeta = getAdminStatusMeta(ev);
    const blockerHint = getBlockerHint(ev);
    const isUrgent =
      ev.status === "needs_reschedule" ||
      ev.status === "rejected" ||
      ev.status === "pending_report_verification";
    const canViewPublic =
      ev.status === "published" || ev.status === "completed";
    const canDelete =
      ev.status === "draft" ||
      ev.status === "rejected" ||
      ev.status === "cancelled";

    return (
      <div
        key={ev.id}
        onClick={(e) => {
          if (!onPreviewEvent) return;
          const target = e.target as HTMLElement;
          if (target.closest('button, a, [role="menu"], [role="menuitem"]')) {
            return;
          }
          onPreviewEvent(ev);
        }}
        className={`px-4 py-3.5 sm:px-6 sm:py-4 flex items-start sm:items-center gap-3.5 sm:gap-4 hover:bg-zinc-50/70 active:bg-zinc-100/70 transition-colors ${
          onPreviewEvent ? "cursor-pointer" : ""
        }`}
      >
        {/* Left Date Rail (matches Lead workspace) */}
        <div
          className={`w-11 shrink-0 text-center rounded-lg py-1.5 border tabular-nums ${
            isUrgent
              ? "bg-rose-50/70 border-rose-200/80 text-rose-700"
              : "bg-zinc-50 border-zinc-200/80 text-zinc-700"
          }`}
        >
          <div
            className={`text-[10px] font-semibold uppercase tracking-wide leading-none ${
              isUrgent ? "text-rose-600" : "text-zinc-500"
            }`}
          >
            {format(startDate, "MMM")}
          </div>
          <div className="text-base font-bold leading-tight mt-0.5">
            {format(startDate, "d")}
          </div>
        </div>

        {/* Center Details Stack */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            {onPreviewEvent ? (
              <button
                type="button"
                onClick={() => onPreviewEvent(ev)}
                className="text-left text-sm font-semibold text-zinc-900 hover:text-indigo-600 transition-colors truncate cursor-pointer focus-visible:outline-none focus-visible:underline"
              >
                {ev.title}
              </button>
            ) : (
              <span className="text-sm font-semibold text-zinc-900 truncate">
                {ev.title}
              </span>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-zinc-500 tabular-nums">
            <span className="whitespace-nowrap">
              {format(startDate, "h:mm a")}
              {endDate ? ` – ${format(endDate, "h:mm a")}` : ""}
            </span>
            <span className="inline-flex items-center gap-1 min-w-0 truncate max-w-[220px]">
              <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {venueName}
                {venueCapacity ? ` (${venueCapacity})` : ""}
              </span>
            </span>
            <span className="text-zinc-400">·</span>
            <span className="truncate max-w-[180px] text-zinc-600">{hostName}</span>
            <span className="text-zinc-400">{ev.category}</span>
            {ev.reference_number && (
              <span className="text-zinc-400 font-mono text-[11px]">
                {ev.reference_number}
              </span>
            )}
          </div>

          {blockerHint && (
            <p className="mt-1 text-[11px] font-medium text-amber-700">
              {blockerHint}
            </p>
          )}

          {ev.status === "rejected" && ev.rejection_reason && (
            <div className="mt-1.5 inline-flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50/70 border border-rose-200/70 text-[11px] text-rose-700 max-w-xl">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="line-clamp-2">{ev.rejection_reason}</span>
            </div>
          )}

          {/* Mobile status dot row */}
          <div className="mt-1.5 sm:hidden">
            <StatusBadge
              status={statusMeta.status}
              label={statusMeta.label}
              variant="dot"
              size="xs"
            />
          </div>
        </div>

        {/* Right Status Dot + Quiet Actions */}
        <div className="shrink-0 flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <StatusBadge
              status={statusMeta.status}
              label={statusMeta.label}
              variant="dot"
              size="sm"
            />
          </div>

          <div className="flex items-center gap-1">
            {onPreviewEvent && (
              <button
                type="button"
                onClick={() => onPreviewEvent(ev)}
                aria-label={`View ${ev.title}`}
                title="View event"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {canViewPublic && (
              <Link
                href={`/events/${ev.id}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open public page for ${ev.title}`}
                title="Open public page"
                className="hidden sm:flex w-8 h-8 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
            {canDelete && (
              <button
                type="button"
                disabled={actionInProgress === ev.id}
                onClick={() => onDeleteEvent(ev)}
                aria-label={`Delete ${ev.title}`}
                title="Delete event"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Group rows cleanly when mixed groups are present
  const grouped: Record<AdminEventGroup, CampusEvent[]> = {
    attention: [],
    upcoming: [],
    archive: [],
  };
  for (const ev of events) {
    grouped[getAdminEventGroup(ev, nowTimestamp)].push(ev);
  }
  const activeGroups = GROUP_ORDER.filter((g) => grouped[g].length > 0);

  if (hideSectionHeader) {
    return (
      <div className="divide-y divide-zinc-100 bg-white">
        {events.map(renderRow)}
      </div>
    );
  }

  if (activeGroups.length <= 1) {
    return (
      <div className="bg-white divide-y divide-zinc-100">
        {events.map(renderRow)}
      </div>
    );
  }

  return (
    <div className="bg-white pb-4">
      <div>
        {activeGroups.map((group, idx) => {
          const items = grouped[group];
          const meta = SECTION_META[group];
          return (
            <section key={group} className={idx > 0 ? "mt-2" : ""}>
              <div
                className={`px-4 py-2.5 sm:px-6 flex items-center justify-between gap-2 ${meta.barClass}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider truncate ${meta.titleClass}`}
                  >
                    {meta.label}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${meta.countClass}`}
                >
                  {items.length}
                </span>
              </div>
              <div className="divide-y divide-zinc-100">
                {items.map(renderRow)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
