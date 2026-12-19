import type { EventApprovalEntry, EventStage2Approval } from "@/types/database";

export interface ApprovalLogRow {
  id: string;
  stage: string;
  action: string;
  actorName?: string | null;
  actorRole?: string | null;
  timestamp: string;
  remarks?: string | null;
}

export function buildApprovalLogRows(
  approvals: readonly EventApprovalEntry[],
  stage2Approvals: readonly EventStage2Approval[],
  fallbackTimestamp?: string
): ApprovalLogRow[] {
  const auditedStages = new Set(approvals.map((approval) => approval.stage));

  const legacyStage2Rows = stage2Approvals
    .filter((approval) => {
      const stage = `stage2_${approval.entity_type === "department" ? "hod" : "fic"}`;
      return Boolean(approval.approved_at) && !auditedStages.has(stage);
    })
    .map((approval) => ({
      id: approval.id,
      stage: `stage2_${approval.entity_type === "department" ? "hod" : "fic"}`,
      action:
        approval.approval_status === "approved"
          ? "approved"
          : approval.approval_status === "rejected"
            ? "rejected"
            : "pending",
      actorName: approval.entity_name ?? approval.entity_code ?? null,
      actorRole: approval.entity_type === "department" ? "HOD" : "FIC",
      timestamp: approval.approved_at ?? fallbackTimestamp ?? "",
      remarks: approval.approval_remarks ?? null,
    }));

  const auditRows = approvals.map((approval) => ({
    id: approval.id,
    stage: approval.stage,
    action: approval.action,
    actorName: approval.actor_name_snapshot,
    actorRole: approval.actor_role_snapshot,
    timestamp: approval.created_at,
    remarks: approval.remarks,
  }));

  return [...legacyStage2Rows, ...auditRows];
}
