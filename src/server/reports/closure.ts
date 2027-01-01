import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import {
  eventMentors,
  eventReports,
  eventStage2Approvals,
  events,
} from "@/db/schema";
import { withDbRetry } from "@/lib/db";
import { safeRevalidatePath } from "@/lib/revalidate";
import {
  isValidUuid,
  ReportVerifySchema,
  type ClosureReportInput,
} from "@/lib/validations";
import { getCurrentUser, type AuthSession } from "@/server/auth";
import {
  dispatchNotifications,
  getExecutiveUserIds,
  getStage2NotificationUserIds,
} from "@/server/notifications";
import {
  recordApprovalAudit,
  type WorkflowActionResult,
} from "@/server/workflows";
import { canSubmitClosureReport } from "@/server/workspace";

/**
 * Submits or updates a post-event NAAC/NBA closure report and confirmed mentors.
 * College events closed directly by Principal/VP transition straight to `completed`;
 * all others move to `pending_report_verification`.
 */
export async function submitClosureReport(params: {
  eventId: string;
  actorSession: AuthSession;
  input: ClosureReportInput;
}): Promise<WorkflowActionResult<{ status: string }>> {
  return withDbRetry((client) =>
    client.transaction(async (tx) => {
      const [eventRow] = await tx
        .select()
        .from(events)
        .where(eq(events.id, params.eventId))
        .for("update")
        .limit(1);

      if (!eventRow) {
        return { ok: false, status: 404, error: "Event not found." };
      }

      if (!canSubmitClosureReport(params.actorSession, eventRow)) {
        return {
          ok: false,
          status: 403,
          error:
            "Forbidden: You do not have permission to file a closure report for this event.",
        };
      }

      if (
        eventRow.status !== "published" &&
        eventRow.status !== "pending_report_verification"
      ) {
        return {
          ok: false,
          status: 409,
          error: `Closure reports can only be filed for published or pending-verification events (current status: '${eventRow.status}').`,
        };
      }

      const now = new Date();
      if (new Date(eventRow.endTime).getTime() > now.getTime()) {
        return {
          ok: false,
          status: 409,
          error: "Closure reports can only be filed after the event has ended.",
        };
      }

      const [existingReport] = await tx
        .select({ id: eventReports.id })
        .from(eventReports)
        .where(eq(eventReports.eventId, params.eventId))
        .limit(1);

      if (existingReport) {
        await tx
          .update(eventReports)
          .set({
            actualFundUsed: String(params.input.actualFundUsed ?? 0),
            fundingSource: params.input.fundingSource,
            fundNotes: params.input.fundNotes?.trim() || null,
            studentCount: params.input.studentCount ?? 0,
            facultyCount: params.input.facultyCount ?? 0,
            externalCount: params.input.externalCount ?? 0,
            summary: params.input.summary.trim(),
            outcomes: params.input.outcomes.trim(),
            evidenceUrl: params.input.evidenceUrl?.trim() || null,
            submittedBy: params.actorSession.userId,
            updatedAt: now,
          })
          .where(eq(eventReports.id, existingReport.id));
      } else {
        await tx.insert(eventReports).values({
          eventId: params.eventId,
          actualFundUsed: String(params.input.actualFundUsed ?? 0),
          fundingSource: params.input.fundingSource,
          fundNotes: params.input.fundNotes?.trim() || null,
          studentCount: params.input.studentCount ?? 0,
          facultyCount: params.input.facultyCount ?? 0,
          externalCount: params.input.externalCount ?? 0,
          summary: params.input.summary.trim(),
          outcomes: params.input.outcomes.trim(),
          evidenceUrl: params.input.evidenceUrl?.trim() || null,
          submittedBy: params.actorSession.userId,
          submittedAt: now,
          updatedAt: now,
        });
      }

      await tx
        .delete(eventMentors)
        .where(
          and(
            eq(eventMentors.eventId, params.eventId),
            eq(eventMentors.phase, "confirmed")
          )
        );

      if (params.input.confirmedMentors.length > 0) {
        await tx.insert(eventMentors).values(
          params.input.confirmedMentors.map((m) => ({
            eventId: params.eventId,
            name: m.name.trim(),
            roleTitle: m.roleTitle.trim(),
            organization: m.organization.trim(),
            mentorType: m.mentorType,
            phase: "confirmed",
          }))
        );
      }

      const isExecutiveClosingCollegeEvent =
        eventRow.originType === "college" &&
        (params.actorSession.isPrincipal || params.actorSession.isVicePrincipal);

      const nextStatus = isExecutiveClosingCollegeEvent
        ? "completed"
        : "pending_report_verification";

      await tx
        .update(events)
        .set({
          status: nextStatus,
          updatedAt: now,
        })
        .where(eq(events.id, params.eventId));

      await recordApprovalAudit(tx, {
        eventId: params.eventId,
        stage: "report_submit",
        action: "submitted",
        actorSession: params.actorSession,
      });

      if (isExecutiveClosingCollegeEvent) {
        await recordApprovalAudit(tx, {
          eventId: params.eventId,
          stage: "report_verify",
          action: "verified",
          actorSession: params.actorSession,
          remarks: "College event closed directly by Executive office.",
        });
        return { ok: true, data: { status: "completed" } };
      }

      if (eventRow.originType === "college") {
        const execUsers = await getExecutiveUserIds(tx);
        await dispatchNotifications(
          tx,
          execUsers.map((userId) => ({
            userId,
            eventId: params.eventId,
            type: "report_verify_pending",
            title: "College Event Report Ready for Verification",
            message: `Closure report for "${eventRow.title}" was submitted and awaits Principal/VP verification.`,
          }))
        );
        return { ok: true, data: { status: "pending_report_verification" } };
      }

      // Reset Stage 2 report verification flags on submission/resubmission
      await tx
        .update(eventStage2Approvals)
        .set({
          reportVerifyStatus: "pending",
          reportVerifiedBy: null,
          reportVerifiedAt: null,
          reportRemarks: null,
        })
        .where(eq(eventStage2Approvals.eventId, params.eventId));

      const stage2Rows = await tx
        .select({
          entityType: eventStage2Approvals.entityType,
          departmentId: eventStage2Approvals.departmentId,
          communityId: eventStage2Approvals.communityId,
        })
        .from(eventStage2Approvals)
        .where(eq(eventStage2Approvals.eventId, params.eventId));

      const stage2RowList = Array.isArray(stage2Rows) ? stage2Rows : [];
      const stage2Recipients = await getStage2NotificationUserIds(
        tx,
        stage2RowList.map((row) => ({
          entityType: row.entityType === "community" ? "community" : "department",
          departmentId: row.departmentId,
          communityId: row.communityId,
        }))
      );

      await dispatchNotifications(
        tx,
        stage2Recipients.map((userId) => ({
          userId,
          eventId: params.eventId,
          type: "report_verify_pending",
          title: "Closure Report Awaiting Verification",
          message: `Post-event closure report for "${eventRow.title}" was submitted for verification.`,
        }))
      );

      return { ok: true, data: { status: "pending_report_verification" } };
    })
  );
}

/**
 * Verifies or requests revisions on a submitted closure report.
 * Supports parallel co-host verification (`hod` / `fic`) and executive verification (`principal` / `vice_principal`).
 */
export async function verifyClosureReport(params: {
  eventId: string;
  actorSession: AuthSession;
  scope: "hod" | "fic" | "executive";
  decision: "verify" | "request_revision";
  remarks?: string | null;
  reportVersion?: string | null;
}): Promise<WorkflowActionResult<{ status: string; allVerified: boolean }>> {
  if (
    params.decision === "request_revision" &&
    (!params.remarks || params.remarks.trim().length < 5)
  ) {
    return {
      ok: false,
      status: 400,
      error: "Revision remarks (minimum 5 characters) are mandatory.",
    };
  }

  if (
    params.scope === "executive" &&
    !params.actorSession.isPrincipal &&
    !params.actorSession.isVicePrincipal
  ) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: Principal or Vice Principal privileges required.",
    };
  }

  const ownedIds =
    params.scope === "hod"
      ? params.actorSession.hodDepartments.map((d) => d.id)
      : params.scope === "fic"
      ? params.actorSession.ficCommunities.map((c) => c.id)
      : [];

  if (params.scope !== "executive" && ownedIds.length === 0) {
    return {
      ok: false,
      status: 403,
      error:
        params.scope === "hod"
          ? "Forbidden: You are not currently assigned as HOD or active Acting HOD."
          : "Forbidden: You are not assigned as Faculty-in-Charge (FIC).",
    };
  }

  return withDbRetry((client) =>
    client.transaction(async (tx) => {
      const [eventRow] = await tx
        .select()
        .from(events)
        .where(eq(events.id, params.eventId))
        .for("update")
        .limit(1);

      if (!eventRow) {
        return { ok: false, status: 404, error: "Event not found." };
      }

      const canExecutiveReopen =
        params.scope === "executive" &&
        params.decision === "request_revision" &&
        eventRow.status === "completed";

      if (
        eventRow.status !== "pending_report_verification" &&
        !canExecutiveReopen
      ) {
        return {
          ok: false,
          status: 409,
          error: `Event is currently '${eventRow.status}' and not awaiting report verification.`,
        };
      }

      const [reportRow] = await tx
        .select({
          updatedAt: eventReports.updatedAt,
          submittedAt: eventReports.submittedAt,
        })
        .from(eventReports)
        .where(eq(eventReports.eventId, params.eventId))
        .limit(1);

      if (!reportRow) {
        return {
          ok: false,
          status: 409,
          error: "No closure report found for this event.",
        };
      }

      if (params.reportVersion) {
        const currentVersion = (
          reportRow.updatedAt ?? reportRow.submittedAt
        ).toISOString();
        if (params.reportVersion !== currentVersion) {
          return {
            ok: false,
            status: 409,
            error:
              "This closure report was updated by the organizer after you opened it. Please refresh and review the latest version.",
          };
        }
      }

      const now = new Date();
      const recipientIds = Array.from(
        new Set(
          [eventRow.createdBy, eventRow.coordinatorId].filter((id): id is string =>
            Boolean(id)
          )
        )
      );

      if (params.scope === "executive") {
        if (params.decision === "request_revision") {
          const reason = params.remarks!.trim();
          if (eventRow.status === "completed") {
            await tx
              .update(events)
              .set({ status: "pending_report_verification", updatedAt: now })
              .where(eq(events.id, params.eventId));
          }

          await tx
            .update(eventReports)
            .set({ updatedAt: now })
            .where(eq(eventReports.eventId, params.eventId));

          await tx
            .update(eventStage2Approvals)
            .set({
              reportVerifyStatus: "pending",
              reportVerifiedBy: null,
              reportVerifiedAt: null,
              reportRemarks: null,
            })
            .where(eq(eventStage2Approvals.eventId, params.eventId));

          await recordApprovalAudit(tx, {
            eventId: params.eventId,
            stage: "report_verify",
            action: "revision_requested",
            actorSession: params.actorSession,
            remarks: reason,
          });

          await dispatchNotifications(
            tx,
            recipientIds.map((userId) => ({
              userId,
              eventId: params.eventId,
              type: "report_revision_requested",
              title: "Closure Report Revision Requested",
              message: `Executive review requested revisions for "${eventRow.title}": ${reason}`,
            }))
          );

          const stage2Rows = await tx
            .select({
              entityType: eventStage2Approvals.entityType,
              departmentId: eventStage2Approvals.departmentId,
              communityId: eventStage2Approvals.communityId,
            })
            .from(eventStage2Approvals)
            .where(eq(eventStage2Approvals.eventId, params.eventId));

          const stage2RowList = Array.isArray(stage2Rows) ? stage2Rows : [];
          const stage2Recipients = await getStage2NotificationUserIds(
            tx,
            stage2RowList.map((row) => ({
              entityType: row.entityType === "community" ? "community" : "department",
              departmentId: row.departmentId,
              communityId: row.communityId,
            }))
          );
          await dispatchNotifications(
            tx,
            stage2Recipients.map((userId) => ({
              userId,
              eventId: params.eventId,
              type: "report_revision_requested",
              title: "Closure Report Revision Requested",
              message: `Executive review requested revisions for "${eventRow.title}": ${reason}`,
            }))
          );

          return {
            ok: true,
            data: { status: "pending_report_verification", allVerified: false },
          };
        }

        await tx
          .update(events)
          .set({ status: "completed", updatedAt: now })
          .where(eq(events.id, params.eventId));

        await recordApprovalAudit(tx, {
          eventId: params.eventId,
          stage: "report_verify",
          action: "verified",
          actorSession: params.actorSession,
          remarks: params.remarks,
        });

        await dispatchNotifications(
          tx,
          recipientIds.map((userId) => ({
            userId,
            eventId: params.eventId,
            type: "report_completed",
            title: "Event Closure Report Verified",
            message: `"${eventRow.title}" closure report was verified and locked for filing.`,
          }))
        );

        return { ok: true, data: { status: "completed", allVerified: true } };
      }

      const stage2Rows = await tx
        .select()
        .from(eventStage2Approvals)
        .where(eq(eventStage2Approvals.eventId, params.eventId))
        .for("update");

      const ownedSet = new Set(ownedIds);
      const matchingRows = stage2Rows.filter((row) =>
        params.scope === "hod"
          ? row.entityType === "department" &&
            row.departmentId &&
            ownedSet.has(row.departmentId)
          : row.entityType === "community" &&
            row.communityId &&
            ownedSet.has(row.communityId)
      );

      if (matchingRows.length === 0) {
        return {
          ok: false,
          status: 403,
          error: "Your department/community is not a host for this event.",
        };
      }

      const pendingMatches = matchingRows.filter(
        (row) => row.reportVerifyStatus !== "verified"
      );
      if (pendingMatches.length === 0) {
        return {
          ok: false,
          status: 409,
          error: "Report verification for your unit has already been completed.",
        };
      }

      if (params.decision === "request_revision") {
        const reason = params.remarks!.trim();
        await tx
          .update(eventStage2Approvals)
          .set({
            reportVerifyStatus: "revision_requested",
            reportVerifiedBy: params.actorSession.userId,
            reportVerifiedAt: now,
            reportRemarks: reason,
          })
          .where(
            inArray(
              eventStage2Approvals.id,
              pendingMatches.map((r) => r.id)
            )
          );

        await recordApprovalAudit(tx, {
          eventId: params.eventId,
          stage: "report_verify",
          action: "revision_requested",
          actorSession: params.actorSession,
          remarks: reason,
        });

        await dispatchNotifications(
          tx,
          recipientIds.map((userId) => ({
            userId,
            eventId: params.eventId,
            type: "report_revision_requested",
            title: "Closure Report Revision Requested",
            message: `"${eventRow.title}" closure report needs updates: ${reason}`,
          }))
        );

        const execUsers = await getExecutiveUserIds(tx);
        await dispatchNotifications(
          tx,
          execUsers.map((userId) => ({
            userId,
            eventId: params.eventId,
            type: "report_revision_requested",
            title: "Closure Report Revision Requested",
            message: `"${eventRow.title}" was returned for revisions by ${params.scope === "fic" ? "FIC" : "HOD"} review.`,
          }))
        );

        return {
          ok: true,
          data: { status: "pending_report_verification", allVerified: false },
        };
      }

      await tx
        .update(eventStage2Approvals)
        .set({
          reportVerifyStatus: "verified",
          reportVerifiedBy: params.actorSession.userId,
          reportVerifiedAt: now,
          reportRemarks: params.remarks?.trim() || null,
        })
        .where(
          inArray(
            eventStage2Approvals.id,
            pendingMatches.map((r) => r.id)
          )
        );

      await recordApprovalAudit(tx, {
        eventId: params.eventId,
        stage: "report_verify",
        action: "verified",
        actorSession: params.actorSession,
        remarks: params.remarks,
      });

      const verifiedIds = new Set(pendingMatches.map((r) => r.id));
      const allVerified = stage2Rows.every(
        (r) => verifiedIds.has(r.id) || r.reportVerifyStatus === "verified"
      );

      if (allVerified) {
        const execUsers = await getExecutiveUserIds(tx);
        await dispatchNotifications(
          tx,
          execUsers.map((userId) => ({
            userId,
            eventId: params.eventId,
            type: "report_verify_pending",
            title: "Closure Report Awaiting Final Approval",
            message: `"${eventRow.title}" was verified by all participating hosts and awaits Principal/VP approval.`,
          }))
        );

        await recordApprovalAudit(tx, {
          eventId: params.eventId,
          stage: "report_forward",
          action: "forwarded",
          actorSession: params.actorSession,
          remarks: "All participating hosts verified the closure report.",
        });

        return {
          ok: true,
          data: { status: "pending_report_verification", allVerified: true },
        };
      }

      return {
        ok: true,
        data: { status: "pending_report_verification", allVerified: false },
      };
    })
  );
}

/**
 * Shared HTTP handler for HOD, FIC, and Executive report verification endpoints.
 */
export async function handleReportVerifyPatch(
  request: Request,
  eventId: string,
  scope: "hod" | "fic" | "executive"
): Promise<NextResponse> {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isValidUuid(eventId)) {
    return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = ReportVerifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid verification payload" },
      { status: 400 }
    );
  }

  const result = await verifyClosureReport({
    eventId,
    actorSession: session,
    scope,
    decision: parsed.data.decision,
    remarks: parsed.data.remarks,
    reportVersion: parsed.data.reportVersion,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  safeRevalidatePath("/fic");
  safeRevalidatePath("/hod");
  safeRevalidatePath("/principal");
  safeRevalidatePath("/lead");
  safeRevalidatePath(`/reports/events/${eventId}`);

  return NextResponse.json({ success: true, ...result.data });
}
