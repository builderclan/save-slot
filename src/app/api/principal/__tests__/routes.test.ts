import { describe, it, expect, vi, beforeEach } from "vitest";
import { addDays } from "date-fns";

vi.mock("@/server/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/revalidate", () => ({
  safeRevalidatePath: vi.fn(),
}));

vi.mock("@/server/workflows", () => ({
  decideExecutiveEvent: vi.fn(),
  generateEventReferenceNumber: vi.fn(async () => ({
    referenceNumber: "AISAT/2026-27/AISAT/001",
    academicYear: "2026-27",
  })),
  recordApprovalAudit: vi.fn(),
  bumpCollidingEventsForCollegeTx: vi.fn(async () => ["colliding-ev-1"]),
}));

vi.mock("@/server/conflicts", () => ({
  findCollidingEventsForSlot: vi.fn(),
}));

vi.mock("@/server/notifications", () => ({
  dispatchNotifications: vi.fn(),
}));

vi.mock("@/server/workspace", () => ({
  slugifyTitle: vi.fn(() => "college-convocation-1234"),
}));

const mockSelect = vi.fn();
const mockInsertValues = vi.fn();
const mockInsert = vi.fn().mockReturnValue({ values: mockInsertValues });
const mockUpdate = vi.fn().mockReturnValue({
  set: vi.fn().mockReturnValue({
    where: vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([
        {
          id: "dept-1",
          name: "Mechanical Engineering",
          code: "ME",
          hodUserId: "hod-me",
          actingHodUserId: "staff-me",
          isActingHodActive: true,
          isActive: true,
        },
      ]),
    }),
  }),
});

vi.mock("@/lib/db", () => ({
  withDbRetry: vi.fn((op: (client: unknown) => Promise<unknown>) =>
    op({
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          select: mockSelect,
          insert: mockInsert,
          update: mockUpdate,
        })
      ),
    })
  ),
}));

import { POST as approvePost } from "../events/[id]/approve/route";
import { POST as rejectPost } from "../events/[id]/reject/route";
import { POST as collegeEventsPost } from "../college-events/route";
import { PATCH as emergencyTogglePatch } from "../departments/[id]/acting-hod/route";
import { getCurrentUser, type AuthSession } from "@/server/auth";
import { decideExecutiveEvent } from "@/server/workflows";
import { findCollidingEventsForSlot } from "@/server/conflicts";

const mockGetCurrentUser = vi.mocked(getCurrentUser);
const mockDecideExecutive = vi.mocked(decideExecutiveEvent);
const mockFindCollisions = vi.mocked(findCollidingEventsForSlot);

function makePrincipalSession(overrides: Partial<AuthSession> = {}): AuthSession {
  return {
    userId: "principal-1",
    email: "principal@aisat.ac.in",
    profile: {
      id: "principal-1",
      email: "principal@aisat.ac.in",
      full_name: "Dr. S. Jose",
      role: "principal",
    },
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
    isAdmin: false,
    isPrincipal: true,
    isVicePrincipal: false,
    isHod: false,
    isActingHod: false,
    isFic: false,
    isStaff: false,
    isLead: false,
    ...overrides,
  };
}

describe("Executive Desk API Routes (/api/principal/*)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("propagates 409 LEAD_TIME_OVERRIDE_REQUIRED when approving within 7 days without override", async () => {
    mockGetCurrentUser.mockResolvedValue(makePrincipalSession());
    mockDecideExecutive.mockResolvedValue({
      ok: false,
      status: 409,
      code: "LEAD_TIME_OVERRIDE_REQUIRED",
      error: "Explicit Principal/VP override confirmation is required.",
    });

    const eventId = "77777777-7777-4777-a777-777777777777";
    const res = await approvePost(
      new Request(`http://localhost/api/principal/events/${eventId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrideLeadTime: false }),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("LEAD_TIME_OVERRIDE_REQUIRED");
  });

  it("returns 409 COLLEGE_COLLISION_CONFIRM_REQUIRED when College event overlaps bookings without forceRescheduleEventIds", async () => {
    mockGetCurrentUser.mockResolvedValue(makePrincipalSession());

    let selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount++;
      if (selectCount === 1) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([
                  { id: "11111111-1111-4111-8111-111111111111", name: "Turing Auditorium", isActive: true },
                ]),
              }),
            }),
          }),
        };
      }
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ shortCode: "AISAT", timezone: "Asia/Kolkata" }]),
          }),
        }),
      };
    });

    const start = addDays(new Date(), 12);
    const end = new Date(start.getTime() + 7200000);

    mockFindCollisions.mockResolvedValue([
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Department Workshop",
        status: "published",
        originType: "department",
        startTime: start,
        endTime: end,
        createdBy: "staff-1",
        coordinatorId: null,
        communityId: null,
        departmentId: "dept-1",
      },
    ]);

    const res = await collegeEventsPost(
      new Request("http://localhost/api/principal/college-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Annual Convocation",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          description: "College-wide graduation and convocation ceremony.",
        }),
      })
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("COLLEGE_COLLISION_CONFIRM_REQUIRED");
    expect(body.collisions).toHaveLength(1);
  });

  it("publishes College event and bumps confirmed colliding bookings", async () => {
    mockGetCurrentUser.mockResolvedValue(makePrincipalSession());

    const start = addDays(new Date(), 12);
    const end = new Date(start.getTime() + 7200000);

    let selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount++;
      if (selectCount === 1) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([
                  { id: "11111111-1111-4111-8111-111111111111", name: "Turing Auditorium", isActive: true },
                ]),
              }),
            }),
          }),
        };
      }
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ shortCode: "AISAT" }]),
          }),
        }),
      };
    });

    mockFindCollisions.mockResolvedValue([
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Department Workshop",
        status: "published",
        originType: "department",
        startTime: start,
        endTime: end,
        createdBy: "staff-1",
        coordinatorId: null,
        communityId: null,
        departmentId: "dept-1",
      },
    ]);

    mockInsertValues.mockReturnValue({
      returning: vi.fn().mockResolvedValue([
        {
          id: "college-ev-1",
          originType: "college",
          title: "Annual Convocation",
          slug: "college-convocation-1234",
          description: "College-wide graduation and convocation ceremony.",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: start,
          endTime: end,
          locationName: "Turing Auditorium",
          referenceNumber: "AISAT/2026-27/AISAT/001",
          status: "published",
        },
      ]),
    });

    const res = await collegeEventsPost(
      new Request("http://localhost/api/principal/college-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Annual Convocation",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          description: "College-wide graduation and convocation ceremony.",
          forceRescheduleEventIds: ["22222222-2222-4222-8222-222222222222"],
        }),
      })
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.event.origin_type).toBe("college");
    expect(body.bumpedEventIds).toEqual(["colliding-ev-1"]);
  });

  it("enforces custom leadTimeDays and skips override when leadTimeEnabled is false on College events", async () => {
    mockGetCurrentUser.mockResolvedValue(makePrincipalSession());
    const start = addDays(new Date(), 10);
    const end = new Date(start.getTime() + 7200000);

    let selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount++;
      if (selectCount === 1) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([
                  { id: "11111111-1111-4111-8111-111111111111", name: "Turing Auditorium", isActive: true },
                ]),
              }),
            }),
          }),
        };
      }
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { shortCode: "AISAT", timezone: "UTC", leadTimeEnabled: true, leadTimeDays: 14 },
            ]),
          }),
        }),
      };
    });

    const strictRes = await collegeEventsPost(
      new Request("http://localhost/api/principal/college-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Urgent Townhall",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          description: "College-wide townhall meeting scheduled urgently.",
        }),
      })
    );
    expect(strictRes.status).toBe(409);
    const strictBody = await strictRes.json();
    expect(strictBody.code).toBe("LEAD_TIME_OVERRIDE_REQUIRED");
    expect(strictBody.error).toContain("14 days notice");

    // Disabled notice allows publishing 2 days out with zero collisions and no override
    const soonStart = addDays(new Date(), 2);
    const soonEnd = new Date(soonStart.getTime() + 7200000);
    selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount++;
      if (selectCount === 1) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([
                  { id: "11111111-1111-4111-8111-111111111111", name: "Turing Auditorium", isActive: true },
                ]),
              }),
            }),
          }),
        };
      }
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { shortCode: "AISAT", timezone: "UTC", leadTimeEnabled: false, leadTimeDays: 14 },
            ]),
          }),
        }),
      };
    });
    mockFindCollisions.mockResolvedValue([]);
    mockInsertValues.mockReturnValue({
      returning: vi.fn().mockResolvedValue([
        {
          id: "college-ev-2",
          originType: "college",
          title: "Flash Briefing",
          slug: "flash-briefing",
          description: "Short notice institutional briefing for students.",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: soonStart,
          endTime: soonEnd,
          locationName: "Turing Auditorium",
          referenceNumber: "AISAT/2026-27/AISAT/002",
          status: "published",
        },
      ]),
    });

    const disabledRes = await collegeEventsPost(
      new Request("http://localhost/api/principal/college-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Flash Briefing",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: soonStart.toISOString(),
          endTime: soonEnd.toISOString(),
          description: "Short notice institutional briefing for students.",
        }),
      })
    );
    expect(disabledRes.status).toBe(201);

    // Past-start College event still requires explicit override even when notice is disabled
    const pastStart = addDays(new Date(), -1);
    const pastEnd = new Date(pastStart.getTime() + 7200000);
    selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount++;
      if (selectCount === 1) {
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              for: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([
                  { id: "11111111-1111-4111-8111-111111111111", name: "Turing Auditorium", isActive: true },
                ]),
              }),
            }),
          }),
        };
      }
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { shortCode: "AISAT", timezone: "UTC", leadTimeEnabled: false, leadTimeDays: 14 },
            ]),
          }),
        }),
      };
    });

    const pastRes = await collegeEventsPost(
      new Request("http://localhost/api/principal/college-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Retrospective Briefing",
          category: "Academic",
          venueId: "11111111-1111-4111-8111-111111111111",
          startTime: pastStart.toISOString(),
          endTime: pastEnd.toISOString(),
          description: "Past-start event must still require explicit executive override.",
        }),
      })
    );
    expect(pastRes.status).toBe(409);
    const pastBody = await pastRes.json();
    expect(pastBody.code).toBe("LEAD_TIME_OVERRIDE_REQUIRED");
    expect(pastBody.error).toContain("already in the past");
  });

  it("allows Principal/VP emergency Acting HOD toggle", async () => {
    mockGetCurrentUser.mockResolvedValue(
      makePrincipalSession({ isPrincipal: false, isVicePrincipal: true })
    );
    mockSelect.mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          for: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: "dept-1",
                name: "Mechanical Engineering",
                code: "ME",
                hodUserId: "hod-me",
                actingHodUserId: "staff-me",
                isActingHodActive: false,
                isActive: true,
              },
            ]),
          }),
        }),
      }),
    });

    const deptId = "88888888-8888-4888-a888-888888888888";
    const res = await emergencyTogglePatch(
      new Request(`http://localhost/api/principal/departments/${deptId}/acting-hod`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActingHodActive: true }),
      }),
      { params: Promise.resolve({ id: deptId }) }
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.department.is_acting_hod_active).toBe(true);
  });

  it("returns 400 on invalid UUIDs for approve and acting-hod routes", async () => {
    mockGetCurrentUser.mockResolvedValue(makePrincipalSession());
    const badParams = Promise.resolve({ id: "not-a-uuid" });

    const approveRes = await approvePost(
      new Request("http://localhost/api/principal/events/not-a-uuid/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: badParams }
    );
    expect(approveRes.status).toBe(400);

    const toggleRes = await emergencyTogglePatch(
      new Request("http://localhost/api/principal/departments/not-a-uuid/acting-hod", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActingHodActive: true }),
      }),
      { params: badParams }
    );
    expect(toggleRes.status).toBe(400);
  });

  it("allows vice_principal to approve events and propagates 404/409/403 correctly", async () => {
    const eventId = "77777777-7777-4777-a777-777777777777";

    // Vice Principal allowed
    mockGetCurrentUser.mockResolvedValueOnce(
      makePrincipalSession({
        profile: {
          id: "vp-1",
          email: "vp@aisat.ac.in",
          full_name: "Vice Principal",
          role: "vice_principal",
        },
        userId: "vp-1",
        email: "vp@aisat.ac.in",
        isPrincipal: true,
        isVicePrincipal: true,
      })
    );
    mockDecideExecutive.mockResolvedValueOnce({
      ok: true,
      data: { referenceNumber: "AISAT/2026-27/CSE/002" },
    } as never);
    const vpRes = await approvePost(
      new Request(`http://localhost/api/principal/events/${eventId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(vpRes.status).toBe(200);

    // Non-executive (admin / staff) forbidden
    mockGetCurrentUser.mockResolvedValueOnce(
      makePrincipalSession({ isPrincipal: false, isVicePrincipal: false, isAdmin: true })
    );
    const adminRes = await approvePost(
      new Request(`http://localhost/api/principal/events/${eventId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(adminRes.status).toBe(403);

    // Missing event -> 404
    mockGetCurrentUser.mockResolvedValueOnce(makePrincipalSession());
    mockDecideExecutive.mockResolvedValueOnce({
      ok: false,
      status: 404,
      error: "Event not found",
    });
    const notFoundRes = await approvePost(
      new Request(`http://localhost/api/principal/events/${eventId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(notFoundRes.status).toBe(404);

    // Venue/concurrent clash -> 409
    mockGetCurrentUser.mockResolvedValueOnce(makePrincipalSession());
    mockDecideExecutive.mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: "Venue slot was concurrently booked.",
    });
    const conflictRes = await approvePost(
      new Request(`http://localhost/api/principal/events/${eventId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(conflictRes.status).toBe(409);
  });

  it("validates and handles POST /api/principal/events/[id]/reject", async () => {
    const eventId = "77777777-7777-4777-a777-777777777777";

    // Non-executive -> 403
    mockGetCurrentUser.mockResolvedValueOnce(
      makePrincipalSession({ isPrincipal: false, isVicePrincipal: false, isStaff: true })
    );
    const forbiddenRes = await rejectPost(
      new Request(`http://localhost/api/principal/events/${eventId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rejectionReason: "Venue booked for exams" }),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(forbiddenRes.status).toBe(403);

    // Too-short rejection reason -> 400
    mockGetCurrentUser.mockResolvedValueOnce(makePrincipalSession());
    const badReasonRes = await rejectPost(
      new Request(`http://localhost/api/principal/events/${eventId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rejectionReason: "No" }),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(badReasonRes.status).toBe(400);

    // Missing event -> 404
    mockGetCurrentUser.mockResolvedValueOnce(makePrincipalSession());
    mockDecideExecutive.mockResolvedValueOnce({
      ok: false,
      status: 404,
      error: "Event not found",
    });
    const notFoundRes = await rejectPost(
      new Request(`http://localhost/api/principal/events/${eventId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rejectionReason: "Venue booked for exams" }),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(notFoundRes.status).toBe(404);

    // Valid rejection -> 200
    mockGetCurrentUser.mockResolvedValueOnce(makePrincipalSession());
    mockDecideExecutive.mockResolvedValueOnce({
      ok: true,
      data: { id: eventId, status: "rejected" },
    } as never);
    const okRes = await rejectPost(
      new Request(`http://localhost/api/principal/events/${eventId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rejectionReason: "Venue booked for exams" }),
      }),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockDecideExecutive).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId,
        decision: "reject",
        remarks: "Venue booked for exams",
      })
    );
  });
});
