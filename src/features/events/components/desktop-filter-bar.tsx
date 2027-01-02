"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, ChevronDown, Plus, RotateCcw } from "lucide-react";
import { Department, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { SidebarCategoryFilter } from "./sidebar-category-filter";
import type { NoticeBoardOriginFilter } from "./sidebar-origin-filter";

const ORIGIN_OPTIONS: Array<{ value: NoticeBoardOriginFilter; label: string }> = [
  { value: "all", label: "All Hosts" },
  { value: "college", label: "College" },
  { value: "department", label: "Department" },
  { value: "community_internal", label: "Community · Internal" },
  { value: "community_external", label: "Community · External" },
];

const HORIZON_OPTIONS: Array<{ value: "all" | "today" | "week" | "weekend"; label: string }> = [
  { value: "all", label: "All Dates" },
  { value: "today", label: "Today" },
  { value: "week", label: "Next 7 Days" },
  { value: "weekend", label: "Weekend" },
];

interface DesktopFilterBarProps {
  search: string;
  onChangeSearch: (q: string) => void;
  categories: readonly EventCategory[];
  selectedCategories: EventCategory[];
  onToggleCategory: (category: EventCategory) => void;
  onSelectAllCategories: () => void;
  onClearCategories: () => void;
  onSelectOnlyCategory: (category: EventCategory) => void;
  categoryCounts: Record<string, number>;
  selectedOrigin: NoticeBoardOriginFilter;
  onChangeOrigin: (origin: NoticeBoardOriginFilter) => void;
  selectedDepartmentId: string;
  onChangeDepartmentId: (departmentId: string) => void;
  departments: Department[];
  selectedHorizon: "all" | "today" | "week" | "weekend";
  onChangeHorizon: (horizon: "all" | "today" | "week" | "weekend") => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  filteredCount: number;
  countLabel?: string;
  showCount?: boolean;
  showHorizonFilter?: boolean;
  isPrivileged: boolean;
  onCreateEventClick: () => void;
}

export function DesktopFilterBar({
  search,
  onChangeSearch,
  categories,
  selectedCategories,
  onToggleCategory,
  onSelectAllCategories,
  onClearCategories,
  onSelectOnlyCategory,
  categoryCounts,
  selectedOrigin,
  onChangeOrigin,
  selectedDepartmentId,
  onChangeDepartmentId,
  departments,
  selectedHorizon,
  onChangeHorizon,
  hasActiveFilters,
  onResetFilters,
  filteredCount,
  countLabel,
  showCount = true,
  showHorizonFilter = true,
  isPrivileged,
  onCreateEventClick,
}: DesktopFilterBarProps) {
  const [catOpen, setCatOpen] = useState(false);
  const catPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!catOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (catPopoverRef.current && !catPopoverRef.current.contains(e.target as Node)) {
        setCatOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCatOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [catOpen]);

  const departmentOptions = [
    { value: "all", label: "All Depts" },
    ...departments.map((dept) => ({
      value: dept.id,
      label: `${dept.code} - ${dept.name}`,
    })),
  ];

  const isCategoryFiltered = selectedCategories.length !== categories.length;
  const categoryButtonLabel =
    selectedCategories.length === categories.length
      ? "Categories"
      : selectedCategories.length === 0
      ? "Categories (0)"
      : `Categories (${selectedCategories.length})`;

  return (
    <div className="hidden lg:flex items-center justify-between gap-3 px-4 xl:px-6 h-11 border-b border-zinc-200/80 bg-zinc-50/70 shrink-0">
      {/* Left: Search + Compact Filter Controls */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {/* Search */}
        <div className="relative w-52 xl:w-64 shrink-0">
          <Search
            aria-hidden="true"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none"
          />
          <input
            id="desktop-calendar-search"
            name="search"
            type="text"
            autoComplete="off"
            aria-label="Search events"
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search events…"
            className="w-full h-8 pl-8 pr-7 rounded-lg bg-white border border-zinc-200/90 text-xs text-zinc-900 placeholder-zinc-500 shadow-2xs focus-visible:outline-none focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Categories Multi-Select Popover */}
        <div className="relative shrink-0" ref={catPopoverRef}>
          <button
            type="button"
            onClick={() => setCatOpen((prev) => !prev)}
            aria-expanded={catOpen}
            aria-haspopup="dialog"
            className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
              isCategoryFiltered
                ? "border-indigo-200 bg-indigo-50/70 text-indigo-700 font-semibold"
                : "border-zinc-200/90 bg-white text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300"
            }`}
          >
            <span>{categoryButtonLabel}</span>
            <ChevronDown
              aria-hidden="true"
              className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
                catOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {catOpen && (
            <div
              role="dialog"
              aria-label="Filter by category"
              className="absolute left-0 top-full mt-1.5 w-72 p-3 rounded-xl border border-zinc-200/90 bg-white shadow-xl z-40 animate-in fade-in zoom-in-95 duration-150"
            >
              <SidebarCategoryFilter
                title="Categories"
                categories={categories}
                selectedCategories={selectedCategories}
                onToggleCategory={onToggleCategory}
                onSelectAll={onSelectAllCategories}
                onClear={onClearCategories}
                onSelectOnly={onSelectOnlyCategory}
                categoryCounts={categoryCounts}
              />
            </div>
          )}
        </div>

        {/* Host Origin */}
        <div className="w-36 shrink-0">
          <Select
            id="desktop-origin-filter"
            size="sm"
            ariaLabel="Host type"
            value={selectedOrigin}
            onChange={onChangeOrigin}
            options={ORIGIN_OPTIONS}
            triggerClassName="h-8 py-0 min-h-0"
          />
        </div>

        {/* Department */}
        {departments.length > 0 && (
          <div className="w-36 xl:w-44 shrink-0">
            <Select
              id="desktop-department-filter"
              size="sm"
              ariaLabel="Department"
              value={selectedDepartmentId}
              onChange={onChangeDepartmentId}
              options={departmentOptions}
              triggerClassName="h-8 py-0 min-h-0"
            />
          </div>
        )}

        {/* Time Horizon */}
        {showHorizonFilter && (
          <div className="w-28 shrink-0">
            <Select
              id="desktop-horizon-filter"
              size="sm"
              ariaLabel="Time Horizon"
              value={selectedHorizon}
              onChange={onChangeHorizon}
              options={HORIZON_OPTIONS}
              triggerClassName="h-8 py-0 min-h-0"
            />
          </div>
        )}

        {/* Reset */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="h-8 px-2.5 rounded-lg text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60 inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Right: Quiet Event Count & Create Event (for leads) */}
      {(showCount || isPrivileged) && (
        <div className="flex items-center gap-2.5 shrink-0">
          {showCount && (
            <span className="text-xs font-medium text-zinc-500 tabular-nums whitespace-nowrap">
              {countLabel ?? `${filteredCount} ${filteredCount === 1 ? "event" : "events"}`}
            </span>
          )}

          {isPrivileged && (
            <button
              type="button"
              onClick={onCreateEventClick}
              className="h-8 px-3 rounded-lg border border-indigo-200/80 bg-indigo-50/70 hover:bg-indigo-100/70 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              <span>Create Event</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
