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
