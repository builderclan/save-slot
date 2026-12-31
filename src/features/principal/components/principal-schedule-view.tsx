"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { format, parseISO } from "date-fns";
import {
  Calendar,
  Clock,
  MapPin,
  Search,
  ChevronRight,
  X,
  Check,
  Eye,
  EyeOff,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
} from "lucide-react";
import { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events/components/category-badge";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

type ScheduleSortField = "time" | "title" | "club" | "venue";
type SortDirection = "asc" | "desc";

interface PrincipalScheduleViewProps {
  filteredApprovedEvents: CampusEvent[];
  calendarSearch: string;
  onSearchChange: (query: string) => void;
  calendarCategoryFilter: string;
  onCategoryFilterChange: (category: string) => void;
  availableCategories: string[];
  onSelectEvent: (event: CampusEvent) => void;
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

function getHostLabel(ev: CampusEvent): string {
  if (ev.community?.name) return ev.community.name;
  if (ev.department?.name) return ev.department.name;
  if (ev.origin_type === "college") return "College Event";
  return "Campus Community";
}

export function PrincipalScheduleView({
  filteredApprovedEvents,
  calendarSearch,
  onSearchChange,
  calendarCategoryFilter,
  onCategoryFilterChange,
  availableCategories,
  onSelectEvent,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: PrincipalScheduleViewProps) {
  const [internalNow, setInternalNow] = useState<number>(0);

  useEffect(() => {
    setInternalNow(Date.now());
  }, []);

  // Sorting state
  const [sortField, setSortField] = useState<ScheduleSortField>("time");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [hideCompleted, setHideCompleted] = useState<boolean>(true);

  // Auto-hide toolbar on scroll down, show on scroll up
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastScrollY = useRef(0);

  // Handle scroll detection for smooth toolbar slide up / down
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;
    const diff = currentScrollY - lastScrollY.current;

    // At the very top, always show toolbar
    if (currentScrollY <= 15) {
      setToolbarVisible(true);
      lastScrollY.current = currentScrollY;
      return;
    }

    // Scroll delta threshold to avoid jitter
    if (Math.abs(diff) > 8) {
      if (diff > 0) {
        // Scrolling down -> slide up / hide
        setToolbarVisible(false);
      } else {
        // Scrolling up -> slide down / show
        setToolbarVisible(true);
      }
      lastScrollY.current = currentScrollY;
    }
  };

  // Toggle sort direction or change column
  const handleSort = (field: ScheduleSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  // Count concluded/past events
  const completedCount = useMemo(() => {
    if (!internalNow) return 0;
    return filteredApprovedEvents.filter(
      (ev) => ev.end_time && new Date(ev.end_time).getTime() < internalNow
    ).length;
  }, [filteredApprovedEvents, internalNow]);

  // Filter completed events if hideCompleted is active
  const visibleApprovedEvents = useMemo(() => {
    if (!hideCompleted || !internalNow) return filteredApprovedEvents;
    return filteredApprovedEvents.filter((ev) => {
      if (!ev.end_time) return true;
      return new Date(ev.end_time).getTime() >= internalNow;
    });
  }, [filteredApprovedEvents, hideCompleted, internalNow]);

  // Apply Sorting
  const sortedEvents = useMemo(() => {
    return [...visibleApprovedEvents].sort((a, b) => {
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
          const venueA = a.venue?.name || "";
          const venueB = b.venue?.name || "";
          comparison = venueA.localeCompare(venueB);
          break;
        }
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [visibleApprovedEvents, sortField, sortDirection]);

  // Header Sort Icon helper
  const renderSortIndicator = (field: ScheduleSortField) => {
    if (sortField === field) {
      return sortDirection === "asc" ? (
        <ArrowUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
      ) : (
        <ArrowDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
      );
    }
    return (
      <ArrowUpDown className="w-3.5 h-3.5 text-zinc-300 opacity-0 group-hover/th:opacity-100 transition-opacity shrink-0" />
    );
  };

  const hasActiveFilters = Boolean(calendarSearch) || calendarCategoryFilter !== "all";
  const categoryOptions = useMemo(
    () =>
      availableCategories.map((cat) => ({
        value: cat,
        label: cat === "all" ? "All Categories" : cat,
      })),
    [availableCategories]
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white relative">
      {/* Scrollable Container with onScroll */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overflow-x-hidden"
      >
        {/* Sticky Single-Row Toolbar */}
        <div
          className={`sticky top-0 z-30 transition-transform duration-300 ease-out border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-10 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${
            toolbarVisible ? "translate-y-0" : "-translate-y-full"
          }`}
        >
          <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-zinc-900">
                Master Calendar
              </h3>
              <span
                role="status"
                aria-atomic="true"
                className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
              >
                {!hasActiveFilters && hideCompleted && totalCount !== null
                  ? totalCount
                  : sortedEvents.length}
              </span>
              {hasActiveFilters && (
                <span className="inline-flex items-center text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/60">
                  Filtered
                </span>
              )}
            </div>

            {/* Mobile Past Events Toggle */}
            <button
              type="button"
              onClick={() => setHideCompleted((prev) => !prev)}
              className={`sm:hidden px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 border active:scale-[0.98] ${
                hideCompleted
                  ? "bg-zinc-100 text-zinc-700 border-zinc-200/90 hover:bg-zinc-200/80"
                  : "bg-indigo-50 text-indigo-700 border-indigo-200/90 hover:bg-indigo-100/80 font-semibold"
              }`}
              aria-label={hideCompleted ? "Show completed events" : "Hide completed events"}
            >
              {hideCompleted ? (
                <EyeOff className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              )}
              <span>Past</span>
              {completedCount > 0 && (
                <span
                  className={`text-xs px-1.5 rounded-full font-semibold tabular-nums ${
                    hideCompleted
                      ? "bg-zinc-200 text-zinc-700"
                      : "bg-indigo-200/70 text-indigo-800"
                  }`}
                >
                  {completedCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto min-w-0">
            <div className="w-36 shrink-0">
              <Select
                value={calendarCategoryFilter}
                onChange={onCategoryFilterChange}
                options={categoryOptions}
                size="sm"
                aria-label="Filter calendar by category"
              />
            </div>

            {/* Search Input */}
            <div className="relative flex-1 min-w-[140px] sm:w-52 lg:flex-initial">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={calendarSearch}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search events, clubs…"
                aria-label="Search campus schedule"
                className="w-full pl-8.5 pr-8 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 placeholder:text-zinc-500 focus-visible:outline-none focus:bg-white focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-colors h-8"
              />
              {calendarSearch && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Desktop Completed Events Toggle */}
            <button
              type="button"
              onClick={() => setHideCompleted((prev) => !prev)}
              className={`hidden sm:inline-flex h-8 px-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap items-center gap-1.5 border shrink-0 active:scale-[0.98] ${
                hideCompleted
                  ? "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                  : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100/80 font-semibold"
              }`}
              title={
                hideCompleted
                  ? "Completed events are hidden. Click to show."
                  : "Completed events are visible. Click to hide."
              }
            >
              {hideCompleted ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                  <span>Hide Completed</span>
                  {completedCount > 0 && (
                    <span className="text-xs px-1.5 rounded-full font-semibold bg-zinc-100 text-zinc-600 tabular-nums">
                      {completedCount}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                  <span>Showing Completed</span>
                  {completedCount > 0 && (
                    <span className="text-xs px-1.5 rounded-full font-semibold bg-indigo-200/70 text-indigo-800 tabular-nums">
                      {completedCount}
                    </span>
                  )}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Content Area: Full-screen List on Mobile, Data Table on Desktop */}
        <div>
          {sortedEvents.length === 0 ? (
            <div className="text-center py-16 px-6">
              <Calendar className="w-9 h-9 text-zinc-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-zinc-800">No scheduled events found</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                {hideCompleted && completedCount > 0 ? (
                  <>
                    {completedCount} concluded {completedCount === 1 ? "event is" : "events are"} hidden from the master calendar.
                  </>
                ) : calendarSearch || calendarCategoryFilter !== "all" ? (
                  "Try adjusting your search query or category filter."
                ) : (
                  "No approved campus events yet."
                )}
              </p>
              {hideCompleted && completedCount > 0 && (
                <div className="mt-3.5 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setHideCompleted(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition-colors cursor-pointer active:scale-95"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Show completed events ({completedCount})
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col">
              {/* MOBILE FULL-SCREEN DATE-RAIL LIST (< md) */}
              <div className="md:hidden divide-y divide-zinc-100 bg-white">
                {sortedEvents.map((ev) => {
                  const eventDate = parseISO(ev.start_time);
                  const isEnded = Boolean(
                    internalNow && ev.end_time && new Date(ev.end_time).getTime() < internalNow
                  );
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent(ev)}
                      className="w-full text-left px-4 py-3 hover:bg-zinc-50 active:bg-zinc-100/80 transition-colors flex items-center gap-3.5 group cursor-pointer"
                    >
                      {/* Left Date Block */}
                      <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-lg bg-zinc-100/80 border border-zinc-200/70 py-1.5 group-hover:bg-indigo-50/70 group-hover:border-indigo-200/80 transition-colors">
                        <span className="text-xs font-medium uppercase text-zinc-400 group-hover:text-indigo-600 transition-colors leading-none">
                          {format(eventDate, "MMM")}
                        </span>
                        <span className="text-sm font-bold text-zinc-800 group-hover:text-indigo-700 transition-colors tabular-nums leading-tight my-0.5">
                          {format(eventDate, "d")}
                        </span>
                        <span className="text-xs font-medium text-zinc-400 leading-none">
                          {format(eventDate, "EEE")}
                        </span>
                      </div>

                      {/* Center Event Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                          <span className="text-xs font-medium text-zinc-500 truncate max-w-[140px]">
                            {getHostLabel(ev)}
                          </span>
                          <CategoryBadge category={ev.category} size="sm" showDot />
                          {isEnded && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-600 font-medium">
                              Ended
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors leading-snug line-clamp-1">
                          {ev.title}
                        </h4>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                          <span className="inline-flex items-center gap-1 text-zinc-600 whitespace-nowrap tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span>{format(eventDate, "h:mm a")}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-zinc-500 truncate max-w-[140px]">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">{ev.venue?.name || "Venue"}</span>
                          </span>
                        </div>
                      </div>

                      {/* Right Action Indicator */}
                      <div className="shrink-0 self-center pl-1 text-zinc-300 group-hover:text-zinc-500 group-hover:translate-x-0.5 transition-all">
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* DESKTOP TABLE VIEW (md+) */}
              <div className="hidden md:block bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-zinc-700 border-collapse">
                    <thead className="text-zinc-500 text-xs font-medium border-b border-zinc-200/80 select-none">
                      <tr>
                        <th
                          scope="col"
                          onClick={() => handleSort("title")}
                          className="py-3 px-4 first:pl-6 lg:first:pl-10 cursor-pointer hover:text-zinc-900 transition-colors group/th"
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Event</span>
                            {renderSortIndicator("title")}
                          </div>
                        </th>
                        <th
                          scope="col"
                          onClick={() => handleSort("club")}
                          className="py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Host</span>
                            {renderSortIndicator("club")}
                          </div>
                        </th>
                        <th
                          scope="col"
                          onClick={() => handleSort("venue")}
                          className="py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Venue</span>
                            {renderSortIndicator("venue")}
                          </div>
                        </th>
                        <th
                          scope="col"
                          onClick={() => handleSort("time")}
                          className="py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Date</span>
                            {renderSortIndicator("time")}
                          </div>
                        </th>
                        <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">
                          Status
                        </th>
                        <th scope="col" className="py-3 px-4 last:pr-6 lg:last:pr-10 text-right w-12">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {sortedEvents.map((ev) => {
                        const isEnded = Boolean(
                          internalNow && ev.end_time && new Date(ev.end_time).getTime() < internalNow
                        );
                        const hostLabel = getHostLabel(ev);
                        return (
                          <tr
                            key={ev.id}
                            onClick={() => onSelectEvent(ev)}
                            className="hover:bg-zinc-50/80 transition-colors cursor-pointer group"
                          >
                            {/* 1. Title & Category */}
                            <td className="py-4 px-4 first:pl-6 lg:first:pl-10 max-w-xs">
                              <div className="font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors truncate text-sm">
                                {ev.title}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <CategoryBadge category={ev.category} size="sm" showDot />
                              </div>
                            </td>

                            {/* 2. Host */}
                            <td className="py-4 px-4 whitespace-nowrap">
                              <span
                                className="text-sm text-zinc-700 truncate max-w-[180px] block"
                                title={hostLabel}
                              >
                                {hostLabel}
                              </span>
                            </td>

                            {/* 3. Venue */}
                            <td className="py-4 px-4 whitespace-nowrap">
                              <div className="text-zinc-800 font-medium text-sm truncate max-w-[180px]">
                                {ev.venue?.name || "Campus Venue"}
                              </div>
                              {ev.venue?.building && (
                                <div className="text-xs text-zinc-400 leading-tight mt-0.5">
                                  {ev.venue.building}
                                </div>
                              )}
                            </td>

                            {/* 4. Date & Time */}
                            <td className="py-4 px-4 whitespace-nowrap">
                              <div className="text-zinc-800 font-medium text-sm tabular-nums">
                                {format(parseISO(ev.start_time), "MMM d, yyyy")}
                              </div>
                              <div className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                                {format(parseISO(ev.start_time), "h:mm a")} –{" "}
                                {format(parseISO(ev.end_time), "h:mm a")}
                              </div>
                            </td>

                            {/* 5. Status */}
                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              {isEnded ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-600 text-xs font-medium">
                                  Ended
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-medium">
                                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                  Live
                                </span>
                              )}
                            </td>

                            {/* 6. Action Arrow */}
                            <td className="py-4 px-4 last:pr-6 lg:last:pr-10 text-right">
                              <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all inline-block" aria-hidden="true" />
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

          {(hasMore || (totalCount !== null && totalCount > 0)) && (
            <div className="px-4 sm:px-6 lg:px-10 py-3.5 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <span className="text-xs text-zinc-500 tabular-nums">
                {!hasActiveFilters && hideCompleted && totalCount !== null
                  ? `Showing ${sortedEvents.length} of ${totalCount}`
                  : `Showing ${sortedEvents.length} loaded`}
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
      </div>
    </div>
  );
}
