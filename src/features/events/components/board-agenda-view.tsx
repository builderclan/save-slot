"use client";

import { useState, useMemo } from "react";
import { format, parseISO, isSameDay } from "date-fns";
import {
  LayoutGrid,
  List as ListIcon,
  MapPin,
  Clock,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import { CampusEvent } from "@/types/database";
import { EventCard } from "./event-card";
import { CategoryBadge, CATEGORY_STYLES } from "./category-badge";
import { EventOriginBadge, getEventHostLabel } from "./event-origin-badge";

type BoardDensity = "cards" | "list";

interface BoardAgendaViewProps {
  events: CampusEvent[];
  onSelectEvent: (event: CampusEvent) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

function toDate(val: string | Date): Date {
  return typeof val === "string" ? parseISO(val) : new Date(val);
}

export function BoardAgendaView({
  events,
  onSelectEvent,
  hasActiveFilters,
  onResetFilters,
}: BoardAgendaViewProps) {
  const [density, setDensity] = useState<BoardDensity>("cards");

  const groupedByDate = useMemo(() => {
    const groups: Array<{ dateKey: string; date: Date; items: CampusEvent[] }> = [];
    const byKey = new Map<string, { dateKey: string; date: Date; items: CampusEvent[] }>();

    for (const ev of events) {
      if (!ev.start_time) continue;
      const d = toDate(ev.start_time);
      const key = format(d, "yyyy-MM-dd");
      let group = byKey.get(key);
      if (!group) {
        group = { dateKey: key, date: d, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(ev);
    }
    return groups;
  }, [events]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white overflow-hidden">
      {/* Sticky Board Sub-Header Toolbar */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-zinc-200/70 bg-white flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-zinc-600 tabular-nums truncate"
          >
            {events.length} {events.length === 1 ? "event" : "events"}
            {hasActiveFilters ? " matching filters" : ""}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200/90 bg-zinc-50 hover:bg-zinc-100 text-[11px] font-medium text-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3 text-zinc-500" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Cards | List Density Toggle */}
        <div
          role="group"
          aria-label="Board layout density"
          className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100/90 border border-zinc-200/80 text-xs shrink-0"
        >
          <button
            type="button"
            onClick={() => setDensity("cards")}
            aria-pressed={density === "cards"}
            className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              density === "cards"
                ? "bg-white text-zinc-900 font-semibold shadow-2xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setDensity("list")}
            aria-pressed={density === "list"}
            className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              density === "list"
                ? "bg-white text-zinc-900 font-semibold shadow-2xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <ListIcon className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {density === "cards" ? (
          <div className="p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
              {events.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  onSelect={onSelectEvent}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70">
            {groupedByDate.map((group) => (
              <div key={group.dateKey}>
                <div className="px-4 sm:px-6 py-2 bg-zinc-50/70 border-b border-zinc-200/70 sticky top-0 z-10 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    {format(group.date, "EEEE, MMM d, yyyy")}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                    {group.items.length} {group.items.length === 1 ? "event" : "events"}
                  </span>
                </div>

                <div className="divide-y divide-zinc-200/70 bg-white">
                  {group.items.map((ev) => {
                    const startDate = toDate(ev.start_time);
                    const endDate = toDate(ev.end_time);
                    const sameDay = isSameDay(startDate, endDate);
                    const timeRange = sameDay
                      ? `${format(startDate, "h:mm a")} – ${format(endDate, "h:mm a")}`
                      : `${format(startDate, "MMM d, h:mm a")} – ${format(endDate, "MMM d, h:mm a")}`;
                    const catStyle = CATEGORY_STYLES[ev.category] || {
                      dot: "bg-indigo-500",
                    };

                    return (
                      <div
                        key={ev.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectEvent(ev)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectEvent(ev);
                          }
                        }}
                        className="px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4 hover:bg-zinc-50/80 active:bg-slate-100/70 transition-colors cursor-pointer group focus:outline-none focus:bg-zinc-50"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums shrink-0 sm:w-40">
                            <span className={`w-2 h-2 rounded-full ${catStyle.dot} shrink-0`} />
                            <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate">{timeRange}</span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <h3 className="text-[13px] sm:text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors truncate">
                              {ev.title}
                            </h3>
                            <p className="text-xs text-zinc-500 truncate mt-0.5">
                              {getEventHostLabel(ev)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0">
                          <div className="flex items-center gap-1.5 text-xs text-zinc-600 min-w-0 max-w-[180px]">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <EventOriginBadge event={ev} />
                            <CategoryBadge category={ev.category} size="sm" showDot />
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-zinc-300 group-hover:text-indigo-500 transition-colors hidden sm:block shrink-0" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
