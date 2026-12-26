"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, ChevronDown, Plus, RotateCcw } from "lucide-react";
import { Department, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { CATEGORY_STYLES } from "./category-badge";
import { SidebarCategoryFilter } from "./sidebar-category-filter";
import { SubscribeCalendarButton } from "./subscribe-calendar-button";
import type { NoticeBoardOriginFilter } from "./sidebar-origin-filter";

const ORIGIN_OPTIONS: Array<{ value: NoticeBoardOriginFilter; label: string }> = [
  { value: "all", label: "All Origins" },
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
    <div className="hidden lg:flex items-center justify-between gap-3 px-6 h-11 border-b border-zinc-200/80 bg-zinc-50/60 shrink-0">
      {/* Left: Search + Compact Filter Controls */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {/* Search */}
        <div className="relative w-48 xl:w-60 shrink-0">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
          <input
            id="desktop-calendar-search"
            name="search"
            type="text"
            aria-label="Search events by club or venue"
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search club or venue..."
            className="w-full h-8 pl-8 pr-7 rounded-lg bg-white border border-zinc-200/90 text-xs text-zinc-800 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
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
            className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isCategoryFiltered
                ? "border-indigo-200 bg-indigo-50/60 text-indigo-700 font-semibold"
                : "border-zinc-200/90 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <span className="flex items-center -space-x-1" aria-hidden="true">
              {selectedCategories.length > 0 ? (
                selectedCategories.slice(0, 4).map((cat) => {
                  const dot = CATEGORY_STYLES[cat]?.dot || "bg-indigo-500";
                  return (
                    <span
                      key={cat}
                      className={`w-2 h-2 rounded-full ring-1 ring-white ${dot}`}
                    />
                  );
                })
              ) : (
                <span className="w-2 h-2 rounded-full bg-zinc-300" />
              )}
            </span>
            <span>{categoryButtonLabel}</span>
            <ChevronDown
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
            ariaLabel="Host Origin"
            value={selectedOrigin}
            onChange={onChangeOrigin}
            options={ORIGIN_OPTIONS}
          />
        </div>

        {/* Department */}
        {departments.length > 0 && (
          <div className="w-32 xl:w-40 shrink-0">
            <Select
              id="desktop-department-filter"
              size="sm"
              ariaLabel="Department"
              value={selectedDepartmentId}
              onChange={onChangeDepartmentId}
              options={departmentOptions}
            />
          </div>
        )}

        {/* Time Horizon */}
        <div className="w-28 shrink-0">
          <Select
            id="desktop-horizon-filter"
            size="sm"
            ariaLabel="Time Horizon"
            value={selectedHorizon}
            onChange={onChangeHorizon}
            options={HORIZON_OPTIONS}
          />
        </div>

        {/* Reset */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="h-8 px-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Right: Subscribe, Count & Create Event */}
      <div className="flex items-center gap-2.5 shrink-0">
        <SubscribeCalendarButton
          selectedOrigin={selectedOrigin}
          selectedDepartmentId={selectedDepartmentId}
          departments={departments}
        />

        <span className="text-xs font-medium text-zinc-500 tabular-nums hidden xl:inline">
          {filteredCount} {filteredCount === 1 ? "event" : "events"}
        </span>

        {isPrivileged && (
          <button
            type="button"
            onClick={onCreateEventClick}
            className="h-8 px-3 rounded-lg border border-indigo-200/80 bg-[#eef0ff]/70 hover:bg-[#eef0ff] text-indigo-600 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-600" />
            <span>Create Event</span>
          </button>
        )}
      </div>
    </div>
  );
}
