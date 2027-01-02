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
import { CATEGORY_STYLES, CategoryBadge } from "./category-badge";
import { getEventHostLabel } from "./event-origin-badge";

interface MonthViewProps {
  events: CampusEvent[];
  onSelectEvent: (event: CampusEvent) => void;
  currentDate?: Date;
  onDateChange?: (date: Date) => void;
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
    <div className="w-full h-full bg-white flex flex-col select-none min-h-0 overflow-y-auto lg:overflow-hidden">
      {/* Weekday Names Header */}
      <div className="grid grid-cols-7 border-b border-zinc-200/70 divide-x divide-zinc-200/70 text-center py-2 bg-white text-xs font-medium uppercase tracking-wider text-zinc-500 shrink-0 sticky top-0 z-10">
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

          return (
            <div
              key={day.toISOString()}
              data-date-key={format(day, "yyyy-MM-dd")}
              role="button"
              tabIndex={0}
              onClick={() => handleDateChange(day)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleDateChange(day, true);
                }
              }}
              className={`min-h-[46px] sm:min-h-[64px] lg:min-h-0 h-full p-1 sm:p-1.5 flex flex-col transition-colors cursor-pointer group focus:outline-none focus:bg-zinc-50/80 overflow-hidden ${
                !isCurrentMonth ? "bg-zinc-50/90 text-zinc-400" : "hover:bg-zinc-50/70"
              }`}
            >
              {/* Day header inside cell */}
              <div className="text-center mb-1 flex items-center justify-center">
                {isSelected ? (
                  <span className="h-6 px-1.5 min-w-6 rounded-md bg-indigo-600 text-white font-semibold text-xs tabular-nums flex items-center justify-center shadow-2xs whitespace-nowrap">
                    {isDay1 ? (
                      <>
                        <span className="sm:hidden">{format(day, "d")}</span>
                        <span className="hidden sm:inline">{format(day, "MMM d")}</span>
                      </>
                    ) : (
                      format(day, "d")
                    )}
                  </span>
                ) : isCurrentDay ? (
                  <span className="h-6 px-1.5 min-w-6 rounded-md bg-indigo-50 text-indigo-700 font-semibold text-xs tabular-nums flex items-center justify-center border border-indigo-200/90 whitespace-nowrap">
                    {isDay1 ? (
                      <>
                        <span className="sm:hidden">{format(day, "d")}</span>
                        <span className="hidden sm:inline">{format(day, "MMM d")}</span>
                      </>
                    ) : (
                      format(day, "d")
                    )}
                  </span>
                ) : (
                  <span
                    className={`h-6 px-1.5 min-w-6 text-xs font-medium tabular-nums rounded-md flex items-center justify-center whitespace-nowrap ${
                      isCurrentMonth
                        ? "text-zinc-700 group-hover:text-indigo-600"
                        : "text-zinc-400"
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
                  </span>
                )}
              </div>

              {/* Event Chips inside Day Cell */}
              <div className="flex-1 overflow-hidden mt-0.5">
                {/* Desktop (lg+): Compact hairline pills with category dot, time & title */}
                <div className="hidden lg:block space-y-1">
                  {dayEvents.slice(0, 3).map((ev) => {
                    const startDate = toDate(ev.start_time);
                    const endDate = ev.end_time ? toDate(ev.end_time) : startDate;
                    const isPast = nowMs !== null && endDate.getTime() < nowMs;
                    const startTime = format(startDate, "h:mm a");
                    const catStyle = CATEGORY_STYLES[ev.category] || {
                      bg: "bg-indigo-50/80",
                      text: "text-indigo-700",
                      border: "border-indigo-100",
                      dot: "bg-indigo-500",
                    };

                    const pillClass = isPast
                      ? "bg-zinc-100/80 text-zinc-500 border-zinc-200/80 hover:bg-zinc-100 hover:text-zinc-700"
                      : `${catStyle.bg} ${catStyle.text} ${catStyle.border} hover:brightness-95`;
                    const dotClass = isPast ? "bg-zinc-400" : catStyle.dot;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className={`w-full text-left px-2 py-1 rounded-md text-xs font-medium flex items-start gap-1.5 transition-colors border cursor-pointer ${pillClass}`}
                        title={`${startTime} ${ev.title} (${ev.venue?.name || ev.location_name})`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${dotClass} shrink-0 mt-1.5`} />
                        <span className="line-clamp-2 leading-snug">
                          <span className="tabular-nums font-normal mr-1">{startTime}</span>
                          {ev.title}
                        </span>
                      </button>
                    );
                  })}

                  {dayEvents.length > 3 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPopover(day, e);
                      }}
                      className="text-xs text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 px-1.5 py-0.5 rounded-md font-medium text-left transition-colors cursor-pointer block w-full truncate"
                    >
                      +{dayEvents.length - 3} more
                    </button>
                  )}
                </div>

                {/* Tablet (sm to lg): Compact pills maximizing title visibility */}
                <div className="hidden sm:block lg:hidden space-y-1">
                  {dayEvents.slice(0, 2).map((ev) => {
                    const startDate = toDate(ev.start_time);
                    const endDate = ev.end_time ? toDate(ev.end_time) : startDate;
                    const isPast = nowMs !== null && endDate.getTime() < nowMs;
                    const catStyle = CATEGORY_STYLES[ev.category] || {
                      bg: "bg-indigo-50/80",
                      text: "text-indigo-700",
                      border: "border-indigo-100",
                      dot: "bg-indigo-500",
                    };

                    const pillClass = isPast
                      ? "bg-zinc-100/80 text-zinc-500 border-zinc-200/80 hover:bg-zinc-100 hover:text-zinc-700"
                      : `${catStyle.bg} ${catStyle.text} ${catStyle.border} hover:opacity-90`;
                    const dotClass = isPast ? "bg-zinc-400" : catStyle.dot;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate block transition-colors border cursor-pointer ${pillClass}`}
                        title={`${ev.title} (${ev.venue?.name || ev.location_name})`}
                      >
                        <span className={`inline-block w-1.5 h-1.5 rounded-full ${dotClass} mr-1`} />
                        <span>{ev.title}</span>
                      </button>
                    );
                  })}

                  {dayEvents.length > 2 && (
                    <span className="text-[9px] text-indigo-600 font-bold block text-center truncate">
                      +{dayEvents.length - 2} more
                    </span>
                  )}
                </div>

                {/* Mobile (< sm): Category Dot Indicators */}
                <div className="sm:hidden flex items-center justify-center gap-1 mt-0.5 flex-wrap px-0.5">
                  {dayEvents.slice(0, 3).map((ev) => {
                    const catStyle = CATEGORY_STYLES[ev.category];
                    const dotBg = catStyle?.dot || "bg-indigo-500";
                    return (
                      <span
                        key={ev.id}
                        className={`w-1.5 h-1.5 rounded-full ${dotBg}`}
                        aria-hidden="true"
                      />
                    );
                  })}
                  {dayEvents.length > 3 && (
                    <span className="text-[9px] font-bold text-zinc-500 leading-none">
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
      <div className="lg:hidden border-t border-zinc-200/70 bg-white">
        <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50/70 border-b border-zinc-200/70">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-3.5 h-3.5 text-zinc-600" />
            <h3 className="text-xs font-semibold text-zinc-900">
              {format(activeDate, "EEEE, MMM d, yyyy")}
            </h3>
          </div>
          <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
            {selectedDayEvents.length} {selectedDayEvents.length === 1 ? "event" : "events"}
          </span>
        </div>

        {selectedDayEvents.length === 0 ? (
          <div className="py-8 px-4 text-center text-zinc-500">
            <p className="text-xs font-medium text-zinc-600">No events scheduled on this day</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Tap another date with colored dots above</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70">
            {selectedDayEvents.map((ev) => {
              const startTime = format(toDate(ev.start_time), "h:mm a");
              const endTime = format(toDate(ev.end_time), "h:mm a");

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
                  className="px-4 py-3 bg-white hover:bg-zinc-50/80 active:bg-slate-100/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <CategoryBadge category={ev.category} size="sm" showDot />
                    <span className="text-[11px] font-medium text-zinc-600 tabular-nums flex items-center gap-1">
                      <Clock className="w-3 h-3 text-zinc-400" />
                      {startTime} – {endTime}
                    </span>
                  </div>
                  <h4 className="text-[13px] font-semibold text-zinc-900 mb-1 leading-snug">
                    {ev.title}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <MapPin className="w-3 h-3 text-zinc-400 shrink-0" />
                    <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                    <span className="text-zinc-300">•</span>
                    <span className="text-zinc-600 font-medium truncate">{getEventHostLabel(ev)}</span>
                  </div>
                </div>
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
            className="relative w-full max-w-md rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-2xl z-10 max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 mb-3 shrink-0">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-zinc-700" />
                <h3 className="font-semibold text-sm text-zinc-900">
                  {format(popoverDay, "EEEE, MMMM d, yyyy")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPopoverDay(null)}
                aria-label="Close overflow events dialog"
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
              {popoverEvents.map((ev) => (
                <div
                  key={ev.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectPopoverEvent(ev)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectPopoverEvent(ev);
                    }
                  }}
                  className="p-3 rounded-xl border border-zinc-200/80 hover:border-zinc-300 hover:bg-zinc-50/80 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="flex items-center justify-between mb-1">
                    <CategoryBadge category={ev.category} size="sm" showDot />
                    <span className="text-xs text-zinc-500 font-medium flex items-center gap-1">
                      <Clock className="w-3 h-3 text-zinc-400" />
                      {format(toDate(ev.start_time), "h:mm a")}
                    </span>
                  </div>
                  <h4 className="font-semibold text-xs text-zinc-900 group-hover:text-indigo-600 transition-colors line-clamp-1">
                    {ev.title}
                  </h4>
                  <div className="text-[11px] text-zinc-500 mt-1 flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-zinc-400 shrink-0" />
                    <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                    <span className="text-zinc-300">•</span>
                    <span className="text-zinc-600 font-medium truncate">{getEventHostLabel(ev)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-zinc-100 mt-3 text-right shrink-0">
              <button
                type="button"
                onClick={() => setPopoverDay(null)}
                className="px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer transition-colors shadow-2xs"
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
