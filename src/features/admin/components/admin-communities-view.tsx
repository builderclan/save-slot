"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  X,
  Compass,
  Globe,
  Building2,
  Calendar,
  UserCheck,
  UserMinus,
  ChevronRight,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import type { AdminCommunityRow, CommunityScope } from "@/types/database";
import { AdminRefreshButton } from "./admin-refresh-button";
import { AdminPaginationFooter } from "./admin-pagination-footer";

interface AdminCommunitiesViewProps {
  communities: AdminCommunityRow[];
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onFiltersChange?: (query: {
    search: string;
    scope: "all" | "internal" | "external";
  }) => void;
  onAddCommunityClick: () => void;
  onSelectCommunity?: (communityId: string) => void;
  onEditCommunityClick?: (community: AdminCommunityRow) => void;
  onDeleteCommunityClick?: (community: AdminCommunityRow) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress?: string | null;
}

function ScopeBadge({ scope }: { scope: CommunityScope }) {
  const isExternal = scope === "external";
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
        isExternal
          ? "bg-amber-50 text-amber-800 border-amber-200/80"
          : "bg-indigo-50 text-indigo-700 border-indigo-200/80"
      }`}
    >
      {isExternal ? (
        <Globe className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      ) : (
        <Building2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      )}
      <span>{isExternal ? "External Chapter" : "Internal Club"}</span>
    </span>
  );
}

export function AdminCommunitiesView({
  communities,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onFiltersChange,
  onAddCommunityClick,
  onSelectCommunity,
  onRefresh,
  isRefreshing = false,
}: AdminCommunitiesViewProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | CommunityScope>("all");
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
      handler({ search: searchQuery.trim(), scope: scopeFilter });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, scopeFilter]);

  const openCommunity = (communityId: string) => {
    if (onSelectCommunity) {
      onSelectCommunity(communityId);
    } else {
      router.push(`/admin?tab=communities&community=${communityId}`);
    }
  };

  const isUnmodifiedPrimaryClick = (e: React.MouseEvent) =>
    e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  const trimmedQuery = searchQuery.trim();
  const hasActiveFilters = Boolean(trimmedQuery) || scopeFilter !== "all";

  const filteredCommunities = useMemo(() => {
    if (onFiltersChange) return communities;
    const q = trimmedQuery.toLowerCase();
    return communities.filter((c) => {
      if (scopeFilter !== "all" && c.scope !== scopeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.code || "").toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.lead_name || "").toLowerCase().includes(q) ||
        (c.fic_names || []).some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [communities, trimmedQuery, scopeFilter, onFiltersChange]);

  const scopeOptions = useMemo(() => {
    let internalCount = 0;
    let externalCount = 0;
    for (const c of communities) {
      if (c.scope === "internal") internalCount += 1;
      else if (c.scope === "external") externalCount += 1;
    }
    return [
      { value: "all", label: `All Scopes (${communities.length})` },
      { value: "internal", label: `Internal Clubs (${internalCount})` },
      { value: "external", label: `External Chapters (${externalCount})` },
    ];
  }, [communities]);

  const clearFilters = () => {
    setSearchQuery("");
    setScopeFilter("all");
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white relative">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <h3 className="text-base font-bold text-zinc-900 tracking-tight">
              Communities &amp; Chapters
            </h3>
            <span
              role="status"
              aria-atomic="true"
              className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
            >
              {filteredCommunities.length}{" "}
              {filteredCommunities.length === 1 ? "community" : "communities"}
            </span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto min-w-0">
            <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

            <div className="w-40 shrink-0">
              <Select
                value={scopeFilter}
                onChange={(val) => setScopeFilter(val as "all" | CommunityScope)}
                options={scopeOptions}
                size="sm"
                aria-label="Filter communities by scope"
              />
            </div>

            <div className="relative flex-1 min-w-[160px] sm:w-48 lg:flex-initial">
              <Search
                className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                name="communitySearch"
                autoComplete="off"
                spellCheck={false}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, code, FIC, lead…"
                aria-label="Search communities"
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
              onClick={onAddCommunityClick}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0 h-8 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Community</span>
            </button>
          </div>
        </div>

        <div>
          {filteredCommunities.length === 0 ? (
            hasActiveFilters ? (
              <div className="px-6 py-16 text-center flex flex-col items-center justify-center">
                <div className="w-11 h-11 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center mb-3 text-zinc-500">
                  <Search className="w-5 h-5" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-semibold text-zinc-900 mb-1">
                  No matching communities
                </h4>
                <p className="text-xs text-zinc-500 max-w-xs mb-4">
                  {trimmedQuery
                    ? `No communities match “${trimmedQuery}” in the selected scope.`
                    : "No communities found in the selected scope."}
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="px-6 py-16 text-center flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-3 text-indigo-600">
                  <Compass className="w-6 h-6" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-semibold text-zinc-900 mb-1">
                  No communities found
                </h4>
                <p className="text-xs text-zinc-500 max-w-xs mb-4">
                  Register internal student clubs and external society chapters with assigned Faculty-in-Charge.
                </p>
                <button
                  type="button"
                  onClick={onAddCommunityClick}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Register First Community</span>
                </button>
              </div>
            )
          ) : (
            <>
              {/* Mobile edge-to-edge list */}
              <div className="md:hidden divide-y divide-zinc-100 bg-white">
                {filteredCommunities.map((comm) => {
                  const eventLabel = comm.event_count === 1 ? "event" : "events";
                  const memberLabel = comm.member_count === 1 ? "member" : "members";
                  return (
                    <Link
                      key={comm.id}
                      href={`/admin?tab=communities&community=${comm.id}`}
                      onClick={(e) => {
                        if (onSelectCommunity && isUnmodifiedPrimaryClick(e)) {
                          e.preventDefault();
                          openCommunity(comm.id);
                        }
                      }}
                      className="p-4 flex items-center justify-between gap-3 active:bg-slate-100/70 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              translate="no"
                              className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                            >
                              {comm.code}
                            </span>
                            <ScopeBadge scope={comm.scope} />
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
                              {comm.category}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-zinc-900 leading-snug">
                            {comm.name}
                          </h4>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                          <span className="inline-flex items-center gap-1.5">
                            {comm.lead_name ? (
                              <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                            ) : (
                              <UserMinus className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            )}
                            <span className="text-zinc-500">Lead:</span>
                            <span className={comm.lead_name ? "font-medium text-zinc-800" : "text-zinc-500"}>
                              {comm.lead_name || "Unassigned"}
                            </span>
                          </span>

                          <span>
                            <span className="text-zinc-500">FIC:</span>{" "}
                            <span
                              className={
                                comm.fic_names && comm.fic_names.length > 0
                                  ? "font-medium text-zinc-800"
                                  : "text-zinc-500"
                              }
                            >
                              {comm.fic_names && comm.fic_names.length > 0
                                ? comm.fic_names.join(", ")
                                : "None"}
                            </span>
                          </span>

                          <span className="inline-flex items-center gap-1 text-zinc-500 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            <span>
                              {comm.event_count} {eventLabel}, {comm.member_count} {memberLabel}
                            </span>
                          </span>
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
                      <th className="py-3.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 w-[26%] lg:w-[28%]">
                        Community
                      </th>
                      <th className="py-3.5 px-4 w-36 lg:w-40">Scope</th>
                      <th className="py-3.5 px-4">Leadership</th>
                      <th className="py-3.5 px-4 w-28 lg:w-32">Activity</th>
                      <th className="py-3.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 w-28 lg:w-32 text-right">
                        Manage
                      </th>
                    </tr>
                  </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredCommunities.map((comm) => {
                        const eventLabel = comm.event_count === 1 ? "event" : "events";
                        const memberLabel = comm.member_count === 1 ? "member" : "members";
                        return (
                          <tr
                            key={comm.id}
                            tabIndex={0}
                            onClick={(e) => {
                              if (!isUnmodifiedPrimaryClick(e)) return;
                              openCommunity(comm.id);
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
                                openCommunity(comm.id);
                              }
                            }}
                            className="hover:bg-zinc-50/80 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40"
                          >
                            <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12">
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  translate="no"
                                  title={comm.code}
                                  className="min-w-14 max-w-22 truncate text-center px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0"
                                >
                                  {comm.code}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <div className="font-semibold text-zinc-900 truncate">
                                    {comm.name}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 truncate">
                                    {comm.category}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-4.5 px-4">
                              <ScopeBadge scope={comm.scope} />
                            </td>

                            <td className="py-4.5 px-4">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-1.5 text-zinc-700">
                                  {comm.lead_name ? (
                                    <UserCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                                  ) : (
                                    <UserMinus className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                                  )}
                                  <span className="text-zinc-500">Lead:</span>
                                  <span className={comm.lead_name ? "font-medium text-zinc-800 truncate" : "text-zinc-500"}>
                                    {comm.lead_name || "Unassigned"}
                                  </span>
                                </div>
                                <div className="text-[11px] text-zinc-500 truncate">
                                  FIC:{" "}
                                  <span
                                    className={
                                      comm.fic_names && comm.fic_names.length > 0
                                        ? "font-medium text-zinc-700"
                                        : "text-zinc-500"
                                    }
                                  >
                                    {comm.fic_names && comm.fic_names.length > 0
                                      ? comm.fic_names.join(", ")
                                      : "None"}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="py-4.5 px-4">
                              <div className="text-zinc-700 font-medium tabular-nums">
                                {comm.event_count} {eventLabel}
                              </div>
                              <div className="text-[11px] text-zinc-500 tabular-nums">
                                {comm.member_count} {memberLabel}
                              </div>
                            </td>

                            <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right">
                              <Link
                                href={`/admin?tab=communities&community=${comm.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onSelectCommunity && isUnmodifiedPrimaryClick(e)) {
                                    e.preventDefault();
                                    openCommunity(comm.id);
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 group-hover:text-indigo-600 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                              >
                                <span>Manage</span>
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              <AdminPaginationFooter
                loadedCount={filteredCommunities.length}
                totalCount={!hasActiveFilters ? totalCount : null}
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
