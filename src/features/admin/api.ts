import { apiClient } from "@/lib/api-client";
import type {
  AdminCommunityRow,
  AdminUserRow,
  CampusEvent,
  CollegeSettings,
  CommunityDetailResponse,
  Department,
  DepartmentDetailResponse,
} from "@/types/database";
import type {
  AdminEventSummary,
  AdminSystemSummary,
} from "@/features/admin/utils/event-archive";
import type {
  CreateCommunityInput,
  CreateDepartmentInput,
  CreateUserInput,
  UpdateCollegeSettingsInput,
  UpdateCommunityFullInput,
  UpdateDepartmentInput,
  UpdateUserInput,
} from "@/lib/validations";

export const adminApi = {
  // College Settings
  getSettings(): Promise<{ settings: CollegeSettings | null }> {
    return apiClient.get<{ settings: CollegeSettings | null }>("/api/admin/settings");
  },

  updateSettings(
    data: UpdateCollegeSettingsInput
  ): Promise<{ success: boolean; settings: CollegeSettings }> {
    return apiClient.patch<{ success: boolean; settings: CollegeSettings }>(
      "/api/admin/settings",
      data
    );
  },

  // Departments
  getDepartments(params?: {
    limit?: number;
    cursor?: string | null;
    search?: string;
  }): Promise<{
    departments: Department[];
    nextCursor?: string | null;
    hasMore?: boolean;
  }> {
    return apiClient.get<{
      departments: Department[];
      nextCursor?: string | null;
      hasMore?: boolean;
    }>("/api/admin/departments", {
      params: params
        ? { ...params, cursor: params.cursor || undefined }
        : undefined,
    });
  },

  getDepartment(id: string): Promise<DepartmentDetailResponse> {
    return apiClient.get<DepartmentDetailResponse>(`/api/admin/departments/${id}`);
  },

  createDepartment(
    data: CreateDepartmentInput
  ): Promise<{ success: boolean; department: Department }> {
    return apiClient.post<{ success: boolean; department: Department }>(
      "/api/admin/departments",
      data
    );
  },

  updateDepartment(
    id: string,
    data: UpdateDepartmentInput
  ): Promise<{ success: boolean; department: Department }> {
    return apiClient.patch<{ success: boolean; department: Department }>(
      `/api/admin/departments/${id}`,
      data
    );
  },

  deleteDepartment(id: string): Promise<{ success: boolean }> {
    return apiClient.delete<{ success: boolean }>(`/api/admin/departments/${id}`);
  },

  // Event cleanup (IT/Ops cancel & delete — zero approval powers)
  cancelEvent(
    eventId: string,
    cancellationReason: string
  ): Promise<{ success: boolean; event: CampusEvent }> {
    return apiClient.post<{ success: boolean; event: CampusEvent }>(
      `/api/admin/events/${eventId}/cancel`,
      { cancellationReason }
    );
  },

  deleteEvent(eventId: string): Promise<{ success: boolean }> {
    return apiClient.delete<{ success: boolean }>(`/api/admin/events/${eventId}`);
  },

  getEvents(params?: {
    scope?: "active" | "archive" | "all";
    group?: "attention" | "upcoming";
    status?: "all" | "published" | "pending" | "rejected";
    category?: string;
    search?: string;
    sortDir?: "asc" | "desc";
    limit?: number;
    cursor?: string | null;
  }): Promise<{
    events: CampusEvent[];
    nextCursor: string | null;
    hasMore: boolean;
  }> {
    return apiClient.get<{
      events: CampusEvent[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("/api/admin/events", {
      params: {
        ...params,
        cursor: params?.cursor || undefined,
      },
    });
  },

  getSummary(): Promise<AdminSystemSummary> {
    return apiClient.get<AdminSystemSummary>("/api/admin/summary");
  },

  getEventSummary(): Promise<AdminEventSummary> {
    return apiClient.get<AdminEventSummary>("/api/admin/events/summary");
  },

  // User Management
  getUsers(params?: {
    limit?: number;
    cursor?: string | null;
    search?: string;
    role?: string;
  }): Promise<{
    users: AdminUserRow[];
    nextCursor?: string | null;
    hasMore?: boolean;
  }> {
    return apiClient.get<{
      users: AdminUserRow[];
      nextCursor?: string | null;
      hasMore?: boolean;
    }>("/api/admin/users", {
      params: params
        ? { ...params, cursor: params.cursor || undefined }
        : undefined,
    });
  },

  createUser(data: CreateUserInput): Promise<{ user: AdminUserRow }> {
    return apiClient.post<{ user: AdminUserRow }>("/api/admin/users", data);
  },

  updateUser(id: string, data: UpdateUserInput): Promise<{ user: AdminUserRow }> {
    return apiClient.patch<{ user: AdminUserRow }>(`/api/admin/users/${id}`, data);
  },

  deleteUser(id: string): Promise<{ success: boolean }> {
    return apiClient.delete<{ success: boolean }>(`/api/admin/users/${id}`);
  },

  // Community Management
  getCommunities(params?: {
    limit?: number;
    cursor?: string | null;
    search?: string;
    scope?: "all" | "internal" | "external";
  }): Promise<{
    communities: AdminCommunityRow[];
    nextCursor?: string | null;
    hasMore?: boolean;
  }> {
    return apiClient.get<{
      communities: AdminCommunityRow[];
      nextCursor?: string | null;
      hasMore?: boolean;
    }>("/api/admin/communities", {
      params: params
        ? { ...params, cursor: params.cursor || undefined }
        : undefined,
    });
  },

  getCommunity(id: string): Promise<CommunityDetailResponse> {
    return apiClient.get<CommunityDetailResponse>(`/api/admin/communities/${id}`);
  },

  createCommunity(data: CreateCommunityInput): Promise<{ community: AdminCommunityRow }> {
    return apiClient.post<{ community: AdminCommunityRow }>("/api/admin/communities", data);
  },

  updateCommunity(
    id: string,
    data: UpdateCommunityFullInput
  ): Promise<{ community: AdminCommunityRow }> {
    return apiClient.patch<{ community: AdminCommunityRow }>(
      `/api/admin/communities/${id}`,
      data
    );
  },

  deleteCommunity(id: string): Promise<{ success: boolean }> {
    return apiClient.delete<{ success: boolean }>(`/api/admin/communities/${id}`);
  },
};
