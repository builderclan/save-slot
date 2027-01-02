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

function makeClient(
  settings?:
    | string
    | {
        timezone?: string;
        leadTimeEnabled?: boolean;
        leadTimeDays?: number;
      },
) {
  const row =
    typeof settings === "string"
      ? { timezone: settings, leadTimeEnabled: true, leadTimeDays: 7 }
      : settings;
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue(row ? [row] : []),
        }),
      }),
    }),
  } as unknown as Parameters<typeof validateSubmissionPreconditions>[0];
}

describe("validateSubmissionPreconditions (campus timezone & configurable notice rule)", () => {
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
      expect(result.code).toBe("LEAD_TIME_VIOLATION");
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

  it("skips notice check when leadTimeEnabled is false, but still rejects past dates", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-01T10:00:00Z"));

    const upcomingSoon = new Date("2026-10-01T12:00:00Z");
    const allowed = await validateSubmissionPreconditions(
      makeClient({ timezone: "Asia/Kolkata", leadTimeEnabled: false, leadTimeDays: 14 }),
      makeSession(),
      upcomingSoon
    );
    expect(allowed).toEqual({ ok: true });

    const pastDate = new Date("2026-10-01T08:00:00Z");
    const blocked = await validateSubmissionPreconditions(
      makeClient({ timezone: "Asia/Kolkata", leadTimeEnabled: false, leadTimeDays: 14 }),
      makeSession(),
      pastDate
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(400);
      expect(blocked.code).toBe("PAST_DATE");
    }
  });

  it("enforces custom leadTimeDays when enabled", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-01T10:00:00Z"));

    const tenDaysOut = new Date("2026-10-11T10:00:00Z");
    const result = await validateSubmissionPreconditions(
      makeClient({ timezone: "UTC", leadTimeEnabled: true, leadTimeDays: 14 }),
      makeSession(),
      tenDaysOut
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.code).toBe("LEAD_TIME_VIOLATION");
      expect(result.error).toContain("14 days advance notice");
    }
  });
});
