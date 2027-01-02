"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, Check, Copy, Download, ExternalLink } from "lucide-react";
import type { Department } from "@/types/database";
import type { NoticeBoardOriginFilter } from "./sidebar-origin-filter";

interface SubscribeCalendarButtonProps {
  selectedOrigin: NoticeBoardOriginFilter;
  selectedDepartmentId: string;
  departments: Department[];
  compactOnMobile?: boolean;
}

export function buildFeedQueryPath(
  selectedOrigin: NoticeBoardOriginFilter,
  selectedDepartmentId: string
): string {
  const params = new URLSearchParams();
  if (selectedOrigin === "college" || selectedOrigin === "department") {
    params.set("originType", selectedOrigin);
  } else if (selectedOrigin === "community_internal") {
    params.set("originType", "community");
    params.set("communityScope", "internal");
  } else if (selectedOrigin === "community_external") {
    params.set("originType", "community");
    params.set("communityScope", "external");
  }
  if (selectedDepartmentId && selectedDepartmentId !== "all") {
    params.set("departmentId", selectedDepartmentId);
  }
  const qs = params.toString();
  return qs ? `/api/events/feed.ics?${qs}` : "/api/events/feed.ics";
}

export function buildGoogleCalendarSubscribeUrl(webcalUrl: string): string {
  return `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;
}

export function SubscribeCalendarButton({
  selectedOrigin,
  selectedDepartmentId,
  departments,
  compactOnMobile = false,
}: SubscribeCalendarButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const feedPath = useMemo(
    () => buildFeedQueryPath(selectedOrigin, selectedDepartmentId),
    [selectedOrigin, selectedDepartmentId]
  );
  const feedUrl = origin ? `${origin}${feedPath}` : feedPath;
  const webcalUrl = origin
    ? `${origin.replace(/^https?:/, "webcal:")}${feedPath}`
    : feedPath;
  const googleCalSubscribeUrl = buildGoogleCalendarSubscribeUrl(webcalUrl);

  const activeLabel = useMemo(() => {
    const parts: string[] = [];
    if (selectedOrigin === "college") parts.push("College");
    else if (selectedOrigin === "department") parts.push("Department");
    else if (selectedOrigin === "community_internal") parts.push("Internal Club");
    else if (selectedOrigin === "community_external") parts.push("External Club");
    if (selectedDepartmentId && selectedDepartmentId !== "all") {
      const dept = departments.find((d) => d.id === selectedDepartmentId);
      if (dept) parts.push(dept.code);
    }
    return parts.length > 0 ? `${parts.join(" · ")} events` : "All campus events";
  }, [selectedOrigin, selectedDepartmentId, departments]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={compactOnMobile ? "Subscribe to calendar" : undefined}
        title="Subscribe via iCal"
        className={`h-8 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
          compactOnMobile ? "w-8 lg:w-auto lg:px-2.5" : "px-2.5"
        }`}
      >
        <CalendarPlus className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
        <span className={compactOnMobile ? "hidden lg:inline" : undefined}>Subscribe</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Subscribe to campus calendar"
          className="absolute right-0 top-full mt-1.5 w-72 p-3.5 rounded-xl border border-zinc-200/90 bg-white shadow-xl z-40 space-y-3 origin-top-right animate-in fade-in zoom-in-95 duration-100"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-900">Subscribe via iCal</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">{activeLabel}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              readOnly
              value={feedUrl}
              aria-label="Calendar feed URL"
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-[11px] font-mono text-zinc-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy calendar feed URL"
              className="h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors active:scale-95"
            >
              {copied ? (
                <>
                  <Check className="ss-check-pop w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-zinc-100">
            <a
              href={googleCalSubscribeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-8 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
              <span>Add to Google Calendar</span>
            </a>
            <div className="flex items-center gap-2">
              <a
                href={webcalUrl}
                className="flex-1 h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <CalendarPlus className="w-3 h-3" aria-hidden="true" />
                <span>Apple / Outlook</span>
              </a>
              <a
                href={feedPath}
                download="saveslot-calendar.ics"
                className="h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                <span>.ics</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
