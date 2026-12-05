"use client";

import React from "react";
import { Check } from "lucide-react";
import { EventCategory } from "@/types/database";
import { CATEGORY_STYLES } from "./category-badge";

export interface SidebarCategoryFilterProps {
  categories: readonly EventCategory[];
  selectedCategories: EventCategory[];
  onToggleCategory: (category: EventCategory) => void;
  onSelectAll: () => void;
  onClear: () => void;
  onSelectOnly: (category: EventCategory) => void;
  categoryCounts?: Record<string, number>;
  className?: string;
}

export function SidebarCategoryFilter({
  categories,
  selectedCategories,
  onToggleCategory,
  onSelectAll,
  onClear,
  onSelectOnly,
  categoryCounts = {},
  className = "",
}: SidebarCategoryFilterProps) {
  const allSelected = selectedCategories.length === categories.length;
  const noneSelected = selectedCategories.length === 0;

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-0.5">
        <span className="text-xs font-semibold text-zinc-900 tracking-tight">
          Calendars
        </span>
        <div className="flex items-center gap-1.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={onSelectAll}
            disabled={allSelected}
            className="text-zinc-500 hover:text-zinc-900 disabled:opacity-40 disabled:hover:text-zinc-500 transition-colors cursor-pointer select-none"
          >
            All
          </button>
          <span className="text-zinc-300">·</span>
          <button
            type="button"
            onClick={onClear}
            disabled={noneSelected}
            className="text-zinc-500 hover:text-zinc-900 disabled:opacity-40 disabled:hover:text-zinc-500 transition-colors cursor-pointer select-none"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Category List (2-column compact grid) */}
      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Filter events by category">
        {categories.map((cat) => {
          const isSelected = selectedCategories.includes(cat);
          const style = CATEGORY_STYLES[cat] || {
            bg: "bg-zinc-100",
            text: "text-zinc-700",
            border: "border-zinc-200",
            dot: "bg-zinc-400",
          };
          const count = categoryCounts[cat] ?? 0;

          return (
            <div
              key={cat}
              className="group flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-zinc-100/80 transition-colors cursor-pointer select-none min-w-0"
              onClick={() => onToggleCategory(cat)}
              role="checkbox"
              aria-checked={isSelected}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  onToggleCategory(cat);
                }
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {/* Checkbox indicator */}
                <div
                  className={`w-3.5 h-3.5 rounded-[5px] border flex items-center justify-center transition-all shrink-0 ${
                    isSelected
                      ? `${style.dot} border-transparent text-white shadow-2xs`
                      : "border-zinc-300 bg-white group-hover:border-zinc-400"
                  }`}
                >
                  {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </div>

                {/* Label */}
                <span className="text-[11px] font-medium text-zinc-800 truncate">
                  {cat}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-1">
                {/* One-click 'Only' isolation button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectOnly(cat);
                  }}
                  title={`Show only ${cat}`}
                  className="hidden group-hover:inline-flex group-focus-within:inline-flex focus-visible:inline-flex px-1 py-0.2 rounded text-[10px] font-medium text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 transition-colors cursor-pointer"
                >
                  Only
                </button>

                {/* Live count badge */}
                <span className="font-mono text-[10px] tabular-nums text-zinc-400 group-hover:hidden group-focus-within:hidden px-1 py-0.2 rounded bg-zinc-100">
                  {count}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
