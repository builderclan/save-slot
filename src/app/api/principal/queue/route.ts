import { NextResponse } from "next/server";
import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import {
  communityMembers,
  departments,
  eventApprovals,
  events,
  users,
  venues,
  communities,
} from "@/db/schema";
import {
  formatCampusEvent,
  formatCommunity,
  formatDepartment,
  formatUser,
  formatVenue,
} from "@/db/adapters";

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

    const eventWith = {
      community: {
        columns: {
          id: true,
          name: true,
          slug: true,
          code: true,
          scope: true,
          category: true,
        },
        with: {
          members: {
            where: and(
              eq(communityMembers.role, "lead"),
              eq(communityMembers.status, "active"),
            ),
            with: {
              user: {
                columns: { id: true, fullName: true, email: true },
              },
            },
          },
        },
      },
      department: {
        columns: {
          id: true,
          name: true,
          code: true,
          isActingHodActive: true,
          isActive: true,
        },
      },
      venue: {
        columns: {
          id: true,
          name: true,
          building: true,
          capacity: true,
        },
      },
      creator: {
        columns: { id: true, fullName: true, email: true, role: true },
      },
      reviewer: {
        columns: { id: true, fullName: true, email: true, role: true },
      },
      stage2Approvals: {
        with: {
          department: { columns: { id: true, name: true, code: true } },
          community: { columns: { id: true, name: true, code: true } },
        },
      },
      approvals: {
        orderBy: asc(eventApprovals.createdAt),
      },
      mentors: true,
      report: true,
    } as const;

    const [
      pendingEventRows,
      pendingReportRows,
      publishedEventRows,
      recentEventRows,
      deptRows,
      commRows,
      venueRows,
      staffRows,
    ] = await withDbRetry((client) =>
      Promise.all([
        client.query.events.findMany({
          where: eq(events.status, "pending_executive"),
          orderBy: [asc(events.startTime)],
          limit: 200,
          with: eventWith,
        }),
        client.query.events.findMany({
          where: eq(events.status, "pending_report_verification"),
          orderBy: [asc(events.startTime)],
          limit: 200,
          with: eventWith,
        }),
        client.query.events.findMany({
          where: and(
            eq(events.status, "published"),
            gt(events.endTime, new Date()),
          ),
          orderBy: [asc(events.startTime)],
          limit: 200,
          with: eventWith,
        }),
        client.query.events.findMany({
          orderBy: [desc(events.startTime)],
          limit: 200,
          with: eventWith,
        }),
        client.query.departments.findMany({
          orderBy: [asc(departments.name)],
          with: {
            hod: { columns: { id: true, fullName: true, email: true } },
            actingHod: { columns: { id: true, fullName: true, email: true } },
          },
        }),
        client.query.communities.findMany({
          orderBy: [asc(communities.name)],
          with: {
            members: {
              where: and(
                inArray(communityMembers.role, ["lead", "fic"]),
                eq(communityMembers.status, "active"),
              ),
              with: {
                user: {
                  columns: { id: true, fullName: true, email: true },
                },
              },
            },
          },
        }),
        client
          .select()
          .from(venues)
          .where(eq(venues.isActive, true))
          .orderBy(asc(venues.name)),
        client
          .select()
          .from(users)
          .where(
            and(
              inArray(users.role, [
                "staff",
                "hod",
                "fic",
                "principal",
                "vice_principal",
              ]),
              or(isNull(users.isActive), eq(users.isActive, true)),
            ),
          )
          .orderBy(asc(users.fullName))
          .limit(500),
      ]),
    );

    const forwardedPendingReportRows = pendingReportRows.filter((row) =>
      row.originType === "college" ||
      (row.stage2Approvals?.length ?? 0) === 0 ||
      row.stage2Approvals.every(
        (approval) => approval.reportVerifyStatus === "verified",
      )
    );

    const seenEventIds = new Set<string>();
    const eventRows = [
      ...pendingEventRows,
      ...forwardedPendingReportRows,
      ...publishedEventRows,
      ...recentEventRows,
    ].filter((row) => {
      if (seenEventIds.has(row.id)) return false;
      seenEventIds.add(row.id);
      if (
        row.status === "pending_report_verification" &&
        row.originType !== "college" &&
        (row.stage2Approvals?.length ?? 0) > 0 &&
        !row.stage2Approvals.every(
          (approval) => approval.reportVerifyStatus === "verified",
        )
      ) {
        return false;
      }
      return true;
    });

    return NextResponse.json({
      events: eventRows.map(formatCampusEvent),
      departments: deptRows.map(formatDepartment),
      communities: commRows.map(formatCommunity),
      venues: venueRows.map(formatVenue),
      staffUsers: staffRows.map(formatUser),
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/principal/queue] Error:", err);
    return NextResponse.json(
      { error: "Failed to load Executive Desk data" },
      { status: 500 },
    );
  }
}
