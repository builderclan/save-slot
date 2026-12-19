import { format, parseISO } from "date-fns";
import type {
  EventApprovalEntry,
  EventStage2Approval,
} from "@/types/database";

export interface ApprovalRow {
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
  fallbackTimestamp: string,
): ApprovalRow[] {
  const auditedCounts = new Map<string, number>();

  for (const approval of approvals) {
    if (!approval.actor_id) continue;

    const key = `${approval.stage}:${approval.actor_id}`;
    auditedCounts.set(key, (auditedCounts.get(key) ?? 0) + 1);
  }

  const stage2Rows: ApprovalRow[] = [];

  for (const approval of stage2Approvals) {
    if (!approval.approved_at) continue;

    const stage = `stage2_${approval.entity_type === "department" ? "hod" : "fic"}`;
    const key = approval.approved_by
      ? `${stage}:${approval.approved_by}`
      : null;
    const matchingAuditCount = key ? auditedCounts.get(key) ?? 0 : 0;

    if (key && matchingAuditCount > 0) {
      if (matchingAuditCount === 1) {
        auditedCounts.delete(key);
      } else {
        auditedCounts.set(key, matchingAuditCount - 1);
      }
      continue;
    }

    stage2Rows.push({
      id: approval.id,
      stage,
      action:
        approval.approval_status === "approved"
          ? "approved"
          : approval.approval_status === "rejected"
            ? "rejected"
            : "pending",
      actorName: approval.entity_name ?? approval.entity_code ?? null,
      actorRole: approval.entity_type === "department" ? "HOD" : "FIC",
      timestamp: approval.approved_at ?? fallbackTimestamp,
      remarks: approval.approval_remarks ?? null,
    });
  }

  const approvalChainRows = approvals.map((approval) => ({
    id: approval.id,
    stage: approval.stage,
    action: approval.action,
    actorName: approval.actor_name_snapshot,
    actorRole: approval.actor_role_snapshot,
    timestamp: approval.created_at,
    remarks: approval.remarks,
  }));

  return [...stage2Rows, ...approvalChainRows];
}

interface ApprovalLogTableProps {
  rows: ApprovalRow[];
}

const STAGE_LABEL: Record<string, string> = {
  submission: "Event Proposal",
  stage2_hod: "Stage 2 — HOD",
  stage2_fic: "Stage 2 — FIC",
  executive: "Executive (Principal / VP)",
  report_fic: "Report — FIC",
  report_hod: "Report — HOD",
  report_executive: "Report — Principal",
};

const ACTION_LABEL: Record<string, string> = {
  approved: "Approved",
  rejected: "Returned",
  needs_revision: "Revision Requested",
  submitted: "Submitted",
  cancelled: "Cancelled",
  rescheduled: "Rescheduled",
};

export function ApprovalLogTable({ rows }: ApprovalLogTableProps) {
  if (!rows || rows.length === 0) {
    return (
      <p className="text-xs text-zinc-400 italic">No approval records.</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px] border-collapse">
      <thead>
        <tr className="bg-zinc-50 border-b border-zinc-200">
          <th className="text-left py-1.5 px-2 font-semibold text-zinc-700">Stage</th>
          <th className="text-left py-1.5 px-2 font-semibold text-zinc-700">Action</th>
          <th className="text-left py-1.5 px-2 font-semibold text-zinc-700">By</th>
          <th className="text-left py-1.5 px-2 font-semibold text-zinc-700">Date &amp; Time</th>
          <th className="text-left py-1.5 px-2 font-semibold text-zinc-700">Remarks</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-zinc-100">
            <td className="py-1.5 px-2 text-zinc-700">
              {STAGE_LABEL[row.stage] ?? row.stage}
            </td>
            <td className="py-1.5 px-2">
              <span
                className={`font-semibold ${
                  row.action === "approved"
                    ? "text-emerald-700"
                    : row.action === "rejected" || row.action === "needs_revision"
                    ? "text-rose-700"
                    : "text-zinc-700"
                }`}
              >
                {ACTION_LABEL[row.action] ?? row.action}
              </span>
            </td>
            <td className="py-1.5 px-2 text-zinc-600">
              <span className="block">{row.actorName ?? "—"}</span>
              {row.actorRole && (
                <span
                  className={`text-[10px] text-zinc-400 ${
                    row.actorRole.toLowerCase() === "hod" ||
                    row.actorRole.toLowerCase() === "fic"
                      ? ""
                      : "capitalize"
                  }`}
                >
                  {row.actorRole.toLowerCase() === "hod"
                    ? "HOD"
                    : row.actorRole.toLowerCase() === "fic"
                    ? "FIC"
                    : row.actorRole}
                </span>
              )}
            </td>
            <td className="py-1.5 px-2 text-zinc-500 whitespace-nowrap">
              {format(parseISO(row.timestamp), "dd MMM yyyy, h:mm a")}
            </td>
            <td className="py-1.5 px-2 text-zinc-500 max-w-[160px] leading-snug">
              {row.remarks ?? "—"}
            </td>
          </tr>
        ))}
      </tbody>
      </table>
    </div>
  );
}
