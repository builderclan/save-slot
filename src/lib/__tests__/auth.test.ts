import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getDefaultRedirectPath,
  resolveAuthSessionForUser,
  type AuthSession,
} from "@/server/auth";

const { mockSelect, mockFrom, mockWhere, mockLimit, mockLeftJoin, mockInnerJoin, mockAs } =
  vi.hoisted(() => {
    const mockLimit = vi.fn();
    const mockWhere = vi.fn();
    const mockFrom = vi.fn();
    const mockSelect = vi.fn();
    const mockLeftJoin = vi.fn();
    const mockInnerJoin = vi.fn();
    const mockAs = vi.fn();
    return { mockSelect, mockFrom, mockWhere, mockLimit, mockLeftJoin, mockInnerJoin, mockAs };
  });

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withDbRetry: async <T>(fn: (dbClient: unknown) => Promise<T>) => {
    const dbClient = {
      select: mockSelect,
      query: {
        communityMembers: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      },
    };
    return fn(dbClient);
  },
}));

describe("Auth & Effective-Role Session Utilities (v1.0.0)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLimit.mockResolvedValue([]);
    mockAs.mockImplementation((alias: string) => ({ __alias: alias }));
    mockWhere.mockReturnValue({ limit: mockLimit, as: mockAs });
    mockInnerJoin.mockReturnValue({ where: mockWhere });
    const outerChain = {
      leftJoin: mockLeftJoin,
      where: mockWhere,
    };
    mockLeftJoin.mockReturnValue(outerChain);
    mockFrom.mockReturnValue({
      innerJoin: mockInnerJoin,
      leftJoin: mockLeftJoin,
      where: mockWhere,
    });
    mockSelect.mockReturnValue({ from: mockFrom });
  });

  function setupSelectMock({
    profileRow,
    memberRows = [],
    deptRows = [],
    deptTeamRows = [],
  }: {
    profileRow: Record<string, unknown> | null;
    memberRows?: Array<Record<string, unknown>> | string;
    deptRows?: Array<Record<string, unknown>> | string;
    deptTeamRows?: Array<Record<string, unknown>> | string;
  }) {
    mockLimit.mockResolvedValue(
      profileRow
        ? [
            {
              ...profileRow,
              memberComms: memberRows,
              deptRoles: deptRows,
              deptTeamRows,
            },
          ]
        : [],
    );
  }

  describe("getDefaultRedirectPath()", () => {
    const baseSession: AuthSession = {
      userId: "u-1",
      email: "test@aisat.ac.in",
      profile: {
        id: "u-1",
        email: "test@aisat.ac.in",
        full_name: "Test",
        role: "staff",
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
      isLead: false,
    };

    it("routes Principal & Vice Principal to /principal", () => {
      expect(getDefaultRedirectPath({ ...baseSession, isPrincipal: true })).toBe("/principal");
      expect(getDefaultRedirectPath({ ...baseSession, isVicePrincipal: true })).toBe("/principal");
    });

    it("routes IT Admin to /admin", () => {
      expect(getDefaultRedirectPath({ ...baseSession, isAdmin: true })).toBe("/admin");
    });

    it("routes HOD & Acting HOD to /hod, FIC to /fic, and Staff & Leads to /lead", () => {
      expect(
        getDefaultRedirectPath({
          ...baseSession,
          profile: { ...baseSession.profile, role: "hod" },
          isHod: true,
        })
      ).toBe("/hod");
      expect(
        getDefaultRedirectPath({
          ...baseSession,
          profile: { ...baseSession.profile, role: "staff" },
          isActingHod: true,
        })
      ).toBe("/hod");
      expect(
        getDefaultRedirectPath({
          ...baseSession,
          profile: { ...baseSession.profile, role: "fic" },
          isFic: true,
        })
      ).toBe("/fic");
      expect(
        getDefaultRedirectPath({
          ...baseSession,
          profile: { ...baseSession.profile, role: "staff" },
          isStaff: true,
        })
      ).toBe("/lead");
      expect(
        getDefaultRedirectPath({
          ...baseSession,
          profile: { ...baseSession.profile, role: "lead" },
          isLead: true,
        })
      ).toBe("/lead");
    });

    it("routes null sessions to /", () => {
      expect(getDefaultRedirectPath(null)).toBe("/");
    });
  });

  describe("resolveAuthSessionForUser()", () => {
    it("returns null when no active user row is found", async () => {
      setupSelectMock({ profileRow: null });

      const session = await resolveAuthSessionForUser("u-missing");
      expect(session).toBeNull();
      expect(mockLeftJoin).toHaveBeenCalledTimes(3);
      expect(mockLimit).toHaveBeenCalledTimes(1);
    });

    it("throws on malformed JSON subquery payload instead of silently dropping roles", async () => {
      setupSelectMock({
        profileRow: {
          id: "u-bad-json",
          email: "bad@aisat.ac.in",
          fullName: "Bad JSON",
          role: "staff",
          isActive: true,
        },
        memberRows: "{not-json",
      });

      await expect(resolveAuthSessionForUser("u-bad-json")).rejects.toThrow();
    });

    it("grants effective FIC & Acting HOD authority to a single faculty (staff) account in one query", async () => {
      setupSelectMock({
        profileRow: {
          id: "u-fac-1",
          email: "arun.cse@aisat.ac.in",
          fullName: "Prof. Arun Kumar",
          role: "staff",
          designation: "Assistant Professor, CSE",
          departmentId: "dept-cse",
          isActive: true,
        },
        memberRows: [
          {
            memberRole: "fic",
            id: "comm-ieee",
            name: "IEEE Student Branch",
            slug: "ieee",
            code: "IEEE",
            scope: "external",
            category: "Tech",
          },
        ],
        deptRows: [
          {
            id: "dept-cse",
            name: "Computer Science",
            code: "CSE",
            hodUserId: "u-hod-cse",
            actingHodUserId: "u-fac-1",
            isActingHodActive: true,
          },
        ],
        deptTeamRows: [
          {
            memberRole: "coordinator",
            id: "dept-cse",
            name: "Computer Science",
            code: "CSE",
          },
        ],
      });

      const session = await resolveAuthSessionForUser("u-fac-1", "arun.cse@aisat.ac.in");
      expect(mockLeftJoin).toHaveBeenCalledTimes(3);
      expect(mockLimit).toHaveBeenCalledTimes(1);
      expect(session).not.toBeNull();
      expect(session?.isStaff).toBe(true);
      expect(session?.isFic).toBe(true);
      expect(session?.isActingHod).toBe(true);
      expect(session?.isHod).toBe(true);
      expect(session?.isAdmin).toBe(false);
      expect(session?.isPrincipal).toBe(false);
      expect(session?.ficCommunities).toHaveLength(1);
      expect(session?.hodDepartments[0]).toEqual({
        id: "dept-cse",
        name: "Computer Science",
        code: "CSE",
        isActing: true,
      });
      expect(session?.teamDepartments).toEqual([
        {
          id: "dept-cse",
          name: "Computer Science",
          code: "CSE",
          memberRole: "coordinator",
        },
      ]);
    });

    it("does NOT grant Acting HOD when isActingHodActive is false", async () => {
      setupSelectMock({
        profileRow: {
          id: "u-fac-2",
          email: "arun.cse@aisat.ac.in",
          fullName: "Prof. Arun Kumar",
          role: "staff",
          isActive: true,
        },
        deptRows: [],
      });

      const session = await resolveAuthSessionForUser("u-fac-2", "arun.cse@aisat.ac.in");
      expect(mockLeftJoin).toHaveBeenCalledTimes(3);
      expect(mockLimit).toHaveBeenCalledTimes(1);
      expect(session?.isActingHod).toBe(false);
      expect(session?.isHod).toBe(false);
      expect(session?.hodDepartments).toHaveLength(0);
    });

    it("parses JSON-stringified subquery payloads and derives fallback community code", async () => {
      setupSelectMock({
        profileRow: {
          id: "u-lead-1",
          email: "lead@aisat.ac.in",
          fullName: "Student Lead",
          role: "lead",
          isActive: true,
        },
        memberRows: JSON.stringify([
          {
            memberRole: "lead",
            id: "comm-1",
            name: "Coding Club",
            slug: "coding-club",
            code: null,
            scope: "internal",
            category: "Tech",
          },
        ]),
        deptRows: "[]",
        deptTeamRows: "[]",
      });

      const session = await resolveAuthSessionForUser("u-lead-1", "lead@aisat.ac.in");
      expect(mockLeftJoin).toHaveBeenCalledTimes(3);
      expect(mockLimit).toHaveBeenCalledTimes(1);
      expect(session?.isLead).toBe(true);
      expect(session?.leadCommunities[0]?.code).toBe("CODINGCLUB");
    });

    it("prevents admin and principal accounts from inheriting operational role flags", async () => {
      setupSelectMock({
        profileRow: {
          id: "u-admin-1",
          email: "admin@aisat.ac.in",
          fullName: "IT Admin",
          role: "admin",
          isActive: true,
        },
        memberRows: [
          {
            memberRole: "fic",
            id: "comm-1",
            name: "IEEE",
            slug: "ieee",
            code: "IEEE",
            scope: "external",
            category: "Tech",
          },
        ],
        deptRows: [
          {
            id: "dept-1",
            name: "CSE",
            code: "CSE",
            hodUserId: "u-other",
            actingHodUserId: "u-admin-1",
            isActingHodActive: true,
          },
        ],
      });

      const adminSession = await resolveAuthSessionForUser("u-admin-1");
      expect(adminSession?.isAdmin).toBe(true);
      expect(adminSession?.isPrincipal).toBe(false);
      expect(adminSession?.isHod).toBe(false);
      expect(adminSession?.isActingHod).toBe(false);
      expect(adminSession?.isFic).toBe(false);
      expect(adminSession?.isStaff).toBe(false);
      expect(adminSession?.isLead).toBe(false);

      setupSelectMock({
        profileRow: {
          id: "u-vp-1",
          email: "vp@aisat.ac.in",
          fullName: "Vice Principal",
          role: "vice_principal",
          isActive: true,
        },
        memberRows: [
          {
            memberRole: "lead",
            id: "comm-1",
            name: "IEEE",
            slug: "ieee",
            code: "IEEE",
            scope: "external",
            category: "Tech",
          },
        ],
      });

      const vpSession = await resolveAuthSessionForUser("u-vp-1");
      expect(vpSession?.isVicePrincipal).toBe(true);
      expect(vpSession?.isPrincipal).toBe(true);
      expect(vpSession?.isAdmin).toBe(false);
      expect(vpSession?.isHod).toBe(false);
      expect(vpSession?.isFic).toBe(false);
      expect(vpSession?.isLead).toBe(false);
    });
  });
});
