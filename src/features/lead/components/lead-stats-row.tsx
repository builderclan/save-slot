"use client";

import { useMemo, useState } from "react";
import type { CampusEvent } from "@/types/database";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import {
  isActionRequired,
  matchesStatusFilter,
  type LeadStatusFilter,
} from "../hooks/use-lead-workspace";

export type StatusFilter = LeadStatusFilter;

export interface LeadStatsRowProps {
  communityEvents: CampusEvent[];
  statusFilter: StatusFilter;
  onStatusFilterChange: (status: StatusFilter) => void;
  now?: number;
}

export function LeadStatsRow({
  communityEvents,
  statusFilter,
  onStatusFilterChange,
  now: nowProp,
}: LeadStatsRowProps) {
  const [fallbackNow] = useState<number>(() => Date.now());
  const now = nowProp ?? fallbackNow;

  const counts = useMemo(() => {
    return {
      all: communityEvents.length,
      action: communityEvents.filter((e) => isActionRequired(e, now)).length,
      pending: communityEvents.filter((e) =>
        matchesStatusFilter(e, "pending", now),
      ).length,
      published: communityEvents.filter((e) =>
        matchesStatusFilter(e, "published", now),
      ).length,
      draft: communityEvents.filter((e) => matchesStatusFilter(e, "draft", now))
        .length,
      completed: communityEvents.filter((e) =>
        matchesStatusFilter(e, "completed", now),
      ).length,
      cancelled: communityEvents.filter((e) =>
        matchesStatusFilter(e, "cancelled", now),
      ).length,
    };
  }, [communityEvents, now]);

  const items: TabItem[] = useMemo(() => {
    const base: TabItem[] = [
      { id: "all", label: "All", count: counts.all },
      {
        id: "action",
        label: "Needs action",
        count: counts.action,
        icon:
          counts.action > 0 ? (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block"
            />
          ) : undefined,
      },
      { id: "pending", label: "In review", count: counts.pending },
      { id: "published", label: "Live", count: counts.published },
      { id: "draft", label: "Drafts", count: counts.draft },
      { id: "completed", label: "Completed", count: counts.completed },
    ];
    if (counts.cancelled > 0 || statusFilter === "cancelled") {
      base.push({ id: "cancelled", label: "Cancelled", count: counts.cancelled });
    }
    return base;
  }, [counts, statusFilter]);

  return (
    <div className="overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
      <Tabs
        items={items}
        activeId={statusFilter}
        onChange={(id) => onStatusFilterChange(id as StatusFilter)}
        size="md"
        className="w-max"
      />
    </div>
  );
}
