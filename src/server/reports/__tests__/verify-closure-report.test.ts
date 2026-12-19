import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyClosureReport } from "../index";
import type { AuthSession } from "@/server/auth";

const { mockLimit, mockUpdateSet, mockInsertValues } = vi.hoisted(() => ({
  mockLimit: vi.fn(),
  mockUpdateSet: vi.fn(),
  mockInsertValues: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: async <T>(fn: (client: unknown) => Promise<T>) => {
    const tx = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockReturnValue({
              limit: mockLimit,
              then: (resolve: (value: unknown) => unknown) =>
                mockLimit().then(resolve),
            }),
            limit: mockLimit,
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: mockUpdateSet.mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      }),
      insert: vi.fn().mockReturnValue({
        values: mockInsertValues,
      }),
    };
    const client = {
      transaction: async <R>(cb: (t: typeof tx) => Promise<R>) => cb(tx),
    };
    return fn(client);
  },
}));

const principalSession: AuthSession = {
  userId: "principal-1",
  email: "principal@aisat.ac.in",
  profile: {
    id: "principal-1",
    email: "principal@aisat.ac.in",
    full_name: "Dr. Principal",
    role: "principal",
    created_at: "2026-01-01T00:00:00Z",
  },
  isAdmin: false,
  isPrincipal: true,
  isVicePrincipal: false,
  isHod: false,
  isActingHod: false,
  isFic: false,
  isStaff: false,
  isLead: false,
  leadCommunities: [],
  ficCommunities: [],
  hodDepartments: [],
  teamDepartments: [],
};

const hodSession: AuthSession = {
  ...principalSession,
  userId: "hod-1",
  email: "hod.cse@aisat.ac.in",
  profile: {
    ...principalSession.profile,
    id: "hod-1",
    email: "hod.cse@aisat.ac.in",
    role: "hod",
  },
  isPrincipal: false,
  isHod: true,
  hodDepartments: [{ id: "dept-1", name: "CSE", code: "CSE", isActing: false }],
};

describe("verifyClosureReport() reopening completed reports (#114)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows Principal to reopen a completed report for revision", async () => {
    const now = new Date("2026-12-01T10:00:00.000Z");
    mockLimit
      .mockResolvedValueOnce([
        {
          id: "ev-completed",
          title: "Completed Tech Talk",
          status: "completed",
          createdBy: "lead-1",
          coordinatorId: null,
        },
      ])
      .mockResolvedValueOnce([{ updatedAt: now, submittedAt: now }]);

    const res = await verifyClosureReport({
      eventId: "ev-completed",
      actorSession: principalSession,
      scope: "executive",
      decision: "request_revision",
      remarks: "Missing NAAC attendance sheet attachment.",
      reportVersion: now.toISOString(),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.status).toBe("pending_report_verification");
    }
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "pending_report_verification" })
    );
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ updatedAt: expect.any(Date) })
    );
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: "report_executive",
        action: "revision_requested",
      })
    );
  });

  it("records HOD report verification with the HOD-specific stage", async () => {
    const now = new Date("2026-12-01T10:00:00.000Z");
    mockLimit
      .mockResolvedValueOnce([
        {
          id: "ev-dept",
          title: "Department Tech Talk",
          status: "pending_report_verification",
          createdBy: null,
          coordinatorId: null,
        },
      ])
      .mockResolvedValueOnce([{ updatedAt: now, submittedAt: now }])
      .mockResolvedValueOnce([
        {
          id: "stage2-dept",
          entityType: "department",
          departmentId: "dept-1",
          communityId: null,
          reportVerifyStatus: "pending",
        },
      ]);

    const res = await verifyClosureReport({
      eventId: "ev-dept",
      actorSession: hodSession,
      scope: "hod",
      decision: "verify",
      reportVersion: now.toISOString(),
    });

    expect(res).toEqual({
      ok: true,
      data: { status: "completed", allVerified: true },
    });
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: "report_hod",
        action: "verified",
      })
    );
  });

  it("rejects HOD trying to reopen an already completed report with 409", async () => {
    mockLimit.mockResolvedValueOnce([
      {
        id: "ev-completed",
        title: "Completed Tech Talk",
        status: "completed",
        createdBy: "lead-1",
        coordinatorId: null,
      },
    ]);

    const res = await verifyClosureReport({
      eventId: "ev-completed",
      actorSession: hodSession,
      scope: "hod",
      decision: "request_revision",
      remarks: "Attempted reopen by HOD.",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
    }
  });
});
