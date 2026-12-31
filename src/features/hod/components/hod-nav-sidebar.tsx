"use client";

import { Building2, Clock, FileCheck2, Inbox } from "lucide-react";
import {
  DeskNavSidebar,
  type DeskNavGroup,
} from "@/components/layout/desk-nav-sidebar";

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
  const navGroups: DeskNavGroup<HodDeskTab>[] = [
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
      label: "Records",
      items: [
        {
          id: "history",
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
          id: "department",
          label: "Department & Team",
          shortLabel: "Dept",
          icon: Building2,
          count: departmentsCount,
        },
      ],
    },
  ];

  return (
    <DeskNavSidebar
      storageKey={HOD_SIDEBAR_COLLAPSED_KEY}
      ariaLabel="HOD desk sections"
      groups={navGroups}
      activeId={activeTab}
      onChange={onTabChange}
      mobileDetailView={mobileDetailView}
    />
  );
}
