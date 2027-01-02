"use client";

import { useEffect, useState, useCallback, useMemo, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  CampusEvent,
  Community,
  ConflictCheckResult,
  Department,
  UserProfile,
  Venue,
} from "@/types/database";
import { legacyAudienceToSelection } from "@/lib/conflicts/audience";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";
import {
  PrincipalNavSidebar,
  PrincipalDeskTab,
} from "./principal-nav-sidebar";
import { PrincipalInboxView } from "./principal-inbox-view";
import { DEFAULT_REJECTION_PRESETS } from "./principal-rejection-modal";
import { NotificationBanner, type NotificationType } from "@/components/ui/notification-banner";
import { Modal } from "@/components/ui/modal";

const InternalEventDetailView = dynamic(
  () =>
    import("@/features/events/components/internal-event-detail-view").then(
      (m) => m.InternalEventDetailView
    )
);
const PrincipalScheduleView = dynamic(
  () => import("./principal-schedule-view").then((m) => m.PrincipalScheduleView)
);
const PrincipalHistoryView = dynamic(
  () => import("./principal-history-view").then((m) => m.PrincipalHistoryView)
);
const PrincipalGovernanceView = dynamic(
  () => import("./principal-governance-view").then((m) => m.PrincipalGovernanceView)
);
const PrincipalReportsView = dynamic(
  () => import("./principal-reports-view").then((m) => m.PrincipalReportsView)
);
const PrincipalCollegeEventModal = dynamic(
  () => import("./principal-college-event-modal").then((m) => m.PrincipalCollegeEventModal),
  { ssr: false }
);
const PrincipalRejectionModal = dynamic(
  () => import("./principal-rejection-modal").then((m) => m.PrincipalRejectionModal),
  { ssr: false }
);
import { formatDisplayName } from "@/lib/utils";
import PrincipalLoading from "@/app/principal/loading";
import { principalApi, type PrincipalSummaryResponse } from "../api";
import { conflictsApi } from "@/features/conflicts/api";
import { ApiException } from "@/lib/api-client";
import { mergeById } from "@/lib/collections";
import { isValidUuid } from "@/lib/validations";
import { usePendingSearchParams } from "@/hooks/use-pending-search-params";

type PagedViewKey = "inbox" | "reports" | "schedule" | "history";

interface PagedViewState {
  events: CampusEvent[];
  nextCursor: string | null;
  hasMore: boolean;
  loaded: boolean;
  isLoadingMore: boolean;
}

const DEFAULT_PAGE_LIMIT = 20;

const INITIAL_PAGED_VIEW: PagedViewState = {
  events: [],
  nextCursor: null,
  hasMore: false,
  loaded: false,
  isLoadingMore: false,
};

function tabToPagedView(tab: PrincipalDeskTab): PagedViewKey | null {
  if (tab === "inbox") return "inbox";
  if (tab === "reports") return "reports";
  if (tab === "master-schedule") return "schedule";
  if (tab === "history") return "history";
  return null;
}

interface PagedListState<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  loaded: boolean;
  isLoadingMore: boolean;
}

const INITIAL_DEPT_PAGE: PagedListState<Department> = {
  items: [],
  nextCursor: null,
  hasMore: false,
  loaded: false,
  isLoadingMore: false,
};

const INITIAL_COMM_PAGE: PagedListState<Community> = {
  items: [],
  nextCursor: null,
  hasMore: false,
  loaded: false,
  isLoadingMore: false,
};

const VALID_TABS: PrincipalDeskTab[] = [
  "inbox",
  "master-schedule",
  "reports",
  "history",
  "departments",
  "communities",
];

function isValidPrincipalTab(tab: string | null): tab is PrincipalDeskTab {
  return tab !== null && VALID_TABS.includes(tab as PrincipalDeskTab);
}

export interface PrincipalUserSession {
  id?: string;
  email?: string;
  fullName?: string;
  role?: string;
  isAdmin?: boolean;
  isPrincipal?: boolean;
  isVicePrincipal?: boolean;
}

export interface PrincipalClientDeskProps {
  initialEvents: CampusEvent[];
  initialDepartments?: Department[];
  initialCommunities?: Community[];
  initialVenues?: Venue[];
  initialStaffUsers?: UserProfile[];
  hasInitialQueueData?: boolean;
  campusTimezone?: string;
  leadTimeEnabled?: boolean;
  leadTimeDays?: number;
  user?: PrincipalUserSession | null;
}

function PrincipalClientDeskInner({
  initialEvents,
  initialDepartments = [],
  initialCommunities = [],
  initialVenues = [],
  initialStaffUsers = [],
  hasInitialQueueData = false,
  campusTimezone,
  leadTimeEnabled = true,
  leadTimeDays = DEFAULT_LEAD_TIME_DAYS,
  user,
}: PrincipalClientDeskProps) {
  const router = useRouter();
  const { searchParams, updateUrlParams } = usePendingSearchParams("/principal");

  // Mobile split view state
  const [mobileDetailView, setMobileDetailView] = useState(false);

  // Tab synchronization via URL query parameters
  const tabParam = searchParams.get("tab");
  const resolvedTab =
    tabParam === "governance"
      ? "departments"
      : tabParam === "calendar"
      ? "master-schedule"
      : tabParam;
  const activeTab: PrincipalDeskTab = isValidPrincipalTab(resolvedTab) ? resolvedTab : "inbox";
  const detailEventId = searchParams.get("event");

  const handleTabChange = useCallback(
    (tab: PrincipalDeskTab) => {
      updateUrlParams(
        {
          event: null,
          tab: tab === "inbox" ? null : tab,
        },
        "replace"
      );
      setMobileDetailView(false);
    },
    [updateUrlParams]
  );

  const handleOpenEventDetail = useCallback(
    (ev: CampusEvent) => {
      updateUrlParams({ event: ev.id }, "push");
    },
    [updateUrlParams]
  );

  const handleCloseEventDetail = useCallback(() => {
    updateUrlParams({ event: null }, "replace");
  }, [updateUrlParams]);

  const [events, setEvents] = useState<CampusEvent[]>(initialEvents);
  const [departments, setDepartments] = useState<Department[]>(initialDepartments);
  const [communities, setCommunities] = useState<Community[]>(initialCommunities);
  const [venues, setVenues] = useState<Venue[]>(initialVenues);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>(initialStaffUsers);
  const [summary, setSummary] = useState<PrincipalSummaryResponse | null>(null);
  const [pagedViews, setPagedViews] = useState<Record<PagedViewKey, PagedViewState>>({
    inbox: INITIAL_PAGED_VIEW,
    reports: INITIAL_PAGED_VIEW,
    schedule: INITIAL_PAGED_VIEW,
    history: INITIAL_PAGED_VIEW,
  });
  const pagedViewsRef = useRef(pagedViews);
  useEffect(() => {
    pagedViewsRef.current = pagedViews;
  }, [pagedViews]);
  const viewReqSeqRef = useRef<Record<PagedViewKey, number>>({
    inbox: 0,
    reports: 0,
    schedule: 0,
    history: 0,
  });
  const inFlightAppendViewsRef = useRef<Set<PagedViewKey>>(new Set());
  const [pagedDepts, setPagedDepts] = useState<PagedListState<Department>>(INITIAL_DEPT_PAGE);
  const [pagedComms, setPagedComms] = useState<PagedListState<Community>>(INITIAL_COMM_PAGE);
  const pagedDeptsRef = useRef(pagedDepts);
  const pagedCommsRef = useRef(pagedComms);
  useEffect(() => {
    pagedDeptsRef.current = pagedDepts;
  }, [pagedDepts]);
  useEffect(() => {
    pagedCommsRef.current = pagedComms;
  }, [pagedComms]);
  const dirReqSeqRef = useRef<Record<"departments" | "communities", number>>({
    departments: 0,
    communities: 0,
  });
  const inFlightAppendDirRef = useRef<Set<"departments" | "communities">>(new Set());
  const mutationVersionRef = useRef(0);

  const showToastRef = useRef<(message: string, type?: NotificationType) => void>(
    () => {},
  );

  const loadSummary = useCallback(async () => {
    const capturedVersion = mutationVersionRef.current;
    try {
      const data = await principalApi.getSummary();
      if (mutationVersionRef.current === capturedVersion) {
        setSummary(data);
      }
    } catch {
      // Keep fallback window counts silently when summary fetch fails
    }
  }, []);

  // Search & Filter states for Calendar & History tabs (hoisted so server-side pagination can use them)
  const [calendarSearch, setCalendarSearch] = useState("");
  const [calendarCategoryFilter, setCalendarCategoryFilter] = useState("all");
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState<"all" | "published" | "rejected">("all");
  const [historyReviewerFilter, setHistoryReviewerFilter] = useState("all");
  const [debouncedCalendarSearch, setDebouncedCalendarSearch] = useState("");
  const [debouncedHistorySearch, setDebouncedHistorySearch] = useState("");
  const scheduleFiltersMountedRef = useRef(false);
  const historyFiltersMountedRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCalendarSearch(calendarSearch.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [calendarSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedHistorySearch(historySearch.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [historySearch]);

  const activeFiltersRef = useRef({
    calendarSearch: "",
    calendarCategoryFilter: "all",
    historySearch: "",
    historyStatusFilter: "all" as "all" | "published" | "rejected",
    historyReviewerFilter: "all",
  });
  useEffect(() => {
    activeFiltersRef.current = {
      calendarSearch: debouncedCalendarSearch,
      calendarCategoryFilter,
      historySearch: debouncedHistorySearch,
      historyStatusFilter,
      historyReviewerFilter,
    };
  }, [
    debouncedCalendarSearch,
    calendarCategoryFilter,
    debouncedHistorySearch,
    historyStatusFilter,
    historyReviewerFilter,
  ]);

  const fetchPagedView = useCallback(
    async (view: PagedViewKey, opts: { append?: boolean } = {}) => {
      const append = Boolean(opts.append);
      if (append && inFlightAppendViewsRef.current.has(view)) return;

      const current = pagedViewsRef.current[view];
      if (append && (!current.hasMore || !current.nextCursor)) return;

      const filters = activeFiltersRef.current;
      const reqSeq = ++viewReqSeqRef.current[view];
      if (append) {
        inFlightAppendViewsRef.current.add(view);
        setPagedViews((prev) => ({
          ...prev,
          [view]: { ...prev[view], isLoadingMore: true },
        }));
      } else {
        setPagedViews((prev) => ({
          ...prev,
          [view]: { ...prev[view], nextCursor: null, hasMore: false, isLoadingMore: false },
        }));
      }

      try {
        const data = await principalApi.getEvents({
          view,
          category:
            view === "schedule" && filters.calendarCategoryFilter !== "all"
              ? filters.calendarCategoryFilter
              : undefined,
          search:
            view === "schedule"
              ? filters.calendarSearch || undefined
              : view === "history"
              ? filters.historySearch || undefined
              : undefined,
          outcome:
            view === "history" && filters.historyStatusFilter !== "all"
              ? filters.historyStatusFilter
              : undefined,
          reviewerId:
            view === "history" &&
            filters.historyReviewerFilter !== "all" &&
            isValidUuid(filters.historyReviewerFilter)
              ? filters.historyReviewerFilter
              : undefined,
          limit: DEFAULT_PAGE_LIMIT,
          cursor: append ? current.nextCursor : undefined,
        });
        if (viewReqSeqRef.current[view] !== reqSeq) {
          return;
        }
        setPagedViews((prev) => ({
          ...prev,
          [view]: {
            events: append ? mergeById(prev[view].events, data.events) : data.events,
            nextCursor: data.nextCursor,
            hasMore: data.hasMore,
            loaded: true,
            isLoadingMore: false,
          },
        }));
      } catch {
        if (viewReqSeqRef.current[view] === reqSeq) {
          setPagedViews((prev) => ({
            ...prev,
            [view]: { ...prev[view], isLoadingMore: false },
          }));
          showToastRef.current(
            append ? "Failed to load more events." : "Failed to load paged events.",
            "error",
          );
        }
      } finally {
        if (append) {
          inFlightAppendViewsRef.current.delete(view);
        }
      }
    },
    []
  );

  const fetchPagedDepartments = useCallback(async (opts: { append?: boolean } = {}) => {
    const append = Boolean(opts.append);
    if (append && inFlightAppendDirRef.current.has("departments")) return;
    const current = pagedDeptsRef.current;
    if (append && (!current.hasMore || !current.nextCursor)) return;

    const reqSeq = ++dirReqSeqRef.current.departments;
    if (append) {
      inFlightAppendDirRef.current.add("departments");
      setPagedDepts((prev) => ({ ...prev, isLoadingMore: true }));
    }
    try {
      const data = await principalApi.getDepartments({
        limit: DEFAULT_PAGE_LIMIT,
        cursor: append ? current.nextCursor : undefined,
      });
      if (dirReqSeqRef.current.departments !== reqSeq) return;
      setPagedDepts((prev) => ({
        items: append ? mergeById(prev.items, data.departments) : data.departments,
        nextCursor: data.nextCursor,
        hasMore: data.hasMore,
        loaded: true,
        isLoadingMore: false,
      }));
    } catch {
      if (dirReqSeqRef.current.departments === reqSeq) {
        setPagedDepts((prev) => ({ ...prev, isLoadingMore: false }));
        showToastRef.current(
          append
            ? "Failed to load more departments."
            : "Failed to load paged departments.",
          "error",
        );
      }
    } finally {
      if (append) {
        inFlightAppendDirRef.current.delete("departments");
      }
    }
  }, []);

  const fetchPagedCommunities = useCallback(async (opts: { append?: boolean } = {}) => {
    const append = Boolean(opts.append);
    if (append && inFlightAppendDirRef.current.has("communities")) return;
    const current = pagedCommsRef.current;
    if (append && (!current.hasMore || !current.nextCursor)) return;

    const reqSeq = ++dirReqSeqRef.current.communities;
    if (append) {
      inFlightAppendDirRef.current.add("communities");
      setPagedComms((prev) => ({ ...prev, isLoadingMore: true }));
    }
    try {
      const data = await principalApi.getCommunities({
        limit: DEFAULT_PAGE_LIMIT,
        cursor: append ? current.nextCursor : undefined,
      });
      if (dirReqSeqRef.current.communities !== reqSeq) return;
      setPagedComms((prev) => ({
        items: append ? mergeById(prev.items, data.communities) : data.communities,
        nextCursor: data.nextCursor,
        hasMore: data.hasMore,
        loaded: true,
        isLoadingMore: false,
      }));
    } catch {
      if (dirReqSeqRef.current.communities === reqSeq) {
        setPagedComms((prev) => ({ ...prev, isLoadingMore: false }));
        showToastRef.current(
          append
            ? "Failed to load more communities."
            : "Failed to load paged communities.",
          "error",
        );
      }
    } finally {
      if (append) {
        inFlightAppendDirRef.current.delete("communities");
      }
    }
  }, []);

  const loadExecutiveQueue = useCallback(async () => {
    const capturedVersion = mutationVersionRef.current;
    const loadedViews = (Object.keys(pagedViewsRef.current) as PagedViewKey[]).filter(
      (k) => pagedViewsRef.current[k].loaded
    );
    try {
      const [data] = await Promise.all([
        principalApi.getQueue(),
        loadSummary(),
        ...loadedViews.map((v) => fetchPagedView(v, { append: false })),
        ...(pagedDeptsRef.current.loaded ? [fetchPagedDepartments({ append: false })] : []),
        ...(pagedCommsRef.current.loaded ? [fetchPagedCommunities({ append: false })] : []),
      ]);
      if (mutationVersionRef.current !== capturedVersion) {
        return;
      }
      if (data?.events) {
        setEvents(data.events);
      }
      setDepartments(data.departments || []);
      setCommunities(data.communities || []);
      setVenues(data.venues || []);
      setStaffUsers(data.staffUsers || []);
    } catch {
      if (mutationVersionRef.current === capturedVersion) {
        showToastRef.current("Failed to refresh Executive Desk data.", "error");
      }
    }
  }, [fetchPagedCommunities, fetchPagedDepartments, fetchPagedView, loadSummary]);

  useEffect(() => {
    void loadSummary();
    if (!hasInitialQueueData) {
      void loadExecutiveQueue();
    }
  }, [hasInitialQueueData, loadExecutiveQueue, loadSummary]);

  useEffect(() => {
    const view = tabToPagedView(activeTab);
    if (view && !pagedViewsRef.current[view].loaded) {
      void fetchPagedView(view, { append: false });
    } else if (activeTab === "departments" && !pagedDeptsRef.current.loaded) {
      void fetchPagedDepartments({ append: false });
    } else if (activeTab === "communities" && !pagedCommsRef.current.loaded) {
      void fetchPagedCommunities({ append: false });
    }
  }, [activeTab, fetchPagedCommunities, fetchPagedDepartments, fetchPagedView]);

  useEffect(() => {
    if (!scheduleFiltersMountedRef.current) {
      scheduleFiltersMountedRef.current = true;
      return;
    }
    if (activeTab === "master-schedule") {
      void fetchPagedView("schedule", { append: false });
    }
  }, [activeTab, debouncedCalendarSearch, calendarCategoryFilter, fetchPagedView]);

  useEffect(() => {
    if (!historyFiltersMountedRef.current) {
      historyFiltersMountedRef.current = true;
      return;
    }
    if (activeTab === "history") {
      void fetchPagedView("history", { append: false });
    }
  }, [
    activeTab,
    debouncedHistorySearch,
    historyStatusFilter,
    historyReviewerFilter,
    fetchPagedView,
  ]);

  // Selected event for split view
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => {
    const firstPending = initialEvents.find((e) => e.status === "pending_executive");
    return firstPending?.id || initialEvents[0]?.id || null;
  });

  // Active conflict state for the selected pending event
  const [activeConflictResult, setActiveConflictResult] = useState<ConflictCheckResult | null>(null);
  const [activeConflictEventId, setActiveConflictEventId] = useState<string | null>(null);
  const [activeConflictError, setActiveConflictError] = useState<string | null>(null);
  const [checkingActiveConflict, setCheckingActiveConflict] = useState(false);

  // College Event, Override & Rejection modals
  const [showCollegeEventModal, setShowCollegeEventModal] = useState(false);
  const [leadOverrideTargetId, setLeadOverrideTargetId] = useState<string | null>(null);
  const [leadOverrideMessage, setLeadOverrideMessage] = useState<string | null>(null);
  const [leadOverrideReason, setLeadOverrideReason] = useState("");
  const [rejectingEvent, setRejectingEvent] = useState<CampusEvent | null>(null);
  const [rejectionNote, setRejectionNote] = useState("");
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // Banner notification
  const [bannerNotice, setBannerNotice] = useState<{ message: string; type: NotificationType } | null>(null);

  const showToast = useCallback((message: string, type: NotificationType = "success") => {
    setBannerNotice({ message, type });
    setTimeout(() => setBannerNotice(null), 5500);
  }, []);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  // (Calendar & History search/filter states are hoisted above fetchPagedView)

  // Combined event pool for detail lookups across SSR queue + loaded cursor pages
  const allKnownEvents = useMemo(() => {
    let combined = events;
    for (const key of ["inbox", "reports", "schedule", "history"] as PagedViewKey[]) {
      if (pagedViews[key].events.length > 0) {
        combined = mergeById(combined, pagedViews[key].events);
      }
    }
    return combined;
  }, [events, pagedViews]);

  // Derived subsets
  const pendingEvents = useMemo(() => {
    if (pagedViews.inbox.loaded) return pagedViews.inbox.events;
    return events.filter((e) => e.status === "pending_executive");
  }, [events, pagedViews.inbox]);

  const reportVerificationEvents = useMemo(() => {
    if (pagedViews.reports.loaded) return pagedViews.reports.events;
    return events.filter((e) => e.status === "pending_report_verification");
  }, [events, pagedViews.reports]);

  const completedReportEvents = useMemo(() => {
    return events.filter((e) => e.status === "completed" && Boolean(e.report));
  }, [events]);

  const [nowTimestamp, setNowTimestamp] = useState<number>(0);
  useEffect(() => {
    setNowTimestamp(Date.now());
  }, []);

  const approvedEvents = useMemo(() => {
    if (pagedViews.schedule.loaded) return pagedViews.schedule.events;
    return [...events]
      .filter((e) => e.status === "published")
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  }, [events, pagedViews.schedule]);

  const activeApprovedEvents = useMemo(() => {
    return approvedEvents.filter((e) => {
      if (!e.end_time || !nowTimestamp) return true;
      return new Date(e.end_time).getTime() >= nowTimestamp;
    });
  }, [approvedEvents, nowTimestamp]);

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    allKnownEvents.forEach((e) => {
      if (e.status === "published" && e.category) cats.add(e.category);
    });
    return ["all", ...Array.from(cats)];
  }, [allKnownEvents]);

  const historyEvents = useMemo(() => {
    if (pagedViews.history.loaded) return pagedViews.history.events;
    return [...events]
      .filter(
        (e) =>
          e.status === "published" ||
          e.status === "completed" ||
          e.status === "rejected",
      )
      .sort((a, b) => {
        const timeA = new Date(a.updated_at || a.created_at || a.start_time).getTime();
        const timeB = new Date(b.updated_at || b.created_at || b.start_time).getTime();
        return timeB - timeA;
      });
  }, [events, pagedViews.history]);

  const historyCounts = useMemo(() => {
    const published = historyEvents.filter(
      (e) => e.status === "published" || e.status === "completed"
    ).length;
    const rejected = historyEvents.filter((e) => e.status === "rejected").length;
    return {
      all: published + rejected,
      published,
      rejected,
    };
  }, [historyEvents]);

  const filteredApprovedEvents = useMemo(() => {
    return approvedEvents.filter((ev) => {
      if (calendarCategoryFilter !== "all" && ev.category.toLowerCase() !== calendarCategoryFilter.toLowerCase()) {
        return false;
      }
      if (!calendarSearch.trim()) return true;
      const q = calendarSearch.toLowerCase().trim();
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.community?.name && ev.community.name.toLowerCase().includes(q)) ||
        (ev.venue?.name && ev.venue.name.toLowerCase().includes(q)) ||
        ev.category.toLowerCase().includes(q)
      );
    });
  }, [approvedEvents, calendarSearch, calendarCategoryFilter]);

  const filteredHistoryEvents = useMemo(() => {
    return historyEvents.filter((ev) => {
      if (historyStatusFilter === "published" && ev.status !== "published" && ev.status !== "completed") {
        return false;
      }
      if (historyStatusFilter === "rejected" && ev.status !== "rejected") return false;
      if (!historySearch.trim()) return true;
      const q = historySearch.toLowerCase().trim();
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.community?.name && ev.community.name.toLowerCase().includes(q)) ||
        (ev.venue?.name && ev.venue.name.toLowerCase().includes(q)) ||
        (ev.rejection_reason && ev.rejection_reason.toLowerCase().includes(q)) ||
        (ev.reviewer?.full_name && formatDisplayName(ev.reviewer.full_name).toLowerCase().includes(q)) ||
        ev.category.toLowerCase().includes(q)
      );
    });
  }, [historyEvents, historyStatusFilter, historySearch]);

  // Current active event for detail inspection
  const activeEvent = useMemo(() => {
    if (!selectedEventId) return pendingEvents[0] || events[0] || null;
    return allKnownEvents.find((e) => e.id === selectedEventId) || pendingEvents[0] || null;
  }, [allKnownEvents, events, selectedEventId, pendingEvents]);

  // Dynamically verify venue conflict for the active inspected event
  useEffect(() => {
    let isMounted = true;
    async function verifyConflict() {
      if (!activeEvent || !activeEvent.venue_id) {
        setActiveConflictResult(null);
        setActiveConflictEventId(null);
        setActiveConflictError(null);
        return;
      }
      setActiveConflictResult(null);
      setActiveConflictEventId(null);
      setActiveConflictError(null);
      setCheckingActiveConflict(true);
      try {
        const data = await conflictsApi.check({
          venueId: activeEvent.venue_id,
          startTime: activeEvent.start_time,
          endTime: activeEvent.end_time,
          audience:
            activeEvent.audience ??
            legacyAudienceToSelection(
              activeEvent.target_audience,
              activeEvent.origin_type,
            ),
          excludeEventId: activeEvent.id,
        });
        if (isMounted) {
          setActiveConflictResult(data);
          setActiveConflictEventId(activeEvent.id);
        }
      } catch (err) {
        console.error("Conflict check error:", err);
        if (isMounted) {
          setActiveConflictResult(null);
          setActiveConflictEventId(activeEvent.id);
          setActiveConflictError(
            err instanceof Error
              ? err.message
              : "Could not verify venue occupancy right now.",
          );
        }
      } finally {
        if (isMounted) setCheckingActiveConflict(false);
      }
    }
    verifyConflict();
    return () => {
      isMounted = false;
    };
  }, [activeEvent]);

  // Approve action (with explicit advance notice policy override gate)
  const executeApprove = async (
    eventId: string,
    overrideLeadTime = false,
    overrideReasonText?: string
  ) => {
    setActionInProgress(eventId);
    try {
      const result = await principalApi.approveEvent(eventId, {
        overrideLeadTime,
        overrideReason: overrideReasonText,
      });

      mutationVersionRef.current += 1;
      const targetEvent = allKnownEvents.find((e) => e.id === eventId);
      setEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                status: "published",
                reference_number: result.referenceNumber || e.reference_number,
                academic_year: result.academicYear || e.academic_year,
              }
            : e
        )
      );
      setPagedViews((prev) => ({
        ...prev,
        inbox: {
          ...prev.inbox,
          events: prev.inbox.events.filter((e) => e.id !== eventId),
        },
      }));
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              inbox: Math.max(0, prev.inbox - 1),
              masterScheduleActive: prev.masterScheduleActive + 1,
              masterScheduleAll: prev.masterScheduleAll + 1,
              history: prev.history + 1,
            }
          : prev
      );

      const remaining = pendingEvents.filter((e) => e.id !== eventId);
      if (remaining.length > 0) {
        setSelectedEventId(remaining[0].id);
      } else {
        setSelectedEventId(null);
        setMobileDetailView(false);
      }

      setLeadOverrideTargetId(null);
      setLeadOverrideMessage(null);
      setLeadOverrideReason("");
      showToast(
        `Approved "${targetEvent?.title || "Event"}"${result.referenceNumber ? ` (${result.referenceNumber})` : ""} — now published.`
      );
      void loadExecutiveQueue();
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof ApiException && err.data && typeof err.data === "object") {
        const errData = err.data as { code?: string; error?: string };
        if (errData.code === "LEAD_TIME_OVERRIDE_REQUIRED" && !overrideLeadTime) {
          setLeadOverrideTargetId(eventId);
          setLeadOverrideMessage(errData.error || null);
          setLeadOverrideReason("");
          return;
        }
      }
      showToast(err instanceof Error ? err.message : "Failed to approve event.", "error");
    } finally {
      setActionInProgress(null);
    }
  };

  const handleApprove = async (eventId: string) => {
    await executeApprove(eventId, false);
  };

  // Reject action
  const handleOpenReject = (ev: CampusEvent) => {
    setRejectingEvent(ev);
    setRejectionNote(DEFAULT_REJECTION_PRESETS[0]);
    setRejectionError(null);
  };

  const handleSuggestReschedule = (ev: CampusEvent, note: string) => {
    setRejectingEvent(ev);
    setRejectionNote(note);
    setRejectionError(null);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingEvent) return;

    const eventId = rejectingEvent.id;
    setActionInProgress(eventId);
    setRejectionError(null);
    try {
      await principalApi.rejectEvent(eventId, rejectionNote.trim());

      mutationVersionRef.current += 1;
      setEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? { ...e, status: "rejected", rejection_reason: rejectionNote.trim() }
            : e
        )
      );
      setPagedViews((prev) => ({
        ...prev,
        inbox: {
          ...prev.inbox,
          events: prev.inbox.events.filter((e) => e.id !== eventId),
        },
      }));
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              inbox: Math.max(0, prev.inbox - 1),
              history: prev.history + 1,
            }
          : prev
      );

      const remaining = pendingEvents.filter((e) => e.id !== eventId);
      if (remaining.length > 0) {
        setSelectedEventId(remaining[0].id);
      } else {
        setSelectedEventId(null);
        setMobileDetailView(false);
      }

      showToast(
        `Declined: Feedback note sent to ${
          rejectingEvent.community?.name || rejectingEvent.department?.name || "Organizer"
        }.`,
        "info"
      );
      setRejectingEvent(null);
      setRejectionNote("");
      setRejectionError(null);
      void loadExecutiveQueue();
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to decline event. Please try again.";
      setRejectionError(msg);
      showToast(msg, "error");
    } finally {
      setActionInProgress(null);
    }
  };

  return (
    <div className="w-full h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row overflow-hidden bg-white relative">
      {/* FLOATING TOAST NOTIFICATION */}
      {bannerNotice && (
        <NotificationBanner
          variant="toast"
          type={bannerNotice.type}
          message={bannerNotice.message}
          onClose={() => setBannerNotice(null)}
        />
      )}

      {/* PANE 1: FULL SCREEN LEFT NAVIGATION SIDEBAR */}
      <PrincipalNavSidebar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        pendingCount={summary?.inbox ?? pendingEvents.length}
        approvedCount={summary?.masterScheduleActive ?? activeApprovedEvents.length}
        reportCount={summary?.reports ?? reportVerificationEvents.length}
        historyCount={summary?.history ?? historyEvents.length}
        departmentsCount={summary?.departments ?? departments.length}
        communitiesCount={summary?.communities ?? communities.length}
        userName={user?.fullName || user?.email}
        mobileDetailView={mobileDetailView}
        onCreateCollegeEvent={() => setShowCollegeEventModal(true)}
      />

      {/* WORKSPACE CONTENT AREA */}
      <div className="flex-1 flex min-w-0 h-full overflow-hidden bg-white">
        {detailEventId && allKnownEvents.find((e) => e.id === detailEventId) ? (
          <InternalEventDetailView
            event={allKnownEvents.find((e) => e.id === detailEventId)!}
            coordinator={null}
            backHref="/principal"
            backLabel={
              activeTab === "history"
                ? "Decision History"
                : activeTab === "master-schedule"
                ? "Master Calendar"
                : activeTab === "reports"
                ? "Closure Reports"
                : "Review Inbox"
            }
            onBack={handleCloseEventDetail}
            embedded
          />
        ) : (
          <>
        {activeTab === "inbox" && (
          <PrincipalInboxView
            pendingEvents={pendingEvents}
            activeEvent={activeEvent}
            onSelectEvent={(id) => setSelectedEventId(id)}
            mobileDetailView={mobileDetailView}
            onSetMobileDetailView={setMobileDetailView}
            checkingActiveConflict={
              checkingActiveConflict ||
              (Boolean(activeEvent?.venue_id) && activeConflictEventId !== activeEvent?.id)
            }
            activeConflictResult={
              activeConflictEventId === activeEvent?.id ? activeConflictResult : null
            }
            activeConflictError={
              activeConflictEventId === activeEvent?.id ? activeConflictError : null
            }
            campusTimezone={campusTimezone}
            leadTimeEnabled={leadTimeEnabled}
            leadTimeDays={leadTimeDays}
            onInspectLiveNotice={handleOpenEventDetail}
            onOpenReject={handleOpenReject}
            onSuggestReschedule={handleSuggestReschedule}
            onApprove={handleApprove}
            actionInProgress={actionInProgress}
            onNavigateSchedule={() => handleTabChange("master-schedule")}
            onNavigateHistory={() => handleTabChange("history")}
            approvedCount={summary?.masterScheduleActive ?? activeApprovedEvents.length}
            historyCount={summary?.history ?? historyEvents.length}
            totalCount={summary?.inbox ?? null}
            hasMore={pagedViews.inbox.hasMore}
            isLoadingMore={pagedViews.inbox.isLoadingMore}
            onLoadMore={() => void fetchPagedView("inbox", { append: true })}
          />
        )}

        {activeTab === "master-schedule" && (
          <PrincipalScheduleView
            filteredApprovedEvents={filteredApprovedEvents}
            calendarSearch={calendarSearch}
            onSearchChange={setCalendarSearch}
            calendarCategoryFilter={calendarCategoryFilter}
            onCategoryFilterChange={setCalendarCategoryFilter}
            availableCategories={availableCategories}
            onSelectEvent={handleOpenEventDetail}
            totalCount={summary?.masterScheduleActive ?? null}
            hasMore={pagedViews.schedule.hasMore}
            isLoadingMore={pagedViews.schedule.isLoadingMore}
            onLoadMore={() => void fetchPagedView("schedule", { append: true })}
          />
        )}

        {activeTab === "reports" && (
          <PrincipalReportsView
            reportEvents={reportVerificationEvents}
            completedReportEvents={completedReportEvents}
            onRefresh={loadExecutiveQueue}
            onNotify={(msg, type) => showToast(msg, type || "success")}
            onSelectEvent={handleOpenEventDetail}
            totalPendingCount={summary?.reports ?? null}
            hasMorePending={pagedViews.reports.hasMore}
            isLoadingMorePending={pagedViews.reports.isLoadingMore}
            onLoadMorePending={() => void fetchPagedView("reports", { append: true })}
          />
        )}

        {activeTab === "history" && (
          <PrincipalHistoryView
            filteredHistoryEvents={filteredHistoryEvents}
            allHistoryEvents={allKnownEvents.filter((e) => Boolean(e.reviewer?.full_name))}
            historyCounts={historyCounts}
            historyStatusFilter={historyStatusFilter}
            onStatusFilterChange={setHistoryStatusFilter}
            historySearch={historySearch}
            onSearchChange={setHistorySearch}
            reviewerFilter={historyReviewerFilter}
            onReviewerFilterChange={setHistoryReviewerFilter}
            onSelectEvent={handleOpenEventDetail}
            totalCount={summary?.history ?? null}
            hasMore={pagedViews.history.hasMore}
            isLoadingMore={pagedViews.history.isLoadingMore}
            onLoadMore={() => void fetchPagedView("history", { append: true })}
          />
        )}

        {(activeTab === "departments" || activeTab === "communities") && (
          <PrincipalGovernanceView
            section={activeTab}
            departments={pagedDepts.loaded ? pagedDepts.items : departments}
            communities={pagedComms.loaded ? pagedComms.items : communities}
            onRefresh={loadExecutiveQueue}
            onNotify={(msg, type) => showToast(msg, type || "success")}
            totalDepartmentsCount={summary?.departments ?? null}
            hasMoreDepartments={pagedDepts.hasMore}
            isLoadingMoreDepartments={pagedDepts.isLoadingMore}
            onLoadMoreDepartments={() => void fetchPagedDepartments({ append: true })}
            totalCommunitiesCount={summary?.communities ?? null}
            hasMoreCommunities={pagedComms.hasMore}
            isLoadingMoreCommunities={pagedComms.isLoadingMore}
            onLoadMoreCommunities={() => void fetchPagedCommunities({ append: true })}
          />
        )}
          </>
        )}
      </div>

      {/* SCHEDULE COLLEGE EVENT MODAL */}
      {showCollegeEventModal && (
        <PrincipalCollegeEventModal
          venues={venues}
          staffUsers={staffUsers}
          leadTimeDays={leadTimeDays}
          onClose={() => setShowCollegeEventModal(false)}
          onSuccess={(title, bumped) => {
            setShowCollegeEventModal(false);
            mutationVersionRef.current += 1;
            void loadExecutiveQueue();
            showToast(
              bumped > 0
                ? `Published "${title}" and bumped ${bumped} colliding booking(s).`
                : `Published College event "${title}".`
            );
          }}
        />
      )}

      {/* ADVANCE NOTICE OVERRIDE MODAL */}
      <Modal
        isOpen={Boolean(leadOverrideTargetId)}
        onClose={() => {
          setLeadOverrideTargetId(null);
          setLeadOverrideMessage(null);
        }}
        title="Confirm Advance Notice Policy Override"
        disabled={Boolean(leadOverrideTargetId && actionInProgress === leadOverrideTargetId)}
        className="border-amber-200"
      >
        <p className="text-xs text-zinc-600 leading-relaxed">
          {leadOverrideMessage
            ? `${leadOverrideMessage} This executive override and your reason will be logged in the audit trail and printable report.`
            : `You are overriding the ${leadTimeDays}-day advance notice policy. This executive override and your reason will be logged in the audit trail and printable report.`}
        </p>
        <div>
          <label htmlFor="lead-override-reason" className="sr-only">
            Executive override note
          </label>
          <input
            id="lead-override-reason"
            type="text"
            value={leadOverrideReason}
            onChange={(e) => setLeadOverrideReason(e.target.value)}
            placeholder="Optional executive override note..."
            className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setLeadOverrideTargetId(null);
              setLeadOverrideMessage(null);
            }}
            className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!leadOverrideTargetId || actionInProgress === leadOverrideTargetId}
            onClick={() =>
              leadOverrideTargetId &&
              executeApprove(leadOverrideTargetId, true, leadOverrideReason.trim())
            }
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {leadOverrideTargetId && actionInProgress === leadOverrideTargetId
              ? "Publishing..."
              : "Override & Publish"}
          </button>
        </div>
      </Modal>

      {/* REJECTION REASON MODAL */}
      <PrincipalRejectionModal
        rejectingEvent={rejectingEvent}
        rejectionNote={rejectionNote}
        onRejectionNoteChange={setRejectionNote}
        onConfirm={handleConfirmReject}
        onClose={() => {
          setRejectingEvent(null);
          setRejectionError(null);
        }}
        isSubmitting={actionInProgress === rejectingEvent?.id}
        errorMessage={rejectionError}
      />
    </div>
  );
}

export function PrincipalClientDesk(props: PrincipalClientDeskProps) {
  return (
    <Suspense fallback={<PrincipalLoading />}>
      <PrincipalClientDeskInner {...props} />
    </Suspense>
  );
}
