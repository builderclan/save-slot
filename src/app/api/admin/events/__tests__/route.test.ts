import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import type { AuthSession } from "@/server/auth";
import type { DrizzleEventRow } from "@/db/adapters";

const mockLimit = vi.fn();
const mockOrderBy = vi.fn();
const mockWhere = vi.fn();
const mockLeftJoin = vi.fn();
const mockFrom = vi.fn();
const mockSelect = vi.fn();

function setupChain(rows: DrizzleEventRow[] = []) {
  mockLimit.mockResolvedValue(rows);
  mockOrderBy.mockReturnValue({ limit: mockLimit });
  mockWhere.mockReturnValue({ orderBy: mockOrderBy });
  mockLeftJoin.mockReturnValue({ leftJoin: mockLeftJoin, where: mockWhere });
  mockFrom.mockReturnValue({ leftJoin: mockLeftJoin });
  mockSelect.mockReturnValue({ from: mockFrom });
}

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

function makeEventRow(n: number): DrizzleEventRow {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    originType: "community",
    communityId: "comm-1",
    title: `Event ${n}`,
    slug: `event-${n}`,
    description: "Test description",
    category: "Tech",
    startTime: new Date(`2026-11-${String(Math.min(28, n)).padStart(2, "0")}T10:00:00Z`),
    endTime: new Date(`2026-11-${String(Math.min(28, n)).padStart(2, "0")}T12:00:00Z`),
    locationName: "Main Hall",
    status: "published",
  };
}

describe("GET /api/admin/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupChain();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET(new Request("http://localhost/api/admin/events"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-admin, non-principal users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...adminSession,
      isAdmin: false,
      isPrincipal: false,
      isLead: true,
    });
    const res = await GET(new Request("http://localhost/api/admin/events"));
    expect(res.status).toBe(403);
  });

  it("returns 400 for malformed cursor", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);
    const res = await GET(
      new Request("http://localhost/api/admin/events?cursor=not-valid-base64"),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid enum query parameters", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);
    const badScope = await GET(
      new Request("http://localhost/api/admin/events?scope=invalid"),
    );
    expect(badScope.status).toBe(400);

    const badStatus = await GET(
      new Request("http://localhost/api/admin/events?status=invalid"),
    );
    expect(badStatus.status).toBe(400);

    const badGroup = await GET(
      new Request("http://localhost/api/admin/events?group=invalid"),
    );
    expect(badGroup.status).toBe(400);

    const badSort = await GET(
      new Request("http://localhost/api/admin/events?sortDir=sideways"),
    );
    expect(badSort.status).toBe(400);
  });

  it("returns hasMore=true and nextCursor when limit+1 rows exist", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);
    mockLimit.mockResolvedValueOnce([
      makeEventRow(1),
      makeEventRow(2),
      makeEventRow(3),
    ]);

    const res = await GET(
      new Request("http://localhost/api/admin/events?limit=2&scope=active"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(mockLimit).toHaveBeenCalledWith(3);
    expect(body.events).toHaveLength(2);
    expect(body.hasMore).toBe(true);
    expect(typeof body.nextCursor).toBe("string");
  });

  it("returns hasMore=false and null cursor on final page", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);
    mockLimit.mockResolvedValueOnce([makeEventRow(1)]);

    const res = await GET(
      new Request("http://localhost/api/admin/events?limit=2&scope=archive"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.events).toHaveLength(1);
    expect(body.hasMore).toBe(false);
    expect(body.nextCursor).toBeNull();
  });

  it("supports group=attention and group=upcoming filters on active scope", async () => {
    mockGetCurrentUser.mockResolvedValue(adminSession);
    mockLimit.mockResolvedValueOnce([]);
    const attRes = await GET(
      new Request("http://localhost/api/admin/events?scope=active&group=attention"),
    );
    expect(attRes.status).toBe(200);

    mockLimit.mockResolvedValueOnce([]);
    const upRes = await GET(
      new Request("http://localhost/api/admin/events?scope=active&group=upcoming"),
    );
    expect(upRes.status).toBe(200);
    expect(mockWhere).toHaveBeenCalledTimes(2);
  });
});
