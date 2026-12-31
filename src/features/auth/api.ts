import { apiClient } from "@/lib/api-client";
import type { LoginInput, ForgotPasswordInput, ResetPasswordInput } from "@/lib/validations";

export interface ResetPasswordConfirmPayload extends ResetPasswordInput {
  code?: string;
}

export interface LoginResponse {
  success: boolean;
  user: {
    id: string;
    email?: string;
    fullName?: string;
    role: string;
  };
  redirectUrl: string;
}

export const authApi = {
  login(credentials: LoginInput): Promise<LoginResponse> {
    return apiClient.post<LoginResponse>("/api/auth/login", credentials);
  },

  requestPasswordReset(payload: ForgotPasswordInput): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>("/api/auth/reset-password/request", payload);
  },

  confirmPasswordReset(payload: ResetPasswordConfirmPayload): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>("/api/auth/reset-password/confirm", payload);
  },
};
