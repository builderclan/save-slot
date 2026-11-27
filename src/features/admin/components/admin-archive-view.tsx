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

  // Filter only past events (already concluded)
  const pastEvents = useMemo(() => {
    if (!nowTimestamp) {
      // During initial hydration, parse ISO dates against new Date(ev.end_time)
      return events.filter((ev) => new Date(ev.end_time).getTime() < new Date(ev.start_time).getTime() + 86400000);
    }
    return events.filter((ev) => new Date(ev.end_time).getTime() < nowTimestamp);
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

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-zinc-50/50 relative">
      <div className="flex-1 overflow-y-auto">
        {/* Sticky Header Toolbar */}
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xs flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-zinc-900 tracking-tight">Event Archive</h3>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60">
                {filteredEvents.length} concluded
              </span>
              <span className="hidden sm:inline-block text-zinc-300">•</span>
              <p className="hidden sm:block text-xs text-zinc-500">
                Historical record of completed campus events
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
                  placeholder="Search archive…"
                  aria-label="Search archived events"
                  className="w-full pl-8.5 pr-8 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus:bg-white focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-colors h-7.5"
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

          {/* Mobile Category Dropdown (< md) */}
          <div className="flex md:hidden items-center gap-1.5 pt-0.5">
            <div className="flex-1 min-w-0">
              <Select
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={categoryOptions}
                size="sm"
                aria-label="Filter archived events by category"
                triggerClassName="bg-zinc-100/90 hover:bg-zinc-200/70 text-zinc-800 text-xs font-semibold h-7.5 py-1 px-2.5 rounded-lg border-zinc-200/80"
              />
            </div>

            {(categoryFilter !== "all" || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setSearchQuery("");
                }}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap px-1 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Desktop Category Filter Strip (md+) */}
          <div className="hidden md:flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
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
        </div>

        {/* Content Area */}
        <div className="p-0 md:p-5">
          {filteredEvents.length === 0 ? (
            <div className="text-center py-16 p-6 rounded-xl border border-dashed border-zinc-200 bg-white m-4 md:m-0">
              <Archive className="w-9 h-9 text-zinc-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-zinc-800">No archived events found</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                {searchQuery || categoryFilter !== "all"
                  ? "Try adjusting your search query or category filter."
                  : "Events will appear in the archive once their scheduled end time has passed."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Mobile View (< md) */}
              <div className="md:hidden divide-y divide-zinc-100 bg-white border-y border-zinc-200">
                {filteredEvents.map((ev) => {
                  const eventDate = parseISO(ev.start_time);
                  return (
                    <div
                      key={ev.id}
                      className="w-full text-left px-4 py-3 hover:bg-zinc-50 transition-colors flex items-center gap-3.5 group"
                    >
                      {/* Left Date Block */}
                      <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-lg bg-zinc-100/80 border border-zinc-200/70 py-1.5 group-hover:bg-zinc-200/60 transition-colors">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-none">
                          {format(eventDate, "MMM")}
                        </span>
                        <span className="text-base font-bold text-zinc-700 tabular-nums leading-tight my-0.5">
                          {format(eventDate, "d")}
                        </span>
                        <span className="text-[10px] font-medium text-zinc-400 leading-none">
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
                          <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border bg-zinc-100 border-zinc-200 text-zinc-700">
                            <CheckCircle2 className="w-2.5 h-2.5 text-zinc-500" />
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
                          <span className="inline-flex items-center gap-1 text-zinc-600 whitespace-nowrap">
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
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                            title="Preview Details"
                            aria-label={`Preview ${ev.title}`}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionInProgress === ev.id}
                          onClick={() => onDeleteEvent(ev.id)}
                          className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                          title="Delete from Archive"
                          aria-label={`Delete ${ev.title} from archive`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden md:block rounded-xl border border-zinc-200/90 bg-white overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-zinc-700">
                    <thead className="sticky top-0 z-10 bg-zinc-50/95 backdrop-blur-xs text-zinc-600 text-[11px] font-semibold tracking-wide border-b border-zinc-200 select-none">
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
                            <span>Concluded On</span>
                            {renderSortIndicator("time")}
                          </button>
                        </th>
                        <th scope="col" className="py-2.5 px-4 text-center whitespace-nowrap">
                          Archive Status
                        </th>
                        <th scope="col" className="py-2.5 px-4 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredEvents.map((ev) => {
                        const startDate = parseISO(ev.start_time);
                        const endDate = parseISO(ev.end_time);
                        return (
                          <tr
                            key={ev.id}
                            className="hover:bg-zinc-50/90 transition-colors group"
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
                                  {format(startDate, "MMM d, yyyy")}
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                  {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border bg-zinc-50 border-zinc-200 text-zinc-700">
                                <CheckCircle2 className="w-3 h-3 text-zinc-400" />
                                <span>Concluded</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1">
                                {onPreviewEvent && (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewEvent(ev)}
                                    className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-indigo-600 transition-colors shadow-2xs cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                    title="View Event Details"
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
                                  title="Permanently Delete Event"
                                  aria-label={`Delete ${ev.title} from archive`}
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
