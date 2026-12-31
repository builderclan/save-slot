import { CampusEvent } from "@/types/database";
import { campusConfig } from "@/lib/config/campus";
import { toSafeExternalUrl } from "@/lib/utils";

function formatIcsTime(isoString: string): string {
  return new Date(isoString).toISOString().replace(/-|:|\.\d\d\d/g, "");
}

/**
 * Escapes text values per RFC 5545 (iCalendar TEXT value type).
 * Escapes backslashes first to prevent double-escaping or injection.
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

export function getGoogleCalendarUrl(event: CampusEvent): string {
  const title = encodeURIComponent(event.title);
  const safeRegistrationUrl = toSafeExternalUrl(event.external_registration_url);
  const details = encodeURIComponent(
    `${event.description}\n\nOrganized by: ${event.community?.name || "Campus Club"}${
      safeRegistrationUrl ? `\nRegister: ${safeRegistrationUrl}` : ""
    }`
  );
  const location = encodeURIComponent(
    event.venue?.name
      ? `${event.venue.name} (${event.venue.building || "Campus"})`
      : event.location_name
  );

  const dates = `${formatIcsTime(event.start_time)}/${formatIcsTime(event.end_time)}`;

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${details}&location=${location}`;
}

export function downloadIcsFile(event: CampusEvent) {
  const location = event.venue?.name
    ? `${event.venue.name}, ${event.venue.building || "Campus"}`
    : event.location_name;

  const organizerName = (event.community?.name || "Campus Community").replace(/["\r\n]/g, "");

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${campusConfig.shortName} SaveSlot//Calendar//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@campus.edu`,
    `DTSTAMP:${formatIcsTime(new Date().toISOString())}`,
    `DTSTART:${formatIcsTime(event.start_time)}`,
    `DTEND:${formatIcsTime(event.end_time)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `ORGANIZER;CN="${organizerName}":MAILTO:events@${campusConfig.domain}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.href = window.URL.createObjectURL(blob);
  link.setAttribute("download", `${event.slug || "campus-event"}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface IcsFeedOptions {
  calendarName?: string;
  timezone?: string;
  now?: Date;
}

export interface IcsFeedEvent {
  id: string;
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  location_name: string;
  external_registration_url?: string | null;
  community?: { name: string } | null;
  department?: { name?: string | null; code?: string | null } | null;
  venue?: { name: string; building?: string | null } | null;
}

import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";

/**
 * Builds an RFC 5545 iCalendar subscription feed for one or more public events.
 */
export function buildIcsFeed(
  events: IcsFeedEvent[],
  options: IcsFeedOptions = {}
): string {
  const calendarName = (
    options.calendarName || `${campusConfig.shortName} Campus Calendar`
  ).replace(/[\r\n]/g, " ");
  const timezone = (options.timezone || campusConfig.timezone || DEFAULT_CAMPUS_TIMEZONE).replace(
    /[\r\n]/g,
    ""
  );
  const dtStamp = formatIcsTime((options.now ?? new Date()).toISOString());

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${campusConfig.shortName} SaveSlot//Calendar Feed//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    `X-WR-TIMEZONE:${timezone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];

  for (const event of events) {
    const location = event.venue?.name
      ? `${event.venue.name}, ${event.venue.building || "Campus"}`
      : event.location_name;
    const organizerName = (
      event.community?.name ||
      event.department?.name ||
      campusConfig.shortName ||
      "Campus"
    ).replace(/["\r\n]/g, "");
    const safeRegistrationUrl = toSafeExternalUrl(event.external_registration_url);
    const description = safeRegistrationUrl
      ? `${event.description}\n\nRegister: ${safeRegistrationUrl}`
      : event.description;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@${campusConfig.domain}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsTime(event.start_time)}`,
      `DTEND:${formatIcsTime(event.end_time)}`,
      `SUMMARY:${escapeIcsText(event.title)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `LOCATION:${escapeIcsText(location)}`,
      `ORGANIZER;CN="${organizerName}":MAILTO:events@${campusConfig.domain}`,
      ...(safeRegistrationUrl ? [`URL:${safeRegistrationUrl}`] : []),
      "STATUS:CONFIRMED",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
