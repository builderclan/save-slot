"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Edit2,
  MapPin,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  AlertCircle,
} from "lucide-react";
import { adminApi } from "@/features/admin/api";
import { Select } from "@/components/ui/select";
import type {
  AdminUserRow,
  Department,
  DepartmentDetailResponse,
} from "@/types/database";
import { AdminRefreshButton } from "./admin-refresh-button";

interface AdminDepartmentDetailPanelProps {
  departmentId: string;
  eligibleUsers?: AdminUserRow[];
  refreshTrigger?: number;
  actionInProgress?: string | null;
  onBack: () => void;
  onEditDepartmentClick: (department: Department) => void;
  onManageTeamClick: (department: Department) => void;
  onToggleActingHod: (department: Department) => Promise<void>;
  onDeleteDepartmentClick: (department: Department) => void;
  onDepartmentUpdated?: () => void;
  onNotice?: (notice: { message: string; type: "success" | "error" }) => void;
}

type DepartmentDetailTab = "team" | "users" | "events" | "settings";

const EVENT_STATUS_STYLES: Record<string, { label: string; className: string }> = {
  published: {
    label: "Published",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  pending_stage2: {
    label: "Pending HOD",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  pending_executive: {
    label: "Pending Executive",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  pending_report_verification: {
    label: "Pending Report",
    className: "bg-sky-50 text-sky-700 border-sky-200",
  },
  completed: {
    label: "Completed",
    className: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  draft: {
    label: "Draft",
    className: "bg-zinc-100 text-zinc-600 border-zinc-200",
  },
};

function getEventStatusBadge(status: string) {
  return (
    EVENT_STATUS_STYLES[status] ?? {
      label: status.replaceAll("_", " "),
      className: "bg-zinc-100 text-zinc-600 border-zinc-200",
    }
  );
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatLocalizedDateTime(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return DATE_TIME_FORMATTER.format(date);
}

export function AdminDepartmentDetailPanel({
  departmentId,
  eligibleUsers = [],
  refreshTrigger = 0,
  actionInProgress,
  onBack,
  onEditDepartmentClick,
  onManageTeamClick,
  onToggleActingHod,
  onDeleteDepartmentClick,
  onDepartmentUpdated,
  onNotice,
}: AdminDepartmentDetailPanelProps) {
  const [detail, setDetail] = useState<DepartmentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DepartmentDetailTab>("team");
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [userFilter, setUserFilter] = useState("");
  const [eventFilter, setEventFilter] = useState<"all" | "active">("all");
  const [editingPrimaryHod, setEditingPrimaryHod] = useState(false);
  const [selectedPrimaryHodId, setSelectedPrimaryHodId] = useState("");
  const [editingActingHod, setEditingActingHod] = useState(false);
  const [selectedActingHodId, setSelectedActingHodId] = useState("");
  const [savingLeadership, setSavingLeadership] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const requestIdRef = useRef(0);
  const loadedDepartmentIdRef = useRef<string | null>(null);
  const activeDepartmentIdRef = useRef(departmentId);

  const eligibleDeptFaculty = useMemo(() => {
    const currentHodId = detail?.department.hod_user_id;
    const currentActingHodId = detail?.department.acting_hod_user_id;
    return eligibleUsers.filter((u) => {
      if (!["hod", "staff", "fic"].includes(u.role)) return false;
      const belongsToDept = u.department_id === departmentId;
      const isCurrentlyAssigned =
        u.id === currentHodId || u.id === currentActingHodId;
      return belongsToDept || isCurrentlyAssigned;
    });
  }, [
    eligibleUsers,
    departmentId,
    detail?.department.hod_user_id,
    detail?.department.acting_hod_user_id,
  ]);

  const primaryHodOptions = useMemo(() => {
    const excludedId = detail?.department.acting_hod_user_id;
    const filtered = eligibleDeptFaculty.filter(
      (u) => !excludedId || u.id !== excludedId
    );
    return [
      { value: "", label: "Unassigned" },
      ...filtered.map((u) => ({
        value: u.id,
        label: `${u.full_name} (${u.role.toUpperCase()})`,
      })),
    ];
  }, [eligibleDeptFaculty, detail?.department.acting_hod_user_id]);

  const actingHodOptions = useMemo(() => {
    const excludedId = detail?.department.hod_user_id;
    const filtered = eligibleDeptFaculty.filter(
      (u) => !excludedId || u.id !== excludedId
    );
    return [
      { value: "", label: "Unassigned" },
      ...filtered.map((u) => ({
        value: u.id,
        label: `${u.full_name} (${u.role.toUpperCase()})`,
      })),
    ];
  }, [eligibleDeptFaculty, detail?.department.hod_user_id]);

  const loadDetail = useCallback(
    async (refresh = false): Promise<boolean> => {
      if (activeDepartmentIdRef.current !== departmentId) return false;
      const reqId = ++requestIdRef.current;
      const isSameLoaded = refresh && loadedDepartmentIdRef.current === departmentId;
      if (isSameLoaded) setIsRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await adminApi.getDepartment(departmentId);
        if (
          reqId !== requestIdRef.current ||
          activeDepartmentIdRef.current !== departmentId
        ) {
          return false;
        }
        loadedDepartmentIdRef.current = departmentId;
        setDetail(res);
        return true;
      } catch (err: unknown) {
        if (
          reqId !== requestIdRef.current ||
          activeDepartmentIdRef.current !== departmentId
        ) {
          return false;
        }
        const message =
          err instanceof Error ? err.message : "Failed to load department";
        if (isSameLoaded && onNotice) {
          onNotice({ message, type: "error" });
        } else {
          loadedDepartmentIdRef.current = null;
          setDetail(null);
          setError(message);
        }
        return false;
      } finally {
        if (
          reqId === requestIdRef.current &&
          activeDepartmentIdRef.current === departmentId
        ) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [departmentId, onNotice]
  );

  useEffect(() => {
    activeDepartmentIdRef.current = departmentId;
    const isEntitySwitch = loadedDepartmentIdRef.current !== departmentId;
    if (isEntitySwitch) {
      loadedDepartmentIdRef.current = null;
      setDetail(null);
      setError(null);
      setActiveTab("team");
      setUserFilter("");
      setEventFilter("all");
      setEditingPrimaryHod(false);
      setSelectedPrimaryHodId("");
      setEditingActingHod(false);
      setSelectedActingHodId("");
    }
    void loadDetail(!isEntitySwitch);
    return () => {
      requestIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [departmentId, refreshTrigger]);

  const users = useMemo(() => detail?.users ?? [], [detail?.users]);
  const filteredUsers = useMemo(() => {
    if (!userFilter.trim()) return users;
    const q = userFilter.toLowerCase();
    return users.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, userFilter]);

  const rawEvents = useMemo(() => detail?.events ?? [], [detail?.events]);
  const filteredEvents = useMemo(() => {
    if (eventFilter === "all") return rawEvents;
    return rawEvents.filter(
      (ev) => !["cancelled", "rejected"].includes(ev.status)
    );
  }, [rawEvents, eventFilter]);

  const toggledAtLabel = useMemo(
    () => formatLocalizedDateTime(detail?.department.acting_hod_toggled_at),
    [detail?.department.acting_hod_toggled_at]
  );

  if (loading && !detail) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white p-12">
        <div className="flex flex-col items-center gap-2.5 text-zinc-500">
          <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-medium">Loading department details…</span>
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white p-6">
        <div className="max-w-md w-full p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold text-zinc-900">Unable to load department</h3>
          <p className="text-xs text-zinc-500">{error || "Department not found."}</p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Academic Departments</span>
          </button>
        </div>
      </div>
    );
  }

  const { department, teamMembers, hasMoreUsers } = detail;
  const isBusy =
    actionInProgress === department.id || togglingStatus || savingLeadership;
  const primaryIsActiveAuthority =
    Boolean(department.hod) && !department.is_acting_hod_active;

  const handleSavePrimaryHod = async () => {
    const targetId = department.id;
    setSavingLeadership(true);
    try {
      await adminApi.updateDepartment(targetId, {
        hodUserId: selectedPrimaryHodId || null,
      });
      if (activeDepartmentIdRef.current !== targetId) {
        onDepartmentUpdated?.();
        return;
      }
      setEditingPrimaryHod(false);
      const refreshed = await loadDetail(true);
      onDepartmentUpdated?.();
      if (!refreshed) return;
      onNotice?.({
        message: selectedPrimaryHodId
          ? `Primary HOD updated for ${department.code}.`
          : `Primary HOD unassigned for ${department.code}.`,
        type: "success",
      });
    } catch (err: unknown) {
      if (activeDepartmentIdRef.current !== targetId) return;
      onNotice?.({
        message:
          err instanceof Error ? err.message : "Failed to update Primary HOD",
        type: "error",
      });
    } finally {
      setSavingLeadership(false);
    }
  };

  const handleSaveActingHod = async () => {
    const targetId = department.id;
    setSavingLeadership(true);
    try {
      await adminApi.updateDepartment(targetId, {
        actingHodUserId: selectedActingHodId || null,
        ...(selectedActingHodId ? {} : { isActingHodActive: false }),
      });
      if (activeDepartmentIdRef.current !== targetId) {
        onDepartmentUpdated?.();
        return;
      }
      setEditingActingHod(false);
      const refreshed = await loadDetail(true);
      onDepartmentUpdated?.();
      if (!refreshed) return;
      onNotice?.({
        message: selectedActingHodId
          ? `Acting HOD updated for ${department.code}.`
          : `Acting HOD cleared for ${department.code}.`,
        type: "success",
      });
    } catch (err: unknown) {
      if (activeDepartmentIdRef.current !== targetId) return;
      onNotice?.({
        message:
          err instanceof Error ? err.message : "Failed to update Acting HOD",
        type: "error",
      });
    } finally {
      setSavingLeadership(false);
    }
  };

  const handleToggleActiveStatus = async () => {
    const targetId = department.id;
    setTogglingStatus(true);
    try {
      await adminApi.updateDepartment(targetId, {
        isActive: !department.is_active,
      });
      if (activeDepartmentIdRef.current !== targetId) {
        onDepartmentUpdated?.();
        return;
      }
      const refreshed = await loadDetail(true);
      onDepartmentUpdated?.();
      if (!refreshed) return;
      onNotice?.({
        message: !department.is_active
          ? `${department.name} is now active.`
          : `${department.name} has been deactivated.`,
        type: "success",
      });
    } catch (err: unknown) {
      if (activeDepartmentIdRef.current !== targetId) return;
      onNotice?.({
        message:
          err instanceof Error ? err.message : "Failed to update department status",
        type: "error",
      });
    } finally {
      setTogglingStatus(false);
    }
  };

  const tabs: Array<{ id: DepartmentDetailTab; label: string; count?: string | number }> = [
    {
      id: "team",
      label: "Event Team",
      count: teamMembers.length,
    },
    {
      id: "users",
      label: "Department Users",
      count: `${users.length}${hasMoreUsers ? "+" : ""}`,
    },
    {
      id: "events",
      label: "Events",
      count: rawEvents.length,
    },
    {
      id: "settings",
      label: "Settings",
    },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white relative">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {/* Sticky 2nd Navbar: Clean Breadcrumb */}
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 min-w-0 text-xs sm:text-sm"
          >
            <button
              type="button"
              onClick={onBack}
              className="font-medium text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
            >
              Departments
            </button>
            <ChevronRight
              className="w-3.5 h-3.5 text-zinc-400 shrink-0"
              aria-hidden="true"
            />
            <span className="font-bold text-zinc-900 tracking-tight truncate">
              {department.name}
            </span>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <AdminRefreshButton
              onRefresh={() => loadDetail(true)}
              isRefreshing={isRefreshing}
            />
            <button
              type="button"
              onClick={() => onEditDepartmentClick(department)}
              disabled={isBusy}
              className="px-3 py-1.5 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Edit Details</span>
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-8 lg:px-12 py-5 sm:py-6 max-w-5xl mx-auto w-full space-y-8">
          {/* Pinned Summary: Leadership & Approval Authority */}
          <section aria-labelledby="leadership-heading">
            <div className="pb-4 border-b border-zinc-200/80 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h4 id="leadership-heading" className="text-sm font-semibold text-zinc-900">
                  Leadership &amp; Approval Authority
                </h4>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Assign the Primary HOD and configure leave-cover delegation for department approvals.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  translate="no"
                  className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-teal-50 text-teal-700 border border-teal-200/80"
                >
                  {department.code}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    department.is_active
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-zinc-100 text-zinc-600 border-zinc-200"
                  }`}
                >
                  {department.is_active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-200/80 border-b border-zinc-200/80">
              {/* Primary HOD */}
              <div className="py-5 md:pr-6 flex flex-col justify-start gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {department.hod ? (
                      <UserCheck className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <UserMinus className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-xs font-semibold text-zinc-600">
                      Primary HOD
                    </span>
                  </div>
                  {department.hod && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                        primaryIsActiveAuthority
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-zinc-100 text-zinc-600 border-zinc-200"
                      }`}
                    >
                      {primaryIsActiveAuthority ? "Active Authority" : "On Leave"}
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold truncate ${
                          department.hod ? "text-zinc-900" : "text-zinc-500"
                        }`}
                      >
                        {department.hod?.full_name || "Unassigned"}
                      </div>
                      {department.hod?.email && (
                        <div className="text-xs text-zinc-500 mt-0.5 truncate">
                          {department.hod.email}
                        </div>
                      )}
                    </div>
                    {!editingPrimaryHod && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingActingHod(false);
                          setSelectedPrimaryHodId(department.hod_user_id || "");
                          setEditingPrimaryHod(true);
                        }}
                        className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        {department.hod ? "Change" : "Assign HOD"}
                      </button>
                    )}
                  </div>

                  {editingPrimaryHod && (
                    <div className="mt-3 pt-3 border-t border-zinc-100 space-y-2.5">
                      <Select
                        label="Select Primary HOD"
                        value={selectedPrimaryHodId}
                        onChange={setSelectedPrimaryHodId}
                        options={primaryHodOptions}
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingLeadership}
                          onClick={() => setEditingPrimaryHod(false)}
                          className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingLeadership}
                          onClick={handleSavePrimaryHod}
                          className="px-2.5 py-1 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        >
                          {savingLeadership ? "Saving…" : "Save HOD"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Acting HOD */}
              <div className="py-5 md:pl-6 flex flex-col justify-start gap-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-600">
                    Acting HOD (Leave Cover)
                  </span>
                  {department.acting_hod_user_id && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                        department.is_acting_hod_active
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-zinc-100 text-zinc-600 border-zinc-200"
                      }`}
                    >
                      {department.is_acting_hod_active ? "Active Authority" : "Standby"}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        department.acting_hod ? "text-zinc-900" : "text-zinc-500"
                      }`}
                    >
                      {department.acting_hod?.full_name || "Not configured"}
                    </div>
                    {department.acting_hod?.email && (
                      <div className="text-xs text-zinc-500 mt-0.5 truncate">
                        {department.acting_hod.email}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!editingActingHod && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingPrimaryHod(false);
                          setSelectedActingHodId(department.acting_hod_user_id || "");
                          setEditingActingHod(true);
                        }}
                        className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        {department.acting_hod_user_id ? "Change" : "Assign Cover"}
                      </button>
                    )}

                    {department.acting_hod_user_id && !editingActingHod && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onToggleActingHod(department)}
                        className={`px-3 py-1.5 h-8 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                          department.is_acting_hod_active
                            ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                            : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                        }`}
                      >
                        {department.is_acting_hod_active ? "End Leave Cover" : "Activate Cover"}
                      </button>
                    )}
                  </div>
                </div>

                {editingActingHod && (
                  <div className="pt-3 border-t border-zinc-100 space-y-2.5">
                    <Select
                      label="Select Acting HOD (Leave Cover)"
                      value={selectedActingHodId}
                      onChange={setSelectedActingHodId}
                      options={actingHodOptions}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={savingLeadership}
                        onClick={() => setEditingActingHod(false)}
                        className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingLeadership}
                        onClick={handleSaveActingHod}
                        className="px-2.5 py-1 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        {savingLeadership ? "Saving…" : "Save Cover"}
                      </button>
                    </div>
                  </div>
                )}

                {department.is_acting_hod_active && (
                  <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50/70 border border-amber-200/80 px-3 py-2 rounded-lg">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="font-semibold">Leave cover is active.</span>{" "}
                      {toggledAtLabel
                        ? `Activated ${toggledAtLabel}.`
                        : "Approval authority is delegated."}
                    </div>
                  </div>
                )}

                {!department.hod && department.acting_hod_user_id && (
                  <p className="text-[11px] text-zinc-500">
                    No Primary HOD assigned — activating leave cover delegates department approvals to the Acting HOD.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Tab Navigation */}
          <div
            role="tablist"
            aria-label="Department sections"
            className="flex items-center gap-1 border-b border-zinc-200 overflow-x-auto"
          >
            {tabs.map((tab, idx) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    let nextIdx: number | null = null;
                    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
                    else if (e.key === "ArrowLeft")
                      nextIdx = (idx - 1 + tabs.length) % tabs.length;
                    else if (e.key === "Home") nextIdx = 0;
                    else if (e.key === "End") nextIdx = tabs.length - 1;
                    if (nextIdx !== null) {
                      e.preventDefault();
                      setActiveTab(tabs[nextIdx].id);
                      tabRefs.current[nextIdx]?.focus();
                    }
                  }}
                  className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-t ${
                    isActive
                      ? "border-indigo-600 text-indigo-600"
                      : "border-transparent text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        isActive
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-zinc-100 text-zinc-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          {activeTab === "team" && (
            <section role="tabpanel" aria-label="Department event team">
              <div className="pb-3 border-b border-zinc-200/80 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-zinc-900">Event Team</h4>
                {teamMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onManageTeamClick(department)}
                    disabled={isBusy}
                    className="px-3 py-1.5 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Manage Team</span>
                  </button>
                )}
              </div>

              {teamMembers.length === 0 ? (
                <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-zinc-500">
                    No event coordinators or staff assigned to this department&apos;s team yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => onManageTeamClick(department)}
                    disabled={isBusy}
                    className="px-3 py-1.5 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Team Member</span>
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {teamMembers.map((member) => (
                    <li
                      key={member.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 truncate">
                          {member.full_name}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {member.email}
                          {member.designation ? ` · ${member.designation}` : ""}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200 capitalize shrink-0">
                        {member.role}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {activeTab === "users" && (
            <section role="tabpanel" aria-label="Department users">
              <div className="pb-3 border-b border-zinc-200/80 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-zinc-900">Department Users</h4>
                <Link
                  href="/admin?tab=users"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                >
                  All Users
                </Link>
              </div>

              {users.length > 5 && (
                <div className="py-3 border-b border-zinc-100">
                  <input
                    type="text"
                    name="departmentUserFilter"
                    autoComplete="off"
                    value={userFilter}
                    onChange={(e) => setUserFilter(e.target.value)}
                    placeholder="Filter department users…"
                    aria-label="Filter department users"
                    className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  />
                </div>
              )}

              {filteredUsers.length === 0 ? (
                <div className="py-6 text-xs text-zinc-500">
                  {users.length === 0
                    ? "No user accounts are assigned to this department."
                    : "No users match your filter."}
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {filteredUsers.map((u) => (
                    <li
                      key={u.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 truncate">
                          {u.full_name}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">{u.email}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          translate="no"
                          className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200 uppercase"
                        >
                          {u.role}
                        </span>
                        {!u.is_active && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 text-zinc-500 border border-zinc-200">
                            Inactive
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {activeTab === "events" && (
            <section role="tabpanel" aria-label="Department events">
              <div className="pb-3 border-b border-zinc-200/80 flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-zinc-900">Recent Events</h4>
                <div className="flex items-center gap-2.5">
                  {rawEvents.length > 0 && (
                    <div
                      role="group"
                      aria-label="Filter recent events"
                      className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => setEventFilter("all")}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                          eventFilter === "all"
                            ? "bg-white text-zinc-900 shadow-2xs"
                            : "text-zinc-500 hover:text-zinc-800"
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setEventFilter("active")}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                          eventFilter === "active"
                            ? "bg-white text-zinc-900 shadow-2xs"
                            : "text-zinc-500 hover:text-zinc-800"
                        }`}
                      >
                        Active
                      </button>
                    </div>
                  )}
                  <Link
                    href="/admin?tab=all-events"
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                  >
                    Master Calendar
                  </Link>
                </div>
              </div>

              {filteredEvents.length === 0 ? (
                <div className="py-6 text-xs text-zinc-500">
                  {rawEvents.length === 0
                    ? "No events recorded for this department yet."
                    : "No active events for this department."}
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {filteredEvents.map((ev) => {
                    const badge = getEventStatusBadge(ev.status);
                    const formattedStart =
                      formatLocalizedDateTime(ev.start_time) ?? ev.start_time;
                    return (
                      <li
                        key={ev.id}
                        className="py-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 leading-snug">
                            {ev.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 mt-1">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {formattedStart}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {ev.location_name}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap shrink-0 ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {activeTab === "settings" && (
            <section role="tabpanel" aria-label="Department settings">
              <div className="pb-3 border-b border-zinc-200/80">
                <h4 className="text-sm font-semibold text-zinc-900">
                  Department Status &amp; Danger Zone
                </h4>
              </div>
              <div className="divide-y divide-zinc-200/70">
                <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="text-xs font-semibold text-zinc-800">
                      {department.is_active ? "Deactivate department" : "Activate department"}
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {department.is_active
                        ? "Hides this department from new event creation while preserving historical records."
                        : "Re-enables this department for event scheduling and approvals."}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleToggleActiveStatus}
                    className="px-3 py-1.5 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    {department.is_active ? "Deactivate" : "Activate"}
                  </button>
                </div>

                <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="text-xs font-semibold text-rose-700">Delete department</div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Permanently removes this department. Blocked if active or pending events exist.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDeleteDepartmentClick(department)}
                    className="px-3 py-1.5 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete Department</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
