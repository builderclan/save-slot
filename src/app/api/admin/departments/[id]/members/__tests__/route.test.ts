import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, POST, DELETE } from "../route";
import { getCurrentUser } from "@/server/auth";
import { withDbRetry } from "@/lib/db";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: vi.fn(),
}));

const DEPT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_DEPT_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";

const baseSession = {
  userId: "u-1",
  email: "test@aisat.ac.in",
  profile: {
    id: "u-1",
    email: "test@aisat.ac.in",
    full_name: "Test User",
    role: "lead" as const,
    is_active: true,
    created_at: "",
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
  isLead: false,
};

describe("Department Members API (/api/admin/departments/[id]/members)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    const res = await GET(new Request("http://localhost/api/admin/departments/" + DEPT_ID + "/members"), {
      params: Promise.resolve({ id: DEPT_ID }),
    });
    expect(res.status).toBe(401);
  });

  it("rejects unauthorized users (e.g. club lead or HOD of another department)", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...baseSession,
      isHod: true,
      hodDepartments: [
        { id: OTHER_DEPT_ID, name: "ECE", code: "ECE", isActing: false },
      ],
    });

    const res = await GET(new Request("http://localhost/api/admin/departments/" + DEPT_ID + "/members"), {
      params: Promise.resolve({ id: DEPT_ID }),
    });
    expect(res.status).toBe(403);
  });

  it("allows scoped HOD to list department team members", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...baseSession,
      isHod: true,
      hodDepartments: [
        { id: DEPT_ID, name: "CSE", code: "CSE", isActing: false },
      ],
    });

    vi.mocked(withDbRetry).mockImplementation(async (op) => {
      const mockClient = {
        select: vi.fn().mockImplementation(() => ({
          from: () => ({
            where: () => ({
              limit: vi.fn().mockResolvedValue([{ id: DEPT_ID, name: "CSE", code: "CSE" }]),
              orderBy: () => ({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
            innerJoin: () => ({
              where: () => ({
                orderBy: vi.fn().mockResolvedValue([
                  {
                    id: "m-1",
                    userId: USER_ID,
                    role: "coordinator",
                    status: "active",
                    fullName: "Student Coord",
                    email: "coord@aisat.ac.in",
                    userRole: "lead",
                    designation: null,
                  },
                ]),
              }),
            }),
          }),
        })),
      };
      return op(mockClient as never);
    });

    const res = await GET(new Request("http://localhost/api/admin/departments/" + DEPT_ID + "/members"), {
      params: Promise.resolve({ id: DEPT_ID }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.members).toHaveLength(1);
    expect(data.members[0].userId).toBe(USER_ID);
  });

  it("allows Admin to add a coordinator to department_members", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...baseSession,
      isAdmin: true,
    });

    vi.mocked(withDbRetry).mockImplementation(async (op) => {
      const mockClient = {
        select: vi.fn().mockImplementation(() => ({
          from: () => ({
            where: () => ({
              limit: vi.fn().mockResolvedValue([
                { id: USER_ID, isActive: true, departmentId: DEPT_ID },
              ]),
            }),
          }),
        })),
        insert: vi.fn().mockImplementation(() => ({
          values: () => ({
            onConflictDoUpdate: () => ({
              returning: vi.fn().mockResolvedValue([
                { id: "m-1", departmentId: DEPT_ID, userId: USER_ID, role: "coordinator", status: "active" },
              ]),
            }),
          }),
        })),
      };
      return op(mockClient as never);
    });

    const req = new Request("http://localhost/api/admin/departments/" + DEPT_ID + "/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_ID, role: "coordinator" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: DEPT_ID }) });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.member.role).toBe("coordinator");
  });

  it("rejects adding a user from a different department", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...baseSession,
      isHod: true,
      hodDepartments: [
        { id: DEPT_ID, name: "CSE", code: "CSE", isActing: false },
      ],
    });

    vi.mocked(withDbRetry).mockImplementation(async (op) => {
      const mockClient = {
        select: vi.fn().mockImplementation(() => ({
          from: () => ({
            where: () => ({
              limit: vi.fn().mockResolvedValue([
                { id: USER_ID, isActive: true, departmentId: OTHER_DEPT_ID },
              ]),
            }),
          }),
        })),
      };
      return op(mockClient as never);
    });

    const req = new Request("http://localhost/api/admin/departments/" + DEPT_ID + "/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: USER_ID, role: "coordinator" }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: DEPT_ID }) });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/belonging to this department/i);
  });

  it("allows scoped HOD to remove a member via DELETE", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...baseSession,
      isHod: true,
      hodDepartments: [
        { id: DEPT_ID, name: "CSE", code: "CSE", isActing: false },
      ],
    });

    const mockWhere = vi.fn().mockResolvedValue([]);
    vi.mocked(withDbRetry).mockImplementation(async (op) => {
      const mockClient = {
        delete: vi.fn().mockReturnValue({ where: mockWhere }),
      };
      return op(mockClient as never);
    });

    const req = new Request(
      `http://localhost/api/admin/departments/${DEPT_ID}/members?userId=${USER_ID}`,
      { method: "DELETE" },
    );

    const res = await DELETE(req, { params: Promise.resolve({ id: DEPT_ID }) });
    expect(res.status).toBe(200);
    expect(mockWhere).toHaveBeenCalledTimes(1);
  });
});
