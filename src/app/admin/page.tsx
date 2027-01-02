"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { CheckCircle2, AlertCircle, Ban, Trash2, X } from "lucide-react";
import type { AdminUserRow, CampusEvent, Department, UserRole } from "@/types/database";
import { AdminSidebar } from "@/features/admin/components/admin-sidebar";
import { AdminEventsView } from "@/features/admin/components/admin-events-view";
import { AdminOverviewView } from "@/features/admin/components/admin-overview-view";
import { useAdminDashboard } from "@/features/admin/hooks/use-admin-dashboard";

const InternalEventDetailView = dynamic(
  () =>
    import("@/features/events/components/internal-event-detail-view").then(
      (m) => m.InternalEventDetailView
    )
);
const DepartmentTeamModal = dynamic(
  () => import("@/components/department-team-modal").then((m) => m.DepartmentTeamModal),
  { ssr: false }
);
const AdminDepartmentsView = dynamic(
  () => import("@/features/admin/components/admin-departments-view").then((m) => m.AdminDepartmentsView)
);
const AdminDepartmentDetailPanel = dynamic(
  () =>
    import("@/features/admin/components/admin-department-detail-view").then(
      (m) => m.AdminDepartmentDetailPanel
    )
);
const AdminCommunitiesView = dynamic(
  () => import("@/features/admin/components/admin-communities-view").then((m) => m.AdminCommunitiesView)
);
const AdminCommunityDetailPanel = dynamic(
  () =>
    import("@/features/admin/components/admin-community-detail-view").then(
      (m) => m.AdminCommunityDetailPanel
    )
);
const AdminUsersView = dynamic(
  () => import("@/features/admin/components/admin-users-view").then((m) => m.AdminUsersView)
);
const AdminVenuesView = dynamic(
  () => import("@/features/admin/components/admin-venues-view").then((m) => m.AdminVenuesView)
);
const AdminSettingsView = dynamic(
  () => import("@/features/admin/components/admin-settings-view").then((m) => m.AdminSettingsView)
);
const AdminDepartmentModal = dynamic(
  () => import("@/features/admin/components/admin-department-modal").then((m) => m.AdminDepartmentModal),
  { ssr: false }
);
const AdminAddCommunityModal = dynamic(
  () => import("@/features/admin/components/admin-add-community-modal").then((m) => m.AdminAddCommunityModal),
  { ssr: false }
);
const AdminAddUserModal = dynamic(
  () => import("@/features/admin/components/admin-add-user-modal").then((m) => m.AdminAddUserModal),
  { ssr: false }
);
const AdminEditUserModal = dynamic(
  () => import("@/features/admin/components/admin-edit-user-modal").then((m) => m.AdminEditUserModal),
  { ssr: false }
);
const AdminAddVenueModal = dynamic(
  () => import("@/features/admin/components/admin-add-venue-modal").then((m) => m.AdminAddVenueModal),
  { ssr: false }
);
const AdminEditVenueModal = dynamic(
  () => import("@/features/admin/components/admin-edit-venue-modal").then((m) => m.AdminEditVenueModal),
  { ssr: false }
);
const AdminConfirmDeleteModal = dynamic(
  () => import("@/features/admin/components/admin-confirm-delete-modal").then((m) => m.AdminConfirmDeleteModal),
  { ssr: false }
);
const LeadCancelEventModal = dynamic(
  () => import("@/features/lead/components/lead-cancel-event-modal").then((m) => m.LeadCancelEventModal),
  { ssr: false }
);

function AdminConsoleContent() {
  const [teamDepartment, setTeamDepartment] = useState<Department | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CampusEvent | null>(null);
  const [cancelTargetEvent, setCancelTargetEvent] = useState<CampusEvent | null>(null);
  const [detailRefreshTrigger, setDetailRefreshTrigger] = useState(0);
  const quickProvisionSessionRef = useRef(0);
  const [quickProvision, setQuickProvision] = useState<{
    sessionId: number;
    defaultRole: UserRole;
    defaultDepartmentId?: string;
    onCreated: (user: AdminUserRow) => void;
  } | null>(null);

  const openQuickProvision = (options: {
    defaultRole: UserRole;
    defaultDepartmentId?: string;
    onCreated: (user: AdminUserRow) => void;
  }) => {
    const sessionId = ++quickProvisionSessionRef.current;
    setQuickProvision({ ...options, sessionId });
  };

  const {
    activeTab,
    initialEventsScope,
    initialEventsStatusFilter,
    selectedDepartmentId,
    selectedCommunityId,
    handleTabChange,
    handleSelectDepartment,
    handleSelectCommunity,
    users,
    venues,
    communities,
    departments,
    settings,
    isLoading,
    authLoading,
    isRefreshing,
    actionInProgress,
    isSubmittingModal,
    isSavingSettings,
    notice,
    setNotice,
    showAddUserModal,
    setShowAddUserModal,
    editingUser,
    setEditingUser,
    showAddVenueModal,
    setShowAddVenueModal,
    editingVenue,
    setEditingVenue,
    showAddCommunityModal,
    setShowAddCommunityModal,
    showDepartmentModal,
    setShowDepartmentModal,
    editingDepartment,
    setEditingDepartment,
    deleteTarget,
    setDeleteTarget,
    publishedCount,
    activePublishedCount,
    archivedCount,
    systemSummary,
    eventSummary,
    lastDeletedEvent,
    usersPage,
    communitiesPage,
    departmentsPage,
    loadMoreUsers,
    loadMoreCommunities,
    loadMoreDepartments,
    updateUsersQuery,
    updateCommunitiesQuery,
    updateDepartmentsQuery,
    pickerCommunities,
    pickerDepartments,
    nowTimestamp,
    eligibleUsers,
    loadData,
    handleSaveSettings,
    handleOpenCreateDepartment,
    handleOpenEditDepartment,
    handleSaveDepartment,
    handleToggleActingHod,
    handleCreateUser,
    handleUpdateUser,
    handleCreateCommunity,
    handleCreateVenue,
    handleUpdateVenue,
    handleToggleVenueActive,
    requestDeleteEvent,
    requestDeleteUser,
    requestDeleteVenue,
    requestDeleteCommunity,
    requestDeleteDepartment,
    handleCancelEvent,
    handleConfirmDelete,
    user,
  } = useAdminDashboard();

  useEffect(() => {
    setDetailRefreshTrigger((n) => n + 1);
  }, [departments, communities]);

  if (authLoading || isLoading) {
    return (
      <div className="flex-1 bg-zinc-50 flex flex-col">
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3 text-zinc-500">
            <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-medium">Loading IT & Ops Console...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 lg:flex-none bg-white flex flex-col min-h-0 lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden">
      {/* Full-bleed Sidebar + Workspace Surface */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <AdminSidebar
          activeTab={activeTab}
          onTabChange={(tab) => {
            setSelectedEvent(null);
            handleTabChange(tab);
          }}
          departmentsCount={
            systemSummary ? systemSummary.departments.active : departments.length
          }
          communitiesCount={
            systemSummary ? systemSummary.communities.total : communities.length
          }
          usersCount={
            systemSummary ? systemSummary.users.active : users.length
          }
          venuesCount={
            systemSummary ? systemSummary.venues.active : venues.length
          }
          publishedCount={publishedCount}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Inline Notice Banner */}
          {notice && (
            <div className="px-4 sm:px-5 pt-3">
              <div
                role="status"
                aria-live="polite"
                className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 shadow-2xs ${
                  notice.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-emerald-50 border-emerald-200 text-emerald-800"
                }`}
              >
                <div className="flex items-center gap-2">
                  {notice.type === "error" ? (
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{notice.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="p-0.5 rounded hover:bg-black/5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {activeTab === "overview" && (
            <AdminOverviewView
              departments={departments}
              communities={communities}
              users={users}
              venues={venues}
              systemSummary={systemSummary}
              eventSummary={eventSummary}
              publishedCount={publishedCount}
              activePublishedCount={activePublishedCount}
              archivedCount={archivedCount}
              settings={settings}
              onNavigateTab={handleTabChange}
              onSelectDepartment={handleSelectDepartment}
              onSelectCommunity={handleSelectCommunity}
              onAddDepartmentClick={handleOpenCreateDepartment}
              onAddCommunityClick={() => setShowAddCommunityModal(true)}
              onAddUserClick={() => setShowAddUserModal(true)}
              onAddVenueClick={() => setShowAddVenueModal(true)}
              onRefresh={() => loadData(true)}
              isRefreshing={isRefreshing}
            />
          )}

          {activeTab === "departments" &&
            (selectedDepartmentId ? (
              <AdminDepartmentDetailPanel
                departmentId={selectedDepartmentId}
                eligibleUsers={eligibleUsers}
                refreshTrigger={detailRefreshTrigger}
                actionInProgress={actionInProgress}
                onBack={() => handleSelectDepartment(null)}
                onEditDepartmentClick={handleOpenEditDepartment}
                onManageTeamClick={setTeamDepartment}
                onToggleActingHod={handleToggleActingHod}
                onDeleteDepartmentClick={requestDeleteDepartment}
                onDepartmentUpdated={() => loadData(true)}
                onNotice={setNotice}
              />
            ) : (
              <AdminDepartmentsView
                departments={departments}
                totalCount={systemSummary?.departments.total ?? null}
                hasMore={departmentsPage.hasMore}
                isLoadingMore={departmentsPage.isLoadingMore}
                onLoadMore={() => void loadMoreDepartments()}
                onFiltersChange={(q) => void updateDepartmentsQuery(q)}
                onAddDepartmentClick={handleOpenCreateDepartment}
                onSelectDepartment={handleSelectDepartment}
                onEditDepartmentClick={handleOpenEditDepartment}
                onManageTeamClick={setTeamDepartment}
                onToggleActingHod={handleToggleActingHod}
                onDeleteDepartmentClick={requestDeleteDepartment}
                onRefresh={() => loadData(true)}
                isRefreshing={isRefreshing}
                actionInProgress={actionInProgress}
              />
            ))}

          {activeTab === "communities" &&
            (selectedCommunityId ? (
              <AdminCommunityDetailPanel
                communityId={selectedCommunityId}
                eligibleUsers={eligibleUsers}
                refreshTrigger={detailRefreshTrigger}
                actionInProgress={actionInProgress}
                onBack={() => handleSelectCommunity(null)}
                onDeleteCommunityClick={requestDeleteCommunity}
                onCommunityUpdated={() => loadData(true)}
                onNotice={setNotice}
              />
            ) : (
              <AdminCommunitiesView
                communities={communities}
                totalCount={systemSummary?.communities.total ?? null}
                hasMore={communitiesPage.hasMore}
                isLoadingMore={communitiesPage.isLoadingMore}
                onLoadMore={() => void loadMoreCommunities()}
                onFiltersChange={(q) => void updateCommunitiesQuery(q)}
                onAddCommunityClick={() => setShowAddCommunityModal(true)}
                onSelectCommunity={handleSelectCommunity}
                onDeleteCommunityClick={requestDeleteCommunity}
                onRefresh={() => loadData(true)}
                isRefreshing={isRefreshing}
                actionInProgress={actionInProgress}
              />
            ))}

          {activeTab === "users" && (
            <AdminUsersView
              users={users}
              totalCount={systemSummary?.users.total ?? null}
              hasMore={usersPage.hasMore}
              isLoadingMore={usersPage.isLoadingMore}
              onLoadMore={() => void loadMoreUsers()}
              onFiltersChange={(q) => void updateUsersQuery(q)}
              currentUserId={user?.id}
              onAddUserClick={() => setShowAddUserModal(true)}
              onEditUserClick={setEditingUser}
              onDeleteUserClick={requestDeleteUser}
              onRefresh={() => loadData(true)}
              isRefreshing={isRefreshing}
              actionInProgress={actionInProgress}
            />
          )}

          {activeTab === "venues" && (
            <AdminVenuesView
              venues={venues}
              onToggleVenueActive={handleToggleVenueActive}
              onAddVenueClick={() => setShowAddVenueModal(true)}
              onEditVenueClick={setEditingVenue}
              onDeleteVenueClick={requestDeleteVenue}
              onRefresh={() => loadData(true)}
              isRefreshing={isRefreshing}
              actionInProgress={actionInProgress}
            />
          )}

          {activeTab === "settings" && (
            <AdminSettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              isSaving={isSavingSettings}
            />
          )}

          {activeTab === "all-events" &&
            (selectedEvent ? (
              <InternalEventDetailView
                event={selectedEvent}
                coordinator={null}
                backHref="/admin?tab=all-events"
                backLabel="Master Calendar"
                onBack={() => setSelectedEvent(null)}
                embedded
                footer={(() => {
                  const canCancel =
                    selectedEvent.status === "published" ||
                    selectedEvent.status === "needs_reschedule";
                  const canDelete =
                    selectedEvent.status === "draft" ||
                    selectedEvent.status === "rejected" ||
                    selectedEvent.status === "cancelled";
                  if (!canCancel && !canDelete) return null;
                  const isBusy = actionInProgress === selectedEvent.id;
                  return (
                    <section className="pt-6 border-t border-zinc-200/80">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-rose-700 mb-3">
                        Danger Zone
                      </h2>
                      <div className="rounded-xl border border-rose-200/80 bg-rose-50/30 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            {canCancel ? "Cancel event" : "Delete event"}
                          </div>
                          <p className="text-[11px] text-zinc-600 mt-0.5 leading-relaxed">
                            {canCancel
                              ? "Releases the campus venue slot immediately while keeping the reference number and approval audit trail. Once cancelled, it can be permanently deleted."
                              : "Permanently removes this event record from the calendar. This action cannot be undone."}
                          </p>
                        </div>
                        {canCancel ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setCancelTargetEvent(selectedEvent)}
                            className="px-3 py-1.5 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 shrink-0"
                          >
                            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Cancel Event</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => requestDeleteEvent(selectedEvent)}
                            className="px-3 py-1.5 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete Event</span>
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })()}
              />
            ) : (
              <AdminEventsView
                eventSummary={eventSummary}
                lastDeletedEvent={lastDeletedEvent}
                onDeleteEvent={requestDeleteEvent}
                onPreviewEvent={setSelectedEvent}
                initialScope={initialEventsScope}
                initialStatusFilter={initialEventsStatusFilter}
                nowTimestamp={nowTimestamp}
                onRefresh={() => loadData(true)}
                isRefreshing={isRefreshing}
                actionInProgress={actionInProgress}
              />
            ))}
        </div>
      </div>

      {/* Modals */}
      <AdminDepartmentModal
        isOpen={showDepartmentModal}
        onClose={() => {
          setShowDepartmentModal(false);
          setEditingDepartment(null);
        }}
        onSubmit={handleSaveDepartment}
        department={editingDepartment}
        users={eligibleUsers}
        onQuickProvisionUser={openQuickProvision}
        isSubmitting={isSubmittingModal}
      />

      <DepartmentTeamModal
        isOpen={Boolean(teamDepartment)}
        onClose={() => setTeamDepartment(null)}
        department={teamDepartment}
        onTeamChanged={(msg) => {
          setNotice({ message: msg, type: "success" });
          setDetailRefreshTrigger((n) => n + 1);
          loadData(true);
        }}
      />

      <AdminAddCommunityModal
        isOpen={showAddCommunityModal}
        onClose={() => setShowAddCommunityModal(false)}
        onSubmit={handleCreateCommunity}
        eligibleUsers={eligibleUsers}
        onQuickProvisionUser={openQuickProvision}
        isSubmitting={isSubmittingModal}
      />

      <AdminAddUserModal
        isOpen={showAddUserModal || Boolean(quickProvision)}
        onClose={() => {
          quickProvisionSessionRef.current += 1;
          setShowAddUserModal(false);
          setQuickProvision(null);
        }}
        onSubmit={async (data) => {
          const activeSessionId = quickProvision?.sessionId;
          const onCreatedCallback = quickProvision?.onCreated;
          const created = await handleCreateUser(data);
          if (
            activeSessionId !== undefined &&
            onCreatedCallback &&
            activeSessionId === quickProvisionSessionRef.current
          ) {
            onCreatedCallback(created);
            setQuickProvision((prev) =>
              prev?.sessionId === activeSessionId ? null : prev
            );
          }
        }}
        communities={pickerCommunities}
        departments={pickerDepartments}
        defaultRole={quickProvision?.defaultRole}
        defaultDepartmentId={quickProvision?.defaultDepartmentId}
        isSubmitting={isSubmittingModal}
      />

      <AdminEditUserModal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        onSubmit={handleUpdateUser}
        user={editingUser}
        communities={pickerCommunities}
        departments={pickerDepartments}
        isSubmitting={isSubmittingModal}
      />

      <AdminAddVenueModal
        isOpen={showAddVenueModal}
        onClose={() => setShowAddVenueModal(false)}
        onSubmit={handleCreateVenue}
        isSubmitting={isSubmittingModal}
      />

      <AdminEditVenueModal
        isOpen={Boolean(editingVenue)}
        onClose={() => setEditingVenue(null)}
        onSubmit={handleUpdateVenue}
        venue={editingVenue}
        isSubmitting={isSubmittingModal}
      />

      <LeadCancelEventModal
        isOpen={Boolean(cancelTargetEvent)}
        event={cancelTargetEvent}
        isSubmitting={Boolean(
          cancelTargetEvent && actionInProgress === cancelTargetEvent.id,
        )}
        onClose={() => setCancelTargetEvent(null)}
        onConfirm={async (reason) => {
          if (!cancelTargetEvent) return;
          const updated = await handleCancelEvent(cancelTargetEvent.id, reason);
          if (updated) {
            setSelectedEvent((prev) =>
              prev && prev.id === updated.id
                ? {
                    ...prev,
                    status: updated.status,
                    cancellation_reason: updated.cancellation_reason,
                  }
                : prev,
            );
            setCancelTargetEvent(null);
          }
        }}
      />

      <AdminConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const deletedEventId =
            deleteTarget?.type === "event" ? deleteTarget.id : null;
          const deletedDeptId =
            deleteTarget?.type === "department" ? deleteTarget.id : null;
          const deletedCommunityId =
            deleteTarget?.type === "community" ? deleteTarget.id : null;
          const deleted = await handleConfirmDelete();
          if (deleted && deletedEventId && deletedEventId === selectedEvent?.id) {
            setSelectedEvent(null);
          }
          if (deleted && deletedDeptId && deletedDeptId === selectedDepartmentId) {
            handleSelectDepartment(null);
          }
          if (
            deleted &&
            deletedCommunityId &&
            deletedCommunityId === selectedCommunityId
          ) {
            handleSelectCommunity(null);
          }
        }}
        isDeleting={Boolean(actionInProgress && deleteTarget?.id === actionInProgress)}
      />
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AdminConsoleContent />
    </Suspense>
  );
}
