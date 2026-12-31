import { describe, it, expect, vi, beforeEach } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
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

function makeEventRow(n: number): DrizzleEventRow {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    originType: "community",
    communityId: "00000000-0000-4000-8000-000000000010",
    title: `FIC Event ${n}`,
    slug: `fic-event-${n}`,
    description: "Test description",
    category: "Tech",
    startTime: new Date(
      `2027-01-${String(Math.min(28, n)).padStart(2, "0")}T10:00:00Z`,
    ),
    endTime: new Date(
      `2027-01-${String(Math.min(28, n)).padStart(2, "0")}T12:00:00Z`,
    ),
    locationName: "Main Hall",
    status: "pending_stage2",
  };
}

describe("GET /api/fic/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupChain();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET(new Request("http://localhost/api/fic/events"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-FIC users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...ficSession,
      isFic: false,
      isLead: true,
    });
    const res = await GET(new Request("http://localhost/api/fic/events"));
    expect(res.status).toBe(403);
  });

  it("returns 400 for invalid view, status, sortDir, or malformed cursor", async () => {
    mockGetCurrentUser.mockResolvedValue(ficSession);
    expect(
      (await GET(new Request("http://localhost/api/fic/events?view=bad"))).status,
    ).toBe(400);
    expect(
      (
        await GET(
          new Request("http://localhost/api/fic/events?view=history&status=bad"),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await GET(
          new Request("http://localhost/api/fic/events?sortDir=sideways"),
        )
      ).status,
    ).toBe(400);
    expect(
      (await GET(new Request("http://localhost/api/fic/events?cursor=bad")))
        .status,
    ).toBe(400);
  });

  it("returns hasMore=true, nextCursor, and hydrates stage2 approvals for page rows only", async () => {
    mockGetCurrentUser.mockResolvedValue(ficSession);
    const row1 = makeEventRow(1);
    const row2 = makeEventRow(2);
    const row3 = makeEventRow(3);
    mockLimit.mockResolvedValueOnce([row1, row2, row3]);
    mockFindManyS2.mockResolvedValueOnce([
      {
        id: "s2-1",
        eventId: row1.id,
        entityType: "community",
        communityId: "00000000-0000-4000-8000-000000000010",
        departmentId: null,
        isPrimary: true,
        approvalStatus: "pending",
        reportVerifyStatus: "pending",
        decidedBy: null,
        decidedAt: null,
        remarks: null,
        community: {
          id: "00000000-0000-4000-8000-000000000010",
          name: "Robotics Club",
          code: "ROBO",
        },
        department: null,
      },
    ]);

    const res = await GET(
      new Request("http://localhost/api/fic/events?view=inbox&limit=2"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(mockLimit).toHaveBeenCalledWith(3);
    expect(body.events).toHaveLength(2);
    expect(body.hasMore).toBe(true);
    expect(typeof body.nextCursor).toBe("string");
    expect(body.events[0].stage2_approvals).toHaveLength(1);
    expect(body.events[0].stage2_approvals[0].entity_code).toBe("ROBO");
  });

  it("filters history by status=declined in SQL", async () => {
    mockGetCurrentUser.mockResolvedValue(ficSession);
    mockLimit.mockResolvedValueOnce([makeEventRow(1)]);

    const res = await GET(
      new Request(
        "http://localhost/api/fic/events?view=history&status=declined",
      ),
    );
    expect(res.status).toBe(200);
    const whereArg = mockWhere.mock.calls[0][0] as SQL;
    const compiled = new PgDialect().sqlToQuery(whereArg);
    expect(compiled.params).toContain("rejected");
    expect(compiled.params).toContain("cancelled");
  });
});
