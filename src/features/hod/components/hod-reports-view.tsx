"use client";

import {
  Stage2ReportsView,
  type Stage2ReportsViewProps,
} from "@/features/stage2/components/stage2-reports-view";

export type HodReportsViewProps = Omit<
  Stage2ReportsViewProps,
  "emptyPendingDescription" | "showCommunityBadge"
>;

export function HodReportsView(props: HodReportsViewProps) {
  return (
    <Stage2ReportsView
      {...props}
      emptyPendingDescription="Submitted post-event reports from your department will appear here for sign-off."
      showCommunityBadge={false}
    />
  );
}
