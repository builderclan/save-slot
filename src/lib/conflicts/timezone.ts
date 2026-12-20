export const DEFAULT_CAMPUS_TIMEZONE = "Asia/Kolkata";

export const DEFAULT_SCHEDULING_POLICY = {
  timezone: DEFAULT_CAMPUS_TIMEZONE,
  allowSundays: true,
  campusOpenTime: null as string | null,
  campusCloseTime: null as string | null,
};

export function getCampusDateParts(date: Date, timeZone: string) {
  try {
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
    }).format(date);
    const dateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const hhmm = new Intl.DateTimeFormat("en-GB", {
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
    return new Intl.DateTimeFormat("en-US", options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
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
