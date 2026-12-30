"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Search,
  Calendar,
  Archive,
  X,
  ArrowUp,
  ArrowDown,
  Loader2,
} from "lucide-react";
import { CampusEvent, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/features/admin/api";
import type { AdminEventSummary } from "../utils/event-archive";
import { AdminRefreshButton } from "./admin-refresh-button";
import { AdminEventsList } from "./admin-events-list";

export type AdminEventScope = "active" | "archive" | "all";

interface AdminEventsViewProps {
  eventSummary?: AdminEventSummary | null;
  lastDeletedEvent?: { id: string; seq: number } | null;
  onDeleteEvent: (event: CampusEvent) => void;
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

const PAGE_SIZE = 10;
const ATTENTION_PAGE_SIZE = 10;
const UPCOMING_PAGE_SIZE = 10;

type SortDirection = "asc" | "desc";

interface PageBucket {
  events: CampusEvent[];
  nextCursor: string | null;
  hasMore: boolean;
  isLoadingMore: boolean;
}

const EMPTY_BUCKET: PageBucket = {
  events: [],
  nextCursor: null,
  hasMore: false,
  isLoadingMore: false,
};

function appendUnique(prev: CampusEvent[], next: CampusEvent[]): CampusEvent[] {
  const seen = new Set(prev.map((e) => e.id));
  return [...prev, ...next.filter((e) => !seen.has(e.id))];
}

export function AdminEventsView({
  eventSummary = null,
  lastDeletedEvent = null,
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
  }, []);

  const nowTimestamp = externalNow || internalNow;

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "published" | "pending" | "rejected"
  >(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [scope, setScope] = useState<AdminEventScope>(initialScope);
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    initialScope === "archive" ? "desc" : "asc",
  );

  // Split view shows both Needs attention and Live & upcoming right away
  const isSplitActiveView = scope === "active" && statusFilter === "all";

  const [attentionBucket, setAttentionBucket] = useState<PageBucket>(EMPTY_BUCKET);
  const [upcomingBucket, setUpcomingBucket] = useState<PageBucket>(EMPTY_BUCKET);
  const [singleBucket, setSingleBucket] = useState<PageBucket>(EMPTY_BUCKET);
  const [isLoadingPage, setIsLoadingPage] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const requestIdRef = useRef(0);

  // Debounce search input so typing doesn't spam the API
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Sync URL-driven initial props
  useEffect(() => {
    setScope(initialScope);
    setSortDirection(initialScope === "archive" ? "desc" : "asc");
  }, [initialScope]);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  // Immediately drop deleted rows from local paginated buckets (zero ghost rows)
  useEffect(() => {
    if (!lastDeletedEvent) return;
    const removeById = (prev: PageBucket): PageBucket =>
      prev.events.some((ev) => ev.id === lastDeletedEvent.id)
        ? {
            ...prev,
            events: prev.events.filter((ev) => ev.id !== lastDeletedEvent.id),
          }
        : prev;
    setAttentionBucket(removeById);
    setUpcomingBucket(removeById);
    setSingleBucket(removeById);
  }, [lastDeletedEvent]);

  const fetchFirstPage = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setIsLoadingPage(true);
    setLoadError(null);
    // Clear previous query's buckets so stale rows never display under new filters or on error
    setAttentionBucket(EMPTY_BUCKET);
    setUpcomingBucket(EMPTY_BUCKET);
    setSingleBucket(EMPTY_BUCKET);
    try {
      if (isSplitActiveView) {
        const [attRes, upRes] = await Promise.all([
          adminApi.getEvents({
            scope: "active",
            group: "attention",
            category: categoryFilter,
            search: debouncedSearch || undefined,
            sortDir: sortDirection,
            limit: ATTENTION_PAGE_SIZE,
          }),
          adminApi.getEvents({
            scope: "active",
            group: "upcoming",
            category: categoryFilter,
            search: debouncedSearch || undefined,
            sortDir: sortDirection,
            limit: UPCOMING_PAGE_SIZE,
          }),
        ]);
        if (requestIdRef.current !== reqId) return;
        setAttentionBucket({
          events: attRes.events || [],
          nextCursor: attRes.nextCursor || null,
          hasMore: Boolean(attRes.hasMore),
          isLoadingMore: false,
        });
        setUpcomingBucket({
          events: upRes.events || [],
          nextCursor: upRes.nextCursor || null,
          hasMore: Boolean(upRes.hasMore),
          isLoadingMore: false,
        });
      } else {
        const res = await adminApi.getEvents({
          scope,
          status: statusFilter,
          category: categoryFilter,
          search: debouncedSearch || undefined,
          sortDir: sortDirection,
          limit: PAGE_SIZE,
        });
        if (requestIdRef.current !== reqId) return;
        setSingleBucket({
          events: res.events || [],
          nextCursor: res.nextCursor || null,
          hasMore: Boolean(res.hasMore),
          isLoadingMore: false,
        });
      }
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      setLoadError(err instanceof Error ? err.message : "Failed to load events");
    } finally {
      if (requestIdRef.current === reqId) {
        setIsLoadingPage(false);
      }
    }
  }, [
    isSplitActiveView,
    scope,
    statusFilter,
    categoryFilter,
    debouncedSearch,
    sortDirection,
  ]);

  useEffect(() => {
    void fetchFirstPage();
  }, [fetchFirstPage, reloadNonce]);

  const loadMoreBucket = async (target: "attention" | "upcoming" | "single") => {
    const current =
      target === "attention"
        ? attentionBucket
        : target === "upcoming"
          ? upcomingBucket
          : singleBucket;
    if (!current.nextCursor || current.isLoadingMore || isLoadingPage) return;

    const setBucket =
      target === "attention"
        ? setAttentionBucket
        : target === "upcoming"
          ? setUpcomingBucket
          : setSingleBucket;

    const reqId = requestIdRef.current;
    setBucket((prev) => ({ ...prev, isLoadingMore: true }));
    setLoadError(null);
    try {
      const res = await adminApi.getEvents({
        scope,
        group: target === "single" ? undefined : target,
        status: target === "single" ? statusFilter : "all",
        category: categoryFilter,
        search: debouncedSearch || undefined,
        sortDir: sortDirection,
        limit:
          target === "attention"
            ? ATTENTION_PAGE_SIZE
            : target === "upcoming"
              ? UPCOMING_PAGE_SIZE
              : PAGE_SIZE,
        cursor: current.nextCursor,
      });
      if (requestIdRef.current !== reqId) return;
      setBucket((prev) => ({
        events: appendUnique(prev.events, res.events || []),
        nextCursor: res.nextCursor || null,
        hasMore: Boolean(res.hasMore),
        isLoadingMore: false,
      }));
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      setLoadError(
        err instanceof Error ? err.message : "Failed to load more events",
      );
      setBucket((prev) => ({ ...prev, isLoadingMore: false }));
    }
  };

  const handleRefreshAll = () => {
    setReloadNonce((n) => n + 1);
    onRefresh?.();
  };

  const handleScopeChange = (nextScope: AdminEventScope) => {
    setScope(nextScope);
    setSortDirection(nextScope === "archive" ? "desc" : "asc");
  };

  const categoryOptions = useMemo(() => {
    return [
      { value: "all", label: "All Categories" },
      ...CATEGORIES.map((c) => ({ value: c, label: c })),
    ];
  }, []);

  const statusOptions = useMemo(
    () => [
      { value: "all", label: "All Status" },
      { value: "published", label: "Published" },
      { value: "pending", label: "Pending" },
      { value: "rejected", label: "Declined / Cancelled" },
    ],
    [],
  );

  const attentionEvents = attentionBucket.events;
  const upcomingEvents = upcomingBucket.events;
  const singleEvents = singleBucket.events;

  const totalLoaded = isSplitActiveView
    ? attentionEvents.length + upcomingEvents.length
    : singleEvents.length;
  const anyHasMore = isSplitActiveView
    ? attentionBucket.hasMore || upcomingBucket.hasMore
    : singleBucket.hasMore;

  const scopeTotal = useMemo(() => {
    if (!eventSummary) return null;
    if (
      statusFilter !== "all" ||
      categoryFilter !== "all" ||
      debouncedSearch !== ""
    ) {
      return null;
    }
    if (scope === "archive") return eventSummary.archived;
    if (scope === "active")
      return Math.max(0, eventSummary.total - eventSummary.archived);
    return eventSummary.total;
  }, [eventSummary, scope, statusFilter, categoryFilter, debouncedSearch]);

  const displayArchiveCount = eventSummary ? eventSummary.archived : 0;
  const displayTotalCount = eventSummary ? eventSummary.total : 0;
  const displayActiveCount = eventSummary
    ? Math.max(0, eventSummary.total - eventSummary.archived)
    : 0;

  const sortBar = (
    <div
      role="group"
      aria-label="Sort events by date"
      className="px-4 py-2 sm:px-6 border-b border-zinc-100 bg-white flex items-center gap-1.5 overflow-x-auto"
    >
      <span className="text-[11px] font-medium text-zinc-400 mr-1 shrink-0">
        Order
      </span>
      {(
        [
          { dir: "asc" as const, label: "Oldest first" },
          { dir: "desc" as const, label: "Newest first" },
        ] as const
      ).map((opt) => {
        const isActive = sortDirection === opt.dir;
        return (
          <button
            key={opt.dir}
            type="button"
            onClick={() => setSortDirection(opt.dir)}
            aria-pressed={isActive}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
              isActive
                ? "bg-zinc-100 text-zinc-900 font-semibold"
                : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
            }`}
          >
            <span>{opt.label}</span>
            {opt.dir === "asc" ? (
              <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Master Calendar
          </h3>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums shrink-0">
            {isLoadingPage
              ? "Loading…"
              : scopeTotal !== null
                ? `${totalLoaded} of ${scopeTotal}`
                : `${totalLoaded}${anyHasMore ? "+" : ""} ${totalLoaded === 1 ? "event" : "events"}`}
          </span>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 w-full lg:w-auto">
          <AdminRefreshButton
            onRefresh={handleRefreshAll}
            isRefreshing={isRefreshing || isLoadingPage}
          />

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

          <div className="w-38 sm:w-44 shrink-0">
            <Select
              value={statusFilter}
              onChange={(val) =>
                setStatusFilter(
                  val as "all" | "published" | "pending" | "rejected",
                )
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
                {
                  id: "active" as const,
                  label: eventSummary ? `Active (${displayActiveCount})` : "Active",
                },
                {
                  id: "archive" as const,
                  label:
                    eventSummary && displayArchiveCount > 0
                      ? `Archive (${displayArchiveCount})`
                      : "Archive",
                },
                {
                  id: "all" as const,
                  label: eventSummary ? `All (${displayTotalCount})` : "All",
                },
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
        {loadError && (
          <div className="mx-4 mt-3 sm:mx-6 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {isLoadingPage && totalLoaded === 0 ? (
          <div className="py-16 px-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading events…</span>
          </div>
        ) : totalLoaded === 0 && !anyHasMore ? (
          <div className="text-center py-16 px-6">
            {scope === "archive" ? (
              <>
                <Archive
                  className="w-9 h-9 text-zinc-300 mx-auto mb-2.5"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No archived events found
                </p>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                  Try clearing your search or switching back to Active events.
                </p>
              </>
            ) : (
              <>
                <Calendar
                  className="w-9 h-9 text-zinc-300 mx-auto mb-2.5"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No matching events
                </p>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                  Try adjusting your search query, category, status, or scope.
                </p>
              </>
            )}
            <div className="mt-4 flex items-center justify-center gap-2">
              {(searchQuery || statusFilter !== "all" || categoryFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setCategoryFilter("all");
                  }}
                  className="text-xs font-medium text-indigo-600 hover:underline px-3 py-1.5 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              {scope !== "all" && (
                <button
                  type="button"
                  onClick={() => handleScopeChange("all")}
                  className="text-xs font-medium text-zinc-700 hover:text-zinc-900 border border-zinc-200 rounded-lg px-3 py-1.5 bg-white hover:bg-zinc-50 cursor-pointer"
                >
                  Show All Events
                </button>
              )}
            </div>
          </div>
        ) : isSplitActiveView ? (
          <div className="bg-white pb-6">
            {sortBar}
            <div>
              {upcomingBucket.events.length === 0 && upcomingBucket.hasMore && (
                <section>
                  <div className="px-4 py-2.5 sm:px-6 bg-zinc-100/90 border-y border-zinc-200/90 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-800 truncate">
                        Live &amp; upcoming
                      </span>
                    </div>
                  </div>
                  <div className="px-4 py-3 sm:px-6 border-t border-zinc-100 bg-white flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-500">
                      More events available in this section
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void loadMoreBucket("upcoming")}
                      disabled={upcomingBucket.isLoadingMore}
                      leftIcon={
                        upcomingBucket.isLoadingMore ? (
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : undefined
                      }
                    >
                      {upcomingBucket.isLoadingMore ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                </section>
              )}
              {upcomingEvents.length > 0 && (
                <section>
                  <div className="px-4 py-2.5 sm:px-6 bg-zinc-100/90 border-y border-zinc-200/90 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-800 truncate">
                        Live &amp; upcoming
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-200/80 text-zinc-700 tabular-nums shrink-0">
                      {upcomingEvents.length}
                      {upcomingBucket.hasMore ? "+" : ""}
                    </span>
                  </div>
                  <AdminEventsList
                    events={upcomingEvents}
                    onDeleteEvent={onDeleteEvent}
                    onPreviewEvent={onPreviewEvent}
                    actionInProgress={actionInProgress}
                    nowTimestamp={nowTimestamp}
                    hideSectionHeader
                  />
                  {upcomingBucket.hasMore && (
                    <div className="px-4 py-3 sm:px-6 border-t border-zinc-100 bg-white flex items-center justify-between gap-2">
                      <span className="text-xs text-zinc-500 tabular-nums">
                        Showing {upcomingEvents.length} live &amp; upcoming
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void loadMoreBucket("upcoming")}
                        disabled={upcomingBucket.isLoadingMore}
                        leftIcon={
                          upcomingBucket.isLoadingMore ? (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : undefined
                        }
                      >
                        {upcomingBucket.isLoadingMore ? "Loading…" : "Load more"}
                      </Button>
                    </div>
                  )}
                </section>
              )}

              {attentionBucket.events.length === 0 && attentionBucket.hasMore && (
                <section>
                  <div className="px-4 py-2.5 sm:px-6 bg-amber-50/60 border-y border-amber-200/70 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 truncate">
                        Awaiting report / reschedule
                      </span>
                    </div>
                  </div>
                  <div className="px-4 py-3 sm:px-6 border-t border-zinc-100 bg-white flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-500">
                      More events available in this section
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void loadMoreBucket("attention")}
                      disabled={attentionBucket.isLoadingMore}
                      leftIcon={
                        attentionBucket.isLoadingMore ? (
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : undefined
                      }
                    >
                      {attentionBucket.isLoadingMore ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                </section>
              )}
              {attentionEvents.length > 0 && (
                <section className={upcomingEvents.length > 0 ? "mt-2" : ""}>
                  <div className="px-4 py-2.5 sm:px-6 bg-amber-50/60 border-y border-amber-200/70 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 truncate">
                        Awaiting report / reschedule
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100/80 text-amber-800 tabular-nums shrink-0">
                      {attentionEvents.length}
                      {attentionBucket.hasMore ? "+" : ""}
                    </span>
                  </div>
                  <AdminEventsList
                    events={attentionEvents}
                    onDeleteEvent={onDeleteEvent}
                    onPreviewEvent={onPreviewEvent}
                    actionInProgress={actionInProgress}
                    nowTimestamp={nowTimestamp}
                    hideSectionHeader
                  />
                  {attentionBucket.hasMore && (
                    <div className="px-4 py-3 sm:px-6 border-t border-zinc-100 bg-white flex items-center justify-between gap-2">
                      <span className="text-xs text-zinc-500 tabular-nums">
                        Showing {attentionEvents.length} awaiting follow-up
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void loadMoreBucket("attention")}
                        disabled={attentionBucket.isLoadingMore}
                        leftIcon={
                          attentionBucket.isLoadingMore ? (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : undefined
                        }
                      >
                        {attentionBucket.isLoadingMore ? "Loading…" : "Load more"}
                      </Button>
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        ) : (
          <>
            {sortBar}
            <AdminEventsList
              events={singleEvents}
              onDeleteEvent={onDeleteEvent}
              onPreviewEvent={onPreviewEvent}
              actionInProgress={actionInProgress}
              nowTimestamp={nowTimestamp}
            />

            <div className="px-4 py-4 sm:px-6 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <span className="text-xs text-zinc-500 tabular-nums">
                {scopeTotal !== null
                  ? `Showing ${singleEvents.length} of ${scopeTotal}`
                  : `Showing ${singleEvents.length} loaded`}
              </span>
              {singleBucket.hasMore && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadMoreBucket("single")}
                  disabled={singleBucket.isLoadingMore}
                  leftIcon={
                    singleBucket.isLoadingMore ? (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : undefined
                  }
                >
                  {singleBucket.isLoadingMore ? "Loading…" : "Load more"}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
