"use client";

import { type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { AlertCircle, Check, Plus } from "lucide-react";
import type { CampusEvent } from "@/types/database";

export const DEFAULT_REJECTION_PRESETS = [
  "Venue capacity insufficient for expected turnout",
  "Schedule overlap with institutional event / exams",
  "Missing faculty advisor endorsement",
  "Proposal details incomplete — please clarify agenda",
  "Facility is scheduled for maintenance on requested date",
  "Please coordinate with Student Affairs for facility clearance",
];

const DEFAULT_PRESET_LABELS: Record<string, string> = {
  "Venue capacity insufficient for expected turnout": "Venue too small",
  "Schedule overlap with institutional event / exams": "Schedule overlap",
  "Missing faculty advisor endorsement": "Missing advisor sign-off",
  "Proposal details incomplete — please clarify agenda": "Needs more details",
  "Facility is scheduled for maintenance on requested date": "Venue maintenance",
  "Please coordinate with Student Affairs for facility clearance": "Needs Student Affairs",
};

export interface RejectionModalProps {
  rejectingEvent: CampusEvent | null;
  rejectionNote: string;
  onRejectionNoteChange: (note: string) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
  isSubmitting: boolean;
  errorMessage?: string | null;
  title?: string;
  description?: string;
  presets?: string[];
  presetLabels?: Record<string, string>;
  submitLabel?: string;
  submittingLabel?: string;
}

function appendPresetNote(current: string, preset: string): string {
  const trimmed = current.trim();
  if (!trimmed) return preset;
  const separator = /[.!?]$/.test(trimmed) ? " " : ". ";
  return `${trimmed}${separator}${preset}`;
}

function removePresetNote(current: string, preset: string): string {
  const index = current.indexOf(preset);
  if (index === -1) return current;

  const before = current.slice(0, index);
  const after = current.slice(index + preset.length);

  if (!before.trim()) {
    return after.replace(/^[.\s]+/, "");
  }
  if (!after.trim()) {
    return before.replace(/[.\s]+$/, (match) => (match.includes(".") ? "." : ""));
  }

  const trimmedBefore = before.replace(/[ \t]+$/, "");
  const trimmedAfter = after.replace(/^[ \t]+/, "");
  const separator =
    trimmedBefore.endsWith("\n") || trimmedAfter.startsWith("\n") ? "" : " ";
  return `${trimmedBefore}${separator}${trimmedAfter}`;
}

export function RejectionModal({
  rejectingEvent,
  rejectionNote,
  onRejectionNoteChange,
  onSubmit,
  onClose,
  isSubmitting,
  errorMessage,
  title = "Reject Event Proposal",
  description,
  presets = DEFAULT_REJECTION_PRESETS,
  presetLabels = DEFAULT_PRESET_LABELS,
  submitLabel = "Submit Rejection",
  submittingLabel = "Rejecting...",
}: RejectionModalProps) {
  if (!rejectingEvent) return null;

  const noteInputId = `rejection-note-${rejectingEvent.id}`;

  const resolvedDescription =
    description ??
    `Tell ${
      rejectingEvent.community?.name || "the organizer"
    } why you're declining "${rejectingEvent.title}".`;

  const handlePresetToggle = (preset: string) => {
    if (rejectionNote.includes(preset)) {
      onRejectionNoteChange(removePresetNote(rejectionNote, preset));
    } else {
      onRejectionNoteChange(appendPresetNote(rejectionNote, preset));
    }
  };

  return (
    <Modal
      isOpen={Boolean(rejectingEvent)}
      onClose={onClose}
      disabled={isSubmitting}
      title={title}
      description={resolvedDescription}
      maxWidth="md"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <span className="font-semibold block">Action failed</span>
              <span className="text-rose-700">{errorMessage}</span>
            </div>
          </div>
        )}

        {presets.length > 0 && (
          <div>
            <span className="block text-xs font-medium text-zinc-500 mb-2">
              Quick reasons
            </span>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => {
                const isSelected = rejectionNote.includes(preset);
                const chipLabel = presetLabels[preset] ?? preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={isSelected}
                    title={preset}
                    onClick={() => handlePresetToggle(preset)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                      isSelected
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 hover:border-zinc-300"
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <Plus className="w-3 h-3 shrink-0 text-zinc-400" aria-hidden="true" />
                    )}
                    <span>{chipLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor={noteInputId}
            className="block text-xs font-medium text-zinc-500 mb-1.5"
          >
            Note to organizer *
          </label>
          <textarea
            id={noteInputId}
            required
            rows={3}
            value={rejectionNote}
            onChange={(e) => onRejectionNoteChange(e.target.value)}
            placeholder="e.g. Main Auditorium is under maintenance. Please resubmit for Seminar Hall A or next Tuesday."
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-400 resize-none transition-colors leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-zinc-200 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !rejectionNote.trim()}
            className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
          >
            {isSubmitting ? submittingLabel : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
