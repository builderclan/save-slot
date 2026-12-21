"use client";

import { useEffect, useState } from "react";
import {
  LayoutList,
  AlertCircle,
  Clock3,
  FileEdit,
  Radio,
  CheckCircle2,
  Ban,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Select, type SelectOption } from "@/components/ui/select";
import type { LeadStatusFilter } from "../hooks/use-lead-workspace";

const LEAD_SIDEBAR_COLLAPSED_KEY = "lead-sidebar-collapsed";

export interface LeadNavCounts {
  all: number;
  action: number;
  pending: number;
  draft: number;
  published: number;
  completed: number;
  cancelled: number;
}

export interface LeadNavSidebarProps {
  activeStatus: LeadStatusFilter;
  onStatusChange: (status: LeadStatusFilter) => void;
  counts: LeadNavCounts;
  clubName?: string;
  clubOptions?: SelectOption[];
  selectedClubId?: string | null;
  onClubChange?: (clubId: string) => void;
  mobileDetailView?: boolean;
}

export function LeadNavSidebar({
  activeStatus,
  onStatusChange,
  counts,
  clubName,
  clubOptions = [],
  selectedClubId,
  onClubChange,
  mobileDetailView = false,
}: LeadNavSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(LEAD_SIDEBAR_COLLAPSED_KEY) === "1") {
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
        window.localStorage.setItem(LEAD_SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  const navGroups = [
    {
      label: "Proposals",
      items: [
        {
          id: "all" as LeadStatusFilter,
          label: "All proposals",
          shortLabel: "All",
          icon: LayoutList,
          count: counts.all,
        },
        {
          id: "action" as LeadStatusFilter,
          label: "Needs action",
          shortLabel: "Action",
          icon: AlertCircle,
          count: counts.action,
          urgent: counts.action > 0,
        },
        {
          id: "pending" as LeadStatusFilter,
          label: "In review",
          shortLabel: "Review",
          icon: Clock3,
          count: counts.pending,
        },
        {
          id: "draft" as LeadStatusFilter,
          label: "Drafts",
          shortLabel: "Drafts",
          icon: FileEdit,
          count: counts.draft,
        },
      ],
    },
    {
      label: "Events",
      items: [
        {
          id: "published" as LeadStatusFilter,
          label: "Live on campus",
          shortLabel: "Live",
          icon: Radio,
          count: counts.published,
        },
        {
          id: "completed" as LeadStatusFilter,
          label: "Completed",
          shortLabel: "Done",
          icon: CheckCircle2,
          count: counts.completed,
        },
        ...(counts.cancelled > 0 || activeStatus === "cancelled"
          ? [
              {
                id: "cancelled" as LeadStatusFilter,
                label: "Cancelled",
                shortLabel: "Cancelled",
                icon: Ban,
                count: counts.cancelled,
              },
            ]
          : []),
      ],
    },
  ];

  const hasClubSwitcher = clubOptions.length > 1 && selectedClubId && onClubChange;

  return (
    <aside
      aria-label="Organizer workspace sections"
      className={`w-full shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-3 lg:py-4 flex-col lg:justify-between lg:h-full lg:overflow-y-auto transition-[width] duration-200 ${
        collapsed ? "lg:w-16 lg:px-2" : "lg:w-60 xl:w-64 lg:px-3.5"
      } ${mobileDetailView ? "hidden lg:flex" : "flex"}`}
    >
      <div className="flex flex-col w-full">
        {/* Club / Workspace Context (top of sidebar on desktop, compact row on mobile) */}
        {!collapsed && (hasClubSwitcher || clubName) && (
          <div className="pt-2.5 lg:pt-0 pb-2 lg:pb-4 lg:mb-3 lg:border-b lg:border-zinc-100 flex items-center justify-between gap-2">
            {hasClubSwitcher ? (
              <div className="flex-1 min-w-0">
                <Select
                  size="sm"
                  value={selectedClubId}
                  onChange={onClubChange}
                  options={clubOptions}
                  aria-label="Switch club workspace"
                />
              </div>
            ) : (
              <div className="px-1.5 min-w-0 flex-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  Workspace
                </div>
                <div className="text-[13px] font-semibold text-zinc-900 truncate mt-0.5">
                  {clubName}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleCollapsed}
              aria-expanded
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:flex p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {collapsed && (
          <div className="hidden lg:flex justify-center pb-2 mb-2 border-b border-zinc-100">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-expanded={false}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <nav className="flex-1 flex lg:flex-col gap-1 lg:gap-5 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0 no-scrollbar">
          {navGroups.map((group, groupIdx) => (
            <div key={group.label} className="flex lg:flex-col gap-1 shrink-0">
              <div
                className={`hidden px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400 items-center justify-between ${
                  collapsed ? "lg:hidden" : "lg:flex"
                }`}
              >
                <span>{group.label}</span>
                {groupIdx === 0 && !hasClubSwitcher && !clubName && (
                  <button
                    type="button"
                    onClick={toggleCollapsed}
                    aria-expanded
                    aria-label="Collapse sidebar"
                    title="Collapse sidebar"
                    className="p-1 -mr-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeStatus === item.id;
                const isUrgent = Boolean(item.urgent);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => onStatusChange(item.id)}
                    title={collapsed ? `${item.label} (${item.count})` : undefined}
                    className={`flex items-center gap-2 lg:gap-2.5 px-3 lg:px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${
                      collapsed ? "lg:justify-center lg:px-0 lg:w-full" : ""
                    } ${
                      isActive
                        ? "bg-indigo-50/70 text-indigo-700 font-semibold"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? "text-indigo-600"
                          : isUrgent
                            ? "text-rose-500"
                            : "text-zinc-400"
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
                          : isUrgent
                            ? "text-rose-600 font-semibold"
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
