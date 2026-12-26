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
  mockTransaction,
  mockUpdateUserById,
  mockDeleteUser,
} = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockTransaction: vi.fn(),
  mockUpdateUserById: vi.fn(),
  mockDeleteUser: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        updateUserById: mockUpdateUserById,
        deleteUser: mockDeleteUser,
      },
    },
  }),
}));

vi.mock("@/lib/db", () => {
  const mockDbClient = {
    select: mockSelect,
    transaction: mockTransaction,
  };
  return {
    db: mockDbClient,
    withDbRetry: (op: (client: typeof mockDbClient) => Promise<unknown>) => op(mockDbClient),
  };
});

import { getCurrentUser } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

function makeSession(role: AuthSession["profile"]["role"]): AuthSession {
  return {
    userId: "bbbbbbbb-1111-4111-8111-111111111111",
    email: `${role}@aisat.ac.in`,
    profile: { id: "bbbbbbbb-1111-4111-8111-111111111111", email: `${role}@aisat.ac.in`, full_name: role, role },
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

describe("Admin User Details API (/api/admin/users/[id])", () => {
  const targetUserId = "aaaaaaaa-1111-4111-8111-111111111111";
  const adminUserId = "bbbbbbbb-1111-4111-8111-111111111111";
  const mockParams = Promise.resolve({ id: targetUserId });
  const makeCurrentUser = (
    overrides: Partial<{
      role: string;
      departmentId: string | null;
      isActive: boolean;
      isDeleting: boolean;
    }> = {}
  ) => ({
    id: targetUserId,
    role: "staff",
    departmentId: null,
    isActive: true,
    isDeleting: false,
    ...overrides,
  });
  const makeTxUserSelect = (user: ReturnType<typeof makeCurrentUser>) =>
    vi.fn(() => ({
      from: () => ({
        where: () => ({
          for: () => ({
            limit: vi.fn().mockResolvedValue([user]),
          }),
        }),
      }),
    }));
  const makeTxSelectSequence = (...results: unknown[][]) => {
    let index = 0;
    return vi.fn(() => {
      const result = results[index++] ?? [];
      const limit = vi.fn().mockResolvedValue(result);
      return {
        from: () => ({
          where: () => ({
            limit,
            for: () => ({ limit }),
          }),
        }),
      };
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateUserById.mockResolvedValue({ data: { user: {} }, error: null });
    mockDeleteUser.mockResolvedValue({ data: {}, error: null });
  });

  it("blocks non-admin requests", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("principal"));
    const res = await GET(new Request("http://localhost"), { params: mockParams });
    expect(res.status).toBe(403);
  });

  it("returns 404 when user does not exist on GET", async () => {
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
              where: () => ({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      };
    });

    const res = await GET(new Request("http://localhost"), { params: mockParams });
    expect(res.status).toBe(404);
  });

  it("updates user profile and active status on PATCH", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: targetUserId, role: "staff", email: "arun@aisat.ac.in" },
          ]),
        }),
      }),
    });

    const mockTxUpdate = vi.fn().mockReturnValue({
      set: () => ({ where: vi.fn().mockResolvedValue([]) }),
    });
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser()),
        update: mockTxUpdate,
        execute: vi.fn().mockResolvedValue([]),
        transaction: () => Promise.resolve([]),
        delete: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
        insert: vi.fn(),
      })
    );

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/user-target-id", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: "Dr. Arun Kumar",
          role: "hod",
          isActive: true,
        }),
      }),
      { params: mockParams }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(mockTxUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdateUserById).toHaveBeenCalledWith(targetUserId, {
      user_metadata: { full_name: "Dr. Arun Kumar", role: "hod" },
      ban_duration: "none",
    });
  });

  it("bans the user in Supabase Auth when isActive is set to false", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: targetUserId, role: "staff", email: "arun@aisat.ac.in" },
          ]),
        }),
      }),
    });

    const mockTxUpdate = vi.fn().mockReturnValue({
      set: () => ({ where: vi.fn().mockResolvedValue([]) }),
    });
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser()),
        update: mockTxUpdate,
        execute: vi.fn().mockResolvedValue([]),
        delete: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
        insert: vi.fn(),
      })
    );

    const res = await PATCH(
      new Request(`http://localhost/api/admin/users/${targetUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      }),
      { params: mockParams }
    );
    expect(res.status).toBe(200);
    expect(mockUpdateUserById).toHaveBeenCalledWith(targetUserId, {
      ban_duration: "876000h",
    });
  });

  it("uses the locked active state when classifying a concurrent reactivation", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            {
              id: targetUserId,
              role: "staff",
              email: "arun@aisat.ac.in",
              isActive: true,
            },
          ]),
        }),
      }),
    });

    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser({ isActive: false })),
        update: vi.fn().mockReturnValue({
          set: () => ({ where: vi.fn().mockResolvedValue([]) }),
        }),
        execute: vi.fn().mockResolvedValue([]),
        insert: vi.fn(),
      })
    );

    const res = await PATCH(
      new Request(`http://localhost/api/admin/users/${targetUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: true }),
      }),
      { params: mockParams }
    );

    expect(res.status).toBe(200);
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "user.reactivated" })
    );
  });

  it("rejects PATCH while a user deletion is in progress", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: targetUserId, role: "staff", email: "arun@aisat.ac.in" },
          ]),
        }),
      }),
    });

    const txUpdate = vi.fn();
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser({ isDeleting: true })),
        update: txUpdate,
        execute: vi.fn().mockResolvedValue([]),
      })
    );

    const res = await PATCH(
      new Request(`http://localhost/api/admin/users/${targetUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ fullName: "Dr. Arun Kumar" }),
      }),
      { params: mockParams }
    );

    expect(res.status).toBe(409);
    expect(txUpdate).not.toHaveBeenCalled();
    expect(mockUpdateUserById).not.toHaveBeenCalled();
    expect(mockRecordAdminAudit).not.toHaveBeenCalled();
  });

  it("returns 500 if syncing ban status to Supabase Auth fails on PATCH", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: targetUserId, role: "staff", email: "arun@aisat.ac.in" },
          ]),
        }),
      }),
    });

    const mockTxUpdate = vi.fn().mockReturnValue({
      set: () => ({ where: vi.fn().mockResolvedValue([]) }),
    });
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser()),
        update: mockTxUpdate,
        execute: vi.fn().mockResolvedValue([]),
        delete: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
        insert: vi.fn(),
      })
    );
    mockUpdateUserById.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Auth service unavailable" },
    });

    const res = await PATCH(
      new Request(`http://localhost/api/admin/users/${targetUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      }),
      { params: mockParams }
    );
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.error).toContain("failed to sync authentication status");
    expect(mockRecordAdminAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "user.deactivated",
        targetType: "user",
        targetId: targetUserId,
        metadata: expect.objectContaining({ authSyncFailed: true }),
      })
    );
    errorSpy.mockRestore();
  });

  it("assigns multiple communities with per-community roles on PATCH", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: targetUserId, role: "staff", email: "arun@aisat.ac.in" },
          ]),
        }),
      }),
    });

    const insertedValues: unknown[] = [];
    const mockTxDelete = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue([]),
    });
    const mockTxInsert = vi.fn().mockReturnValue({
      values: (val: unknown) => {
        insertedValues.push(val);
        return {
          onConflictDoUpdate: vi.fn().mockResolvedValue([]),
        };
      },
    });
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser()),
        execute: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        transaction: () => Promise.resolve([]),
        delete: mockTxDelete,
        insert: mockTxInsert,
      })
    );

    const comm1 = "11111111-1111-4111-8111-111111111111";
    const comm2 = "22222222-2222-4222-8222-222222222222";
    const res = await PATCH(
      new Request("http://localhost/api/admin/users/user-target-id", {
        method: "PATCH",
        body: JSON.stringify({
          communityAssignments: [
            { communityId: comm1, role: "fic" },
            { communityId: comm2, role: "member" },
          ],
        }),
      }),
      { params: mockParams }
    );
    expect(res.status).toBe(200);
    expect(mockTxDelete).toHaveBeenCalledTimes(1);
    expect(mockTxInsert).toHaveBeenCalledTimes(2);
    expect(insertedValues).toEqual([
      { communityId: comm1, userId: targetUserId, role: "fic", status: "active" },
      { communityId: comm2, userId: targetUserId, role: "member", status: "active" },
    ]);
  });

  it("clears all community assignments when communityAssignments is empty on PATCH", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([
            { id: targetUserId, role: "lead", email: "alice@aisat.ac.in" },
          ]),
        }),
      }),
    });

    const mockTxDelete = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue([]),
    });
    const mockTxInsert = vi.fn();
    mockTransaction.mockImplementation(async (cb) =>
      cb({
        select: makeTxUserSelect(makeCurrentUser({ role: "lead" })),
        execute: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        transaction: () => Promise.resolve([]),
        delete: mockTxDelete,
        insert: mockTxInsert,
      })
    );

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/user-target-id", {
        method: "PATCH",
        body: JSON.stringify({ communityAssignments: [] }),
      }),
      { params: mockParams }
    );
    expect(res.status).toBe(200);
    expect(mockTxDelete).toHaveBeenCalledTimes(1);
    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it("prevents deactivating own active administrator account", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    const res = await PATCH(
      new Request(`http://localhost/api/admin/users/${adminUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: adminUserId }) }
    );
    expect(res.status).toBe(400);
    expect(mockUpdateUserById).not.toHaveBeenCalled();
  });

  it("prevents deleting own active administrator account", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: adminUserId }),
    });
    expect(res.status).toBe(400);
  });

  it("blocks deleting a user currently assigned as HOD or Acting HOD", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([{ id: targetUserId, email: "hod@aisat.ac.in" }]),
        }),
      }),
    });

    mockTransaction.mockImplementationOnce(async (cb) =>
      cb({
        execute: vi.fn().mockResolvedValue([]),
        select: makeTxSelectSequence([
          { id: "dept-1", code: "CSE", hodUserId: targetUserId, actingHodUserId: null },
        ]),
      })
    );

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: mockParams,
    });
    expect(res.status).toBe(409);
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });

  it("deletes target user from public tables and Supabase Auth Admin API", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([{ id: targetUserId, email: "old@aisat.ac.in" }]),
        }),
      }),
    });

    const mockTxDelete = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue([]),
    });
    const txUpdateCalls: Array<Record<string, unknown>> = [];
    const operations: string[] = [];
    mockDeleteUser.mockImplementationOnce(async () => {
      operations.push("auth-delete");
      return { data: {}, error: null };
    });
    mockTransaction
      .mockImplementationOnce(async (cb) =>
        cb({
          execute: vi.fn().mockResolvedValue([]),
          select: makeTxSelectSequence([], [
            {
              id: targetUserId,
              isDeleting: true,
              deletionStartedAt: new Date(Date.now() - 3 * 60_000),
              deletionClaimId: "previous-deletion-claim",
            },
          ]),
          update: vi.fn().mockImplementation(() => ({
            set: (values: Record<string, unknown>) => {
              txUpdateCalls.push(values);
              operations.push("deletion-marker");
              return { where: vi.fn().mockResolvedValue([]) };
            },
          })),
        })
      )
      .mockImplementationOnce(async (cb) =>
        cb({
          execute: vi.fn().mockResolvedValue([]),
          select: makeTxSelectSequence(
            [{ deletionClaimId: txUpdateCalls[0]?.deletionClaimId }],
            []
          ),
          delete: mockTxDelete,
        })
      );

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: mockParams,
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(mockTxDelete).toHaveBeenCalledTimes(2);
    expect(mockDeleteUser).toHaveBeenCalledWith(targetUserId);
    expect(txUpdateCalls).toContainEqual(
      expect.objectContaining({ isDeleting: true })
    );
    expect(operations).toEqual(["deletion-marker", "auth-delete"]);
    expect(txUpdateCalls[0].deletionClaimId).not.toBe("previous-deletion-claim");
  });

  it("rejects a second DELETE while the current deletion claim is active", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([{ id: targetUserId, email: "old@aisat.ac.in" }]),
        }),
      }),
    });
    mockTransaction.mockImplementationOnce(async (cb) =>
      cb({
        execute: vi.fn().mockResolvedValue([]),
        select: makeTxSelectSequence([], [
          {
            id: targetUserId,
            isDeleting: true,
            deletionStartedAt: new Date(),
            deletionClaimId: "active-deletion-claim",
          },
        ]),
        update: vi.fn(),
      })
    );

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: mockParams,
    });

    expect(res.status).toBe(409);
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });

  it("still removes DB rows if Auth user is already missing on DELETE", async () => {
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([{ id: targetUserId, email: "old@aisat.ac.in" }]),
        }),
      }),
    });
    mockDeleteUser.mockResolvedValueOnce({
      data: {},
      error: { message: "User not found", status: 404 },
    });

    const txUpdateCalls: Array<Record<string, unknown>> = [];
    const mockTxDelete = vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue([]),
    });
    mockTransaction
      .mockImplementationOnce(async (cb) =>
        cb({
          execute: vi.fn().mockResolvedValue([]),
          select: makeTxSelectSequence([], [{ id: targetUserId }]),
          update: vi.fn().mockReturnValue({
            set: (values: Record<string, unknown>) => {
              txUpdateCalls.push(values);
              return { where: vi.fn().mockResolvedValue([]) };
            },
          }),
        })
      )
      .mockImplementationOnce(async (cb) =>
        cb({
          execute: vi.fn().mockResolvedValue([]),
          select: makeTxSelectSequence(
            [{ deletionClaimId: txUpdateCalls[0]?.deletionClaimId }],
            []
          ),
          delete: mockTxDelete,
        })
      );

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: mockParams,
    });
    expect(res.status).toBe(200);
    expect(mockTxDelete).toHaveBeenCalledTimes(2);
  });

  it("keeps the deletion claim when Supabase Auth returns an ambiguous server error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetCurrentUser.mockResolvedValueOnce(makeSession("admin"));
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([{ id: targetUserId, email: "old@aisat.ac.in" }]),
        }),
      }),
    });
    mockDeleteUser.mockResolvedValueOnce({
      data: {},
      error: { message: "Internal auth error", status: 500 },
    });

    const txUpdateCalls: Array<Record<string, unknown>> = [];
    mockTransaction.mockImplementationOnce(async (cb) =>
      cb({
          execute: vi.fn().mockResolvedValue([]),
          select: makeTxSelectSequence([], [{ id: targetUserId }]),
          update: vi.fn().mockReturnValue({
            set: (values: Record<string, unknown>) => {
              txUpdateCalls.push(values);
              return { where: vi.fn().mockResolvedValue([]) };
            },
          }),
      })
    );

    const res = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: mockParams,
    });
    expect(res.status).toBe(500);
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(txUpdateCalls).toHaveLength(1);
    expect(txUpdateCalls[0]).toMatchObject({ isDeleting: true });
    errorSpy.mockRestore();
  });
});
