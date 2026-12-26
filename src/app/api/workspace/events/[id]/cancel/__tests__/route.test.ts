import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../route";
import type { AuthSession } from "@/server/auth";

const mockGetCurrentUser = vi.fn();
const mockDispatchNotifications = vi.fn();
const mockGetStage2NotificationUserIds = vi.fn();
const mockGetExecutiveUserIds = vi.fn();
const mockRecordApprovalAudit = vi.fn();
const mockSafeRevalidatePath = vi.fn();

const mockTx = {
  select: vi.fn(),
  update: vi.fn(),
};

vi.mock("@/server/auth", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: (op: (client: { transaction: (fn: (tx: typeof mockTx) => Promise<unknown>) => Promise<unknown> }) => Promise<unknown>) =>
    op({
      transaction: (fn) => fn(mockTx),
    }),
}));

vi.mock("@/lib/revalidate", () => ({
  safeRevalidatePath: (path: string) => mockSafeRevalidatePath(path),
}));

vi.mock("@/server/workflows", () => ({
  recordApprovalAudit: (...args: unknown[]) => mockRecordApprovalAudit(...args),
}));

vi.mock("@/server/notifications", () => ({
  dispatchNotifications: (...args: unknown[]) => mockDispatchNotifications(...args),
  getStage2NotificationUserIds: (...args: unknown[]) => mockGetStage2NotificationUserIds(...args),
  getExecutiveUserIds: (...args: unknown[]) => mockGetExecutiveUserIds(...args),
}));

vi.mock("@/server/workspace", () => ({
  hasWorkspaceAccess: () => true,
  canManageWorkspaceEvent: () => true,
}));

const VALID_EVENT_ID = "11111111-1111-4111-8111-111111111111";

const LEAD_SESSION: AuthSession = {
  userId: "lead-1",
  email: "lead@aisat.ac.in",
  profile: {
    id: "lead-1",
    email: "lead@aisat.ac.in",
    full_name: "Club Lead",
    role: "lead",
  },
  leadCommunities: [],
  ficCommunities: [],
  hodDepartments: [],
  isAdmin: false,
  isPrincipal: false,
  isVicePrincipal: false,
  isHod: false,
  isActingHod: false,
  isFic: false,
  isStaff: false,
  isLead: true,
};

describe("POST /api/workspace/events/[id]/cancel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue(LEAD_SESSION);

    const existingEvent = {
      id: VALID_EVENT_ID,
      originType: "community",
      communityId: "comm-1",
      departmentId: null,
      title: "Spring Workshop",
      slug: "spring-workshop",
      description: "Hands-on session",
      category: "Tech",
      startTime: new Date("2026-12-30T10:00:00Z"),
      endTime: new Date("2026-12-30T12:00:00Z"),
      locationName: "Main Hall",
      status: "published",
    };

    const cancelledEvent = {
      ...existingEvent,
      status: "cancelled",
      cancellationReason: "Speaker unavailable due to travel delay",
    };

    let selectCall = 0;
    mockTx.select.mockImplementation(() => {
      selectCall += 1;
      if (selectCall === 1) {
        return {
          from: () => ({
            where: () => ({
              for: () => ({
                limit: () => Promise.resolve([existingEvent]),
              }),
            }),
          }),
        };
      }
      return {
        from: () => ({
          where: () =>
            Promise.resolve([
              {
                entityType: "community",
                departmentId: null,
                communityId: "comm-1",
              },
            ]),
        }),
      };
    });

    mockTx.update.mockReturnValue({
      set: () => ({
        where: () => ({
          returning: () => Promise.resolve([cancelledEvent]),
        }),
      }),
    });

    mockGetStage2NotificationUserIds.mockResolvedValue(["fic-1", "hod-1"]);
    mockGetExecutiveUserIds.mockResolvedValue(["principal-1", "hod-1"]);
  });

  it("notifies both Stage 2 approvers and Principal/VP executives on cancellation", async () => {
    const req = new Request(`http://localhost/api/workspace/events/${VALID_EVENT_ID}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cancellationReason: "Speaker unavailable due to travel delay",
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: VALID_EVENT_ID }) });
    expect(res.status).toBe(200);
    expect(mockGetExecutiveUserIds).toHaveBeenCalledTimes(1);
    expect(mockDispatchNotifications).toHaveBeenCalledTimes(1);

    const sentItems = mockDispatchNotifications.mock.calls[0][1] as Array<{
      userId: string;
      type: string;
      eventId: string;
    }>;
    expect(sentItems.map((i) => i.userId)).toEqual(["fic-1", "hod-1", "principal-1"]);
    expect(sentItems.every((i) => i.type === "event_cancelled")).toBe(true);
    expect(sentItems.every((i) => i.eventId === VALID_EVENT_ID)).toBe(true);
  });
});
