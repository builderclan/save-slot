"use client";

import { useState } from "react";
import { Plus, ShieldAlert } from "lucide-react";
import type { Community, Department, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { CATEGORIES } from "@/features/lead/components/propose-event-modal/types";
import { principalApi } from "../api";

interface PrincipalGovernanceViewProps {
  section?: "departments" | "communities";
  departments: Department[];
  communities: Community[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, type?: "success" | "error") => void;
}

export function PrincipalGovernanceView({
  section = "departments",
  departments,
  communities,
  onRefresh,
  onNotify,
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
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight">
            {section === "departments" ? "Department Governance" : "Campus Communities"}
          </h3>
          <span
            role="status"
            aria-atomic="true"
            className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
          >
            {section === "departments"
              ? `${departments.length} ${departments.length === 1 ? "dept" : "depts"}`
              : `${communities.length} ${communities.length === 1 ? "community" : "communities"}`}
          </span>
        </div>

        {section === "communities" && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddCommunity((prev) => !prev)}
              className="px-3 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Community</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Add Community Drawer */}
      {section === "communities" && showAddCommunity && (
        <form
          onSubmit={handleCreateCommunity}
          className="px-4 sm:px-6 md:px-10 lg:px-12 py-5 border-b border-zinc-200/80 bg-zinc-50/40 space-y-3"
        >
          <h4 className="text-xs font-semibold text-zinc-900">
            Register Campus Community / Chapter
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              required
              minLength={2}
              value={commName}
              onChange={(e) => setCommName(e.target.value)}
              placeholder="Community Name"
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-zinc-200 bg-white"
            />
            <input
              type="text"
              value={commCode}
              onChange={(e) => setCommCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. GDG)"
              className="px-3 py-2 rounded-lg border border-zinc-200 bg-white font-mono uppercase"
            />
            <select
              value={commScope}
              onChange={(e) => setCommScope(e.target.value === "external" ? "external" : "internal")}
              className="px-3 py-2 rounded-lg border border-zinc-200 bg-white"
            >
              <option value="internal">Internal Club</option>
              <option value="external">External Organization</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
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
              placeholder="Brief scope description..."
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-zinc-200 bg-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCommunity(false)}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingComm}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {creatingComm ? "Creating..." : "Create Community"}
            </button>
          </div>
        </form>
      )}

      {/* Emergency Acting HOD Panel */}
      {section === "departments" && (
        <section aria-label="Department governance" className="bg-white">
          {/* Mobile List (< md) */}
          <div className="md:hidden divide-y divide-zinc-100">
            {departments.map((dept) => (
              <div key={dept.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200/80 font-mono text-[11px] font-medium">
                      {dept.code}
                    </span>
                    <span className="text-xs font-semibold text-zinc-900 truncate">{dept.name}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate">
                    HOD: {dept.hod?.full_name || "Unassigned"} · Cover: {dept.acting_hod?.full_name || "None"}
                  </p>
                </div>
                {dept.acting_hod_user_id ? (
                  <button
                    type="button"
                    disabled={togglingDeptId === dept.id}
                    onClick={() => handleToggleActingHod(dept)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50 ${
                      dept.is_acting_hod_active
                        ? "bg-amber-50 border-amber-300 text-amber-900"
                        : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {dept.is_acting_hod_active ? "Acting Active" : "Activate Cover"}
                  </button>
                ) : (
                  <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1 shrink-0">
                    <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                    No cover
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Cardless Table (md+) */}
          <div className="hidden md:block">
            <table className="w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
                  <th className="py-3 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 w-[36%]">Department</th>
                  <th className="py-3 px-4 w-[22%]">Primary HOD</th>
                  <th className="py-3 px-4 w-[22%]">Acting Cover</th>
                  <th className="py-3 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right">Leave Cover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {departments.map((dept) => (
                  <tr key={dept.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="min-w-12 text-center px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200/80 font-mono text-[11px] font-medium shrink-0">
                          {dept.code}
                        </span>
                        <span className="font-semibold text-zinc-900 truncate">{dept.name}</span>
                      </div>
                    </td>
                    <td className="py-4.5 px-4 text-zinc-700 truncate">
                      {dept.hod?.full_name || "Unassigned"}
                    </td>
                    <td className="py-4.5 px-4 text-zinc-500 truncate">
                      {dept.acting_hod?.full_name || "None configured"}
                    </td>
                    <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right">
                      {dept.acting_hod_user_id ? (
                        <button
                          type="button"
                          disabled={togglingDeptId === dept.id}
                          onClick={() => handleToggleActingHod(dept)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                            dept.is_acting_hod_active
                              ? "bg-amber-50 border-amber-300 text-amber-900 font-semibold"
                              : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                          }`}
                        >
                          {dept.is_acting_hod_active ? "Acting Active" : "Activate Cover"}
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                          No cover
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Communities Overview */}
      {section === "communities" && (
        <section aria-label="Campus communities" className="bg-white">
          {/* Mobile List (< md) */}
          <div className="md:hidden divide-y divide-zinc-100">
            {communities.map((c) => (
              <div key={c.id} className="px-4 py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0">
                      {c.code}
                    </span>
                    <span className="text-xs font-semibold text-zinc-900 truncate">{c.name}</span>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 capitalize shrink-0">
                    {c.scope}
                  </span>
                </div>
                {c.description && (
                  <p className="text-[11px] text-zinc-500 line-clamp-2">{c.description}</p>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Cardless Table (md+) */}
          <div className="hidden md:block">
            <table className="w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500">
                  <th className="py-3 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 w-[34%]">Community</th>
                  <th className="py-3 px-4 w-32">Scope</th>
                  <th className="py-3 px-4 w-28">Category</th>
                  <th className="py-3 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {communities.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50/80 transition-colors">
                    <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="min-w-14 max-w-22 truncate text-center font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0">
                          {c.code}
                        </span>
                        <span className="font-semibold text-zinc-900 truncate">{c.name}</span>
                      </div>
                    </td>
                    <td className="py-4.5 px-4">
                      <span className="text-[11px] px-2 py-0.5 rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 capitalize">
                        {c.scope}
                      </span>
                    </td>
                    <td className="py-4.5 px-4 text-zinc-600 truncate">{c.category}</td>
                    <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-zinc-500 truncate">
                      {c.description || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
