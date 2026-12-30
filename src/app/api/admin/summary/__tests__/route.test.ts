import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import type { AuthSession } from "@/server/auth";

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

const adminSession: AuthSession = {
  userId: "admin-1",
  email: "admin@aisat.ac.in",
  profile: {
    id: "admin-1",
    email: "admin@aisat.ac.in",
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

describe("GET /api/admin/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-admin, non-principal users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...adminSession,
      isAdmin: false,
      isPrincipal: false,
      isLead: true,
    });
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns compact system summary counts for admins", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);

    const responses = [
      [{ total: 140, active: 126, unassigned: 40 }],
      [{ total: 155, incomplete: 12 }],
      [{ total: 520, active: 500 }],
      [{ active: 44, inactive: 2 }],
      [{ campusOpenTime: "08:00", campusCloseTime: "18:00" }],
      [
        {
          total: 2894,
          activePublished: 286,
          upcoming: 286,
          happening: 0,
          archived: 1135,
          pending: 1173,
          needsReschedule: 0,
          other: 300,
        },
      ],
    ];

    let call = 0;
    mockSelect.mockImplementation(() => {
      const idx = call++;
      const payload = responses[idx] || [];
      if (idx === 4) {
        return {
          from: () => ({
            where: () => ({
              limit: () => Promise.resolve(payload),
            }),
          }),
        };
      }
      return {
        from: () => Promise.resolve(payload),
      };
    });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      departments: { total: 140, active: 126, unassigned: 40 },
      communities: { total: 155, incomplete: 12 },
      users: { total: 520, active: 500 },
      venues: { active: 44, inactive: 2 },
      settings: { campusOpenTime: "08:00", campusCloseTime: "18:00" },
      events: {
        total: 2894,
        activePublished: 286,
        upcoming: 286,
        happening: 0,
        archived: 1135,
        pending: 1173,
        needsReschedule: 0,
        other: 300,
      },
    });
  });
});
