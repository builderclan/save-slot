"use client";

import { useMemo } from "react";
import { RefreshCw, Users } from "lucide-react";
import type { CampusEvent, Community } from "@/types/database";
import { CategoryBadge } from "@/features/events";

interface FicCommunitiesViewProps {
  communities: Community[];
  events: CampusEvent[];
  pendingEvents: CampusEvent[];
  refreshing: boolean;
  onRefresh: () => void;
}

export function FicCommunitiesView({
  communities,
  events,
  pendingEvents,
  refreshing,
  onRefresh,
}: FicCommunitiesViewProps) {
  const countsByCommunityId = useMemo(() => {
    const map = new Map<string, { total: number; pending: number }>();

    for (const comm of communities) {
      map.set(comm.id, { total: 0, pending: 0 });
    }

    for (const ev of events) {
      const matchedIds = new Set<string>();
      if (ev.community_id) matchedIds.add(ev.community_id);
      for (const s2 of ev.stage2_approvals || []) {
        if (s2.entity_type === "community" && s2.community_id) {
          matchedIds.add(s2.community_id);
        }
      }
      for (const id of matchedIds) {
        const entry = map.get(id);
        if (entry) entry.total += 1;
      }
    }

    for (const ev of pendingEvents) {
      const matchedIds = new Set<string>();
      for (const s2 of ev.stage2_approvals || []) {
        if (
          s2.entity_type === "community" &&
          s2.community_id &&
          s2.approval_status === "pending"
        ) {
          matchedIds.add(s2.community_id);
        }
      }
      for (const id of matchedIds) {
        const entry = map.get(id);
        if (entry) entry.pending += 1;
      }
    }

    return map;
  }, [communities, events, pendingEvents]);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Communities
          </h1>
          <span
            role="status"
            aria-atomic="true"
            className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60 shrink-0"
          >
            {communities.length} assigned
          </span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 active:scale-[0.98]"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {communities.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
          <div className="w-10 h-10 rounded-2xl bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-zinc-500 mb-3">
            <Users className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-900">
            No assigned communities found
          </h2>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs leading-relaxed">
            Contact an administrator if your Faculty-in-Charge community assignment is missing.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {communities.map((comm) => {
            const counts = countsByCommunityId.get(comm.id) ?? {
              total: 0,
              pending: 0,
            };
            return (
              <div
                key={comm.id}
                className="px-4 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[11px] font-bold">
                      {comm.code}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200/80 text-[10px] font-semibold capitalize">
                      {comm.scope}
                    </span>
                    {comm.category && (
                      <CategoryBadge category={comm.category} size="sm" />
                    )}
                  </div>

                  <h2 className="text-sm font-semibold text-zinc-900 truncate">
                    {comm.name}
                  </h2>

                  {(comm.lead_name || comm.lead_email) && (
                    <p className="text-xs text-zinc-500 truncate">
                      Lead:{" "}
                      <span className="font-medium text-zinc-700">
                        {comm.lead_name || comm.lead_email}
                      </span>
                      {comm.lead_name && comm.lead_email
                        ? ` · ${comm.lead_email}`
                        : ""}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 shrink-0 text-xs">
                  <div className="text-left sm:text-right">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
                      Pending
                    </div>
                    <div
                      className={`text-sm font-semibold tabular-nums ${
                        counts.pending > 0 ? "text-amber-700" : "text-zinc-500"
                      }`}
                    >
                      {counts.pending}
                    </div>
                  </div>
                  <div className="w-px h-7 bg-zinc-200/80" aria-hidden="true" />
                  <div className="text-left sm:text-right">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
                      Events
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-zinc-800">
                      {counts.total}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
