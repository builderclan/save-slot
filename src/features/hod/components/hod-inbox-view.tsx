"use client";

import {
  Stage2InboxView,
  type Stage2InboxViewProps,
} from "@/features/stage2/components/stage2-inbox-view";

export type HodInboxViewProps = Omit<Stage2InboxViewProps, "emptyDescription">;

export function HodInboxView(props: HodInboxViewProps) {
  return (
    <Stage2InboxView
      {...props}
      emptyDescription="No departmental or joint proposals awaiting your Stage 2 sign-off."
    />
  );
}
