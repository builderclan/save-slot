"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { parseISO } from "date-fns";
import type {
  CampusEvent,
  Community,
  Department,
  Venue,
} from "@/types/database";
import {
  workspaceApi,
  type OverdueReportNotice,
  type WorkspaceEventCounts,
} from "@/features/events/api";

const DEFAULT_PAGE_LIMIT = 20;

function mergeById(existing: CampusEvent[], incoming: CampusEvent[]): CampusEvent[] {
  const indexById = new Map<string, number>();
  const merged = [...existing];
  for (let i = 0; i < merged.length; i += 1) {
    indexById.set(merged[i].id, i);
  }
  for (const item of incoming) {
    const existingIdx = indexById.get(item.id);
    if (existingIdx !== undefined) {
      merged[existingIdx] = item;
    } else {
      indexById.set(item.id, merged.length);
      merged.push(item);
    }
  }
  return merged;
}
import { venuesApi } from "@/features/venues/api";
import { useAuth, type AuthUser } from "@/context/auth-context";

export type LeadStatusFilter =
  | "all"
  | "action"
  | "pending"
  | "published"
  | "draft"
  | "completed"
  | "cancelled";

export type LeadSortOption =
  | "priority"
  | "date-desc"
  | "date-asc"
  | "created-desc"
  | "title-asc";

export type LeadEventGroup = "action" | "active" | "past";

export function isReportDue(
  event: Pick<CampusEvent, "status" | "report" | "end_time">,
  now: number = Date.now(),
): boolean {
  if (event.status !== "published" || event.report) return false;
  return parseISO(event.end_time).getTime() <= now;
}

export function isActionRequired(
  event: Pick<CampusEvent, "status" | "report" | "end_time">,
  now: number = Date.now(),
): boolean {
  return (
    event.status === "rejected" ||
    event.status === "needs_reschedule" ||
    isReportDue(event, now)
  );
}

export function getEventGroup(
  event: Pick<CampusEvent, "status" | "report" | "end_time">,
  now: number = Date.now(),
): LeadEventGroup {
  if (isActionRequired(event, now)) return "action";
  if (
    event.status === "completed" ||
    event.status === "cancelled" ||
    (event.status === "published" && parseISO(event.end_time).getTime() <= now)
  ) {
    return "past";
  }
  return "active";
}

export function matchesStatusFilter(
  event: Pick<CampusEvent, "status" | "report" | "end_time">,
  filter: LeadStatusFilter,
  now: number = Date.now(),
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "action":
      return isActionRequired(event, now);
    case "pending":
      return (
        event.status === "pending_stage2" ||
        event.status === "pending_executive" ||
        event.status === "pending_report_verification"
      );
    case "published":
      return event.status === "published" && !isReportDue(event, now);
    case "draft":
      return event.status === "draft";
    case "completed":
      return event.status === "completed";
    case "cancelled":
      return event.status === "cancelled";
    default:
      return true;
  }
}

export function compareEventsBySort(
  a: CampusEvent,
  b: CampusEvent,
  sortBy: LeadSortOption,
  now: number = Date.now(),
): number {
  const startA = new Date(a.start_time).getTime();
  const startB = new Date(b.start_time).getTime();
  const createdA = new Date(a.created_at || a.start_time).getTime();
  const createdB = new Date(b.created_at || b.start_time).getTime();

  switch (sortBy) {
    case "priority": {
      const groupRank: Record<LeadEventGroup, number> = {
        action: 0,
        active: 1,
        past: 2,
      };
      const ga = getEventGroup(a, now);
      const gb = getEventGroup(b, now);
      if (groupRank[ga] !== groupRank[gb]) {
        return groupRank[ga] - groupRank[gb];
      }
      if (ga === "active") {
        // Upcoming & in-review: soonest first so imminent events sit at top
        return startA - startB || createdB - createdA;
      }
      return startB - startA || createdB - createdA;
    }
    case "date-desc":
      return startB - startA || createdB - createdA;
    case "date-asc":
      return startA - startB || createdA - createdB;
    case "created-desc":
      return createdB - createdA || startB - startA;
    case "title-asc":
      return a.title.localeCompare(b.title);
    default:
      return startB - startA || createdB - createdA;
  }
}

const parseStatusParam = (s: string | null): LeadStatusFilter => {
  if (s === "rejected") return "action"; // Backwards-compatible bookmark support
  if (
    s === "all" ||
    s === "action" ||
    s === "pending" ||
    s === "published" ||
    s === "draft" ||
    s === "completed" ||
    s === "cancelled"
  ) {
    return s;
  }
  return "all";
};

const isValidSort = (s: string | null): s is LeadSortOption =>
  s === "priority" ||
  s === "date-desc" ||
  s === "date-asc" ||
  s === "created-desc" ||
  s === "title-asc";

export interface ActionNotice {
  type: "success" | "error";
  message: string;
}

/**
 * Scopes workspace events to the active community tab when a lead manages multiple communities.
 * Non-community events (department or standalone) remain visible without leaking other clubs' events.
 */
export function filterWorkspaceCommunityEvents(
  events: CampusEvent[],
  user: Pick<AuthUser, "id" | "departmentId" | "leadCommunities"> | null,
  assignedCommunity: { id: string } | null,
): CampusEvent[] {
  if (!user) return events;
  if (
    user.leadCommunities &&
    user.leadCommunities.length > 1 &&
    assignedCommunity
  ) {
    return events.filter((e) => {
      if (e.community_id) {
        return e.community_id === assignedCommunity.id;
      }
      return (
        (e.origin_type === "department" &&
          e.department_id === user.departmentId) ||
        e.created_by === user.id
      );
    });
  }
  return events;
}

export function useLeadWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [overdueReports, setOverdueReports] = useState<OverdueReportNotice[]>(
    [],
  );
  const [counts, setCounts] = useState<WorkspaceEventCounts | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [allCommunities, setAllCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [standaloneDetailEvent, setStandaloneDetailEvent] =
    useState<CampusEvent | null>(null);
  const detailReqSeqRef = useRef(0);
  const reqSeqRef = useRef(0);
  const inFlightAppendSeqRef = useRef<number | null>(null);
  const committedPaginationRef = useRef<{
    nextCursor: string | null;
    hasMore: boolean;
  }>({ nextCursor: null, hasMore: false });
  const eventsLoadedOnceRef = useRef(false);
  const filtersMountedRef = useRef(false);
  const nextCursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  useEffect(() => {
    nextCursorRef.current = nextCursor;
    hasMoreRef.current = hasMore;
  }, [nextCursor, hasMore]);

  const initialClubParam = searchParams.get("club");
  const initialStatusParam = searchParams.get("status");
  const initialCategoryParam = searchParams.get("category");
  const initialSearchParam = searchParams.get("q");
  const initialSortParam = searchParams.get("sort");
  const detailEventId = searchParams.get("event");

  const [selectedCommunityId, setSelectedCommunityIdState] = useState<
    string | null
  >(initialClubParam);

  const [statusFilter, setStatusFilter] = useState<LeadStatusFilter>(
    parseStatusParam(initialStatusParam),
  );
  const [categoryFilter, setCategoryFilterState] = useState<string>(
    initialCategoryParam || "all",
  );
  const [searchQuery, setSearchQueryState] = useState(initialSearchParam || "");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(
    (initialSearchParam || "").trim(),
  );
  const searchRevRef = useRef(0);
  const [sortBy, setSortByState] = useState<LeadSortOption>(
    isValidSort(initialSortParam) ? initialSortParam : "priority",
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [isProposeOpen, setIsProposeOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [selectedRejectedEvent, setSelectedRejectedEvent] =
    useState<CampusEvent | null>(null);
  const [withdrawingEvent, setWithdrawingEvent] = useState<CampusEvent | null>(
    null,
  );
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [cancellingEvent, setCancellingEvent] = useState<CampusEvent | null>(
    null,
  );
  const [isCancelling, setIsCancelling] = useState(false);

  const [actionNotice, setActionNotice] = useState<ActionNotice | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingParamsRef = useRef<URLSearchParams | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const canAccessWorkspace = Boolean(
    user &&
    (user.isLead ||
      user.isStaff ||
      user.isFic ||
      user.isHod ||
      user.isActingHod ||
      user.isPrincipal ||
      user.isVicePrincipal ||
      (user.teamDepartments?.length ?? 0) > 0),
  );

  const showNotice = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      setActionNotice({ message, type });
      noticeTimerRef.current = setTimeout(() => {
        setActionNotice(null);
        noticeTimerRef.current = null;
      }, 4500);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    pendingParamsRef.current = new URLSearchParams(searchParams.toString());
  }, [searchParams]);

  // Advance `now` when the next unreported published event finishes so Report due updates live
  const loadEventsRef = useRef<() => Promise<boolean>>(async () => false);
  useEffect(() => {
    const currentTime = Date.now();
    const nextEnd = events
      .filter((e) => e.status === "published" && !e.report)
      .map((e) => parseISO(e.end_time).getTime())
      .filter((ts) => ts > currentTime)
      .sort((a, b) => a - b)[0];

    if (nextEnd === undefined) return;
    const MAX_TIMEOUT = 2_147_483_647;
    const delay = Math.min(Math.max(1000, nextEnd - currentTime + 250), MAX_TIMEOUT);
    const timer = setTimeout(() => {
      setNow(Date.now());
      void loadEventsRef.current();
    }, delay);
    return () => clearTimeout(timer);
  }, [events, now]);

  const updateUrlParams = useCallback(
    (
      updates: Record<string, string | null>,
      mode: "push" | "replace" = "replace",
    ) => {
      const base =
        pendingParamsRef.current ??
        new URLSearchParams(searchParams.toString());
      const params = new URLSearchParams(base.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (!value) {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      }
      pendingParamsRef.current = params;
      const qs = params.toString();
      const target = qs ? `/lead?${qs}` : "/lead";
      if (mode === "push") {
        router.push(target, { scroll: false });
      } else {
        router.replace(target, { scroll: false });
      }
    },
    [router, searchParams],
  );

  useEffect(() => {
    if (!authLoading && (!user || !canAccessWorkspace)) {
      router.push("/login?error=lead_required");
    }
  }, [user, authLoading, canAccessWorkspace, router]);

  useEffect(() => {
    if (user?.leadCommunities && user.leadCommunities.length > 0) {
      setSelectedCommunityIdState((prev) => {
        if (prev && user.leadCommunities.some((c) => c.id === prev)) {
          return prev;
        }
        return user.leadCommunities[0].id;
      });
    }
  }, [user?.leadCommunities]);

  const setSelectedCommunityId = useCallback(
    (clubId: string | null) => {
      setSelectedCommunityIdState(clubId);
      updateUrlParams({ club: clubId, event: null });
    },
    [setSelectedCommunityIdState, updateUrlParams],
  );

  const handleStatusFilterChange = useCallback(
    (newStatus: LeadStatusFilter) => {
      setStatusFilter(newStatus);
      updateUrlParams({
        status: newStatus === "all" ? null : newStatus,
        event: null,
      });
    },
    [setStatusFilter, updateUrlParams],
  );

  const handleOpenEventDetail = useCallback(
    (ev: CampusEvent) => {
      updateUrlParams({ event: ev.id }, "push");
    },
    [updateUrlParams],
  );

  const handleCloseEventDetail = useCallback(() => {
    updateUrlParams({ event: null });
  }, [updateUrlParams]);

  const setCategoryFilter = useCallback(
    (category: string) => {
      setCategoryFilterState(category);
      updateUrlParams({ category: category === "all" ? null : category });
    },
    [setCategoryFilterState, updateUrlParams],
  );

  const setSearchQuery = useCallback(
    (query: string) => {
      searchRevRef.current += 1;
      setSearchQueryState(query);
      updateUrlParams({ q: query.trim() ? query : null });
    },
    [setSearchQueryState, updateUrlParams],
  );

  const setSortBy = useCallback(
    (sort: LeadSortOption) => {
      setSortByState(sort);
      updateUrlParams({ sort: sort === "priority" ? null : sort });
    },
    [setSortByState, updateUrlParams],
  );

  const activeQueryRef = useRef({
    status: statusFilter,
    category: categoryFilter,
    search: debouncedSearchQuery,
    communityId:
      user?.leadCommunities && user.leadCommunities.length > 1
        ? selectedCommunityId || user.leadCommunities[0]?.id || undefined
        : undefined,
    sort: sortBy,
  });
  useEffect(() => {
    activeQueryRef.current = {
      status: statusFilter,
      category: categoryFilter,
      search: debouncedSearchQuery,
      communityId:
        user?.leadCommunities && user.leadCommunities.length > 1
          ? selectedCommunityId || user.leadCommunities[0]?.id || undefined
          : undefined,
      sort: sortBy,
    };
  }, [
    statusFilter,
    categoryFilter,
    debouncedSearchQuery,
    selectedCommunityId,
    sortBy,
    user?.leadCommunities,
  ]);

  const fetchEventsPage = useCallback(
    async (opts: { append?: boolean; preserveCursorOnError?: boolean } = {}): Promise<boolean> => {
      const append = Boolean(opts.append);
      const preserveCursorOnError = Boolean(opts.preserveCursorOnError);
      if (append && inFlightAppendSeqRef.current !== null) return false;
      if (append && (!hasMoreRef.current || !nextCursorRef.current)) return false;

      const reqSeq = ++reqSeqRef.current;
      const query = activeQueryRef.current;
      const cursorToUse = append ? nextCursorRef.current : undefined;
      const committed = committedPaginationRef.current;

      if (append) {
        inFlightAppendSeqRef.current = reqSeq;
        setIsLoadingMore(true);
      } else {
        inFlightAppendSeqRef.current = null;
        setNextCursor(null);
        setHasMore(false);
        setIsLoadingMore(false);
      }

      try {
        const data = await workspaceApi.getEvents({
          limit: DEFAULT_PAGE_LIMIT,
          status: query.status,
          category: query.category !== "all" ? query.category : undefined,
          search: query.search || undefined,
          communityId: query.communityId,
          sort: query.sort,
          cursor: cursorToUse,
        });
        if (reqSeq !== reqSeqRef.current) return false;
        const nextCur = data.nextCursor ?? null;
        const nextHasMore = Boolean(data.hasMore);
        committedPaginationRef.current = {
          nextCursor: nextCur,
          hasMore: nextHasMore,
        };
        eventsLoadedOnceRef.current = true;
        setEvents((prev) =>
          append ? mergeById(prev, data.events || []) : data.events || [],
        );
        setOverdueReports(data.overdueReports || []);
        setNextCursor(nextCur);
        setHasMore(nextHasMore);
        if (data.counts) {
          setCounts(data.counts);
        }
        setNow(Date.now());
        return true;
      } catch (err: unknown) {
        if (reqSeq !== reqSeqRef.current) return false;
        if (!append && preserveCursorOnError) {
          setNextCursor(committed.nextCursor);
          setHasMore(committed.hasMore);
        }
        console.error("[Workspace] Failed to load events:", err);
        const msg =
          err instanceof Error ? err.message : "Failed to load event proposals";
        showNotice(msg, "error");
        return false;
      } finally {
        if (append) {
          if (inFlightAppendSeqRef.current === reqSeq) {
            inFlightAppendSeqRef.current = null;
          }
          if (reqSeq === reqSeqRef.current) {
            setIsLoadingMore(false);
          }
        }
      }
    },
    [showNotice],
  );

  const loadEvents = useCallback(async (): Promise<boolean> => {
    return fetchEventsPage({ append: false, preserveCursorOnError: true });
  }, [fetchEventsPage]);

  useEffect(() => {
    loadEventsRef.current = loadEvents;
  }, [loadEvents]);

  const loadMore = useCallback(async () => {
    await fetchEventsPage({ append: true });
  }, [fetchEventsPage]);

  const loadReferenceData = useCallback(async () => {
    const [venuesResult, deptsResult, commsResult] = await Promise.allSettled([
      venuesApi.getVenues(),
      workspaceApi.getDepartments(),
      workspaceApi.getCommunities(),
    ]);

    const failedSlices: string[] = [];

    if (venuesResult.status === "fulfilled") {
      setVenues(venuesResult.value.venues || []);
    } else {
      console.error("[Workspace] Failed to load venues:", venuesResult.reason);
      failedSlices.push("venues");
    }

    if (deptsResult.status === "fulfilled") {
      setDepartments(deptsResult.value.departments || []);
    } else {
      console.error(
        "[Workspace] Failed to load departments:",
        deptsResult.reason,
      );
      failedSlices.push("departments");
    }

    if (commsResult.status === "fulfilled") {
      setAllCommunities(commsResult.value.communities || []);
    } else {
      console.error(
        "[Workspace] Failed to load communities:",
        commsResult.reason,
      );
      failedSlices.push("communities");
    }

    if (failedSlices.length > 0) {
      showNotice(
        `Could not load ${failedSlices.join(", ")}. Some options may be unavailable.`,
        "error",
      );
    }
  }, [showNotice]);

  useEffect(() => {
    if (authLoading || !canAccessWorkspace) return;
    Promise.allSettled([loadEvents(), loadReferenceData()]).finally(() => {
      setLoading(false);
    });
  }, [authLoading, canAccessWorkspace, loadEvents, loadReferenceData]);

  useEffect(() => {
    if (authLoading || !canAccessWorkspace) return;
    if (!filtersMountedRef.current) {
      filtersMountedRef.current = true;
      return;
    }
    void fetchEventsPage({ append: false });
  }, [
    authLoading,
    canAccessWorkspace,
    statusFilter,
    categoryFilter,
    debouncedSearchQuery,
    selectedCommunityId,
    sortBy,
    fetchEventsPage,
  ]);

  useEffect(() => {
    if (!detailEventId) {
      setStandaloneDetailEvent(null);
      return;
    }
    if (authLoading || !canAccessWorkspace) return;
    const reqSeq = ++detailReqSeqRef.current;
    let cancelled = false;
    workspaceApi
      .getEvent(detailEventId)
      .then((res) => {
        if (!cancelled && detailReqSeqRef.current === reqSeq && res?.event) {
          setStandaloneDetailEvent(res.event);
        }
      })
      .catch(() => {
        if (!cancelled && detailReqSeqRef.current === reqSeq) {
          setStandaloneDetailEvent((prev) =>
            prev?.id === detailEventId ? prev : null,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [detailEventId, authLoading, canAccessWorkspace]);

  const handleConfirmWithdraw = async () => {
    if (!withdrawingEvent) return;
    try {
      setIsWithdrawing(true);
      await workspaceApi.withdraw(withdrawingEvent.id);
      setEvents((prev) => prev.filter((e) => e.id !== withdrawingEvent.id));
      void loadEvents();
      showNotice(`Successfully withdrew proposal "${withdrawingEvent.title}"`);
      setWithdrawingEvent(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Withdrawal failed";
      showNotice(msg, "error");
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleConfirmCancel = async (reason: string) => {
    if (!cancellingEvent) return;
    try {
      setIsCancelling(true);
      const res = await workspaceApi.cancel(cancellingEvent.id, reason);
      setEvents((prev) =>
        prev.map((e) => (e.id === cancellingEvent.id ? res.event : e)),
      );
      void loadEvents();
      showNotice(
        `Cancelled "${cancellingEvent.title}" and released venue slot.`,
      );
      setCancellingEvent(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Cancellation failed";
      showNotice(msg, "error");
    } finally {
      setIsCancelling(false);
    }
  };

  const handleSubmitDraft = async (event: CampusEvent) => {
    try {
      await workspaceApi.submit(event.id);
      const refreshed = await loadEvents();
      if (refreshed) {
        showNotice(`Submitted "${event.title}" for Stage 2 review.`);
      } else {
        showNotice(
          `Submitted "${event.title}" for Stage 2 review, but workspace refresh failed.`,
          "error",
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Submission failed";
      showNotice(msg, "error");
    }
  };

  const assignedCommunity = useMemo(() => {
    if (!user || !user.leadCommunities || user.leadCommunities.length === 0)
      return null;
    return (
      user.leadCommunities.find((c) => c.id === selectedCommunityId) ||
      user.leadCommunities[0] ||
      null
    );
  }, [user, selectedCommunityId]);

  const assignedDepartment = useMemo(() => {
    const deptId =
      user?.teamDepartments?.[0]?.id ||
      user?.hodDepartments?.[0]?.id ||
      (user?.isStaff ? user?.departmentId : null);
    if (!deptId) return null;
    return departments.find((d) => d.id === deptId) || null;
  }, [user, departments]);

  const communityEvents = useMemo(
    () => filterWorkspaceCommunityEvents(events, user, assignedCommunity),
    [events, user, assignedCommunity],
  );

  const filteredEvents = useMemo(() => {
    let result = communityEvents.filter((e) =>
      matchesStatusFilter(e, statusFilter, now),
    );

    if (categoryFilter !== "all") {
      result = result.filter((e) => e.category === categoryFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.location_name.toLowerCase().includes(q) ||
          (e.venue?.name && e.venue.name.toLowerCase().includes(q)) ||
          (e.reference_number &&
            e.reference_number.toLowerCase().includes(q)) ||
          e.description.toLowerCase().includes(q),
      );
    }

    result.sort((a, b) => compareEventsBySort(a, b, sortBy, now));

    return result;
  }, [communityEvents, statusFilter, categoryFilter, searchQuery, sortBy, now]);

  const hasActiveFilters =
    statusFilter !== "all" ||
    categoryFilter !== "all" ||
    searchQuery.trim() !== "";

  const resetFilters = useCallback(() => {
    setStatusFilter("all");
    setCategoryFilterState("all");
    setSearchQueryState("");
    setSortByState("priority");
    updateUrlParams({
      status: null,
      category: null,
      q: null,
      sort: null,
    });
  }, [
    setStatusFilter,
    setCategoryFilterState,
    setSearchQueryState,
    setSortByState,
    updateUrlParams,
  ]);

  return {
    user,
    now,
    events,
    overdueReports,
    standaloneDetailEvent,
    counts,
    hasMore,
    isLoadingMore,
    loadMore,
    venues,
    departments,
    allCommunities,
    loading,
    detailEventId,
    selectedCommunityId,
    setSelectedCommunityId,
    statusFilter,
    categoryFilter,
    setCategoryFilter,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    isProposeOpen,
    setIsProposeOpen,
    editingEvent,
    setEditingEvent,
    selectedRejectedEvent,
    setSelectedRejectedEvent,
    withdrawingEvent,
    setWithdrawingEvent,
    isWithdrawing,
    cancellingEvent,
    setCancellingEvent,
    isCancelling,
    actionNotice,
    setActionNotice,
    showNotice,
    handleStatusFilterChange,
    handleOpenEventDetail,
    handleCloseEventDetail,
    handleConfirmWithdraw,
    handleConfirmCancel,
    handleSubmitDraft,
    loadEvents,
    assignedCommunity,
    assignedDepartment,
    communityEvents,
    filteredEvents,
    hasActiveFilters,
    resetFilters,
  };
}
