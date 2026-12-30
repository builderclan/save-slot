import { sql, type SQL } from "drizzle-orm";
import { events } from "@/db/schema";
import type { db } from "@/lib/db";
import type { AdminEventSummary } from "@/features/admin/utils/event-archive";

/**
 * Single source of truth for Admin Archive SQL predicate.
 * Must stay aligned with `isAdminArchivedEvent()` in `src/features/admin/utils/event-archive.ts`.
 */
export function getAdminArchivedSql(): SQL {
  return sql`(${events.status} IN ('completed', 'cancelled', 'rejected') OR (${events.status} = 'published' AND ${events.endTime} <= NOW()))`;
}

type DbClient = typeof db;

export async function selectAdminEventSummary(
  client: DbClient,
): Promise<AdminEventSummary> {
  const isArchivedSql = getAdminArchivedSql();
  const [row] = await client
    .select({
      total: sql<number>`COUNT(*)::int`.mapWith(Number),
      activePublished: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'published' AND ${events.endTime} > NOW())::int`.mapWith(
        Number,
      ),
      upcoming: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'published' AND ${events.startTime} > NOW())::int`.mapWith(
        Number,
      ),
      happening: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'published' AND ${events.startTime} <= NOW() AND ${events.endTime} > NOW())::int`.mapWith(
        Number,
      ),
      archived: sql<number>`COUNT(*) FILTER (WHERE ${isArchivedSql})::int`.mapWith(
        Number,
      ),
      pending: sql<number>`COUNT(*) FILTER (WHERE ${events.status} IN ('pending_stage2', 'pending_executive', 'pending_report_verification', 'needs_reschedule'))::int`.mapWith(
        Number,
      ),
      needsReschedule: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'needs_reschedule')::int`.mapWith(
        Number,
      ),
      other: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'draft')::int`.mapWith(
        Number,
      ),
    })
    .from(events);

  return {
    total: Number(row?.total || 0),
    activePublished: Number(row?.activePublished || 0),
    upcoming: Number(row?.upcoming || 0),
    happening: Number(row?.happening || 0),
    archived: Number(row?.archived || 0),
    pending: Number(row?.pending || 0),
    needsReschedule: Number(row?.needsReschedule || 0),
    other: Number(row?.other || 0),
  };
}
