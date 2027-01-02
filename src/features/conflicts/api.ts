import { apiClient } from "@/lib/api-client";
import type { ConflictCheckResult } from "@/types/database";
import type { ConflictCheckInput } from "@/lib/validations";

export interface SchedulingPolicyResponse {
  policy: {
    leadTimeEnabled: boolean;
    leadTimeDays: number;
    timezone: string;
  };
}

export const conflictsApi = {
  check(payload: ConflictCheckInput): Promise<ConflictCheckResult> {
    return apiClient.post<ConflictCheckResult>("/api/conflicts/check", payload);
  },
  getSchedulingPolicy(): Promise<SchedulingPolicyResponse> {
    return apiClient.get<SchedulingPolicyResponse>("/api/policy/scheduling");
  },
};
