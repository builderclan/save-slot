"use client";

import {
  Building2,
  Calendar,
  Archive,
  Users,
  Building,
  Compass,
  Settings,
  ChevronRight,
} from "lucide-react";
import type { AdminTab } from "./admin-metrics-row";

interface AdminSidebarProps {
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  departmentsCount: number;
  communitiesCount: number;
  usersCount: number;
  venuesCount: number;
  publishedCount: number;
  archivedCount?: number;
  currentUserName?: string;
  currentUserEmail?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminSidebar({
  activeTab,
  onTabChange,
  departmentsCount,
  communitiesCount,
  usersCount,
  venuesCount,
  publishedCount,
  archivedCount = 0,
  currentUserName = "Campus Admin",
  currentUserEmail,
}: AdminSidebarProps) {
  const navGroups = [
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
        {
          id: "archive" as AdminTab,
          label: "Event Archive",
          shortLabel: "Archive",
          icon: Archive,
          count: archivedCount,
        },
      ],
    },
  ];

  const initials = getInitials(currentUserName);

  return (
    <aside
      aria-label="Admin sections"
      className="w-full lg:w-60 xl:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-3 lg:px-3.5 lg:py-4 flex flex-col gap-5"
    >
      {/* Desktop Account Profile Card */}
      <button
        type="button"
        onClick={() => onTabChange("settings")}
        className="hidden lg:flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border border-zinc-200/80 bg-white hover:bg-zinc-50 hover:border-zinc-300/80 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-7.5 h-7.5 rounded-full bg-[#eef0ff] text-indigo-600 text-[11px] font-semibold flex items-center justify-center shrink-0"
          >
            {initials}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 truncate leading-tight">
              {currentUserName}
            </div>
            <div className="text-[11px] text-zinc-500 truncate leading-tight mt-0.5">
              {currentUserEmail || "IT & Ops Account"}
            </div>
          </div>
        </div>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
      </button>

      {/* Grouped Navigation */}
      <nav className="flex overflow-x-auto lg:flex-col lg:gap-4.5 gap-1 w-full scrollbar-none no-scrollbar">
        {navGroups.map((group) => (
          <div key={group.label} className="flex lg:flex-col gap-1 lg:gap-0.5 shrink-0 lg:shrink">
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
                        isActive ? "text-zinc-900 lg:text-indigo-600" : "text-zinc-400 lg:text-zinc-500"
                      }`}
                    />
                    <span className="truncate lg:hidden">{item.shortLabel}</span>
                    <span className="hidden lg:inline">{item.label}</span>
                  </span>

                  {item.count !== null && (
                    <span
                      className={`font-mono text-[11px] shrink-0 tabular-nums ${
                        isActive ? "text-zinc-900 lg:text-indigo-600 font-semibold" : "text-zinc-400"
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
    </aside>
  );
}
