"use client";

import {
  Inbox,
  Calendar,
  Clock,
  Building2,
  Compass,
  FileCheck2,
  Plus,
} from "lucide-react";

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
      className={`w-full lg:w-60 xl:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-3 lg:px-3.5 lg:py-4 flex-col lg:justify-between ${
        mobileDetailView ? "hidden lg:flex" : "flex"
      }`}
    >
      <div className="flex items-center lg:block w-full">
        <nav
          role="tablist"
          aria-label="Principal desk view switcher"
          className="flex-1 min-w-0 flex overflow-x-auto lg:flex-col lg:gap-4.5 gap-1 scrollbar-none no-scrollbar"
        >
          {navGroups.map((group) => (
            <div
              key={group.label}
              className="flex lg:flex-col gap-1 lg:gap-0.5 shrink-0 lg:shrink"
            >
              <div className="hidden lg:block text-[11px] font-medium text-zinc-400 px-3 pb-1">
                {group.label}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => onTabChange(item.id)}
                    className={`shrink-0 lg:shrink h-10 lg:h-9 px-2.5 lg:px-3 rounded-none lg:rounded-[10px] border-b-2 lg:border-b-0 text-xs lg:text-[13px] font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                      isActive
                        ? "border-zinc-900 lg:border-transparent text-zinc-900 lg:text-indigo-600 lg:bg-[#eef0ff] font-semibold lg:font-medium"
                        : "border-transparent text-zinc-500 lg:text-zinc-800 hover:text-zinc-900 lg:hover:bg-zinc-100/80"
                    }`}
                  >
                    <span className="flex items-center gap-2 lg:gap-2.5 min-w-0">
                      <Icon
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 ${
                          isActive
                            ? "text-zinc-900 lg:text-indigo-600"
                            : "text-zinc-400 lg:text-zinc-500"
                        }`}
                      />
                      <span className="truncate lg:hidden">{item.shortLabel}</span>
                      <span className="hidden lg:inline">{item.label}</span>
                    </span>

                    {item.count !== null && (
                      <span
                        className={`font-mono text-[11px] shrink-0 tabular-nums ${
                          isActive
                            ? "text-zinc-900 lg:text-indigo-600 font-semibold"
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

        {onCreateCollegeEvent && (
          <button
            type="button"
            onClick={onCreateCollegeEvent}
            title="Schedule College Event"
            className="lg:hidden shrink-0 ml-2 pl-2.5 border-l border-zinc-200/70 h-7 flex items-center gap-1 text-xs font-medium text-zinc-900 hover:text-indigo-600 whitespace-nowrap cursor-pointer active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Event</span>
          </button>
        )}
      </div>

      {onCreateCollegeEvent && (
        <div className="hidden lg:block pt-3 border-t border-zinc-200/70">
          <button
            type="button"
            onClick={onCreateCollegeEvent}
            className="w-full h-9 px-3 rounded-[10px] bg-zinc-900 hover:bg-zinc-800 active:scale-[0.98] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Schedule College Event</span>
          </button>
        </div>
      )}
    </aside>
  );
}
