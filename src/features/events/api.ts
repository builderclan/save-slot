import { apiClient } from "@/lib/api-client";
import type { CampusEvent, Community, Department } from "@/types/database";
import type { WorkspaceEventInput } from "@/lib/validations";

export interface OverdueReportNotice {
  id: string;
  title: string;
  reference_number: string | null;
  start_time: string;
  end_time: string;
}

export interface GetEventsParams {
  status?: string;
  category?: string;
  community?: string;
  origin_type?: string;
  department_id?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  sort?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export const eventsApi = {
  getPublished(params?: GetEventsParams): Promise<{ events: CampusEvent[] }> {
    return apiClient.get<{ events: CampusEvent[] }>("/api/events", {
      params: {
        status: "published",
        ...params,
      },
    });
  },

  getEvents(params?: GetEventsParams): Promise<{ events: CampusEvent[] }> {
    return apiClient.get<{ events: CampusEvent[] }>("/api/events", {
      params: params as Record<
        string,
        string | number | boolean | undefined | null
      >,
    });
  },
};

export interface WorkspaceEventCounts {
  all: number;
  action: number;
  pending: number;
  draft: number;
  published: number;
  completed: number;
  cancelled: number;
}

export interface WorkspaceEventsParams {
  status?:
    | "all"
    | "action"
    | "pending"
    | "published"
    | "draft"
    | "completed"
    | "cancelled";
  category?: string;
  search?: string;
  communityId?: string;
  sortDir?: "asc" | "desc";
  sort?: "priority" | "date-desc" | "date-asc" | "created-desc" | "title-asc";
  limit?: number;
  cursor?: string | null;
}

export const workspaceApi = {
  getEvents(params?: WorkspaceEventsParams): Promise<{
    events: CampusEvent[];
    overdueReports: OverdueReportNotice[];
    nextCursor?: string | null;
    hasMore?: boolean;
    counts?: WorkspaceEventCounts;
  }> {
    return apiClient.get("/api/workspace/events", {
      params: params
        ? { ...params, cursor: params.cursor || undefined }
        : undefined,
    });
  },

  getEvent(id: string): Promise<{ event: CampusEvent }> {
    return apiClient.get<{ event: CampusEvent }>(`/api/workspace/events/${id}`);
  },

  propose(
    data: WorkspaceEventInput,
  ): Promise<{ success: boolean; event: CampusEvent }> {
    return apiClient.post<{ success: boolean; event: CampusEvent }>(
      "/api/workspace/events",
      data,
    );
  },

  update(
    id: string,
    data: WorkspaceEventInput,
  ): Promise<{ success: boolean; event: CampusEvent }> {
    return apiClient.put<{ success: boolean; event: CampusEvent }>(
      `/api/workspace/events/${id}`,
      data,
    );
  },

  submit(id: string): Promise<{ success: boolean; event: CampusEvent }> {
    return apiClient.post<{ success: boolean; event: CampusEvent }>(
      `/api/workspace/events/${id}/submit`,
    );
  },

  cancel(
    id: string,
    cancellationReason: string,
  ): Promise<{ success: boolean; event: CampusEvent }> {
    return apiClient.post<{ success: boolean; event: CampusEvent }>(
      `/api/workspace/events/${id}/cancel`,
      { cancellationReason },
    );
  },

  withdraw(id: string): Promise<{ success: boolean }> {
    return apiClient.delete<{ success: boolean }>(`/api/workspace/events/${id}`);
  },

  getDepartments(): Promise<{ departments: Department[] }> {
    return apiClient.get<{ departments: Department[] }>("/api/departments");
  },

  getCommunities(): Promise<{ communities: Community[] }> {
    return apiClient.get<{ communities: Community[] }>("/api/communities");
  },
};
