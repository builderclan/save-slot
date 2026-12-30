"use client";

import { useEffect, useState } from "react";
import {
  Inbox,
  Calendar,
  Clock,
  Building2,
  Compass,
  FileCheck2,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

const PRINCIPAL_SIDEBAR_COLLAPSED_KEY = "principal-sidebar-collapsed";

export type PrincipalDeskTab =
  | "inbox"
  | "master-schedule"
  | "reports"
  | "history"
  | "departments"
  | "communities";

interface PrincipalNavSidebarProps {
  activeTab: PrincipalDeskTab;
  onTabChange: (tab: PrincipalDeskTab) => void;
  pendingCount: number;
  approvedCount: number;
  reportCount: number;
  historyCount: number;
  departmentsCount?: number;
  communitiesCount?: number;
  userName?: string;
  mobileDetailView: boolean;
  onCreateCollegeEvent?: () => void;
}

export function PrincipalNavSidebar({
  activeTab,
  onTabChange,
  pendingCount,
  approvedCount,
  reportCount,
  historyCount,
  departmentsCount = 0,
  communitiesCount = 0,
  mobileDetailView,
  onCreateCollegeEvent,
}: PrincipalNavSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(PRINCIPAL_SIDEBAR_COLLAPSED_KEY) === "1") {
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
        window.localStorage.setItem(PRINCIPAL_SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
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
          id: "inbox" as PrincipalDeskTab,
          label: "Review Inbox",
          shortLabel: "Inbox",
          icon: Inbox,
          count: pendingCount as number | null,
        },
        {
          id: "reports" as PrincipalDeskTab,
          label: "Closure Reports",
          shortLabel: "Reports",
          icon: FileCheck2,
          count: reportCount as number | null,
        },
      ],
    },
    {
      label: "Schedule",
      items: [
        {
          id: "master-schedule" as PrincipalDeskTab,
          label: "Master Calendar",
          shortLabel: "Calendar",
          icon: Calendar,
          count: approvedCount as number | null,
        },
        {
          id: "history" as PrincipalDeskTab,
          label: "Decision History",
          shortLabel: "History",
          icon: Clock,
          count: historyCount as number | null,
        },
      ],
    },
    {
      label: "Governance",
      items: [
        {
          id: "departments" as PrincipalDeskTab,
          label: "Departments",
          shortLabel: "Depts",
          icon: Building2,
          count: departmentsCount as number | null,
        },
        {
          id: "communities" as PrincipalDeskTab,
          label: "Communities",
          shortLabel: "Clubs",
          icon: Compass,
          count: communitiesCount as number | null,
        },
      ],
    },
  ];

  return (
    <aside
      aria-label="Principal desk sections"
      className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-3 lg:py-4 flex-col lg:h-full lg:overflow-y-auto transition-[width] duration-200 ${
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
              className="w-10 h-8 rounded-[10px] text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100/80 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}

        {onCreateCollegeEvent && (
          <div className="hidden lg:block pb-4 mb-2 border-b border-zinc-200/70">
            <button
              type="button"
              onClick={onCreateCollegeEvent}
              title="Schedule College Event"
              aria-label={collapsed ? "Schedule College Event" : undefined}
              className={`h-9 rounded-[10px] border border-zinc-200 bg-white hover:bg-zinc-50 active:scale-[0.98] text-zinc-900 shadow-2xs text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                collapsed ? "w-10 mx-auto px-0" : "w-full px-3"
              }`}
            >
              <Plus className="w-4 h-4 shrink-0 text-zinc-500" aria-hidden="true" />
              <span className={collapsed ? "sr-only" : ""}>New Event</span>
            </button>
          </div>
        )}

        <div className="relative flex-1 min-w-0 lg:contents">
          <nav
            role="tablist"
            aria-label="Principal desk view switcher"
            className="flex overflow-x-auto lg:flex-col lg:gap-4.5 gap-0.5 lg:gap-x-0 w-full pr-3 lg:pr-0 scrollbar-none no-scrollbar"
          >
          {navGroups.map((group, groupIdx) => (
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
                  <span className="text-xs font-medium text-zinc-400">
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
                const itemTitle =
                  item.count !== null ? `${item.label} (${item.count})` : item.label;

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-current={isActive ? "page" : undefined}
                    title={collapsed ? itemTitle : undefined}
                    onClick={() => onTabChange(item.id)}
                    className={`shrink-0 lg:shrink h-11 lg:h-9 rounded-none lg:rounded-[10px] border-b-2 lg:border-b-0 text-xs lg:text-sm font-medium transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                      collapsed
                        ? "px-2.5 lg:px-0 lg:w-10 lg:mx-auto justify-between lg:justify-center"
                        : "px-2.5 lg:px-3 justify-between"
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
                      <span className={collapsed ? "hidden lg:inline lg:sr-only" : "hidden lg:inline"}>
                        {item.label}
                      </span>
                    </span>

                    {item.count !== null && (
                      <span
                        className={`font-mono text-xs shrink-0 tabular-nums ${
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
            className="pointer-events-none lg:hidden absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-white via-white/80 to-transparent"
          />
        </div>

        {onCreateCollegeEvent && (
          <button
            type="button"
            onClick={onCreateCollegeEvent}
            title="Schedule College Event"
            className="lg:hidden shrink-0 ml-1 pl-2.5 border-l border-zinc-200/70 h-11 min-w-[44px] flex items-center justify-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Event</span>
          </button>
        )}
      </div>
    </aside>
  );
}
