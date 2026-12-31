import { NextResponse } from "next/server";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  type SQL,
} from "drizzle-orm";
import { withDbRetry } from "@/lib/db";
import { events, communities, departments, venues } from "@/db/schema";
import { buildIcsFeed, type IcsFeedEvent } from "@/lib/calendar-export";
import { campusConfig } from "@/lib/config/campus";
import { isValidUuid } from "@/lib/validations";

const PUBLIC_FEED_STATUSES = [
  "published",
  "pending_report_verification",
  "completed",
] as const;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const originType = searchParams.get("originType");
    const communityScope = searchParams.get("communityScope");
    const departmentId = searchParams.get("departmentId");
    const communitySlug = searchParams.get("community");
    const category = searchParams.get("category");

    const conditions: SQL[] = [
      inArray(events.status, [...PUBLIC_FEED_STATUSES]),
    ];

    const now = new Date();
    const windowStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
    );
    conditions.push(gte(events.endTime, windowStart));

    if (
      originType &&
      originType !== "all" &&
      (originType === "community" ||
        originType === "department" ||
        originType === "college")
    ) {
      conditions.push(eq(events.originType, originType));
    }

    if (
      communityScope &&
      (communityScope === "internal" || communityScope === "external")
    ) {
      conditions.push(eq(events.originType, "community"));
      conditions.push(eq(communities.scope, communityScope));
    }

    if (departmentId && departmentId !== "all") {
      if (!isValidUuid(departmentId)) {
        return NextResponse.json(
          { error: "Invalid departmentId" },
          { status: 400 }
        );
      }
      conditions.push(eq(events.departmentId, departmentId));
    }

    if (communitySlug && communitySlug !== "all") {
      conditions.push(eq(communities.slug, communitySlug));
    }

    if (category && category !== "all") {
      conditions.push(eq(events.category, category));
    }

    const rows = await withDbRetry((client) =>
      client
        .select({
          id: events.id,
          title: events.title,
          description: events.description,
          startTime: events.startTime,
          endTime: events.endTime,
          locationName: events.locationName,
          externalRegistrationUrl: events.externalRegistrationUrl,
          community: {
            name: communities.name,
          },
          department: {
            name: departments.name,
            code: departments.code,
          },
          venue: {
            name: venues.name,
            building: venues.building,
          },
        })
        .from(events)
        .leftJoin(communities, eq(communities.id, events.communityId))
        .leftJoin(departments, eq(departments.id, events.departmentId))
        .leftJoin(venues, eq(venues.id, events.venueId))
        .where(and(...conditions))
        .orderBy(asc(events.startTime))
        .limit(300)
    );

    const publicEvents: IcsFeedEvent[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      start_time:
        row.startTime instanceof Date
          ? row.startTime.toISOString()
          : String(row.startTime),
      end_time:
        row.endTime instanceof Date
          ? row.endTime.toISOString()
          : String(row.endTime),
      location_name: row.locationName,
      external_registration_url: row.externalRegistrationUrl,
      community: row.community?.name
        ? { name: row.community.name }
        : undefined,
      department:
        row.department?.name || row.department?.code
          ? { name: row.department.name, code: row.department.code }
          : undefined,
      venue: row.venue?.name
        ? { name: row.venue.name, building: row.venue.building }
        : undefined,
    }));
    const labelParts = [campusConfig.shortName];
    if (departmentId && departmentId !== "all" && publicEvents[0]?.department?.code) {
      labelParts.push(publicEvents[0].department.code);
    } else if (
      communitySlug &&
      communitySlug !== "all" &&
      publicEvents[0]?.community?.name
    ) {
      labelParts.push(publicEvents[0].community.name);
    } else if (originType && originType !== "all") {
      labelParts.push(originType[0].toUpperCase() + originType.slice(1));
    }
    labelParts.push("Events");

    const ics = buildIcsFeed(publicEvents, {
      calendarName: labelParts.join(" "),
      timezone: campusConfig.timezone,
      now,
    });

    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="saveslot-calendar.ics"',
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err: unknown) {
    console.error("[GET /api/events/feed.ics] Error:", err);
    return NextResponse.json(
      { error: "Failed to generate calendar feed" },
      { status: 500 }
    );
  }
}
