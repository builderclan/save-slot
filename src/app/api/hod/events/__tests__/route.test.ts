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
const mockFindManyS2 = vi.fn();

function setupChain(rows: DrizzleEventRow[] = []) {
  mockLimit.mockResolvedValue(rows);
  mockOrderBy.mockReturnValue({ limit: mockLimit });
  mockWhere.mockReturnValue({ orderBy: mockOrderBy });
  mockLeftJoin.mockReturnValue({ leftJoin: mockLeftJoin, where: mockWhere });
  mockFrom.mockReturnValue({ leftJoin: mockLeftJoin });
  mockSelect.mockReturnValue({ from: mockFrom });
  mockFindManyS2.mockResolvedValue([]);
}

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: (
    op: (client: {
      select: (...args: unknown[]) => unknown;
      query: {
        eventStage2Approvals: { findMany: (...args: unknown[]) => unknown };
      };
    }) => Promise<unknown>,
  ) =>
    op({
      select: (...args: unknown[]) => mockSelect(...args),
      query: {
        eventStage2Approvals: {
          findMany: (...args: unknown[]) => mockFindManyS2(...args),
        },
      },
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

function makeEventRow(n: number): DrizzleEventRow {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    originType: "department",
    departmentId: "11111111-1111-4111-8111-111111111111",
    title: `HOD Event ${n}`,
    slug: `hod-event-${n}`,
    description: "Test description",
    category: "Academic",
    startTime: new Date(
      `2027-01-${String(Math.min(28, n)).padStart(2, "0")}T10:00:00Z`,
    ),
    endTime: new Date(
      `2027-01-${String(Math.min(28, n)).padStart(2, "0")}T12:00:00Z`,
    ),
    locationName: "Seminar Hall",
    status: "pending_stage2",
  };
}

describe("GET /api/hod/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupChain();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET(new Request("http://localhost/api/hod/events"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-HOD users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...hodSession,
      isHod: false,
      isActingHod: false,
      hodDepartments: [],
    });
    const res = await GET(new Request("http://localhost/api/hod/events"));
    expect(res.status).toBe(403);
  });

  it("returns 400 on invalid view or malformed cursor", async () => {
    mockGetCurrentUser.mockResolvedValue(hodSession);
    expect(
      (await GET(new Request("http://localhost/api/hod/events?view=bad"))).status,
    ).toBe(400);
    expect(
      (await GET(new Request("http://localhost/api/hod/events?cursor=bad")))
        .status,
    ).toBe(400);
  });

  it("returns hasMore=true and nextCursor when limit+1 rows exist", async () => {
    mockGetCurrentUser.mockResolvedValue(hodSession);
    mockLimit.mockResolvedValueOnce([
      makeEventRow(1),
      makeEventRow(2),
      makeEventRow(3),
    ]);

    const res = await GET(
      new Request("http://localhost/api/hod/events?view=inbox&limit=2"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(mockLimit).toHaveBeenCalledWith(3);
    expect(body.events).toHaveLength(2);
    expect(body.hasMore).toBe(true);
    expect(typeof body.nextCursor).toBe("string");
  });
});
