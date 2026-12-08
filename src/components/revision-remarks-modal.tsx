"use client";

import type { FormEvent } from "react";
import { Modal } from "@/components/ui/modal";

export interface RevisionRemarksModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventTitle?: string;
  remarks: string;
  onRemarksChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  error?: string | null;
  isSubmitting?: boolean;
  placeholder?: string;
  textareaId?: string;
}

/**
 * Shared modal for requesting closure-report revisions across Stage 2 and Principal desks.
 */
export function RevisionRemarksModal({
  isOpen,
  onClose,
  eventTitle,
  remarks,
  onRemarksChange,
  onSubmit,
  error,
  isSubmitting = false,
  placeholder = "Explain what needs correction (minimum 5 characters)...",
  textareaId = "revision-remarks-textarea",
}: RevisionRemarksModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Request Closure Report Revision"
      description={eventTitle}
      disabled={isSubmitting}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor={textareaId} className="sr-only">
            Closure report revision remarks
          </label>
          <textarea
            id={textareaId}
            rows={3}
            required
            value={remarks}
            onChange={(e) => onRemarksChange(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />
        </div>
        {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-medium text-zinc-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? "Sending..." : "Send Revision Request"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
