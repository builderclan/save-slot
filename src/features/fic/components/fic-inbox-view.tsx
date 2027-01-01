"use client";

import {
  Stage2InboxView,
  type Stage2InboxViewProps,
} from "@/features/stage2/components/stage2-inbox-view";

export type FicInboxViewProps = Omit<Stage2InboxViewProps, "emptyDescription">;

export function FicInboxView(props: FicInboxViewProps) {
  return (
    <Stage2InboxView
      {...props}
      emptyDescription="No community proposals awaiting your Stage 2 sign-off."
    />
  );
}
