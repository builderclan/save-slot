import { describe, it, expect, vi, beforeEach } from "vitest";
import { PATCH, DELETE } from "../route";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

const {
  mockSelect,
  mockSelectFrom,
  mockSelectWhere,
  mockUpdate,
  mockUpdateSet,
  mockUpdateWhere,
  mockUpdateReturning,
  mockDelete,
  mockDeleteWhere,
  mockDeleteReturning,
  mockTransaction,
} = vi.hoisted(() => {
  const mockSelectWhere = vi.fn();
  const mockSelectFrom = vi.fn();
  const mockSelect = vi.fn();

  const mockUpdateReturning = vi.fn();
  const mockUpdateWhere = vi.fn();
  const mockUpdateSet = vi.fn();
  const mockUpdate = vi.fn();

  const mockDeleteReturning = vi.fn();
  const mockDeleteWhere = vi.fn();
  const mockDelete = vi.fn();

  const mockTransaction = vi.fn();

  mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
  mockSelect.mockReturnValue({ from: mockSelectFrom });

  mockUpdateWhere.mockReturnValue({ returning: mockUpdateReturning });
  mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
  mockUpdate.mockReturnValue({ set: mockUpdateSet });

  mockDeleteWhere.mockReturnValue({ returning: mockDeleteReturning });
  mockDelete.mockReturnValue({ where: mockDeleteWhere });

  return {
    mockSelect,
    mockSelectFrom,
    mockSelectWhere,
    mockUpdate,
    mockUpdateSet,
    mockUpdateWhere,
    mockUpdateReturning,
    mockDelete,
    mockDeleteWhere,
    mockDeleteReturning,
    mockTransaction,
  };
});

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
    transaction: mockTransaction,
  };

  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) => op(mockDbClient),
  };
});

import { getCurrentUser, type AuthSession } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

describe("Admin Venue Details API (/api/admin/venues/[id])", () => {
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
    userId: "lead-1",
    email: "lead@campus.edu",
    profile: {
      id: "lead-1",
      email: "lead@campus.edu",
      full_name: "Lead",
      role: "lead",
    },
    isAdmin: false,
    isPrincipal: false,
    isVicePrincipal: false,
    isHod: false,
    isActingHod: false,
    isFic: false,
    isStaff: false,
    isLead: true,
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
  };

  const venueId = "44444444-4444-4444-a444-444444444444";
  const mockParams = Promise.resolve({ id: venueId });

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockUpdateWhere.mockReturnValue({ returning: mockUpdateReturning });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdate.mockReturnValue({ set: mockUpdateSet });
    mockDeleteWhere.mockReturnValue({ returning: mockDeleteReturning });
    mockDelete.mockReturnValue({ where: mockDeleteWhere });
    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        select: mockSelect,
        update: mockUpdate,
        delete: mockDelete,
      };
      return callback(tx);
    });
  });

  describe("PATCH /api/admin/venues/[id]", () => {
    it("should return 400 for an invalid venue UUID on PATCH and DELETE", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      const badParams = Promise.resolve({ id: "not-a-uuid" });

      const patchRes = await PATCH(
        new Request("http://localhost/api/admin/venues/not-a-uuid", {
          method: "PATCH",
          body: JSON.stringify({ name: "Lab" }),
        }),
        { params: badParams }
      );
      expect(patchRes.status).toBe(400);

      const deleteRes = await DELETE(
        new Request("http://localhost/api/admin/venues/not-a-uuid", { method: "DELETE" }),
        { params: badParams }
      );
      expect(deleteRes.status).toBe(400);
    });

    it("should reject unauthenticated or non-admin requests with 403", async () => {
      mockGetCurrentUser.mockResolvedValue(nonAdminSession);
      const req = new Request("http://localhost/api/admin/venues/venue-uuid-1", {
        method: "PATCH",
        body: JSON.stringify({ name: "Updated Venue" }),
      });
      const res = await PATCH(req, { params: mockParams });
      expect(res.status).toBe(403);
    });

    it("should return 400 when no fields to update are provided", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      const req = new Request("http://localhost/api/admin/venues/venue-uuid-1", {
        method: "PATCH",
        body: JSON.stringify({}),
      });
      const res = await PATCH(req, { params: mockParams });
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toContain("No fields to update");
    });

    it("should return 404 when venue does not exist", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      mockUpdateReturning.mockResolvedValueOnce([]);

      const req = new Request("http://localhost/api/admin/venues/venue-uuid-1", {
        method: "PATCH",
        body: JSON.stringify({ name: "Non-existent Venue" }),
      });
      const res = await PATCH(req, { params: mockParams });
      expect(res.status).toBe(404);
      const data = await res.json();
      expect(data.error).toBe("Venue not found");
    });

    it("should update venue details successfully", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      mockUpdateReturning.mockResolvedValueOnce([
        {
          id: venueId,
          campusId: "campus-uuid-1",
          name: "Updated Lab",
          building: "Main Wing",
          capacity: 150,
          isActive: true,
        },
      ]);

      const req = new Request(`http://localhost/api/admin/venues/${venueId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: "Updated Lab",
          capacity: 150,
        }),
      });

      const res = await PATCH(req, { params: mockParams });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.venue.name).toBe("Updated Lab");
      expect(data.venue.is_active).toBe(true);
    });
  });

  describe("DELETE /api/admin/venues/[id]", () => {
    it("should prevent deletion when upcoming events exist with 400", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      // 1. Lock venue row FOR UPDATE
      mockSelectWhere.mockReturnValueOnce({
        for: () => ({
          limit: vi.fn().mockResolvedValue([{ id: venueId }]),
        }),
      });
      // 2. Check active events under lock
      mockSelectWhere.mockResolvedValueOnce([
        { id: "event-1" },
        { id: "event-2" },
      ]);

      const req = new Request("http://localhost/api/admin/venues/venue-uuid-1", {
        method: "DELETE",
      });

      const res = await DELETE(req, { params: mockParams });
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toContain("upcoming or pending event(s) are scheduled here");
    });

    it("should return 404 when venue to delete does not exist", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      // Lock venue returns empty
      mockSelectWhere.mockReturnValueOnce({
        for: () => ({
          limit: vi.fn().mockResolvedValue([]),
        }),
      });

      const req = new Request("http://localhost/api/admin/venues/venue-uuid-1", {
        method: "DELETE",
      });

      const res = await DELETE(req, { params: mockParams });
      expect(res.status).toBe(404);
      const data = await res.json();
      expect(data.error).toBe("Venue not found");
    });

    it("should allow safe deletion when no active events are scheduled", async () => {
      mockGetCurrentUser.mockResolvedValue(adminSession);
      // 1. Lock venue row FOR UPDATE
      mockSelectWhere.mockReturnValueOnce({
        for: () => ({
          limit: vi.fn().mockResolvedValue([{ id: venueId }]),
        }),
      });
      // 2. Check active events (0)
      mockSelectWhere.mockResolvedValueOnce([]);
      // 3. Transaction: detach events, then delete venue
      mockUpdateWhere.mockReturnValue({ returning: vi.fn() });
      mockDeleteWhere.mockResolvedValueOnce(undefined);

      const req = new Request(`http://localhost/api/admin/venues/${venueId}`, {
        method: "DELETE",
      });

      const res = await DELETE(req, { params: mockParams });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.deletedId).toBe(venueId);
      expect(mockTransaction).toHaveBeenCalledTimes(1);
    });
  });
});
