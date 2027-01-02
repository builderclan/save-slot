"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { format, parseISO, differenceInMinutes, isSameDay } from "date-fns";
import {
  X,
  MapPin,
  Clock,
  ExternalLink,
  Download,
  Calendar as CalendarIcon,
  Share2,
  Check,
  Users,
} from "lucide-react";
import { CampusEvent } from "@/types/database";
import { CategoryBadge } from "./category-badge";
import { getEventHostLabel } from "./event-origin-badge";
import { getGoogleCalendarUrl, downloadIcsFile } from "@/lib/calendar-export";
import { formatDisplayName, toSafeExternalUrl } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";

interface EventDetailModalProps {
  event: CampusEvent | null;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex^="-"])';

function isElementVisible(el: HTMLElement): boolean {
  return (
    el.getAttribute("aria-hidden") !== "true" &&
    (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0)
  );
}

export function EventDetailModal({ event, onClose }: EventDetailModalProps) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setImageError(false);
    setIsClosing(false);
    isClosingRef.current = false;
    clearCloseTimer();
  }, [event?.id, clearCloseTimer]);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  useEffect(() => {
    if (event) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [event]);

  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const finishClose = useCallback(() => {
    clearCloseTimer();
    onCloseRef.current();
  }, [clearCloseTimer]);

  const requestClose = useCallback(() => {
    if (isClosingRef.current) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      finishClose();
      return;
    }
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(finishClose, 240);
  }, [finishClose]);

  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  }, [requestClose]);

  const isOpen = Boolean(event);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveElementRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = setTimeout(() => {
      if (modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter(isElementVisible);
        focusables[0]?.focus();
      }
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        e.preventDefault();
        requestCloseRef.current();
        return;
      }

      if (e.key === "Tab" && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter(isElementVisible);

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      if (
        previousActiveElementRef.current &&
        typeof previousActiveElementRef.current.focus === "function"
      ) {
        previousActiveElementRef.current.focus();
        previousActiveElementRef.current = null;
      }
    };
  }, [isOpen]);

  if (!event) return null;

  const startDate = parseISO(event.start_time);
  const endDate = parseISO(event.end_time);
  const googleCalUrl = getGoogleCalendarUrl(event);
  const isSameDayEvent = isSameDay(startDate, endDate);

  const durationMinutes = differenceInMinutes(endDate, startDate);
  const hours = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;
  const durationLabel =
    hours > 0 ? (mins > 0 ? `${hours}h ${mins}m` : `${hours}h`) : `${mins}m`;

  const leadName = event.community?.lead_name;

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?event=${event.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      } catch (err) {
        console.warn("Unable to copy event link to clipboard:", err);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end overflow-hidden overscroll-contain">
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-zinc-950/35 backdrop-blur-[1px] ${
          isClosing ? "ss-backdrop-exit pointer-events-none" : "ss-backdrop-enter"
        }`}
        onClick={requestClose}
        aria-hidden="true"
      />

      {/* Drawer: bottom sheet on mobile (< sm), right-side drawer on desktop (sm+) */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-title"
        onAnimationEnd={(e) => {
          if (isClosing && e.target === e.currentTarget) {
            finishClose();
          }
        }}
        className={`relative w-full max-h-[92dvh] sm:max-h-none sm:h-full sm:max-w-[440px] lg:max-w-[480px] rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-zinc-200/90 bg-white text-zinc-900 shadow-2xl overflow-hidden z-10 flex flex-col ${
          isClosing ? "ss-drawer-exit pointer-events-none" : "ss-drawer-enter"
        }`}
      >
        {/* Mobile Drag Handle */}
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-zinc-300 rounded-full mx-auto mt-2.5 shrink-0"
        />

        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CategoryBadge category={event.category} size="sm" showDot className="shrink-0" />
            <span className="text-xs font-medium text-zinc-600 truncate">
              {getEventHostLabel(event)}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Share / Copy Link */}
            <button
              type="button"
              onClick={handleCopyLink}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
              title="Copy event link"
              aria-label={copied ? "Link copied" : "Copy event link"}
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Share2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={requestClose}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
              aria-label="Close event details"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {(() => {
            const safeCoverImageUrl = toSafeExternalUrl(event.cover_image_url);
            return (
              <>
          {/* Cover Media (16:9 aligned with Board cards) */}
          {safeCoverImageUrl && !imageError && (
            <div className="px-4 sm:px-6 pt-4">
              <div className="relative aspect-video max-h-56 w-full rounded-xl overflow-hidden border border-zinc-200/80 bg-zinc-50">
                <Image
                  src={safeCoverImageUrl}
                  alt={event.title}
                  fill
                  sizes="(max-width: 640px) 100vw, 480px"
                  className="object-cover"
                  priority
                  onError={() => setImageError(true)}
                />
              </div>
            </div>
          )}

          {/* Main Content Info */}
          <div className="p-4 sm:p-6 pb-6 space-y-5">
            <div>
              <h2
                id="event-title"
                className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 leading-snug text-balance"
              >
                {event.title}
              </h2>
            </div>

            {/* Logistics Stack: Date/Time, Venue, Audience */}
            <div className="rounded-xl border border-zinc-200/90 bg-zinc-50/60 divide-y divide-zinc-200/70">
              {/* Date & Time */}
              <div className="p-3.5 flex items-start gap-3">
                <div className="flex flex-col items-center justify-center w-10 h-11 rounded-lg bg-white border border-zinc-200/90 text-center shrink-0 tabular-nums">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 leading-tight">
                    {format(startDate, "MMM")}
                  </span>
                  <span className="text-sm font-bold leading-none text-zinc-900 mt-0.5">
                    {format(startDate, "d")}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-zinc-900">
                    {isSameDayEvent
                      ? format(startDate, "EEEE, MMMM d, yyyy")
                      : `${format(startDate, "EEE, MMM d")} – ${format(endDate, "EEE, MMM d, yyyy")}`}
                  </div>
                  <div className="text-xs text-zinc-600 mt-0.5 flex items-center gap-1.5 flex-wrap tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span>
                      {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")}
                    </span>
                    <span className="text-zinc-300" aria-hidden="true">·</span>
                    <span className="text-zinc-500">{durationLabel}</span>
                  </div>
                </div>
              </div>

              {/* Venue */}
              <div className="p-3.5 flex items-start gap-3">
                <div className="w-10 h-9 rounded-lg bg-white border border-zinc-200/90 flex items-center justify-center text-zinc-500 shrink-0">
                  <MapPin className="w-4 h-4 text-zinc-600" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-zinc-900">
                    {event.venue?.name || event.location_name}
                  </div>
                  {(event.venue?.address || event.venue?.capacity) && (
                    <div className="text-xs text-zinc-500 mt-0.5">
                      {[
                        event.venue?.address,
                        event.venue?.capacity ? `${event.venue.capacity} capacity` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                </div>
              </div>

              {/* Target Audience */}
              <div className="px-3.5 py-2.5 flex items-center gap-2 text-xs flex-wrap bg-zinc-100/40">
                <Users className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                <span className="font-medium text-zinc-500 shrink-0">Audience:</span>
                <span className="text-zinc-700">
                  {(event.target_audience && event.target_audience.length > 0
                    ? event.target_audience
                    : ["All Students"]
                  ).join(", ")}
                </span>
              </div>
            </div>

            {/* Overview / Description */}
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 mb-1.5">
                Description
              </h3>
              <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-line font-normal">
                {event.description}
              </p>
            </div>

            {/* Tags */}
            {event.tags && event.tags.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {event.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 font-medium"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Quiet Meta Row: Department / Host, Organizer, Approver & Reference */}
            <div className="pt-4 border-t border-zinc-100 flex flex-col gap-1.5 text-xs text-zinc-500">
              <div>
                Host:{" "}
                <span className="font-medium text-zinc-700">
                  {getEventHostLabel(event)}
                </span>
              </div>
              {event.department?.name && event.origin_type !== "department" && (
                <div>
                  Department:{" "}
                  <span className="font-medium text-zinc-700">
                    {event.department.name}
                  </span>
                </div>
              )}
              {leadName && (
                <div>
                  Organized by{" "}
                  <span className="font-medium text-zinc-700">
                    {formatDisplayName(leadName)}
                  </span>
                </div>
              )}
              {event.reviewer && (
                <div>
                  {event.status === "published" ? "Approved by" : "Reviewed by"}{" "}
                  <span className="font-medium text-zinc-700">
                    {formatDisplayName(event.reviewer.full_name)}
                  </span>
                </div>
              )}
              {event.reference_number && (
                <div className="font-mono text-[11px] text-zinc-400 pt-1">
                  Ref: {event.reference_number}
                </div>
              )}
            </div>
          </div>
              </>
            );
          })()}
        </div>

        {/* Action Footer */}
        <div className="px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-3.5 border-t border-zinc-200/80 bg-zinc-50/70 flex flex-col gap-2 shrink-0">
          {/* Primary Registration / Staff Link */}
          {(() => {
            const safeRegistrationUrl = toSafeExternalUrl(event.external_registration_url);
            if (!safeRegistrationUrl && !user) return null;
            return (
              <div className="flex items-center gap-2">
                {user && (
                  <Link
                    href={`/events/${event.id}`}
                    onClick={onClose}
                    className="h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
                  >
                    <span>Full Details</span>
                    <ExternalLink className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                  </Link>
                )}

                {safeRegistrationUrl && (
                  <a
                    href={safeRegistrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <span>Register &amp; RSVP</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            );
          })()}

          {/* Secondary Calendar export links */}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={googleCalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              <span>Google Calendar</span>
            </a>

            <button
              type="button"
              onClick={() => downloadIcsFile(event)}
              className="h-8 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
            >
              <Download className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              <span>Download .ics</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
