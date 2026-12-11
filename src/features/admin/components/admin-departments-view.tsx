"use client";

import { useState, useMemo } from "react";
import { Plus, Search, Edit2, Trash2, X, Building2, ShieldAlert, UserCheck, Users } from "lucide-react";
import type { Department } from "@/types/database";
import { AdminRefreshButton } from "./admin-refresh-button";

interface AdminDepartmentsViewProps {
  departments: Department[];
  onAddDepartmentClick: () => void;
  onEditDepartmentClick: (department: Department) => void;
  onManageTeamClick: (department: Department) => void;
  onToggleActingHod: (department: Department) => Promise<void>;
  onDeleteDepartmentClick: (department: Department) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress?: string | null;
}

export function AdminDepartmentsView({
  departments,
  onAddDepartmentClick,
  onEditDepartmentClick,
  onManageTeamClick,
  onToggleActingHod,
  onDeleteDepartmentClick,
  onRefresh,
  isRefreshing = false,
  actionInProgress,
}: AdminDepartmentsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredDepartments = useMemo(() => {
    if (!searchQuery.trim()) return departments;
    const q = searchQuery.toLowerCase();
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.hod?.full_name || "").toLowerCase().includes(q) ||
        (d.acting_hod?.full_name || "").toLowerCase().includes(q)
    );
  }, [departments, searchQuery]);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-zinc-50/50 relative">
      <div className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-zinc-900 tracking-tight">Academic Departments</h3>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60">
              {filteredDepartments.length} {filteredDepartments.length === 1 ? "dept" : "depts"}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

            <div className="relative flex-1 sm:w-60">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, dept, HOD…"
                aria-label="Search departments"
                className="w-full pl-8.5 pr-8 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus:bg-white focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-colors h-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onAddDepartmentClick}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0 h-8 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Dept</span>
            </button>
          </div>
        </div>

        <div className="p-0 md:p-5">
          {filteredDepartments.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-dashed border-zinc-200 bg-white m-4 md:m-0 flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center mb-3 text-teal-600">
                <Building2 className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-zinc-800 mb-1">No departments found</h4>
              <p className="text-xs text-zinc-500 max-w-xs mb-4">
                Register academic departments (CSE, ECE, EEE, AI, ME, CE) and assign HODs.
              </p>
              <button
                type="button"
                onClick={onAddDepartmentClick}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Department</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile edge-to-edge list */}
              <div className="md:hidden divide-y divide-zinc-200 bg-white border-y border-zinc-200">
                {filteredDepartments.map((dept) => {
                  const isBusy = actionInProgress === dept.id;
                  return (
                    <div key={dept.id} className="p-4 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-teal-50 text-teal-700 border border-teal-200/80">
                              {dept.code}
                            </span>
                            {!dept.is_active && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 text-zinc-600 border border-zinc-200">
                                Inactive
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-zinc-900 mt-1.5 line-clamp-1">
                            {dept.name}
                          </h4>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onManageTeamClick(dept)}
                            disabled={isBusy}
                            className="p-2 rounded-lg text-zinc-500 hover:text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                            aria-label={`Manage team for ${dept.name}`}
                            title="Manage Event Team"
                          >
                            <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditDepartmentClick(dept)}
                            disabled={isBusy}
                            className="p-2 rounded-lg text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                            aria-label={`Edit ${dept.name}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDepartmentClick(dept)}
                            disabled={isBusy}
                            className="p-2 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                            aria-label={`Delete ${dept.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100 flex items-center gap-2">
                          <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                              Primary HOD
                            </div>
                            <div className="font-semibold text-zinc-800 truncate">
                              {dept.hod?.full_name || "Unassigned"}
                            </div>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-100 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                              Acting HOD (Leave Cover)
                            </div>
                            <div className="font-semibold text-zinc-800 truncate">
                              {dept.acting_hod?.full_name || "Not configured"}
                            </div>
                          </div>
                          {dept.acting_hod_user_id && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onToggleActingHod(dept)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                                dept.is_acting_hod_active
                                  ? "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                                  : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100"
                              }`}
                            >
                              {dept.is_acting_hod_active ? "Acting Active" : "Activate"}
                            </button>
                          )}
                        </div>
                      </div>

                      {dept.is_acting_hod_active && (
                        <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200/80 px-2.5 py-1.5 rounded-lg">
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                          <span>Acting HOD authority currently active.</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop ledger table */}
              <div className="hidden md:block rounded-xl border border-zinc-200/90 bg-white overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200/80 bg-zinc-50/70 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        <th className="py-2.5 px-4">Department</th>
                        <th className="py-2.5 px-4">Primary HOD</th>
                        <th className="py-2.5 px-4">Acting HOD (Leave Cover)</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredDepartments.map((dept) => {
                        const isBusy = actionInProgress === dept.id;
                        return (
                          <tr key={dept.id} className="hover:bg-zinc-50/70 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-teal-50 text-teal-700 border border-teal-200/80 shrink-0">
                                  {dept.code}
                                </span>
                                <span className="font-semibold text-zinc-900 truncate">
                                  {dept.name}
                                </span>
                                {!dept.is_active && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 text-zinc-600 border border-zinc-200 shrink-0">
                                    Inactive
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 text-zinc-700">
                                <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                                <span className={dept.hod?.full_name ? "font-medium text-zinc-800" : "text-zinc-400"}>
                                  {dept.hod?.full_name || "Unassigned"}
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center justify-between gap-2 max-w-xs">
                                <div className="min-w-0">
                                  <div className={dept.acting_hod?.full_name ? "font-medium text-zinc-800 truncate" : "text-zinc-400 truncate"}>
                                    {dept.acting_hod?.full_name || "Not configured"}
                                  </div>
                                  {dept.is_acting_hod_active && (
                                    <div className="flex items-center gap-1 text-[10px] text-amber-700 mt-0.5">
                                      <ShieldAlert className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
                                      <span>Authority active</span>
                                    </div>
                                  )}
                                </div>
                                {dept.acting_hod_user_id && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => onToggleActingHod(dept)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap active:scale-95 disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                                      dept.is_acting_hod_active
                                        ? "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                                        : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100"
                                    }`}
                                  >
                                    {dept.is_acting_hod_active ? "Acting Active" : "Activate"}
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onManageTeamClick(dept)}
                                  disabled={isBusy}
                                  className="px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50/70 text-[11px] font-medium text-teal-800 hover:bg-teal-100 transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                                >
                                  <Users className="w-3 h-3" aria-hidden="true" />
                                  <span>Team</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditDepartmentClick(dept)}
                                  disabled={isBusy}
                                  className="px-2.5 py-1 rounded-lg border border-zinc-200 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteDepartmentClick(dept)}
                                  disabled={isBusy}
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                                  title="Delete Department"
                                  aria-label={`Delete ${dept.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
