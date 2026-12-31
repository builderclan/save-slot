"use client";

import { Clock, FileCheck2, Inbox, Users } from "lucide-react";
import {
  DeskNavSidebar,
  type DeskNavGroup,
} from "@/components/layout/desk-nav-sidebar";

const FIC_SIDEBAR_COLLAPSED_KEY = "fic-sidebar-collapsed";

export type FicDeskTab = "inbox" | "reports" | "history" | "communities";

interface FicNavSidebarProps {
  activeTab: FicDeskTab;
  onTabChange: (tab: FicDeskTab) => void;
  pendingCount: number;
  reportCount: number;
  historyCount: number;
  communitiesCount: number;
  mobileDetailView: boolean;
}

export function FicNavSidebar({
  activeTab,
  onTabChange,
  pendingCount,
  reportCount,
  historyCount,
  communitiesCount,
  mobileDetailView,
}: FicNavSidebarProps) {
  const navGroups: DeskNavGroup<FicDeskTab>[] = [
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
      label: "Scope",
      items: [
        {
          id: "communities",
          label: "Communities",
          shortLabel: "Clubs",
          icon: Users,
          count: communitiesCount,
        },
      ],
    },
  ];

  return (
    <DeskNavSidebar
      storageKey={FIC_SIDEBAR_COLLAPSED_KEY}
      ariaLabel="FIC desk sections"
      groups={navGroups}
      activeId={activeTab}
      onChange={onTabChange}
      mobileDetailView={mobileDetailView}
    />
  );
}
