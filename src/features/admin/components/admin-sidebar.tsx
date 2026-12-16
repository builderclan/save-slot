"use client";

import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Building2,
  Calendar,
  Users,
  Building,
  Compass,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { AdminTab } from "./admin-metrics-row";

const SIDEBAR_COLLAPSED_KEY = "admin-sidebar-collapsed";

interface AdminSidebarProps {
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  departmentsCount: number;
  communitiesCount: number;
  usersCount: number;
  venuesCount: number;
  publishedCount: number;
}

export function AdminSidebar({
  activeTab,
  onTabChange,
  departmentsCount,
  communitiesCount,
  usersCount,
  venuesCount,
  publishedCount,
}: AdminSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };
  const navGroups = [
    {
      label: "Console",
      items: [
        {
          id: "overview" as AdminTab,
          label: "Overview",
          shortLabel: "Overview",
          icon: LayoutDashboard,
          count: null as number | null,
        },
      ],
    },
    {
      label: "Directory",
      items: [
        {
          id: "departments" as AdminTab,
          label: "Departments",
          shortLabel: "Depts",
          icon: Building2,
          count: departmentsCount,
        },
        {
          id: "communities" as AdminTab,
          label: "Communities",
          shortLabel: "Clubs",
          icon: Compass,
          count: communitiesCount,
        },
        {
          id: "users" as AdminTab,
          label: "User Accounts",
          shortLabel: "Users",
          icon: Users,
          count: usersCount,
        },
      ],
    },
    {
      label: "Schedule",
      items: [
        {
          id: "all-events" as AdminTab,
          label: "Master Calendar",
          shortLabel: "Calendar",
          icon: Calendar,
          count: publishedCount,
        },
      ],
    },
    {
      label: "System",
      items: [
        {
          id: "venues" as AdminTab,
          label: "Campus Facilities",
          shortLabel: "Venues",
          icon: Building,
          count: venuesCount,
        },
        {
          id: "settings" as AdminTab,
          label: "College Settings",
          shortLabel: "Settings",
          icon: Settings,
          count: null as number | null,
        },
      ],
    },
  ];

  return (
    <aside
      aria-label="Admin sections"
      className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-2.5 lg:py-4 flex flex-col lg:h-full lg:overflow-y-auto transition-[width] duration-200 ${
        collapsed ? "lg:w-16 lg:px-2" : "lg:w-60 xl:w-64 lg:px-3.5"
      }`}
    >
      {/* Collapsed Rail Expand Button */}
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

      {/* Grouped Navigation */}
      <div className="relative lg:contents">
        <nav className="flex overflow-x-auto lg:flex-col lg:gap-4.5 gap-1 w-full pr-6 lg:pr-0 scrollbar-none no-scrollbar">
        {navGroups.map((group, groupIdx) => (
          <div key={group.label} className="flex lg:flex-col gap-1 lg:gap-0.5 shrink-0 lg:shrink">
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
                {groupIdx === 0 && (
                  <button
                    type="button"
                    onClick={toggleCollapsed}
                    aria-expanded={true}
                    aria-label="Collapse sidebar"
                    title="Collapse sidebar"
                    className="w-6 h-6 -mr-1 rounded-md text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const itemAriaLabel =
                item.count !== null ? `${item.label} (${item.count})` : item.label;

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  title={collapsed ? itemAriaLabel : undefined}
                  onClick={() => onTabChange(item.id)}
                  className={`shrink-0 lg:shrink h-11 lg:h-9 rounded-none lg:rounded-[10px] border-b-2 lg:border-b-0 text-xs lg:text-[13px] font-medium transition-colors flex items-center gap-1.5 lg:gap-2 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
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
                        isActive ? "text-indigo-600" : "text-zinc-400 lg:text-zinc-500"
                      }`}
                    />
                    <span className="truncate lg:hidden">{item.shortLabel}</span>
                    <span className={collapsed ? "hidden lg:sr-only" : "hidden lg:inline"}>
                      {item.label}
                    </span>
                  </span>

                  {item.count !== null && (
                    <span
                      className={`font-mono text-[11px] shrink-0 tabular-nums ${
                        collapsed ? "lg:sr-only" : ""
                      } ${
                        isActive ? "text-indigo-600 font-semibold" : "text-zinc-400"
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
          className="pointer-events-none lg:hidden absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white via-white/85 to-transparent"
        />
      </div>
    </aside>
  );
}
