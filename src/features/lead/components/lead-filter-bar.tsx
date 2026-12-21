"use client";

import { RotateCcw, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { LeadSortOption } from "../hooks/use-lead-workspace";

export type SortOption = LeadSortOption;

const SORT_OPTIONS: Array<{ label: string; value: SortOption }> = [
  { label: "Needs action first", value: "priority" },
  { label: "Date: Latest first", value: "date-desc" },
  { label: "Date: Earliest first", value: "date-asc" },
  { label: "Recently submitted", value: "created-desc" },
  { label: "Title: A to Z", value: "title-asc" },
];

export const LEAD_CATEGORIES: Array<{ label: string; value: string }> = [
  { label: "All categories", value: "all" },
  { label: "Tech", value: "Tech" },
  { label: "Career", value: "Career" },
  { label: "Arts", value: "Arts" },
  { label: "Social", value: "Social" },
  { label: "Sports", value: "Sports" },
  { label: "Academic", value: "Academic" },
  { label: "Workshop", value: "Workshop" },
];

export interface LeadFilterBarProps {
  totalCount: number;
  filteredCount: number;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  categoryFilter: string;
  onCategoryChange: (category: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function LeadFilterBar({
  totalCount,
  filteredCount,
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryChange,
  sortBy,
  onSortChange,
  hasActiveFilters,
  onResetFilters,
}: LeadFilterBarProps) {
  return (
    <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-zinc-200/80 bg-white flex flex-col sm:flex-row sm:items-center gap-2.5">
      {/* Search Input (shared primitive, matched height & radius with Select md) */}
      <Input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search title, venue, or ref ID…"
        aria-label="Search event proposals"
        autoComplete="off"
        leftIcon={<Search className="w-4 h-4" aria-hidden="true" />}
        rightElement={
          searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="text-zinc-400 hover:text-zinc-700 cursor-pointer p-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : undefined
        }
        className="h-[38px] text-xs sm:text-[13px]"
        containerClassName="flex-1 min-w-0"
      />

      {/* Category, Sort & Result Meta */}
      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
        <div className="sm:w-40">
          <Select
            size="md"
            value={categoryFilter}
            onChange={(val) => onCategoryChange(val)}
            options={LEAD_CATEGORIES}
            aria-label="Filter events by category"
          />
        </div>

        <div className="sm:w-44">
          <Select
            size="md"
            value={sortBy}
            onChange={(val) => onSortChange(val as SortOption)}
            options={SORT_OPTIONS}
            aria-label="Sort events"
          />
        </div>

        {hasActiveFilters && (
          <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-start gap-2 pt-0.5 sm:pt-0 sm:pl-1">
            <span className="text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
              {`${filteredCount} of ${totalCount}`}
            </span>
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs text-zinc-700 hover:text-zinc-900 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap rounded-md px-1.5 py-1 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
