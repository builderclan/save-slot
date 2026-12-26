import { describe, it, expect, vi } from "vitest";
import {
  mapDepartmentConstraintError,
  validateHodAssignments,
} from "../hod-validation";

function makeMockClient(userRows: unknown[], deptRows: unknown[]) {
  const where = vi
    .fn()
    .mockResolvedValueOnce(userRows)
    .mockResolvedValueOnce(deptRows);
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  const execute = vi.fn().mockResolvedValue(undefined);
  return { select, execute } as unknown as Parameters<typeof validateHodAssignments>[0]["client"];
}

describe("validateHodAssignments", () => {
  const deptA = "11111111-1111-4111-a111-111111111111";
  const deptB = "22222222-2222-4222-a222-222222222222";
  const user1 = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  const user2 = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

  it("allows empty assignments without querying the database", async () => {
    const select = vi.fn();
    const client = { select } as unknown as Parameters<
      typeof validateHodAssignments
    >[0]["client"];

    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: null,
      actingHodUserId: null,
    });

    expect(res).toEqual({ ok: true });
    expect(select).not.toHaveBeenCalled();
  });

  it("rejects assigning the same user as both HOD and Acting HOD", async () => {
    const select = vi.fn();
    const client = { select } as unknown as Parameters<
      typeof validateHodAssignments
    >[0]["client"];

    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: user1,
      actingHodUserId: user1,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toMatch(/both HOD and Acting HOD/i);
    }
    expect(select).not.toHaveBeenCalled();
  });

  it("rejects when selected user does not exist", async () => {
    const client = makeMockClient([], []);
    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: user1,
      actingHodUserId: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toMatch(/not found/i);
    }
  });

  it("rejects assigning a user while their account is being deleted", async () => {
    const client = makeMockClient(
      [
        {
          id: user1,
          fullName: "Dr. Alice",
          departmentId: deptA,
          isDeleting: true,
        },
      ],
      []
    );
    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: user1,
      actingHodUserId: null,
    });

    expect(res).toEqual({
      ok: false,
      status: 409,
      error: "Cannot assign Dr. Alice as HOD while their account is being deleted.",
    });
  });

  it("rejects when user does not belong to the target department on update", async () => {
    const client = makeMockClient(
      [{ id: user1, fullName: "Dr. Alice", departmentId: deptB }],
      []
    );
    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: user1,
      actingHodUserId: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toMatch(/must belong to this department/i);
    }
  });

  it("rejects when user already belongs to another department on create", async () => {
    const client = makeMockClient(
      [{ id: user1, fullName: "Dr. Alice", departmentId: deptB }],
      []
    );
    const res = await validateHodAssignments({
      client,
      departmentId: null,
      hodUserId: user1,
      actingHodUserId: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toMatch(/already belongs to another department/i);
    }
  });

  it("returns 409 when user is already primary HOD of another department", async () => {
    const client = makeMockClient(
      [{ id: user1, fullName: "Dr. Alice", departmentId: deptA }],
      [
        {
          id: deptB,
          code: "ECE",
          name: "Electronics",
          hodUserId: user1,
          actingHodUserId: null,
        },
      ]
    );
    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: user1,
      actingHodUserId: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
      expect(res.error).toMatch(/already assigned as HOD of ECE/i);
    }
  });

  it("returns 409 when user is already HOD of another department and assigned as Acting HOD", async () => {
    const client = makeMockClient(
      [{ id: user2, fullName: "Prof. Bob", departmentId: deptA }],
      [
        {
          id: deptB,
          code: "ME",
          name: "Mechanical",
          hodUserId: user2,
          actingHodUserId: null,
        },
      ]
    );
    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: null,
      actingHodUserId: user2,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
      expect(res.error).toMatch(/already assigned as HOD of ME/i);
    }
  });

  it("allows valid HOD and Acting HOD who belong to the target department", async () => {
    const client = makeMockClient(
      [
        { id: user1, fullName: "Dr. Alice", departmentId: deptA },
        { id: user2, fullName: "Prof. Bob", departmentId: deptA },
      ],
      [
        {
          id: deptA,
          code: "CSE",
          name: "Computer Science",
          hodUserId: user1,
          actingHodUserId: user2,
        },
      ]
    );
    const res = await validateHodAssignments({
      client,
      departmentId: deptA,
      hodUserId: user1,
      actingHodUserId: user2,
    });

    expect(res).toEqual({ ok: true });
  });
});

describe("mapDepartmentConstraintError", () => {
  it("maps hod unique constraint violation to 409", () => {
    expect(
      mapDepartmentConstraintError({
        cause: { code: "23505", constraint: "departments_hod_user_id_unique" },
      })
    ).toEqual({
      status: 409,
      error: "This user is already assigned as the primary HOD of another department.",
    });
  });

  it("maps acting hod unique constraint violation to 409", () => {
    expect(
      mapDepartmentConstraintError({
        code: "23505",
        constraint: "departments_acting_hod_user_id_unique",
      })
    ).toEqual({
      status: 409,
      error: "This user is already assigned as the Acting HOD of another department.",
    });
  });

  it("maps hod != acting hod check constraint violation to 400", () => {
    expect(
      mapDepartmentConstraintError({
        code: "23514",
        constraint: "departments_hod_ne_acting_hod_check",
      })
    ).toEqual({
      status: 400,
      error: "The same user cannot be both HOD and Acting HOD of a department.",
    });
  });

  it("maps duplicate department code to 400", () => {
    expect(
      mapDepartmentConstraintError({
        code: "23505",
        constraint: "departments_code_key",
      })
    ).toEqual({
      status: 400,
      error: "A department with this code already exists.",
    });
  });
});
