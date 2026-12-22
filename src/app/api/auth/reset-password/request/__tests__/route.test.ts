import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../route";

const mockResetPasswordForEmail = vi.fn();
const mockConsumeRateLimit = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: {
      resetPasswordForEmail: mockResetPasswordForEmail,
    },
  })),
}));

vi.mock("@/lib/rate-limit", () => ({
  RESET_IP_POLICY: { maxAttempts: 10, windowMs: 900000, cooldownMs: 900000 },
  RESET_EMAIL_POLICY: { maxAttempts: 3, windowMs: 900000, cooldownMs: 900000 },
  getClientIp: vi.fn(() => "127.0.0.1"),
  consumeRateLimit: (...args: unknown[]) => mockConsumeRateLimit(...args),
}));

describe("POST /api/auth/reset-password/request", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConsumeRateLimit.mockResolvedValue({
      isLocked: false,
      remainingSeconds: 0,
      remainingMinutes: 0,
    });
  });

  it("returns 400 for invalid email address format", async () => {
    const request = new Request("http://localhost:3000/api/auth/reset-password/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "invalid-email" }),
    });

    const res = await POST(request);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("Please enter a valid college email address");
  });

  it("returns 200 generic success when valid email is submitted", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({
      data: {},
      error: null,
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "student@campus.edu" }),
    });

    const res = await POST(request);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.message).toContain("If an account exists with this email");

    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      "student@campus.edu",
      expect.objectContaining({
        redirectTo: "http://localhost:3000/auth/callback?next=/reset-password",
      })
    );
  });

  it("returns 429 when Supabase rate limit is exceeded", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({
      data: null,
      error: {
        status: 429,
        message: "For security purposes, you can only request this once every 60 seconds",
      },
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "student@campus.edu" }),
    });

    const res = await POST(request);
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(data.error).toContain("Too many password reset requests");
  });

  it("returns generic success even if Supabase returns non-rate-limit warning (anti-enumeration)", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({
      data: null,
      error: {
        status: 400,
        message: "User not found",
      },
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "unregistered@campus.edu" }),
    });

    const res = await POST(request);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.message).toContain("If an account exists with this email");
  });

  it("ignores untrusted Host/origin in request.url and uses canonical origin", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({
      data: {},
      error: null,
    });

    const request = new Request("https://evil.example.com/api/auth/reset-password/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "student@campus.edu" }),
    });

    const res = await POST(request);
    expect(res.status).toBe(200);
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      "student@campus.edu",
      expect.objectContaining({
        redirectTo: "http://localhost:3000/auth/callback?next=/reset-password",
      })
    );
  });

  it("returns 500 in production when NEXT_PUBLIC_APP_URL is unset", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.NEXT_PUBLIC_APP_URL;

      const request = new Request("http://localhost:3000/api/auth/reset-password/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "student@campus.edu" }),
      });

      const res = await POST(request);
      expect(res.status).toBe(500);
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      if (originalNodeEnv !== undefined) vi.stubEnv("NODE_ENV", originalNodeEnv);
      if (originalAppUrl !== undefined) {
        process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
      } else {
        delete process.env.NEXT_PUBLIC_APP_URL;
      }
      consoleErrorSpy.mockRestore();
    }
  });

  it("returns 429 with Retry-After when app-level rate limit is exceeded", async () => {
    mockConsumeRateLimit.mockResolvedValueOnce({
      isLocked: true,
      remainingSeconds: 120,
      remainingMinutes: 2,
    });

    const request = new Request("http://localhost:3000/api/auth/reset-password/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "student@campus.edu" }),
    });

    const res = await POST(request);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(mockConsumeRateLimit).toHaveBeenCalledTimes(1);
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
  });
});
