"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import type { Community, Department, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CATEGORIES } from "@/features/lead/components/propose-event-modal/types";
import { principalApi } from "../api";

interface PrincipalGovernanceViewProps {
  section?: "departments" | "communities";
  departments: Department[];
  communities: Community[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, type?: "success" | "error") => void;
  totalDepartmentsCount?: number | null;
  hasMoreDepartments?: boolean;
  isLoadingMoreDepartments?: boolean;
  onLoadMoreDepartments?: () => void;
  totalCommunitiesCount?: number | null;
  hasMoreCommunities?: boolean;
  isLoadingMoreCommunities?: boolean;
  onLoadMoreCommunities?: () => void;
}

export function PrincipalGovernanceView({
  section = "departments",
  departments,
  communities,
  onRefresh,
  onNotify,
  totalDepartmentsCount = null,
  hasMoreDepartments = false,
  isLoadingMoreDepartments = false,
  onLoadMoreDepartments,
  totalCommunitiesCount = null,
  hasMoreCommunities = false,
  isLoadingMoreCommunities = false,
  onLoadMoreCommunities,
}: PrincipalGovernanceViewProps) {
  const [togglingDeptId, setTogglingDeptId] = useState<string | null>(null);
  const [showAddCommunity, setShowAddCommunity] = useState(false);
  const [commName, setCommName] = useState("");
  const [commCode, setCommCode] = useState("");
  const [commScope, setCommScope] = useState<"internal" | "external">("internal");
  const [commCategory, setCommCategory] = useState<EventCategory>("Tech");
  const [commDescription, setCommDescription] = useState("");
  const [creatingComm, setCreatingComm] = useState(false);

  const handleToggleActingHod = async (dept: Department) => {
    try {
      setTogglingDeptId(dept.id);
      const next = !dept.is_acting_hod_active;
      await principalApi.toggleActingHod(dept.id, next);
      await onRefresh();
      onNotify(
        next
          ? `Emergency Acting HOD activated for ${dept.code}.`
          : `Acting HOD deactivated for ${dept.code}.`
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to toggle Acting HOD", "error");
    } finally {
      setTogglingDeptId(null);
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreatingComm(true);
      await principalApi.createCommunity({
        name: commName.trim(),
        code: commCode.trim().toUpperCase(),
        scope: commScope,
        category: commCategory,
        description: commDescription.trim(),
      });
      setCommName("");
      setCommCode("");
      setCommDescription("");
      setShowAddCommunity(false);
      await onRefresh();
      onNotify("Community created and available immediately.");
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to create community", "error");
    } finally {
      setCreatingComm(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="shrink-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-10 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-zinc-900">
            {section === "departments" ? "Department Governance" : "Campus Communities"}
          </h3>
          <span
            role="status"
            aria-atomic="true"
            className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
          >
            {section === "departments"
              ? (totalDepartmentsCount ?? departments.length)
              : (totalCommunitiesCount ?? communities.length)}
          </span>
        </div>

        {section === "communities" && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddCommunity((prev) => !prev)}
              className="px-3.5 h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98] transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Community</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Add Community Drawer */}
      {section === "communities" && showAddCommunity && (
        <form
          onSubmit={handleCreateCommunity}
          className="shrink-0 max-h-[60vh] overflow-y-auto px-4 sm:px-6 lg:px-10 py-5 border-b border-zinc-200/80 bg-zinc-50/40 space-y-3"
        >
          <h4 className="text-sm font-semibold text-zinc-900">
            Register Campus Community / Chapter
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
            <input
              type="text"
              required
              minLength={2}
              value={commName}
              onChange={(e) => setCommName(e.target.value)}
              placeholder="Community Name"
              className="sm:col-span-2 h-10 px-3 rounded-lg border border-zinc-200 bg-white focus:outline-none focus:border-zinc-900 transition-colors"
            />
            <input
              type="text"
              value={commCode}
              onChange={(e) => setCommCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. GDG)"
              className="h-10 px-3 rounded-lg border border-zinc-200 bg-white font-mono uppercase focus:outline-none focus:border-zinc-900 transition-colors"
            />
            <select
              value={commScope}
              onChange={(e) => setCommScope(e.target.value === "external" ? "external" : "internal")}
              className="h-10 px-3 rounded-lg border border-zinc-200 bg-white focus:outline-none focus:border-zinc-900 transition-colors"
            >
              <option value="internal">Internal Club</option>
              <option value="external">External Organization</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm items-end">
            <Select
              label="Category"
              value={commCategory}
              onChange={(val) => setCommCategory(val as EventCategory)}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <input
              type="text"
              value={commDescription}
              onChange={(e) => setCommDescription(e.target.value)}
              placeholder="Brief scope description…"
              className="sm:col-span-2 h-10 px-3 rounded-lg border border-zinc-200 bg-white focus:outline-none focus:border-zinc-900 transition-colors"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCommunity(false)}
              className="h-9 px-3.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 cursor-pointer whitespace-nowrap transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingComm}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors"
            >
              {creatingComm ? "Creating…" : "Create Community"}
            </button>
          </div>
        </form>
      )}

      {/* Emergency Acting HOD Panel */}
      {section === "departments" && (
        <section aria-label="Department governance" className="flex-1 overflow-y-auto overflow-x-hidden bg-white">
          {/* Mobile List (< md) */}
          <div className="md:hidden divide-y divide-zinc-100">
            {departments.map((dept) => (
              <div key={dept.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-zinc-900 truncate">{dept.name}</span>
                    {dept.is_acting_hod_active && (
                      <span className="text-xs px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-medium shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 truncate">
                    HOD: {dept.hod?.full_name || "Not assigned"} · Cover:{" "}
                    {dept.acting_hod?.full_name || "Not assigned"}
                  </p>
                </div>
                {dept.acting_hod_user_id ? (
                  <button
                    type="button"
                    disabled={togglingDeptId === dept.id}
                    onClick={() => handleToggleActingHod(dept)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors ${
                      dept.is_acting_hod_active
                        ? "bg-white border-amber-300 text-amber-900 hover:bg-amber-50"
                        : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {dept.is_acting_hod_active ? "Deactivate" : "Activate"}
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          {/* Desktop Cardless Table (md+) */}
          <div className="hidden md:block">
            <table className="w-full table-fixed text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-zinc-200/80 text-xs font-medium text-zinc-500">
                  <th className="py-3 px-4 first:pl-6 lg:first:pl-10 w-[36%]">Department</th>
                  <th className="py-3 px-4 w-[22%]">Primary HOD</th>
                  <th className="py-3 px-4 w-[22%]">Acting Cover</th>
                  <th className="py-3 px-4 last:pr-6 lg:last:pr-10 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {departments.map((dept) => (
                  <tr key={dept.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-4 px-4 first:pl-6 lg:first:pl-10">
                      <span className="font-semibold text-zinc-900 truncate block">{dept.name}</span>
                    </td>
                    <td className="py-4 px-4 truncate">
                      {dept.hod?.full_name ? (
                        <span className="text-zinc-700">{dept.hod.full_name}</span>
                      ) : (
                        <span className="text-zinc-400">Not assigned</span>
                      )}
                    </td>
                    <td className="py-4 px-4">
                      {dept.acting_hod?.full_name ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-zinc-700 truncate">{dept.acting_hod.full_name}</span>
                          {dept.is_acting_hod_active && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-medium whitespace-nowrap shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400">Not assigned</span>
                      )}
                    </td>
                    <td className="py-4 px-4 last:pr-6 lg:last:pr-10 text-right">
                      {dept.acting_hod_user_id ? (
                        <button
                          type="button"
                          disabled={togglingDeptId === dept.id}
                          onClick={() => handleToggleActingHod(dept)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors ${
                            dept.is_acting_hod_active
                              ? "bg-white border-amber-300 text-amber-900 hover:bg-amber-50"
                              : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          {dept.is_acting_hod_active ? "Deactivate Cover" : "Activate Cover"}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(hasMoreDepartments ||
            (totalDepartmentsCount !== null && totalDepartmentsCount > departments.length)) && (
            <div className="px-4 sm:px-6 lg:px-10 py-3.5 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <span className="text-xs text-zinc-500 tabular-nums">
                {totalDepartmentsCount !== null
                  ? `Showing ${departments.length} of ${totalDepartmentsCount}`
                  : `Showing ${departments.length} loaded`}
              </span>
              {hasMoreDepartments && onLoadMoreDepartments && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onLoadMoreDepartments}
                  disabled={isLoadingMoreDepartments}
                  leftIcon={
                    isLoadingMoreDepartments ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : undefined
                  }
                >
                  {isLoadingMoreDepartments ? "Loading…" : "Load more"}
                </Button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Communities Overview */}
      {section === "communities" && (
        <section aria-label="Campus communities" className="flex-1 overflow-y-auto overflow-x-hidden bg-white">
          {/* Mobile List (< md) */}
          <div className="md:hidden divide-y divide-zinc-100">
            {communities.map((c) => (
              <div key={c.id} className="px-4 py-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900 truncate">{c.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 capitalize whitespace-nowrap shrink-0">
                    {c.scope}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 truncate">
                  Lead: {c.lead_name || "Not assigned"} · FIC: {c.fic_names?.length ? c.fic_names.join(", ") : "Not assigned"}
                </p>
                {c.description && (
                  <p className="text-xs text-zinc-500 line-clamp-2">{c.description}</p>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Cardless Table (md+) */}
          <div className="hidden md:block">
            <table className="w-full table-fixed text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-zinc-200/80 text-xs font-medium text-zinc-500">
                  <th className="py-3 px-4 first:pl-6 lg:first:pl-10 w-[24%]">Name</th>
                  <th className="py-3 px-4 w-24">Type</th>
                  <th className="py-3 px-4 w-[18%]">Lead</th>
                  <th className="py-3 px-4 w-[18%]">FIC</th>
                  <th className="py-3 px-4 last:pr-6 lg:last:pr-10">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {communities.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-4 px-4 first:pl-6 lg:first:pl-10">
                      <span className="font-semibold text-zinc-900 truncate block">{c.name}</span>
                    </td>
                    <td className="py-4 px-4">
                      <span className="text-xs px-2 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 capitalize whitespace-nowrap">
                        {c.scope}
                      </span>
                    </td>
                    <td className="py-4 px-4 truncate">
                      {c.lead_name ? (
                        <span className="text-zinc-700">{c.lead_name}</span>
                      ) : (
                        <span className="text-zinc-400">Not assigned</span>
                      )}
                    </td>
                    <td className="py-4 px-4 truncate">
                      {c.fic_names?.length ? (
                        <span className="text-zinc-700">{c.fic_names.join(", ")}</span>
                      ) : (
                        <span className="text-zinc-400">Not assigned</span>
                      )}
                    </td>
                    <td className="py-4 px-4 last:pr-6 lg:last:pr-10 truncate">
                      {c.description ? (
                        <span className="text-zinc-500">{c.description}</span>
                      ) : (
                        <span className="text-zinc-400">No description</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(hasMoreCommunities ||
            (totalCommunitiesCount !== null && totalCommunitiesCount > communities.length)) && (
            <div className="px-4 sm:px-6 lg:px-10 py-3.5 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <span className="text-xs text-zinc-500 tabular-nums">
                {totalCommunitiesCount !== null
                  ? `Showing ${communities.length} of ${totalCommunitiesCount}`
                  : `Showing ${communities.length} loaded`}
              </span>
              {hasMoreCommunities && onLoadMoreCommunities && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onLoadMoreCommunities}
                  disabled={isLoadingMoreCommunities}
                  leftIcon={
                    isLoadingMoreCommunities ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : undefined
                  }
                >
                  {isLoadingMoreCommunities ? "Loading…" : "Load more"}
                </Button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
