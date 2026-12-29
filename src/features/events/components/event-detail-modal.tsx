"use client";

import { useEffect, useState, useRef } from "react";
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
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setImageError(false);
  }, [event?.id]);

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
        onCloseRef.current();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 overflow-hidden sm:overflow-y-auto overscroll-contain">
      {/* Backdrop (visible on sm+ screens) */}
      <div
        className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs transition-opacity hidden sm:block animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog: Full-screen on mobile (< sm), centered framed card on sm+ */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-title"
        className="relative w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-2xl rounded-none sm:rounded-2xl border-0 sm:border border-zinc-200/90 bg-white text-zinc-900 shadow-none sm:shadow-2xl overflow-hidden z-10 flex flex-col animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Editorial Top Navigation Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between gap-3 bg-white shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="text-xs font-medium text-zinc-600 flex items-center gap-1.5 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
              <span className="truncate">{getEventHostLabel(event)}</span>
              {leadName && (
                <span className="text-zinc-500 font-normal truncate hidden xs:inline">
                  {" "}· {formatDisplayName(leadName)}
                </span>
              )}
            </span>
            <CategoryBadge category={event.category} size="sm" showDot />
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Share / Copy Link */}
            <button
              type="button"
              onClick={handleCopyLink}
              className="p-2 sm:p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              title="Copy event link"
              aria-label="Copy event link"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 sm:p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto">
          {(() => {
            const safeCoverImageUrl = toSafeExternalUrl(event.cover_image_url);
            return (
              <>
          {/* Framed Cover Media */}
          {safeCoverImageUrl && !imageError && (
            <div className="p-0 sm:p-5 sm:pb-0">
              <div className="relative h-52 sm:h-56 w-full rounded-none sm:rounded-xl overflow-hidden border-b sm:border border-zinc-200/80 bg-zinc-100">
                <Image
                  src={safeCoverImageUrl}
                  alt={event.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 640px"
                  className="object-cover"
                  priority
                  onError={() => setImageError(true)}
                />
              </div>
            </div>
          )}

          {/* Main Content Info */}
          <div className="p-5 sm:p-7 space-y-6">
            <div>
              <h2
                id="event-title"
                className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 leading-snug font-sans"
              >
                {event.title}
              </h2>
            </div>

            {/* Logistics Card (Date, Venue, and Target Audience Strip) */}
            <div className="rounded-xl border border-zinc-200/90 bg-zinc-50/60 overflow-hidden divide-y divide-zinc-200/70 shadow-2xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/70">
                {/* Left Column: Date & Time */}
                <div className="flex items-start gap-3.5">
                  <div className="flex flex-col items-center justify-center w-11 h-12 rounded-xl bg-white border border-zinc-200/90 text-center shadow-2xs overflow-hidden shrink-0 mt-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 leading-tight pt-1">
                      {format(startDate, "MMM")}
                    </span>
                    <span className="text-base font-extrabold leading-none text-zinc-900 pb-1">
                      {format(startDate, "d")}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900">
                      {isSameDayEvent
                        ? format(startDate, "EEEE, MMMM d, yyyy")
                        : `${format(startDate, "EEE, MMM d")} – ${format(endDate, "EEE, MMM d, yyyy")}`}
                    </div>
                    <div className="text-xs text-zinc-600 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>
                        {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")}
                      </span>
                      <span className="text-zinc-300">·</span>
                      <span className="text-zinc-500">{durationLabel}</span>
                    </div>
                  </div>
                </div>

                {/* Right Column: Venue & Space */}
                <div className="flex items-start gap-3.5 pt-3 sm:pt-0 sm:pl-4">
                  <div className="w-9 h-9 rounded-lg bg-white border border-zinc-200 flex items-center justify-center text-zinc-500 shadow-2xs shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4 text-zinc-600" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-zinc-900">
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
              </div>

              {/* Bottom Strip: Target Audience */}
              <div className="px-4 py-2.5 bg-zinc-100/50 flex items-center gap-2 text-xs flex-wrap">
                <Users className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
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
              <h3 className="text-xs uppercase tracking-wider font-semibold text-zinc-500 mb-2">
                Overview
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

            {/* Quiet Meta Row: Organizer, Approver & Reference */}
            {(leadName || event.reviewer || event.reference_number) && (
              <div className="pt-4 border-t border-zinc-100 flex flex-col gap-2 text-xs text-zinc-500">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-x-5 sm:flex-wrap">
                  {leadName && (
                    <span>
                      Organized by{" "}
                      <span className="font-medium text-zinc-700">
                        {formatDisplayName(leadName)}
                      </span>
                    </span>
                  )}
                  {event.reviewer && (
                    <span>
                      {event.status === "published" ? "Approved by" : "Reviewed by"}{" "}
                      <span className="font-medium text-zinc-700">
                        {formatDisplayName(event.reviewer.full_name)}
                      </span>
                    </span>
                  )}
                </div>
                {event.reference_number && (
                  <div className="font-mono text-xs text-zinc-400">
                    Ref: {event.reference_number}
                  </div>
                )}
              </div>
            )}
          </div>
              </>
            );
          })()}
        </div>

        {/* Action Footer */}
        <div className="px-4 sm:px-7 pt-3 pb-4 sm:py-3 border-t border-zinc-200/80 bg-white sm:bg-zinc-50/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          {/* Calendar export links */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <a
              href={googleCalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-zinc-500" />
              <span>Google Cal</span>
            </a>

            <button
              type="button"
              onClick={() => downloadIcsFile(event)}
              className="px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            >
              <Download className="w-3.5 h-3.5 text-zinc-500" />
              <span>iCal / Apple</span>
            </button>
          </div>

          {/* Primary & Internal Actions */}
          <div className="flex items-center gap-2">
            {user && (
              <Link
                href={`/events/${event.id}`}
                onClick={onClose}
                className="px-3 py-2 sm:py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-indigo-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap"
              >
                <span>Full Details</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
            )}

            {(() => {
              const safeRegistrationUrl = toSafeExternalUrl(event.external_registration_url);
              return safeRegistrationUrl ? (
                <a
                  href={safeRegistrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer active:scale-[0.98]"
                >
                  <span>Register &amp; RSVP</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-all shadow-2xs cursor-pointer text-center active:scale-[0.98]"
                >
                  Close
                </button>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}
