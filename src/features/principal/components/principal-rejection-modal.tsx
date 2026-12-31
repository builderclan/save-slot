"use client";

import { RejectionModal } from "@/features/events/components/rejection-modal";
import type { CampusEvent } from "@/types/database";

export const DEFAULT_REJECTION_PRESETS = [
  "Venue is reserved for an official institutional assembly / examination.",
  "Event proposal violates campus quiet hours or academic schedule.",
  "Please coordinate with Student Affairs for security and facility clearance.",
  "Auditorium audio/visual equipment undergoing scheduled maintenance.",
  "High likelihood of student turnout overlap with another major campus event.",
];

const PRINCIPAL_PRESET_LABELS: Record<string, string> = {
  "Venue is reserved for an official institutional assembly / examination.": "Venue reserved",
  "Event proposal violates campus quiet hours or academic schedule.": "Quiet hours conflict",
  "Please coordinate with Student Affairs for security and facility clearance.": "Needs Student Affairs",
  "Auditorium audio/visual equipment undergoing scheduled maintenance.": "A/V maintenance",
  "High likelihood of student turnout overlap with another major campus event.": "Event overlap",
};

export interface PrincipalRejectionModalProps {
  rejectingEvent: CampusEvent | null;
  rejectionNote: string;
  onRejectionNoteChange: (note: string) => void;
  onConfirm: (e: React.FormEvent) => void;
  onClose: () => void;
  isSubmitting: boolean;
  errorMessage?: string | null;
  presets?: string[];
  presetLabels?: Record<string, string>;
}

export function PrincipalRejectionModal({
  onConfirm,
  presets = DEFAULT_REJECTION_PRESETS,
  presetLabels = PRINCIPAL_PRESET_LABELS,
  ...props
}: PrincipalRejectionModalProps) {
  return (
    <RejectionModal
      {...props}
      onSubmit={onConfirm}
      presets={presets}
      presetLabels={presetLabels}
      title="Decline Event Proposal"
      submitLabel="Confirm Decline"
      submittingLabel="Declining..."
    />
  );
}
