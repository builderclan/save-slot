import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import type { AuthSession } from "@/server/auth";

const mockWhere = vi.fn();
const mockGroupBy = vi.fn();
const mockInnerJoin = vi.fn();
const mockFrom = vi.fn();
const mockSelect = vi.fn();

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: (
    op: (client: { select: (...args: unknown[]) => unknown }) => Promise<unknown>,
  ) =>
    op({
      select: (...args: unknown[]) => mockSelect(...args),
    }),
}));

import { getCurrentUser } from "@/server/auth";

const mockGetCurrentUser = vi.mocked(getCurrentUser);

const hodSession: AuthSession = {
  userId: "hod-1",
  email: "hod@aisat.ac.in",
  profile: {
    id: "hod-1",
    email: "hod@aisat.ac.in",
    full_name: "Dr. Anitha",
    role: "hod",
  },
  isAdmin: false,
  isPrincipal: false,
  isVicePrincipal: false,
  isHod: true,
  isActingHod: false,
  isFic: false,
  isStaff: false,
  isLead: false,
  leadCommunities: [],
  ficCommunities: [],
  hodDepartments: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Computer Science",
      code: "CSE",
      isActing: false,
    },
  ],
};

describe("GET /api/hod/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGroupBy.mockResolvedValue([
      {
        entityId: "11111111-1111-4111-8111-111111111111",
        total: 15,
        pending: 4,
      },
    ]);
    mockWhere
      .mockReturnValueOnce(
        Promise.resolve([
          { inbox: 4, reports: 1, reportsCompleted: 5, history: 10 },
        ]),
      )
      .mockReturnValueOnce({ groupBy: mockGroupBy });
    mockInnerJoin.mockReturnValue({ where: mockWhere });
    mockFrom.mockReturnValue({ where: mockWhere, innerJoin: mockInnerJoin });
    mockSelect.mockReturnValue({ from: mockFrom });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-HOD users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...hodSession,
      isHod: false,
      isActingHod: false,
      hodDepartments: [],
    });
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns exact scoped counts for HOD", async () => {
    mockGetCurrentUser.mockResolvedValue(hodSession);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      inbox: 4,
      reports: 1,
      reportsCompleted: 5,
      history: 10,
      departments: 1,
      communities: 0,
      byEntity: {
        "11111111-1111-4111-8111-111111111111": { total: 15, pending: 4 },
      },
    });
  });

  it("allows acting HOD access", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...hodSession,
      isHod: false,
      isActingHod: true,
    });
    const res = await GET();
    expect(res.status).toBe(200);
  });
});
