import { describe, it, expect } from "vitest";
import type { AuthSession } from "@/server/auth";
import {
  canAccessWorkspaceEvent,
  canManageHostOrigin,
  canManageWorkspaceEvent,
  canSubmitClosureReport,
  getAuthorizedDepartmentIds,
  getReadableDepartmentIds,
} from "../index";

function makeSession(overrides: Partial<AuthSession> = {}): AuthSession {
  return {
    userId: "user-1",
    email: "user@aisat.ac.in",
    profile: {
      id: "user-1",
      email: "user@aisat.ac.in",
      full_name: "Test User",
      role: "staff",
      department_id: "dept-cse",
      created_at: "2026-01-01T00:00:00Z",
    },
    leadCommunities: [],
    ficCommunities: [],
    hodDepartments: [],
    teamDepartments: [],
    isAdmin: false,
    isPrincipal: false,
    isVicePrincipal: false,
    isHod: false,
    isActingHod: false,
    isFic: false,
    isStaff: true,
    isLead: false,
    ...overrides,
  };
}

describe("workspace department & event permissions (Option A)", () => {
  const deptEvent = {
    createdBy: "other-user",
    coordinatorId: null,
    communityId: null,
    departmentId: "dept-cse",
  };

  it("excludes department_members with role 'staff' and plain profile.department_id from authorized department IDs", () => {
    const staffMember = makeSession({
      teamDepartments: [
        { id: "dept-cse", name: "CSE", code: "CSE", memberRole: "staff" },
      ],
    });
    expect(getAuthorizedDepartmentIds(staffMember)).toEqual([]);
    expect(getReadableDepartmentIds(staffMember)).toEqual(["dept-cse"]);
  });

  it("includes department_members with role 'coordinator' and hodDepartments in authorized department IDs", () => {
    const coordinator = makeSession({
      teamDepartments: [
        { id: "dept-cse", name: "CSE", code: "CSE", memberRole: "coordinator" },
        { id: "dept-ece", name: "ECE", code: "ECE", memberRole: "staff" },
      ],
      hodDepartments: [{ id: "dept-ai", name: "AI", code: "AI", isActing: false }],
    });
    expect(getAuthorizedDepartmentIds(coordinator)).toEqual(["dept-cse", "dept-ai"]);
    expect(getReadableDepartmentIds(coordinator)).toEqual([
      "dept-cse",
      "dept-ai",
      "dept-ece",
    ]);
  });

  it("gives non-coordinator staff read-only access to department events and denies propose/manage", () => {
    const staffMember = makeSession({
      teamDepartments: [
        { id: "dept-cse", name: "CSE", code: "CSE", memberRole: "staff" },
      ],
    });
    expect(canAccessWorkspaceEvent(staffMember, deptEvent)).toBe(true);
    expect(canManageHostOrigin(staffMember, "department", null, "dept-cse")).toBe(false);
    expect(canManageWorkspaceEvent(staffMember, deptEvent)).toBe(false);
    expect(canSubmitClosureReport(staffMember, deptEvent)).toBe(false);
  });

  it("denies manage access to non-coordinator staff even on events they previously created", () => {
    const demotedStaff = makeSession({
      userId: "staff-1",
      teamDepartments: [
        { id: "dept-cse", name: "CSE", code: "CSE", memberRole: "staff" },
      ],
    });
    const ownEvent = { ...deptEvent, createdBy: "staff-1" };
    expect(canAccessWorkspaceEvent(demotedStaff, ownEvent)).toBe(true);
    expect(canManageWorkspaceEvent(demotedStaff, ownEvent)).toBe(false);
    expect(canSubmitClosureReport(demotedStaff, ownEvent)).toBe(false);
  });

  it("allows assigned coordinatorId to view and file closure reports, but not edit/delete", () => {
    const staffCoordinator = makeSession({
      userId: "staff-1",
      teamDepartments: [],
    });
    const collegeEvent = {
      createdBy: "principal-1",
      coordinatorId: "staff-1",
      communityId: null,
      departmentId: null,
    };
    expect(canAccessWorkspaceEvent(staffCoordinator, collegeEvent)).toBe(true);
    expect(canManageWorkspaceEvent(staffCoordinator, collegeEvent)).toBe(false);
    expect(canSubmitClosureReport(staffCoordinator, collegeEvent)).toBe(true);
  });

  it("allows department coordinators, HODs, and executives to manage department events", () => {
    const coordinator = makeSession({
      teamDepartments: [
        { id: "dept-cse", name: "CSE", code: "CSE", memberRole: "coordinator" },
      ],
    });
    const hod = makeSession({
      isStaff: false,
      isHod: true,
      hodDepartments: [{ id: "dept-cse", name: "CSE", code: "CSE", isActing: false }],
    });
    const principal = makeSession({
      isStaff: false,
      isPrincipal: true,
    });

    for (const s of [coordinator, hod, principal]) {
      expect(canManageHostOrigin(s, "department", null, "dept-cse")).toBe(true);
      expect(canManageWorkspaceEvent(s, deptEvent)).toBe(true);
      expect(canSubmitClosureReport(s, deptEvent)).toBe(true);
    }
  });
});
