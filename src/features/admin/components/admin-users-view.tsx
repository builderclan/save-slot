"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { Users, Plus, Search, Edit2, Trash2, X, Mail, ShieldCheck, Building2 } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Select } from "@/components/ui/select";
import type { AdminUserRow, UserRole } from "@/types/database";
import { AdminRefreshButton } from "./admin-refresh-button";
import { AdminPaginationFooter } from "./admin-pagination-footer";

interface AdminUsersViewProps {
  users: AdminUserRow[];
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onFiltersChange?: (query: { search: string; role: string }) => void;
  currentUserId?: string;
  onAddUserClick: () => void;
  onEditUserClick: (user: AdminUserRow) => void;
  onDeleteUserClick: (user: AdminUserRow) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress?: string | null;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "IT Admin",
  principal: "Principal",
  vice_principal: "Vice Principal",
  hod: "HOD",
  fic: "FIC",
  staff: "Faculty / Staff",
  lead: "Student Lead",
};

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  admin: "bg-amber-50 text-amber-800 border-amber-200/80",
  principal: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  vice_principal: "bg-violet-50 text-violet-700 border-violet-200/80",
  hod: "bg-teal-50 text-teal-700 border-teal-200/80",
  fic: "bg-sky-50 text-sky-700 border-sky-200/80",
  staff: "bg-zinc-100 text-zinc-700 border-zinc-200/80",
  lead: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
};

export function AdminUsersView({
  users,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onFiltersChange,
  currentUserId,
  onAddUserClick,
  onEditUserClick,
  onDeleteUserClick,
  onRefresh,
  isRefreshing = false,
  actionInProgress,
}: AdminUsersViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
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
      handler({ search: searchQuery.trim(), role: roleFilter });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, roleFilter]);

  const filteredUsers = useMemo(() => {
    if (onFiltersChange) return users;
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        ROLE_LABELS[u.role].toLowerCase().includes(q) ||
        (u.designation || "").toLowerCase().includes(q) ||
        (u.department_code || "").toLowerCase().includes(q) ||
        (u.department_name || "").toLowerCase().includes(q) ||
        (u.community_name || "").toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter, onFiltersChange]);

  const roleOptions = useMemo(() => {
    const counts = new Map<UserRole, number>();
    for (const u of users) {
      counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    }
    return [
      { value: "all", label: `All Roles (${users.length})` },
      ...(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => ({
        value: role,
        label: `${ROLE_LABELS[role]} (${counts.get(role) ?? 0})`,
      })),
    ];
  }, [users]);

  const hasActiveFilters = roleFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            User Accounts
          </h3>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums shrink-0">
            {filteredUsers.length} {filteredUsers.length === 1 ? "account" : "accounts"}
          </span>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

          <div className="relative flex-1 min-w-[140px] sm:w-52 md:w-56">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              name="userSearch"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, dept, role…"
              aria-label="Search users"
              className="w-full pl-8.5 pr-7 py-1.5 rounded-lg border border-zinc-200/90 bg-zinc-50/70 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:bg-white focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-colors h-8"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="w-40 sm:w-44 shrink-0">
            <Select
              value={roleFilter}
              onChange={setRoleFilter}
              options={roleOptions}
              size="sm"
              aria-label="Filter users by role"
              triggerClassName="bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium h-8 py-1 px-2.5 rounded-lg border-zinc-200/90"
            />
          </div>

          <button
            type="button"
            onClick={onAddUserClick}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] shrink-0 h-8 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 w-full">
        {users.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Users className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No user accounts yet</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              Provision faculty, HOD, FIC, executive, or student lead accounts to assign responsibilities.
            </p>
            <button
              type="button"
              onClick={onAddUserClick}
              className="mt-4 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Provision User</span>
            </button>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Search className="w-8 h-8 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No matching accounts</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              No accounts match your current search or role filter.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setRoleFilter("all");
                  setSearchQuery("");
                }}
                className="mt-4 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile edge-to-edge list */}
            <div className="divide-y divide-zinc-100 md:hidden">
              {filteredUsers.map((u) => {
                const isSelf = currentUserId === u.id;
                return (
                  <div
                    key={u.id}
                    className="px-4 py-4 flex items-start justify-between gap-3 active:bg-slate-100/70 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <UserAvatar name={u.full_name} role={u.role} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-zinc-900 truncate">
                            {u.full_name}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md">
                              You
                            </span>
                          )}
                          {u.is_active === false && (
                            <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-md">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 truncate mt-0.5 flex items-center gap-1">
                          <Mail className="w-3 h-3 shrink-0 text-zinc-400" aria-hidden="true" />
                          <span className="truncate">{u.email}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              ROLE_BADGE_CLASSES[u.role]
                            }`}
                          >
                            {ROLE_LABELS[u.role]}
                          </span>
                          {u.department_code && (
                            <span className="text-[11px] font-mono font-medium px-1.5 py-0.5 rounded-md bg-zinc-100 text-zinc-700">
                              {u.department_code}
                            </span>
                          )}
                          {u.community_memberships && u.community_memberships.length > 0 ? (
                            u.community_memberships.map((m) => (
                              <span
                                key={m.community_id}
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700"
                              >
                                {m.community_code || m.community_name} · {m.role.toUpperCase()}
                              </span>
                            ))
                          ) : u.community_name ? (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                              {u.community_name}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditUserClick(u)}
                        disabled={actionInProgress === u.id}
                        className="p-2 rounded-lg text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        aria-label={`Edit ${u.full_name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => onDeleteUserClick(u)}
                          disabled={actionInProgress === u.id}
                          className="p-2 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                          aria-label={`Delete ${u.full_name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs text-zinc-700">
                <thead className="text-zinc-500 text-[11px] font-semibold tracking-wide border-b border-zinc-200/80 select-none">
                  <tr>
                    <th className="w-[30%] lg:w-[24%] xl:w-[23%] py-3.5 px-4 lg:px-5 xl:px-6 first:pl-6 md:first:pl-10 lg:first:pl-12">
                      Member
                    </th>
                    <th className="w-36 lg:w-44 xl:w-48 py-3.5 px-4 lg:px-5 xl:px-6">Role</th>
                    <th className="w-28 lg:w-64 xl:w-88 py-3.5 px-4 lg:px-5 xl:px-6">Department</th>
                    <th className="py-3.5 px-4 lg:px-5 xl:px-6">Community / Scope</th>
                    <th className="w-28 lg:w-32 py-3.5 px-4 lg:px-5 xl:px-6 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredUsers.map((u) => {
                    const isSelf = currentUserId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-4.5 px-4 lg:px-5 xl:px-6 first:pl-6 md:first:pl-10 lg:first:pl-12">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar name={u.full_name} role={u.role} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-zinc-900 truncate">
                                  {u.full_name}
                                </span>
                                {isSelf && (
                                  <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md shrink-0">
                                    You
                                  </span>
                                )}
                                {u.is_active === false && (
                                  <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-md shrink-0">
                                    Inactive
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                                {u.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-4.5 px-4 lg:px-5 xl:px-6 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                              ROLE_BADGE_CLASSES[u.role]
                            }`}
                          >
                            <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{ROLE_LABELS[u.role]}</span>
                          </span>
                        </td>
                        <td className="py-4.5 px-4 lg:px-5 xl:px-6 min-w-0">
                          {u.department_code || u.department_name ? (
                            <span
                              title={u.department_name || u.department_code || undefined}
                              className="inline-flex items-center gap-1.5 max-w-full text-[11px] font-medium text-zinc-700 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200/60"
                            >
                              <Building2 className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                              <span className="font-mono font-medium lg:hidden">
                                {u.department_code || u.department_name}
                              </span>
                              <span className="hidden lg:inline truncate">
                                {u.department_name || u.department_code}
                              </span>
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="py-4.5 px-4 lg:px-5 xl:px-6 min-w-0">
                          {u.community_memberships && u.community_memberships.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {u.community_memberships.map((m) => (
                                <span
                                  key={m.community_id}
                                  title={`${m.community_name} (${m.role})`}
                                  className="inline-flex items-center gap-1 max-w-full min-w-0 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/70"
                                >
                                  <span className="truncate">{m.community_code || m.community_name}</span>
                                  <span className="text-[10px] uppercase font-semibold text-emerald-700 shrink-0 whitespace-nowrap">
                                    · {m.role}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : u.community_name ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-medium text-zinc-800 truncate">
                                {u.community_name}
                              </span>
                              {u.community_member_role && (
                                <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
                                  {u.community_member_role}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="py-4.5 px-4 lg:px-5 xl:px-6 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onEditUserClick(u)}
                              disabled={actionInProgress === u.id}
                              className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-500 hover:text-indigo-600 transition-colors cursor-pointer active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                              title="Edit User"
                              aria-label={`Edit ${u.full_name}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => onDeleteUserClick(u)}
                                disabled={actionInProgress === u.id}
                                className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-400 hover:text-rose-600 transition-colors cursor-pointer active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                                title="Delete User"
                                aria-label={`Delete ${u.full_name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <AdminPaginationFooter
              loadedCount={filteredUsers.length}
              totalCount={!hasActiveFilters ? totalCount : null}
              hasMore={hasMore}
              isLoadingMore={isLoadingMore}
              onLoadMore={onLoadMore}
            />
          </>
        )}
      </div>
    </div>
  );
}
