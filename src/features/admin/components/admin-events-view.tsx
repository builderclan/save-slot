"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  Trash2,
  ExternalLink,
  Search,
  Calendar,
  Clock,
  MapPin,
  Eye,
  EyeOff,
  Archive,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { CampusEvent, EventCategory } from "@/types/database";
import { CategoryBadge } from "@/features/events";
import { Select } from "@/components/ui/select";
import { AdminRefreshButton } from "./admin-refresh-button";

interface AdminEventsViewProps {
  allEvents: CampusEvent[];
  onDeleteEvent: (id: string) => void;
  onPreviewEvent?: (event: CampusEvent) => void;
  onNavigateToArchive?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress: string | null;
  initialStatusFilter?: "all" | "published" | "pending" | "rejected";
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

type EventSortField = "time" | "title" | "club" | "venue";
type SortDirection = "asc" | "desc";

export function AdminEventsView({
  allEvents,
  onDeleteEvent,
  onPreviewEvent,
  onNavigateToArchive,
  onRefresh,
  isRefreshing = false,
  actionInProgress,
  initialStatusFilter = "all",
  nowTimestamp: externalNow,
}: AdminEventsViewProps) {
  const [internalNow, setInternalNow] = useState<number>(0);

  useEffect(() => {
    setInternalNow(Date.now());
  }, []);

  const nowTimestamp = externalNow || internalNow;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "pending" | "rejected">(
    initialStatusFilter
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<EventSortField>("time");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [hideCompleted, setHideCompleted] = useState<boolean>(true);

  // Count concluded/past events
  const completedCount = useMemo(() => {
    if (!nowTimestamp) return 0;
    return allEvents.filter((ev) => {
      if (!ev.end_time) return false;
      return new Date(ev.end_time).getTime() < nowTimestamp;
    }).length;
  }, [allEvents, nowTimestamp]);

  // Status counts for badge tabs (respects hideCompleted)
  const counts = useMemo(() => {
    const pool =
      hideCompleted && nowTimestamp
        ? allEvents.filter((ev) => !ev.end_time || new Date(ev.end_time).getTime() >= nowTimestamp)
        : allEvents;
    const isPendingStage = (status: CampusEvent["status"]) =>
      status === "pending_stage2" ||
      status === "pending_executive" ||
      status === "needs_reschedule" ||
      status === "pending_report_verification";
    return {
      all: pool.length,
      published: pool.filter((e) => e.status === "published" || e.status === "completed").length,
      pending: pool.filter((e) => isPendingStage(e.status)).length,
      rejected: pool.filter((e) => e.status === "rejected" || e.status === "cancelled").length,
    };
  }, [allEvents, hideCompleted, nowTimestamp]);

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
      // Hide completed events if enabled
      if (hideCompleted && nowTimestamp && ev.end_time) {
        if (new Date(ev.end_time).getTime() < nowTimestamp) {
          return false;
        }
      }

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
    hideCompleted,
    nowTimestamp,
  ]);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-zinc-50/50 relative">
      <div className="flex-1 overflow-y-auto">
        {/* Sticky Header Toolbar */}
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xs flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-zinc-900 tracking-tight">Master Calendar</h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60">
                {filteredEvents.length} {filteredEvents.length === 1 ? "event" : "events"}
              </span>
              <span className="hidden sm:inline-block text-zinc-300">•</span>
              <p className="hidden sm:block text-xs text-zinc-500">
                Comprehensive campus ledger
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events, clubs, venues…"
                  aria-label="Search events"
                  className="w-full pl-8.5 pr-8 py-1.5 rounded-xl border border-zinc-200/90 bg-zinc-50 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus:bg-white focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 shadow-2xs transition-colors h-7.5"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Compact Control Bar (< md) */}
          <div className="flex md:hidden items-center gap-1.5 pt-0.5">
            {/* Category Filter Select */}
            <div className="flex-1 min-w-0">
              <Select
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={categoryOptions}
                size="sm"
                aria-label="Filter events by category"
                triggerClassName="bg-zinc-100/90 hover:bg-zinc-200/70 text-zinc-800 text-xs font-semibold h-7.5 py-1 px-2.5 rounded-lg border-zinc-200/80"
              />
            </div>

            {/* Status Filter Select */}
            <div className="flex-1 min-w-0">
              <Select
                value={statusFilter}
                onChange={(val) =>
                  setStatusFilter(val as "all" | "published" | "pending" | "rejected")
                }
                options={statusOptions}
                size="sm"
                aria-label="Filter events by status"
                triggerClassName="bg-zinc-100/90 hover:bg-zinc-200/70 text-zinc-800 text-xs font-semibold h-7.5 py-1 px-2.5 rounded-lg border-zinc-200/80"
              />
            </div>

            {/* Completed Events Toggle Icon Pill */}
            <button
              type="button"
              onClick={() => setHideCompleted((prev) => !prev)}
              className={`h-7.5 px-2.5 rounded-lg border text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 active:scale-95 cursor-pointer ${
                hideCompleted
                  ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs"
                  : "bg-white text-zinc-600 border-zinc-200/90 hover:bg-zinc-100"
              }`}
              title={
                hideCompleted
                  ? "Completed events hidden. Tap to show."
                  : "Completed events visible. Tap to hide."
              }
            >
              {hideCompleted ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-indigo-600" />
              )}
              {completedCount > 0 && (
                <span className="text-[10px] tabular-nums font-bold">
                  {completedCount}
                </span>
              )}
            </button>

            {/* Clear shortcut */}
            {(categoryFilter !== "all" || statusFilter !== "all" || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setStatusFilter("all");
                  setSearchQuery("");
                }}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap px-1 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Desktop Filter Strips (md+) */}
          <div className="hidden md:flex flex-col gap-2.5">
            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                  categoryFilter === "all"
                    ? "bg-zinc-900 text-white shadow-2xs font-semibold"
                    : "bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
                }`}
              >
                All Categories
              </button>
              {CATEGORIES.map((cat) => {
                const isSelected = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? "bg-zinc-900 text-white shadow-2xs font-semibold"
                        : "bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Status Tabs & Completed Toggle Strip */}
            <div className="flex items-center justify-between border-t border-zinc-100 pt-2 gap-2 pb-0.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    statusFilter === "all"
                      ? "bg-zinc-900 text-white font-semibold shadow-2xs"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  All ({counts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("published")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    statusFilter === "published"
                      ? "bg-emerald-600 text-white font-semibold shadow-2xs"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <span>Published</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      statusFilter === "published"
                        ? "bg-emerald-700 text-white"
                        : "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                    }`}
                  >
                    {counts.published}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("pending")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    statusFilter === "pending"
                      ? "bg-amber-500 text-white font-semibold shadow-2xs"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <span>Pending Review</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      statusFilter === "pending"
                        ? "bg-amber-600 text-white"
                        : "bg-amber-50 text-amber-700 border border-amber-200/80"
                    }`}
                  >
                    {counts.pending}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("rejected")}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    statusFilter === "rejected"
                      ? "bg-rose-600 text-white font-semibold shadow-2xs"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <span>Declined</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      statusFilter === "rejected"
                        ? "bg-rose-700 text-white"
                        : "bg-rose-50 text-rose-700 border border-rose-200/80"
                    }`}
                  >
                    {counts.rejected}
                  </span>
                </button>
              </div>

              {/* Completed Events Filter Toggle */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setHideCompleted((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 border active:scale-[0.98] ${
                    hideCompleted
                      ? "bg-zinc-100 text-zinc-700 border-zinc-200/90 hover:bg-zinc-200/80"
                      : "bg-indigo-50 text-indigo-700 border-indigo-200/90 hover:bg-indigo-100/80 font-semibold"
                  }`}
                  title={
                    hideCompleted
                      ? "Completed events are hidden. Click to show."
                      : "Completed events are visible. Click to hide."
                  }
                >
                  {hideCompleted ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Hide Completed</span>
                      {completedCount > 0 && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-zinc-200 text-zinc-700 tabular-nums">
                          {completedCount}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Showing Completed</span>
                      {completedCount > 0 && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-indigo-200/70 text-indigo-800 tabular-nums">
                          {completedCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Content Area: Mobile Date-Rail List or Desktop Table */}
        <div className="p-0 md:p-5">
          {filteredEvents.length === 0 ? (
            <div className="text-center py-16 p-6 rounded-xl border border-dashed border-zinc-200 bg-white m-4 md:m-0">
              <Calendar className="w-9 h-9 text-zinc-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-zinc-800">No active events found</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                {hideCompleted && completedCount > 0 ? (
                  <>
                    {completedCount} concluded {completedCount === 1 ? "event is" : "events are"} hidden from the master calendar.
                  </>
                ) : (
                  "Try adjusting your search query, status, or category filter."
                )}
              </p>
              {hideCompleted && completedCount > 0 && (
                <div className="mt-3.5 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHideCompleted(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Show completed events ({completedCount})
                  </button>
                  {onNavigateToArchive && (
                    <button
                      type="button"
                      onClick={onNavigateToArchive}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Open Event Archive
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* MOBILE FULL-SCREEN DATE-RAIL LIST (< md) */}
              <div className="md:hidden divide-y divide-zinc-100 bg-white border-y border-zinc-200/80">
                {filteredEvents.map((ev) => {
                  const eventDate = parseISO(ev.start_time);
                  return (
                    <div
                      key={ev.id}
                      className="w-full text-left px-4 py-3 hover:bg-zinc-50 transition-colors flex items-center gap-3.5 group"
                    >
                      {/* Left Date Block */}
                      <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-xl bg-zinc-100/80 border border-zinc-200/70 py-1.5 group-hover:bg-indigo-50/70 group-hover:border-indigo-200/80 transition-colors">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 group-hover:text-indigo-600 transition-colors leading-none">
                          {format(eventDate, "MMM")}
                        </span>
                        <span className="text-base font-bold text-zinc-900 group-hover:text-indigo-700 transition-colors tabular-nums leading-tight my-0.5">
                          {format(eventDate, "d")}
                        </span>
                        <span className="text-[10px] font-medium text-zinc-400 leading-none">
                          {format(eventDate, "EEE")}
                        </span>
                      </div>

                      {/* Center Event Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                          <span className="text-[11px] font-medium text-zinc-500 truncate max-w-[130px]">
                            {ev.community?.name || "Campus Community"}
                          </span>
                          <CategoryBadge category={ev.category} size="sm" showDot />
                          <span
                            className={`text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.2 rounded-md border ${
                              ev.status === "published" || ev.status === "completed"
                                ? "bg-emerald-50 border-emerald-200/80 text-emerald-800"
                                : ev.status === "pending_stage2" ||
                                  ev.status === "pending_executive" ||
                                  ev.status === "needs_reschedule" ||
                                  ev.status === "pending_report_verification"
                                ? "bg-amber-50 border-amber-200/80 text-amber-800"
                                : "bg-rose-50 border-rose-200/80 text-rose-800"
                            }`}
                          >
                            {ev.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <h4 className="text-xs font-semibold text-zinc-900 leading-snug line-clamp-1">
                          {onPreviewEvent ? (
                            <button
                              type="button"
                              onClick={() => onPreviewEvent(ev)}
                              className="text-left hover:text-indigo-600 group-hover:text-indigo-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                            >
                              {ev.title}
                            </button>
                          ) : (
                            ev.title
                          )}
                        </h4>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500">
                          <span className="inline-flex items-center gap-1 text-zinc-600 whitespace-nowrap">
                            <Clock className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span>{format(eventDate, "h:mm a")}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-zinc-500 truncate max-w-[140px]">
                            <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="shrink-0 flex items-center gap-1">
                        {onPreviewEvent && (
                          <button
                            type="button"
                            onClick={() => onPreviewEvent(ev)}
                            aria-label={`Preview ${ev.title}`}
                            className="p-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 shadow-2xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionInProgress === ev.id}
                          onClick={() => onDeleteEvent(ev.id)}
                          aria-label={`Delete ${ev.title}`}
                          className="p-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-400 hover:text-rose-600 hover:bg-rose-50 shadow-2xs cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* DESKTOP TABLE VIEW (md+) */}
              <div className="hidden md:block rounded-xl border border-zinc-200/80 bg-white overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-zinc-700">
                    <thead className="sticky top-0 z-10 bg-zinc-50/95 backdrop-blur-xs text-zinc-500 text-[11px] font-semibold tracking-wider uppercase border-b border-zinc-200 select-none">
                      <tr>
                        <th
                          scope="col"
                          aria-sort={sortField === "title" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                          className="py-2.5 px-4 hover:bg-zinc-100/70 transition-colors group/th"
                        >
                          <button
                            type="button"
                            onClick={() => handleSort("title")}
                            className="w-full flex items-center gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:text-indigo-600"
                          >
                            <span>Event Title & Category</span>
                            {renderSortIndicator("title")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={sortField === "club" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                          className="py-2.5 px-4 hover:bg-zinc-100/70 transition-colors group/th whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => handleSort("club")}
                            className="w-full flex items-center gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:text-indigo-600"
                          >
                            <span>Host Club</span>
                            {renderSortIndicator("club")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={sortField === "venue" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                          className="py-2.5 px-4 hover:bg-zinc-100/70 transition-colors group/th whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => handleSort("venue")}
                            className="w-full flex items-center gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:text-indigo-600"
                          >
                            <span>Venue</span>
                            {renderSortIndicator("venue")}
                          </button>
                        </th>
                        <th
                          scope="col"
                          aria-sort={sortField === "time" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                          className="py-2.5 px-4 hover:bg-zinc-100/70 transition-colors group/th whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => handleSort("time")}
                            className="w-full flex items-center gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:text-indigo-600"
                          >
                            <span>Date & Time</span>
                            {renderSortIndicator("time")}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5 px-4 text-center whitespace-nowrap">
                          Status
                        </th>
                        <th scope="col" className="py-2.5 px-4 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredEvents.map((ev) => {
                        const eventDate = parseISO(ev.start_time);
                        return (
                          <tr
                            key={ev.id}
                            className="hover:bg-zinc-50/80 transition-colors group"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <CategoryBadge category={ev.category} size="sm" showDot />
                                {onPreviewEvent ? (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewEvent(ev)}
                                    className="text-left font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                                  >
                                    {ev.title}
                                  </button>
                                ) : (
                                  <span className="font-semibold text-zinc-900">{ev.title}</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-zinc-600 font-medium whitespace-nowrap">
                              {ev.community?.name || "Campus Community"}
                            </td>
                            <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                                <span>{ev.venue?.name || ev.location_name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">
                              <div className="flex flex-col">
                                <span className="font-medium text-zinc-900">
                                  {format(eventDate, "MMM d, yyyy")}
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                  {format(eventDate, "h:mm a")}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                  ev.status === "published" || ev.status === "completed"
                                    ? "bg-emerald-50 border-emerald-200/80 text-emerald-800"
                                    : ev.status === "pending_stage2" ||
                                      ev.status === "pending_executive" ||
                                      ev.status === "needs_reschedule" ||
                                      ev.status === "pending_report_verification"
                                    ? "bg-amber-50 border-amber-200/80 text-amber-800"
                                    : "bg-rose-50 border-rose-200/80 text-rose-800"
                                }`}
                              >
                                {ev.status.replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1">
                                {onPreviewEvent && (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewEvent(ev)}
                                    className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-indigo-600 transition-colors shadow-2xs cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                    title="Preview Event"
                                    aria-label={`Preview ${ev.title}`}
                                  >
                                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                {ev.status === "published" && (
                                  <Link
                                    href="/"
                                    className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-zinc-900 transition-colors shadow-2xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                    title="View on Notice Board"
                                    aria-label={`View ${ev.title} on Notice Board`}
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  </Link>
                                )}
                                <button
                                  type="button"
                                  disabled={actionInProgress === ev.id}
                                  onClick={() => onDeleteEvent(ev.id)}
                                  className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-400 hover:text-rose-600 transition-colors shadow-2xs cursor-pointer disabled:opacity-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                                  title="Delete Event"
                                  aria-label={`Delete ${ev.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
