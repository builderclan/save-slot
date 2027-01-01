import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { communities, departments, events } from "@/db/schema";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }
    if (!session.isPrincipal && !session.isVicePrincipal) {
      return NextResponse.json(
        { error: "Unauthorized executive access" },
        { status: 403 },
      );
    }

    const [eventRows, deptRows, commRows] = await withDbRetry((client) =>
      Promise.all([
        client
          .select({
            inbox: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'pending_executive')::int`.mapWith(
              Number,
            ),
            reports: sql<number>`COUNT(*) FILTER (
              WHERE ${events.status} = 'pending_report_verification'
                AND (
                  ${events.originType} = 'college'
                  OR NOT EXISTS (
                    SELECT 1
                    FROM "event_stage2_approvals" AS "s2"
                    WHERE "s2"."event_id" = "events"."id"
                      AND "s2"."report_verify_status" <> 'verified'
                  )
                )
            )::int`.mapWith(
              Number,
            ),
            masterScheduleActive: sql<number>`COUNT(*) FILTER (WHERE ${events.status} = 'published' AND ${events.endTime} > NOW())::int`.mapWith(
              Number,
            ),
            masterScheduleAll: sql<number>`COUNT(*) FILTER (WHERE ${events.status} IN ('published', 'completed'))::int`.mapWith(
              Number,
            ),
            history: sql<number>`COUNT(*) FILTER (WHERE ${events.status} IN ('published', 'completed', 'rejected') AND ${events.reviewedBy} IS NOT NULL)::int`.mapWith(
              Number,
            ),
          })
          .from(events),
        client
          .select({ total: sql<number>`COUNT(*)::int`.mapWith(Number) })
          .from(departments),
        client
          .select({ total: sql<number>`COUNT(*)::int`.mapWith(Number) })
          .from(communities),
      ]),
    );

    const ev = eventRows[0];
    return NextResponse.json(
      {
        inbox: Number(ev?.inbox || 0),
        reports: Number(ev?.reports || 0),
        masterScheduleActive: Number(ev?.masterScheduleActive || 0),
        masterScheduleAll: Number(ev?.masterScheduleAll || 0),
        history: Number(ev?.history || 0),
        departments: Number(deptRows[0]?.total || 0),
        communities: Number(commRows[0]?.total || 0),
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[GET /api/principal/summary] Error:", err);
    return NextResponse.json(
      { error: "Failed to load executive summary" },
      { status: 500 },
    );
  }
}
