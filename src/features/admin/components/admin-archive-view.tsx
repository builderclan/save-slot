"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  Trash2,
  ExternalLink,
  Search,
  Clock,
  MapPin,
  Eye,
  X,
  Archive,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
} from "lucide-react";
import { CampusEvent, EventCategory } from "@/types/database";
import { CategoryBadge } from "@/features/events";
import { Select } from "@/components/ui/select";
import { AdminRefreshButton } from "./admin-refresh-button";

interface AdminArchiveViewProps {
  events: CampusEvent[];
  onDeleteEvent: (id: string) => void;
  onPreviewEvent?: (event: CampusEvent) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress: string | null;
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

type ArchiveSortField = "time" | "title" | "club" | "venue";
type SortDirection = "asc" | "desc";

export function AdminArchiveView({
  events,
  onDeleteEvent,
  onPreviewEvent,
  onRefresh,
  isRefreshing = false,
  actionInProgress,
}: AdminArchiveViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<ArchiveSortField>("time");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [nowTimestamp, setNowTimestamp] = useState<number>(0);

  useEffect(() => {
    setNowTimestamp(Date.now());
  }, []);

  // Filter concluded/completed events (explicitly completed or past end_time)
  const pastEvents = useMemo(() => {
    return events.filter((ev) => {
      if (ev.status === "completed") return true;
      if (!nowTimestamp || !ev.end_time) return false;
      return new Date(ev.end_time).getTime() < nowTimestamp;
    });
  }, [events, nowTimestamp]);

  const categoryOptions = useMemo(() => {
    return [
      { value: "all", label: `All Categories (${pastEvents.length})` },
      ...CATEGORIES.map((c) => ({ value: c, label: c })),
    ];
  }, [pastEvents.length]);

  const handleSort = (field: ArchiveSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  };

  const renderSortIndicator = (field: ArchiveSortField) => {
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

  const filteredEvents = useMemo(() => {
    let result = pastEvents.filter((ev) => {
      if (categoryFilter !== "all" && ev.category !== categoryFilter) return false;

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
          const timeA = new Date(a.end_time).getTime();
          const timeB = new Date(b.end_time).getTime();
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
  }, [pastEvents, categoryFilter, searchQuery, sortField, sortDirection]);

  const hasActiveFilters = categoryFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Event Archive
          </h3>
          <span
            role="status"
            aria-atomic="true"
            className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums shrink-0"
          >
            {filteredEvents.length} concluded
          </span>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

          <div className="relative flex-1 min-w-[150px] sm:w-56 lg:w-64">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              name="archiveSearch"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search archive…"
              aria-label="Search archived events"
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

          <div className="w-38 sm:w-44 shrink-0">
            <Select
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categoryOptions}
              size="sm"
              aria-label="Filter archived events by category"
              triggerClassName="bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium h-8 py-1 px-2.5 rounded-lg border-zinc-200/90"
            />
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 w-full">
        {pastEvents.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Archive className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No archived events yet</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              Events will appear in the archive once their scheduled end time has passed.
            </p>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Search className="w-8 h-8 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No matching archived events</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              No concluded events match your current search or category filter.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setSearchQuery("");
                }}
                className="mt-4 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile View (< md) */}
            <div className="md:hidden divide-y divide-zinc-100 bg-white">
              {filteredEvents.map((ev) => {
                const eventDate = parseISO(ev.start_time);
                return (
                  <div
                    key={ev.id}
                    className="w-full text-left px-4 py-3.5 active:bg-slate-100/70 transition-colors flex items-center gap-3.5 group"
                  >
                    {/* Left Date Block */}
                    <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-lg bg-zinc-100/80 border border-zinc-200/70 py-1.5 group-hover:bg-zinc-200/60 transition-colors">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-none">
                        {format(eventDate, "MMM")}
                      </span>
                      <span className="text-base font-bold text-zinc-700 tabular-nums leading-tight my-0.5">
                        {format(eventDate, "d")}
                      </span>
                      <span className="text-[10px] font-medium text-zinc-400 leading-none tabular-nums">
                        {format(eventDate, "yyyy")}
                      </span>
                    </div>

                    {/* Center Event Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                        <span className="text-[11px] font-medium text-zinc-500 truncate max-w-[130px]">
                          {ev.community?.name || "Campus Community"}
                        </span>
                        <CategoryBadge category={ev.category} size="sm" showDot />
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-zinc-100 border-zinc-200 text-zinc-700">
                          <CheckCircle2 className="w-2.5 h-2.5 text-zinc-500" aria-hidden="true" />
                          <span>Concluded</span>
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
                        <span className="inline-flex items-center gap-1 text-zinc-600 whitespace-nowrap tabular-nums">
                          <Clock className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                          <span>
                            {format(eventDate, "h:mm a")} – {format(parseISO(ev.end_time), "h:mm a")}
                          </span>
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
                          className="p-1.5 rounded-lg border border-zinc-200/90 bg-white text-zinc-500 hover:text-indigo-600 hover:bg-zinc-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          title="View Event Details"
                          aria-label={`Preview ${ev.title}`}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {(ev.status === "draft" || ev.status === "rejected") && (
                        <button
                          type="button"
                          disabled={actionInProgress === ev.id}
                          onClick={() => onDeleteEvent(ev.id)}
                          className="p-1.5 rounded-lg border border-zinc-200/90 bg-white text-zinc-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                          title="Delete Event"
                          aria-label={`Delete ${ev.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs text-zinc-700">
                <thead className="text-zinc-500 text-[11px] font-semibold tracking-wide border-b border-zinc-200/80 select-none">
                  <tr>
                    <th
                      scope="col"
                      aria-sort={sortField === "title" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                      className="w-[24%] lg:w-[26%] py-3.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 transition-colors group/th"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("title")}
                        className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                      >
                        <span>Event</span>
                        {renderSortIndicator("title")}
                      </button>
                    </th>
                    <th scope="col" className="w-24 lg:w-28 py-3.5 px-4 whitespace-nowrap">
                      Type
                    </th>
                    <th
                      scope="col"
                      aria-sort={sortField === "club" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                      className="w-[16%] py-3.5 px-4 transition-colors group/th whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("club")}
                        className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                      >
                        <span>Host Club</span>
                        {renderSortIndicator("club")}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={sortField === "venue" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                      className="w-[15%] py-3.5 px-4 transition-colors group/th whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("venue")}
                        className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                      >
                        <span>Venue</span>
                        {renderSortIndicator("venue")}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={sortField === "time" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                      className="w-36 lg:w-44 py-3.5 px-4 transition-colors group/th whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort("time")}
                        className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                      >
                        <span>Concluded On</span>
                        {renderSortIndicator("time")}
                      </button>
                    </th>
                    <th scope="col" className="w-28 lg:w-32 py-3.5 px-4 whitespace-nowrap">
                      Status
                    </th>
                    <th
                      scope="col"
                      className="w-40 py-3.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right whitespace-nowrap"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredEvents.map((ev) => {
                    const startDate = parseISO(ev.start_time);
                    const endDate = parseISO(ev.end_time);
                    return (
                      <tr key={ev.id} className="hover:bg-zinc-50/70 transition-colors group">
                        <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 min-w-0">
                          {onPreviewEvent ? (
                            <button
                              type="button"
                              onClick={() => onPreviewEvent(ev)}
                              className="block w-full text-left font-semibold text-zinc-900 text-sm truncate group-hover:text-indigo-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                            >
                              {ev.title}
                            </button>
                          ) : (
                            <span className="block font-semibold text-zinc-900 text-sm truncate">
                              {ev.title}
                            </span>
                          )}
                        </td>
                        <td className="py-4.5 px-4 whitespace-nowrap">
                          <CategoryBadge category={ev.category} size="sm" showDot />
                        </td>
                        <td className="py-4.5 px-4 text-zinc-600 font-medium min-w-0">
                          <span className="block truncate">
                            {ev.community?.name || "Campus Community"}
                          </span>
                        </td>
                        <td className="py-4.5 px-4 text-zinc-600 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                          </div>
                        </td>
                        <td className="py-4.5 px-4 text-zinc-600 whitespace-nowrap tabular-nums">
                          <div className="flex flex-col">
                            <span className="font-medium text-zinc-900">
                              {format(endDate, "MMM d, yyyy")}
                            </span>
                            <span className="text-[11px] text-zinc-400 mt-0.5">
                              {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")}
                            </span>
                          </div>
                        </td>
                        <td className="py-4.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-zinc-50 border-zinc-200 text-zinc-700">
                            <CheckCircle2 className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span>Concluded</span>
                          </span>
                        </td>
                        <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {onPreviewEvent && (
                              <button
                                type="button"
                                onClick={() => onPreviewEvent(ev)}
                                className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-500 hover:text-indigo-600 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                title="View Event Details"
                                aria-label={`Preview ${ev.title}`}
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {ev.status === "published" && (
                              <Link
                                href="/"
                                className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                title="View on Notice Board"
                                aria-label={`View ${ev.title} on Notice Board`}
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              </Link>
                            )}
                            {(ev.status === "draft" || ev.status === "rejected") && (
                              <button
                                type="button"
                                disabled={actionInProgress === ev.id}
                                onClick={() => onDeleteEvent(ev.id)}
                                className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-400 hover:text-rose-600 transition-colors cursor-pointer disabled:opacity-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                                title="Permanently Delete Event"
                                aria-label={`Delete ${ev.title} from archive`}
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
