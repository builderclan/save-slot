import type { CampusEvent, CollegeSettings } from "@/types/database";

export interface DossierPayload {
  collegeSettings: CollegeSettings;
  event: CampusEvent;
  coordinator?: {
    id: string;
    full_name: string;
    email: string;
    role: string;
  } | null;
}

export interface BulkDossierPacketPayload {
  collegeSettings: CollegeSettings;
  dossiers: DossierPayload[];
  totalMatching: number;
  truncated: boolean;
  limit: number;
}

export interface SummaryRegisterFilters {
  academicYear?: string;
  startDate?: string;
  endDate?: string;
  originType?: "community" | "department" | "college";
  communityScope?: "internal" | "external";
  departmentId?: string;
  status?: string;
  search?: string;
}

export interface SummaryRegisterRow {
  id: string;
  reference_number: string | null;
  academic_year: string | null;
  title: string;
  origin_type: string;
  host_name: string;
  host_code: string | null;
  community_scope: string | null;
  category: string;
  venue_name: string | null;
  start_time: string;
  end_time: string;
  status: string;
  estimated_budget: number;
  actual_fund_used: number;
  funding_source: string;
  student_count: number;
  faculty_count: number;
  external_count: number;
  total_participants: number;
}

export interface SummaryRegisterPayload {
  collegeSettings: CollegeSettings;
  rows: SummaryRegisterRow[];
  totals: {
    totalEvents: number;
    totalParticipants: number;
    totalEstimatedBudget: number;
    totalActualFundUsed: number;
  };
  availableAcademicYears: string[];
}

export interface PublicVerifyPayload {
  reference_number: string;
  academic_year: string | null;
  title: string;
  origin_type: string;
  host_name: string;
  host_code: string | null;
  community_scope: string | null;
  category: string;
  start_time: string;
  end_time: string;
  location_name: string;
  venue_name: string | null;
  venue_building: string | null;
  status: string;
  is_lead_time_overridden: boolean;
  college_name: string;
  college_short_code: string;
  letterhead_subtitle: string | null;
  co_hosts: Array<{
    entity_type: "department" | "community";
    name: string;
    code: string | null;
  }>;
  approval_chain: Array<{
    id: string;
    stage: string;
    action: string;
    actor_name_snapshot: string;
    actor_role_snapshot: string;
    created_at: string;
  }>;
}

import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";

export function defaultCollegeSettings(): CollegeSettings {
  return {
    id: 1,
    college_name: "Albertian Institute of Science & Technology (AISAT)",
    short_code: "AISAT",
    letterhead_subtitle: "Affiliated to APJ Abdul Kalam Technological University",
    logo_url: null,
    academic_year_start_month: 7,
    timezone: DEFAULT_CAMPUS_TIMEZONE,
    lead_time_enabled: true,
    lead_time_days: DEFAULT_LEAD_TIME_DAYS,
  };
}
