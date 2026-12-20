import { describe, it, expect, vi } from "vitest";
import { getOverdueClosureEvents, type DbClientOrTx } from "../overdue";
import { canSubmitClosureReport } from "@/server/workspace";
import type { AuthSession } from "@/server/auth";

function makeMockClient(rows: Array<Record<string, unknown>>): DbClientOrTx {
  return {
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        leftJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockResolvedValue(rows),
          }),
        }),
      }),
    }),
  } as unknown as DbClientOrTx;
}

describe("getOverdueClosureEvents() with canSubmit filter", () => {
  it("excludes overdue events the user can no longer submit after demotion", async () => {
    const pastStart = new Date("2026-09-01T09:00:00.000Z");
    const pastEnd = new Date("2026-09-01T12:00:00.000Z");

    const client = makeMockClient([
      {
        id: "ev-cse-old",
        title: "Old CSE Event",
        referenceNumber: "AISAT/2026-27/CSE/001",
        startTime: pastStart,
        endTime: pastEnd,
        coordinatorId: null,
        communityId: null,
        departmentId: "dept-cse",
      },
      {
        id: "ev-ece-active",
        title: "ECE Event",
        referenceNumber: "AISAT/2026-27/ECE/002",
        startTime: pastStart,
        endTime: pastEnd,
        coordinatorId: null,
        communityId: null,
        departmentId: "dept-ece",
      },
      {
        id: "ev-college-assigned",
        title: "College Annual Day",
        referenceNumber: "AISAT/2026-27/COL/001",
        startTime: pastStart,
        endTime: pastEnd,
        coordinatorId: "staff-1",
        communityId: null,
        departmentId: null,
      },
    ]);

    const session: AuthSession = {
      userId: "staff-1",
      email: "staff@aisat.ac.in",
      profile: {
        id: "staff-1",
        email: "staff@aisat.ac.in",
        full_name: "Prof. Arun",
        role: "staff",
        department_id: "dept-cse",
        created_at: "2026-01-01T00:00:00Z",
      },
      leadCommunities: [],
      ficCommunities: [],
      hodDepartments: [],
      teamDepartments: [
        { id: "dept-cse", name: "CSE", code: "CSE", memberRole: "staff" },
        { id: "dept-ece", name: "ECE", code: "ECE", memberRole: "coordinator" },
      ],
      isAdmin: false,
      isPrincipal: false,
      isVicePrincipal: false,
      isHod: false,
      isActingHod: false,
      isFic: false,
      isStaff: true,
      isLead: false,
    };

    const overdue = await getOverdueClosureEvents(client, session.userId, new Date("2026-12-01"), {
      canSubmit: (row) => canSubmitClosureReport(session, row),
    });

    expect(overdue.map((e) => e.id)).toEqual(["ev-ece-active", "ev-college-assigned"]);
  });
});
