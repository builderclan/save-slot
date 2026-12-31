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

const ficSession: AuthSession = {
  userId: "fic-1",
  email: "fic@aisat.ac.in",
  profile: {
    id: "fic-1",
    email: "fic@aisat.ac.in",
    full_name: "FIC User",
    role: "fic",
  },
  isAdmin: false,
  isPrincipal: false,
  isVicePrincipal: false,
  isHod: false,
  isActingHod: false,
  isFic: true,
  isStaff: false,
  isLead: false,
  leadCommunities: [],
  ficCommunities: [
    {
      id: "00000000-0000-4000-8000-000000000010",
      name: "Robotics Club",
      slug: "robotics-club",
      code: "ROBO",
      scope: "internal",
      category: "Tech",
    },
  ],
  hodDepartments: [],
};

describe("GET /api/fic/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGroupBy.mockResolvedValue([
      {
        entityId: "00000000-0000-4000-8000-000000000010",
        total: 12,
        pending: 3,
      },
    ]);
    mockWhere
      .mockReturnValueOnce(
        Promise.resolve([
          { inbox: 3, reports: 2, reportsCompleted: 4, history: 7 },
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

  it("returns 403 for non-FIC users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...ficSession,
      isFic: false,
      isLead: true,
    });
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns exact scoped counts and per-community totals", async () => {
    mockGetCurrentUser.mockResolvedValue(ficSession);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      inbox: 3,
      reports: 2,
      reportsCompleted: 4,
      history: 7,
      departments: 0,
      communities: 1,
      byEntity: {
        "00000000-0000-4000-8000-000000000010": { total: 12, pending: 3 },
      },
    });
  });

  it("returns zero counts when FIC has no assigned communities", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...ficSession,
      ficCommunities: [],
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      inbox: 0,
      reports: 0,
      reportsCompleted: 0,
      history: 0,
      departments: 0,
      communities: 0,
      byEntity: {},
    });
    expect(mockSelect).not.toHaveBeenCalled();
  });
});
