"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  X,
  Building2,
  UserCheck,
  UserMinus,
  ChevronRight,
  Users,
} from "lucide-react";
import type { Department } from "@/types/database";
import { AdminRefreshButton } from "./admin-refresh-button";
import { AdminPaginationFooter } from "./admin-pagination-footer";

interface AdminDepartmentsViewProps {
  departments: Department[];
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onFiltersChange?: (query: { search: string }) => void;
  onAddDepartmentClick: () => void;
  onSelectDepartment?: (departmentId: string) => void;
  onEditDepartmentClick?: (department: Department) => void;
  onManageTeamClick?: (department: Department) => void;
  onToggleActingHod?: (department: Department) => Promise<void>;
  onDeleteDepartmentClick?: (department: Department) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress?: string | null;
}

function AuthorityCell({ dept }: { dept: Department }) {
  if (dept.is_acting_hod_active && dept.acting_hod) {
    return (
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-medium text-zinc-900 truncate">
            {dept.acting_hod.full_name}
          </span>
          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
            Acting
          </span>
        </div>
        <div className="text-[11px] text-zinc-500 truncate mt-0.5">
          Covering for {dept.hod?.full_name || "Unassigned"}
        </div>
      </div>
    );
  }

  if (dept.hod) {
    return (
      <div className="flex items-center gap-1.5 min-w-0">
        <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
        <span className="font-medium text-zinc-800 truncate">{dept.hod.full_name}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <UserMinus className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
      <span className="text-zinc-500">Unassigned</span>
    </div>
  );
}

export function AdminDepartmentsView({
  departments,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onFiltersChange,
  onAddDepartmentClick,
  onSelectDepartment,
  onRefresh,
  isRefreshing = false,
}: AdminDepartmentsViewProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const didMountFiltersRef = useRef(false);
  const onFiltersChangeRef = useRef(onFiltersChange);
  useEffect(() => {
    onFiltersChangeRef.current = onFiltersChange;
  }, [onFiltersChange]);

  useEffect(() => {
    if (!didMountFiltersRef.current) {
      didMountFiltersRef.current = true;
      return;
    }
    const handler = onFiltersChangeRef.current;
    if (!handler) return;
    const timer = setTimeout(() => {
      handler({ search: searchQuery.trim() });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const openDepartment = (departmentId: string) => {
    if (onSelectDepartment) {
      onSelectDepartment(departmentId);
    } else {
      router.push(`/admin?tab=departments&dept=${departmentId}`);
    }
  };

  const isUnmodifiedPrimaryClick = (e: React.MouseEvent) =>
    e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  const trimmedQuery = searchQuery.trim();

  const filteredDepartments = useMemo(() => {
    if (onFiltersChange) return departments;
    if (!trimmedQuery) return departments;
    const q = trimmedQuery.toLowerCase();
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.hod?.full_name || "").toLowerCase().includes(q) ||
        (d.acting_hod?.full_name || "").toLowerCase().includes(q)
    );
  }, [departments, trimmedQuery, onFiltersChange]);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white relative">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-zinc-900 tracking-tight">
              Academic Departments
            </h3>
            <span
              role="status"
              aria-atomic="true"
              className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
            >
              {filteredDepartments.length}{" "}
              {filteredDepartments.length === 1 ? "dept" : "depts"}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

            <div className="relative flex-1 sm:w-60">
              <Search
                className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                name="departmentSearch"
                autoComplete="off"
                spellCheck={false}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, dept, HOD…"
                aria-label="Search departments"
                className="w-full pl-8.5 pr-8 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 placeholder:text-zinc-500 focus-visible:outline-none focus:bg-white focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-colors h-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-700 p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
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

        <div>
          {filteredDepartments.length === 0 ? (
            trimmedQuery ? (
              <div className="px-6 py-16 text-center flex flex-col items-center justify-center">
                <div className="w-11 h-11 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center mb-3 text-zinc-500">
                  <Search className="w-5 h-5" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-semibold text-zinc-900 mb-1">
                  No matching departments
                </h4>
                <p className="text-xs text-zinc-500 max-w-xs mb-4">
                  No departments match &ldquo;{trimmedQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="px-6 py-16 text-center flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center mb-3 text-teal-600">
                  <Building2 className="w-6 h-6" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-semibold text-zinc-900 mb-1">
                  No departments found
                </h4>
                <p className="text-xs text-zinc-500 max-w-xs mb-4">
                  Register academic departments (CSE, ECE, EEE, AI, ME, CE) and assign HODs.
                </p>
                <button
                  type="button"
                  onClick={onAddDepartmentClick}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add First Department</span>
                </button>
              </div>
            )
          ) : (
            <>
              {/* Mobile edge-to-edge list */}
              <div className="md:hidden divide-y divide-zinc-100 bg-white">
                {filteredDepartments.map((dept) => {
                  const teamCount = dept.team_count ?? 0;
                  return (
                    <Link
                      key={dept.id}
                      href={`/admin?tab=departments&dept=${dept.id}`}
                      onClick={(e) => {
                        if (onSelectDepartment && isUnmodifiedPrimaryClick(e)) {
                          e.preventDefault();
                          openDepartment(dept.id);
                        }
                      }}
                      className={`p-4 flex items-center justify-between gap-3 active:bg-slate-100/70 transition-colors ${
                        !dept.is_active ? "opacity-65" : ""
                      }`}
                    >
                      <div className="min-w-0 space-y-2 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            translate="no"
                            className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-teal-50 text-teal-700 border border-teal-200/80"
                          >
                            {dept.code}
                          </span>
                          {!dept.is_active && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 text-zinc-600 border border-zinc-200">
                              Inactive
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                            <Users className="w-3 h-3" aria-hidden="true" />
                            {teamCount} {teamCount === 1 ? "member" : "members"}
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-zinc-900 leading-snug">
                          {dept.name}
                        </h4>

                        <div className="text-xs">
                          <AuthorityCell dept={dept} />
                        </div>
                      </div>

                      <ChevronRight
                        className="w-4 h-4 text-zinc-400 shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>

              {/* Desktop ledger table */}
              <div className="hidden md:block bg-white">
                <table className="w-full table-fixed text-left text-xs text-zinc-700 border-collapse">
                  <thead className="text-zinc-500 text-[11px] font-semibold tracking-wide border-b border-zinc-200/80 select-none">
                    <tr>
                      <th className="py-3.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 w-[32%] lg:w-[34%]">
                        Department
                      </th>
                      <th className="py-3.5 px-4 w-[26%] lg:w-[28%]">
                        Approval Authority
                      </th>
                      <th className="py-3.5 px-4 w-28 lg:w-32">Event Team</th>
                      <th className="py-3.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 w-44 lg:w-48 text-right">
                        Status
                      </th>
                    </tr>
                  </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredDepartments.map((dept) => {
                        const teamCount = dept.team_count ?? 0;
                        return (
                          <tr
                            key={dept.id}
                            tabIndex={0}
                            onClick={(e) => {
                              if (!isUnmodifiedPrimaryClick(e)) return;
                              openDepartment(dept.id);
                            }}
                            onKeyDown={(e) => {
                              if (
                                e.target !== e.currentTarget &&
                                (e.target as HTMLElement).closest("a, button")
                              ) {
                                return;
                              }
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openDepartment(dept.id);
                              }
                            }}
                            className={`hover:bg-zinc-50/80 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40 ${
                              !dept.is_active ? "opacity-65" : ""
                            }`}
                          >
                            <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12">
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  translate="no"
                                  className="min-w-12 text-center px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-teal-50 text-teal-700 border border-teal-200/80 shrink-0"
                                >
                                  {dept.code}
                                </span>
                                <span className="font-semibold text-zinc-900 truncate">
                                  {dept.name}
                                </span>
                              </div>
                            </td>

                            <td className="py-4.5 px-4">
                              <AuthorityCell dept={dept} />
                            </td>

                            <td className="py-4.5 px-4">
                              <span
                                className={
                                  teamCount > 0
                                    ? "font-medium text-zinc-700"
                                    : "text-zinc-500"
                                }
                              >
                                {teamCount > 0
                                  ? `${teamCount} ${teamCount === 1 ? "member" : "members"}`
                                  : "None"}
                              </span>
                            </td>

                            <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right">
                              <div className="inline-flex items-center gap-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                    dept.is_active
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-zinc-100 text-zinc-600 border-zinc-200"
                                  }`}
                                >
                                  {dept.is_active ? "Active" : "Inactive"}
                                </span>
                                <Link
                                  href={`/admin?tab=departments&dept=${dept.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onSelectDepartment && isUnmodifiedPrimaryClick(e)) {
                                      e.preventDefault();
                                      openDepartment(dept.id);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 group-hover:text-indigo-600 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                                >
                                  <span>Manage</span>
                                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              <AdminPaginationFooter
                loadedCount={filteredDepartments.length}
                totalCount={!trimmedQuery ? totalCount : null}
                hasMore={hasMore}
                isLoadingMore={isLoadingMore}
                onLoadMore={onLoadMore}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
