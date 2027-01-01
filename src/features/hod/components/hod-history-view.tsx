"use client";

import {
  Stage2HistoryView,
  type Stage2HistoryViewProps,
} from "@/features/stage2/components/stage2-history-view";

export type HodHistoryViewProps = Omit<Stage2HistoryViewProps, "scope">;

export function HodHistoryView(props: HodHistoryViewProps) {
  return <Stage2HistoryView {...props} scope="hod" />;
}
