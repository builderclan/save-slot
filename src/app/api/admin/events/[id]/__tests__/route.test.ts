import { describe, it, expect, vi, beforeEach } from "vitest";
import { DELETE } from "../route";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

const mockRecordAdminAudit = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/audit", () => ({
  recordAdminAudit: (...args: unknown[]) => mockRecordAdminAudit(...args),
}));

const {
  mockSelectLimit,
  mockSelectFor,
  mockSelectWhere,
  mockSelectFrom,
  mockSelect,
  mockDeleteWhere,
  mockDelete,
  mockTransaction,
} = vi.hoisted(() => {
  const mockSelectLimit = vi.fn();
  const mockSelectFor = vi.fn(() => ({ limit: mockSelectLimit }));
  const mockSelectWhere = vi.fn(() => ({ for: mockSelectFor }));
  const mockSelectFrom = vi.fn(() => ({ where: mockSelectWhere }));
  const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));

  const mockDeleteWhere = vi.fn().mockResolvedValue([]);
  const mockDelete = vi.fn(() => ({ where: mockDeleteWhere }));
  const mockTransaction = vi.fn();

  return {
    mockSelectLimit,
    mockSelectFor,
    mockSelectWhere,
    mockSelectFrom,
    mockSelect,
    mockDeleteWhere,
    mockDelete,
    mockTransaction,
  };
});

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
    delete: mockDelete,
    transaction: mockTransaction,
  };

  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) =>
      op(mockDbClient),
  };
});

import { getCurrentUser, type AuthSession } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

describe("DELETE /api/admin/events/[id]", () => {
  const adminSession: AuthSession = {
    userId: "admin-1",
    email: "admin@campus.edu",
    profile: {
      id: "admin-1",
      email: "admin@campus.edu",
      full_name: "Admin User",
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

  const nonAdminSession: AuthSession = {
    ...adminSession,
    userId: "lead-1",
    email: "lead@campus.edu",
    profile: {
      id: "lead-1",
      email: "lead@campus.edu",
      full_name: "Lead",
      role: "lead",
    },
    isAdmin: false,
    isLead: true,
  };

  const eventUuid = "eeeeeeee-1111-4111-8111-111111111111";
  const mockParams = Promise.resolve({ id: eventUuid });

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectFor.mockReturnValue({ limit: mockSelectLimit });
    mockSelectWhere.mockReturnValue({ for: mockSelectFor });
    mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockDeleteWhere.mockResolvedValue([]);
    mockDelete.mockReturnValue({ where: mockDeleteWhere });
    mockTransaction.mockImplementation((cb: (tx: unknown) => Promise<unknown>) =>
      cb({ select: mockSelect, delete: mockDelete })
    );
  });

  it("should return 401 when session is missing", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(null);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(401);
  });

  it("should return 403 when user is not an admin", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(nonAdminSession);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(403);
  });

  it("should return 404 when the target event does not exist", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    mockSelectLimit.mockResolvedValueOnce([]);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(404);
  });

  it("should return 409 when trying to hard-delete a published or completed event", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: eventUuid,
        title: "Annual Summit",
        status: "published",
        referenceNumber: "AISAT/2026-27/CSE/001",
        originType: "department",
      },
    ]);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(409);
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockRecordAdminAudit).not.toHaveBeenCalled();
  });

  it("should delete draft events and record an audit log entry", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: eventUuid,
        title: "Draft Event",
        status: "draft",
        referenceNumber: null,
        originType: "community",
      },
    ]);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.deletedId).toBe(eventUuid);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "event.deleted",
        targetType: "event",
        targetId: eventUuid,
      })
    );
  });

  it("should delete rejected events and record an audit log entry", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: eventUuid,
        title: "Rejected Event",
        status: "rejected",
        referenceNumber: null,
        originType: "community",
      },
    ]);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(200);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "event.deleted",
        targetType: "event",
        targetId: eventUuid,
      })
    );
  });

  it("should delete cancelled events and record an audit log entry", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: eventUuid,
        title: "Cancelled Event",
        status: "cancelled",
        referenceNumber: "AISAT/2026-27/CC/010",
        originType: "community",
      },
    ]);

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(200);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "event.deleted",
        targetType: "event",
        targetId: eventUuid,
      })
    );
  });

  it("should return 500 when database deletion fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: eventUuid,
        title: "Rejected Event",
        status: "rejected",
        referenceNumber: null,
        originType: "community",
      },
    ]);
    mockDeleteWhere.mockRejectedValueOnce(new Error("Database connection lost"));

    const req = new Request(`http://localhost/api/admin/events/${eventUuid}`, {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: mockParams });
    expect(res.status).toBe(500);
    errorSpy.mockRestore();
  });
});
