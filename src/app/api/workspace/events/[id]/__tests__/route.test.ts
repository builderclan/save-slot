import { describe, it, expect, vi, beforeEach } from "vitest";
import { addDays } from "date-fns";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/revalidate", () => ({
  safeRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/validations/validate-audience", () => ({
  validateAudienceDepartments: vi.fn(async () => ({ valid: true })),
}));

vi.mock("@/server/conflicts", () => ({
  assertVenueSlotAvailableForTx: vi.fn(async () => ({ ok: true, venueName: "Lab 1" })),
}));

vi.mock("@/server/workflows", () => ({
  buildStage2Entities: vi.fn(() => []),
  submitOrResubmitProposalToStage2Tx: vi.fn(),
  recordApprovalAudit: vi.fn(),
}));

vi.mock("@/server/notifications", () => ({
  dispatchNotifications: vi.fn(),
  getStage2NotificationUserIds: vi.fn(async () => []),
}));

const mockLimit = vi.fn();

vi.mock("@/lib/db", () => ({
  withDbRetry: vi.fn((op: (client: unknown) => Promise<unknown>) => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockReturnValue({ limit: mockLimit }),
            limit: mockLimit,
          }),
        }),
      }),
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(dbMock)),
    };
    return op(dbMock);
  }),
}));

import { PUT, DELETE } from "../route";
import { POST as SUBMIT } from "../submit/route";
import { POST as CANCEL } from "../cancel/route";
import { getCurrentUser, type AuthSession } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

const DEPT_ID = "11111111-1111-4111-8111-111111111111";
const VENUE_ID = "22222222-2222-4222-8222-222222222222";
const EVENT_ID = "33333333-3333-4333-8333-333333333333";

function makeNonCoordinatorStaffSession(): AuthSession {
  return {
    userId: "staff-1",
    email: "staff.cse@aisat.ac.in",
    profile: {
      id: "staff-1",
      email: "staff.cse@aisat.ac.in",
      full_name: "QA Staff",
      role: "staff",
      department_id: DEPT_ID,
      created_at: "2026-01-01T00:00:00Z",
    },
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
    teamDepartments: [{ id: DEPT_ID, name: "CSE", code: "CSE", memberRole: "staff" }],
    isAdmin: false,
    isPrincipal: false,
    isVicePrincipal: false,
    isHod: false,
    isActingHod: false,
    isFic: false,
    isStaff: true,
    isLead: false,
  };
}

function makeExistingEvent(status = "draft") {
  return {
    id: EVENT_ID,
    originType: "department",
    communityId: null,
    departmentId: DEPT_ID,
    venueId: VENUE_ID,
    createdBy: "staff-1", // even when previously created by the demoted staff user
    coordinatorId: null,
    status,
    title: "Dept Draft",
    startTime: addDays(new Date(), 10),
    endTime: addDays(new Date(), 10),
  };
}

describe("Workspace event mutation routes — non-coordinator staff 403", () => {
  const params = Promise.resolve({ id: EVENT_ID });

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue(makeNonCoordinatorStaffSession());
  });

  it("PUT returns 403 for non-coordinator department staff", async () => {
    const start = addDays(new Date(), 10);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const req = new Request(`http://localhost/api/workspace/events/${EVENT_ID}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        originType: "department",
        departmentId: DEPT_ID,
        venueId: VENUE_ID,
        title: "Unauthorized Edit",
        description: "Should be blocked by coordinator check.",
        category: "Tech",
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        action: "draft",
        audience: {
          departments: ["CSE"],
          students: true,
          studentYears: [],
          faculty: false,
          staff: false,
        },
        mentors: [],
        coHosts: [],
      }),
    });

    const res = await PUT(req, { params });
    expect(res.status).toBe(403);
  });

  it("DELETE returns 403 for non-coordinator staff even on their own draft", async () => {
    mockLimit.mockResolvedValueOnce([makeExistingEvent("draft")]);
    const req = new Request(`http://localhost/api/workspace/events/${EVENT_ID}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params });
    expect(res.status).toBe(403);
  });

  it("POST /submit returns 403 for non-coordinator staff even on their own draft", async () => {
    mockLimit.mockResolvedValueOnce([makeExistingEvent("draft")]);
    const req = new Request(`http://localhost/api/workspace/events/${EVENT_ID}/submit`, {
      method: "POST",
    });

    const res = await SUBMIT(req, { params });
    expect(res.status).toBe(403);
  });

  it("POST /cancel returns 403 for non-coordinator staff even on their own published event", async () => {
    mockLimit.mockResolvedValueOnce([makeExistingEvent("published")]);
    const req = new Request(`http://localhost/api/workspace/events/${EVENT_ID}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cancellationReason: "Attempted unauthorized cancel" }),
    });

    const res = await CANCEL(req, { params });
    expect(res.status).toBe(403);
  });
});
