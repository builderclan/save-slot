"use client";

import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Calendar,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events/components/category-badge";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  formatStage2StatusLabel,
  getStage2BadgeClass,
} from "./stage2-formatters";

interface FicHistoryViewProps {
  historyEvents: CampusEvent[];
  refreshing: boolean;
  onRefresh: () => void;
  onSelectEvent: (ev: CampusEvent) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  statusFilter?: HistoryStatusFilter;
  onStatusFilterChange?: (status: HistoryStatusFilter) => void;
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

type HistoryStatusFilter = "all" | "active" | "completed" | "declined";

function formatEventStatusLabel(status: string, isEnded = false): string {
  if (status === "published" && isEnded) {
    return "Ended";
  }
  switch (status) {
    case "pending_executive":
      return "Pending Executive";
    case "pending_stage2":
      return "Pending Stage 2";
    case "pending_report_verification":
      return "Pending Report";
    case "needs_reschedule":
      return "Needs Reschedule";
    case "completed":
      return "Completed";
    case "published":
      return "Published";
    case "rejected":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    default:
      return status.replace(/_/g, " ");
  }
}

function getEventStatusClass(status: string, isEnded = false): string {
  if (status === "published" && isEnded) {
    return "bg-zinc-100 border-zinc-200/80 text-zinc-600";
  }
  if (status === "published" || status === "completed") {
    return "bg-emerald-50 border-emerald-200/80 text-emerald-700";
  }
  if (status === "rejected" || status === "cancelled") {
    return "bg-rose-50 border-rose-200/80 text-rose-700";
  }
  return "bg-amber-50 border-amber-200/80 text-amber-800";
}

export function FicHistoryView({
  historyEvents,
  refreshing,
  onRefresh,
  onSelectEvent,
  searchQuery: controlledSearch,
  onSearchChange,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: FicHistoryViewProps) {
  const [internalSearch, setInternalSearch] = useState("");
  const [internalStatus, setInternalStatus] = useState<HistoryStatusFilter>("all");
  const isServerPaged = Boolean(onLoadMore);
  const searchQuery = controlledSearch ?? internalSearch;
  const setSearchQuery = (next: string) => {
    if (onSearchChange) onSearchChange(next);
    else setInternalSearch(next);
  };
  const statusFilter = controlledStatus ?? internalStatus;
  const setStatusFilter = (next: HistoryStatusFilter) => {
    if (onStatusFilterChange) onStatusFilterChange(next);
    else setInternalStatus(next);
  };
  const hasActiveFilters = Boolean(searchQuery.trim()) || statusFilter !== "all";
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const filteredEvents = useMemo(() => {
    if (isServerPaged) return historyEvents;
    const q = searchQuery.trim().toLowerCase();
    return historyEvents
      .filter((ev) => {
        if (statusFilter === "active") {
          return (
            ev.status === "published" ||
            ev.status === "pending_executive" ||
            ev.status === "pending_stage2" ||
            ev.status === "needs_reschedule" ||
            ev.status === "pending_report_verification"
          );
        }
        if (statusFilter === "completed") {
          return ev.status === "completed";
        }
        if (statusFilter === "declined") {
          return ev.status === "rejected" || ev.status === "cancelled";
        }
        return true;
      })
      .filter((ev) => {
        if (!q) return true;
        return (
          ev.title.toLowerCase().includes(q) ||
          (ev.reference_number?.toLowerCase().includes(q) ?? false) ||
          (ev.venue?.name?.toLowerCase().includes(q) ?? false) ||
          (ev.location_name?.toLowerCase().includes(q) ?? false) ||
          (ev.community?.name?.toLowerCase().includes(q) ?? false) ||
          (ev.community?.code?.toLowerCase().includes(q) ?? false) ||
          (ev.creator?.full_name?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
      );
  }, [isServerPaged, historyEvents, searchQuery, statusFilter]);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <h1 className="text-base font-bold text-zinc-900 tracking-tight">
            Reviewed History
          </h1>
          <span
            role="status"
            aria-atomic="true"
            className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
          >
            {!hasActiveFilters && totalCount !== null ? totalCount : filteredEvents.length}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="fic-history-search"
              name="fic-history-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="w-full h-8 pl-8 pr-7 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="flex-1 sm:w-44">
              <Select
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as HistoryStatusFilter)}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "active", label: "Active & Published" },
                  { value: "completed", label: "Completed & Filed" },
                  { value: "declined", label: "Declined / Cancelled" },
                ]}
                size="sm"
                className="w-full"
              />
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh history"
              className="h-8 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 active:scale-[0.98]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
          <div className="w-10 h-10 rounded-2xl bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-zinc-500 mb-3">
            <Clock className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-900">
            {historyEvents.length === 0
              ? "No reviewed proposals yet"
              : "No matching history records"}
          </h2>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs leading-relaxed">
            {historyEvents.length === 0
              ? "Proposals you approve or return will appear here."
              : "Try clearing your search or changing the status filter."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-zinc-50/70 text-xs font-medium text-zinc-500">
                  <th className="py-2.5 pl-6 pr-3">Event</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Decision</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-6 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {filteredEvents.map((ev) => {
                  const isEnded =
                    nowMs !== null &&
                    new Date(ev.end_time || ev.start_time).getTime() < nowMs;
                  const s2List = ev.stage2_approvals || [];
                  return (
                  <tr
                    key={ev.id}
                    onClick={() => onSelectEvent(ev)}
                    className="hover:bg-zinc-50/80 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 pl-6 pr-3 max-w-sm">
                      <div className="text-sm font-medium text-zinc-900 group-hover:text-indigo-600 transition-colors truncate">
                        {ev.title}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-xs text-zinc-500">
                        <span>{ev.category}</span>
                        {ev.community && (
                          <>
                            <span className="text-zinc-300">·</span>
                            <span>{ev.community.code}</span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-zinc-600 whitespace-nowrap">
                      <div className="font-medium text-zinc-800">
                        {format(parseISO(ev.start_time), "EEE, MMM d, yyyy")}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5">
                        {format(parseISO(ev.start_time), "h:mm a")} ·{" "}
                        {ev.venue?.name || ev.location_name}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {s2List.length === 0 ? (
                        <span className="text-zinc-400">—</span>
                      ) : s2List.every((s2) => s2.approval_status === s2List[0].approval_status) ? (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${getStage2BadgeClass(
                            s2List[0].approval_status
                          )}`}
                        >
                          {formatStage2StatusLabel(s2List[0].approval_status)}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {s2List.map((s2) => (
                            <span
                              key={s2.id}
                              className={`px-2 py-0.5 rounded-full border text-xs font-medium ${getStage2BadgeClass(
                                s2.approval_status
                              )}`}
                            >
                              {s2.entity_code || s2.entity_name || s2.entity_type}:{" "}
                              {formatStage2StatusLabel(s2.approval_status)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${getEventStatusClass(
                          ev.status,
                          isEnded
                        )}`}
                      >
                        {formatEventStatusLabel(ev.status, isEnded)}
                      </span>
                    </td>

                    <td className="py-3.5 pl-3 pr-6 text-right">
                      <ChevronRight
                        className="w-4 h-4 text-zinc-300 group-hover:text-zinc-600 inline-block transition-colors"
                        aria-hidden="true"
                      />
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Edge-to-Edge List */}
          <div className="md:hidden divide-y divide-zinc-100">
            {filteredEvents.map((ev) => {
              const isEnded =
                nowMs !== null &&
                new Date(ev.end_time || ev.start_time).getTime() < nowMs;
              const s2List = ev.stage2_approvals || [];
              return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent(ev)}
                className="w-full text-left px-4 py-3.5 flex items-start justify-between gap-3 active:bg-zinc-100/70 transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CategoryBadge category={ev.category} size="sm" />
                    {ev.community && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-medium">
                        {ev.community.code}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full border text-xs font-medium ${getEventStatusClass(
                        ev.status,
                        isEnded
                      )}`}
                    >
                      {formatEventStatusLabel(ev.status, isEnded)}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-zinc-900 truncate">
                    {ev.title}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                      {format(parseISO(ev.start_time), "MMM d, yyyy")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                      {ev.venue?.name || ev.location_name}
                    </span>
                    {ev.creator && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                        {ev.creator.full_name}
                      </span>
                    )}
                  </div>

                  {s2List.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {s2List.map((s2) => (
                        <span
                          key={s2.id}
                          className={`px-2 py-0.5 rounded-full border text-xs font-medium ${getStage2BadgeClass(
                            s2.approval_status
                          )}`}
                        >
                          {s2List.length > 1
                            ? `${s2.entity_code || s2.entity_name || s2.entity_type}: ${formatStage2StatusLabel(s2.approval_status)}`
                            : formatStage2StatusLabel(s2.approval_status)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <ChevronRight
                  className="w-4 h-4 text-zinc-400 shrink-0 mt-1"
                  aria-hidden="true"
                />
              </button>
              );
            })}
          </div>
        </>
      )}

      {(hasMore ||
        (!hasActiveFilters &&
          totalCount !== null &&
          totalCount > filteredEvents.length)) && (
        <div className="px-4 py-3.5 sm:px-6 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
          <span className="text-xs text-zinc-500 tabular-nums">
            {!hasActiveFilters && totalCount !== null
              ? `Showing ${filteredEvents.length} of ${totalCount}`
              : `Showing ${filteredEvents.length} loaded`}
          </span>
          {hasMore && onLoadMore && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              leftIcon={
                isLoadingMore ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : undefined
              }
            >
              {isLoadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
