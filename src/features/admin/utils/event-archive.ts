import type { CampusEvent } from "@/types/database";

export interface AdminEventSummary {
  total: number;
  activePublished: number;
  upcoming: number;
  happening: number;
  archived: number;
  pending: number;
  needsReschedule: number;
  other: number;
}

export interface AdminSystemSummary {
  departments: {
    total: number;
    active: number;
    unassigned: number;
  };
  communities: {
    total: number;
    incomplete: number;
  };
  users: {
    total: number;
    active: number;
  };
  venues: {
    active: number;
    inactive: number;
  };
  settings: {
    campusOpenTime: string | null;
    campusCloseTime: string | null;
  };
  events: AdminEventSummary;
}

/**
 * Single source of truth for whether an event belongs in Admin Archive.
 * Must stay aligned with `getAdminArchivedSql()` in `src/server/admin/events-sql.ts`.
 */
export function isAdminArchivedEvent(
  ev: Pick<CampusEvent, "status" | "end_time">,
  nowTimestamp: number,
): boolean {
  if (
    ev.status === "completed" ||
    ev.status === "cancelled" ||
    ev.status === "rejected"
  ) {
    return true;
  }
  if (ev.status !== "published" || !nowTimestamp || !ev.end_time) return false;
  return new Date(ev.end_time).getTime() <= nowTimestamp;
}
