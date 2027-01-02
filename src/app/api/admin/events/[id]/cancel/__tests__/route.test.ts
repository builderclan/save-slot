import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../route";
import type { AuthSession } from "@/server/auth";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

const mockRecordAdminAudit = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/audit", () => ({
  recordAdminAudit: (...args: unknown[]) => mockRecordAdminAudit(...args),
}));

const mockRecordApprovalAudit = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/workflows", () => ({
  recordApprovalAudit: (...args: unknown[]) => mockRecordApprovalAudit(...args),
}));

const mockDispatchNotifications = vi.fn().mockResolvedValue(undefined);
const mockGetStage2Ids = vi.fn().mockResolvedValue(["fic-1"]);
const mockGetExecIds = vi.fn().mockResolvedValue(["principal-1"]);
vi.mock("@/server/notifications", () => ({
  dispatchNotifications: (...args: unknown[]) =>
    mockDispatchNotifications(...args),
  getStage2NotificationUserIds: (...args: unknown[]) =>
    mockGetStage2Ids(...args),
  getExecutiveUserIds: (...args: unknown[]) => mockGetExecIds(...args),
}));

const {
  mockSelect,
  mockUpdate,
  mockUpdateReturning,
  mockTransaction,
} = vi.hoisted(() => {
  const mockSelect = vi.fn();
  const mockUpdateReturning = vi.fn();
  const mockUpdateWhere = vi.fn(() => ({ returning: mockUpdateReturning }));
  const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
  const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));
  const mockTransaction = vi.fn();
  return { mockSelect, mockUpdate, mockUpdateReturning, mockTransaction };
});

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
    update: mockUpdate,
    transaction: mockTransaction,
  };
  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) =>
      op(mockDbClient),
  };
});

import { getCurrentUser } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

describe("POST /api/admin/events/[id]/cancel", () => {
  const eventId = "eeeeeeee-1111-4111-8111-111111111111";
  const params = Promise.resolve({ id: eventId });

  const adminSession: AuthSession = {
    userId: "admin-1",
    email: "admin@campus.edu",
    profile: {
      id: "admin-1",
      email: "admin@campus.edu",
      full_name: "IT Admin",
      role: "admin",
    },
    isAdmin: true,
    isPrincipal: false,
    isVicePrincipal: false,
    isHod: false,
    isActingHod: false,
    isFic: false,
    isStaff: false,
    isLead: false,
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
  };

  function queueSelectResults(rowsList: unknown[][]) {
    let idx = 0;
    mockSelect.mockImplementation(() => {
      const rows = rowsList[idx++] ?? [];
      return {
        from: () => ({
          where: () => ({
            for: () => ({ limit: vi.fn().mockResolvedValue(rows) }),
            then: (resolve: (v: unknown) => unknown) =>
              Promise.resolve(rows).then(resolve),
          }),
        }),
      };
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation((cb: (tx: unknown) => Promise<unknown>) =>
      cb({ select: mockSelect, update: mockUpdate }),
    );
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);
    const res = await POST(
      new Request(`http://localhost/api/admin/events/${eventId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ cancellationReason: "Cleanup test event" }),
      }),
      { params },
    );
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-admin callers", async () => {
    mockGetCurrentUser.mockResolvedValueOnce({
      ...adminSession,
      isAdmin: false,
      isPrincipal: true,
    });
    const res = await POST(
      new Request(`http://localhost/api/admin/events/${eventId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ cancellationReason: "Cleanup test event" }),
      }),
      { params },
    );
    expect(res.status).toBe(403);
  });

  it("returns 400 when cancellation reason is too short", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    const res = await POST(
      new Request(`http://localhost/api/admin/events/${eventId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ cancellationReason: "no" }),
      }),
      { params },
    );
    expect(res.status).toBe(400);
  });

  it("returns 409 when event is not published or needs_reschedule", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    queueSelectResults([
      [{ id: eventId, title: "Draft Event", status: "draft" }],
    ]);

    const res = await POST(
      new Request(`http://localhost/api/admin/events/${eventId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ cancellationReason: "Should not cancel draft" }),
      }),
      { params },
    );
    expect(res.status).toBe(409);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("cancels a published event, audits, and notifies stakeholders", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    const start = new Date("2027-01-12T10:00:00.000Z");
    const end = new Date("2027-01-12T12:00:00.000Z");

    queueSelectResults([
      [
        {
          id: eventId,
          title: "Published Summit",
          status: "published",
          originType: "community",
          referenceNumber: "AISAT/2026-27/CC/010",
          createdBy: "lead-1",
        },
      ],
      [{ entityType: "community", departmentId: null, communityId: "comm-1" }],
    ]);

    mockUpdateReturning.mockResolvedValueOnce([
      {
        id: eventId,
        title: "Published Summit",
        slug: "published-summit",
        description: "Test summit description",
        category: "Tech",
        status: "cancelled",
        cancellationReason: "Speaker unavailable",
        startTime: start,
        endTime: end,
        locationName: "Online",
      },
    ]);

    const res = await POST(
      new Request(`http://localhost/api/admin/events/${eventId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ cancellationReason: "Speaker unavailable" }),
      }),
      { params },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.event.status).toBe("cancelled");
    expect(mockRecordApprovalAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventId,
        stage: "workspace",
        action: "cancelled",
      }),
    );
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "event.cancelled",
        targetType: "event",
        targetId: eventId,
      }),
    );
    expect(mockDispatchNotifications).toHaveBeenCalledTimes(1);
    const notified = mockDispatchNotifications.mock.calls[0][1];
    expect(notified.map((n: { userId: string }) => n.userId).sort()).toEqual([
      "fic-1",
      "lead-1",
      "principal-1",
    ]);
  });
});
