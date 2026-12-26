import { asc, eq } from "drizzle-orm";
import { collegeSettings, eventApprovals, events } from "@/db/schema";
import { formatCollegeSettings } from "@/db/adapters";
import { withDbRetry } from "@/lib/db";
import type { WorkflowActionResult } from "@/server/workflows";
import { defaultCollegeSettings, type PublicVerifyPayload } from "./shared";

/**
 * Loads the zero-login public QR authenticity projection for `/verify/[code]`.
 * Strips financial numbers, rejection remarks, and personal contact details.
 */
export async function getPublicVerifyPayload(
  rawCode: string
): Promise<WorkflowActionResult<PublicVerifyPayload>> {
  const decoded = decodeURIComponent(rawCode).trim().toUpperCase();
  if (!decoded) {
    return { ok: false, status: 400, error: "Invalid reference code." };
  }

  // Allow hyphenated URL variants like AISAT-2026-27-CSE-014 as fallback
  const slashCandidate =
    !decoded.includes("/") && /^[A-Z0-9]+-\d{4}-\d{2}-[A-Z0-9-]+-\d+$/.test(decoded)
      ? decoded.replace(
          /^([A-Z0-9]+)-(\d{4}-\d{2})-([A-Z0-9-]+)-(\d+)$/,
          "$1/$2/$3/$4"
        )
      : decoded;

  return withDbRetry(async (client) => {
    const [settingsRow, eventRow] = await Promise.all([
      client
        .select()
        .from(collegeSettings)
        .limit(1)
        .then((rows) => rows[0] ?? null),
      client.query.events.findFirst({
        where: eq(events.referenceNumber, slashCandidate),
        with: {
          community: {
            columns: { id: true, name: true, code: true, scope: true },
          },
          department: {
            columns: { id: true, name: true, code: true },
          },
          venue: {
            columns: { id: true, name: true, building: true },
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
        },
      }),
    ]);

    if (!eventRow || !eventRow.referenceNumber) {
      return {
        ok: false,
        status: 404,
        error: "No verified event record matches this reference number.",
      };
    }

    const college = settingsRow
      ? formatCollegeSettings(settingsRow)
      : defaultCollegeSettings();

    const hostName =
      eventRow.originType === "college"
        ? college.college_name
        : eventRow.originType === "department"
        ? eventRow.department?.name || "Department"
        : eventRow.community?.name || "Community";

    const hostCode =
      eventRow.originType === "college"
        ? college.short_code
        : eventRow.originType === "department"
        ? eventRow.department?.code || null
        : eventRow.community?.code || null;

    const approvals = eventRow.approvals || [];
    const latestSubmissionIndex = approvals.reduce(
      (lastIdx, a, idx) => (a.stage === "submission" ? idx : lastIdx),
      -1
    );
    const latestLead =
      latestSubmissionIndex >= 0 ? approvals[latestSubmissionIndex] : undefined;
    const currentCycleApprovals =
      latestSubmissionIndex >= 0
        ? approvals.slice(latestSubmissionIndex + 1)
        : approvals;

    const latestFic = [...currentCycleApprovals]
      .reverse()
      .find((a) => a.stage === "stage2_fic" && a.action === "approved");
    const latestHod = [...currentCycleApprovals]
      .reverse()
      .find((a) => a.stage === "stage2_hod" && a.action === "approved");
    const latestExecutive = [...currentCycleApprovals]
      .reverse()
      .find((a) => a.stage === "executive" && a.action === "approved");

    const approvedSigners = [latestLead, latestFic, latestHod, latestExecutive]
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .map((a) => ({
        id: a.id,
        stage: a.stage,
        action: a.action,
        actor_name_snapshot: a.actorNameSnapshot,
        actor_role_snapshot: a.actorRoleSnapshot,
        created_at:
          a.createdAt instanceof Date
            ? a.createdAt.toISOString()
            : String(a.createdAt),
      }));

    return {
      ok: true,
      data: {
        reference_number: eventRow.referenceNumber,
        academic_year: eventRow.academicYear ?? null,
        title: eventRow.title,
        origin_type: eventRow.originType,
        host_name: hostName,
        host_code: hostCode,
        community_scope: eventRow.community?.scope ?? null,
        category: eventRow.category,
        start_time:
          eventRow.startTime instanceof Date
            ? eventRow.startTime.toISOString()
            : String(eventRow.startTime),
        end_time:
          eventRow.endTime instanceof Date
            ? eventRow.endTime.toISOString()
            : String(eventRow.endTime),
        location_name: eventRow.locationName,
        venue_name: eventRow.venue?.name ?? null,
        venue_building: eventRow.venue?.building ?? null,
        status: eventRow.status,
        is_lead_time_overridden: Boolean(eventRow.isLeadTimeOverridden),
        college_name: college.college_name,
        college_short_code: college.short_code,
        letterhead_subtitle: college.letterhead_subtitle ?? null,
        co_hosts: (eventRow.stage2Approvals || [])
          .filter((s) => !s.isPrimary)
          .map((s) => ({
            entity_type: s.entityType === "community" ? "community" : "department",
            name: s.department?.name || s.community?.name || "Co-host",
            code: s.department?.code || s.community?.code || null,
          })),
        approval_chain: approvedSigners,
      },
    };
  });
}
