import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import {
  collegeSettings,
  communities,
  departments,
  users,
  venues,
} from "@/db/schema";
import { selectAdminEventSummary } from "@/server/admin/events-sql";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json(
        { error: "Unauthorized admin access" },
        { status: 403 },
      );
    }

    const [deptRows, commRows, userRows, venueRows, settingsRows, eventSummary] =
      await withDbRetry((client) =>
        Promise.all([
          client
            .select({
              total: sql<number>`COUNT(*)::int`.mapWith(Number),
              active: sql<number>`COUNT(*) FILTER (WHERE ${departments.isActive} IS NOT FALSE)::int`.mapWith(
                Number,
              ),
              unassigned: sql<number>`COUNT(*) FILTER (WHERE ${departments.isActive} IS NOT FALSE AND ${departments.hodUserId} IS NULL AND NOT (${departments.isActingHodActive} AND ${departments.actingHodUserId} IS NOT NULL))::int`.mapWith(
                Number,
              ),
            })
            .from(departments),
          client
            .select({
              total: sql<number>`COUNT(*)::int`.mapWith(Number),
              incomplete: sql<number>`COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id = "communities"."id" AND cm.role = 'lead' AND cm.status = 'active') OR NOT EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id = "communities"."id" AND cm.role = 'fic' AND cm.status = 'active'))::int`.mapWith(
                Number,
              ),
            })
            .from(communities),
          client
            .select({
              total: sql<number>`COUNT(*)::int`.mapWith(Number),
              active: sql<number>`COUNT(*) FILTER (WHERE ${users.isActive} IS NOT FALSE)::int`.mapWith(
                Number,
              ),
            })
            .from(users),
          client
            .select({
              active: sql<number>`COUNT(*) FILTER (WHERE ${venues.isActive} IS NOT FALSE)::int`.mapWith(
                Number,
              ),
              inactive: sql<number>`COUNT(*) FILTER (WHERE ${venues.isActive} IS FALSE)::int`.mapWith(
                Number,
              ),
            })
            .from(venues),
          client
            .select({
              campusOpenTime: collegeSettings.campusOpenTime,
              campusCloseTime: collegeSettings.campusCloseTime,
            })
            .from(collegeSettings)
            .where(eq(collegeSettings.id, 1))
            .limit(1),
          selectAdminEventSummary(client),
        ]),
      );

    const dept = deptRows[0];
    const comm = commRows[0];
    const usr = userRows[0];
    const ven = venueRows[0];
    const stg = settingsRows[0];

    return NextResponse.json(
      {
        departments: {
          total: Number(dept?.total || 0),
          active: Number(dept?.active || 0),
          unassigned: Number(dept?.unassigned || 0),
        },
        communities: {
          total: Number(comm?.total || 0),
          incomplete: Number(comm?.incomplete || 0),
        },
        users: {
          total: Number(usr?.total || 0),
          active: Number(usr?.active || 0),
        },
        venues: {
          active: Number(ven?.active || 0),
          inactive: Number(ven?.inactive || 0),
        },
        settings: {
          campusOpenTime: stg?.campusOpenTime ?? null,
          campusCloseTime: stg?.campusCloseTime ?? null,
        },
        events: eventSummary,
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[GET /api/admin/summary] Error:", err);
    return NextResponse.json(
      { error: "Failed to load system summary" },
      { status: 500 },
    );
  }
}
