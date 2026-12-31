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
import {
  DeskNavSidebar,
  type DeskNavGroup,
} from "@/components/layout/desk-nav-sidebar";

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
  const navGroups: DeskNavGroup<PrincipalDeskTab>[] = [
    {
      label: "Approvals",
      items: [
        {
          id: "inbox",
          label: "Review Inbox",
          shortLabel: "Inbox",
          icon: Inbox,
          count: pendingCount,
        },
        {
          id: "reports",
          label: "Closure Reports",
          shortLabel: "Reports",
          icon: FileCheck2,
          count: reportCount,
        },
      ],
    },
    {
      label: "Schedule",
      items: [
        {
          id: "master-schedule",
          label: "Master Calendar",
          shortLabel: "Calendar",
          icon: Calendar,
          count: approvedCount,
        },
        {
          id: "history",
          label: "Decision History",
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
          id: "departments",
          label: "Departments",
          shortLabel: "Depts",
          icon: Building2,
          count: departmentsCount,
        },
        {
          id: "communities",
          label: "Communities",
          shortLabel: "Clubs",
          icon: Compass,
          count: communitiesCount,
        },
      ],
    },
  ];

  return (
    <DeskNavSidebar
      storageKey={PRINCIPAL_SIDEBAR_COLLAPSED_KEY}
      ariaLabel="Principal desk sections"
      groups={navGroups}
      activeId={activeTab}
      onChange={onTabChange}
      mobileDetailView={mobileDetailView}
      headerSlot={
        onCreateCollegeEvent
          ? ({ collapsed }) => (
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
                  <Plus
                    className="w-4 h-4 shrink-0 text-zinc-500"
                    aria-hidden="true"
                  />
                  <span className={collapsed ? "sr-only" : ""}>New Event</span>
                </button>
              </div>
            )
          : undefined
      }
      mobileTrailingSlot={
        onCreateCollegeEvent ? (
          <button
            type="button"
            onClick={onCreateCollegeEvent}
            title="Schedule College Event"
            className="lg:hidden shrink-0 ml-1 pl-2.5 border-l border-zinc-200/70 h-11 min-w-[44px] flex items-center justify-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Event</span>
          </button>
        ) : undefined
      }
    />
  );
}
