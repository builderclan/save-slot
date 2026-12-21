"use client";

import { useMemo } from "react";
import type { DayBookingSlot } from "@/types/database";
import {
  DEFAULT_CAMPUS_TIMEZONE,
  getCampusDateParts,
} from "@/lib/conflicts/timezone";

export interface VenueDayTimelineProps {
  venueName?: string;
  dateStr: string;
  startTimeStr: string;
  endTimeStr: string;
  isOvernight: boolean;
  dayBookings: DayBookingSlot[];
  hasConflict: boolean;
  hasWarning: boolean;
  timeZone?: string;
}

function hhmmToMinutes(hhmm: string): number | null {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function formatTickLabel(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  if (hour === 0 || hour === 24) return "12a";
  if (hour === 12) return "12p";
  if (hour < 12) return `${hour}a`;
  return `${hour - 12}p`;
}

export function VenueDayTimeline({
  venueName,
  dateStr,
  startTimeStr,
  endTimeStr,
  isOvernight,
  dayBookings,
  hasConflict,
  hasWarning,
  timeZone = DEFAULT_CAMPUS_TIMEZONE,
}: VenueDayTimelineProps) {
  const { windowStart, windowEnd, bookingSegments, selectionSegment, ticks } =
    useMemo(() => {
      const selStartRaw = hhmmToMinutes(startTimeStr);
      const selEndRaw = hhmmToMinutes(endTimeStr);
      const selStart = selStartRaw !== null ? Math.max(0, selStartRaw) : null;
      const selEnd =
        selStart !== null && selEndRaw !== null
          ? isOvernight
            ? 24 * 60
            : Math.min(24 * 60, Math.max(selStart, selEndRaw))
          : null;

      const parsedBookings = dayBookings
        .map((booking) => {
          const sParts = getCampusDateParts(
            new Date(booking.start_time),
            timeZone,
          );
          const eParts = getCampusDateParts(
            new Date(booking.end_time),
            timeZone,
          );
          const startMin =
            sParts.dateKey < dateStr ? 0 : (hhmmToMinutes(sParts.hhmm) ?? 0);
          const endMin =
            eParts.dateKey > dateStr
              ? 24 * 60
              : (hhmmToMinutes(eParts.hhmm) ?? 24 * 60);
          return {
            ...booking,
            startMin: Math.max(0, Math.min(24 * 60, startMin)),
            endMin: Math.max(0, Math.min(24 * 60, endMin)),
            label: `${booking.title} (${sParts.hhmm}–${eParts.hhmm}${
              booking.is_soft_hold ? ", pending approval" : ""
            })`,
          };
        })
        .filter((b) => b.endMin > b.startMin);

      let minMin = 8 * 60;
      let maxMin = 20 * 60;
      if (selStart !== null && selStart < minMin) {
        minMin = Math.floor(selStart / 60) * 60;
      }
      if (selEnd !== null && selEnd > maxMin) {
        maxMin = Math.min(24 * 60, Math.ceil(selEnd / 60) * 60);
      }
      for (const b of parsedBookings) {
        if (b.startMin < minMin) minMin = Math.floor(b.startMin / 60) * 60;
        if (b.endMin > maxMin) {
          maxMin = Math.min(24 * 60, Math.ceil(b.endMin / 60) * 60);
        }
      }
      if (maxMin - minMin < 60) {
        maxMin = Math.min(24 * 60, minMin + 60);
      }

      const span = maxMin - minMin;
      const toPercent = (value: number) =>
        Math.max(0, Math.min(100, ((value - minMin) / span) * 100));

      const bookingSegs = parsedBookings.map((b) => ({
        id: b.id,
        left: toPercent(b.startMin),
        width: Math.max(1.5, toPercent(b.endMin) - toPercent(b.startMin)),
        isSoftHold: b.is_soft_hold,
        label: b.label,
      }));

      const selectionSeg =
        selStart !== null && selEnd !== null && selEnd > selStart
          ? {
              left: toPercent(selStart),
              width: Math.max(1.5, toPercent(selEnd) - toPercent(selStart)),
            }
          : null;

      const tickCount = 4;
      const tickStep = Math.max(60, Math.round(span / (tickCount * 60)) * 60);
      const tickValues: number[] = [];
      for (let t = minMin; t <= maxMin; t += tickStep) {
        tickValues.push(t);
      }
      if (tickValues[tickValues.length - 1] !== maxMin) {
        tickValues.push(maxMin);
      }

      return {
        windowStart: minMin,
        windowEnd: maxMin,
        bookingSegments: bookingSegs,
        selectionSegment: selectionSeg,
        ticks: tickValues.map((val) => ({
          value: val,
          pct: toPercent(val),
          label: formatTickLabel(val),
        })),
      };
    }, [dateStr, dayBookings, endTimeStr, isOvernight, startTimeStr, timeZone]);

  const selectionTone = hasConflict
    ? "bg-rose-500/80 border-rose-600"
    : hasWarning
      ? "bg-amber-500/75 border-amber-600"
      : "bg-indigo-600/85 border-indigo-700";

  const confirmedCount = dayBookings.filter((b) => !b.is_soft_hold).length;
  const pendingCount = dayBookings.filter((b) => b.is_soft_hold).length;

  return (
    <div
      className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 space-y-2"
      aria-label={`Day timeline for ${venueName || "selected venue"} from ${formatTickLabel(windowStart)} to ${formatTickLabel(windowEnd)}: ${confirmedCount} confirmed booking(s), ${pendingCount} pending hold(s)`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-zinc-700 truncate">
          {venueName ? `${venueName} • Day Schedule` : "Day Schedule"}
        </span>
        <div className="flex items-center gap-2.5 text-[10px] text-zinc-500 shrink-0">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2 rounded-xs bg-zinc-300 border border-zinc-400/60" aria-hidden="true" />
            Booked
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2 rounded-xs bg-amber-100 border border-dashed border-amber-400" aria-hidden="true" />
            Hold
          </span>
          <span className="inline-flex items-center gap-1">
            <span className={`w-2.5 h-2 rounded-xs border ${selectionTone}`} aria-hidden="true" />
            You
          </span>
        </div>
      </div>

      {/* Horizontal Timeline Track */}
      <div className="relative h-6 w-full rounded-md bg-white border border-zinc-200/90 overflow-hidden">
        {bookingSegments.map((seg) => (
          <div
            key={seg.id}
            title={seg.label}
            style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
            className={`absolute top-1 bottom-1 rounded-xs ${
              seg.isSoftHold
                ? "bg-amber-100/90 border border-dashed border-amber-400"
                : "bg-zinc-300/85 border border-zinc-400/50"
            }`}
          />
        ))}
        {selectionSegment && (
          <div
            title={`Selected slot (${startTimeStr}–${endTimeStr}${isOvernight ? " +1d" : ""})`}
            style={{
              left: `${selectionSegment.left}%`,
              width: `${selectionSegment.width}%`,
            }}
            className={`absolute top-0.5 bottom-0.5 rounded-xs border ${selectionTone} opacity-90`}
          />
        )}
      </div>

      {/* Axis Ticks */}
      <div className="relative h-3.5 text-[10px] text-zinc-400 tabular-nums select-none">
        {ticks.map((tick, idx) => (
          <span
            key={tick.value}
            style={{ left: `${tick.pct}%` }}
            className={`absolute top-0 ${
              idx === 0
                ? "translate-x-0"
                : idx === ticks.length - 1
                  ? "-translate-x-full"
                  : "-translate-x-1/2"
            }`}
          >
            {tick.label}
          </span>
        ))}
      </div>

      {dayBookings.length === 0 && (
        <p className="text-[11px] text-zinc-500">
          No other bookings in this venue on {dateStr}.
        </p>
      )}
    </div>
  );
}
