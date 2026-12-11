"use client";

import { useState, useMemo } from "react";
import { Check, ChevronDown, Plus, Search, Users } from "lucide-react";
import { Community, Department } from "@/types/database";
import { TARGET_AUDIENCE_OPTIONS } from "@/lib/validations";
import { CoHostEntityInput } from "./types";

interface StepAudienceProps {
  originType: "community" | "department";
  hostCommunityId: string;
  hostDepartmentId: string;
  departments: Department[];
  allCommunities: Community[];
  targetAudience: string[];
  toggleAudience: (cohort: string) => void;
  coHosts: CoHostEntityInput[];
  onToggleCoHost: (entity: CoHostEntityInput) => void;
}

export function StepAudience({
  originType,
  hostCommunityId,
  hostDepartmentId,
  departments,
  allCommunities,
  targetAudience,
  toggleAudience,
  coHosts,
  onToggleCoHost,
}: StepAudienceProps) {
  const activeDepartments = useMemo(
    () => departments.filter((d) => d.is_active),
    [departments]
  );

  const selectedDepartmentCount = useMemo(
    () => activeDepartments.filter((d) => targetAudience.includes(d.code)).length,
    [activeDepartments, targetAudience]
  );

  const [showDeptAudience, setShowDeptAudience] = useState(
    selectedDepartmentCount > 0
  );
  const [showCoHosts, setShowCoHosts] = useState(coHosts.length > 0);
  const [coHostQuery, setCoHostQuery] = useState("");

  const coHostDeptOptions = useMemo(
    () =>
      departments.filter(
        (d) => !(originType === "department" && d.id === hostDepartmentId)
      ),
    [departments, originType, hostDepartmentId]
  );

  const coHostCommOptions = useMemo(
    () =>
      allCommunities.filter(
        (c) => !(originType === "community" && c.id === hostCommunityId)
      ),
    [allCommunities, originType, hostCommunityId]
  );

  const filteredCoHostDepts = useMemo(() => {
    const q = coHostQuery.trim().toLowerCase();
    if (!q) return coHostDeptOptions;
    return coHostDeptOptions.filter(
      (d) => d.code.toLowerCase().includes(q) || d.name.toLowerCase().includes(q)
    );
  }, [coHostDeptOptions, coHostQuery]);

  const filteredCoHostComms = useMemo(() => {
    const q = coHostQuery.trim().toLowerCase();
    if (!q) return coHostCommOptions;
    return coHostCommOptions.filter((c) => c.name.toLowerCase().includes(q));
  }, [coHostCommOptions, coHostQuery]);

  const totalCoHostOptions = coHostDeptOptions.length + coHostCommOptions.length;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Target Audience */}
      <fieldset className="p-3.5 sm:p-4 rounded-xl border border-zinc-200/80 bg-white space-y-3">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
            <span>Target Audience</span>
          </legend>
          <span className="text-[11px] text-zinc-500 font-medium">
            {targetAudience.includes("All Students")
              ? "Campus-Wide"
              : `${targetAudience.length} selected`}
          </span>
        </div>

        <p className="text-[11px] text-zinc-500 leading-relaxed">
          Used to check for student-audience clashes with other campus events.
        </p>

        <div className="flex flex-wrap gap-1.5">
          {TARGET_AUDIENCE_OPTIONS.map((aud) => {
            const isSelected = targetAudience.includes(aud);
            return (
              <button
                key={aud}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleAudience(aud)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                  isSelected
                    ? "bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold shadow-2xs"
                    : "bg-white text-zinc-600 border border-zinc-200/90 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                {isSelected && (
                  <Check className="w-3 h-3 text-indigo-600 stroke-[2.5]" aria-hidden="true" />
                )}
                <span>{aud}</span>
              </button>
            );
          })}
        </div>

        {activeDepartments.length > 0 && (
          <div className="pt-2.5 border-t border-zinc-100">
            <button
              type="button"
              aria-expanded={showDeptAudience}
              onClick={() => setShowDeptAudience((prev) => !prev)}
              className="w-full flex items-center justify-between py-1 text-left text-xs font-medium text-zinc-700 hover:text-zinc-900 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <span className="flex items-center gap-2">
                <span>Filter by specific departments</span>
                {selectedDepartmentCount > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                    {selectedDepartmentCount} selected
                  </span>
                )}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-zinc-400 transition-transform ${
                  showDeptAudience ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {showDeptAudience && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activeDepartments.map((dept) => {
                  const isSelected = targetAudience.includes(dept.code);
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      title={dept.name}
                      aria-pressed={isSelected}
                      onClick={() => toggleAudience(dept.code)}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                        isSelected
                          ? "bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold shadow-2xs"
                          : "bg-white text-zinc-600 border border-zinc-200/90 hover:border-zinc-300 hover:bg-zinc-50"
                      }`}
                    >
                      {isSelected && (
                        <Check
                          className="w-3 h-3 text-indigo-600 stroke-[2.5]"
                          aria-hidden="true"
                        />
                      )}
                      <span>{dept.code}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </fieldset>

      {/* Joint Co-Hosts (Optional, Collapsible) */}
      {totalCoHostOptions > 0 && (
        <div className="p-3.5 sm:p-4 rounded-xl border border-zinc-200/80 bg-zinc-50/60">
          <button
            type="button"
            aria-expanded={showCoHosts}
            onClick={() => setShowCoHosts((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-900">
                  Joint Co-Hosts
                </span>
                <span className="text-[11px] text-zinc-400 font-normal">
                  Optional
                </span>
                {coHosts.length > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                    {coHosts.length} selected
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Add collaborating clubs or departments that need parallel sign-off.
              </p>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                showCoHosts ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {showCoHosts && (
            <div className="mt-3 pt-3 border-t border-zinc-200/70 space-y-2.5">
              {totalCoHostOptions > 8 && (
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Filter clubs or departments"
                    value={coHostQuery}
                    onChange={(e) => setCoHostQuery(e.target.value)}
                    placeholder="Filter clubs or departments…"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto py-0.5">
                {filteredCoHostDepts.map((d) => {
                  const selected = coHosts.some(
                    (ch) => ch.entityType === "department" && ch.id === d.id
                  );
                  return (
                    <button
                      key={`dept-${d.id}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onToggleCoHost({ entityType: "department", id: d.id })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
                        selected
                          ? "bg-teal-50 border-teal-300 text-teal-800 font-semibold"
                          : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                      }`}
                    >
                      {selected ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Plus className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                      )}
                      <span>{d.code}</span>
                    </button>
                  );
                })}
                {filteredCoHostComms.map((c) => {
                  const selected = coHosts.some(
                    (ch) => ch.entityType === "community" && ch.id === c.id
                  );
                  return (
                    <button
                      key={`comm-${c.id}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onToggleCoHost({ entityType: "community", id: c.id })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                        selected
                          ? "bg-indigo-50 border-indigo-300 text-indigo-800 font-semibold"
                          : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                      }`}
                    >
                      {selected ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Plus className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                      )}
                      <span>{c.name}</span>
                    </button>
                  );
                })}
                {filteredCoHostDepts.length === 0 && filteredCoHostComms.length === 0 && (
                  <p className="text-[11px] text-zinc-400 py-1">
                    No matching clubs or departments.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
