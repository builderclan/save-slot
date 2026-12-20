import { describe, it, expect, vi, beforeEach } from "vitest";
import { submitClosureReport } from "../index";
import type { AuthSession } from "@/server/auth";

const { mockLimit } = vi.hoisted(() => ({
  mockLimit: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: async <T>(fn: (client: unknown) => Promise<T>) => {
    const tx = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockReturnValue({
              limit: mockLimit,
            }),
            limit: mockLimit,
          }),
        }),
      }),
    };
    const client = {
      transaction: async <R>(cb: (t: typeof tx) => Promise<R>) => cb(tx),
    };
    return fn(client);
  },
}));

const mockSession: AuthSession = {
  userId: "user-1",
  email: "lead@aisat.ac.in",
  profile: {
    id: "user-1",
    email: "lead@aisat.ac.in",
    full_name: "Club Lead",
    role: "lead",
    department_id: "dept-1",
    created_at: "2026-01-01T00:00:00Z",
  },
  isAdmin: false,
  isPrincipal: false,
  isVicePrincipal: false,
  isHod: false,
  isActingHod: false,
  isFic: false,
  isStaff: false,
  isLead: true,
  leadCommunities: [
    {
      id: "comm-1",
      name: "Tech Club",
      slug: "tech-club",
      code: "TECH",
      scope: "internal",
      category: "Tech",
    },
  ],
  ficCommunities: [],
  hodDepartments: [],
  teamDepartments: [],
};

describe("submitClosureReport()", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects with 409 when the event has not ended yet", async () => {
    mockLimit.mockResolvedValueOnce([
      {
        id: "ev-future",
        title: "Future Event",
        status: "published",
        originType: "community",
        createdBy: "user-1",
        coordinatorId: null,
        communityId: "comm-1",
        departmentId: null,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 86400000 + 3600000),
      },
    ]);

    const res = await submitClosureReport({
      eventId: "ev-future",
      actorSession: mockSession,
      input: {
        actualFundUsed: 0,
        fundingSource: "No Cost",
        studentCount: 50,
        facultyCount: 2,
        externalCount: 0,
        summary: "Event summary that is sufficiently long.",
        outcomes: "Event outcomes that are sufficiently long.",
        confirmedMentors: [],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
      expect(res.error).toContain("after the event has ended");
    }
  });

  it("rejects with 403 for non-coordinator department staff who is not coordinatorId", async () => {
    const staffSession: AuthSession = {
      ...mockSession,
      userId: "staff-1",
      isLead: false,
      isStaff: true,
      leadCommunities: [],
      teamDepartments: [
        { id: "dept-1", name: "CSE", code: "CSE", memberRole: "staff" },
      ],
    };

    mockLimit.mockResolvedValueOnce([
      {
        id: "ev-dept",
        title: "Dept Seminar",
        status: "published",
        originType: "department",
        createdBy: "staff-1",
        coordinatorId: null,
        communityId: null,
        departmentId: "dept-1",
        startTime: new Date(Date.now() - 86400000),
        endTime: new Date(Date.now() - 3600000),
      },
    ]);

    const res = await submitClosureReport({
      eventId: "ev-dept",
      actorSession: staffSession,
      input: {
        actualFundUsed: 0,
        fundingSource: "No Cost",
        studentCount: 40,
        facultyCount: 2,
        externalCount: 0,
        summary: "Event summary that is sufficiently long.",
        outcomes: "Event outcomes that are sufficiently long.",
        confirmedMentors: [],
      },
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
    }
  });
});
