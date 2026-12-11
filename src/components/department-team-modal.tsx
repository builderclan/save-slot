"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Plus, Search, Trash2, UserCheck, Users } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import type { Department } from "@/types/database";

interface DepartmentMemberItem {
  id: string;
  userId: string;
  role: string;
  status: string;
  fullName: string;
  email: string;
  userRole: string;
  designation?: string | null;
}

interface EligibleUserItem {
  id: string;
  fullName: string;
  email: string;
  role: string;
  designation?: string | null;
  departmentId?: string | null;
}

interface DepartmentTeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  department: Department | null;
  onTeamChanged?: (message: string) => void;
}

export function DepartmentTeamModal({
  isOpen,
  onClose,
  department,
  onTeamChanged,
}: DepartmentTeamModalProps) {
  const [members, setMembers] = useState<DepartmentMemberItem[]>([]);
  const [eligibleUsers, setEligibleUsers] = useState<EligibleUserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<"coordinator" | "staff">(
    "coordinator",
  );
  const loadSeqRef = useRef(0);

  const loadTeam = useCallback(async () => {
    if (!department) return;
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/departments/${department.id}/members`);
      const data = await res.json().catch(() => ({}));
      if (seq !== loadSeqRef.current) return;
      if (!res.ok) {
        throw new Error(data.error || "Failed to load department team");
      }
      setMembers(data.members || []);
      setEligibleUsers(data.eligibleUsers || []);
    } catch (err: unknown) {
      if (seq !== loadSeqRef.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to load department team",
      );
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [department]);

  useEffect(() => {
    if (isOpen && department) {
      setUserSearch("");
      setSelectedUserId("");
      setSelectedRole("coordinator");
      loadTeam();
    }
  }, [isOpen, department, loadTeam]);

  const memberUserIds = useMemo(
    () => new Set(members.map((m) => m.userId)),
    [members],
  );

  const availableUserOptions = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const filtered = eligibleUsers.filter((u) => {
      if (memberUserIds.has(u.id)) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
    return [
      {
        value: "",
        label:
          filtered.length > 0
            ? `Select a user (${filtered.length} available)…`
            : "No matching users available",
      },
      ...filtered.map((u) => ({
        value: u.id,
        label: `${u.fullName} · ${u.email} (${u.role.toUpperCase()})`,
      })),
    ];
  }, [eligibleUsers, memberUserIds, userSearch]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!department || !selectedUserId) {
      setError("Select a user to add to the department team.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/departments/${department.id}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: selectedUserId,
            role: selectedRole,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to add team member");
      }

      const added = eligibleUsers.find((u) => u.id === selectedUserId);
      setSelectedUserId("");
      setUserSearch("");
      await loadTeam();
      onTeamChanged?.(
        `Added ${added?.fullName || "user"} to ${department.code} event team.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add team member");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveMember = async (member: DepartmentMemberItem) => {
    if (!department) return;
    setRemovingUserId(member.userId);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/departments/${department.id}/members?userId=${encodeURIComponent(member.userId)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to remove team member");
      }
      await loadTeam();
      onTeamChanged?.(
        `Removed ${member.fullName} from ${department.code} event team.`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to remove team member",
      );
    } finally {
      setRemovingUserId(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        department
          ? `Event Team · ${department.name} (${department.code})`
          : "Department Event Team"
      }
      description="Only active members listed here (plus the HOD) can propose official events for this department."
      maxWidth="lg"
    >
      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs"
        >
          {error}
        </div>
      )}

      {/* Add Member Form */}
      <form
        onSubmit={handleAddMember}
        className="p-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-900">
            Add Team Member
          </span>
          <div className="relative w-48 sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => {
                setUserSearch(e.target.value);
                setSelectedUserId("");
              }}
              placeholder="Filter users by name/email…"
              aria-label="Filter eligible users"
              className="w-full pl-8 pr-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <div className="sm:col-span-2">
            <Select
              label="User"
              value={selectedUserId}
              onChange={setSelectedUserId}
              options={availableUserOptions}
            />
          </div>
          <Select
            label="Team Role"
            value={selectedRole}
            onChange={(val) => setSelectedRole(val as "coordinator" | "staff")}
            options={[
              { value: "coordinator", label: "Coordinator" },
              { value: "staff", label: "Department Staff" },
            ]}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || !selectedUserId || loading}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white shadow-2xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? "Adding…" : "Add to Team"}</span>
          </button>
        </div>
      </form>

      {/* Current Team List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
            <span>Authorized Team Members</span>
          </span>
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {members.length} {members.length === 1 ? "member" : "members"}
          </span>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : members.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 text-xs text-zinc-500">
            No team members assigned yet. Only the department HOD can propose
            events for this department until team members are added.
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
            {members.map((member) => {
              const isRemoving = removingUserId === member.userId;
              return (
                <div
                  key={member.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-zinc-900 truncate">
                        {member.fullName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          member.role === "staff"
                            ? "bg-teal-50 text-teal-700 border-teal-200"
                            : "bg-indigo-50 text-indigo-700 border-indigo-200"
                        }`}
                      >
                        {member.role === "staff" ? "Staff" : "Coordinator"}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 truncate mt-0.5 flex items-center gap-1">
                      <UserCheck
                        className="w-3 h-3 text-zinc-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{member.email}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={() => handleRemoveMember(member)}
                    aria-label={`Remove ${member.fullName} from team`}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                    title="Remove from team"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
