"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, FileCheck2, XCircle } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import type { CampusEvent, Department } from "@/types/database";
import {
  stage2Api,
  type Stage2EventsView,
  type Stage2HistoryStatusFilter,
  type Stage2SummaryResponse,
} from "@/features/stage2/api";
import { NotificationBanner, type NotificationType } from "@/components/ui/notification-banner";
import { Modal } from "@/components/ui/modal";
import { RevisionRemarksModal } from "@/components/revision-remarks-modal";
import { HodNavSidebar, type HodDeskTab } from "./hod-nav-sidebar";
import { HodInboxView } from "./hod-inbox-view";
import { HodReportsView } from "./hod-reports-view";
import { HodHistoryView } from "./hod-history-view";
import { HodDepartmentView } from "./hod-department-view";

const InternalEventDetailView = dynamic(
  () =>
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

const VALID_TABS: HodDeskTab[] = ["inbox", "reports", "history", "department"];

function isValidHodTab(tab: string | null): tab is HodDeskTab {
  return tab !== null && VALID_TABS.includes(tab as HodDeskTab);
}

function HodDeskInner() {
  const { user, refreshSession } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const activeTab: HodDeskTab = isValidHodTab(tabParam) ? tabParam : "inbox";
  const detailEventId = searchParams.get("event");

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [scopedDepartments, setScopedDepartments] = useState<Department[]>([]);
  const [summary, setSummary] = useState<Stage2SummaryResponse | null>(null);
  const [pagedViews, setPagedViews] = useState<Record<Stage2EventsView, PagedViewState>>({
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
  const inFlightAppendSeqRef = useRef<Partial<Record<Stage2EventsView, number>>>({});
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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyEventIds, setBusyEventIds] = useState<Set<string>>(() => new Set());
  const [staleVerifiedReportIds, setStaleVerifiedReportIds] = useState<Set<string>>(
    () => new Set()
  );
  const [togglingDeptId, setTogglingDeptId] = useState<string | null>(null);

  const [rejectingEvent, setRejectingEvent] = useState<CampusEvent | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [revisingReportEvent, setRevisingReportEvent] = useState<CampusEvent | null>(
    null
  );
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
        const data = await stage2Api.getEvents("hod", {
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
              : "Failed to load paged HOD events.",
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
    [showNotice]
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
          stage2Api.getQueue("hod"),
          stage2Api.getSummary("hod").catch(() => null),
          ...viewsToRefresh.map((v) =>
            fetchPagedView(v, { append: false, preserveCursorOnError: true })
          ),
        ]);
        if (reqSeq !== queueRequestSeqRef.current) {
          return "superseded";
        }
        setEvents(res.events || []);
        setScopedDepartments(res.scopedDepartments || []);
        if (summaryRes) {
          setSummary(summaryRes);
        }
        const reportsIdx = viewsToRefresh.indexOf("reports");
        const reportsRefreshFailed =
          reportsIdx !== -1 && viewResults[reportsIdx] === "error";
        if (!reportsRefreshFailed) {
          setStaleVerifiedReportIds(new Set());
        }
        return reportsRefreshFailed ? "error" : "ok";
      } catch (err: unknown) {
        if (reqSeq !== queueRequestSeqRef.current) {
          return "superseded";
        }
        showNotice(
          err instanceof Error ? err.message : "Failed to load HOD queue",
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
    [fetchPagedView, showNotice]
  );

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (
      (activeTab === "inbox" ||
        activeTab === "reports" ||
        activeTab === "history") &&
      !pagedViewsRef.current[activeTab].loaded
    ) {
      void fetchPagedView(activeTab, { append: false });
    }
  }, [activeTab, fetchPagedView]);

  useEffect(() => {
    if (!historyFiltersMountedRef.current) {
      historyFiltersMountedRef.current = true;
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
    (tab: HodDeskTab) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("event");
      if (tab === "inbox") {
        params.delete("tab");
      } else {
        params.set("tab", tab);
      }
      const qs = params.toString();
      router.replace(qs ? `/hod?${qs}` : "/hod", { scroll: false });
    },
    [router, searchParams]
  );

  const handleOpenEventDetail = useCallback(
    (ev: CampusEvent) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("event", ev.id);
      router.push(`/hod?${params.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  const handleCloseEventDetail = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("event");
    const qs = params.toString();
    router.replace(qs ? `/hod?${qs}` : "/hod", { scroll: false });
  }, [router, searchParams]);

  const ownedIds = useMemo(
    () => new Set(scopedDepartments.map((d) => d.id)),
    [scopedDepartments]
  );

  const isPendingMySignoff = useCallback(
    (ev: CampusEvent) => {
      if (ev.status !== "pending_stage2") return false;
      const rows = ev.stage2_approvals || [];
      return rows.some(
        (row) =>
          row.approval_status === "pending" &&
          row.entity_type === "department" &&
          row.department_id &&
          ownedIds.has(row.department_id)
      );
    },
    [ownedIds]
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

  const handleApprove = async (ev: CampusEvent) => {
    try {
      setEventBusy(ev.id, true);
      const res = await stage2Api.approveEvent("hod", ev.id);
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
      await stage2Api.rejectEvent("hod", targetId, trimmed);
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
      await stage2Api.verifyReport(
        "hod",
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
          `Report verification for "${ev.title}" was saved, but the queue failed to refresh — please refresh.`,
          "error"
        );
        return;
      }
      showNotice(
        decision === "verify"
          ? `Closure report for "${ev.title}" verified.`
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

  const handleToggleActingHod = async (dept: Department) => {
    try {
      setTogglingDeptId(dept.id);
      const nextState = !dept.is_acting_hod_active;
      await stage2Api.toggleActingHod(dept.id, nextState);
      await Promise.all([loadQueue(), refreshSession(true)]);
      showNotice(
        nextState
          ? `Acting HOD cover enabled for ${dept.code}.`
          : `Acting HOD cover disabled; primary HOD duties active for ${dept.code}.`
      );
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : "Failed to toggle Acting HOD",
        "error"
      );
    } finally {
      setTogglingDeptId(null);
    }
  };

  const detailBackLabel =
    activeTab === "reports"
      ? "Closure Reports"
      : activeTab === "history"
      ? "Reviewed History"
      : activeTab === "department"
      ? "Department & Team"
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

      <HodNavSidebar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        pendingCount={summary?.inbox ?? pendingEvents.length}
        reportCount={summary?.reports ?? reportVerifyEvents.length}
        historyCount={summary?.history ?? historyEvents.length}
        departmentsCount={summary?.departments ?? scopedDepartments.length}
        mobileDetailView={Boolean(detailEvent)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
        {detailEvent ? (
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {isPendingMySignoff(detailEvent) && (
              <div className="border-b border-indigo-200/70 bg-indigo-50/60 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-medium text-indigo-900">
                  Stage 2 Department Sign-Off required for this proposal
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
                    className="px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyEventIds.has(detailEvent.id)}
                    onClick={() => handleApprove(detailEvent)}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {busyEventIds.has(detailEvent.id)
                        ? "Saving..."
                        : "Approve Stage 2"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {detailEvent.status === "pending_report_verification" &&
              Boolean(detailEvent.report) && (
                <div className="border-b border-teal-200/70 bg-teal-50/60 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-medium text-teal-900">
                    Closure report awaiting department verification
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyEventIds.has(detailEvent.id)}
                      onClick={() => {
                        setRevisingReportEvent(detailEvent);
                        setRevisionRemarks("");
                        setRevisionError(null);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-amber-200 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Request Revision</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyEventIds.has(detailEvent.id)}
                      onClick={() => handleVerifyReport(detailEvent, "verify")}
                      className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>
                        {busyEventIds.has(detailEvent.id)
                          ? "Saving..."
                          : "Verify Report"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

            <InternalEventDetailView
              event={detailEvent}
              coordinator={null}
              backHref="/hod"
              backLabel={detailBackLabel}
              onBack={handleCloseEventDetail}
              embedded
            />
          </div>
        ) : (
          <>
            {activeTab === "inbox" && (
              <HodInboxView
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
                totalCount={summary?.inbox ?? null}
                hasMore={pagedViews.inbox.hasMore}
                isLoadingMore={pagedViews.inbox.isLoadingMore}
                onLoadMore={() => void fetchPagedView("inbox", { append: true })}
              />
            )}

            {activeTab === "reports" && (
              <HodReportsView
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
              <HodHistoryView
                historyEvents={historyEvents}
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

            {activeTab === "department" && (
              <HodDepartmentView
                departments={scopedDepartments}
                currentUserId={user?.id}
                togglingDeptId={togglingDeptId}
                onToggleActingHod={handleToggleActingHod}
                onNotify={showNotice}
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
              htmlFor="hod-rejection-remarks"
              className="block text-xs font-semibold text-zinc-900 mb-1.5"
            >
              Rejection Remarks <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="hod-rejection-remarks"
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
        textareaId="hod-revision-remarks"
      />
    </div>
  );
}

export function HodDesk() {
  return (
    <Suspense
      fallback={
        <div className="w-full h-[calc(100vh-3.5rem)] flex items-center justify-center bg-white">
          <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <HodDeskInner />
    </Suspense>
  );
}
