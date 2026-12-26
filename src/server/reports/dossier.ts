import { asc, eq } from "drizzle-orm";
import {
  collegeSettings,
  communityMembers,
  eventApprovals,
  events,
} from "@/db/schema";
import { formatCampusEvent, formatCollegeSettings } from "@/db/adapters";
import { withDbRetry } from "@/lib/db";
import type { AuthSession } from "@/server/auth";
import type { WorkflowActionResult } from "@/server/workflows";
import { canAccessWorkspaceEvent } from "@/server/workspace";
import { defaultCollegeSettings, type DossierPayload } from "./shared";

/**
 * Checks if `session` can view the full printable dossier for `eventRow`.
 */
function canViewEventDossier(
  session: AuthSession,
  eventRow: {
    createdBy: string | null;
    coordinatorId: string | null;
    communityId: string | null;
    departmentId: string | null;
    stage2Approvals?: Array<{
      departmentId: string | null;
      communityId: string | null;
    }> | null;
  }
): boolean {
  if (session.isPrincipal || session.isVicePrincipal || session.isAdmin) {
    return true;
  }
  if (canAccessWorkspaceEvent(session, eventRow)) {
    return true;
  }
  const ficSet = new Set(session.ficCommunities.map((c) => c.id));
  const hodSet = new Set(session.hodDepartments.map((d) => d.id));
  if (eventRow.communityId && ficSet.has(eventRow.communityId)) return true;
  if (eventRow.departmentId && hodSet.has(eventRow.departmentId)) return true;
  return Boolean(
    eventRow.stage2Approvals?.some(
      (s) =>
        (s.communityId && ficSet.has(s.communityId)) ||
        (s.departmentId && hodSet.has(s.departmentId))
    )
  );
}

/**
 * Loads the complete dossier payload for `/reports/events/[id]`.
 */
export async function getDossierPayload(
  eventId: string,
  session: AuthSession
): Promise<WorkflowActionResult<DossierPayload>> {
  return withDbRetry(async (client) => {
    const [settingsRow, eventRow] = await Promise.all([
      client
        .select()
        .from(collegeSettings)
        .limit(1)
        .then((rows) => rows[0] ?? null),
      client.query.events.findFirst({
        where: eq(events.id, eventId),
        with: {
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
                where: eq(communityMembers.role, "lead"),
                with: {
                  user: { columns: { id: true, fullName: true, email: true } },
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
            columns: { id: true, name: true, building: true, capacity: true },
          },
          creator: {
            columns: { id: true, fullName: true, email: true, role: true },
          },
          reviewer: {
            columns: { id: true, fullName: true, email: true, role: true },
          },
          coordinator: {
            columns: { id: true, fullName: true, email: true, role: true },
          },
          stage2Approvals: {
            with: {
              department: { columns: { id: true, name: true, code: true } },
              community: { columns: { id: true, name: true, code: true } },
            },
          },
          approvals: {
            orderBy: [asc(eventApprovals.createdAt)],
          },
          mentors: true,
          report: true,
        },
      }),
    ]);

    if (!eventRow) {
      return { ok: false, status: 404, error: "Event not found." };
    }

    if (!canViewEventDossier(session, eventRow)) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden: You do not have permission to view this event dossier.",
      };
    }

    return {
      ok: true,
      data: {
        collegeSettings: settingsRow
          ? formatCollegeSettings(settingsRow)
          : defaultCollegeSettings(),
        event: formatCampusEvent(eventRow),
        coordinator: eventRow.coordinator
          ? {
              id: eventRow.coordinator.id,
              full_name: eventRow.coordinator.fullName,
              email: eventRow.coordinator.email,
              role: eventRow.coordinator.role,
            }
          : null,
      },
    };
  });
}
