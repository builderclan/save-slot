"use client";

import {
  Stage2HistoryView,
  type Stage2HistoryViewProps,
} from "@/features/stage2/components/stage2-history-view";

export type FicHistoryViewProps = Omit<Stage2HistoryViewProps, "scope">;

export function FicHistoryView(props: FicHistoryViewProps) {
  return <Stage2HistoryView {...props} scope="fic" />;
}
