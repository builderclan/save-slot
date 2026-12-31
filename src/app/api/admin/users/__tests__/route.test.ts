import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, POST } from "../route";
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
  mockTransaction,
  mockCreateUser,
  mockDeleteUser,
} = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockTransaction: vi.fn(),
  mockCreateUser: vi.fn(),
  mockDeleteUser: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        createUser: mockCreateUser,
        deleteUser: mockDeleteUser,
      },
    },
  }),
}));

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  const mockDbClient = {
    select: mockSelect,
    transaction: mockTransaction,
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

describe("Admin Users API (/api/admin/users)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects non-admin/non-principal users on GET", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("staff"));
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns formatted users with department and community joins on GET", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));

    let call = 0;
    mockSelect.mockImplementation(() => {
      call++;
      if (call === 1) {
        return {
          from: () => ({
            innerJoin: () => ({
              where: () => ({
                groupBy: () => ({
                  as: () => ({}),
                }),
              }),
            }),
          }),
        };
      }
      return {
        from: () => ({
          leftJoin: () => ({
            leftJoin: () => ({
              orderBy: () => ({
                limit: vi.fn().mockResolvedValue([
                  {
                    id: "u-hod-1",
                    email: "hod.cse@aisat.ac.in",
                    fullName: "Dr. Anitha S.",
                    role: "hod",
                    designation: "Professor & HOD, CSE",
                    departmentId: "dept-cse",
                    departmentName: "Computer Science",
                    departmentCode: "CSE",
                    isActive: true,
                    createdAt: new Date("2026-10-01T00:00:00Z"),
                  },
                ]),
              }),
            }),
          }),
        }),
      };
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.users).toHaveLength(1);
    expect(data.users[0].role).toBe("hod");
    expect(data.users[0].department_code).toBe("CSE");
  });

  it("denies Principal from provisioning users on POST (IT Admin only)", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("principal"));
    const res = await POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(403);
  });

  it("provisions faculty user via Supabase Admin API with department and FIC membership on POST", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    });
    mockCreateUser.mockResolvedValueOnce({
      data: { user: { id: "u-new-1" } },
      error: null,
    });

    const mockTxInsert = vi.fn().mockImplementation(() => ({
      values: () => ({
        returning: vi.fn().mockResolvedValue([
          {
            id: "u-new-1",
            email: "arun.cse@aisat.ac.in",
            fullName: "Prof. Arun Kumar",
            role: "staff",
            designation: "Assistant Professor, CSE",
            departmentId: "11111111-1111-4111-a111-111111111111",
            isActive: true,
            createdAt: new Date("2026-10-01T00:00:00Z"),
          },
        ]),
        onConflictDoUpdate: vi.fn().mockResolvedValue([]),
      }),
    }));

    mockTransaction.mockImplementation(async (cb) =>
      cb({ insert: mockTxInsert })
    );

    const res = await POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Prof. Arun Kumar",
          email: "arun.cse@aisat.ac.in",
          password: "password123",
          role: "staff",
          designation: "Assistant Professor, CSE",
          departmentId: "11111111-1111-4111-a111-111111111111",
          communityId: "22222222-2222-4222-a222-222222222222",
          communityMemberRole: "fic",
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.user.role).toBe("staff");
    expect(mockCreateUser).toHaveBeenCalledWith({
      email: "arun.cse@aisat.ac.in",
      password: "password123",
      email_confirm: true,
      user_metadata: { full_name: "Prof. Arun Kumar", role: "staff" },
    });
    expect(mockTxInsert).toHaveBeenCalledTimes(2);
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "user.created",
        targetType: "user",
        targetId: "u-new-1",
      })
    );
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });

  it("rolls back the Supabase Auth user if the DB transaction fails on POST", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    });
    mockCreateUser.mockResolvedValueOnce({
      data: { user: { id: "u-orphan-1" } },
      error: null,
    });
    mockDeleteUser.mockResolvedValueOnce({ data: {}, error: null });
    mockTransaction.mockRejectedValueOnce(new Error("DB insert failed"));

    const res = await POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Prof. Test",
          email: "test@aisat.ac.in",
          password: "strongpassword123",
          role: "staff",
        }),
      })
    );
    expect(res.status).toBe(500);
    expect(mockDeleteUser).toHaveBeenCalledWith("u-orphan-1");
    errorSpy.mockRestore();
  });

  it("does not roll back the Supabase Auth user if the DB row was already committed", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    let selectCall = 0;
    mockSelect.mockImplementation(() => {
      selectCall++;
      return {
        from: () => ({
          where: () => ({
            limit: vi
              .fn()
              .mockResolvedValue(selectCall === 1 ? [] : [{ id: "u-committed-1" }]),
          }),
        }),
      };
    });
    mockCreateUser.mockResolvedValueOnce({
      data: { user: { id: "u-committed-1" } },
      error: null,
    });
    mockTransaction.mockRejectedValueOnce(new Error("Connection dropped after commit"));

    const res = await POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Prof. Committed",
          email: "committed@aisat.ac.in",
          password: "strongpassword123",
          role: "staff",
        }),
      })
    );
    expect(res.status).toBe(500);
    expect(mockDeleteUser).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("preserves the Auth user if verifying the profile commit state fails on POST", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    let selectCall = 0;
    mockSelect.mockImplementation(() => ({
      from: () => ({
        where: () => ({
          limit: () => {
            selectCall += 1;
            if (selectCall === 1) return Promise.resolve([]);
            return Promise.reject(new Error("Connection reset during verify"));
          },
        }),
      }),
    }));
    mockCreateUser.mockResolvedValueOnce({
      data: { user: { id: "u-unknown-1" } },
      error: null,
    });
    mockTransaction.mockRejectedValueOnce(new Error("Connection lost"));

    const res = await POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Prof. Unknown",
          email: "unknown@aisat.ac.in",
          password: "strongpassword123",
          role: "staff",
        }),
      })
    );
    expect(res.status).toBe(500);
    expect(mockDeleteUser).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("returns 400 when Supabase Auth reports duplicate email", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    });
    mockCreateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "A user with this email address has already been registered" },
    });

    const res = await POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Prof. Duplicate",
          email: "dup@aisat.ac.in",
          password: "strongpassword123",
          role: "staff",
        }),
      })
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("already exists");
  });
});
