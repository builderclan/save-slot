"use client";

import {
  LayoutList,
  AlertCircle,
  Clock3,
  FileEdit,
  Radio,
  CheckCircle2,
  Ban,
  PanelLeftClose,
} from "lucide-react";
import { Select, type SelectOption } from "@/components/ui/select";
import {
  DeskNavSidebar,
  type DeskNavGroup,
} from "@/components/layout/desk-nav-sidebar";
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
  const navGroups: DeskNavGroup<LeadStatusFilter>[] = [
    {
      label: "Proposals",
      items: [
        {
          id: "all",
          label: "All proposals",
          shortLabel: "All",
          icon: LayoutList,
          count: counts.all,
        },
        {
          id: "action",
          label: "Needs action",
          shortLabel: "Action",
          icon: AlertCircle,
          count: counts.action,
          urgent: counts.action > 0,
        },
        {
          id: "pending",
          label: "In review",
          shortLabel: "Review",
          icon: Clock3,
          count: counts.pending,
        },
        {
          id: "draft",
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
          id: "published",
          label: "Live on campus",
          shortLabel: "Live",
          icon: Radio,
          count: counts.published,
        },
        {
          id: "completed",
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

  const hasClubSwitcher = Boolean(
    clubOptions.length > 1 && selectedClubId && onClubChange,
  );
  const hasHeader = hasClubSwitcher || Boolean(clubName);

  return (
    <DeskNavSidebar
      storageKey={LEAD_SIDEBAR_COLLAPSED_KEY}
      ariaLabel="Organizer workspace sections"
      groups={navGroups}
      activeId={activeStatus}
      onChange={onStatusChange}
      mobileDetailView={mobileDetailView}
      hideGroupCollapseButton={hasHeader}
      stackHeaderOnMobile
      headerSlot={({ collapsed, toggleCollapsed }) =>
        hasHeader ? (
          <div
            className={`${
              collapsed ? "flex lg:hidden" : "flex"
            } pt-2.5 lg:pt-0 pb-2 lg:pb-4 lg:mb-3 lg:border-b lg:border-zinc-100 items-center justify-between gap-2`}
          >
            {hasClubSwitcher && selectedClubId && onClubChange ? (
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
              aria-expanded={!collapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:flex p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null
      }
    />
  );
}
