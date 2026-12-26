import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AuthSession } from "@/server/auth";

const mockFindMany = vi.fn();
const mockSettingsLimit = vi.fn();
const mockCountWhere = vi.fn();

vi.mock("@/lib/db", () => ({
  withDbRetry: (op: (client: unknown) => Promise<unknown>) =>
    op({
      select: () => ({
        from: () => ({
          limit: mockSettingsLimit,
          where: mockCountWhere,
        }),
      }),
      query: {
        events: {
          findMany: mockFindMany,
        },
      },
    }),
}));

import { getBulkDossierPayloads, MAX_BULK_DOSSIERS } from "../dossier";

function makeSession(overrides: Partial<AuthSession> = {}): AuthSession {
  return {
    userId: "user-1",
    email: "user@aisat.ac.in",
    profile: {
      id: "user-1",
      email: "user@aisat.ac.in",
      full_name: "Test User",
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
    ...overrides,
  };
}

describe("getBulkDossierPayloads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsLimit.mockResolvedValue([
      {
        id: 1,
        collegeName: "AISAT",
        shortCode: "AISAT",
        letterheadSubtitle: "Affiliated to KTU",
        logoUrl: null,
        academicYearStartMonth: 7,
        timezone: "Asia/Kolkata",
      },
    ]);
  });

  it("rejects callers without summary register access", async () => {
    const res = await getBulkDossierPayloads({}, makeSession());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("returns empty payload for HOD/FIC with no assigned units", async () => {
    const res = await getBulkDossierPayloads({}, makeSession({ isHod: true }));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.dossiers).toEqual([]);
      expect(res.data.truncated).toBe(false);
    }
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("caps results at MAX_BULK_DOSSIERS and flags truncated when more exist", async () => {
    const rows = Array.from({ length: MAX_BULK_DOSSIERS + 1 }, (_, i) => ({
      id: `ev-${i}`,
      originType: "department",
      title: `Event ${i}`,
      slug: `event-${i}`,
      description: "Desc",
      category: "Tech",
      startTime: new Date("2026-10-01T10:00:00Z"),
      endTime: new Date("2026-10-01T12:00:00Z"),
      locationName: "Hall",
      status: "completed",
    }));
    mockFindMany.mockResolvedValueOnce(rows);
    mockCountWhere.mockResolvedValueOnce([{ count: 120 }]);

    const res = await getBulkDossierPayloads(
      { academicYear: "2026-27" },
      makeSession({ isPrincipal: true })
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.dossiers).toHaveLength(MAX_BULK_DOSSIERS);
      expect(res.data.totalMatching).toBe(120);
      expect(res.data.truncated).toBe(true);
      expect(res.data.limit).toBe(MAX_BULK_DOSSIERS);
    }
  });
});
