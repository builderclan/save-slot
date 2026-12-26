import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import type { DrizzleEventRow } from "@/db/adapters";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const dialect = new PgDialect();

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

vi.mock("@/lib/db", () => ({
  withDbRetry: (op: (client: { select: (...args: unknown[]) => unknown }) => Promise<unknown>) =>
    op({
      select: (...args: unknown[]) => mockSelect(...args),
    }),
}));

describe("GET /api/events/feed.ics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupChain();
  });

  it("returns an RFC 5545 text/calendar feed with only public events", async () => {
    const mockRow: DrizzleEventRow = {
      id: "ev-1",
      originType: "department",
      departmentId: "11111111-1111-4111-8111-111111111111",
      title: "AI Workshop, Part 1",
      slug: "ai-workshop",
      description: "Hands-on intro; bring laptops.",
      category: "Tech",
      startTime: new Date("2026-12-28T10:00:00Z"),
      endTime: new Date("2026-12-28T12:00:00Z"),
      locationName: "Main Seminar Hall",
      status: "published",
      department: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Computer Science",
        code: "CSE",
        isActingHodActive: false,
        isActive: true,
      },
      venue: {
        id: "v-1",
        name: "Seminar Hall",
        building: "Block A",
      },
    };
    mockLimit.mockResolvedValueOnce([mockRow]);

    const res = await GET(new Request("http://localhost/api/events/feed.ics"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toContain("public");

    const text = await res.text();
    expect(text).toContain("BEGIN:VCALENDAR\r\n");
    expect(text).toContain("BEGIN:VEVENT\r\n");
    expect(text).toContain("SUMMARY:AI Workshop\\, Part 1\r\n");
    expect(text).toContain("DESCRIPTION:Hands-on intro\\; bring laptops.\r\n");
    expect(text).toContain("LOCATION:Seminar Hall\\, Block A\r\n");
    expect(text).toContain("END:VCALENDAR");

    const whereQuery = dialect.sqlToQuery(mockWhere.mock.calls[0][0] as SQL);
    expect(whereQuery.params).toContain("published");
    expect(whereQuery.params).not.toContain("draft");
    expect(whereQuery.params).not.toContain("pending_stage2");
  });

  it("returns 400 when departmentId is not a valid UUID", async () => {
    const res = await GET(
      new Request("http://localhost/api/events/feed.ics?departmentId=not-a-uuid")
    );
    expect(res.status).toBe(400);
  });

  it("applies originType, communityScope, departmentId, community, and category filters", async () => {
    const deptId = "11111111-1111-4111-8111-111111111111";
    const res = await GET(
      new Request(
        `http://localhost/api/events/feed.ics?originType=community&communityScope=internal&departmentId=${deptId}&community=coding-club&category=Tech`
      )
    );
    expect(res.status).toBe(200);

    const whereQuery = dialect.sqlToQuery(mockWhere.mock.calls[0][0] as SQL);
    expect(whereQuery.params).toContain("community");
    expect(whereQuery.params).toContain("internal");
    expect(whereQuery.params).toContain(deptId);
    expect(whereQuery.params).toContain("coding-club");
    expect(whereQuery.params).toContain("Tech");
  });
});
