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

function makeEventRow(n: number): DrizzleEventRow {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    originType: "community",
    communityId: "comm-1",
    title: `Event ${n}`,
    slug: `event-${n}`,
    description: "Test description",
    category: "Tech",
    startTime: new Date(`2027-01-${String(Math.min(28, n)).padStart(2, "0")}T10:00:00Z`),
    endTime: new Date(`2027-01-${String(Math.min(28, n)).padStart(2, "0")}T12:00:00Z`),
    locationName: "Main Hall",
    status: "published",
  };
}

describe("GET /api/principal/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupChain();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET(new Request("http://localhost/api/principal/events"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for non-executive users", async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...principalSession,
      isPrincipal: false,
      isLead: true,
    });
    const res = await GET(new Request("http://localhost/api/principal/events"));
    expect(res.status).toBe(403);
  });

  it("returns 400 for invalid view, invalid sortDir, or malformed cursor", async () => {
    mockGetCurrentUser.mockResolvedValue(principalSession);
    const badView = await GET(
      new Request("http://localhost/api/principal/events?view=unknown"),
    );
    expect(badView.status).toBe(400);

    const badSortDir = await GET(
      new Request("http://localhost/api/principal/events?view=history&sortDir=sideways"),
    );
    expect(badSortDir.status).toBe(400);

    const badCursor = await GET(
      new Request("http://localhost/api/principal/events?cursor=bad"),
    );
    expect(badCursor.status).toBe(400);

    const badOutcome = await GET(
      new Request("http://localhost/api/principal/events?view=history&outcome=maybe"),
    );
    expect(badOutcome.status).toBe(400);

    const badReviewer = await GET(
      new Request("http://localhost/api/principal/events?view=history&reviewerId=not-a-uuid"),
    );
    expect(badReviewer.status).toBe(400);
  });

  it("filters history by outcome and reviewerId when provided", async () => {
    mockGetCurrentUser.mockResolvedValue(principalSession);
    const reviewerId = "11111111-1111-4111-8111-111111111111";
    mockLimit.mockResolvedValueOnce([makeEventRow(1)]);

    const res = await GET(
      new Request(
        `http://localhost/api/principal/events?view=history&outcome=rejected&reviewerId=${reviewerId}`,
      ),
    );
    expect(res.status).toBe(200);
    const whereArg = mockWhere.mock.calls[0][0] as SQL;
    const dialect = new PgDialect();
    const compiled = dialect.sqlToQuery(whereArg);
    expect(compiled.params).toContain("rejected");
    expect(compiled.params).not.toContain("published");
    expect(compiled.params).not.toContain("completed");
    expect(compiled.params).toContain(reviewerId);
  });

  it("includes closure report data when view=reports returns joined report rows", async () => {
    mockGetCurrentUser.mockResolvedValue(principalSession);
    mockLimit.mockResolvedValueOnce([
      {
        ...makeEventRow(1),
        status: "pending_report_verification",
        report: {
          id: "report-1",
          eventId: "00000000-0000-4000-8000-000000000001",
          actualFundUsed: "2500.00",
          fundingSource: "College Fund",
          fundNotes: null,
          studentCount: 120,
          facultyCount: 5,
          externalCount: 10,
          summary: "Well attended workshop",
          outcomes: "Hands-on demos completed",
          evidenceUrl: "https://example.com/evidence",
          submittedBy: "lead-1",
          submittedAt: new Date("2027-01-02T10:00:00Z"),
          updatedAt: new Date("2027-01-02T11:00:00Z"),
        },
      },
    ]);

    const res = await GET(
      new Request("http://localhost/api/principal/events?view=reports"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.events[0].report).toMatchObject({
      student_count: 120,
      faculty_count: 5,
      external_count: 10,
      actual_fund_used: 2500,
      funding_source: "College Fund",
    });
  });

  it("honors explicit sortDir=asc on view=history instead of forcing desc", async () => {
    mockGetCurrentUser.mockResolvedValue(principalSession);
    mockLimit.mockResolvedValueOnce([makeEventRow(1)]);

    const res = await GET(
      new Request("http://localhost/api/principal/events?view=history&sortDir=asc"),
    );
    expect(res.status).toBe(200);
    const orderArgs = mockOrderBy.mock.calls[0] as SQL[];
    expect(orderArgs).toHaveLength(2);
    const dialect = new PgDialect();
    const firstOrderSql = dialect.sqlToQuery(orderArgs[0]).sql.toLowerCase();
    expect(firstOrderSql).toContain("asc");
    expect(firstOrderSql).not.toContain("desc");
  });

  it("returns hasMore=true and nextCursor when limit+1 rows exist", async () => {
    mockGetCurrentUser.mockResolvedValue(principalSession);
    mockLimit.mockResolvedValueOnce([
      makeEventRow(1),
      makeEventRow(2),
      makeEventRow(3),
    ]);

    const res = await GET(
      new Request("http://localhost/api/principal/events?view=schedule&limit=2"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(mockLimit).toHaveBeenCalledWith(3);
    expect(body.events).toHaveLength(2);
    expect(body.hasMore).toBe(true);
    expect(typeof body.nextCursor).toBe("string");
  });
});
