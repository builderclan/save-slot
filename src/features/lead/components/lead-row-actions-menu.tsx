"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  MoreHorizontal,
  ExternalLink,
  Copy,
  CopyPlus,
  Check,
  Pencil,
  Trash2,
  Ban,
  Printer,
  ShieldAlert,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";

export interface LeadRowActionsMenuProps {
  event: CampusEvent;
  canManage: boolean;
  onEdit?: (event: CampusEvent) => void;
  onDuplicate?: (event: CampusEvent) => void;
  onWithdraw?: (event: CampusEvent) => void;
  onCancelPublished?: (event: CampusEvent) => void;
  onShowRejectionNotice?: (event: CampusEvent) => void;
  onCopyLink?: (event: CampusEvent) => void;
}

export function LeadRowActionsMenu({
  event,
  canManage,
  onEdit,
  onDuplicate,
  onWithdraw,
  onCancelPublished,
  onShowRejectionNotice,
  onCopyLink,
}: LeadRowActionsMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openUpward = spaceBelow < 220 && rect.top > spaceBelow;
    const right = Math.max(12, window.innerWidth - rect.right);

    setCoords({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      right,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }

    updatePosition();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && menuRef.current) {
        e.preventDefault();
        const items = Array.from(
          menuRef.current.querySelectorAll<HTMLElement>(
            'a[role="menuitem"], button[role="menuitem"]',
          ),
        );
        if (items.length === 0) return;
        const idx = items.indexOf(document.activeElement as HTMLElement);
        const nextIdx =
          e.key === "ArrowDown"
            ? idx < items.length - 1
              ? idx + 1
              : 0
            : idx > 0
              ? idx - 1
              : items.length - 1;
        items[nextIdx]?.focus();
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, updatePosition]);

  const handleCopy = async () => {
    const url = `${window.location.origin}/events/${event.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onCopyLink?.(event);
      setTimeout(() => {
        setCopied(false);
        setIsOpen(false);
      }, 600);
    } catch {
      onCopyLink?.(event);
      setIsOpen(false);
    }
  };

  const canEdit =
    canManage &&
    onEdit &&
    (event.status === "draft" ||
      event.status === "pending_stage2" ||
      event.status === "rejected" ||
      event.status === "needs_reschedule");

  const canWithdraw =
    canManage &&
    onWithdraw &&
    (event.status === "draft" ||
      event.status === "rejected" ||
      event.status === "needs_reschedule" ||
      event.status === "pending_stage2");

  const canCancel =
    canManage &&
    onCancelPublished &&
    event.status === "published" &&
    !event.report;

  const hasDossier =
    event.status === "completed" ||
    event.status === "pending_report_verification";

  const hasFeedback =
    Boolean(onShowRejectionNotice) &&
    (event.status === "rejected" || event.status === "needs_reschedule") &&
    Boolean(event.rejection_reason);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`More actions for ${event.title}`}
        className="p-1.5 rounded-lg border border-transparent hover:border-zinc-200 hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Actions for ${event.title}`}
            style={{
              position: "fixed",
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom:
                coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              right: `${coords.right}px`,
              zIndex: 99999,
            }}
            className="w-48 rounded-xl border border-zinc-200/90 bg-white shadow-xl p-1 text-xs animate-in fade-in-0 zoom-in-95 duration-100"
          >
            <Link
              href={`/events/${event.id}`}
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:bg-zinc-100"
            >
              <ExternalLink className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>View event page</span>
            </Link>

            <button
              type="button"
              role="menuitem"
              onClick={handleCopy}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 text-left"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              )}
              <span>{copied ? "Link copied" : "Copy event link"}</span>
            </button>

            {canManage && onDuplicate && event.origin_type !== "college" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onDuplicate(event);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 text-left"
              >
                <CopyPlus className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>Duplicate as draft</span>
              </button>
            )}

            {hasDossier && (
              <Link
                href={`/reports/events/${event.id}`}
                role="menuitem"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:bg-zinc-100"
              >
                <Printer className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>View dossier</span>
              </Link>
            )}

            {hasFeedback && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onShowRejectionNotice?.(event);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 text-left"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                <span>View feedback</span>
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onEdit(event);
                }}
                className="sm:hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 text-left"
              >
                <Pencil className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>Edit proposal</span>
              </button>
            )}

            {(canCancel || canWithdraw) && (
              <div className="my-1 border-t border-zinc-100" role="separator" />
            )}

            {canCancel && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onCancelPublished(event);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer focus-visible:outline-none focus-visible:bg-rose-50 text-left"
              >
                <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancel event</span>
              </button>
            )}

            {canWithdraw && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onWithdraw(event);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer focus-visible:outline-none focus-visible:bg-rose-50 text-left"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Withdraw proposal</span>
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
