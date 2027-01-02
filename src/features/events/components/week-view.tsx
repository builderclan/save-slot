"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  format,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameDay,
  isToday,
  startOfDay,
  endOfDay,
} from "date-fns";
import { toDate } from "../utils";
import { MapPin, Clock, Calendar as CalendarIcon } from "lucide-react";
import { CampusEvent } from "@/types/database";
import { getCategoryStyle } from "./category-badge";
import { getEventHostLabel } from "./event-origin-badge";

const DEFAULT_START_HOUR = 7;
const DEFAULT_END_HOUR = 22;
const HOUR_HEIGHT = 56; // 8pt grid: 7 * 8px per hour
const MIN_EVENT_HEIGHT = 28; // Fitts's Law minimum interactive target

export interface PositionedWeekEvent {
  event: CampusEvent;
  startMinutes: number; // minutes from midnight (clamped to day)
  endMinutes: number; // minutes from midnight (clamped to day)
  displayStart: Date;
  displayEnd: Date;
  column: number;
  totalColumns: number;
}

interface RawTimedEvent {
  event: CampusEvent;
  startMinutes: number;
  endMinutes: number;
  displayStart: Date;
  displayEnd: Date;
}

/**
 * Deterministic overlap packing for a single day column.
 * Partitions overlapping events into clusters and assigns each event
 * the lowest available column so concurrent events sit side-by-side.
 */
export function layoutDayEvents(items: RawTimedEvent[]): PositionedWeekEvent[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
    return b.endMinutes - a.endMinutes;
  });

  const results: PositionedWeekEvent[] = [];
  let cluster: RawTimedEvent[] = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;

    const columnEndTimes: number[] = [];
    const assignments: Array<{ item: RawTimedEvent; column: number }> = [];

    for (const item of cluster) {
      let colIndex = columnEndTimes.findIndex((endMin) => endMin <= item.startMinutes);
      if (colIndex === -1) {
        colIndex = columnEndTimes.length;
        columnEndTimes.push(item.endMinutes);
      } else {
        columnEndTimes[colIndex] = item.endMinutes;
      }
      assignments.push({ item, column: colIndex });
    }

    const totalColumns = columnEndTimes.length;
    for (const { item, column } of assignments) {
      results.push({
        ...item,
        column,
        totalColumns,
      });
    }

    cluster = [];
    clusterEnd = -1;
  };

  for (const item of sorted) {
    // Treat very short events with a minimum collision window matching visual height
    const visualEnd = Math.max(item.endMinutes, item.startMinutes + 30);
    if (cluster.length === 0 || item.startMinutes < clusterEnd) {
      cluster.push({ ...item, endMinutes: visualEnd });
      clusterEnd = Math.max(clusterEnd, visualEnd);
    } else {
      flushCluster();
      cluster.push({ ...item, endMinutes: visualEnd });
      clusterEnd = visualEnd;
    }
  }
  flushCluster();

  return results;
}

function formatHourLabel(hour: number): string {
  if (hour === 0 || hour === 24) return "12 AM";
  if (hour === 12) return "12 PM";
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}

function formatCompactTimeRange(start: Date, end: Date): string {
  const s = format(start, "h:mma").replace(":00", "").toLowerCase();
  const e = format(end, "h:mma").replace(":00", "").toLowerCase();
  return `${s} – ${e}`;
}

interface WeekViewProps {
  events: CampusEvent[];
  onSelectEvent: (event: CampusEvent) => void;
  currentDate?: Date;
  onDateChange?: (date: Date) => void;
}

export function WeekView({
  events,
  onSelectEvent,
  currentDate,
  onDateChange,
}: WeekViewProps) {
  const [internalDate, setInternalDate] = useState<Date>(() => currentDate ?? new Date());
  const [nowMs, setNowMs] = useState<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const activeDate = currentDate ?? internalDate;

  // Hydration-safe live current-time clock (updates every 60s)
  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const weekStart = useMemo(() => startOfWeek(activeDate), [activeDate]);
  const weekEnd = useMemo(() => endOfWeek(activeDate), [activeDate]);
  const weekKey = format(weekStart, "yyyy-MM-dd");
  const days = useMemo(
    () => eachDayOfInterval({ start: weekStart, end: weekEnd }),
    [weekStart, weekEnd]
  );

  // Build per-day timed event lists (including multi-day event clamping)
  const { rawByDay, startHour, endHour, earliestEventHour } = useMemo(() => {
    const map = new Map<string, RawTimedEvent[]>();
    for (const day of days) {
      map.set(format(day, "yyyy-MM-dd"), []);
    }

    let minHour = DEFAULT_START_HOUR;
    let maxHour = DEFAULT_END_HOUR;
    let earliest: number | null = null;

    for (const ev of events) {
      if (!ev.start_time) continue;
      const evStart = toDate(ev.start_time);
      const evEnd = ev.end_time ? toDate(ev.end_time) : new Date(evStart.getTime() + 60 * 60_000);

      for (const day of days) {
        const dayStart = startOfDay(day);
        const dayEnd = endOfDay(day);
        if (evEnd <= dayStart || evStart >= dayEnd) continue;

        const clampedStart = evStart < dayStart ? dayStart : evStart;
        const clampedEnd = evEnd > dayEnd ? dayEnd : evEnd;
        const startMin = clampedStart.getHours() * 60 + clampedStart.getMinutes();
        const isClampedEndOfDay = evEnd > dayEnd;
        const endMin = isClampedEndOfDay
          ? 24 * 60
          : Math.max(startMin + 15, clampedEnd.getHours() * 60 + clampedEnd.getMinutes());

        const hStart = Math.floor(startMin / 60);
        const hEnd = Math.ceil(endMin / 60);
        if (hStart < minHour) minHour = Math.max(0, hStart);
        if (hEnd > maxHour) maxHour = Math.min(24, hEnd);
        if (earliest === null || hStart < earliest) earliest = hStart;

        const key = format(day, "yyyy-MM-dd");
        map.get(key)?.push({
          event: ev,
          startMinutes: startMin,
          endMinutes: endMin,
          displayStart: evStart,
          displayEnd: evEnd,
        });
      }
    }

    return {
      rawByDay: map,
      startHour: minHour,
      endHour: Math.max(minHour + 1, maxHour),
      earliestEventHour: earliest,
    };
  }, [events, days]);

  const positionedByDay = useMemo(() => {
    const map = new Map<string, PositionedWeekEvent[]>();
    for (const [key, list] of rawByDay.entries()) {
      map.set(key, layoutDayEvents(list));
    }
    return map;
  }, [rawByDay]);

  const getEventsForDay = useCallback(
    (day: Date) => positionedByDay.get(format(day, "yyyy-MM-dd")) || [],
    [positionedByDay]
  );

  // Scroll smoothly to just above earliest event (or 8 AM) when switching weeks
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const targetHour =
      earliestEventHour !== null
        ? Math.max(startHour, Math.min(earliestEventHour - 1, 13))
        : Math.max(startHour, 8);
    const offset = (targetHour - startHour) * HOUR_HEIGHT;
    // Leave 12px breathing room so the top visible hour label isn't clipped by the sticky header
    el.scrollTop = offset > 0 ? Math.max(0, offset - 12) : 0;
  }, [weekKey, startHour, earliestEventHour]);

  const hours = useMemo(
    () => Array.from({ length: endHour - startHour }, (_, idx) => startHour + idx),
    [startHour, endHour]
  );

  const gridHeight = hours.length * HOUR_HEIGHT;
  const nowMinutes = useMemo(() => {
    if (nowMs === null) return null;
    const now = new Date(nowMs);
    return now.getHours() * 60 + now.getMinutes();
  }, [nowMs]);

  const showNowLine =
    nowMinutes !== null &&
    nowMinutes >= startHour * 60 &&
    nowMinutes <= endHour * 60;
  const nowTopPx =
    nowMinutes !== null ? ((nowMinutes - startHour * 60) / 60) * HOUR_HEIGHT : 0;

  const handleSelectDay = (day: Date) => {
    setInternalDate(day);
    onDateChange?.(day);
  };

  // Events for active mobile day (sorted chronologically)
  const mobileDayEvents = getEventsForDay(activeDate);

  return (
    <div className="w-full h-full flex-1 flex flex-col min-h-0 bg-white select-none">
      {/* ============================================================== */}
      {/* MOBILE-ONLY VIEW (< md): Interactive Day Picker + Daily Stream */}
      {/* ============================================================== */}
      <div className="md:hidden flex flex-col bg-white">
        {/* Horizontal Week Day Selector Pill Bar */}
        <div className="p-3 bg-zinc-50/70 border-b border-zinc-200/80">
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const dayEvents = getEventsForDay(day);
              const isSelected = isSameDay(day, activeDate);
              const isCurrentDay = isToday(day);

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  aria-pressed={isSelected}
                  aria-current={isCurrentDay ? "date" : undefined}
                  aria-label={`${format(day, "EEEE, MMMM d")}${dayEvents.length > 0 ? `, ${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}` : ""}`}
                  onClick={() => handleSelectDay(day)}
                  className={`flex flex-col items-center py-2 px-1 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    isSelected
                      ? "bg-zinc-900 text-white"
                      : isCurrentDay
                      ? "bg-indigo-50/80 border border-indigo-200 text-indigo-700 font-semibold"
                      : "bg-white border border-zinc-200/80 text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      isSelected ? "text-zinc-200" : isCurrentDay ? "text-indigo-600" : "text-zinc-500"
                    }`}
                  >
                    {format(day, "EEE")}
                  </span>
                  <span className="text-xs font-bold my-0.5 tabular-nums">
                    {format(day, "d")}
                  </span>
                  <div className="h-1.5 flex items-center justify-center gap-0.5">
                    {dayEvents.slice(0, 3).map(({ event: ev }) => {
                      const catStyle = getCategoryStyle(ev.category);
                      return (
                        <span
                          key={ev.id}
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? "bg-white" : catStyle.dot
                          }`}
                        />
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda Header */}
        <div className="px-4 py-2.5 bg-white border-b border-zinc-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarIcon className="w-3.5 h-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-zinc-900 truncate">
              {format(activeDate, "EEEE, MMMM d, yyyy")}
            </h3>
          </div>
          <span className="text-[11px] font-medium text-zinc-500 tabular-nums shrink-0">
            {mobileDayEvents.length} {mobileDayEvents.length === 1 ? "event" : "events"}
          </span>
        </div>

        {/* Selected Day Event List */}
        <div className="bg-white">
          {mobileDayEvents.length === 0 ? (
            <div className="py-12 px-4 text-center text-zinc-500">
              <CalendarIcon className="w-6 h-6 text-zinc-300 mx-auto mb-2" aria-hidden="true" />
              <p className="text-xs font-medium text-zinc-600">No events on this day</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Select another day above to see scheduled activities.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/70">
              {mobileDayEvents.map(({ event: ev, displayStart, displayEnd }) => {
                const startStr = format(displayStart, "h:mm a");
                const endStr = format(displayEnd, "h:mm a");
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
                      <span className="tabular-nums shrink-0">{startStr} – {endStr}</span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                      <span className="text-zinc-300 hidden sm:inline" aria-hidden="true">·</span>
                      <span className="text-zinc-600 truncate hidden sm:inline">{getEventHostLabel(ev)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* DESKTOP & TABLET VIEW (>= md): Time-Based 7-Column Grid        */}
      {/* ============================================================== */}
      <div
        ref={scrollContainerRef}
        key={weekKey}
        className="hidden md:block md:flex-1 md:min-h-0 overflow-y-auto bg-white"
      >
        {/* Pinned Header Row (inside same scroll container so column dividers align pixel-for-pixel with body) */}
        <div
          className="sticky top-0 z-30 grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] bg-white border-b border-zinc-200/80"
        >
          <div className="border-r border-zinc-200/70 flex items-end justify-end pr-2 pb-1.5">
            <span className="text-[10px] font-medium text-zinc-400 uppercase tracking-wider">
              Time
            </span>
          </div>

          {days.map((day) => {
            const currentDay = isToday(day);
            const selectedDay = isSameDay(day, activeDate);
            const dayEvents = getEventsForDay(day);

            return (
              <button
                key={day.toISOString()}
                type="button"
                aria-current={currentDay ? "date" : undefined}
                onClick={() => handleSelectDay(day)}
                className={`min-w-0 py-2 px-1.5 text-center border-r last:border-r-0 border-zinc-200/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/40 ${
                  currentDay ? "bg-indigo-50/40" : "bg-white hover:bg-zinc-50/70"
                }`}
              >
                <div
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    currentDay ? "text-indigo-600" : "text-zinc-500"
                  }`}
                >
                  {format(day, "EEE")}
                </div>
                <div className="mt-1 flex items-center justify-center">
                  <span
                    className={`text-xs font-semibold h-6 min-w-6 px-1.5 flex items-center justify-center rounded-md tabular-nums ${
                      currentDay
                        ? "bg-indigo-600 text-white"
                        : selectedDay
                        ? "bg-zinc-100 text-zinc-950 ring-1 ring-zinc-400/70"
                        : "text-zinc-800"
                    }`}
                  >
                    {format(day, "d")}
                  </span>
                </div>
                <div className="mt-0.5 h-3.5 text-[10px] font-medium text-zinc-500 tabular-nums">
                  {dayEvents.length > 0
                    ? `${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}`
                    : ""}
                </div>
              </button>
            );
          })}
        </div>

        {/* Time Grid Body */}
        <div
          className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] relative animate-in fade-in duration-150"
          style={{ height: `${gridHeight + 16}px` }}
        >
            {/* Left Hour Axis */}
            <div className="relative border-r border-zinc-200/70 bg-white select-none">
              {hours.map((hour, idx) => (
                <div
                  key={hour}
                  className="absolute right-2 text-[10px] font-medium text-zinc-500 tabular-nums leading-none"
                  style={{
                    top: `${idx * HOUR_HEIGHT}px`,
                    transform: idx === 0 ? "translateY(4px)" : "translateY(-50%)",
                  }}
                >
                  {formatHourLabel(hour)}
                </div>
              ))}
            </div>

            {/* 7 Day Columns */}
            {days.map((day) => {
              const dayEvents = getEventsForDay(day);
              const currentDay = isToday(day);

              return (
                <div
                  key={day.toISOString()}
                  className={`relative min-w-0 border-r last:border-r-0 border-zinc-200/70 ${
                    currentDay ? "bg-indigo-50/15" : "bg-white"
                  }`}
                >
                  {/* Hour & Half-Hour Grid Rules */}
                  {hours.map((hour, idx) => (
                    <div
                      key={hour}
                      aria-hidden="true"
                      className={`absolute left-0 right-0 pointer-events-none ${
                        idx === 0 ? "" : "border-t border-zinc-200/70"
                      }`}
                      style={{
                        top: `${idx * HOUR_HEIGHT}px`,
                        height: `${HOUR_HEIGHT}px`,
                      }}
                    >
                      <div className="absolute left-0 right-0 top-1/2 border-t border-zinc-100/90" />
                    </div>
                  ))}

                  {/* Current-Time Indicator (Today Column) */}
                  {currentDay && showNowLine && (
                    <div
                      aria-hidden="true"
                      className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                      style={{ top: `${nowTopPx}px`, transform: "translateY(-50%)" }}
                    >
                      <span className="w-2 h-2 -ml-1 rounded-full bg-indigo-600 shrink-0" />
                      <span className="flex-1 h-[2px] bg-indigo-600" />
                    </div>
                  )}

                  {/* Positioned Event Blocks */}
                  {dayEvents.map((item) => {
                    const { event: ev, startMinutes, endMinutes, displayStart, displayEnd, column, totalColumns } = item;
                    const clampedStartMin = Math.max(startHour * 60, startMinutes);
                    const clampedEndMin = Math.min(endHour * 60, endMinutes);
                    const topPx = ((clampedStartMin - startHour * 60) / 60) * HOUR_HEIGHT;
                    const rawHeight = ((clampedEndMin - clampedStartMin) / 60) * HOUR_HEIGHT;
                    const heightPx = Math.max(MIN_EVENT_HEIGHT, rawHeight - 2);

                    const widthPct = 100 / totalColumns;
                    const leftPct = column * widthPct;

                    const isPast = nowMs !== null && displayEnd.getTime() < nowMs;
                    const catStyle = getCategoryStyle(ev.category);
                    const cardClass = isPast
                      ? "bg-zinc-50/90 border-zinc-200/80 hover:bg-zinc-100/90 text-zinc-500"
                      : `${catStyle.bg} ${catStyle.border} hover:brightness-[0.97] text-zinc-900`;
                    const dotClass = isPast ? "bg-zinc-300" : catStyle.dot;

                    const timeRange = formatCompactTimeRange(displayStart, displayEnd);
                    const isCompact = heightPx < 48;
                    const isTall = heightPx >= 72;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        aria-label={`${ev.title}, ${timeRange}, ${ev.venue?.name || ev.location_name}`}
                        title={`${ev.title} · ${format(displayStart, "h:mm a")} – ${format(displayEnd, "h:mm a")} · ${ev.venue?.name || ev.location_name}`}
                        style={{
                          top: `${topPx + 1}px`,
                          height: `${heightPx}px`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                        }}
                        className={`absolute z-10 overflow-hidden text-left px-2 py-1.5 rounded-lg border transition-colors cursor-pointer group flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/45 focus-visible:z-30 ${cardClass}`}
                      >
                        {isCompact ? (
                          <div className="flex items-center gap-1.5 min-w-0 leading-none my-auto">
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                            />
                            <span
                              className={`text-[11px] font-medium truncate flex-1 min-w-0 ${
                                isPast ? "text-zinc-500" : "text-zinc-900 group-hover:text-indigo-700"
                              }`}
                            >
                              {ev.title}
                            </span>
                            <span className="text-[10px] font-normal tabular-nums text-zinc-500 shrink-0 hidden lg:inline">
                              {format(displayStart, "h:mma").replace(":00", "").toLowerCase()}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start gap-1.5 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1 ${dotClass}`}
                              />
                              <span
                                className={`text-xs font-semibold leading-tight min-w-0 ${
                                  isTall ? "line-clamp-2" : "truncate"
                                } ${
                                  isPast ? "text-zinc-500" : "text-zinc-900 group-hover:text-indigo-700"
                                }`}
                              >
                                {ev.title}
                              </span>
                            </div>
                            <span className="text-[10px] font-normal tabular-nums text-zinc-500 leading-tight mt-0.5 pl-3 truncate">
                              {timeRange}
                            </span>
                            {isTall && (
                              <span className="text-[10px] text-zinc-500 leading-tight mt-0.5 pl-3 truncate">
                                {ev.venue?.name || ev.location_name}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
