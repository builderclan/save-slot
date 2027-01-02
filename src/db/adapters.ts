import {
  CampusEvent,
  CollegeSettings,
  Community,
  CommunityScope,
  AdminCommunityRow,
  Department,
  Venue,
  EventCategory,
  EventOriginType,
  EventStatus,
  EventStage2Approval,
  EventApprovalEntry,
  EventMentor,
  EventReport,
  NotificationItem,
  UserRole,
  UserProfile,
  AdminUserRow,
  UserCommunityAssignment,
  EventAudience,
} from "@/types/database";
import {
  formatAudienceLabels,
  legacyAudienceToSelection,
} from "@/lib/conflicts/audience";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";

const VALID_ROLES: UserRole[] = [
  "admin",
  "principal",
  "vice_principal",
  "hod",
  "fic",
  "staff",
  "lead",
];

function normalizeRole(role?: string | null): UserRole {
  if (role && VALID_ROLES.includes(role as UserRole)) {
    return role as UserRole;
  }
  return "lead";
}

function toIsoString(value?: Date | string | null): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : String(value);
}

export interface DrizzleCollegeSettingsRow {
  id: number;
  collegeName: string;
  shortCode: string;
  letterheadSubtitle?: string | null;
  logoUrl?: string | null;
  academicYearStartMonth: number;
  timezone: string;
  allowSundays?: boolean | null;
  campusOpenTime?: string | null;
  campusCloseTime?: string | null;
  leadTimeEnabled?: boolean | null;
  leadTimeDays?: number | null;
  updatedAt?: Date | string | null;
}

export function formatCollegeSettings(row: DrizzleCollegeSettingsRow): CollegeSettings {
  return {
    id: row.id,
    college_name: row.collegeName,
    short_code: row.shortCode,
    letterhead_subtitle: row.letterheadSubtitle ?? null,
    logo_url: row.logoUrl ?? null,
    academic_year_start_month: row.academicYearStartMonth,
    timezone: row.timezone,
    allow_sundays: row.allowSundays ?? false,
    campus_open_time:
      row.campusOpenTime === undefined ? "08:00" : row.campusOpenTime,
    campus_close_time:
      row.campusCloseTime === undefined ? "18:00" : row.campusCloseTime,
    lead_time_enabled: row.leadTimeEnabled ?? true,
    lead_time_days: row.leadTimeDays ?? DEFAULT_LEAD_TIME_DAYS,
    updated_at: toIsoString(row.updatedAt),
  };
}

export interface DrizzleDepartmentRow {
  id: string;
  name: string;
  code: string;
  hodUserId?: string | null;
  actingHodUserId?: string | null;
  isActingHodActive: boolean;
  actingHodToggledBy?: string | null;
  actingHodToggledAt?: Date | string | null;
  isActive: boolean;
  createdAt?: Date | string | null;
  hod?: { id: string; fullName: string; email: string } | null;
  actingHod?: { id: string; fullName: string; email: string } | null;
}

export function formatDepartment(row: DrizzleDepartmentRow): Department {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    hod_user_id: row.hodUserId ?? null,
    acting_hod_user_id: row.actingHodUserId ?? null,
    is_acting_hod_active: row.isActingHodActive,
    acting_hod_toggled_by: row.actingHodToggledBy ?? null,
    acting_hod_toggled_at: toIsoString(row.actingHodToggledAt) ?? null,
    is_active: row.isActive,
    created_at: toIsoString(row.createdAt),
    hod: row.hod
      ? { id: row.hod.id, full_name: row.hod.fullName, email: row.hod.email }
      : null,
    acting_hod: row.actingHod
      ? {
          id: row.actingHod.id,
          full_name: row.actingHod.fullName,
          email: row.actingHod.email,
        }
      : null,
  };
}

export interface DrizzleEventRow {
  id: string;
  originType?: string | null;
  communityId?: string | null;
  departmentId?: string | null;
  venueId?: string | null;
  coordinatorId?: string | null;
  referenceNumber?: string | null;
  academicYear?: string | null;
  title: string;
  slug: string;
  description: string;
  category: string;
  targetAudience?: string[] | null;
  audience?: EventAudience | null;
  tags?: string[] | null;
  startTime: Date | string;
  endTime: Date | string;
  timezone?: string | null;
  locationName: string;
  isVirtual?: boolean | null;
  virtualLink?: string | null;
  externalRegistrationUrl?: string | null;
  coverImageUrl?: string | null;
  estimatedBudget?: string | number | null;
  fundingSource?: string | null;
  isLeadTimeOverridden?: boolean | null;
  overrideReason?: string | null;
  status: string;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  createdBy?: string | null;
  reviewedBy?: string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
  community?: DrizzleCommunityRow | null;
  department?: DrizzleDepartmentRow | null;
  venue?: DrizzleVenueRow | null;
  creator?: {
    id: string;
    fullName?: string | null;
    email?: string | null;
    role?: string | null;
  } | null;
  reviewer?: {
    id: string;
    fullName?: string | null;
    email?: string | null;
    role?: string | null;
  } | null;
  stage2Approvals?: DrizzleStage2ApprovalRow[] | null;
  approvals?: DrizzleApprovalEntryRow[] | null;
  mentors?: DrizzleMentorRow[] | null;
  report?: DrizzleEventReportRow | null;
}

export interface DrizzleStage2ApprovalRow {
  id: string;
  eventId: string;
  entityType: string;
  departmentId?: string | null;
  communityId?: string | null;
  isPrimary: boolean;
  approvalStatus: string;
  approvedBy?: string | null;
  approvedAt?: Date | string | null;
  approvalRemarks?: string | null;
  reportVerifyStatus: string;
  reportVerifiedBy?: string | null;
  reportVerifiedAt?: Date | string | null;
  reportRemarks?: string | null;
  department?: { id: string; name: string; code: string } | null;
  community?: { id: string; name: string; code?: string | null } | null;
}

export interface DrizzleApprovalEntryRow {
  id: string;
  eventId: string;
  stage: string;
  action: string;
  actorId?: string | null;
  actorNameSnapshot: string;
  actorRoleSnapshot: string;
  remarks?: string | null;
  createdAt: Date | string;
}

export interface DrizzleMentorRow {
  id: string;
  eventId: string;
  name: string;
  roleTitle: string;
  organization: string;
  mentorType: string;
  phase: string;
}

export interface DrizzleEventReportRow {
  id: string;
  eventId: string;
  actualFundUsed: string | number;
  fundingSource: string;
  fundNotes?: string | null;
  studentCount: number;
  facultyCount: number;
  externalCount: number;
  summary: string;
  outcomes: string;
  evidenceUrl?: string | null;
  submittedBy?: string | null;
  submittedAt: Date | string;
  updatedAt?: Date | string | null;
}

export interface DrizzleNotificationRow {
  id: string;
  userId: string;
  eventId?: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date | string;
}

export function formatStage2Approval(row: DrizzleStage2ApprovalRow): EventStage2Approval {
  const entityName = row.department?.name || row.community?.name || undefined;
  const entityCode = row.department?.code || row.community?.code || undefined;
  return {
    id: row.id,
    event_id: row.eventId,
    entity_type: row.entityType === "community" ? "community" : "department",
    department_id: row.departmentId ?? null,
    community_id: row.communityId ?? null,
    is_primary: Boolean(row.isPrimary),
    approval_status: (row.approvalStatus as EventStage2Approval["approval_status"]) || "pending",
    approved_by: row.approvedBy ?? null,
    approved_at: toIsoString(row.approvedAt) ?? null,
    approval_remarks: row.approvalRemarks ?? null,
    report_verify_status:
      (row.reportVerifyStatus as EventStage2Approval["report_verify_status"]) || "pending",
    report_verified_by: row.reportVerifiedBy ?? null,
    report_verified_at: toIsoString(row.reportVerifiedAt) ?? null,
    report_remarks: row.reportRemarks ?? null,
    entity_name: entityName,
    entity_code: entityCode ?? undefined,
  };
}

export function formatApprovalEntry(row: DrizzleApprovalEntryRow): EventApprovalEntry {
  return {
    id: row.id,
    event_id: row.eventId,
    stage: row.stage,
    action: row.action,
    actor_id: row.actorId ?? null,
    actor_name_snapshot: row.actorNameSnapshot,
    actor_role_snapshot: row.actorRoleSnapshot,
    remarks: row.remarks ?? null,
    created_at: toIsoString(row.createdAt) ?? "",
  };
}

export function formatEventMentor(row: DrizzleMentorRow): EventMentor {
  return {
    id: row.id,
    event_id: row.eventId,
    name: row.name,
    role_title: row.roleTitle,
    organization: row.organization,
    mentor_type: row.mentorType === "internal" ? "internal" : "external",
    phase: row.phase === "confirmed" ? "confirmed" : "planned",
  };
}

export function formatEventReport(row: DrizzleEventReportRow): EventReport {
  return {
    id: row.id,
    event_id: row.eventId,
    actual_fund_used: Number(row.actualFundUsed || 0),
    funding_source: row.fundingSource,
    fund_notes: row.fundNotes ?? null,
    student_count: Number(row.studentCount || 0),
    faculty_count: Number(row.facultyCount || 0),
    external_count: Number(row.externalCount || 0),
    summary: row.summary,
    outcomes: row.outcomes,
    evidence_url: row.evidenceUrl ?? null,
    submitted_by: row.submittedBy ?? null,
    submitted_at: toIsoString(row.submittedAt) ?? "",
    updated_at: toIsoString(row.updatedAt),
  };
}

export function formatNotification(row: DrizzleNotificationRow): NotificationItem {
  return {
    id: row.id,
    user_id: row.userId,
    event_id: row.eventId ?? null,
    type: row.type,
    title: row.title,
    message: row.message,
    is_read: Boolean(row.isRead),
    created_at: toIsoString(row.createdAt) ?? "",
  };
}

export interface DrizzleVenueRow {
  id: string;
  name: string;
  building?: string | null;
  capacity?: number | null;
  address?: string | null;
  notes?: string | null;
  isActive?: boolean | null;
  createdAt?: Date | string | null;
}

/**
 * Maps Drizzle venue rows (camelCase) to frontend Venue contracts (snake_case).
 */
export function formatVenue(row: DrizzleVenueRow): Venue {
  const rowAny = row as unknown as Record<string, unknown>;
  return {
    id: row.id,
    name: row.name,
    building: row.building || (rowAny.building as string) || "",
    capacity: row.capacity ?? (rowAny.capacity as number) ?? null,
    address: row.address ?? (rowAny.address as string) ?? null,
    notes: row.notes ?? (rowAny.notes as string) ?? null,
    is_active: row.isActive ?? (rowAny.is_active as boolean) ?? true,
    created_at: toIsoString(row.createdAt ?? (rowAny.created_at as string | undefined)),
  };
}

export interface DrizzleCommunityRow {
  id: string;
  name: string;
  slug: string;
  code?: string | null;
  scope?: string | null;
  category?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  website?: string | null;
  instagram?: string | null;
  status?: string | null;
  applicantName?: string | null;
  applicantEmail?: string | null;
  rejectionReason?: string | null;
  reviewedAt?: Date | string | null;
  reviewedBy?: string | null;
  leadName?: string | null;
  leadEmail?: string | null;
  createdAt?: Date | string | null;
}

export interface DrizzleAdminCommunityRow extends DrizzleCommunityRow {
  leadId?: string | null;
  leadName?: string | null;
  leadEmail?: string | null;
  ficIds?: string[];
  ficNames?: string[];
  memberCount: number | string;
  eventCount: number | string;
}

/**
 * Maps Drizzle community rows (camelCase) to frontend Community contracts (snake_case).
 */
export function formatCommunity(row: DrizzleCommunityRow): Community {
  const commAny = row as unknown as Record<string, unknown>;
  const members = commAny.members as
    | Array<{ role?: string; user?: { fullName?: string; email?: string } }>
    | undefined;
  const leadMember = Array.isArray(members)
    ? members.find((m) => m.role === "lead")
    : undefined;
  const ficNames = Array.isArray(members)
    ? members
        .filter((m) => m.role === "fic" && m.user?.fullName)
        .map((m) => m.user!.fullName!)
    : undefined;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    code:
      row.code ||
      (commAny.code as string) ||
      row.slug.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toUpperCase(),
    scope: (row.scope === "external" ? "external" : "internal") as CommunityScope,
    category: (row.category as EventCategory) || (commAny.category as EventCategory) || "Social",
    description: row.description ?? undefined,
    logo_url: row.logoUrl ?? (commAny.logo_url as string) ?? undefined,
    banner_url: row.bannerUrl ?? (commAny.banner_url as string) ?? undefined,
    website: row.website ?? undefined,
    instagram: row.instagram ?? undefined,
    status: (row.status as "pending" | "approved" | "rejected") ?? undefined,
    applicant_name: row.applicantName ?? undefined,
    applicant_email: row.applicantEmail ?? undefined,
    rejection_reason: row.rejectionReason ?? undefined,
    lead_name:
      row.leadName ||
      (commAny.lead_name as string) ||
      leadMember?.user?.fullName ||
      undefined,
    lead_email:
      row.leadEmail ||
      (commAny.lead_email as string) ||
      leadMember?.user?.email ||
      undefined,
    fic_names: ficNames && ficNames.length > 0 ? ficNames : undefined,
    reviewed_at: toIsoString(row.reviewedAt),
    reviewed_by: row.reviewedBy ?? undefined,
    created_at: toIsoString(row.createdAt ?? (commAny.created_at as string | undefined)),
  };
}

export function formatAdminCommunity(row: DrizzleAdminCommunityRow): AdminCommunityRow {
  const formatted = formatCommunity(row);
  return {
    ...formatted,
    lead_id: row.leadId ?? null,
    lead_name: row.leadName ?? formatted.lead_name ?? null,
    lead_email: row.leadEmail ?? formatted.lead_email ?? null,
    fic_ids: row.ficIds ?? [],
    fic_names: row.ficNames ?? [],
    member_count: Number(row.memberCount || 0),
    event_count: Number(row.eventCount || 0),
  };
}

/**
 * Maps Drizzle event rows (camelCase) to frontend CampusEvent contracts (snake_case).
 */
export function formatCampusEvent(row: DrizzleEventRow): CampusEvent {
  const rowAny = row as unknown as Record<string, unknown>;
  const community = row.community && row.community.id ? formatCommunity(row.community) : undefined;
  const department =
    row.department && row.department.id ? formatDepartment(row.department) : undefined;
  const venue = row.venue && row.venue.id ? formatVenue(row.venue) : undefined;

  const creator =
    row.creator && row.creator.id
      ? {
          id: row.creator.id,
          full_name: row.creator.fullName || "",
          email: row.creator.email || undefined,
          role: normalizeRole(row.creator.role),
        }
      : undefined;

  const reviewer =
    row.reviewer && row.reviewer.id
      ? {
          id: row.reviewer.id,
          full_name: row.reviewer.fullName || "",
          email: row.reviewer.email || undefined,
          role: normalizeRole(row.reviewer.role),
        }
      : undefined;

  const rawStart = row.startTime ?? (rowAny.start_time as Date | string | undefined);
  const rawEnd = row.endTime ?? (rowAny.end_time as Date | string | undefined);
  const rawCreatedAt = row.createdAt ?? (rowAny.created_at as Date | string | undefined);
  const rawUpdatedAt = row.updatedAt ?? (rowAny.updated_at as Date | string | undefined);
  const rawBudget = row.estimatedBudget ?? (rowAny.estimated_budget as string | number | undefined);
  const originType = ((row.originType ?? (rowAny.origin_type as string)) || "community") as EventOriginType;
  const storedAudience = row.audience ?? (rowAny.audience as EventAudience | undefined);
  const audience = storedAudience
    ? storedAudience
    : legacyAudienceToSelection(
        row.targetAudience ?? (rowAny.target_audience as string[] | undefined),
        originType,
      );

  return {
    id: row.id,
    origin_type: originType,
    community_id: row.communityId !== undefined ? row.communityId : (rowAny.community_id as string | null),
    department_id:
      row.departmentId !== undefined ? row.departmentId : (rowAny.department_id as string | null),
    venue_id: row.venueId !== undefined ? row.venueId : (rowAny.venue_id as string | null),
    coordinator_id:
      row.coordinatorId !== undefined ? row.coordinatorId : (rowAny.coordinator_id as string | null),
    reference_number:
      row.referenceNumber !== undefined
        ? row.referenceNumber
        : (rowAny.reference_number as string | null),
    academic_year:
      row.academicYear !== undefined ? row.academicYear : (rowAny.academic_year as string | null),
    title: row.title,
    slug: row.slug,
    description: row.description,
    category: (row.category as EventCategory) || (rowAny.category as EventCategory),
    audience,
    target_audience: formatAudienceLabels(audience),
    tags: row.tags || (rowAny.tags as string[]) || [],
    start_time: toIsoString(rawStart) ?? "",
    end_time: toIsoString(rawEnd) ?? "",
    timezone: row.timezone || (rowAny.timezone as string) || undefined,
    location_name: row.locationName || (rowAny.location_name as string) || "",
    is_virtual: row.isVirtual ?? (rowAny.is_virtual as boolean) ?? false,
    virtual_link: row.virtualLink || (rowAny.virtual_link as string) || undefined,
    external_registration_url:
      row.externalRegistrationUrl || (rowAny.external_registration_url as string) || undefined,
    cover_image_url: row.coverImageUrl || (rowAny.cover_image_url as string) || undefined,
    estimated_budget: rawBudget !== undefined && rawBudget !== null ? Number(rawBudget) : 0,
    funding_source: row.fundingSource || (rowAny.funding_source as string) || "No Cost",
    is_lead_time_overridden:
      row.isLeadTimeOverridden ?? (rowAny.is_lead_time_overridden as boolean) ?? false,
    override_reason: row.overrideReason ?? (rowAny.override_reason as string | null) ?? null,
    status: (row.status as EventStatus) || (rowAny.status as EventStatus),
    rejection_reason: row.rejectionReason || (rowAny.rejection_reason as string) || undefined,
    cancellation_reason:
      row.cancellationReason || (rowAny.cancellation_reason as string) || undefined,
    created_by: row.createdBy || (rowAny.created_by as string) || undefined,
    reviewed_by: row.reviewedBy || (rowAny.reviewed_by as string) || undefined,
    created_at: toIsoString(rawCreatedAt),
    updated_at: toIsoString(rawUpdatedAt),
    community,
    department,
    venue,
    creator,
    reviewer,
    stage2_approvals: Array.isArray(row.stage2Approvals)
      ? row.stage2Approvals.map(formatStage2Approval)
      : undefined,
    approvals: Array.isArray(row.approvals)
      ? row.approvals.map(formatApprovalEntry)
      : undefined,
    mentors: Array.isArray(row.mentors)
      ? row.mentors.map(formatEventMentor)
      : undefined,
    report: row.report ? formatEventReport(row.report) : row.report === null ? null : undefined,
  };
}

const PUBLIC_EVENT_OMITTED_KEYS: (keyof CampusEvent)[] = [
  "virtual_link",
  "estimated_budget",
  "funding_source",
  "is_lead_time_overridden",
  "override_reason",
  "rejection_reason",
  "cancellation_reason",
  "created_by",
  "reviewed_by",
  "coordinator_id",
  "creator",
  "stage2_approvals",
  "approvals",
  "report",
];

/**
 * Strips funding, internal governance, and audit fields from a CampusEvent
 * before returning it to unauthenticated or public notice-board consumers.
 */
export function formatPublicCampusEvent(row: DrizzleEventRow): CampusEvent {
  const publicEvent = { ...formatCampusEvent(row) };
  for (const key of PUBLIC_EVENT_OMITTED_KEYS) {
    delete publicEvent[key];
  }
  return publicEvent;
}

export interface DrizzleUserRow {
  id: string;
  email: string;
  fullName: string;
  role: string;
  designation?: string | null;
  departmentId?: string | null;
  avatarUrl?: string | null;
  isActive?: boolean | null;
  createdAt?: Date | string | null;
}

export interface DrizzleAdminUserRow extends DrizzleUserRow {
  departmentName?: string | null;
  departmentCode?: string | null;
  communityId?: string | null;
  communityName?: string | null;
  communityMemberRole?: string | null;
  communityMemberships?: unknown;
}

export function formatUser(row: DrizzleUserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    full_name: row.fullName,
    role: normalizeRole(row.role),
    designation: row.designation ?? null,
    department_id: row.departmentId ?? null,
    avatar_url: row.avatarUrl ?? undefined,
    is_active: row.isActive ?? true,
    created_at: toIsoString(row.createdAt),
  };
}

function normalizeCommunityMemberships(
  raw: unknown,
  fallbackId?: string | null,
  fallbackName?: string | null,
  fallbackRole?: string | null
): UserCommunityAssignment[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  const normalized: UserCommunityAssignment[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const community_id = typeof rec.community_id === "string" ? rec.community_id : null;
    const community_name = typeof rec.community_name === "string" ? rec.community_name : null;
    const role = rec.role === "lead" || rec.role === "fic" || rec.role === "member" ? rec.role : null;
    if (community_id && community_name && role) {
      normalized.push({
        community_id,
        community_name,
        community_code: typeof rec.community_code === "string" ? rec.community_code : null,
        role,
      });
    }
  }

  if (normalized.length === 0 && fallbackId && fallbackName) {
    const role =
      fallbackRole === "lead" || fallbackRole === "fic" || fallbackRole === "member"
        ? fallbackRole
        : "member";
    normalized.push({
      community_id: fallbackId,
      community_name: fallbackName,
      community_code: null,
      role,
    });
  }

  return normalized;
}

export function resolveCommunityAssignments(
  communityAssignments: { communityId: string; role: "lead" | "fic" | "member" }[] | undefined,
  legacyCommunityId: string | null | undefined,
  legacyMemberRole: "lead" | "fic" | "member" | undefined,
  fallbackRole: string
): { communityId: string; role: "lead" | "fic" | "member" }[] | undefined {
  if (communityAssignments !== undefined) {
    const deduped = new Map<string, "lead" | "fic" | "member">();
    for (const item of communityAssignments) {
      const id = item.communityId.trim();
      if (id) deduped.set(id, item.role);
    }
    return Array.from(deduped.entries()).map(([communityId, role]) => ({
      communityId,
      role,
    }));
  }

  if (legacyCommunityId !== undefined) {
    const id = legacyCommunityId?.trim();
    if (!id) return [];
    const role = legacyMemberRole || (fallbackRole === "fic" ? "fic" : "lead");
    return [{ communityId: id, role }];
  }

  return undefined;
}

export function formatAdminUser(row: DrizzleAdminUserRow): AdminUserRow {
  const community_memberships = normalizeCommunityMemberships(
    row.communityMemberships,
    row.communityId,
    row.communityName,
    row.communityMemberRole
  );
  return {
    ...formatUser(row),
    department_name: row.departmentName ?? null,
    department_code: row.departmentCode ?? null,
    community_id: row.communityId ?? null,
    community_name: row.communityName ?? null,
    community_member_role:
      (row.communityMemberRole as "lead" | "fic" | "member" | null) ?? null,
    community_memberships,
  };
}
