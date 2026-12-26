import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../route";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/conflicts/engine", () => ({
  checkEventConflicts: vi.fn(),
}));

const { mockWithDbRetry } = vi.hoisted(() => ({
  mockWithDbRetry: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: mockWithDbRetry,
}));

import { getCurrentUser } from "@/server/auth";
import { checkEventConflicts } from "@/lib/conflicts/engine";
import { DEFAULT_SCHEDULING_POLICY } from "@/lib/conflicts/timezone";

const mockGetCurrentUser = vi.mocked(getCurrentUser);
const mockCheckConflicts = vi.mocked(checkEventConflicts);

describe("Conflict Check API Endpoint (POST /api/conflicts/check)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({
      userId: "user-1",
      email: "lead@campus.edu",
      fullName: "Test Lead",
      role: "community_lead",
      isAdmin: false,
      isPrincipal: false,
      isVicePrincipal: false,
      isHod: false,
      isFic: false,
      isCommunityLead: true,
      departmentId: null,
      departmentIds: [],
      communityIds: [],
      ficCommunityIds: [],
    } as never);
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);

    const req = new Request("http://localhost/api/conflicts/check", {
      method: "POST",
      body: JSON.stringify({}),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 400 when body is invalid or missing required fields", async () => {
    const req = new Request("http://localhost/api/conflicts/check", {
      method: "POST",
      body: JSON.stringify({}),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it("returns 400 when venueId is not a valid UUID", async () => {
    const req = new Request("http://localhost/api/conflicts/check", {
      method: "POST",
      body: JSON.stringify({
        venueId: "not-a-uuid",
        startTime: "2026-10-25T10:00:00.000Z",
        endTime: "2026-10-25T12:00:00.000Z",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Invalid venue ID");
  });

  it("returns 400 when startTime and endTime are identical", async () => {
    const req = new Request("http://localhost/api/conflicts/check", {
      method: "POST",
      body: JSON.stringify({
        venueId: "a1b2c3d4-e5f6-4a7b-8c9d-ef0123456789",
        startTime: "2026-10-25T10:00:00.000Z",
        endTime: "2026-10-25T10:00:00.000Z",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("End time must be different from start time");
    expect(mockCheckConflicts).not.toHaveBeenCalled();
  });

  it("delegates to checkEventConflicts and returns result on valid payload", async () => {
    const mockResult = {
      hasConflict: false,
      hasLeadTimeViolation: false,
      leadTimeDays: 10,
      conflictingEvent: null,
      message: "This slot is verified and completely clash-free.",
      safeSlots: [],
    };

    mockCheckConflicts.mockResolvedValueOnce(mockResult);

    const validPayload = {
      venueId: "a1b2c3d4-e5f6-4a7b-8c9d-ef0123456789",
      startTime: "2026-10-25T10:00:00.000Z",
      endTime: "2026-10-25T12:00:00.000Z",
    };

    const req = new Request("http://localhost/api/conflicts/check", {
      method: "POST",
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.hasConflict).toBe(false);
    expect(data.message).toContain("clash-free");
    expect(mockCheckConflicts).toHaveBeenCalledWith(
      expect.objectContaining({
        venueId: validPayload.venueId,
        startTime: validPayload.startTime,
        endTime: validPayload.endTime,
      })
    );
  });

  it("passes targetAudience to checkEventConflicts when provided in payload", async () => {
    mockCheckConflicts.mockResolvedValueOnce({
      hasConflict: false,
      hasAudienceConflict: true,
      hasLeadTimeViolation: false,
      leadTimeDays: 12,
      conflictingEvent: null,
      message: "Audience overlap advisory",
      safeSlots: [],
    });

    const payload = {
      venueId: "a1b2c3d4-e5f6-4a7b-8c9d-ef0123456789",
      startTime: "2026-10-25T10:00:00.000Z",
      endTime: "2026-10-25T12:00:00.000Z",
      targetAudience: ["2nd Year", "3rd Year"],
    };

    const req = new Request("http://localhost/api/conflicts/check", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockCheckConflicts).toHaveBeenCalledWith(
      expect.objectContaining({
        venueId: payload.venueId,
        targetAudience: ["2nd Year", "3rd Year"],
      })
    );
  });

  it("passes structured audience dimensions to checkEventConflicts", async () => {
    mockCheckConflicts.mockResolvedValueOnce({
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      leadTimeDays: 12,
      conflictingEvent: null,
      message: "No conflicts",
      safeSlots: [],
    });

    const audience = {
      departments: [],
      students: true,
      studentYears: ["1st Year"],
      faculty: true,
      staff: false,
    };
    const payload = {
      venueId: "a1b2c3d4-e5f6-4a7b-8c9d-ef0123456789",
      startTime: "2026-10-25T10:00:00.000Z",
      endTime: "2026-10-25T12:00:00.000Z",
      audience,
    };

    const res = await POST(
      new Request("http://localhost/api/conflicts/check", {
        method: "POST",
        body: JSON.stringify(payload),
      })
    );

    expect(res.status).toBe(200);
    expect(mockCheckConflicts).toHaveBeenCalledWith(
      expect.objectContaining({ audience })
    );
  });

  it("logs a warning and falls back to DEFAULT_SCHEDULING_POLICY if collegeSettings fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockWithDbRetry.mockRejectedValueOnce(new Error("db timeout"));
    mockCheckConflicts.mockResolvedValueOnce({
      hasConflict: false,
      hasLeadTimeViolation: false,
      leadTimeDays: 10,
      conflictingEvent: null,
      message: "No conflicts",
      safeSlots: [],
    });

    try {
      const res = await POST(
        new Request("http://localhost/api/conflicts/check", {
          method: "POST",
          body: JSON.stringify({
            venueId: "a1b2c3d4-e5f6-4a7b-8c9d-ef0123456789",
            startTime: "2026-10-25T10:00:00.000Z",
            endTime: "2026-10-25T12:00:00.000Z",
          }),
        })
      );

      expect(res.status).toBe(200);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Failed to load collegeSettings"),
        expect.any(Error),
      );
      expect(mockCheckConflicts).toHaveBeenCalledWith(
        expect.objectContaining({
          schedulingPolicy: DEFAULT_SCHEDULING_POLICY,
        })
      );
    } finally {
      warnSpy.mockRestore();
    }
  });
});
