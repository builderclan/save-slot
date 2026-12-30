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

const principalSession: AuthSession = {
  userId: "principal-1",
  email: "principal@aisat.ac.in",
  profile: {
    id: "principal-1",
    email: "principal@aisat.ac.in",
    full_name: "Principal",
    role: "principal",
  },
  isAdmin: false,
  isPrincipal: true,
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

describe("GET /api/principal/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-executive users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...principalSession,
      isPrincipal: false,
      isAdmin: true,
    });
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns exact executive summary counts", async () => {
    mockGetCurrentUser.mockResolvedValue(principalSession);
    const responses = [
      [
        {
          inbox: 451,
          reports: 271,
          masterScheduleActive: 286,
          masterScheduleAll: 1100,
          history: 23,
        },
      ],
      [{ total: 126 }],
      [{ total: 155 }],
    ];
    let i = 0;
    mockSelect.mockImplementation(() => {
      const payload = responses[i++] || [];
      return { from: () => Promise.resolve(payload) };
    });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      inbox: 451,
      reports: 271,
      masterScheduleActive: 286,
      masterScheduleAll: 1100,
      history: 23,
      departments: 126,
      communities: 155,
    });
  });
});
