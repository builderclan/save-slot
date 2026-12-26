import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../route";

const mockGetUser = vi.fn();
const mockUpdateUser = vi.fn();
const mockSignOut = vi.fn();
const mockResolveAuthSessionForUser = vi.fn();
const mockConsumeRateLimit = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
      signOut: mockSignOut,
    },
  })),
}));

vi.mock("@/server/auth", () => ({
  resolveAuthSessionForUser: (...args: unknown[]) => mockResolveAuthSessionForUser(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  RESET_IP_POLICY: { maxAttempts: 10, windowMs: 900000, cooldownMs: 900000 },
  getClientIp: vi.fn(() => "127.0.0.1"),
  consumeRateLimit: (...args: unknown[]) => mockConsumeRateLimit(...args),
}));

describe("POST /api/auth/reset-password/confirm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveAuthSessionForUser.mockResolvedValue({ userId: "user-123" });
    mockConsumeRateLimit.mockResolvedValue({
      isLocked: false,
      remainingSeconds: 0,
      remainingMinutes: 0,
    });
  });

  it("returns 429 when IP rate limit is exceeded", async () => {
    mockConsumeRateLimit.mockResolvedValueOnce({
      isLocked: true,
      remainingSeconds: 120,
      remainingMinutes: 2,
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "newSecurePassword123",
        confirmPassword: "newSecurePassword123",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
  });

  it("returns 400 when passwords do not match", async () => {
    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "newPassword123",
        confirmPassword: "mismatchedPassword456",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("Passwords do not match");
  });

  it("returns 400 when password is under 10 characters", async () => {
    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "short1234",
        confirmPassword: "short1234",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("at least 10 characters");
  });

  it("returns 401 when user has no active recovery session", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid session" },
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "newSecurePassword123",
        confirmPassword: "newSecurePassword123",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toContain("expired or is invalid");
  });

  it("returns 403 and signs out when recovery user is inactive or not provisioned", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-inactive", email: "old@campus.edu" } },
      error: null,
    });
    mockResolveAuthSessionForUser.mockResolvedValueOnce(null);
    mockSignOut.mockResolvedValueOnce({ error: null });

    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "newSecurePassword123",
        confirmPassword: "newSecurePassword123",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(403);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockUpdateUser).not.toHaveBeenCalled();
    const data = await res.json();
    expect(data.error).toContain("Account is inactive or not provisioned");
  });

  it("returns 400 when Supabase updateUser fails", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "student@campus.edu" } },
      error: null,
    });
    mockUpdateUser.mockResolvedValueOnce({
      data: null,
      error: { message: "New password should be different from the old password." },
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "newSecurePassword123",
        confirmPassword: "newSecurePassword123",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("different from the old password");
  });

  it("successfully updates password and invalidates recovery session", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "student@campus.edu" } },
      error: null,
    });
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: { id: "user-123" } },
      error: null,
    });
    mockSignOut.mockResolvedValueOnce({ error: null });

    const request = new Request("http://localhost:3000/api/auth/reset-password/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: "newSecurePassword123",
        confirmPassword: "newSecurePassword123",
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);

    expect(mockUpdateUser).toHaveBeenCalledWith({ password: "newSecurePassword123" });
    expect(mockSignOut).toHaveBeenCalled();
  });
});
