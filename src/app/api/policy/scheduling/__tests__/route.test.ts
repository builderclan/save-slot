import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

const { mockGetSchedulingPolicySnapshot } = vi.hoisted(() => ({
  mockGetSchedulingPolicySnapshot: vi.fn(),
}));

vi.mock("@/server/settings/policy", () => ({
  getSchedulingPolicySnapshot: mockGetSchedulingPolicySnapshot,
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: (op: (client: unknown) => Promise<unknown>) => op({}),
}));

import { getCurrentUser } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

describe("GET /api/policy/scheduling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns notice policy for non-admin authenticated roles", async () => {
    for (const role of ["lead", "hod", "fic"] as const) {
      mockGetCurrentUser.mockResolvedValueOnce({
        userId: `${role}-1`,
        email: `${role}@aisat.ac.in`,
        profile: { id: `${role}-1`, email: `${role}@aisat.ac.in`, full_name: role, role },
      } as never);
      mockGetSchedulingPolicySnapshot.mockResolvedValueOnce({
        timezone: "Asia/Kolkata",
        allowSundays: false,
        campusOpenTime: "08:00",
        campusCloseTime: "18:00",
        leadTimeEnabled: false,
        leadTimeDays: 14,
      });

      const res = await GET();
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      const data = await res.json();
      expect(data.policy).toEqual({
        leadTimeEnabled: false,
        leadTimeDays: 14,
        timezone: "Asia/Kolkata",
      });
    }
  });

  it("returns safe default policy when snapshot returns defaults", async () => {
    mockGetCurrentUser.mockResolvedValueOnce({
      userId: "lead-1",
      email: "lead@aisat.ac.in",
    } as never);
    mockGetSchedulingPolicySnapshot.mockResolvedValueOnce({
      timezone: "Asia/Kolkata",
      allowSundays: true,
      campusOpenTime: null,
      campusCloseTime: null,
      leadTimeEnabled: true,
      leadTimeDays: 7,
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.policy).toEqual({
      leadTimeEnabled: true,
      leadTimeDays: 7,
      timezone: "Asia/Kolkata",
    });
  });
});
