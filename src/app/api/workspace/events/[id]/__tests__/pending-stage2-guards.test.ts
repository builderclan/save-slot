import { describe, it, expect, vi, beforeEach } from "vitest";
import { addDays } from "date-fns";

const mockGetCurrentUser = vi.fn();
const mockDispatchNotifications = vi.fn();
const mockGetStage2NotificationUserIds = vi.fn();
const mockRecordApprovalAudit = vi.fn();
const mockSubmitOrResubmit = vi.fn();

const mockTx = {
  select: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
};

vi.mock("@/server/auth", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

vi.mock("@/lib/revalidate", () => ({
  safeRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/validations/validate-audience", () => ({
  validateAudienceDepartments: vi.fn(async () => ({ valid: true })),
}));

vi.mock("@/server/conflicts", () => ({
  assertVenueSlotAvailableForTx: vi.fn(async () => ({ ok: true, venueName: "Auditorium" })),
}));

vi.mock("@/server/workflows", () => ({
  buildStage2Entities: vi.fn(() => [
    { entityType: "department", departmentId: DEPT_ID, communityId: null, isPrimary: true },
  ]),
  recordApprovalAudit: (...args: unknown[]) => mockRecordApprovalAudit(...args),
  submitOrResubmitProposalToStage2Tx: (...args: unknown[]) => mockSubmitOrResubmit(...args),
}));

vi.mock("@/server/notifications", () => ({
  dispatchNotifications: (...args: unknown[]) => mockDispatchNotifications(...args),
  getStage2NotificationUserIds: (...args: unknown[]) => mockGetStage2NotificationUserIds(...args),
}));

vi.mock("@/server/workspace", () => ({
  hasWorkspaceAccess: () => true,
  canManageHostOrigin: () => true,
  canManageWorkspaceEvent: () => true,
  validateSubmissionPreconditions: vi.fn(async () => ({ ok: true })),
  verifyHostEntitiesExist: vi.fn(async () => null),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: (
    op: (client: { transaction: (fn: (tx: typeof mockTx) => Promise<unknown>) => Promise<unknown> }) => Promise<unknown>
  ) =>
    op({
      transaction: (fn) => fn(mockTx),
    }),
}));

import { PUT, DELETE } from "../route";
import type { AuthSession } from "@/server/auth";

const DEPT_ID = "11111111-1111-4111-8111-111111111111";
const VENUE_ID = "22222222-2222-4222-8222-222222222222";
const EVENT_ID = "33333333-3333-4333-8333-333333333333";

const LEAD_SESSION: AuthSession = {
  userId: "lead-1",
  email: "lead@aisat.ac.in",
  profile: {
    id: "lead-1",
    email: "lead@aisat.ac.in",
    full_name: "Dept Coordinator",
    role: "lead",
  },
  leadCommunities: [],
  ficCommunities: [],
  hodDepartments: [],
  teamDepartments: [{ id: DEPT_ID, name: "CSE", code: "CSE", memberRole: "coordinator" }],
  isAdmin: false,
  isPrincipal: false,
  isVicePrincipal: false,
  isHod: false,
  isActingHod: false,
  isFic: false,
  isStaff: false,
  isLead: true,
};

function makePayload(action: "draft" | "submit") {
  const start = addDays(new Date(), 10);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return {
    originType: "department",
    departmentId: DEPT_ID,
    venueId: VENUE_ID,
    title: "Pending Event Edited",
    description: "Updated event description text.",
    category: "Tech",
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    action,
    audience: {
      departments: ["CSE"],
      students: true,
      studentYears: [],
      faculty: false,
      staff: false,
    },
    mentors: [],
    coHosts: [],
  };
}

describe("pending_stage2 edit and withdrawal guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue(LEAD_SESSION);

    mockTx.update.mockReturnValue({
      set: () => ({
        where: () => Promise.resolve([]),
      }),
    });
    mockTx.insert.mockReturnValue({
      values: () => Promise.resolve([]),
    });
    mockTx.delete.mockReturnValue({
      where: () => ({
        returning: () => Promise.resolve([{ id: EVENT_ID }]),
      }),
    });
  });

  it("records audit and notifies Stage 2 approvers when saving a pending_stage2 event back to draft", async () => {
    const existing = {
      id: EVENT_ID,
      originType: "department",
      departmentId: DEPT_ID,
      communityId: null,
      venueId: VENUE_ID,
      status: "pending_stage2",
      title: "Pending Event",
    };

    let selectCount = 0;
    mockTx.select.mockImplementation(() => {
      selectCount += 1;
      if (selectCount === 1) {
        return {
          from: () => ({
            where: () => ({
              for: () => ({
                limit: () => Promise.resolve([existing]),
              }),
            }),
          }),
        };
      }
      if (selectCount === 2) {
        return {
          from: () => ({
            where: () =>
              Promise.resolve([
                {
                  entityType: "department",
                  departmentId: DEPT_ID,
                  communityId: null,
                  approvalStatus: "pending",
                },
              ]),
          }),
        };
      }
      return {
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([{ ...existing, status: "draft", startTime: addDays(new Date(), 10), endTime: addDays(new Date(), 10) }]),
          }),
        }),
      };
    });

    mockGetStage2NotificationUserIds.mockResolvedValue(["hod-1"]);

    const res = await PUT(
      new Request(`http://localhost/api/workspace/events/${EVENT_ID}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePayload("draft")),
      }),
      { params: Promise.resolve({ id: EVENT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockRecordApprovalAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventId: EVENT_ID,
        stage: "workspace",
        action: "withdrawn_to_draft",
      })
    );
    expect(mockDispatchNotifications).toHaveBeenCalledWith(
      expect.anything(),
      [
        expect.objectContaining({
          userId: "hod-1",
          eventId: EVENT_ID,
          type: "stage2_withdrawn",
        }),
      ]
    );
  });

  it("notifies previously approved co-hosts when a pending_stage2 event is edited and resubmitted", async () => {
    const existing = {
      id: EVENT_ID,
      originType: "department",
      departmentId: DEPT_ID,
      communityId: null,
      venueId: VENUE_ID,
      status: "pending_stage2",
      title: "Pending Joint Event",
    };

    let selectCount = 0;
    mockTx.select.mockImplementation(() => {
      selectCount += 1;
      if (selectCount === 1) {
        return {
          from: () => ({
            where: () => ({
              for: () => ({
                limit: () => Promise.resolve([existing]),
              }),
            }),
          }),
        };
      }
      if (selectCount === 2) {
        return {
          from: () => ({
            where: () =>
              Promise.resolve([
                {
                  entityType: "department",
                  departmentId: DEPT_ID,
                  communityId: null,
                  approvalStatus: "approved",
                },
                {
                  entityType: "community",
                  departmentId: null,
                  communityId: "comm-1",
                  approvalStatus: "pending",
                },
              ]),
          }),
        };
      }
      return {
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([{ ...existing, status: "pending_stage2", startTime: addDays(new Date(), 10), endTime: addDays(new Date(), 10) }]),
          }),
        }),
      };
    });

    mockGetStage2NotificationUserIds.mockResolvedValue(["hod-1"]);

    const res = await PUT(
      new Request(`http://localhost/api/workspace/events/${EVENT_ID}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePayload("submit")),
      }),
      { params: Promise.resolve({ id: EVENT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockSubmitOrResubmit).toHaveBeenCalledTimes(1);
    expect(mockRecordApprovalAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventId: EVENT_ID,
        stage: "workspace",
        action: "stage2_approvals_reset",
      })
    );
    expect(mockDispatchNotifications).toHaveBeenCalledWith(
      expect.anything(),
      [
        expect.objectContaining({
          userId: "hod-1",
          eventId: EVENT_ID,
          type: "stage2_approval_reset",
        }),
      ]
    );
  });

  it("notifies Stage 2 approvers with eventId: null when deleting a pending_stage2 event", async () => {
    const existing = {
      id: EVENT_ID,
      title: "Pending Event",
      createdBy: "lead-1",
      coordinatorId: null,
      communityId: null,
      departmentId: DEPT_ID,
      status: "pending_stage2",
    };

    let selectCount = 0;
    mockTx.select.mockImplementation(() => {
      selectCount += 1;
      if (selectCount === 1) {
        return {
          from: () => ({
            where: () => ({
              for: () => ({
                limit: () => Promise.resolve([existing]),
              }),
            }),
          }),
        };
      }
      return {
        from: () => ({
          where: () =>
            Promise.resolve([
              {
                entityType: "department",
                departmentId: DEPT_ID,
                communityId: null,
              },
            ]),
        }),
      };
    });

    mockGetStage2NotificationUserIds.mockResolvedValue(["hod-1"]);

    const res = await DELETE(
      new Request(`http://localhost/api/workspace/events/${EVENT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: EVENT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockDispatchNotifications).toHaveBeenCalledWith(
      expect.anything(),
      [
        expect.objectContaining({
          userId: "hod-1",
          eventId: null,
          type: "stage2_withdrawn",
        }),
      ]
    );
  });
});
