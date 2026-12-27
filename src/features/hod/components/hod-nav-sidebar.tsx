"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  Clock,
  FileCheck2,
  Inbox,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

const HOD_SIDEBAR_COLLAPSED_KEY = "hod-sidebar-collapsed";

export type HodDeskTab = "inbox" | "reports" | "history" | "department";

interface HodNavSidebarProps {
  activeTab: HodDeskTab;
  onTabChange: (tab: HodDeskTab) => void;
  pendingCount: number;
  reportCount: number;
  historyCount: number;
  departmentsCount: number;
  mobileDetailView: boolean;
}

export function HodNavSidebar({
  activeTab,
  onTabChange,
  pendingCount,
  reportCount,
  historyCount,
  departmentsCount,
  mobileDetailView,
}: HodNavSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(HOD_SIDEBAR_COLLAPSED_KEY) === "1") {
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
        window.localStorage.setItem(HOD_SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  const navGroups = [
    {
      label: "Approvals",
      items: [
        {
          id: "inbox" as HodDeskTab,
          label: "Review Inbox",
          shortLabel: "Inbox",
          icon: Inbox,
          count: pendingCount,
        },
        {
          id: "reports" as HodDeskTab,
          label: "Closure Reports",
          shortLabel: "Reports",
          icon: FileCheck2,
          count: reportCount,
        },
      ],
    },
    {
      label: "Records",
      items: [
        {
          id: "history" as HodDeskTab,
          label: "Reviewed History",
          shortLabel: "History",
          icon: Clock,
          count: historyCount,
        },
      ],
    },
    {
      label: "Governance",
      items: [
        {
          id: "department" as HodDeskTab,
          label: "Department & Team",
          shortLabel: "Dept",
          icon: Building2,
          count: departmentsCount,
        },
      ],
    },
  ];

  return (
    <aside
      aria-label="HOD desk sections"
      className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-2 lg:py-4 flex-col lg:justify-between lg:h-full lg:overflow-y-auto transition-[width] duration-200 ${
        collapsed ? "lg:w-16 lg:px-2" : "lg:w-60 xl:w-64 lg:px-3.5"
      } ${mobileDetailView ? "hidden lg:flex" : "flex"}`}
    >
      <div className="flex items-center lg:block w-full">
        {collapsed && (
          <div className="hidden lg:flex justify-center pb-2 mb-1">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-expanded={false}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 flex lg:flex-col gap-1 lg:gap-5 overflow-x-auto lg:overflow-x-visible py-2 lg:py-0 no-scrollbar">
          {navGroups.map((group, groupIdx) => (
            <div key={group.label} className="flex lg:flex-col gap-1 shrink-0">
              <div
                className={`hidden px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400 items-center justify-between ${
                  collapsed ? "lg:hidden" : "lg:flex"
                }`}
              >
                <span>{group.label}</span>
                {groupIdx === 0 && (
                  <button
                    type="button"
                    onClick={toggleCollapsed}
                    aria-expanded
                    aria-label="Collapse sidebar"
                    title="Collapse sidebar"
                    className="p-1 -mr-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    title={collapsed ? `${item.label} (${item.count})` : undefined}
                    className={`flex items-center gap-1 lg:gap-2.5 px-2 lg:px-2.5 py-2 rounded-lg text-xs lg:text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.98] ${
                      collapsed ? "lg:justify-center lg:px-0 lg:w-full" : ""
                    } ${
                      isActive
                        ? "bg-indigo-50/70 text-indigo-700 font-semibold"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-indigo-600" : "text-zinc-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="lg:hidden">{item.shortLabel}</span>
                    <span
                      className={`hidden ${
                        collapsed ? "lg:hidden" : "lg:inline"
                      } flex-1 text-left truncate`}
                    >
                      {item.label}
                    </span>
                    <span
                      className={`text-[11px] tabular-nums ${
                        collapsed ? "lg:hidden" : ""
                      } ${
                        isActive
                          ? "text-indigo-600 font-semibold"
                          : "text-zinc-400 font-normal"
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
}
