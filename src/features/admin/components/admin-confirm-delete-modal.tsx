"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";

export interface AdminDeleteTarget {
  type: "event" | "user" | "venue" | "community" | "department";
  id: string;
  title: string;
  subtitle?: string;
  metadata?: string;
}

export interface AdminConfirmDeleteModalProps {
  isOpen: boolean;
  target: AdminDeleteTarget | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  isDeleting?: boolean;
}

export function AdminConfirmDeleteModal({
  isOpen,
  target,
  onClose,
  onConfirm,
  isDeleting: externalIsDeleting = false,
}: AdminConfirmDeleteModalProps) {
  const [internalIsDeleting, setInternalIsDeleting] = useState(false);
  const isDeleting = externalIsDeleting || internalIsDeleting;

  if (!target) return null;

  const handleGuardedClose = () => {
    if (isDeleting) return;
    onClose();
  };

  const handleConfirm = async () => {
    if (isDeleting) return;
    setInternalIsDeleting(true);
    try {
      await onConfirm();
    } finally {
      setInternalIsDeleting(false);
    }
  };

  const typeConfig: Record<
    AdminDeleteTarget["type"],
    { confirmLabel: string; prompt: string }
  > = {
    event: {
      confirmLabel: "Delete Event",
      prompt: "This campus event and its room allocations will be permanently removed from the calendar. This action cannot be undone.",
    },
    user: {
      confirmLabel: "Delete User",
      prompt: "This user account will be permanently removed. They will immediately lose system access. This action cannot be undone.",
    },
    venue: {
      confirmLabel: "Delete Facility",
      prompt: "This campus facility will be permanently removed from the registry. This action cannot be undone.",
    },
    community: {
      confirmLabel: "Delete Club",
      prompt: "This community and its historical records will be permanently removed from the directory. This action cannot be undone.",
    },
    department: {
      confirmLabel: "Delete Dept",
      prompt: "This academic department will be permanently removed from the directory. This action cannot be undone.",
    },
  };

  const config = typeConfig[target.type];

  return (
    <Modal
      isOpen={isOpen && Boolean(target)}
      onClose={handleGuardedClose}
      disabled={isDeleting}
      title={config.confirmLabel}
      description={config.prompt}
      maxWidth="md"
    >
      <div className="space-y-4">
        <div className="px-3.5 py-3 rounded-lg bg-zinc-50/80 border border-zinc-200/80">
          <div className="text-sm font-semibold text-zinc-900 break-words">
            {target.title}
          </div>
          {target.subtitle && (
            <p className="text-xs text-zinc-500 mt-0.5 break-words">
              {target.subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100">
          <button
            type="button"
            onClick={handleGuardedClose}
            disabled={isDeleting}
            className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-semibold text-xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
          >
            {isDeleting ? (
              <>
                <div
                  className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin"
                  aria-hidden="true"
                />
                <span>Deleting…</span>
              </>
            ) : (
              <span>{config.confirmLabel}</span>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
