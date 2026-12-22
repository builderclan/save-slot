import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@/server/auth";

vi.mock("@/server/reports/overdue", () => ({
  getOverdueClosureEvents: vi.fn().mockResolvedValue([]),
}));

import { validateSubmissionPreconditions } from "../index";

function makeSession(overrides: Partial<AuthSession> = {}): AuthSession {
  return {
    userId: "user-1",
    email: "lead@aisat.ac.in",
    profile: {
      id: "user-1",
      email: "lead@aisat.ac.in",
      full_name: "Student Lead",
      role: "lead",
      department_id: null,
      created_at: "2026-01-01T00:00:00Z",
    },
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
    teamDepartments: [],
    isAdmin: false,
    isPrincipal: false,
    isVicePrincipal: false,
    isHod: false,
    isActingHod: false,
    isFic: false,
    isStaff: false,
    isLead: true,
    ...overrides,
  };
}

function makeClient(timezone?: string) {
  return {
    select: () => ({
      from: () => ({
        limit: vi.fn().mockResolvedValue(timezone ? [{ timezone }] : []),
      }),
    }),
  } as unknown as Parameters<typeof validateSubmissionPreconditions>[0];
}

describe("validateSubmissionPreconditions (campus timezone 7-day rule)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("evaluates the 7-day notice rule in campus time near midnight IST", async () => {
    vi.useFakeTimers();
    // 2026-10-01T19:00:00Z is 2026-10-02 00:30 IST (Oct 2 in campus time, Oct 1 in UTC).
    vi.setSystemTime(new Date("2026-10-01T19:00:00Z"));

    // 2026-10-08T04:00:00Z is 2026-10-08 09:30 IST -> 6 campus days away (must fail),
    // even though UTC calendar diff would be 7 days.
    const startDate = new Date("2026-10-08T04:00:00Z");
    const result = await validateSubmissionPreconditions(
      makeClient("Asia/Kolkata"),
      makeSession(),
      startDate
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error).toContain("7 days advance notice");
    }
  });

  it("allows submission when the event is 7 full campus calendar days away", async () => {
    vi.useFakeTimers();
    // 2026-10-01T19:00:00Z is 2026-10-02 00:30 IST.
    vi.setSystemTime(new Date("2026-10-01T19:00:00Z"));

    // 2026-10-09T04:00:00Z is 2026-10-09 09:30 IST -> 7 campus days away.
    const startDate = new Date("2026-10-09T04:00:00Z");
    const result = await validateSubmissionPreconditions(
      makeClient("Asia/Kolkata"),
      makeSession(),
      startDate
    );

    expect(result).toEqual({ ok: true });
  });
});
