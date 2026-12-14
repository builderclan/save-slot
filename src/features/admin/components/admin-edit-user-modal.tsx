"use client";

import { useState, useEffect, useMemo } from "react";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import type { AdminCommunityRow, AdminUserRow, Department, UserRole } from "@/types/database";
import {
  CommunityAssignmentsSelector,
  assignmentsMapToArray,
  getDefaultCommunityRole,
  type CommunityAssignmentPayload,
  type CommunityAssignmentsMap,
} from "./community-assignments-selector";

export interface EditUserData {
  fullName: string;
  role: UserRole;
  designation: string;
  departmentId: string;
  communityAssignments: CommunityAssignmentPayload[];
  isActive: boolean;
}

interface AdminEditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (id: string, data: EditUserData) => Promise<void>;
  user: AdminUserRow | null;
  communities: AdminCommunityRow[];
  departments: Department[];
  isSubmitting?: boolean;
}

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "staff", label: "Faculty / Staff (Organizer / Mentor)" },
  { value: "fic", label: "Faculty-in-Charge (FIC)" },
  { value: "hod", label: "Head of Department (HOD)" },
  { value: "lead", label: "Student Community Lead" },
  { value: "vice_principal", label: "Vice Principal (Executive)" },
  { value: "principal", label: "Principal (Final Approver)" },
  { value: "admin", label: "IT / Ops Administrator" },
];

function buildInitialAssignmentsMap(user: AdminUserRow | null): CommunityAssignmentsMap {
  if (!user) return {};
  if (user.community_memberships && user.community_memberships.length > 0) {
    const map: CommunityAssignmentsMap = {};
    for (const m of user.community_memberships) {
      map[m.community_id] = m.role;
    }
    return map;
  }
  if (user.community_id) {
    return {
      [user.community_id]:
        user.community_member_role || getDefaultCommunityRole(user.role),
    };
  }
  return {};
}

export function AdminEditUserModal({
  isOpen,
  onClose,
  onSubmit,
  user,
  communities,
  departments,
  isSubmitting = false,
}: AdminEditUserModalProps) {
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [role, setRole] = useState<UserRole>(user?.role || "staff");
  const [designation, setDesignation] = useState(user?.designation || "");
  const [departmentId, setDepartmentId] = useState(user?.department_id || "");
  const [communityAssignments, setCommunityAssignments] = useState<CommunityAssignmentsMap>(() =>
    buildInitialAssignmentsMap(user)
  );
  const [isActive, setIsActive] = useState(user?.is_active ?? true);

  useEffect(() => {
    if (isOpen && user) {
      setFullName(user.full_name || "");
      setRole(user.role || "staff");
      setDesignation(user.designation || "");
      setDepartmentId(user.department_id || "");
      setCommunityAssignments(buildInitialAssignmentsMap(user));
      setIsActive(user.is_active ?? true);
    }
  }, [isOpen, user]);

  const departmentOptions = useMemo(
    () => [
      { value: "", label: "No Department Linked" },
      ...departments.map((d) => ({ value: d.id, label: `${d.code} — ${d.name}` })),
    ],
    [departments]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await onSubmit(user.id, {
      fullName,
      role,
      designation,
      departmentId,
      communityAssignments: assignmentsMapToArray(communityAssignments),
      isActive,
    });
  };

  if (!user) return null;

  const showCommunityLink = role === "lead" || role === "fic" || role === "staff" || role === "hod";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit User Account"
      description={`Update profile, department, and role assignments for ${user.email}`}
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="edit-user-fullname" className="block text-xs font-semibold text-zinc-900 mb-1.5">
              Full Name *
            </label>
            <input
              id="edit-user-fullname"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="edit-user-designation" className="block text-xs font-semibold text-zinc-900 mb-1.5">
              Designation
            </label>
            <input
              id="edit-user-designation"
              name="designation"
              type="text"
              autoComplete="organization-title"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g. Professor & HOD, CSE"
              className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Primary System Role *"
            value={role}
            onChange={(val) => setRole(val as UserRole)}
            options={ROLE_OPTIONS}
          />

          <Select
            label="Home Department"
            value={departmentId}
            onChange={setDepartmentId}
            options={departmentOptions}
          />
        </div>

        {showCommunityLink ? (
          <div className="pt-4 border-t border-zinc-100">
            <CommunityAssignmentsSelector
              communities={communities}
              assignments={communityAssignments}
              onChange={setCommunityAssignments}
              defaultRole={getDefaultCommunityRole(role)}
            />
          </div>
        ) : null}

        <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-zinc-900">Account Active</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Inactive accounts are denied dashboard login while preserving audit history.
            </div>
          </div>
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 accent-indigo-600 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          />
        </label>

        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-zinc-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            {isSubmitting ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
