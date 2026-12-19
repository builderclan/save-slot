import { describe, expect, it } from "vitest";
import type {
  EventApprovalEntry,
  EventStage2Approval,
} from "@/types/database";
import { buildApprovalLogRows } from "../approval-log-table";

function makeStage2Approval(
  id: string,
  entityType: EventStage2Approval["entity_type"],
  approvedBy: string,
  entityName: string,
): EventStage2Approval {
  return {
    id,
    event_id: "event-1",
    entity_type: entityType,
    department_id: entityType === "department" ? `department-${id}` : null,
    community_id: entityType === "community" ? `community-${id}` : null,
    is_primary: false,
    approval_status: "approved",
    approved_by: approvedBy,
    approved_at: "2026-12-01T10:00:00.000Z",
    approval_remarks: null,
    report_verify_status: "pending",
    report_verified_by: null,
    report_verified_at: null,
    report_remarks: null,
    entity_name: entityName,
  };
}

function makeAuditEntry(
  id: string,
  stage: string,
  actorId: string,
  actorName: string,
): EventApprovalEntry {
  return {
    id,
    event_id: "event-1",
    stage,
    action: "approved",
    actor_id: actorId,
    actor_name_snapshot: actorName,
    actor_role_snapshot: "hod",
    remarks: null,
    created_at: "2026-12-01T10:00:00.000Z",
  };
}

describe("buildApprovalLogRows", () => {
  it("deduplicates by stage and approver without hiding another department", () => {
    const rows = buildApprovalLogRows(
      [makeAuditEntry("audit-a", "stage2_hod", "hod-a", "HOD A")],
      [
        makeStage2Approval("dept-a", "department", "hod-a", "Department A"),
        makeStage2Approval("dept-b", "department", "hod-b", "Department B"),
      ],
      "2026-12-01T09:00:00.000Z",
    );

    expect(rows.map((row) => row.actorName)).toEqual([
      "Department B",
      "HOD A",
    ]);
  });

  it("keeps a fallback row when one audit entry covers multiple entities for the same approver", () => {
    const rows = buildApprovalLogRows(
      [makeAuditEntry("audit-a", "stage2_hod", "hod-a", "HOD A")],
      [
        makeStage2Approval("dept-a", "department", "hod-a", "Department A"),
        makeStage2Approval("dept-b", "department", "hod-a", "Department B"),
      ],
      "2026-12-01T09:00:00.000Z",
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.actorName)).toEqual([
      "Department B",
      "HOD A",
    ]);
  });
});
