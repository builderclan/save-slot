"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { CheckCircle2, FileCheck2, XCircle } from "lucide-react";
import type { CampusEvent } from "@/types/database";
import {
  stage2Api,
  type Stage2EventsView,
  type Stage2HistoryStatusFilter,
  type Stage2QueueResponse,
  type Stage2SummaryResponse,
} from "@/features/stage2/api";
import { mergeById } from "@/lib/collections";
import { usePendingSearchParams } from "@/hooks/use-pending-search-params";
import {
  NotificationBanner,
  type NotificationType,
} from "@/components/ui/notification-banner";
import { Modal } from "@/components/ui/modal";
import { RevisionRemarksModal } from "@/components/revision-remarks-modal";
import { Stage2InboxView } from "./stage2-inbox-view";
import { Stage2ReportsView } from "./stage2-reports-view";
import { Stage2HistoryView } from "./stage2-history-view";

const InternalEventDetailView = dynamic(() =>
  import("@/features/events/components/internal-event-detail-view").then(
    (m) => m.InternalEventDetailView
  )
);

const DEFAULT_PAGE_LIMIT = 20;

interface PagedViewState {
  events: CampusEvent[];
  nextCursor: string | null;
  hasMore: boolean;
  loaded: boolean;
  isLoadingMore: boolean;
}

const INITIAL_PAGED_VIEW: PagedViewState = {
  events: [],
  nextCursor: null,
  hasMore: false,
  loaded: false,
  isLoadingMore: false,
};

type PagedDeskTab = "inbox" | "reports" | "history";

function isPagedDeskTab(tab: string): tab is PagedDeskTab {
  return tab === "inbox" || tab === "reports" || tab === "history";
}

export type Stage2ExtraTabContext<TEntity> = {
  entities: TEntity[];
  events: CampusEvent[];
  pendingEvents: CampusEvent[];
  entityCounts: Record<string, { total: number; pending: number }> | null;
  refreshing: boolean;
  reloadQueue: (
    isManualRefresh?: boolean
  ) => Promise<"ok" | "superseded" | "error">;
  showNotice: (message: string, type?: NotificationType) => void;
};

export interface Stage2DeskProps<TExtraTab extends string, TEntity> {
  scope: "fic" | "hod";
  scopeLabel: "FIC" | "HOD";
  entityType: "community" | "department";
  basePath: "/fic" | "/hod";
  extraTabId: TExtraTab;
  extraTabLabel: string;
  emptyInboxDescription: string;
  emptyReportsDescription: string;
  detailSignoffLabel: string;
  detailReportLabel: string;
  showCommunityBadge?: boolean;
  rejectionTextareaId: string;
  revisionTextareaId: string;
  getEntities: (res: Stage2QueueResponse) => TEntity[];
  getEntityId: (entity: TEntity) => string;
  getEntityCount: (
    summary: Stage2SummaryResponse | null,
    fallback: number
  ) => number;
  renderSidebar: (props: {
    activeTab: PagedDeskTab | TExtraTab;
    onTabChange: (tab: PagedDeskTab | TExtraTab) => void;
    pendingCount: number;
    reportCount: number;
    historyCount: number;
    entityCount: number;
    mobileDetailView: boolean;
  }) => ReactNode;
  ExtraTab: ComponentType<Stage2ExtraTabContext<TEntity>>;
}

function Stage2DeskInner<TExtraTab extends string, TEntity>({
  scope,
  scopeLabel,
  entityType,
  basePath,
  extraTabId,
  extraTabLabel,
  emptyInboxDescription,
  emptyReportsDescription,
  detailSignoffLabel,
  detailReportLabel,
  showCommunityBadge = false,
  rejectionTextareaId,
  revisionTextareaId,
  getEntities,
  getEntityId,
  getEntityCount,
  renderSidebar,
  ExtraTab,
}: Stage2DeskProps<TExtraTab, TEntity>) {
  const { searchParams, updateUrlParams } = usePendingSearchParams(basePath);

  const tabParam = searchParams.get("tab");
  const activeTab: PagedDeskTab | TExtraTab =
    tabParam === "inbox" ||
    tabParam === "reports" ||
    tabParam === "history" ||
    tabParam === extraTabId
      ? (tabParam as PagedDeskTab | TExtraTab)
      : "inbox";
  const detailEventId = searchParams.get("event");

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [scopedEntities, setScopedEntities] = useState<TEntity[]>([]);
  const [summary, setSummary] = useState<Stage2SummaryResponse | null>(null);
  const [pagedViews, setPagedViews] = useState<
    Record<Stage2EventsView, PagedViewState>
  >({
    inbox: INITIAL_PAGED_VIEW,
    reports: INITIAL_PAGED_VIEW,
    reports_completed: INITIAL_PAGED_VIEW,
    history: INITIAL_PAGED_VIEW,
  });
  const pagedViewsRef = useRef(pagedViews);
  useEffect(() => {
    pagedViewsRef.current = pagedViews;
  }, [pagedViews]);

  const viewReqSeqRef = useRef<Record<Stage2EventsView, number>>({
    inbox: 0,
    reports: 0,
    reports_completed: 0,
    history: 0,
  });
  const inFlightAppendSeqRef = useRef<
    Partial<Record<Stage2EventsView, number>>
  >({});
  const requestedViewsRef = useRef<Set<Stage2EventsView>>(new Set());
  const inFlightInitialViewsRef = useRef<Set<Stage2EventsView>>(new Set());
  const committedPaginationRef = useRef<
    Record<Stage2EventsView, { nextCursor: string | null; hasMore: boolean }>
  >({
    inbox: { nextCursor: null, hasMore: false },
    reports: { nextCursor: null, hasMore: false },
    reports_completed: { nextCursor: null, hasMore: false },
    history: { nextCursor: null, hasMore: false },
  });

  const [historySearch, setHistorySearch] = useState("");
  const historySearchRevRef = useRef(0);
  const handleHistorySearchChange = useCallback((next: string) => {
    historySearchRevRef.current += 1;
    setHistorySearch(next);
  }, []);
  const [debouncedHistorySearch, setDebouncedHistorySearch] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] =
    useState<Stage2HistoryStatusFilter>("all");
  const historyFiltersMountedRef = useRef(false);
  const historyFiltersRef = useRef<{
    search: string;
    status: Stage2HistoryStatusFilter;
  }>({ search: "", status: "all" });
  const appliedHistoryFiltersRef = useRef<{
    search: string;
    status: Stage2HistoryStatusFilter;
  }>({ search: "", status: "all" });
  const skipNextHistoryFilterFetchRef = useRef(false);
  const attemptedCompletedReportEventRef = useRef<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [queueLoaded, setQueueLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyEventIds, setBusyEventIds] = useState<Set<string>>(
    () => new Set()
  );
  const [staleVerifiedReportIds, setStaleVerifiedReportIds] = useState<
    Set<string>
  >(() => new Set());

  const [rejectingEvent, setRejectingEvent] = useState<CampusEvent | null>(
    null
  );
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [revisingReportEvent, setRevisingReportEvent] =
    useState<CampusEvent | null>(null);
  const [revisionRemarks, setRevisionRemarks] = useState("");
  const [revisionError, setRevisionError] = useState<string | null>(null);

  const [notice, setNotice] = useState<{
    type: NotificationType;
    message: string;
  } | null>(null);

  const queueRequestSeqRef = useRef(0);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setEventBusy = useCallback((id: string, busy: boolean) => {
    setBusyEventIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const showNotice = useCallback(
    (message: string, type: NotificationType = "success") => {
      setNotice({ message, type });
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => setNotice(null), 4500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedHistorySearch(historySearch.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [historySearch]);

  useEffect(() => {
    historyFiltersRef.current = {
      search: debouncedHistorySearch,
      status: historyStatusFilter,
    };
  }, [debouncedHistorySearch, historyStatusFilter]);

  const fetchPagedView = useCallback(
    async (
      view: Stage2EventsView,
      opts: { append?: boolean; preserveCursorOnError?: boolean } = {}
    ): Promise<"ok" | "superseded" | "error"> => {
      const append = Boolean(opts.append);
      const preserveCursorOnError = Boolean(opts.preserveCursorOnError);
      if (append && inFlightAppendSeqRef.current[view] !== undefined) {
        return "superseded";
      }

      const current = pagedViewsRef.current[view];
      if (append && (!current.hasMore || !current.nextCursor)) {
        return "superseded";
      }

      const committed = committedPaginationRef.current[view];
      const requestedFilters = { ...historyFiltersRef.current };
      const capturedSearchRev = historySearchRevRef.current;
      const reqSeq = ++viewReqSeqRef.current[view];
      requestedViewsRef.current.add(view);
      if (append) {
        inFlightAppendSeqRef.current[view] = reqSeq;
        setPagedViews((prev) => ({
          ...prev,
          [view]: { ...prev[view], isLoadingMore: true },
        }));
      } else {
        delete inFlightAppendSeqRef.current[view];
        inFlightInitialViewsRef.current.add(view);
        setPagedViews((prev) => ({
          ...prev,
          [view]: {
            ...prev[view],
            nextCursor: null,
            hasMore: false,
            isLoadingMore: false,
          },
        }));
      }

      try {
        const data = await stage2Api.getEvents(scope, {
          view,
          status:
            view === "history" && requestedFilters.status !== "all"
              ? requestedFilters.status
              : undefined,
          search:
            view === "history" ? requestedFilters.search || undefined : undefined,
          limit: DEFAULT_PAGE_LIMIT,
          cursor: append ? current.nextCursor : undefined,
        });
        if (viewReqSeqRef.current[view] !== reqSeq) return "superseded";
        committedPaginationRef.current[view] = {
          nextCursor: data.nextCursor,
          hasMore: data.hasMore,
        };
        if (view === "history") {
          appliedHistoryFiltersRef.current = requestedFilters;
        }
        setPagedViews((prev) => ({
          ...prev,
          [view]: {
            events: append
              ? mergeById(prev[view].events, data.events)
              : data.events,
            nextCursor: data.nextCursor,
            hasMore: data.hasMore,
            loaded: true,
            isLoadingMore: false,
          },
        }));
        return "ok";
      } catch {
        if (viewReqSeqRef.current[view] === reqSeq) {
          const prevApplied = appliedHistoryFiltersRef.current;
          const shouldRestoreHistoryFilters =
            view === "history" && !append && !preserveCursorOnError;
          if (shouldRestoreHistoryFilters) {
            const willChangeDebounced =
              historySearchRevRef.current === capturedSearchRev &&
              requestedFilters.search !== prevApplied.search;
            const willChangeStatus =
              requestedFilters.status !== prevApplied.status;
            if (willChangeDebounced || willChangeStatus) {
              skipNextHistoryFilterFetchRef.current = true;
            }
            if (historySearchRevRef.current === capturedSearchRev) {
              setHistorySearch(prevApplied.search);
              setDebouncedHistorySearch(prevApplied.search);
            }
            setHistoryStatusFilter(prevApplied.status);
          }
          setPagedViews((prev) => ({
            ...prev,
            [view]: {
              ...prev[view],
              nextCursor:
                !append && (preserveCursorOnError || shouldRestoreHistoryFilters)
                  ? committed.nextCursor
                  : prev[view].nextCursor,
              hasMore:
                !append && (preserveCursorOnError || shouldRestoreHistoryFilters)
                  ? committed.hasMore
                  : prev[view].hasMore,
              isLoadingMore: false,
            },
          }));
          showNotice(
            append
              ? "Failed to load more events."
              : `Failed to load paged ${scopeLabel} events.`,
            "error"
          );
          return "error";
        }
        return "superseded";
      } finally {
        if (append) {
          if (inFlightAppendSeqRef.current[view] === reqSeq) {
            delete inFlightAppendSeqRef.current[view];
          }
        } else if (viewReqSeqRef.current[view] === reqSeq) {
          inFlightInitialViewsRef.current.delete(view);
        }
      }
    },
    [scope, scopeLabel, showNotice]
  );

  const loadQueue = useCallback(
    async (isManualRefresh = false): Promise<"ok" | "superseded" | "error"> => {
      const reqSeq = ++queueRequestSeqRef.current;
      if (isManualRefresh) setRefreshing(true);
      const viewsToRefresh = (
        Object.keys(pagedViewsRef.current) as Stage2EventsView[]
      ).filter(
        (k) =>
          pagedViewsRef.current[k].loaded ||
          requestedViewsRef.current.has(k) ||
          inFlightInitialViewsRef.current.has(k)
      );
      try {
        const [res, summaryRes, ...viewResults] = await Promise.all([
          stage2Api.getQueue(scope),
          stage2Api.getSummary(scope).catch(() => null),
          ...viewsToRefresh.map((v) =>
            fetchPagedView(v, { append: false, preserveCursorOnError: true })
          ),
        ]);
        if (reqSeq !== queueRequestSeqRef.current) {
          return "superseded";
        }
        setEvents(res.events || []);
        setScopedEntities(getEntities(res));
        if (summaryRes) {
          setSummary(summaryRes);
        }
        const reportsIdx = viewsToRefresh.indexOf("reports");
        const reportsRefreshFailed =
          reportsIdx !== -1 && viewResults[reportsIdx] === "error";
        if (!reportsRefreshFailed) {
          setStaleVerifiedReportIds(new Set());
        }
        setQueueLoaded(true);
        return reportsRefreshFailed ? "error" : "ok";
      } catch (err: unknown) {
        if (reqSeq !== queueRequestSeqRef.current) {
          return "superseded";
        }
        showNotice(
          err instanceof Error
            ? err.message
            : `Failed to load ${scopeLabel} queue`,
          "error"
        );
        return "error";
      } finally {
        if (reqSeq === queueRequestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchPagedView, getEntities, scope, scopeLabel, showNotice]
  );

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (isPagedDeskTab(activeTab) && !pagedViewsRef.current[activeTab].loaded) {
      void fetchPagedView(activeTab, { append: false });
    }
  }, [activeTab, fetchPagedView]);

  useEffect(() => {
    if (!historyFiltersMountedRef.current) {
      historyFiltersMountedRef.current = true;
      return;
    }
    if (skipNextHistoryFilterFetchRef.current) {
      skipNextHistoryFilterFetchRef.current = false;
      return;
    }
    if (activeTab === "history") {
      void fetchPagedView("history", { append: false });
    }
  }, [activeTab, debouncedHistorySearch, historyStatusFilter, fetchPagedView]);

  useEffect(() => {
    if (!revisingReportEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRevisingReportEvent(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [revisingReportEvent]);

  const handleTabChange = useCallback(
    (tab: PagedDeskTab | TExtraTab) => {
      updateUrlParams(
        {
          event: null,
          tab: tab === "inbox" ? null : tab,
        },
        "replace"
      );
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

  const ownedIds = useMemo(
    () => new Set(scopedEntities.map(getEntityId)),
    [scopedEntities, getEntityId]
  );

  const isPendingMySignoff = useCallback(
    (ev: CampusEvent) => {
      if (ev.status !== "pending_stage2") return false;
      const rows = ev.stage2_approvals || [];
      return rows.some((row) => {
        const entityId =
          entityType === "community" ? row.community_id : row.department_id;
        return (
          row.approval_status === "pending" &&
          row.entity_type === entityType &&
          entityId &&
          ownedIds.has(entityId)
        );
      });
    },
    [entityType, ownedIds]
  );

  const allKnownEvents = useMemo(() => {
    const byId = new Map<string, CampusEvent>();
    for (const ev of events) {
      byId.set(ev.id, ev);
    }
    // Prefer fresher paged records over the older queue snapshot when IDs overlap
    for (const key of [
      "inbox",
      "reports",
      "reports_completed",
      "history",
    ] as Stage2EventsView[]) {
      for (const ev of pagedViews[key].events) {
        byId.set(ev.id, ev);
      }
    }
    return Array.from(byId.values());
  }, [events, pagedViews]);

  const pendingEvents = useMemo(() => {
    if (pagedViews.inbox.loaded) return pagedViews.inbox.events;
    return events.filter(isPendingMySignoff);
  }, [events, isPendingMySignoff, pagedViews.inbox]);

  const reportVerifyEvents = useMemo(() => {
    if (pagedViews.reports.loaded) return pagedViews.reports.events;
    return events.filter(
      (ev) => ev.status === "pending_report_verification" && Boolean(ev.report)
    );
  }, [events, pagedViews.reports]);

  const completedReportEvents = useMemo(() => {
    if (pagedViews.reports_completed.loaded) {
      return pagedViews.reports_completed.events;
    }
    return events.filter((ev) => ev.status === "completed" && Boolean(ev.report));
  }, [events, pagedViews.reports_completed]);

  const historyEvents = useMemo(() => {
    if (pagedViews.history.loaded) return pagedViews.history.events;
    return events.filter(
      (ev) =>
        !isPendingMySignoff(ev) && ev.status !== "pending_report_verification"
    );
  }, [events, isPendingMySignoff, pagedViews.history]);

  const detailEvent = useMemo(() => {
    if (!detailEventId) return null;
    // Prefer the active tab's list first so cached History never shadows fresh Inbox/Reports rows
    const activeList =
      activeTab === "inbox"
        ? pendingEvents
        : activeTab === "reports"
        ? [...reportVerifyEvents, ...completedReportEvents]
        : activeTab === "history"
        ? historyEvents
        : [];
    return (
      activeList.find((e) => e.id === detailEventId) ??
      allKnownEvents.find((e) => e.id === detailEventId) ??
      null
    );
  }, [
    detailEventId,
    activeTab,
    pendingEvents,
    reportVerifyEvents,
    completedReportEvents,
    historyEvents,
    allKnownEvents,
  ]);

  // Lazily check completed reports when deep-linking ?tab=reports&event=<id>
  useEffect(() => {
    if (
      loading ||
      !queueLoaded ||
      activeTab !== "reports" ||
      !detailEventId ||
      detailEvent ||
      !pagedViews.reports.loaded ||
      pagedViews.reports_completed.loaded ||
      attemptedCompletedReportEventRef.current === detailEventId
    ) {
      return;
    }
    attemptedCompletedReportEventRef.current = detailEventId;
    void fetchPagedView("reports_completed", { append: false });
  }, [
    loading,
    queueLoaded,
    activeTab,
    detailEventId,
    detailEvent,
    pagedViews.reports.loaded,
    pagedViews.reports_completed.loaded,
    fetchPagedView,
  ]);

  // Only treat ?event= as missing once both queue and active paged view(s) have loaded successfully
  const activeTabLoaded =
    !isPagedDeskTab(activeTab) ||
    (activeTab === "reports"
      ? pagedViews.reports.loaded && pagedViews.reports_completed.loaded
      : pagedViews[activeTab].loaded);

  useEffect(() => {
    if (
      loading ||
      !queueLoaded ||
      !activeTabLoaded ||
      !detailEventId ||
      detailEvent
    ) {
      return;
    }
    showNotice(
      `That event is no longer in your ${scopeLabel} queue or could not be found.`,
      "error"
    );
    updateUrlParams({ event: null }, "replace");
  }, [
    loading,
    queueLoaded,
    activeTabLoaded,
    detailEventId,
    detailEvent,
    scopeLabel,
    showNotice,
    updateUrlParams,
  ]);

  const handleApprove = async (ev: CampusEvent) => {
    try {
      setEventBusy(ev.id, true);
      const res = await stage2Api.approveEvent(scope, ev.id);
      await loadQueue();
      showNotice(
        res.allStage2Approved
          ? `"${ev.title}" cleared Stage 2 and moved to Principal / VP.`
          : `"${ev.title}" Stage 2 sign-off recorded; waiting on co-host review.`
      );
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : "Approval failed",
        "error"
      );
    } finally {
      setEventBusy(ev.id, false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingEvent) return;
    const trimmed = rejectionReason.trim();
    if (trimmed.length < 5) {
      setRejectError(
        "Please provide at least 5 characters explaining the rejection."
      );
      return;
    }

    const targetId = rejectingEvent.id;
    try {
      setEventBusy(targetId, true);
      setRejectError(null);
      await stage2Api.rejectEvent(scope, targetId, trimmed);
      const title = rejectingEvent.title;
      setRejectingEvent(null);
      setRejectionReason("");
      await loadQueue();
      showNotice(`Returned "${title}" to the organizer for revision.`);
    } catch (err: unknown) {
      setRejectError(err instanceof Error ? err.message : "Rejection failed");
    } finally {
      setEventBusy(targetId, false);
    }
  };

  const handleVerifyReport = async (
    ev: CampusEvent,
    decision: "verify" | "request_revision",
    remarks?: string
  ) => {
    const targetId = ev.id;
    const reportVersion =
      ev.report?.updated_at ?? ev.report?.submitted_at ?? null;
    try {
      setEventBusy(targetId, true);
      const result = await stage2Api.verifyReport(
        scope,
        targetId,
        decision,
        remarks,
        reportVersion
      );
      setStaleVerifiedReportIds((prev) => new Set(prev).add(targetId));
      if (decision === "request_revision") {
        setRevisingReportEvent((current) => {
          if (current?.id !== targetId) return current;
          setRevisionRemarks("");
          setRevisionError(null);
          return null;
        });
      }
      const refreshStatus = await loadQueue();
      if (refreshStatus === "error") {
        showNotice(
          `Report verification for "${ev.title}" was saved, but the queue failed to refresh. Please refresh.`,
          "error"
        );
        return;
      }
      showNotice(
        decision === "verify"
          ? result.allVerified
            ? `Closure report for "${ev.title}" verified by all hosts and forwarded to Principal/VP.`
            : `Closure report for "${ev.title}" host verification saved; awaiting remaining hosts.`
          : `Returned "${ev.title}" closure report for revision.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Report verification failed";
      if (decision === "request_revision") {
        setRevisionError(msg);
      } else {
        showNotice(msg, "error");
      }
    } finally {
      setEventBusy(targetId, false);
    }
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingReportEvent) return;
    const trimmed = revisionRemarks.trim();
    if (trimmed.length < 5) {
      setRevisionError(
        "Please provide at least 5 characters explaining the revision."
      );
      return;
    }
    setRevisionError(null);
    await handleVerifyReport(revisingReportEvent, "request_revision", trimmed);
  };

  const detailBackLabel =
    activeTab === "reports"
      ? "Closure Reports"
      : activeTab === "history"
      ? "Reviewed History"
      : activeTab === extraTabId
      ? extraTabLabel
      : "Review Inbox";

  if (loading) {
    return (
      <div className="w-full h-[calc(100vh-3.5rem)] flex items-center justify-center bg-white">
        <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="w-full h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row overflow-hidden bg-white relative">
      {notice && (
        <NotificationBanner
          variant="toast"
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      {renderSidebar({
        activeTab,
        onTabChange: handleTabChange,
        pendingCount: summary?.inbox ?? pendingEvents.length,
        reportCount: summary?.reports ?? reportVerifyEvents.length,
        historyCount: summary?.history ?? historyEvents.length,
        entityCount: getEntityCount(summary, scopedEntities.length),
        mobileDetailView: Boolean(detailEvent),
      })}

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
        {detailEvent ? (
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {isPendingMySignoff(detailEvent) && (
              <div className="border-b border-indigo-200/70 bg-indigo-50/60 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-medium text-indigo-900">
                  {detailSignoffLabel}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyEventIds.has(detailEvent.id)}
                    onClick={() => {
                      setRejectingEvent(detailEvent);
                      setRejectionReason("");
                      setRejectError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyEventIds.has(detailEvent.id)}
                    onClick={() => handleApprove(detailEvent)}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {busyEventIds.has(detailEvent.id)
                        ? "Saving..."
                        : "Approve"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {detailEvent.status === "pending_report_verification" &&
              Boolean(detailEvent.report) && (
                <div className="border-b border-teal-200/70 bg-teal-50/60 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-medium text-teal-900">
                    {detailReportLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    {staleVerifiedReportIds.has(detailEvent.id) ? (
                      <span className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 whitespace-nowrap">
                        Saved (Refresh Queue)
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busyEventIds.has(detailEvent.id)}
                          onClick={() => {
                            setRevisingReportEvent(detailEvent);
                            setRevisionRemarks("");
                            setRevisionError(null);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-amber-200 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Request Revision</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyEventIds.has(detailEvent.id)}
                          onClick={() => handleVerifyReport(detailEvent, "verify")}
                          className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {busyEventIds.has(detailEvent.id)
                              ? "Saving..."
                              : "Verify Report"}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

            <InternalEventDetailView
              event={detailEvent}
              coordinator={null}
              backHref={basePath}
              backLabel={detailBackLabel}
              onBack={handleCloseEventDetail}
              embedded
            />
          </div>
        ) : (
          <>
            {activeTab === "inbox" && (
              <Stage2InboxView
                pendingEvents={pendingEvents}
                busyEventIds={busyEventIds}
                refreshing={refreshing}
                onRefresh={() => loadQueue(true)}
                onSelectEvent={handleOpenEventDetail}
                onApprove={handleApprove}
                onOpenReject={(ev) => {
                  setRejectingEvent(ev);
                  setRejectionReason("");
                  setRejectError(null);
                }}
                onNavigateReports={() => handleTabChange("reports")}
                onNavigateHistory={() => handleTabChange("history")}
                reportCount={summary?.reports ?? reportVerifyEvents.length}
                historyCount={summary?.history ?? historyEvents.length}
                emptyDescription={emptyInboxDescription}
                totalCount={summary?.inbox ?? null}
                hasMore={pagedViews.inbox.hasMore}
                isLoadingMore={pagedViews.inbox.isLoadingMore}
                onLoadMore={() => void fetchPagedView("inbox", { append: true })}
              />
            )}

            {activeTab === "reports" && (
              <Stage2ReportsView
                reportEvents={reportVerifyEvents}
                completedReportEvents={completedReportEvents}
                busyEventIds={busyEventIds}
                staleVerifiedReportIds={staleVerifiedReportIds}
                refreshing={refreshing}
                onRefresh={() => loadQueue(true)}
                onSelectEvent={handleOpenEventDetail}
                onVerifyReport={(ev) => handleVerifyReport(ev, "verify")}
                onOpenRevision={(ev) => {
                  setRevisingReportEvent(ev);
                  setRevisionRemarks("");
                  setRevisionError(null);
                }}
                onReportFilterChange={(filter) => {
                  if (
                    filter === "completed" &&
                    !pagedViewsRef.current.reports_completed.loaded
                  ) {
                    void fetchPagedView("reports_completed", { append: false });
                  }
                }}
                emptyPendingDescription={emptyReportsDescription}
                showCommunityBadge={showCommunityBadge}
                totalPendingCount={summary?.reports ?? null}
                totalCompletedCount={summary?.reportsCompleted ?? null}
                hasMorePending={pagedViews.reports.hasMore}
                isLoadingMorePending={pagedViews.reports.isLoadingMore}
                onLoadMorePending={() =>
                  void fetchPagedView("reports", { append: true })
                }
                hasMoreCompleted={pagedViews.reports_completed.hasMore}
                isLoadingMoreCompleted={
                  pagedViews.reports_completed.isLoadingMore
                }
                onLoadMoreCompleted={() =>
                  void fetchPagedView("reports_completed", { append: true })
                }
              />
            )}

            {activeTab === "history" && (
              <Stage2HistoryView
                scope={scope}
                historyEvents={historyEvents}
                refreshing={refreshing}
                onRefresh={() => loadQueue(true)}
                onSelectEvent={handleOpenEventDetail}
                searchQuery={historySearch}
                onSearchChange={handleHistorySearchChange}
                statusFilter={historyStatusFilter}
                onStatusFilterChange={setHistoryStatusFilter}
                totalCount={summary?.history ?? null}
                hasMore={pagedViews.history.hasMore}
                isLoadingMore={pagedViews.history.isLoadingMore}
                onLoadMore={() =>
                  void fetchPagedView("history", { append: true })
                }
              />
            )}

            {activeTab === extraTabId && (
              <ExtraTab
                entities={scopedEntities}
                events={events}
                pendingEvents={pendingEvents}
                entityCounts={summary?.byEntity ?? null}
                refreshing={refreshing}
                reloadQueue={loadQueue}
                showNotice={showNotice}
              />
            )}
          </>
        )}
      </div>

      {/* Mandatory Rejection Reason Modal */}
      <Modal
        isOpen={Boolean(rejectingEvent)}
        onClose={() => setRejectingEvent(null)}
        title="Return Proposal for Revision"
        description={rejectingEvent?.title}
        disabled={Boolean(rejectingEvent && busyEventIds.has(rejectingEvent.id))}
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          {rejectError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {rejectError}
            </div>
          )}

          <div>
            <label
              htmlFor={rejectionTextareaId}
              className="block text-xs font-semibold text-zinc-900 mb-1.5"
            >
              Rejection Remarks <span className="text-rose-500">*</span>
            </label>
            <textarea
              id={rejectionTextareaId}
              rows={3}
              required
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Explain what the organizer should revise before resubmitting..."
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectingEvent(null)}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!rejectingEvent || busyEventIds.has(rejectingEvent.id)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {rejectingEvent && busyEventIds.has(rejectingEvent.id)
                ? "Returning..."
                : "Confirm Rejection"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Closure Report Revision Remarks Modal */}
      <RevisionRemarksModal
        isOpen={Boolean(revisingReportEvent)}
        onClose={() => setRevisingReportEvent(null)}
        eventTitle={revisingReportEvent?.title}
        remarks={revisionRemarks}
        onRemarksChange={setRevisionRemarks}
        onSubmit={handleRevisionSubmit}
        error={revisionError}
        isSubmitting={Boolean(
          revisingReportEvent && busyEventIds.has(revisingReportEvent.id)
        )}
        textareaId={revisionTextareaId}
      />
    </div>
  );
}

export function Stage2Desk<TExtraTab extends string, TEntity>(
  props: Stage2DeskProps<TExtraTab, TEntity>
) {
  return (
    <Suspense
      fallback={
        <div className="w-full h-[calc(100vh-3.5rem)] flex items-center justify-center bg-white">
          <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <Stage2DeskInner {...props} />
    </Suspense>
  );
}
