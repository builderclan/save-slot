"use client";

import { useEffect, useState, useCallback, useMemo, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CampusEvent,
  Community,
  ConflictCheckResult,
  Department,
  UserProfile,
  Venue,
} from "@/types/database";
import { legacyAudienceToSelection } from "@/lib/conflicts/audience";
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
import { principalApi } from "../api";
import { conflictsApi } from "@/features/conflicts/api";
import { ApiException } from "@/lib/api-client";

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
  user,
}: PrincipalClientDeskProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Mobile split view state
  const [mobileDetailView, setMobileDetailView] = useState(false);

  // Tab synchronization via URL query parameters
  const tabParam = searchParams.get("tab");
  const resolvedTab = tabParam === "governance" ? "departments" : tabParam;
  const activeTab: PrincipalDeskTab = isValidPrincipalTab(resolvedTab) ? resolvedTab : "inbox";
  const detailEventId = searchParams.get("event");
  const pendingParamsRef = useRef<URLSearchParams | null>(null);
  const searchParamsStr = searchParams.toString();

  useEffect(() => {
    pendingParamsRef.current = null;
  }, [searchParamsStr]);

  const getNextParams = useCallback(
    () => new URLSearchParams((pendingParamsRef.current ?? searchParams).toString()),
    [searchParams],
  );

  const handleTabChange = useCallback(
    (tab: PrincipalDeskTab) => {
      const params = getNextParams();
      params.delete("event");
      if (tab === "inbox") {
        params.delete("tab");
      } else {
        params.set("tab", tab);
      }
      pendingParamsRef.current = params;
      const qs = params.toString();
      router.replace(qs ? `/principal?${qs}` : "/principal", { scroll: false });
      setMobileDetailView(false);
    },
    [getNextParams, router]
  );

  const handleOpenEventDetail = useCallback(
    (ev: CampusEvent) => {
      const params = getNextParams();
      params.set("event", ev.id);
      pendingParamsRef.current = params;
      router.push(`/principal?${params.toString()}`, { scroll: false });
    },
    [getNextParams, router]
  );

  const handleCloseEventDetail = useCallback(() => {
    const params = getNextParams();
    params.delete("event");
    pendingParamsRef.current = params;
    const qs = params.toString();
    router.replace(qs ? `/principal?${qs}` : "/principal", { scroll: false });
  }, [getNextParams, router]);

  const [events, setEvents] = useState<CampusEvent[]>(initialEvents);
  const [departments, setDepartments] = useState<Department[]>(initialDepartments);
  const [communities, setCommunities] = useState<Community[]>(initialCommunities);
  const [venues, setVenues] = useState<Venue[]>(initialVenues);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>(initialStaffUsers);
  const mutationVersionRef = useRef(0);

  const showToastRef = useRef<(message: string, type?: NotificationType) => void>(
    () => {},
  );

  const loadExecutiveQueue = useCallback(async () => {
    const capturedVersion = mutationVersionRef.current;
    try {
      const data = await principalApi.getQueue();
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
  }, []);

  useEffect(() => {
    if (!hasInitialQueueData) {
      loadExecutiveQueue();
    }
  }, [hasInitialQueueData, loadExecutiveQueue]);

  // Selected event for split view
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => {
    const firstPending = initialEvents.find((e) => e.status === "pending_executive");
    return firstPending?.id || initialEvents[0]?.id || null;
  });

  // Active conflict state for the selected pending event
  const [activeConflictResult, setActiveConflictResult] = useState<ConflictCheckResult | null>(null);
  const [activeConflictError, setActiveConflictError] = useState<string | null>(null);
  const [checkingActiveConflict, setCheckingActiveConflict] = useState(false);

  // College Event, Override & Rejection modals
  const [showCollegeEventModal, setShowCollegeEventModal] = useState(false);
  const [leadOverrideTargetId, setLeadOverrideTargetId] = useState<string | null>(null);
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

  // Search & Filter states for Calendar & History tabs
  const [calendarSearch, setCalendarSearch] = useState("");
  const [calendarCategoryFilter, setCalendarCategoryFilter] = useState("all");
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState<"all" | "published" | "rejected">("all");

  // Derived subsets
  const pendingEvents = useMemo(() => {
    return events.filter((e) => e.status === "pending_executive");
  }, [events]);

  const reportVerificationEvents = useMemo(() => {
    return events.filter((e) => e.status === "pending_report_verification");
  }, [events]);

  const completedReportEvents = useMemo(() => {
    return events.filter((e) => e.status === "completed" && Boolean(e.report));
  }, [events]);

  const [nowTimestamp, setNowTimestamp] = useState<number>(0);
  useEffect(() => {
    setNowTimestamp(Date.now());
  }, []);

  const approvedEvents = useMemo(() => {
    return [...events]
      .filter((e) => e.status === "published")
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  }, [events]);

  const activeApprovedEvents = useMemo(() => {
    return approvedEvents.filter((e) => {
      if (!e.end_time || !nowTimestamp) return true;
      return new Date(e.end_time).getTime() >= nowTimestamp;
    });
  }, [approvedEvents, nowTimestamp]);

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    events.filter((e) => e.status === "published").forEach((e) => {
      if (e.category) cats.add(e.category);
    });
    return ["all", ...Array.from(cats)];
  }, [events]);

  const historyEvents = useMemo(() => {
    return [...events]
      .filter((e) => e.status === "published" || e.status === "rejected")
      .sort((a, b) => {
        const timeA = new Date(a.updated_at || a.created_at || a.start_time).getTime();
        const timeB = new Date(b.updated_at || b.created_at || b.start_time).getTime();
        return timeB - timeA;
      });
  }, [events]);

  const historyCounts = useMemo(() => {
    const published = events.filter((e) => e.status === "published").length;
    const rejected = events.filter((e) => e.status === "rejected").length;
    return {
      all: published + rejected,
      published,
      rejected,
    };
  }, [events]);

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
      if (historyStatusFilter !== "all" && ev.status !== historyStatusFilter) return false;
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
    return events.find((e) => e.id === selectedEventId) || pendingEvents[0] || null;
  }, [events, selectedEventId, pendingEvents]);

  // Dynamically verify venue conflict for the active inspected event
  useEffect(() => {
    let isMounted = true;
    async function verifyConflict() {
      if (!activeEvent || !activeEvent.venue_id) {
        setActiveConflictResult(null);
        setActiveConflictError(null);
        return;
      }
      setActiveConflictResult(null);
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
        }
      } catch (err) {
        console.error("Conflict check error:", err);
        if (isMounted) {
          setActiveConflictResult(null);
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

  // Approve action (with explicit 7-day policy override gate)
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
      const targetEvent = events.find((e) => e.id === eventId);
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

      const remaining = pendingEvents.filter((e) => e.id !== eventId);
      if (remaining.length > 0) {
        setSelectedEventId(remaining[0].id);
      } else {
        setSelectedEventId(null);
        setMobileDetailView(false);
      }

      setLeadOverrideTargetId(null);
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
        pendingCount={pendingEvents.length}
        approvedCount={activeApprovedEvents.length}
        reportCount={reportVerificationEvents.length}
        historyCount={historyEvents.length}
        departmentsCount={departments.length}
        communitiesCount={communities.length}
        userName={user?.fullName || user?.email}
        mobileDetailView={mobileDetailView}
        onCreateCollegeEvent={() => setShowCollegeEventModal(true)}
      />

      {/* WORKSPACE CONTENT AREA */}
      <div className="flex-1 flex min-w-0 h-full overflow-hidden bg-white">
        {detailEventId && events.find((e) => e.id === detailEventId) ? (
          <InternalEventDetailView
            event={events.find((e) => e.id === detailEventId)!}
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
            checkingActiveConflict={checkingActiveConflict}
            activeConflictResult={activeConflictResult}
            activeConflictError={activeConflictError}
            campusTimezone={campusTimezone}
            onInspectLiveNotice={handleOpenEventDetail}
            onOpenReject={handleOpenReject}
            onSuggestReschedule={handleSuggestReschedule}
            onApprove={handleApprove}
            actionInProgress={actionInProgress}
            onNavigateSchedule={() => handleTabChange("master-schedule")}
            onNavigateHistory={() => handleTabChange("history")}
            approvedCount={activeApprovedEvents.length}
            historyCount={historyEvents.length}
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
          />
        )}

        {activeTab === "reports" && (
          <PrincipalReportsView
            reportEvents={reportVerificationEvents}
            completedReportEvents={completedReportEvents}
            onRefresh={loadExecutiveQueue}
            onNotify={(msg, type) => showToast(msg, type || "success")}
            onSelectEvent={handleOpenEventDetail}
          />
        )}

        {activeTab === "history" && (
          <PrincipalHistoryView
            filteredHistoryEvents={filteredHistoryEvents}
            allHistoryEvents={historyEvents}
            historyCounts={historyCounts}
            historyStatusFilter={historyStatusFilter}
            onStatusFilterChange={setHistoryStatusFilter}
            historySearch={historySearch}
            onSearchChange={setHistorySearch}
            onSelectEvent={handleOpenEventDetail}
          />
        )}

        {(activeTab === "departments" || activeTab === "communities") && (
          <PrincipalGovernanceView
            section={activeTab}
            departments={departments}
            communities={communities}
            onRefresh={loadExecutiveQueue}
            onNotify={(msg, type) => showToast(msg, type || "success")}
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

      {/* 7-DAY ADVANCE NOTICE OVERRIDE MODAL */}
      <Modal
        isOpen={Boolean(leadOverrideTargetId)}
        onClose={() => setLeadOverrideTargetId(null)}
        title="Confirm 7-Day Notice Policy Override"
        disabled={Boolean(leadOverrideTargetId && actionInProgress === leadOverrideTargetId)}
        className="border-amber-200"
      >
        <p className="text-xs text-zinc-600 leading-relaxed">
          You are overriding the 7-day advance notice policy. This executive override and your reason will be logged in the audit trail and printable report.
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
            onClick={() => setLeadOverrideTargetId(null)}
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
