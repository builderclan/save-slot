import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, PATCH, DELETE } from "../route";
import type { AuthSession } from "@/server/auth";

const mockRecordAdminAudit = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/audit", () => ({
  recordAdminAudit: (...args: unknown[]) => mockRecordAdminAudit(...args),
}));

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

const {
  mockSelect,
  mockUpdate,
  mockUpdateReturning,
  mockDelete,
} = vi.hoisted(() => {
  const mockUpdateReturning = vi.fn();
  const mockUpdateWhere = vi.fn(() => ({ returning: mockUpdateReturning }));
  const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
  const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

  const mockDeleteReturning = vi.fn();
  const mockDeleteWhere = vi.fn(() => ({ returning: mockDeleteReturning }));
  const mockDelete = vi.fn(() => ({ where: mockDeleteWhere }));

  return {
    mockSelect: vi.fn(),
    mockUpdate,
    mockUpdateReturning,
    mockDelete,
  };
});

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  const mockDbClient: {
    select: typeof mockSelect;
    update: typeof mockUpdate;
    delete: typeof mockDelete;
    transaction: (op: (tx: typeof mockDbClient) => Promise<unknown>) => Promise<unknown>;
  } = {
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
    transaction: (op) => op(mockDbClient),
  };
  return {
    ...actual,
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) => op(mockDbClient),
  };
});

import { getCurrentUser } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

function makeSession(role: AuthSession["profile"]["role"]): AuthSession {
  return {
    userId: `${role}-1`,
    email: `${role}@aisat.ac.in`,
    profile: { id: `${role}-1`, email: `${role}@aisat.ac.in`, full_name: role, role },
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

describe("Admin Department Details & Emergency Acting HOD API (/api/admin/departments/[id])", () => {
  const deptId = "11111111-1111-4111-a111-111111111111";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows Principal emergency Acting HOD toggle when actingHodUserId exists", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("principal"));
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: vi.fn().mockResolvedValue([
              { id: deptId, name: "CSE", code: "CSE", hodUserId: "u-hod-1", actingHodUserId: "u-acting-1", isActingHodActive: false },
            ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            for: () => ({
              limit: vi.fn().mockResolvedValue([
                { id: deptId, name: "CSE", code: "CSE", hodUserId: "u-hod-1", actingHodUserId: "u-acting-1", isActingHodActive: false },
              ]),
            }),
          }),
        }),
      });
    mockUpdateReturning.mockResolvedValueOnce([
      {
        id: deptId,
        name: "CSE",
        code: "CSE",
        actingHodUserId: "u-acting-1",
        isActingHodActive: true,
        isActive: true,
        createdAt: new Date("2026-10-01T00:00:00Z"),
      },
    ]);

    const res = await PATCH(
      new Request(`http://localhost/api/admin/departments/${deptId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActingHodActive: true }),
      }),
      { params: Promise.resolve({ id: deptId }) }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.department.is_acting_hod_active).toBe(true);
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "department.acting_hod_toggled",
        targetType: "department",
        targetId: deptId,
      })
    );
  });

  it("blocks Principal from renaming department code (IT Admin only)", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("principal"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: deptId, name: "CSE", code: "CSE", actingHodUserId: "u-acting-1" },
          ]),
        }),
      }),
    });

    const res = await PATCH(
      new Request(`http://localhost/api/admin/departments/${deptId}`, {
        method: "PATCH",
        body: JSON.stringify({ code: "CS" }),
      }),
      { params: Promise.resolve({ id: deptId }) }
    );
    expect(res.status).toBe(403);
  });

  it("rejects activating Acting HOD mode if no actingHodUserId is assigned", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: deptId, name: "ECE", code: "ECE", actingHodUserId: null },
          ]),
        }),
      }),
    });

    const res = await PATCH(
      new Request(`http://localhost/api/admin/departments/${deptId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActingHodActive: true }),
      }),
      { params: Promise.resolve({ id: deptId }) }
    );
    expect(res.status).toBe(400);
  });

  it("blocks deletion when active events belong to the department", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            for: () => ({
              limit: vi.fn().mockResolvedValue([{ id: deptId, code: "CSE" }]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: vi.fn().mockResolvedValue([{ id: "ev-active-1" }]),
          }),
        }),
      });

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: deptId }),
    });
    expect(res.status).toBe(400);
  });

  it("denies non-admin/non-principal access on GET", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("staff"));
    const res = await GET(new Request(`http://localhost/api/admin/departments/${deptId}`), {
      params: Promise.resolve({ id: deptId }),
    });
    expect(res.status).toBe(403);
  });

  it("rejects invalid UUID on GET", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    const res = await GET(new Request("http://localhost/api/admin/departments/not-a-uuid"), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns department detail payload on GET", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          leftJoin: () => ({
            leftJoin: () => ({
              where: () => ({
                limit: vi.fn().mockResolvedValue([
                  {
                    id: deptId,
                    name: "Electronics & Communication Engineering",
                    code: "ECE",
                    hodUserId: "u-hod",
                    actingHodUserId: "u-act",
                    isActingHodActive: true,
                    actingHodToggledBy: "admin-1",
                    actingHodToggledAt: new Date("2026-10-01T10:00:00Z"),
                    isActive: true,
                    createdAt: new Date("2026-09-01T00:00:00Z"),
                    hod: { id: "u-hod", fullName: "Dr. Rajesh Nair", email: "rajesh@aisat.ac.in" },
                    actingHod: { id: "u-act", fullName: "Prof. Deepa George", email: "deepa@aisat.ac.in" },
                  },
                ]),
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              orderBy: vi.fn().mockResolvedValue([
                {
                  id: "mem-1",
                  userId: "u-team-1",
                  role: "coordinator",
                  fullName: "Neha Thomas",
                  email: "neha@aisat.ac.in",
                  userRole: "staff",
                  designation: "Assistant Professor",
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "u-hod",
                  fullName: "Dr. Rajesh Nair",
                  email: "rajesh@aisat.ac.in",
                  role: "hod",
                  designation: "Professor & HOD",
                  isActive: true,
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "ev-1",
                  title: "VLSI Workshop",
                  slug: "vlsi-workshop",
                  category: "Workshop",
                  startTime: new Date("2026-12-15T09:00:00Z"),
                  endTime: new Date("2026-12-15T12:00:00Z"),
                  locationName: "Main Auditorium",
                  status: "published",
                },
              ]),
            }),
          }),
        }),
      });

    const res = await GET(new Request(`http://localhost/api/admin/departments/${deptId}`), {
      params: Promise.resolve({ id: deptId }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.department.code).toBe("ECE");
    expect(data.department.team_count).toBe(1);
    expect(data.teamMembers).toHaveLength(1);
    expect(data.users).toHaveLength(1);
    expect(data.hasMoreUsers).toBe(false);
    expect(data.events).toHaveLength(1);
  });
});
