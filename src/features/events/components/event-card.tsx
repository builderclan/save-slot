"use client";

import { useState } from "react";
import Image from "next/image";
import { format, isSameDay } from "date-fns";
import { toDate } from "../utils";
import {
  MapPin,
  Clock,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Code2,
  Palette,
  Trophy,
  Briefcase,
  BookOpen,
  Users,
  Wrench,
} from "lucide-react";
import { CampusEvent, EventCategory } from "@/types/database";
import { getCategoryStyle } from "./category-badge";
import { getEventHostLabel } from "./event-origin-badge";
import { toSafeExternalUrl } from "@/lib/utils";

interface EventCardProps {
  event: CampusEvent;
  onSelect: (event: CampusEvent) => void;
}

function renderCategoryIcon(category: EventCategory | string, className: string) {
  switch (category) {
    case "Tech":
      return <Code2 className={className} aria-hidden="true" />;
    case "Arts":
      return <Palette className={className} aria-hidden="true" />;
    case "Sports":
      return <Trophy className={className} aria-hidden="true" />;
    case "Career":
      return <Briefcase className={className} aria-hidden="true" />;
    case "Academic":
      return <BookOpen className={className} aria-hidden="true" />;
    case "Social":
      return <Users className={className} aria-hidden="true" />;
    case "Workshop":
      return <Wrench className={className} aria-hidden="true" />;
    default:
      return <CalendarIcon className={className} aria-hidden="true" />;
  }
}

export function EventCard({ event, onSelect }: EventCardProps) {
  const [imageError, setImageError] = useState(false);
  const startDate = toDate(event.start_time);
  const endDate = toDate(event.end_time);
  const coverImageUrl = !imageError ? toSafeExternalUrl(event.cover_image_url) : null;
  const isSameDayEvent = isSameDay(startDate, endDate);
  const catStyle = getCategoryStyle(event.category);

  const shortHostLabel =
    event.origin_type === "college"
      ? "College"
      : event.origin_type === "department"
      ? event.department?.code || "Dept"
      : event.community?.code || getEventHostLabel(event);

  return (
    <article className="h-full">
      <button
        type="button"
        onClick={() => onSelect(event)}
        className="group w-full h-full flex flex-col rounded-xl border border-zinc-200/90 bg-white hover:border-zinc-300 active:scale-[0.995] transition-colors cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 text-left"
      >
        {/* Standardized 16:9 Media Frame with Intentional Neutral Fallback */}
        <div className="relative aspect-video w-full bg-zinc-50 border-b border-zinc-200/70 overflow-hidden shrink-0">
          {coverImageUrl ? (
            <Image
              src={coverImageUrl}
              alt={event.title}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
              className="object-cover"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-zinc-50">
              <div
                className={`w-11 h-11 rounded-lg border flex items-center justify-center ${catStyle.bg} ${catStyle.border}`}
              >
                {renderCategoryIcon(event.category, `w-5 h-5 ${catStyle.text}`)}
              </div>
            </div>
          )}
        </div>

        {/* Standardized Body Area (8pt spacing scale) */}
        <div className="p-4 flex-1 flex flex-col gap-3 min-w-0">
          {/* Category & Host Meta Row */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium min-w-0">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${catStyle.dot} shrink-0`}
              />
              <span className={`${catStyle.text} truncate`}>{event.category}</span>
            </span>
            <span className="text-[11px] text-zinc-500 truncate max-w-[55%]">
              {shortHostLabel}
            </span>
          </div>

          {/* Date Tile + Prominent Title (consistent min-height aligns lower rails) */}
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex flex-col items-center justify-center w-10 h-10 rounded-lg bg-zinc-50 border border-zinc-200/80 text-center shrink-0 tabular-nums">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 leading-none">
                {format(startDate, "MMM")}
              </span>
              <span className="text-sm font-bold text-zinc-900 leading-none mt-1">
                {format(startDate, "d")}
              </span>
            </div>

            <h3 className="text-sm font-semibold text-zinc-900 group-hover:text-indigo-700 transition-colors line-clamp-2 leading-snug min-h-[2.5rem] flex-1 min-w-0">
              {event.title}
            </h3>
          </div>

          {/* Grouped Logistics: Time & Location */}
          <div className="space-y-1.5 text-xs text-zinc-600 min-w-0">
            <div className="flex items-center gap-2 tabular-nums min-w-0">
              <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {isSameDayEvent
                  ? `${format(startDate, "h:mm a")} – ${format(endDate, "h:mm a")}`
                  : `${format(startDate, "MMM d, h:mm a")} – ${format(endDate, "MMM d")}`}
              </span>
            </div>
            <div className="flex items-center gap-2 text-zinc-500 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{event.venue?.name || event.location_name}</span>
            </div>
          </div>

          {/* Footer pinned to bottom rail */}
          <div className="mt-auto pt-3 border-t border-zinc-100 flex items-center justify-between gap-2 text-xs">
            <span className="text-[11px] text-zinc-500 truncate min-w-0">
              {getEventHostLabel(event)}
            </span>
            <span className="font-medium text-[11px] text-indigo-600 group-hover:text-indigo-700 inline-flex items-center gap-0.5 shrink-0">
              <span>Details</span>
              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}
