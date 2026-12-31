"use client";

import {
  LayoutDashboard,
  Building2,
  Calendar,
  Users,
  Building,
  Compass,
  Settings,
} from "lucide-react";
import {
  DeskNavSidebar,
  type DeskNavGroup,
} from "@/components/layout/desk-nav-sidebar";
import type { AdminTab } from "../types";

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
  const navGroups: DeskNavGroup<AdminTab>[] = [
    {
      label: "Console",
      items: [
        {
          id: "overview",
          label: "Overview",
          shortLabel: "Overview",
          icon: LayoutDashboard,
          count: null,
        },
      ],
    },
    {
      label: "Directory",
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
        {
          id: "users",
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
          id: "all-events",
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
          id: "venues",
          label: "Campus Facilities",
          shortLabel: "Venues",
          icon: Building,
          count: venuesCount,
        },
        {
          id: "settings",
          label: "College Settings",
          shortLabel: "Settings",
          icon: Settings,
          count: null,
        },
      ],
    },
  ];

  return (
    <DeskNavSidebar
      storageKey={SIDEBAR_COLLAPSED_KEY}
      ariaLabel="Admin sections"
      groups={navGroups}
      activeId={activeTab}
      onChange={onTabChange}
    />
  );
}
