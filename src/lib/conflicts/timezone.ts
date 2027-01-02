import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import { DEFAULT_LEAD_TIME_DAYS } from "./constants";

export { DEFAULT_CAMPUS_TIMEZONE };

export const DEFAULT_SCHEDULING_POLICY = {
  timezone: DEFAULT_CAMPUS_TIMEZONE,
  allowSundays: true,
  campusOpenTime: null as string | null,
  campusCloseTime: null as string | null,
  leadTimeEnabled: true,
  leadTimeDays: DEFAULT_LEAD_TIME_DAYS,
};

const weekdayFmtCache = new Map<string, Intl.DateTimeFormat>();
const dateKeyFmtCache = new Map<string, Intl.DateTimeFormat>();
const hhmmFmtCache = new Map<string, Intl.DateTimeFormat>();
const styleFmtCache = new Map<string, Intl.DateTimeFormat>();

function getCachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  key: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  let fmt = cache.get(key);
  if (!fmt) {
    // Only cache after construction succeeds so invalid timezones never poison the cache
    fmt = new Intl.DateTimeFormat(locale, options);
    cache.set(key, fmt);
  }
  return fmt;
}

export function getCampusDateParts(date: Date, timeZone: string) {
  try {
    const weekday = getCachedFormatter(weekdayFmtCache, timeZone, "en-US", {
      timeZone,
      weekday: "short",
    }).format(date);
    const dateKey = getCachedFormatter(dateKeyFmtCache, timeZone, "en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const hhmm = getCachedFormatter(hhmmFmtCache, timeZone, "en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    return {
      isSunday: weekday === "Sun",
      dateKey,
      hhmm: hhmm.startsWith("24:") ? `00:${hhmm.slice(3)}` : hhmm,
    };
  } catch {
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      isSunday: date.getDay() === 0,
      dateKey: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      hhmm: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    };
  }
}

export function formatInCampusTz(
  date: Date,
  timeZone: string,
  style: "weekday_month_day" | "month_day" | "time",
): string {
  const options: Intl.DateTimeFormatOptions =
    style === "weekday_month_day"
      ? { timeZone, weekday: "short", month: "short", day: "numeric" }
      : style === "month_day"
        ? { timeZone, month: "short", day: "numeric" }
        : { timeZone, hour: "numeric", minute: "2-digit", hour12: true };

  try {
    return getCachedFormatter(styleFmtCache, `${style}:${timeZone}`, "en-US", options).format(
      date,
    );
  } catch {
    return getCachedFormatter(styleFmtCache, `${style}:UTC`, "en-US", {
      ...options,
      timeZone: "UTC",
    }).format(date);
  }
}

function dateKeyToUtcDayMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Adds whole calendar days to a `"yyyy-MM-dd"` date key using pure UTC math
 * so browsers/servers west of UTC never shift the date back a day.
 */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Whole calendar days from `reference` to `start` evaluated in the campus timezone.
 * Immune to server-local timezone drift and DST hour shifts.
 */
export function differenceInCampusCalendarDays(
  start: Date,
  reference: Date = new Date(),
  timeZone: string = DEFAULT_CAMPUS_TIMEZONE,
): number {
  const startKey = getCampusDateParts(start, timeZone).dateKey;
  const refKey = getCampusDateParts(reference, timeZone).dateKey;
  return Math.round(
    (dateKeyToUtcDayMs(startKey) - dateKeyToUtcDayMs(refKey)) / 86_400_000,
  );
}
