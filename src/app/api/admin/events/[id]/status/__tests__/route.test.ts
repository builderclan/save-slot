import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../route";
import type { AuthSession } from "@/lib/auth";

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(),
}));

const {
  mockSelect,
  mockSelectFrom,
  mockSelectWhere,
  mockSelectLimit,
  mockSelectFor,
  mockUpdate,
  mockUpdateSet,
  mockUpdateWhere,
  mockUpdateReturning,
  mockTransaction,
} = vi.hoisted(() => {
  const mockSelectFor = vi.fn();
  const mockSelectLimit = vi.fn();
  const mockSelectWhere = vi.fn();
  const mockSelectFrom = vi.fn();
  const mockSelect = vi.fn();

  const mockUpdateReturning = vi.fn();
  const mockUpdateWhere = vi.fn();
  const mockUpdateSet = vi.fn();
  const mockUpdate = vi.fn();

  const mockTransaction = vi.fn();

  mockSelectWhere.mockReturnValue({
    limit: mockSelectLimit,
    for: mockSelectFor,
  });
  mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
  mockSelect.mockReturnValue({ from: mockSelectFrom });

  mockUpdateWhere.mockReturnValue({ returning: mockUpdateReturning });
  mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
  mockUpdate.mockReturnValue({ set: mockUpdateSet });

  return {
    mockSelect,
    mockSelectFrom,
    mockSelectWhere,
    mockSelectLimit,
    mockSelectFor,
    mockUpdate,
    mockUpdateSet,
    mockUpdateWhere,
    mockUpdateReturning,
    mockTransaction,
  };
});

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
    update: mockUpdate,
    transaction: mockTransaction,
  };

  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) => op(mockDbClient),
  };
});

vi.mock("@/server/workflows", () => ({
  decideExecutiveEvent: vi.fn(),
}));

import { getCurrentUser } from "@/lib/auth";
import { decideExecutiveEvent } from "@/server/workflows";

const mockGetCurrentUser = vi.mocked(getCurrentUser);
const mockDecideExecutiveEvent = vi.mocked(decideExecutiveEvent);

function makeSession(role: AuthSession["profile"]["role"]): AuthSession {
  return {
    userId: `${role}-uuid`,
    email: `${role}@aisat.ac.in`,
    profile: {
      id: `${role}-uuid`,
      email: `${role}@aisat.ac.in`,
      full_name: `${role} user`,
      role,
    },
    isAdmin: role === "admin",
    isPrincipal: role === "principal" || role === "vice_principal",
    isVicePrincipal: role === "vice_principal",
    isHod: role === "hod",
    isActingHod: false,
    isFic: role === "fic",
    isStaff: role === "staff",
    isLead: role === "lead",
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
  };
}

describe("POST /api/admin/events/[id]/status (Executive Authority & Admin Isolation)", () => {
  const eventId = "e1111111-2222-3333-4444-555555555555";
  const venueId = "v1111111-2222-3333-4444-555555555555";

  const adminSession = makeSession("admin");
  const principalSession = makeSession("principal");
  const vicePrincipalSession = makeSession("vice_principal");
  const leadSession = makeSession("lead");

  const sampleUpdatedEvent = {
    id: eventId,
    originType: "community",
    communityId: "comm-1",
    venueId: venueId,
    title: "Design Summit 2026",
    slug: "design-summit-2026",
    description: "Annual design summit.",
    category: "Tech",
    startTime: new Date("2026-10-25T14:00:00.000Z"),
    endTime: new Date("2026-10-25T17:00:00.000Z"),
    locationName: "Main Auditorium",
    status: "published",
    rejectionReason: null,
    reviewedBy: "principal-uuid",
    createdAt: new Date("2026-10-01T10:00:00.000Z"),
    updatedAt: new Date("2026-10-25T14:00:00.000Z"),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectFor.mockResolvedValue([]);
    mockSelectLimit.mockResolvedValue([]);
    mockSelectWhere.mockReturnValue({
      limit: mockSelectLimit,
      for: mockSelectFor,
    });
    mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockUpdateWhere.mockReturnValue({ returning: mockUpdateReturning });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdate.mockReturnValue({ set: mockUpdateSet });
    mockTransaction.mockImplementation(async (cb) => {
      const tx = {
        select: mockSelect,
        update: mockUpdate,
      };
      return cb(tx);
    });
  });

  it("blocks IT Admin (403 Forbidden) from approving or rejecting events", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(adminSession);

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toContain("Principal or Vice Principal approval authority required");
  });

  it("returns 403 Forbidden when user is a Lead or unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(leadSession);

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(403);
  });

  it("returns 400 Bad Request when Principal submits a malformed event ID", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);

    const req = new Request("http://localhost/api/admin/events/not-a-uuid/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: "not-a-uuid" }) });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Invalid event ID");
  });

  it("returns 400 Bad Request when Principal submits an invalid or unsupported status", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "pending_executive" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Status must be");
  });

  it("returns 404 Not Found when event does not exist", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);
    mockDecideExecutiveEvent.mockResolvedValueOnce({
      ok: false,
      status: 404,
      error: "Event not found.",
    });

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(404);
  });

  it("returns 409 Conflict when publishing an event that collides with another booked event", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);
    mockDecideExecutiveEvent.mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: "Venue collision detected.",
    });

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(409);
  });

  it("approves event as Principal and returns 200 when clash check passes cleanly", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);
    mockDecideExecutiveEvent.mockResolvedValueOnce({
      ok: true,
      data: {
        status: "published",
        referenceNumber: "AISAT/2026-27/CC/001",
        academicYear: "2026-27",
      },
    });
    mockSelectLimit.mockResolvedValueOnce([sampleUpdatedEvent]);

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.event.status).toBe("published");
    expect(mockDecideExecutiveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId,
        actorSession: principalSession,
        decision: "approve",
      })
    );
  });

  it("returns 409 Conflict when concurrent transaction locks a colliding event right before update", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);
    mockDecideExecutiveEvent.mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: "Cannot publish event: Concurrent approval clash detected.",
    });

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error).toContain("Concurrent approval clash detected");
  });

  it("updates status to rejected with reason without executing conflict check", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(principalSession);
    const rejectedEvent = {
      ...sampleUpdatedEvent,
      status: "rejected",
      rejectionReason: "Faculty advisor signature missing.",
    };

    mockDecideExecutiveEvent.mockResolvedValueOnce({
      ok: true,
      data: { status: "rejected" },
    });
    mockSelectLimit.mockResolvedValueOnce([rejectedEvent]);

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "rejected",
        rejectionReason: "Faculty advisor signature missing.",
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.event.rejection_reason).toBe("Faculty advisor signature missing.");
    expect(mockDecideExecutiveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId,
        decision: "reject",
        remarks: "Faculty advisor signature missing.",
      })
    );
  });

  it("authorizes Vice Principal to approve events with identical executive authority", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(vicePrincipalSession);
    mockDecideExecutiveEvent.mockResolvedValueOnce({
      ok: true,
      data: { status: "published" },
    });
    mockSelectLimit.mockResolvedValueOnce([
      {
        ...sampleUpdatedEvent,
        reviewedBy: vicePrincipalSession.userId,
      },
    ]);

    const req = new Request(`http://localhost/api/admin/events/${eventId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: eventId }) });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.event.status).toBe("published");
    expect(mockDecideExecutiveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorSession: vicePrincipalSession,
        decision: "approve",
      })
    );
  });
});
