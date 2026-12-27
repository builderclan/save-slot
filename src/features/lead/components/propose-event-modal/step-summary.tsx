"use client";

import Image from "next/image";
import { format } from "date-fns";
import { EventCategory, Venue } from "@/types/database";
import { EventMentorInput } from "./types";

interface StepSummaryProps {
  title: string;
  description: string;
  category: EventCategory;
  originLabel: string;
  coHostCount: number;
  targetAudience: string[];
  isVirtual: boolean;
  virtualLink: string;
  selectedVenue?: Venue;
  dateStr: string;
  startTimeStr: string;
  endTimeStr: string;
  isOvernight: boolean;
  fundingSource: string;
  estimatedBudget: string;
  mentors: EventMentorInput[];
  coverImageUrl: string;
  registrationUrl: string;
  onJumpToStep: (step: 1 | 2 | 3 | 4) => void;
}

export function StepSummary({
  title,
  description,
  category,
  originLabel,
  coHostCount,
  targetAudience,
  isVirtual,
  virtualLink,
  selectedVenue,
  dateStr,
  startTimeStr,
  endTimeStr,
  isOvernight,
  fundingSource,
  estimatedBudget,
  mentors,
  coverImageUrl,
  registrationUrl,
  onJumpToStep,
}: StepSummaryProps) {
  const isNoCost = fundingSource === "No Cost";
  const validMentors = mentors.filter((m) => m.name.trim());

  const formattedDate = dateStr
    ? format(new Date(`${dateStr}T12:00:00`), "EEE, MMM d, yyyy")
    : "Date TBD";
  const formattedTime =
    startTimeStr && endTimeStr
      ? `${format(new Date(`2000-01-01T${startTimeStr}`), "h:mm a")} – ${format(
          new Date(`2000-01-01T${endTimeStr}`),
          "h:mm a"
        )}${isOvernight ? " (+1d)" : ""}`
      : "Time TBD";

  return (
    <div className="space-y-4">
      {/* Event Basics Card */}
      <div className="p-4 rounded-lg border border-zinc-200 bg-white space-y-4">
        {coverImageUrl && (
          <div className="relative h-32 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100">
            <Image
              src={coverImageUrl}
              alt={title || "Event cover preview"}
              fill
              sizes="640px"
              className="object-cover"
            />
          </div>
        )}

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 leading-snug">
              {title.trim() || "Untitled event"}
            </h3>
            <p className="text-[11px] text-zinc-500 mt-1">
              {category} · {originLabel}
              {coHostCount > 0
                ? ` + ${coHostCount} co-host${coHostCount === 1 ? "" : "s"}`
                : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToStep(1)}
            className="h-8 px-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer shrink-0 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Edit
          </button>
        </div>

        <p className="text-xs text-zinc-600 leading-relaxed whitespace-pre-wrap">
          {description.trim() || "No description provided."}
        </p>
      </div>

      {/* Schedule & Location */}
      <div className="p-4 rounded-lg border border-zinc-200 bg-zinc-50/70 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-900">
            Schedule &amp; Location
          </span>
          <button
            type="button"
            onClick={() => onJumpToStep(3)}
            className="h-8 px-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer shrink-0 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Edit
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Date &amp; Time</div>
            <div className="text-xs font-medium text-zinc-900 truncate tabular-nums">
              {formattedDate} · {formattedTime}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Location</div>
            <div className="text-xs font-medium text-zinc-900 truncate">
              {isVirtual
                ? virtualLink.trim()
                  ? "Online / Virtual (link attached)"
                  : "Online / Virtual"
                : selectedVenue?.name || "Venue TBD"}
            </div>
          </div>
        </div>
      </div>

      {/* Audience & Co-Hosts */}
      <div className="p-4 rounded-lg border border-zinc-200 bg-zinc-50/70 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-900">
            Audience &amp; Co-Hosts
          </span>
          <button
            type="button"
            onClick={() => onJumpToStep(2)}
            className="h-8 px-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer shrink-0 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Edit
          </button>
        </div>
        <div className="text-xs font-medium text-zinc-900">
          {targetAudience.join(", ")}
        </div>
      </div>

      {/* Budget, Mentors & Links */}
      <div className="p-4 rounded-lg border border-zinc-200 bg-zinc-50/70 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-900">
            Budget, Mentors &amp; Links
          </span>
          <button
            type="button"
            onClick={() => onJumpToStep(4)}
            className="h-8 px-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer shrink-0 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Edit
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Funding</div>
            <div className="text-xs font-medium text-zinc-900 truncate tabular-nums">
              {fundingSource}
              {!isNoCost ? ` · ₹${estimatedBudget || 0}` : ""}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Mentors</div>
            <div className="text-xs font-medium text-zinc-900 truncate">
              {validMentors.length > 0
                ? validMentors.map((m) => m.name.trim()).join(", ")
                : "None added"}
            </div>
          </div>
          <div className="sm:col-span-2 min-w-0">
            <div className="text-[11px] text-zinc-500">Registration Link</div>
            <div className="text-xs font-medium text-zinc-900 truncate">
              {registrationUrl.trim() || "None"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
