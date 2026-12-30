import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import type { AuthSession } from "@/server/auth";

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

describe("GET /api/admin/events/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelect.mockReturnValue({ from: mockFrom });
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

  it("returns exact mutually-exclusive event bucket counts for admins", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);
    mockFrom.mockResolvedValueOnce([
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
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      total: 2894,
      activePublished: 286,
      upcoming: 286,
      happening: 0,
      archived: 1135,
      pending: 1173,
      needsReschedule: 0,
      other: 300,
    });
  });
});
