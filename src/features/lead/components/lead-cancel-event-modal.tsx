"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { CampusEvent } from "@/types/database";
import { Modal } from "@/components/ui/modal";

export interface LeadCancelEventModalProps {
  isOpen: boolean;
  event: CampusEvent | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function LeadCancelEventModal({
  isOpen,
  event,
  isSubmitting,
  onClose,
  onConfirm,
}: LeadCancelEventModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !event) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError("Please provide at least 5 characters explaining the cancellation.");
      return;
    }
    setError(null);
    await onConfirm(trimmed);
    setReason("");
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cancel Published Event"
      description={event.title}
      disabled={isSubmitting}
      icon={
        <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-zinc-600 leading-relaxed">
          Cancelling releases the campus venue lock and removes the event from active public listings while preserving its audit trail.
        </p>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="cancel-event-reason"
            className="block text-xs font-semibold text-zinc-900 mb-1.5"
          >
            Cancellation Reason <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="cancel-event-reason"
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Resource person unavailable; rescheduling next month…"
            className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/10"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer"
          >
            Keep event
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? "Cancelling…" : "Cancel event"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
