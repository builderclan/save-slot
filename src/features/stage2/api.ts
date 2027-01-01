import { apiClient } from "@/lib/api-client";
import type { CampusEvent, Community, Department } from "@/types/database";

export interface Stage2QueueResponse {
  events: CampusEvent[];
  scopedDepartments: Department[];
  scopedCommunities: Community[];
}

export type Stage2EventsView =
  | "inbox"
  | "reports"
  | "reports_completed"
  | "history";

export type Stage2HistoryStatusFilter =
  | "all"
  | "active"
  | "completed"
  | "declined";

export interface Stage2SummaryResponse {
  inbox: number;
  reports: number;
  reportsCompleted: number;
  history: number;
  departments: number;
  communities: number;
  byEntity: Record<string, { total: number; pending: number }>;
}

export const stage2Api = {
  getQueue(scope: "hod" | "fic"): Promise<Stage2QueueResponse> {
    return apiClient.get<Stage2QueueResponse>(
      scope === "hod" ? "/api/hod/queue" : "/api/fic/queue"
    );
  },

  getSummary(scope: "hod" | "fic"): Promise<Stage2SummaryResponse> {
    return apiClient.get<Stage2SummaryResponse>(
      scope === "hod" ? "/api/hod/summary" : "/api/fic/summary"
    );
  },

  getEvents(
    scope: "hod" | "fic",
    params?: {
      view?: Stage2EventsView;
      status?: Stage2HistoryStatusFilter;
      search?: string;
      sortDir?: "asc" | "desc";
      limit?: number;
      cursor?: string | null;
    }
  ): Promise<{
    events: CampusEvent[];
    nextCursor: string | null;
    hasMore: boolean;
  }> {
    return apiClient.get(
      scope === "hod" ? "/api/hod/events" : "/api/fic/events",
      {
        params: params
          ? { ...params, cursor: params.cursor || undefined }
          : undefined,
      }
    );
  },

  approveEvent(
    scope: "hod" | "fic",
    eventId: string,
    remarks?: string
  ): Promise<{ success: boolean; status: string; allStage2Approved: boolean }> {
    const endpoint =
      scope === "hod"
        ? `/api/hod/events/${eventId}/approve`
        : `/api/fic/events/${eventId}/approve`;
    return apiClient.post(endpoint, { remarks: remarks || undefined });
  },

  rejectEvent(
    scope: "hod" | "fic",
    eventId: string,
    rejectionReason: string
  ): Promise<{ success: boolean; status: string }> {
    const endpoint =
      scope === "hod"
        ? `/api/hod/events/${eventId}/reject`
        : `/api/fic/events/${eventId}/reject`;
    return apiClient.post(endpoint, { rejectionReason });
  },

  toggleActingHod(
    departmentId: string,
    isActingHodActive: boolean
  ): Promise<{ success: boolean; department: Department }> {
    return apiClient.patch("/api/hod/acting-hod", {
      departmentId,
      isActingHodActive,
    });
  },

  verifyReport(
    scope: "hod" | "fic",
    eventId: string,
    decision: "verify" | "request_revision",
    remarks?: string,
    reportVersion?: string | null
  ): Promise<{ success: boolean; status: string; allVerified: boolean }> {
    const endpoint =
      scope === "hod"
        ? `/api/hod/events/${eventId}/report/verify`
        : `/api/fic/events/${eventId}/report/verify`;
    return apiClient.patch(endpoint, {
      decision,
      remarks,
      reportVersion: reportVersion || undefined,
    });
  },
};
