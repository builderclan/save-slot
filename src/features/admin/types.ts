export type AdminTab =
  | "overview"
  | "departments"
  | "communities"
  | "users"
  | "venues"
  | "settings"
  | "all-events"
  | "archive";

export type CommunityMemberRole = "lead" | "fic" | "member";

export interface CommunityAssignmentPayload {
  communityId: string;
  role: CommunityMemberRole;
}

const ADMIN_EVENT_STATUS_LABELS: Record<string, string> = {
  published: "Published",
  pending_executive: "Pending Executive",
  pending_report_verification: "Pending Report",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
  draft: "Draft",
};

export function getAdminEventStatusLabel(
  status: string,
  stage2Label: "Pending FIC" | "Pending HOD",
): string {
  if (status === "pending_stage2") return stage2Label;
  return ADMIN_EVENT_STATUS_LABELS[status] ?? status.replaceAll("_", " ");
}
