"use client";

import { useMemo } from "react";
import {
  AlertTriangle,
  Building2,
  Building,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Compass,
  Plus,
  Settings,
  Users,
} from "lucide-react";
import type {
  AdminCommunityRow,
  AdminUserRow,
  CollegeSettings,
  Department,
  Venue,
} from "@/types/database";
import type { AdminTab } from "./admin-metrics-row";
import { AdminRefreshButton } from "./admin-refresh-button";
import type {
  AdminEventSummary,
  AdminSystemSummary,
} from "../utils/event-archive";

interface AdminOverviewViewProps {
  departments: Department[];
  communities: AdminCommunityRow[];
  users: AdminUserRow[];
  venues: Venue[];
  systemSummary?: AdminSystemSummary | null;
  eventSummary?: AdminEventSummary | null;
  publishedCount: number;
  activePublishedCount?: number;
  archivedCount: number;
  settings: CollegeSettings | null;
  onNavigateTab: (
    tab: AdminTab,
    options?: { status?: "all" | "published" | "pending" | "rejected" },
  ) => void;
  onSelectDepartment: (departmentId: string) => void;
  onSelectCommunity: (communityId: string) => void;
  onAddDepartmentClick: () => void;
  onAddCommunityClick: () => void;
  onAddUserClick: () => void;
  onAddVenueClick: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function AdminOverviewView({
  departments,
  communities,
  users,
  venues,
  systemSummary = null,
  eventSummary = null,
  publishedCount,
  activePublishedCount,
  archivedCount,
  settings,
  onNavigateTab,
  onSelectDepartment,
  onSelectCommunity,
  onAddDepartmentClick,
  onAddCommunityClick,
  onAddUserClick,
  onAddVenueClick,
  onRefresh,
  isRefreshing = false,
}: AdminOverviewViewProps) {
  const unassignedDepts = useMemo(
    () =>
      departments.filter(
        (d) =>
          d.is_active !== false &&
          !d.hod_user_id &&
          !(d.is_acting_hod_active && d.acting_hod_user_id),
      ),
    [departments],
  );

  const incompleteComms = useMemo(
    () =>
      communities.filter(
        (c) => !c.lead_id || !c.fic_ids || c.fic_ids.length === 0,
      ),
    [communities],
  );

  const rescheduleCount = eventSummary ? eventSummary.needsReschedule : 0;

  const pendingCount = eventSummary
    ? Math.max(0, eventSummary.pending - eventSummary.needsReschedule)
    : 0;

  const activeDeptsCount = systemSummary
    ? systemSummary.departments.active
    : departments.filter((d) => d.is_active !== false).length;
  const unassignedDeptsCount = systemSummary
    ? systemSummary.departments.unassigned
    : unassignedDepts.length;
  const totalCommsCount = systemSummary
    ? systemSummary.communities.total
    : communities.length;
  const incompleteCommsCount = systemSummary
    ? systemSummary.communities.incomplete
    : incompleteComms.length;
  const inactiveVenuesCount = useMemo(
    () =>
      systemSummary
        ? systemSummary.venues.inactive
        : venues.filter((v) => v.is_active === false).length,
    [venues, systemSummary],
  );

  const attentionCount =
    (unassignedDeptsCount > 0 ? 1 : 0) +
    (incompleteCommsCount > 0 ? 1 : 0) +
    (rescheduleCount > 0 || pendingCount > 0 ? 1 : 0) +
    (inactiveVenuesCount > 0 ? 1 : 0);

  const activeVenuesCount = useMemo(
    () =>
      systemSummary
        ? systemSummary.venues.active
        : venues.filter((v) => v.is_active !== false).length,
    [venues, systemSummary],
  );
  const activeUsersCount = useMemo(
    () =>
      systemSummary
        ? systemSummary.users.active
        : users.filter((u) => u.is_active !== false).length,
    [users, systemSummary],
  );
  const openTimeLabel =
    systemSummary?.settings.campusOpenTime ?? settings?.campus_open_time ?? null;
  const closeTimeLabel =
    systemSummary?.settings.campusCloseTime ?? settings?.campus_close_time ?? null;
  const activeUpcomingPublished =
    activePublishedCount ?? Math.max(0, publishedCount - archivedCount);

  const quickActions = [
    {
      id: "add-dept",
      label: "New Department",
      onClick: onAddDepartmentClick,
    },
    {
      id: "add-comm",
      label: "New Community",
      onClick: onAddCommunityClick,
    },
    {
      id: "add-user",
      label: "New Account",
      onClick: onAddUserClick,
    },
    {
      id: "add-venue",
      label: "New Facility",
      onClick: onAddVenueClick,
    },
  ];

  const summaryRows: Array<{
    id: AdminTab;
    label: string;
    detail: string;
    icon: typeof Building2;
    iconClass: string;
  }> = [
    {
      id: "departments",
      label: "Departments",
      detail: `${activeDeptsCount} active`,
      icon: Building2,
      iconClass: "text-teal-600",
    },
    {
      id: "communities",
      label: "Communities",
      detail: `${totalCommsCount} total`,
      icon: Compass,
      iconClass: "text-indigo-600",
    },
    {
      id: "users",
      label: "User Accounts",
      detail: `${activeUsersCount} active`,
      icon: Users,
      iconClass: "text-indigo-600",
    },
    {
      id: "venues",
      label: "Campus Facilities",
      detail: `${activeVenuesCount} bookable`,
      icon: Building,
      iconClass: "text-zinc-700",
    },
    {
      id: "all-events",
      label: "Master Calendar",
      detail: `${activeUpcomingPublished} active · ${archivedCount} archived`,
      icon: Calendar,
      iconClass: "text-indigo-600",
    },
    {
      id: "settings",
      label: "College Settings",
      detail:
        openTimeLabel && closeTimeLabel
          ? `${openTimeLabel}–${closeTimeLabel}`
          : "Letterhead & hours",
      icon: Settings,
      iconClass: "text-amber-600",
    },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky Header */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Console Overview
          </h3>
        </div>
        <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />
      </div>

      {/* Balanced 2-Column Workspace */}
      <div className="px-4 py-4 sm:px-6 sm:py-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Needs Attention */}
        <section
          aria-labelledby="admin-attention-heading"
          className="xl:col-span-8 min-w-0"
        >
          <div className="flex items-center justify-between mb-2.5">
            <h4
              id="admin-attention-heading"
              className="text-xs font-semibold uppercase tracking-wider text-zinc-500"
            >
              Needs Attention
            </h4>
            {attentionCount > 0 && (
              <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                {attentionCount} {attentionCount === 1 ? "item" : "items"}
              </span>
            )}
          </div>

          {attentionCount === 0 ? (
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-4 py-4 flex items-center gap-3">
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-900">
                  All directory and facility basics are configured
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  No unassigned department heads, incomplete communities, or venue alerts.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
              {unassignedDeptsCount > 0 && (
                <div className="px-4 py-3.5 flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <AlertTriangle
                        className="w-4 h-4 mt-0.5 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900">
                          {unassignedDeptsCount}{" "}
                          {unassignedDeptsCount === 1
                            ? "department"
                            : "departments"}{" "}
                          missing an HOD
                        </p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Assign an HOD or Acting HOD to enable Stage 2 approvals.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab("departments")}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                    >
                      All Depts
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {unassignedDepts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-7">
                      {unassignedDepts.slice(0, 6).map((dept) => (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => onSelectDepartment(dept.id)}
                          className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1 rounded-lg border border-zinc-200/90 bg-zinc-50/70 hover:bg-indigo-50/60 hover:border-indigo-200 hover:text-indigo-700 text-xs font-medium text-zinc-700 transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        >
                          <span>{dept.code || dept.name}</span>
                          <ChevronRight className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {incompleteCommsCount > 0 && (
                <div className="px-4 py-3.5 flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <AlertTriangle
                        className="w-4 h-4 mt-0.5 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900">
                          {incompleteCommsCount}{" "}
                          {incompleteCommsCount === 1
                            ? "community"
                            : "communities"}{" "}
                          missing a Lead or FIC
                        </p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Assign leadership so events can be proposed and approved.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab("communities")}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                    >
                      All Clubs
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {incompleteComms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-7">
                      {incompleteComms.slice(0, 6).map((comm) => (
                        <button
                          key={comm.id}
                          type="button"
                          onClick={() => onSelectCommunity(comm.id)}
                          className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1 rounded-lg border border-zinc-200/90 bg-zinc-50/70 hover:bg-indigo-50/60 hover:border-indigo-200 hover:text-indigo-700 text-xs font-medium text-zinc-700 transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        >
                          <span>{comm.name}</span>
                          <ChevronRight className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(rescheduleCount > 0 || pendingCount > 0) && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTab("all-events", { status: "pending" })
                  }
                  className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50/80 active:bg-zinc-100/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <AlertTriangle
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        rescheduleCount > 0 ? "text-rose-600" : "text-indigo-600"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900">
                        {rescheduleCount > 0
                          ? `${rescheduleCount} ${
                              rescheduleCount === 1 ? "event needs" : "events need"
                            } rescheduling`
                          : `${pendingCount} ${
                              pendingCount === 1 ? "event" : "events"
                            } in approval queue`}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {rescheduleCount > 0
                          ? "Bumped or conflicted slots awaiting updated schedule details."
                          : "Awaiting Stage 2, executive sanction, or report verification."}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 shrink-0 whitespace-nowrap">
                    View Pending
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
              )}

              {inactiveVenuesCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("venues")}
                  className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50/80 active:bg-zinc-100/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <AlertTriangle
                      className="w-4 h-4 mt-0.5 shrink-0 text-amber-600"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900">
                        {inactiveVenuesCount} inactive{" "}
                        {inactiveVenuesCount === 1 ? "facility" : "facilities"}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Hidden from new event bookings until re-activated.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 shrink-0 whitespace-nowrap">
                    Manage Venues
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right: Quick Actions + System Summary */}
        <aside className="xl:col-span-4 space-y-5 min-w-0">
          <section aria-labelledby="admin-quick-actions-heading">
            <h4
              id="admin-quick-actions-heading"
              className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2.5"
            >
              Quick Actions
            </h4>
            <div className="grid grid-cols-2 gap-2">
              {quickActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-200/80 bg-white hover:border-zinc-300 hover:bg-zinc-50/70 active:scale-[0.98] text-left transition-[border-color,background-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <Plus
                    className="w-3.5 h-3.5 text-indigo-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-zinc-800 truncate">
                    {action.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="admin-summary-heading">
            <h4
              id="admin-summary-heading"
              className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2.5"
            >
              System Summary
            </h4>
            <div className="rounded-xl border border-zinc-200/80 bg-white divide-y divide-zinc-100 overflow-hidden">
              {summaryRows.map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onNavigateTab(row.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50/80 active:bg-zinc-100/70 transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${row.iconClass}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{row.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 tabular-nums shrink-0">
                      <span className="truncate max-w-[160px]">{row.detail}</span>
                      <ChevronRight
                        className="w-3.5 h-3.5 text-zinc-300"
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
