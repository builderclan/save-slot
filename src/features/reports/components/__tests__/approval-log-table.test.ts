import { describe, expect, it } from "vitest";
import type {
  EventApprovalEntry,
  EventStage2Approval,
} from "@/types/database";
import { renderToString } from "react-dom/server";
import React from "react";
import { ApprovalLogTable, buildApprovalLogRows } from "../approval-log-table";

function makeStage2Approval(
  id: string,
  entityType: EventStage2Approval["entity_type"],
  approvedBy: string | null,
  entityName: string,
  approvalStatus: EventStage2Approval["approval_status"] = "approved",
): EventStage2Approval {
  return {
    id,
    event_id: "event-1",
    entity_type: entityType,
    department_id: entityType === "department" ? `department-${id}` : null,
    community_id: entityType === "community" ? `community-${id}` : null,
    is_primary: false,
    approval_status: approvalStatus,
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
  actorId: string | null,
  actorName: string,
  action: EventApprovalEntry["action"] = "approved",
): EventApprovalEntry {
  return {
    id,
    event_id: "event-1",
    stage,
    action,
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
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.actorName)).toEqual([
      "Department B",
      "HOD A",
    ]);
  });

  it("does not suppress an approved fallback row with an earlier rejected audit entry by the same actor", () => {
    const rows = buildApprovalLogRows(
      [makeAuditEntry("audit-rej", "stage2_hod", "hod-a", "HOD A", "rejected")],
      [makeStage2Approval("dept-a", "department", "hod-a", "Department A", "approved")],
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => `${row.actorName}:${row.action}`)).toEqual([
      "Department A:approved",
      "HOD A:rejected",
    ]);
  });

  it("deduplicates a matching stage/action pair when both actor_id and approved_by are null after user deletion", () => {
    const rows = buildApprovalLogRows(
      [makeAuditEntry("audit-del", "stage2_hod", null, "Former HOD", "approved")],
      [makeStage2Approval("dept-a", "department", null, "Department A", "approved")],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorName).toBe("Former HOD");
  });

  it("keeps both fallback rows when multiple deleted approvers are ambiguous", () => {
    const rows = buildApprovalLogRows(
      [makeAuditEntry("audit-a", "stage2_hod", null, "Former HOD A", "approved")],
      [
        makeStage2Approval("dept-b", "department", null, "Department B", "approved"),
        makeStage2Approval("dept-a", "department", null, "Department A", "approved"),
      ],
    );

    expect(rows.map((row) => row.actorName)).toEqual([
      "Department B",
      "Department A",
      "Former HOD A",
    ]);
  });

  it("formats notice override stage and action labels in ApprovalLogTable", () => {
    const rows = buildApprovalLogRows(
      [
        {
          ...makeAuditEntry("audit-ovr", "override", "principal-1", "Principal", "overridden" as EventApprovalEntry["action"]),
          remarks: "Urgent institutional override",
        },
      ],
      [],
    );
    const html = renderToString(React.createElement(ApprovalLogTable, { rows }));
    expect(html).toContain("Notice Override");
    expect(html).toContain("Overridden");
    expect(html).toContain("text-amber-700");
  });
});
