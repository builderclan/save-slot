"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  Search,
  Calendar,
  Archive,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { CampusEvent, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { AdminRefreshButton } from "./admin-refresh-button";
import { AdminEventsList, type AdminEventSortField } from "./admin-events-list";

export type AdminEventScope = "active" | "archive" | "all";

interface AdminEventsViewProps {
  allEvents: CampusEvent[];
  onDeleteEvent: (id: string) => void;
  onPreviewEvent?: (event: CampusEvent) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress: string | null;
  initialStatusFilter?: "all" | "published" | "pending" | "rejected";
  initialScope?: AdminEventScope;
  nowTimestamp?: number;
}

const CATEGORIES: EventCategory[] = [
  "Tech",
  "Career",
  "Arts",
  "Social",
  "Sports",
  "Academic",
  "Workshop",
];

type EventSortField = AdminEventSortField;
type SortDirection = "asc" | "desc";

function isCompletedEvent(ev: CampusEvent, nowTimestamp: number): boolean {
  if (ev.status === "completed") return true;
  if (!nowTimestamp || !ev.end_time) return false;
  return new Date(ev.end_time).getTime() < nowTimestamp;
}

export function AdminEventsView({
  allEvents,
  onDeleteEvent,
  onPreviewEvent,
  onRefresh,
  isRefreshing = false,
  actionInProgress,
  initialStatusFilter = "all",
  initialScope = "active",
  nowTimestamp: externalNow,
}: AdminEventsViewProps) {
  const [internalNow, setInternalNow] = useState<number>(0);

  useEffect(() => {
    setInternalNow(Date.now());
  }, [allEvents]);

  const nowTimestamp = externalNow || internalNow;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "pending" | "rejected">(
    initialStatusFilter
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [scope, setScope] = useState<AdminEventScope>(initialScope);
  const [sortField, setSortField] = useState<EventSortField>("time");
  const sortFieldRef = useRef<EventSortField>(sortField);
  useEffect(() => {
    sortFieldRef.current = sortField;
  }, [sortField]);
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    initialScope === "archive" ? "desc" : "asc"
  );

  useEffect(() => {
    setScope(initialScope);
    if (sortFieldRef.current === "time") {
      setSortDirection(initialScope === "archive" ? "desc" : "asc");
    }
  }, [initialScope]);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  const handleScopeChange = (nextScope: AdminEventScope) => {
    setScope(nextScope);
    if (sortField === "time") {
      setSortDirection(nextScope === "archive" ? "desc" : "asc");
    }
  };

  // Count concluded/completed events
  const completedCount = useMemo(
    () => allEvents.filter((ev) => isCompletedEvent(ev, nowTimestamp)).length,
    [allEvents, nowTimestamp]
  );

  // Status counts for filter dropdown (respects scope)
  const counts = useMemo(() => {
    let all = 0;
    let published = 0;
    let pending = 0;
    let rejected = 0;

    for (const ev of allEvents) {
      const completed = isCompletedEvent(ev, nowTimestamp);
      if (scope === "active" && completed) continue;
      if (scope === "archive" && !completed) continue;
      all++;
      if (ev.status === "published" || ev.status === "completed") {
        published++;
      } else if (
        ev.status === "pending_stage2" ||
        ev.status === "pending_executive" ||
        ev.status === "needs_reschedule" ||
        ev.status === "pending_report_verification"
      ) {
        pending++;
      } else if (ev.status === "rejected" || ev.status === "cancelled") {
        rejected++;
      }
    }

    return { all, published, pending, rejected };
  }, [allEvents, scope, nowTimestamp]);

  const categoryOptions = useMemo(() => {
    return [
      { value: "all", label: "All Categories" },
      ...CATEGORIES.map((c) => ({ value: c, label: c })),
    ];
  }, []);

  const statusOptions = useMemo(() => {
    return [
      { value: "all", label: `All Status (${counts.all})` },
      { value: "published", label: `Published (${counts.published})` },
      { value: "pending", label: `Pending (${counts.pending})` },
      { value: "rejected", label: `Declined (${counts.rejected})` },
    ];
  }, [counts]);

  // Toggle sort direction or change column
  const handleSort = (field: EventSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const renderSortIndicator = (field: EventSortField) => {
    if (sortField === field) {
      return sortDirection === "asc" ? (
        <ArrowUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
      ) : (
        <ArrowDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
      );
    }
    return (
      <ArrowUpDown className="w-3.5 h-3.5 text-slate-300 opacity-0 group-hover/th:opacity-100 transition-opacity shrink-0" />
    );
  };

  // Filtered and sorted event pipeline
  const filteredEvents = useMemo(() => {
    let result = allEvents.filter((ev) => {
      const completed = isCompletedEvent(ev, nowTimestamp);
      if (scope === "active" && completed) return false;
      if (scope === "archive" && !completed) return false;

      // Status filter
      if (statusFilter === "published" && ev.status !== "published" && ev.status !== "completed") {
        return false;
      }
      if (
        statusFilter === "pending" &&
        ev.status !== "pending_stage2" &&
        ev.status !== "pending_executive" &&
        ev.status !== "needs_reschedule" &&
        ev.status !== "pending_report_verification"
      ) {
        return false;
      }
      if (statusFilter === "rejected" && ev.status !== "rejected" && ev.status !== "cancelled") {
        return false;
      }

      // Category filter
      if (categoryFilter !== "all" && ev.category !== categoryFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = ev.title.toLowerCase().includes(q);
        const matchesDesc = (ev.description || "").toLowerCase().includes(q);
        const matchesVenue = (ev.venue?.name || ev.location_name || "").toLowerCase().includes(q);
        const matchesComm = (ev.community?.name || "").toLowerCase().includes(q);
        return matchesTitle || matchesDesc || matchesVenue || matchesComm;
      }

      return true;
    });

    result = [...result].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "time": {
          const timeA = new Date(a.start_time).getTime();
          const timeB = new Date(b.start_time).getTime();
          comparison = timeA - timeB;
          break;
        }
        case "title": {
          comparison = a.title.localeCompare(b.title);
          break;
        }
        case "club": {
          const clubA = a.community?.name || "";
          const clubB = b.community?.name || "";
          comparison = clubA.localeCompare(clubB);
          break;
        }
        case "venue": {
          const venueA = a.venue?.name || a.location_name || "";
          const venueB = b.venue?.name || b.location_name || "";
          comparison = venueA.localeCompare(venueB);
          break;
        }
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });

    return result;
  }, [
    allEvents,
    statusFilter,
    categoryFilter,
    searchQuery,
    sortField,
    sortDirection,
    scope,
    nowTimestamp,
  ]);

  const hasActiveFilters =
    categoryFilter !== "all" || statusFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Master Calendar
          </h3>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums shrink-0">
            {filteredEvents.length} {filteredEvents.length === 1 ? "event" : "events"}
          </span>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 w-full lg:w-auto">
          <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

          <div className="relative flex-1 min-w-[150px] sm:w-52 lg:w-56">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              name="eventSearch"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events, clubs, venues…"
              aria-label="Search events"
              className="w-full pl-8.5 pr-7 py-1.5 rounded-lg border border-zinc-200/90 bg-zinc-50/70 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:bg-white focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-colors h-8"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="w-34 sm:w-36 shrink-0">
            <Select
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categoryOptions}
              size="sm"
              aria-label="Filter events by category"
              triggerClassName="bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium h-8 py-1 px-2.5 rounded-lg border-zinc-200/90"
            />
          </div>

          <div className="w-36 sm:w-40 shrink-0">
            <Select
              value={statusFilter}
              onChange={(val) =>
                setStatusFilter(val as "all" | "published" | "pending" | "rejected")
              }
              options={statusOptions}
              size="sm"
              aria-label="Filter events by status"
              triggerClassName="bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium h-8 py-1 px-2.5 rounded-lg border-zinc-200/90"
            />
          </div>

          <div
            role="group"
            aria-label="Event timeline scope"
            className="h-8 p-0.5 rounded-lg bg-zinc-100 border border-zinc-200/70 inline-flex items-center shrink-0"
          >
            {(
              [
                { id: "active" as const, label: "Active" },
                {
                  id: "archive" as const,
                  label: completedCount > 0 ? `Archive (${completedCount})` : "Archive",
                },
                { id: "all" as const, label: "All" },
              ] as const
            ).map((option) => {
              const isSelected = scope === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleScopeChange(option.id)}
                  className={`h-full px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    isSelected
                      ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 w-full">
        {allEvents.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Calendar className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No campus events yet</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              Events proposed by clubs, departments, or coordinators will appear here.
            </p>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Search className="w-8 h-8 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No matching events</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              {scope === "active" && completedCount > 0 && !hasActiveFilters ? (
                <>
                  No active events match. {completedCount} concluded{" "}
                  {completedCount === 1 ? "event is" : "events are"} in the Archive.
                </>
              ) : scope === "archive" && completedCount === 0 && !hasActiveFilters ? (
                "No concluded or past events have been archived yet."
              ) : (
                "No events match your current search, category, or status filter."
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter("all");
                    setStatusFilter("all");
                    setSearchQuery("");
                  }}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  Clear filters
                </button>
              )}
              {scope === "active" && completedCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleScopeChange("archive")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>View Archive ({completedCount})</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <AdminEventsList
            events={filteredEvents}
            onDeleteEvent={onDeleteEvent}
            onPreviewEvent={onPreviewEvent}
            actionInProgress={actionInProgress}
            sortField={sortField}
            sortDirection={sortDirection}
            onSort={handleSort}
            renderSortIndicator={renderSortIndicator}
          />
        )}
      </div>
    </div>
  );
}
