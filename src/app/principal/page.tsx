import { getCurrentUser } from "@/server/auth";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";
import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import { redirect } from "next/navigation";
import { withDbRetry } from "@/lib/db";
import {
  collegeSettings,
  events,
  communityMembers,
  communities,
  departments,
  users,
  venues,
} from "@/db/schema";
import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import {
  formatCampusEvent,
  formatCommunity,
  formatDepartment,
  formatUser,
  formatVenue,
} from "@/db/adapters";
import type {
  CampusEvent,
  Community,
  Department,
  UserProfile,
  Venue,
} from "@/types/database";
import {
  PrincipalClientDesk,
  type PrincipalUserSession,
} from "@/features/principal";

export default async function PrincipalDeskPage() {
  const session = await getCurrentUser();
  if (!session || (!session.isPrincipal && !session.isVicePrincipal)) {
    redirect("/login?error=principal_required");
    return null;
  }

  const principalUser: PrincipalUserSession = {
    id: session.userId,
    email: session.email,
    fullName: session.profile?.full_name,
    role: session.profile?.role,
    isAdmin: session.isAdmin,
    isPrincipal: session.isPrincipal,
    isVicePrincipal: session.isVicePrincipal,
  };

  let initialEvents: CampusEvent[] = [];
  let initialDepartments: Department[] = [];
  let initialCommunities: Community[] = [];
  let initialVenues: Venue[] = [];
  let initialStaffUsers: UserProfile[] = [];
  let hasInitialQueueData = false;
  let campusTimezone = DEFAULT_CAMPUS_TIMEZONE;
  let leadTimeEnabled = true;
  let leadTimeDays = DEFAULT_LEAD_TIME_DAYS;

  try {
    const eventWith = {
      community: {
        columns: {
          id: true,
          name: true,
          slug: true,
          code: true,
          scope: true,
        },
        with: {
          members: {
            where: and(
              eq(communityMembers.role, "lead"),
              eq(communityMembers.status, "active"),
            ),
            with: {
              user: {
                columns: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
          },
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
      department: {
        columns: {
          id: true,
          name: true,
          code: true,
          isActingHodActive: true,
          isActive: true,
        },
      },
      creator: {
        columns: {
          id: true,
          fullName: true,
          email: true,
          role: true,
        },
      },
      reviewer: {
        columns: {
          id: true,
          fullName: true,
          email: true,
          role: true,
        },
      },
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
      settingsRows,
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
          client
            .select({
              timezone: collegeSettings.timezone,
              leadTimeEnabled: collegeSettings.leadTimeEnabled,
              leadTimeDays: collegeSettings.leadTimeDays,
            })
            .from(collegeSettings)
            .where(eq(collegeSettings.id, 1))
            .limit(1),
        ])
      );
    const seenEventIds = new Set<string>();
    const mergedEventRows = [
      ...pendingEventRows,
      ...pendingReportRows,
      ...publishedEventRows,
      ...recentEventRows,
    ].filter((row) => {
      if (seenEventIds.has(row.id)) return false;
      seenEventIds.add(row.id);
      return true;
    });
    initialEvents = mergedEventRows.map(formatCampusEvent);
    initialDepartments = deptRows.map(formatDepartment);
    initialCommunities = commRows.map(formatCommunity);
    initialVenues = venueRows.map(formatVenue);
    initialStaffUsers = staffRows.map(formatUser);
    if (settingsRows?.[0]) {
      campusTimezone = settingsRows[0].timezone || DEFAULT_CAMPUS_TIMEZONE;
      leadTimeEnabled = settingsRows[0].leadTimeEnabled ?? true;
      leadTimeDays = settingsRows[0].leadTimeDays ?? DEFAULT_LEAD_TIME_DAYS;
    }
    hasInitialQueueData = true;
  } catch (err) {
    console.warn("[PrincipalDesk] Database query unavailable during server render:", err);
  }

  return (
    <PrincipalClientDesk
      initialEvents={initialEvents}
      initialDepartments={initialDepartments}
      initialCommunities={initialCommunities}
      initialVenues={initialVenues}
      initialStaffUsers={initialStaffUsers}
      hasInitialQueueData={hasInitialQueueData}
      campusTimezone={campusTimezone}
      leadTimeEnabled={leadTimeEnabled}
      leadTimeDays={leadTimeDays}
      user={principalUser}
    />
  );
}
