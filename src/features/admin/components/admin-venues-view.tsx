"use client";

import { useState, useMemo } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Building,
  Users,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { Venue } from "@/types/database";
import { Select } from "@/components/ui/select";
import { AdminRefreshButton } from "./admin-refresh-button";

interface AdminVenuesViewProps {
  venues: Venue[];
  onToggleVenueActive: (venue: Venue) => void;
  onAddVenueClick: () => void;
  onEditVenueClick: (venue: Venue) => void;
  onDeleteVenueClick: (venue: Venue) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actionInProgress?: string | null;
}

export function AdminVenuesView({
  venues,
  onToggleVenueActive,
  onAddVenueClick,
  onEditVenueClick,
  onDeleteVenueClick,
  onRefresh,
  isRefreshing = false,
  actionInProgress,
}: AdminVenuesViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "maintenance">("all");

  const { activeCount, maintenanceCount, statusOptions } = useMemo(() => {
    let active = 0;
    for (const v of venues) {
      if (v.is_active) active++;
    }
    const maintenance = venues.length - active;
    return {
      activeCount: active,
      maintenanceCount: maintenance,
      statusOptions: [
        { value: "all", label: `All (${venues.length})` },
        { value: "active", label: `Active (${active})` },
        { value: "maintenance", label: `Maintenance (${maintenance})` },
      ],
    };
  }, [venues]);

  const filteredVenues = useMemo(() => {
    return venues.filter((v) => {
      if (statusFilter === "active" && !v.is_active) return false;
      if (statusFilter === "maintenance" && v.is_active) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = v.name.toLowerCase().includes(q);
        const matchesBuilding = (v.building || "").toLowerCase().includes(q);
        const matchesAddress = (v.address || "").toLowerCase().includes(q);
        const matchesNotes = (v.notes || "").toLowerCase().includes(q);
        return matchesName || matchesBuilding || matchesAddress || matchesNotes;
      }

      return true;
    });
  }, [venues, statusFilter, searchQuery]);

  const hasActiveFilters = statusFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Campus Facilities
          </h3>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums shrink-0">
            {filteredVenues.length} {filteredVenues.length === 1 ? "venue" : "venues"}
          </span>
          {activeCount > 0 && maintenanceCount > 0 && (
            <span className="hidden xl:inline-flex items-center text-[11px] text-zinc-400 tabular-nums">
              {activeCount} active · {maintenanceCount} maintenance
            </span>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <AdminRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />

          <div className="relative flex-1 min-w-[140px] sm:w-52 md:w-60">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              name="venueSearch"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search facilities…"
              aria-label="Search facilities"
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

          <div className="w-34 sm:w-36 shrink-0">
            <Select
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as "all" | "active" | "maintenance")}
              options={statusOptions}
              size="sm"
              aria-label="Filter facilities by status"
              triggerClassName="bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium h-8 py-1 px-2.5 rounded-lg border-zinc-200/90"
            />
          </div>

          <button
            type="button"
            onClick={onAddVenueClick}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] shrink-0 h-8 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Facility</span>
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 w-full">
        {venues.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Building className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No campus facilities yet</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              Add halls, auditoriums, or seminar rooms to make them available for event scheduling.
            </p>
            <button
              type="button"
              onClick={onAddVenueClick}
              className="mt-4 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Facility</span>
            </button>
          </div>
        ) : filteredVenues.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Search className="w-8 h-8 text-zinc-300 mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-900">No matching facilities</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              No facilities match your current search or operational status filter.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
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
            {/* Mobile View (< md): Edge-to-Edge Compact Rows */}
            <div className="md:hidden divide-y divide-zinc-100">
              {filteredVenues.map((v) => (
                <div
                  key={v.id}
                  className="px-5 py-5 space-y-3 active:bg-slate-100/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-zinc-900 text-sm truncate">{v.name}</div>
                      <div className="text-xs text-zinc-500 flex items-center gap-1.5 mt-0.5 tabular-nums">
                        <span className="truncate">{v.building || "Campus Facility"}</span>
                        <span className="text-zinc-300" aria-hidden="true">·</span>
                        <span className="shrink-0">{v.capacity} seats</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={actionInProgress === v.id}
                      onClick={() => onToggleVenueActive(v)}
                      title={`Toggle status for ${v.name}`}
                      aria-label={`Toggle operational status for ${v.name} (currently ${
                        v.is_active ? "Active" : "Maintenance"
                      })`}
                      className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors active:scale-95 disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                        v.is_active
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-amber-50 border-amber-200 text-amber-800"
                      }`}
                    >
                      {v.is_active ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                          <span>Active</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3 text-amber-600" aria-hidden="true" />
                          <span>Maintenance</span>
                        </>
                      )}
                    </button>
                  </div>

                  {(v.address || v.notes) && (
                    <p className="text-[11px] text-zinc-500 line-clamp-2">
                      {v.address || "Main Campus"}
                      {v.notes ? ` — ${v.notes}` : ""}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onEditVenueClick(v)}
                      className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      <Edit2 className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionInProgress === v.id}
                      onClick={() => onDeleteVenueClick(v)}
                      className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-xs font-medium text-rose-600 transition-colors inline-flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs text-zinc-700">
                <thead className="text-zinc-500 text-[11px] font-semibold tracking-wide border-b border-zinc-200/80 select-none">
                  <tr>
                    <th className="w-[26%] py-3.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12">Facility</th>
                    <th className="w-28 py-3.5 px-4">Capacity</th>
                    <th className="w-36 py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Location &amp; Notes</th>
                    <th className="w-32 lg:w-36 py-3.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredVenues.map((v) => (
                    <tr key={v.id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12">
                        <div className="font-semibold text-zinc-900 truncate">{v.name}</div>
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1.5 mt-1 min-w-0">
                          <Building className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">{v.building || "Campus Facility"}</span>
                        </div>
                      </td>

                      <td className="py-4.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-zinc-700 font-medium tabular-nums">
                          <Users className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                          <span>{v.capacity} seats</span>
                        </div>
                      </td>

                      <td className="py-4.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={actionInProgress === v.id}
                          onClick={() => onToggleVenueActive(v)}
                          title={`Toggle status for ${v.name}`}
                          aria-label={`Toggle operational status for ${v.name} (currently ${
                            v.is_active ? "Active" : "Maintenance"
                          })`}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors active:scale-95 disabled:opacity-50 inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                            v.is_active
                              ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/60"
                              : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100/60"
                          }`}
                        >
                          {v.is_active ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3 h-3 text-amber-600" aria-hidden="true" />
                              <span>Maintenance</span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="py-4.5 px-4 min-w-0">
                        <div className="text-zinc-700 truncate">{v.address || "Main Campus Grounds"}</div>
                        {v.notes && (
                          <div className="text-[11px] text-zinc-400 truncate mt-1.5">{v.notes}</div>
                        )}
                      </td>

                      <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onEditVenueClick(v)}
                            className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-500 hover:text-indigo-600 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                            title="Edit Facility"
                            aria-label={`Edit ${v.name}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={actionInProgress === v.id}
                            onClick={() => onDeleteVenueClick(v)}
                            className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-400 hover:text-rose-600 transition-colors cursor-pointer active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                            title="Delete Facility"
                            aria-label={`Delete ${v.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
