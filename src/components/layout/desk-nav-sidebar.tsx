"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from "lucide-react";

export interface DeskNavItem<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  count?: number | null;
  urgent?: boolean;
}

export interface DeskNavGroup<T extends string> {
  label: string;
  items: DeskNavItem<T>[];
}

export interface DeskNavSidebarHeaderContext {
  collapsed: boolean;
  toggleCollapsed: () => void;
}

export interface DeskNavSidebarProps<T extends string> {
  storageKey: string;
  ariaLabel: string;
  groups: DeskNavGroup<T>[];
  activeId: T;
  onChange: (id: T) => void;
  mobileDetailView?: boolean;
  headerSlot?: (ctx: DeskNavSidebarHeaderContext) => ReactNode;
  hideGroupCollapseButton?: boolean;
  mobileTrailingSlot?: ReactNode;
  /** Optional mobile layout override for header slot stacking */
  stackHeaderOnMobile?: boolean;
}

export function DeskNavSidebar<T extends string>({
  storageKey,
  ariaLabel,
  groups,
  activeId,
  onChange,
  mobileDetailView = false,
  headerSlot,
  hideGroupCollapseButton = false,
  mobileTrailingSlot,
  stackHeaderOnMobile = false,
}: DeskNavSidebarProps<T>) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(storageKey) === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [storageKey]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(storageKey, next ? "1" : "0");
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  return (
    <aside
      aria-label={ariaLabel}
      className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-2.5 lg:py-4 flex-col lg:h-full lg:overflow-y-auto transition-[width] duration-200 ${
        collapsed ? "lg:w-16 lg:px-2" : "lg:w-60 xl:w-64 lg:px-3.5"
      } ${mobileDetailView ? "hidden lg:flex" : "flex"}`}
    >
      <div
        className={`flex ${
          stackHeaderOnMobile ? "flex-col" : "items-center"
        } lg:block w-full min-w-0`}
      >
        {collapsed && (
          <div className="hidden lg:flex justify-center pb-2 mb-1">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-expanded={false}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="w-10 h-8 rounded-[10px] text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100/80 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}

        {headerSlot?.({ collapsed, toggleCollapsed })}

        <div className="relative flex-1 min-w-0 lg:contents">
          <nav className="flex overflow-x-auto lg:flex-col lg:gap-4.5 gap-1 lg:gap-x-0 w-full pr-6 lg:pr-0 scrollbar-none no-scrollbar">
            {groups.map((group, groupIdx) => (
              <div
                key={group.label}
                className="flex lg:flex-col gap-1 lg:gap-0.5 shrink-0 lg:shrink"
              >
                {collapsed ? (
                  groupIdx > 0 && (
                    <div
                      aria-hidden="true"
                      className="hidden lg:block my-1 mx-2 border-t border-zinc-200/70"
                    />
                  )
                ) : (
                  <div className="hidden lg:flex items-center justify-between px-3 pb-1 min-h-6">
                    <span className="text-[11px] font-medium text-zinc-400">
                      {group.label}
                    </span>
                    {groupIdx === 0 && !hideGroupCollapseButton && (
                      <button
                        type="button"
                        onClick={toggleCollapsed}
                        aria-expanded={true}
                        aria-label="Collapse sidebar"
                        title="Collapse sidebar"
                        className="w-6 h-6 -mr-1 rounded-md text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        <PanelLeftClose
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                )}

                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeId === item.id;
                  const isUrgent = Boolean(item.urgent);
                  const hasCount =
                    item.count !== undefined && item.count !== null;
                  const itemTitle = hasCount
                    ? `${item.label} (${item.count})`
                    : item.label;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? "page" : undefined}
                      title={collapsed ? itemTitle : undefined}
                      onClick={() => onChange(item.id)}
                      className={`shrink-0 lg:shrink h-11 lg:h-9 rounded-none lg:rounded-[10px] border-b-2 lg:border-b-0 text-xs lg:text-[13px] font-medium transition-colors flex items-center gap-1.5 lg:gap-2 cursor-pointer whitespace-nowrap active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                        collapsed
                          ? "px-2 lg:px-0 lg:w-10 lg:mx-auto justify-between lg:justify-center"
                          : "px-2 lg:px-3 justify-between"
                      } ${
                        isActive
                          ? "border-indigo-600 lg:border-transparent text-indigo-600 lg:bg-[#eef0ff] font-semibold lg:font-medium"
                          : "border-transparent text-zinc-500 lg:text-zinc-800 hover:text-zinc-900 lg:hover:bg-zinc-100/80"
                      }`}
                    >
                      <span className="flex items-center gap-2 lg:gap-2.5 min-w-0">
                        <Icon
                          aria-hidden="true"
                          className={`w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 ${
                            isActive
                              ? "text-indigo-600"
                              : isUrgent
                                ? "text-rose-500"
                                : "text-zinc-400 lg:text-zinc-500"
                          }`}
                        />
                        <span className="truncate lg:hidden">
                          {item.shortLabel}
                        </span>
                        <span
                          className={
                            collapsed
                              ? "hidden lg:inline lg:sr-only"
                              : "hidden lg:inline truncate"
                          }
                        >
                          {item.label}
                        </span>
                      </span>

                      {hasCount && (
                        <span
                          className={`font-mono text-[11px] shrink-0 tabular-nums ${
                            collapsed ? "lg:sr-only" : ""
                          } ${
                            isActive
                              ? "text-indigo-600 font-semibold"
                              : isUrgent
                                ? "text-rose-600 font-semibold"
                                : "text-zinc-400"
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
          <div
            aria-hidden="true"
            className="pointer-events-none lg:hidden absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-white via-white/85 to-transparent"
          />
        </div>

        {mobileTrailingSlot}
      </div>
    </aside>
  );
}
