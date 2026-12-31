"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Plus, AlertTriangle, FileCheck2, Pencil, Send, Ban, Trash2, Loader2 } from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { Button } from "@/components/ui/button";
import { NotificationBanner } from "@/components/ui/notification-banner";
import type { SelectOption } from "@/components/ui/select";
import {
  isActionRequired,
  isReportDue,
  matchesStatusFilter,
  useLeadWorkspace,
  type LeadStatusFilter,
} from "@/features/lead/hooks/use-lead-workspace";
import {
  LeadNavSidebar,
  type LeadNavCounts,
} from "@/features/lead/components/lead-nav-sidebar";
import { LeadFilterBar } from "@/features/lead/components/lead-filter-bar";
import { LeadEventsList } from "@/features/lead/components/lead-events-list";
import LeadLoading from "./loading";

const LeadWithdrawModal = dynamic(
  () => import("@/features/lead/components/lead-withdraw-modal").then((m) => m.LeadWithdrawModal),
  { ssr: false }
);
const LeadCancelEventModal = dynamic(
  () => import("@/features/lead/components/lead-cancel-event-modal").then((m) => m.LeadCancelEventModal),
  { ssr: false }
);
const LeadRejectionNoticeModal = dynamic(
  () => import("@/features/lead/components/lead-rejection-notice-modal").then((m) => m.LeadRejectionNoticeModal),
  { ssr: false }
);
const ProposeEventModal = dynamic(
  () => import("@/features/lead/components/propose-event-modal").then((m) => m.ProposeEventModal),
  { ssr: false }
);
const ClosureReportModal = dynamic(
  () => import("@/features/lead/components/closure-report-modal").then((m) => m.ClosureReportModal),
  { ssr: false }
);
const InternalEventDetailView = dynamic(
  () =>
    import("@/features/events/components/internal-event-detail-view").then(
      (m) => m.InternalEventDetailView
    ),
  { ssr: false }
);

const SECTION_META: Record<
  LeadStatusFilter,
  { title: string; subtitle: string }
> = {
  all: {
    title: "All Proposals",
    subtitle: "Action-required items pinned first, followed by upcoming and past events.",
  },
  action: {
    title: "Needs Action",
    subtitle: "Proposals needing revision, rescheduling, or an overdue closure report.",
  },
  pending: {
    title: "In Review",
    subtitle: "Proposals awaiting Stage 2 host, executive, or report verification.",
  },
  draft: {
    title: "Drafts",
    subtitle: "Saved proposals not yet submitted for review.",
  },
  published: {
    title: "Live on Campus",
    subtitle: "Approved events currently published on the campus calendar.",
  },
  completed: {
    title: "Completed",
    subtitle: "Concluded events with verified closure reports.",
  },
  cancelled: {
    title: "Cancelled",
    subtitle: "Events cancelled with their venue slots released.",
  },
};

function LeadWorkspaceContent() {
  const {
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
  } = useLeadWorkspace();

  const [closingReportEvent, setClosingReportEvent] = useState<CampusEvent | null>(null);
  const [duplicatingEvent, setDuplicatingEvent] = useState<CampusEvent | null>(null);

  const isExecutive = Boolean(user?.isPrincipal || user?.isVicePrincipal);

  const manageableDepartmentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const d of user?.hodDepartments || []) ids.add(d.id);
    for (const d of user?.teamDepartments || []) {
      if (d.memberRole === "coordinator") ids.add(d.id);
    }
    return ids;
  }, [user]);

  const manageableDepartments = useMemo(() => {
    if (isExecutive) return departments;
    if (departments.length > 0) {
      return departments.filter((d) => manageableDepartmentIds.has(d.id));
    }
    const seen = new Set<string>();
    return [
      ...(user?.teamDepartments || []).filter((d) => d.memberRole === "coordinator"),
      ...(user?.hodDepartments || []),
    ].filter((d) => {
      if (seen.has(d.id)) return false;
      seen.add(d.id);
      return true;
    });
  }, [isExecutive, departments, manageableDepartmentIds, user]);

  const canPropose =
    isExecutive ||
    (user?.leadCommunities?.length ?? 0) > 0 ||
    manageableDepartmentIds.size > 0;

  const canManageEvent = useCallback(
    (ev: CampusEvent): boolean => {
      if (isExecutive) return true;
      if (
        ev.community_id &&
        user?.leadCommunities?.some((c) => c.id === ev.community_id)
      ) {
        return true;
      }
      if (ev.department_id && manageableDepartmentIds.has(ev.department_id)) {
        return true;
      }
      return false;
    },
    [isExecutive, user, manageableDepartmentIds]
  );

  const canFileReport = useCallback(
    (ev: CampusEvent): boolean =>
      canManageEvent(ev) || Boolean(user && ev.coordinator_id === user.id),
    [canManageEvent, user]
  );

  const manageableDepartmentId = manageableDepartments[0]?.id;

  const navCounts = useMemo<LeadNavCounts>(
    () =>
      counts ?? {
        all: communityEvents.length,
        action: communityEvents.filter((e) => isActionRequired(e, now)).length,
        pending: communityEvents.filter((e) =>
          matchesStatusFilter(e, "pending", now)
        ).length,
        draft: communityEvents.filter((e) => matchesStatusFilter(e, "draft", now))
          .length,
        published: communityEvents.filter((e) =>
          matchesStatusFilter(e, "published", now)
        ).length,
        completed: communityEvents.filter((e) =>
          matchesStatusFilter(e, "completed", now)
        ).length,
        cancelled: communityEvents.filter((e) =>
          matchesStatusFilter(e, "cancelled", now)
        ).length,
      },
    [counts, communityEvents, now]
  );

  const clubSwitcherOptions = useMemo<SelectOption[]>(() => {
    if (!user?.leadCommunities || user.leadCommunities.length <= 1) return [];
    return user.leadCommunities.map((c) => {
      const actionCount = events.filter(
        (ev) => ev.community_id === c.id && isActionRequired(ev, now)
      ).length;
      return {
        value: c.id,
        label: c.name,
        description:
          actionCount > 0 ? `${actionCount} needing action` : undefined,
        icon:
          actionCount > 0 ? (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block"
            />
          ) : undefined,
      };
    });
  }, [user, events, now]);

  const handleOpenOverdueReport = useCallback(
    (overdueId: string) => {
      const match = events.find((ev) => ev.id === overdueId);
      if (match) {
        setClosingReportEvent(match);
      } else {
        handleStatusFilterChange("action");
      }
    },
    [events, handleStatusFilterChange]
  );

  const detailEvent = useMemo(() => {
    if (!detailEventId) return null;
    return (
      events.find((ev) => ev.id === detailEventId) ||
      (standaloneDetailEvent?.id === detailEventId
        ? standaloneDetailEvent
        : null)
    );
  }, [detailEventId, events, standaloneDetailEvent]);

  const openProposeModal = useCallback(() => {
    setEditingEvent(null);
    setIsProposeOpen(true);
  }, [setEditingEvent, setIsProposeOpen]);

  if (loading) {
    return <LeadLoading />;
  }

  const section = SECTION_META[statusFilter];
  const visibleOverdue = overdueReports.slice(0, 3);
  const remainingOverdueCount = Math.max(0, overdueReports.length - visibleOverdue.length);

  const detailCanManage = detailEvent ? canManageEvent(detailEvent) : false;
  const detailCanReport = detailEvent ? canFileReport(detailEvent) : false;
  const detailReportDue = detailEvent ? isReportDue(detailEvent, now) : false;
  const showDetailActionBar =
    detailEvent &&
    ((detailCanManage &&
      (detailEvent.status === "draft" ||
        detailEvent.status === "pending_stage2" ||
        detailEvent.status === "rejected" ||
        detailEvent.status === "needs_reschedule" ||
        (detailEvent.status === "published" && !detailEvent.report))) ||
      (detailCanReport &&
        (detailReportDue ||
          detailEvent.status === "pending_report_verification")));

  return (
    <div className="w-full h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row overflow-hidden bg-white relative">
      {actionNotice && (
        <NotificationBanner
          variant="toast"
          type={actionNotice.type}
          message={actionNotice.message}
          onClose={() => setActionNotice(null)}
        />
      )}

      {/* Left Collapsible SaaS Sidebar (matches /hod and /principal) */}
      <LeadNavSidebar
        activeStatus={statusFilter}
        onStatusChange={handleStatusFilterChange}
        counts={navCounts}
        clubName={assignedCommunity?.name || assignedDepartment?.name}
        clubOptions={clubSwitcherOptions}
        selectedClubId={assignedCommunity?.id}
        onClubChange={(id) => setSelectedCommunityId(id)}
        mobileDetailView={Boolean(detailEvent)}
      />

      {/* Main Content Pane */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
        {detailEvent ? (
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {showDetailActionBar && (
              <div className="border-b border-zinc-200/80 bg-zinc-50/80 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <span className="text-xs text-zinc-600">
                  {detailReportDue
                    ? "This event has ended — file its closure report to resume new submissions."
                    : detailEvent.status === "rejected" ||
                        detailEvent.status === "needs_reschedule"
                      ? "Reviewer feedback requires updates before resubmitting."
                      : detailEvent.status === "draft"
                        ? "Saved as draft — edit details or submit for Stage 2 review."
                        : "Organizer actions"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {detailCanReport &&
                    (detailReportDue ||
                      detailEvent.status === "pending_report_verification") && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setClosingReportEvent(detailEvent)}
                        leftIcon={<FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        {detailEvent.status === "pending_report_verification"
                          ? "Update report"
                          : "File report"}
                      </Button>
                    )}

                  {detailCanManage && detailEvent.status === "draft" && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleSubmitDraft(detailEvent)}
                      leftIcon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Submit
                    </Button>
                  )}

                  {detailCanManage &&
                    (detailEvent.status === "rejected" ||
                      detailEvent.status === "needs_reschedule") && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setEditingEvent(detailEvent);
                          setIsProposeOpen(true);
                        }}
                      >
                        {detailEvent.status === "needs_reschedule"
                          ? "Reschedule"
                          : "Revise"}
                      </Button>
                    )}

                  {detailCanManage &&
                    (detailEvent.status === "draft" ||
                      detailEvent.status === "pending_stage2") && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingEvent(detailEvent);
                          setIsProposeOpen(true);
                        }}
                        leftIcon={<Pencil className="w-3 h-3 text-zinc-400" aria-hidden="true" />}
                      >
                        Edit
                      </Button>
                    )}

                  {detailCanManage &&
                    detailEvent.status === "published" &&
                    !detailEvent.report && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCancellingEvent(detailEvent)}
                        leftIcon={<Ban className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />}
                        className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Cancel event
                      </Button>
                    )}

                  {detailCanManage &&
                    (detailEvent.status === "draft" ||
                      detailEvent.status === "rejected" ||
                      detailEvent.status === "needs_reschedule" ||
                      detailEvent.status === "pending_stage2") && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setWithdrawingEvent(detailEvent)}
                        leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />}
                        className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Withdraw
                      </Button>
                    )}
                </div>
              </div>
            )}

            <InternalEventDetailView
              event={detailEvent}
              coordinator={null}
              backHref="/lead"
              backLabel={section.title}
              onBack={handleCloseEventDetail}
              embedded
            />
          </div>
        ) : (
          <>
        {/* Pane Header */}
        <header className="px-4 py-3.5 sm:px-6 border-b border-zinc-200/80 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-semibold text-zinc-900 tracking-tight truncate">
                {section.title}
              </h1>
              <span className="text-xs font-medium tabular-nums text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full shrink-0">
                {filteredEvents.length}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5 truncate hidden sm:block">
              {section.subtitle}
            </p>
          </div>

          {canPropose && (
            <Button
              variant="secondary"
              size="sm"
              onClick={openProposeModal}
              leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
              className="whitespace-nowrap shrink-0"
            >
              Propose event
            </Button>
          )}
        </header>

        {/* Actionable Overdue Closure Gate Bar */}
        {overdueReports.length > 0 && (
          <div
            role="region"
            aria-label="Overdue closure reports"
            className="px-4 py-2.5 sm:px-6 border-b border-amber-200/80 bg-amber-50/70 text-amber-950 shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
          >
            <div className="flex items-start gap-2.5 text-xs min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <span className="font-semibold text-amber-950">
                  {overdueReports.length} overdue closure report{overdueReports.length === 1 ? "" : "s"} — new submissions paused.
                </span>{" "}
                <span className="text-amber-800">
                  Drafts are still allowed until overdue reports are filed.
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 pl-6 sm:pl-0 shrink-0">
              {visibleOverdue.length === 1 && remainingOverdueCount === 0 ? (
                <button
                  type="button"
                  onClick={() => handleOpenOverdueReport(visibleOverdue[0].id)}
                  className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/70 text-amber-950 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98]"
                >
                  <FileCheck2 className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  <span>File report</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleStatusFilterChange("action")}
                  className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/70 text-amber-950 text-xs font-medium whitespace-nowrap cursor-pointer active:scale-[0.98]"
                >
                  View {overdueReports.length} overdue
                </button>
              )}
            </div>
          </div>
        )}

        {/* Flush Filter Toolbar */}
        <div className="shrink-0">
          <LeadFilterBar
            totalCount={counts?.all ?? communityEvents.length}
            filteredCount={
              categoryFilter === "all" && !searchQuery.trim() && counts
                ? counts[statusFilter]
                : filteredEvents.length
            }
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            categoryFilter={categoryFilter}
            onCategoryChange={setCategoryFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
          />
        </div>

        {/* Scrollable Full-Bleed Events List */}
        <div className="flex-1 overflow-y-auto bg-white">
          <LeadEventsList
            events={filteredEvents}
            hasActiveFilters={hasActiveFilters}
            statusFilter={statusFilter}
            categoryFilter={categoryFilter}
            searchQuery={searchQuery}
            sortBy={sortBy}
            now={now}
            onClearStatusFilter={() => handleStatusFilterChange("all")}
            onClearCategoryFilter={() => setCategoryFilter("all")}
            onClearSearch={() => setSearchQuery("")}
            onSelectEvent={handleOpenEventDetail}
            canPropose={canPropose}
            canManageEvent={canManageEvent}
            canFileReport={canFileReport}
            onResetFilters={resetFilters}
            onProposeNew={openProposeModal}
            onEdit={(e: CampusEvent) => {
              setDuplicatingEvent(null);
              setEditingEvent(e);
              setIsProposeOpen(true);
            }}
            onDuplicate={(e: CampusEvent) => {
              setEditingEvent(null);
              setDuplicatingEvent(e);
              setIsProposeOpen(true);
            }}
            onShowRejectionNotice={(e: CampusEvent) => setSelectedRejectedEvent(e)}
            onSubmitDraft={handleSubmitDraft}
            onCancelPublished={(e: CampusEvent) => setCancellingEvent(e)}
            onFileReport={(e: CampusEvent) => setClosingReportEvent(e)}
            onCopyLink={() => showNotice("Event link copied to clipboard.")}
            onWithdraw={(e: CampusEvent) => setWithdrawingEvent(e)}
          />

          {(hasMore ||
            (categoryFilter === "all" &&
              !searchQuery.trim() &&
              counts !== null &&
              counts[statusFilter] > filteredEvents.length)) && (
            <div className="px-4 py-3.5 sm:px-6 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <span className="text-xs text-zinc-500 tabular-nums">
                {categoryFilter === "all" && !searchQuery.trim() && counts !== null
                  ? `Showing ${filteredEvents.length} of ${counts[statusFilter]}`
                  : `Showing ${filteredEvents.length} loaded`}
              </span>
              {hasMore && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadMore()}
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
          </>
        )}
      </div>

      {/* Propose / Edit Event Wizard Modal */}
      {isProposeOpen && canPropose && (
        <ProposeEventModal
          venues={venues}
          communityId={assignedCommunity?.id}
          communityName={assignedCommunity?.name || assignedDepartment?.name}
          departmentId={manageableDepartmentId}
          teamDepartments={manageableDepartments}
          departments={departments}
          communities={allCommunities}
          leadCommunities={
            allCommunities.length > 0
              ? allCommunities.filter((c) => user?.leadCommunities.some((lc) => lc.id === c.id))
              : user?.leadCommunities || []
          }
          overdueCount={overdueReports.length}
          initialEvent={editingEvent || duplicatingEvent}
          mode={editingEvent ? "edit" : duplicatingEvent ? "duplicate" : "create"}
          onClose={() => {
            setIsProposeOpen(false);
            setEditingEvent(null);
            setDuplicatingEvent(null);
          }}
          onSuccess={(action) => {
            setIsProposeOpen(false);
            const isEditing = Boolean(editingEvent);
            setEditingEvent(null);
            setDuplicatingEvent(null);
            loadEvents();
            showNotice(
              action === "draft"
                ? "Proposal saved as draft."
                : isEditing
                  ? "Proposal updated and submitted for Stage 2 review."
                  : "Proposal submitted for Stage 2 review."
            );
          }}
        />
      )}

      {/* Feedback & Rejection Reason Modal */}
      {selectedRejectedEvent && (
        <LeadRejectionNoticeModal
          isOpen={Boolean(selectedRejectedEvent)}
          event={selectedRejectedEvent}
          onClose={() => setSelectedRejectedEvent(null)}
          onRevise={
            canManageEvent(selectedRejectedEvent)
              ? (e: CampusEvent) => {
                  setSelectedRejectedEvent(null);
                  setEditingEvent(e);
                  setIsProposeOpen(true);
                }
              : undefined
          }
        />
      )}

      {/* Withdrawal Confirmation Modal */}
      {withdrawingEvent && (
        <LeadWithdrawModal
          isOpen={Boolean(withdrawingEvent)}
          event={withdrawingEvent}
          isWithdrawing={isWithdrawing}
          onClose={() => setWithdrawingEvent(null)}
          onConfirm={handleConfirmWithdraw}
        />
      )}

      {/* Cancel Published Event Modal */}
      {cancellingEvent && (
        <LeadCancelEventModal
          isOpen={Boolean(cancellingEvent)}
          event={cancellingEvent}
          isSubmitting={isCancelling}
          onClose={() => setCancellingEvent(null)}
          onConfirm={handleConfirmCancel}
        />
      )}

      {/* Post-Event Closure Report Modal */}
      {closingReportEvent && (
        <ClosureReportModal
          event={closingReportEvent}
          onClose={() => setClosingReportEvent(null)}
          onSuccess={(status) => {
            setClosingReportEvent(null);
            loadEvents();
            showNotice(
              status === "completed"
                ? "Closure report filed and event marked completed."
                : "Closure report submitted for verification."
            );
          }}
        />
      )}
    </div>
  );
}

export default function LeadWorkspacePage() {
  return (
    <Suspense fallback={<LeadLoading />}>
      <LeadWorkspaceContent />
    </Suspense>
  );
}
