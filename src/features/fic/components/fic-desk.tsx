"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, FileCheck2, XCircle } from "lucide-react";
import type { CampusEvent, Community } from "@/types/database";
import { stage2Api } from "@/features/stage2/api";
import {
  NotificationBanner,
  type NotificationType,
} from "@/components/ui/notification-banner";
import { Modal } from "@/components/ui/modal";
import { RevisionRemarksModal } from "@/components/revision-remarks-modal";
import { FicNavSidebar, type FicDeskTab } from "./fic-nav-sidebar";
import { FicInboxView } from "./fic-inbox-view";
import { FicReportsView } from "./fic-reports-view";
import { FicHistoryView } from "./fic-history-view";
import { FicCommunitiesView } from "./fic-communities-view";

const InternalEventDetailView = dynamic(() =>
  import("@/features/events/components/internal-event-detail-view").then(
    (m) => m.InternalEventDetailView
  )
);

const VALID_TABS: FicDeskTab[] = ["inbox", "reports", "history", "communities"];

function isValidFicTab(tab: string | null): tab is FicDeskTab {
  return tab !== null && VALID_TABS.includes(tab as FicDeskTab);
}

function FicDeskInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const activeTab: FicDeskTab = isValidFicTab(tabParam) ? tabParam : "inbox";
  const detailEventId = searchParams.get("event");

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [scopedCommunities, setScopedCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [queueLoaded, setQueueLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyEventIds, setBusyEventIds] = useState<Set<string>>(() => new Set());
  const [staleVerifiedReportIds, setStaleVerifiedReportIds] = useState<Set<string>>(
    () => new Set()
  );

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
  const pendingParamsRef = useRef<URLSearchParams | null>(null);

  useEffect(() => {
    pendingParamsRef.current = new URLSearchParams(searchParams.toString());
  }, [searchParams]);

  const updateUrlParams = useCallback(
    (
      updates: Record<string, string | null>,
      mode: "push" | "replace" = "replace"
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
      const target = qs ? `/fic?${qs}` : "/fic";
      if (mode === "push") {
        router.push(target, { scroll: false });
      } else {
        router.replace(target, { scroll: false });
      }
    },
    [router, searchParams]
  );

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

  const loadQueue = useCallback(
    async (isManualRefresh = false): Promise<"ok" | "superseded" | "error"> => {
      const reqSeq = ++queueRequestSeqRef.current;
      if (isManualRefresh) setRefreshing(true);
      try {
        const res = await stage2Api.getQueue("fic");
        if (reqSeq !== queueRequestSeqRef.current) {
          return "superseded";
        }
        setEvents(res.events || []);
        setScopedCommunities(res.scopedCommunities || []);
        setStaleVerifiedReportIds(new Set());
        setQueueLoaded(true);
        return "ok";
      } catch (err: unknown) {
        if (reqSeq !== queueRequestSeqRef.current) {
          return "superseded";
        }
        showNotice(
          err instanceof Error ? err.message : "Failed to load FIC queue",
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
    [showNotice]
  );

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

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
    (tab: FicDeskTab) => {
      updateUrlParams(
        { tab: tab === "inbox" ? null : tab, event: null },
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
    () => new Set(scopedCommunities.map((c) => c.id)),
    [scopedCommunities]
  );

  const isPendingMySignoff = useCallback(
    (ev: CampusEvent) => {
      if (ev.status !== "pending_stage2") return false;
      const rows = ev.stage2_approvals || [];
      return rows.some(
        (row) =>
          row.approval_status === "pending" &&
          row.entity_type === "community" &&
          row.community_id &&
          ownedIds.has(row.community_id)
      );
    },
    [ownedIds]
  );

  const pendingEvents = useMemo(
    () => events.filter(isPendingMySignoff),
    [events, isPendingMySignoff]
  );

  const reportVerifyEvents = useMemo(
    () =>
      events.filter(
        (ev) => ev.status === "pending_report_verification" && Boolean(ev.report)
      ),
    [events]
  );

  const completedReportEvents = useMemo(
    () => events.filter((ev) => ev.status === "completed" && Boolean(ev.report)),
    [events]
  );

  const historyEvents = useMemo(
    () =>
      events.filter(
        (ev) =>
          !isPendingMySignoff(ev) && ev.status !== "pending_report_verification"
      ),
    [events, isPendingMySignoff]
  );

  const detailEvent = useMemo(
    () =>
      detailEventId ? events.find((e) => e.id === detailEventId) ?? null : null,
    [detailEventId, events]
  );

  useEffect(() => {
    if (loading || !queueLoaded || !detailEventId || detailEvent) return;
    showNotice(
      "That event is no longer in your FIC queue or could not be found.",
      "error"
    );
    updateUrlParams({ event: null }, "replace");
  }, [loading, queueLoaded, detailEventId, detailEvent, showNotice, updateUrlParams]);

  const handleApprove = async (ev: CampusEvent) => {
    try {
      setEventBusy(ev.id, true);
      const res = await stage2Api.approveEvent("fic", ev.id);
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
      await stage2Api.rejectEvent("fic", targetId, trimmed);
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
        "fic",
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

  const detailBackLabel =
    activeTab === "reports"
      ? "Closure Reports"
      : activeTab === "history"
      ? "Reviewed History"
      : activeTab === "communities"
      ? "Communities"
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

      <FicNavSidebar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        pendingCount={pendingEvents.length}
        reportCount={reportVerifyEvents.length}
        historyCount={historyEvents.length}
        communitiesCount={scopedCommunities.length}
        mobileDetailView={Boolean(detailEvent)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
        {detailEvent ? (
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {isPendingMySignoff(detailEvent) && (
              <div className="border-b border-indigo-200/70 bg-indigo-50/60 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-medium text-indigo-900">
                  Stage 2 Community Sign-Off required for this proposal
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
                    Closure report awaiting community verification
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
              backHref="/fic"
              backLabel={detailBackLabel}
              onBack={handleCloseEventDetail}
              embedded
            />
          </div>
        ) : (
          <>
            {activeTab === "inbox" && (
              <FicInboxView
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
                reportCount={reportVerifyEvents.length}
                historyCount={historyEvents.length}
              />
            )}

            {activeTab === "reports" && (
              <FicReportsView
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
              />
            )}

            {activeTab === "history" && (
              <FicHistoryView
                historyEvents={historyEvents}
                refreshing={refreshing}
                onRefresh={() => loadQueue(true)}
                onSelectEvent={handleOpenEventDetail}
              />
            )}

            {activeTab === "communities" && (
              <FicCommunitiesView
                communities={scopedCommunities}
                events={events}
                pendingEvents={pendingEvents}
                refreshing={refreshing}
                onRefresh={() => loadQueue(true)}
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
              htmlFor="fic-rejection-remarks"
              className="block text-xs font-semibold text-zinc-900 mb-1.5"
            >
              Rejection Remarks <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="fic-rejection-remarks"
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
        textareaId="fic-revision-remarks"
      />
    </div>
  );
}

export function FicDesk() {
  return (
    <Suspense
      fallback={
        <div className="w-full h-[calc(100vh-3.5rem)] flex items-center justify-center bg-white">
          <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <FicDeskInner />
    </Suspense>
  );
}
