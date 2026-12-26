import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST, clearLoginAttemptsForTesting } from "../route";
import type { AuthSession } from "@/server/auth";

const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockResolveAuthSessionForUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
    },
  })),
}));

vi.mock("@/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/auth")>();
  return {
    ...actual,
    resolveAuthSessionForUser: (...args: unknown[]) => mockResolveAuthSessionForUser(...args),
  };
});

const bucketCounts = new Map<string, number>();
vi.mock("@/lib/rate-limit", () => ({
  LOGIN_IP_POLICY: { maxAttempts: 25, windowMs: 15 * 60 * 1000, cooldownMs: 5 * 60 * 1000 },
  getClientIp: vi.fn((req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "test-ip"),
  getClientRateLimitKey: vi.fn(
    (req: Request, email: string) =>
      `${req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "test-ip"}:${email}`
  ),
  checkAuthRateLimit: vi.fn(async (key: string) => {
    const count = bucketCounts.get(key) || 0;
    const limit = key.startsWith("login:ip:") ? 25 : 5;
    if (count >= limit) {
      return { isLocked: true, remainingSeconds: 300, remainingMinutes: 5 };
    }
    return { isLocked: false, remainingSeconds: 0, remainingMinutes: 0 };
  }),
  recordFailedAuthAttempt: vi.fn(async (key: string) => {
    bucketCounts.set(key, (bucketCounts.get(key) || 0) + 1);
  }),
  recordRateLimitAttempt: vi.fn(async (key: string) => {
    const next = (bucketCounts.get(key) || 0) + 1;
    bucketCounts.set(key, next);
    return { isLocked: next >= 25, remainingSeconds: 0, remainingMinutes: 0 };
  }),
  clearAuthRateLimit: vi.fn(async (key: string) => {
    bucketCounts.delete(key);
  }),
  clearRateLimitMemoryCacheForTesting: vi.fn(() => {
    bucketCounts.clear();
  }),
  pickLongestRateLimit: vi.fn((a, b) => {
    if (a.isLocked && b.isLocked) {
      return a.remainingSeconds >= b.remainingSeconds ? a : b;
    }
    return a.isLocked ? a : b;
  }),
}));

function makeSession(role: AuthSession["profile"]["role"]): AuthSession {
  return {
    userId: `${role}-1`,
    email: `${role}@aisat.ac.in`,
    profile: {
      id: `${role}-1`,
      email: `${role}@aisat.ac.in`,
      full_name: `${role} user`,
      role,
    },
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
    isAdmin: role === "admin",
    isPrincipal: role === "principal" || role === "vice_principal",
    isVicePrincipal: role === "vice_principal",
    isHod: role === "hod",
    isActingHod: false,
    isFic: role === "fic",
    isStaff: role === "staff",
    isLead: role === "lead",
  };
}

describe("POST /api/auth/login (v1.0.0)", () => {
  const validBody = {
    email: "staff@aisat.ac.in",
    password: "Password123!",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    clearLoginAttemptsForTesting();
  });

  it("returns 400 when body is invalid", async () => {
    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "invalid-email" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it("returns 401 when authentication fails", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid credentials" },
    });

    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify(validBody),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toBe("Invalid email or password");
  });

  it("signs out, preserves rate limit bucket, and returns 403 when user profile is inactive or not provisioned", async () => {
    const pairKey = "login:pair:192.168.1.50:old@aisat.ac.in";
    bucketCounts.set(pairKey, 2);

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "u-inactive", email: "old@aisat.ac.in" } },
      error: null,
    });
    mockResolveAuthSessionForUser.mockResolvedValueOnce(null);
    mockSignOut.mockRejectedValueOnce(new Error("transient signOut error"));

    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "192.168.1.50" },
      body: JSON.stringify({ email: "old@aisat.ac.in", password: "Password123!" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(bucketCounts.get(pairKey)).toBe(2);
    const data = await res.json();
    expect(data.error).toContain("Account is inactive or not provisioned");
  });

  it("routes staff/lead to /lead, fic to /fic, and hod to /hod", async () => {
    const expectedPaths = {
      staff: "/lead",
      lead: "/lead",
      fic: "/fic",
      hod: "/hod",
    } as const;

    for (const role of ["staff", "fic", "hod", "lead"] as const) {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: { id: `${role}-1`, email: `${role}@aisat.ac.in` } },
        error: null,
      });
      mockResolveAuthSessionForUser.mockResolvedValueOnce(makeSession(role));

      const req = new Request("http://localhost/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: `${role}@aisat.ac.in`, password: "Password123!" }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.user.role).toBe(role);
      expect(data.redirectUrl).toBe(expectedPaths[role]);
    }
  });

  it("redirects to /admin for admin role", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "admin-1", email: "admin@aisat.ac.in" } },
      error: null,
    });
    mockResolveAuthSessionForUser.mockResolvedValueOnce(makeSession("admin"));

    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@aisat.ac.in", password: "Password123!" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.user.role).toBe("admin");
    expect(data.redirectUrl).toBe("/admin");
  });

  it("redirects to /principal for principal and vice_principal roles", async () => {
    for (const role of ["principal", "vice_principal"] as const) {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: { id: `${role}-1`, email: `${role}@aisat.ac.in` } },
        error: null,
      });
      mockResolveAuthSessionForUser.mockResolvedValueOnce(makeSession(role));

      const req = new Request("http://localhost/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: `${role}@aisat.ac.in`, password: "Password123!" }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.user.role).toBe(role);
      expect(data.redirectUrl).toBe("/principal");
    }
  });

  it("enforces cooldown (429) after 5 consecutive failed login attempts for IP+email", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid credentials" },
    });

    const createReq = () =>
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": "192.168.1.100" },
        body: JSON.stringify({ email: "victim@aisat.ac.in", password: "badpassword" }),
      });

    for (let i = 0; i < 5; i++) {
      expect((await POST(createReq())).status).toBe(401);
    }

    const res6 = await POST(createReq());
    expect(res6.status).toBe(429);
    const data6 = await res6.json();
    expect(data6.error).toContain("Too many failed login attempts");
    expect(res6.headers.get("Retry-After")).toBe("300");
  });

  it("clears only the IP+email bucket on successful login, preserving IP spray count", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid credentials" },
    });

    const reqFail = () =>
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": "192.168.1.100" },
        body: JSON.stringify({ email: "victim@aisat.ac.in", password: "badpassword" }),
      });

    for (let i = 0; i < 3; i++) {
      await POST(reqFail());
    }
    expect(bucketCounts.get("login:ip:192.168.1.100")).toBe(3);

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "staff-1", email: "victim@aisat.ac.in" } },
      error: null,
    });
    mockResolveAuthSessionForUser.mockResolvedValueOnce(makeSession("staff"));

    const resSuccess = await POST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": "192.168.1.100" },
        body: JSON.stringify({ email: "victim@aisat.ac.in", password: "correctpassword" }),
      })
    );
    expect(resSuccess.status).toBe(200);
    expect(bucketCounts.get("login:pair:192.168.1.100:victim@aisat.ac.in")).toBeUndefined();
    expect(bucketCounts.get("login:ip:192.168.1.100")).toBe(3);
  });

  it("enforces IP-only cooldown (429) after 25 failed attempts across different emails", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid credentials" },
    });

    for (let i = 0; i < 25; i++) {
      const req = new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.77" },
        body: JSON.stringify({ email: `user${i}@aisat.ac.in`, password: "badpassword" }),
      });
      expect((await POST(req)).status).toBe(401);
    }

    const blockedReq = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "10.0.0.77" },
      body: JSON.stringify({ email: "fresh-user@aisat.ac.in", password: "badpassword" }),
    });
    const res = await POST(blockedReq);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("300");
  });
});
