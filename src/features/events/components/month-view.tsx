"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
} from "date-fns";
import { toDate } from "../utils";
import { X, Calendar as CalendarIcon, Clock, MapPin } from "lucide-react";
import { CampusEvent } from "@/types/database";
import { getCategoryStyle, CategoryBadge } from "./category-badge";
import { getEventHostLabel } from "./event-origin-badge";

interface MonthViewProps {
  events: CampusEvent[];
  onSelectEvent: (event: CampusEvent) => void;
  currentDate?: Date;
  onDateChange?: (date: Date) => void;
}

function formatCompactTime(date: Date): string {
  return format(date, "h:mma").replace(":00", "").toLowerCase();
}

export function MonthView({
  events,
  onSelectEvent,
  currentDate = new Date(),
  onDateChange,
}: MonthViewProps) {
  const [internalDate, setInternalDate] = useState<Date>(currentDate);
  const [popoverDay, setPopoverDay] = useState<Date | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const popoverModalRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingFocusDateKeyRef = useRef<string | null>(null);
  const isSelectingEventRef = useRef(false);
  const triggerElementRef = useRef<HTMLElement | null>(null);
  const activeDate = currentDate || internalDate;
  const activeMonthKey = format(activeDate, "yyyy-MM");

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const handleDateChange = (newDate: Date, restoreFocus = false) => {
    if (restoreFocus && !isSameMonth(newDate, activeDate)) {
      pendingFocusDateKeyRef.current = format(newDate, "yyyy-MM-dd");
    }
    setInternalDate(newDate);
    onDateChange?.(newDate);
  };

  useEffect(() => {
    const key = pendingFocusDateKeyRef.current;
    if (!key) return;
    pendingFocusDateKeyRef.current = null;
    const cell = gridRef.current?.querySelector<HTMLElement>(`[data-date-key="${key}"]`);
    cell?.focus();
  }, [activeMonthKey]);

  const handleOpenPopover = (day: Date, e?: React.MouseEvent<HTMLElement>) => {
    isSelectingEventRef.current = false;
    triggerElementRef.current = e?.currentTarget || (document.activeElement as HTMLElement | null);
    setPopoverDay(day);
  };

  const handleSelectPopoverEvent = (ev: CampusEvent) => {
    isSelectingEventRef.current = true;
    setPopoverDay(null);
    onSelectEvent(ev);
  };

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setPopoverDay(null);
      return;
    }

    if (e.key === "Tab" && popoverModalRef.current) {
      const focusables = Array.from(
        popoverModalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );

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

  useEffect(() => {
    if (!popoverDay) return;

    const focusTimer = setTimeout(() => {
      if (popoverModalRef.current) {
        const firstFocusable = popoverModalRef.current.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        firstFocusable?.focus();
      }
    }, 50);

    return () => {
      clearTimeout(focusTimer);
      if (
        !isSelectingEventRef.current &&
        triggerElementRef.current &&
        typeof triggerElementRef.current.focus === "function"
      ) {
        triggerElementRef.current.focus();
      }
    };
  }, [popoverDay]);

  const monthStart = startOfMonth(activeDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: startDate, end: endDate });
  const weekCount = Math.ceil(days.length / 7);
  const maxDesktopChips = weekCount >= 6 ? 2 : 3;

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CampusEvent[]>();
    for (const ev of events) {
      if (!ev.start_time) continue;
      const key = format(toDate(ev.start_time), "yyyy-MM-dd");
      const list = map.get(key);
      if (list) {
        list.push(ev);
      } else {
        map.set(key, [ev]);
      }
    }
    for (const list of map.values()) {
      if (list.length > 1) {
        list.sort((a, b) => toDate(a.start_time).getTime() - toDate(b.start_time).getTime());
      }
    }
    return map;
  }, [events]);

  const getEventsForDay = useCallback(
    (day: Date) => {
      const key = format(day, "yyyy-MM-dd");
      return eventsByDay.get(key) || [];
    },
    [eventsByDay]
  );

  const popoverEvents = popoverDay ? getEventsForDay(popoverDay) : [];
  const selectedDayEvents = getEventsForDay(activeDate);

  return (
    <div className="calendar-month-root w-full h-full bg-white flex flex-col select-none min-h-0 overflow-y-auto lg:overflow-hidden">
      {/* Weekday Names Header */}
      <div
        className="grid grid-cols-7 border-b border-zinc-200/80 divide-x divide-zinc-200/60 text-center py-2 bg-white text-[11px] font-semibold uppercase tracking-wider text-zinc-500 shrink-0 sticky top-0 z-10"
      >
        <div>Sun</div>
        <div>Mon</div>
        <div>Tue</div>
        <div>Wed</div>
        <div>Thu</div>
        <div>Fri</div>
        <div>Sat</div>
      </div>

      {/* Days Grid: Compact on mobile (< lg), full-height flex-1 on desktop (lg+) */}
      <div
        ref={gridRef}
        key={activeMonthKey}
        className="calendar-month-grid grid grid-cols-7 divide-x divide-y divide-zinc-200/70 bg-white flex-1 min-h-0 overflow-hidden animate-in fade-in duration-150"
        style={{
          ["--week-rows" as string]: weekCount,
        }}
      >
        {days.map((day) => {
          const dayEvents = getEventsForDay(day);
          const isCurrentMonth = isSameMonth(day, activeDate);
          const isSelected = isSameDay(day, activeDate);
          const isCurrentDay = isToday(day);
          const isDay1 = format(day, "d") === "1";
          const dateKey = format(day, "yyyy-MM-dd");

          return (
            <div
              key={day.toISOString()}
              onClick={() => handleDateChange(day)}
              className={`min-w-0 min-h-[48px] sm:min-h-[76px] lg:min-h-0 h-full p-1 sm:p-1.5 flex flex-col transition-colors cursor-pointer group overflow-hidden ${
                !isCurrentMonth
                  ? "bg-zinc-50/80 text-zinc-400"
                  : isCurrentDay
                  ? "bg-indigo-50/25 hover:bg-indigo-50/40"
                  : "bg-white hover:bg-zinc-50/70"
              }`}
            >
              {/* Day header inside cell */}
              <div className="mb-1 flex items-center justify-center lg:justify-start shrink-0">
                <button
                  type="button"
                  data-date-key={dateKey}
                  aria-label={`${format(day, "EEEE, MMMM d, yyyy")}${dayEvents.length > 0 ? `, ${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}` : ""}`}
                  aria-current={isCurrentDay ? "date" : undefined}
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDateChange(day, true);
                  }}
                  className={`h-6 px-1.5 min-w-6 rounded-md text-xs tabular-nums flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    isCurrentDay
                      ? "bg-indigo-600 text-white font-semibold"
                      : isSelected
                      ? "bg-zinc-900 lg:bg-zinc-100 text-white lg:text-zinc-950 font-semibold lg:ring-1 lg:ring-zinc-400/70"
                      : isCurrentMonth
                      ? "font-medium text-zinc-800 group-hover:bg-zinc-100 group-hover:text-zinc-950"
                      : "font-medium text-zinc-400 group-hover:text-zinc-600"
                  }`}
                >
                  {isDay1 ? (
                    <>
                      <span className="sm:hidden">{format(day, "d")}</span>
                      <span className="hidden sm:inline">{format(day, "MMM d")}</span>
                    </>
                  ) : (
                    format(day, "d")
                  )}
                </button>
              </div>

              {/* Event Chips inside Day Cell */}
              <div className="flex-1 min-h-0 overflow-hidden">
                {/* Desktop (lg+): Soft category-tinted pills matching Week view (no side stripe) */}
                <div className="hidden lg:flex lg:flex-col gap-1">
                  {dayEvents.slice(0, maxDesktopChips).map((ev) => {
                    const startDate = toDate(ev.start_time);
                    const endDate = ev.end_time ? toDate(ev.end_time) : startDate;
                    const isPast = nowMs !== null && endDate.getTime() < nowMs;
                    const fullStartTime = format(startDate, "h:mm a");
                    const compactTime = formatCompactTime(startDate);
                    const catStyle = getCategoryStyle(ev.category);

                    const pillClass = isPast
                      ? "bg-zinc-100/75 border-zinc-200/70 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
                      : `${catStyle.bg} ${catStyle.border} text-zinc-900 hover:brightness-[0.97]`;
                    const dotClass = isPast ? "bg-zinc-400" : catStyle.dot;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className={`w-full h-6 text-left px-1.5 rounded-md border text-xs flex items-center gap-1.5 transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${pillClass}`}
                        title={`${ev.title} · ${fullStartTime} · ${ev.venue?.name || ev.location_name}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                        />
                        <span className="font-medium truncate flex-1 min-w-0 leading-none">
                          {ev.title}
                        </span>
                        <span
                          className={`text-[11px] font-normal tabular-nums shrink-0 leading-none ${
                            isPast ? "text-zinc-400" : "text-zinc-500"
                          }`}
                        >
                          {compactTime}
                        </span>
                      </button>
                    );
                  })}

                  {dayEvents.length > maxDesktopChips && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPopover(day, e);
                      }}
                      className="h-5 text-[11px] text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 px-1.5 rounded-md font-medium text-left transition-colors cursor-pointer block w-full truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      +{dayEvents.length - maxDesktopChips} more
                    </button>
                  )}
                </div>

                {/* Tablet (sm to lg): Soft category-tinted pills maximizing title visibility */}
                <div className="hidden sm:flex sm:flex-col lg:hidden gap-1">
                  {dayEvents.slice(0, 2).map((ev) => {
                    const startDate = toDate(ev.start_time);
                    const endDate = ev.end_time ? toDate(ev.end_time) : startDate;
                    const isPast = nowMs !== null && endDate.getTime() < nowMs;
                    const catStyle = getCategoryStyle(ev.category);

                    const pillClass = isPast
                      ? "bg-zinc-100/75 border-zinc-200/70 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"
                      : `${catStyle.bg} ${catStyle.border} text-zinc-900 hover:brightness-[0.97]`;
                    const dotClass = isPast ? "bg-zinc-400" : catStyle.dot;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className={`w-full h-5 text-left px-1.5 rounded border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${pillClass}`}
                        title={`${ev.title} (${ev.venue?.name || ev.location_name})`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                        />
                        <span className="truncate leading-none">{ev.title}</span>
                      </button>
                    );
                  })}

                  {dayEvents.length > 2 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPopover(day, e);
                      }}
                      className="text-[11px] text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded px-1 font-medium text-left truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      +{dayEvents.length - 2} more
                    </button>
                  )}
                </div>

                {/* Mobile (< sm): Category Dot Indicators */}
                <div className="sm:hidden flex items-center justify-center gap-1 mt-0.5 flex-wrap px-0.5">
                  {dayEvents.slice(0, 3).map((ev) => {
                    const catStyle = getCategoryStyle(ev.category);
                    return (
                      <span
                        key={ev.id}
                        className={`w-1.5 h-1.5 rounded-full ${catStyle.dot}`}
                        aria-hidden="true"
                      />
                    );
                  })}
                  {dayEvents.length > 3 && (
                    <span className="text-[10px] font-semibold text-zinc-500 leading-none tabular-nums">
                      +{dayEvents.length - 3}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Day Agenda (Visible on Mobile & Tablet: lg:hidden) */}
      <div className="lg:hidden border-t border-zinc-200/80 bg-white">
        <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50/70 border-b border-zinc-200/70">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarIcon className="w-3.5 h-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-zinc-900 truncate">
              {format(activeDate, "EEEE, MMM d, yyyy")}
            </h3>
          </div>
          <span className="text-[11px] font-medium text-zinc-500 tabular-nums shrink-0">
            {selectedDayEvents.length} {selectedDayEvents.length === 1 ? "event" : "events"}
          </span>
        </div>

        {selectedDayEvents.length === 0 ? (
          <div className="py-8 px-4 text-center text-zinc-500">
            <p className="text-xs font-medium text-zinc-600">No events scheduled on this day</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              <span className="sm:hidden">Select another date with colored dots above</span>
              <span className="hidden sm:inline">Select another date above to view its events</span>
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70">
            {selectedDayEvents.map((ev) => {
              const startTime = format(toDate(ev.start_time), "h:mm a");
              const endTime = format(toDate(ev.end_time), "h:mm a");
              const catStyle = getCategoryStyle(ev.category);

              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="w-full text-left px-4 py-3 bg-white hover:bg-zinc-50/80 active:bg-zinc-100/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-50"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h4 className="text-[13px] font-semibold text-zinc-900 leading-snug min-w-0">
                      {ev.title}
                    </h4>
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full ${catStyle.dot} shrink-0`}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 min-w-0">
                    <Clock className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums shrink-0">{startTime} – {endTime}</span>
                    <span className="text-zinc-300" aria-hidden="true">·</span>
                    <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Popover for Day Overflow (+N more) */}
      {popoverDay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Events for ${format(popoverDay, "MMMM d, yyyy")}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/45 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setPopoverDay(null)}
          onKeyDown={handleDialogKeyDown}
        >
          <div
            ref={popoverModalRef}
            className="relative w-full max-w-md rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-2xl z-10 max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-150 overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 mb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarIcon className="w-4 h-4 text-zinc-700 shrink-0" aria-hidden="true" />
                <h3 className="font-semibold text-sm text-zinc-900 truncate">
                  {format(popoverDay, "EEEE, MMMM d, yyyy")}
                </h3>
                <span className="text-[11px] font-medium text-zinc-500 tabular-nums shrink-0">
                  ({popoverEvents.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPopoverDay(null)}
                aria-label="Close overflow events dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0 overscroll-contain">
              {popoverEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => handleSelectPopoverEvent(ev)}
                  className="w-full text-left p-3 rounded-xl border border-zinc-200/80 hover:border-zinc-300 hover:bg-zinc-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 transition-colors cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h4 className="font-semibold text-xs text-zinc-900 group-hover:text-indigo-600 transition-colors line-clamp-2 min-w-0">
                      {ev.title}
                    </h4>
                    <span className="text-[11px] text-zinc-600 font-medium tabular-nums flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                      {format(toDate(ev.start_time), "h:mm a")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <div className="text-[11px] text-zinc-500 flex items-center gap-1 min-w-0 truncate">
                      <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className="text-zinc-600 truncate">{getEventHostLabel(ev)}</span>
                    </div>
                    <CategoryBadge category={ev.category} size="sm" showDot className="shrink-0" />
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-zinc-100 mt-3 text-right shrink-0">
              <button
                type="button"
                onClick={() => setPopoverDay(null)}
                className="h-8 px-3.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer transition-colors shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
