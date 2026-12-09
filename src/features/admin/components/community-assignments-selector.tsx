"use client";

import { useMemo } from "react";
import { Select } from "@/components/ui/select";
import type { AdminCommunityRow, UserRole } from "@/types/database";

export type CommunityMemberRole = "lead" | "fic" | "member";
export type CommunityAssignmentsMap = Record<string, CommunityMemberRole>;

export interface CommunityAssignmentPayload {
  communityId: string;
  role: CommunityMemberRole;
}

const COMMUNITY_ROLE_OPTIONS: { value: CommunityMemberRole; label: string }[] = [
  { value: "lead", label: "Student Lead" },
  { value: "fic", label: "Faculty-in-Charge (FIC)" },
  { value: "member", label: "Member" },
];

export function getDefaultCommunityRole(userRole: UserRole): CommunityMemberRole {
  if (userRole === "lead") return "lead";
  if (userRole === "fic") return "fic";
  return "member";
}

export function assignmentsMapToArray(
  assignments: CommunityAssignmentsMap
): CommunityAssignmentPayload[] {
  return Object.entries(assignments).map(([communityId, role]) => ({
    communityId,
    role,
  }));
}

interface CommunityAssignmentsSelectorProps {
  communities: AdminCommunityRow[];
  assignments: CommunityAssignmentsMap;
  onChange: React.Dispatch<React.SetStateAction<CommunityAssignmentsMap>>;
  defaultRole: CommunityMemberRole;
  label?: string;
}

export function CommunityAssignmentsSelector({
  communities,
  assignments,
  onChange,
  defaultRole,
  label = "Community Assignments",
}: CommunityAssignmentsSelectorProps) {
  const assignedCount = Object.keys(assignments).length;

  const sortedCommunities = useMemo(
    () => [...communities].sort((a, b) => a.name.localeCompare(b.name)),
    [communities]
  );

  const toggleCommunity = (communityId: string) => {
    onChange((prev) => {
      if (prev[communityId]) {
        const next = { ...prev };
        delete next[communityId];
        return next;
      }
      return { ...prev, [communityId]: defaultRole };
    });
  };

  const updateCommunityRole = (communityId: string, role: CommunityMemberRole) => {
    onChange((prev) => ({
      ...prev,
      [communityId]: role,
    }));
  };

  const clearAll = () => {
    onChange({});
  };

  return (
    <div className="pt-2 border-t border-zinc-100 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-zinc-900">{label}</span>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 tabular-nums">
            {`${assignedCount} selected`}
          </span>
        </div>
        {assignedCount > 0 ? (
          <button
            type="button"
            onClick={clearAll}
            className="text-[11px] font-medium text-zinc-500 hover:text-rose-600 transition-colors cursor-pointer"
          >
            Clear all
          </button>
        ) : null}
      </div>

      {sortedCommunities.length === 0 ? (
        <div className="p-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 text-[11px] text-zinc-500">
          No communities available yet.
        </div>
      ) : (
        <div className="max-h-52 overflow-y-auto rounded-xl border border-zinc-200/90 divide-y divide-zinc-100 bg-white">
          {sortedCommunities.map((c) => {
            const assignedRole = assignments[c.id];
            const isChecked = assignedRole !== undefined;
            const checkboxId = `community-assign-${c.id}`;
            return (
              <div
                key={c.id}
                className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                  isChecked ? "bg-indigo-50/40" : "hover:bg-zinc-50/70"
                }`}
              >
                <label
                  htmlFor={checkboxId}
                  className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                >
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleCommunity(c.id)}
                    className="h-4 w-4 accent-indigo-600 rounded shrink-0 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-zinc-900 truncate">
                    <span className="font-mono text-[11px] text-zinc-500 mr-1.5">
                      {c.code}
                    </span>
                    {c.name}
                  </span>
                </label>

                {isChecked ? (
                  <div className="w-full sm:w-44 shrink-0 pl-6 sm:pl-0">
                    <Select
                      aria-label={`Role for ${c.name}`}
                      value={assignedRole}
                      onChange={(val) =>
                        updateCommunityRole(c.id, val as CommunityMemberRole)
                      }
                      options={COMMUNITY_ROLE_OPTIONS}
                      size="sm"
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
