import { describe, it, expect, vi, beforeEach } from "vitest";
import { getPublicVerifyPayload } from "../index";

const { mockFindFirst, mockSettingsSelect } = vi.hoisted(() => ({
  mockFindFirst: vi.fn(),
  mockSettingsSelect: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: (op: (client: unknown) => Promise<unknown>) =>
    op({
      select: () => ({
        from: () => ({
          limit: () => mockSettingsSelect(),
        }),
      }),
      query: {
        events: {
          findFirst: mockFindFirst,
        },
      },
    }),
}));

describe("getPublicVerifyPayload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsSelect.mockResolvedValue([]);
  });

  it("returns only the latest approved Lead, FIC/HOD, and Executive signers", async () => {
    mockFindFirst.mockResolvedValue({
      referenceNumber: "AISAT/2026-27/IEEE/001",
      academicYear: "2026-27",
      title: "Tech Summit",
      originType: "community",
      category: "Tech",
      startTime: new Date("2026-10-10T09:00:00Z"),
      endTime: new Date("2026-10-10T17:00:00Z"),
      locationName: "Auditorium",
      status: "completed",
      isLeadTimeOverridden: false,
      community: { id: "c1", name: "IEEE", code: "IEEE", scope: "internal" },
      department: null,
      venue: { id: "v1", name: "Main Auditorium", building: "Block A" },
      stage2Approvals: [],
      approvals: [
        {
          id: "a1",
          stage: "submission",
          action: "submitted",
          actorNameSnapshot: "Student Lead",
          actorRoleSnapshot: "lead",
          createdAt: new Date("2026-10-01T10:00:00Z"),
        },
        {
          id: "a2",
          stage: "fic",
          action: "rejected",
          actorNameSnapshot: "Faculty Mentor",
          actorRoleSnapshot: "fic",
          createdAt: new Date("2026-10-02T10:00:00Z"),
        },
        {
          id: "a3",
          stage: "submission",
          action: "resubmitted",
          actorNameSnapshot: "Student Lead",
          actorRoleSnapshot: "lead",
          createdAt: new Date("2026-10-03T10:00:00Z"),
        },
        {
          id: "a4",
          stage: "stage2_fic",
          action: "approved",
          actorNameSnapshot: "Faculty Mentor",
          actorRoleSnapshot: "fic",
          createdAt: new Date("2026-10-04T10:00:00Z"),
        },
        {
          id: "a4b",
          stage: "stage2_hod",
          action: "approved",
          actorNameSnapshot: "Dept HOD",
          actorRoleSnapshot: "hod",
          createdAt: new Date("2026-10-04T12:00:00Z"),
        },
        {
          id: "a5",
          stage: "executive",
          action: "approved",
          actorNameSnapshot: "Dr. Principal",
          actorRoleSnapshot: "principal",
          createdAt: new Date("2026-10-05T10:00:00Z"),
        },
        {
          id: "a6",
          stage: "report_verify",
          action: "reopened",
          actorNameSnapshot: "Dr. Principal",
          actorRoleSnapshot: "principal",
          createdAt: new Date("2026-10-12T10:00:00Z"),
        },
      ],
    });

    const result = await getPublicVerifyPayload("AISAT/2026-27/IEEE/001");
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.approval_chain.map((s) => s.id)).toEqual(["a3", "a4", "a4b", "a5"]);
  });

  it("ignores stale approvals from earlier submission cycles", async () => {
    mockFindFirst.mockResolvedValue({
      referenceNumber: "AISAT/2026-27/IEEE/002",
      academicYear: "2026-27",
      title: "Resubmitted Event",
      originType: "community",
      category: "Tech",
      startTime: new Date("2026-10-10T09:00:00Z"),
      endTime: new Date("2026-10-10T17:00:00Z"),
      locationName: "Auditorium",
      status: "pending_executive",
      isLeadTimeOverridden: false,
      community: { id: "c1", name: "IEEE", code: "IEEE", scope: "internal" },
      department: null,
      venue: { id: "v1", name: "Main Auditorium", building: "Block A" },
      stage2Approvals: [],
      approvals: [
        {
          id: "old-s1",
          stage: "submission",
          action: "submitted",
          actorNameSnapshot: "Student Lead",
          actorRoleSnapshot: "lead",
          createdAt: new Date("2026-10-01T10:00:00Z"),
        },
        {
          id: "old-fic",
          stage: "fic",
          action: "approved",
          actorNameSnapshot: "Faculty Mentor",
          actorRoleSnapshot: "fic",
          createdAt: new Date("2026-10-02T10:00:00Z"),
        },
        {
          id: "new-s2",
          stage: "submission",
          action: "resubmitted",
          actorNameSnapshot: "Student Lead",
          actorRoleSnapshot: "lead",
          createdAt: new Date("2026-10-03T10:00:00Z"),
        },
      ],
    });

    const result = await getPublicVerifyPayload("AISAT/2026-27/IEEE/002");
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.approval_chain.map((s) => s.id)).toEqual(["new-s2"]);
  });
});
