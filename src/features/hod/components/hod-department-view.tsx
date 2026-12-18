"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { Department } from "@/types/database";
import { Select } from "@/components/ui/select";
import { UserAvatar } from "@/components/ui";

interface DepartmentMemberItem {
  id: string;
  userId: string;
  role: string;
  status: string;
  fullName: string;
  email: string;
  userRole: string;
  designation?: string | null;
  avatarUrl?: string | null;
}

interface EligibleUserItem {
  id: string;
  fullName: string;
  email: string;
  role: string;
  designation?: string | null;
  departmentId?: string | null;
  avatarUrl?: string | null;
}

interface HodDepartmentViewProps {
  departments: Department[];
  currentUserId?: string;
  togglingDeptId: string | null;
  onToggleActingHod: (dept: Department) => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

export function HodDepartmentView({
  departments,
  currentUserId,
  togglingDeptId,
  onToggleActingHod,
  onNotify,
}: HodDepartmentViewProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    () => departments[0]?.id ?? ""
  );

  const activeDept = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) ?? departments[0] ?? null,
    [departments, selectedDeptId]
  );

  const [members, setMembers] = useState<DepartmentMemberItem[]>([]);
  const [eligibleUsers, setEligibleUsers] = useState<EligibleUserItem[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [addingUserId, setAddingUserId] = useState<string | null>(null);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState("");
  const [selectedRole, setSelectedRole] = useState<"coordinator" | "staff">(
    "coordinator"
  );
  const [isRosterOpen, setIsRosterOpen] = useState(false);
  const loadSeqRef = useRef(0);

  const loadTeam = useCallback(async (deptId: string) => {
    if (!deptId) return;
    const seq = ++loadSeqRef.current;
    setLoadingTeam(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/departments/${deptId}/members`);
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
        err instanceof Error ? err.message : "Failed to load department team"
      );
    } finally {
      if (seq === loadSeqRef.current) {
        setLoadingTeam(false);
      }
    }
  }, []);

  useEffect(() => {
    if (activeDept?.id) {
      setUserSearch("");
      setSelectedRole("coordinator");
      setIsRosterOpen(false);
      void loadTeam(activeDept.id);
    }
  }, [activeDept?.id, loadTeam]);

  useEffect(() => {
    if (!isRosterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsRosterOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isRosterOpen]);

  const memberUserIds = useMemo(
    () => new Set(members.map((m) => m.userId)),
    [members]
  );

  const activeDeptId = activeDept?.id ?? "";
  const activeDeptHodId = activeDept?.hod_user_id ?? "";

  const eligibleDeptUsers = useMemo(() => {
    return eligibleUsers.filter((u) => {
      if (activeDeptHodId && u.id === activeDeptHodId) return false;
      if (
        activeDeptId &&
        (!u.departmentId ||
          u.departmentId.toLowerCase() !== activeDeptId.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [eligibleUsers, activeDeptId, activeDeptHodId]);

  const availableUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return eligibleDeptUsers.filter((u) => {
      if (memberUserIds.has(u.id)) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.designation?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [eligibleDeptUsers, memberUserIds, userSearch]);

  const handleRoleToggle = async (member: DepartmentMemberItem) => {
    if (!activeDept) return;
    const nextRole = member.role === "staff" ? "coordinator" : "staff";
    setAddingUserId(member.userId);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/departments/${activeDept.id}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: member.userId,
            role: nextRole,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update team role");
      }
      await loadTeam(activeDept.id);
      onNotify(
        `Updated ${member.fullName} to ${
          nextRole === "staff" ? "Department Staff" : "Coordinator"
        }.`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to update team role"
      );
    } finally {
      setAddingUserId(null);
    }
  };

  const handleAddMember = async (user: EligibleUserItem) => {
    if (!activeDept) return;
    setAddingUserId(user.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/departments/${activeDept.id}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: user.id,
            role: selectedRole,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to add team member");
      }

      await loadTeam(activeDept.id);
      onNotify(`Added ${user.fullName} to ${activeDept.code} event team.`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to add team member"
      );
    } finally {
      setAddingUserId(null);
    }
  };

  const handleRemoveMember = async (member: DepartmentMemberItem) => {
    if (!activeDept) return;
    setRemovingUserId(member.userId);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/departments/${activeDept.id}/members?userId=${encodeURIComponent(
          member.userId
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to remove team member");
      }
      await loadTeam(activeDept.id);
      onNotify(`Removed ${member.fullName} from ${activeDept.code} event team.`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to remove team member"
      );
    } finally {
      setRemovingUserId(null);
    }
  };

  if (!activeDept) {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center gap-2">
          <h1 className="text-base font-bold text-zinc-900 tracking-tight">
            Department &amp; Team
          </h1>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
          <Building2 className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-zinc-800">
            No assigned department found
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Contact an administrator if your department assignment is missing.
          </p>
        </div>
      </div>
    );
  }

  const isPrimaryHod = currentUserId === activeDept.hod_user_id;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Department &amp; Team
          </h1>
          <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 font-mono text-[11px] font-bold shrink-0">
            {activeDept.code}
          </span>
          {departments.length > 1 && (
            <div className="w-48">
              <Select
                value={activeDept.id}
                onChange={setSelectedDeptId}
                options={departments.map((d) => ({
                  value: d.id,
                  label: `${d.code} · ${d.name}`,
                }))}
                size="sm"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadTeam(activeDept.id)}
          disabled={loadingTeam}
          className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 active:scale-[0.98]"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingTeam ? "animate-spin" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Edge-to-Edge Department Governance Header Strip */}
      <div className="border-b border-zinc-200/80 bg-zinc-50/50 px-4 py-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-semibold text-zinc-900 truncate">
              {activeDept.name}
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 ${
                activeDept.is_acting_hod_active
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              {activeDept.is_acting_hod_active ? (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  Acting HOD Active
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3 h-3" />
                  Primary HOD Active
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-zinc-500">
            <span>
              Primary HOD:{" "}
              <strong className="font-medium text-zinc-800">
                {activeDept.hod?.full_name || "Assigned HOD"}
              </strong>
            </span>
            <span>
              Leave Cover:{" "}
              <strong className="font-medium text-zinc-800">
                {activeDept.acting_hod?.full_name || "Not assigned"}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isPrimaryHod && activeDept.acting_hod_user_id ? (
            <button
              type="button"
              disabled={togglingDeptId === activeDept.id}
              onClick={() => onToggleActingHod(activeDept)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 active:scale-[0.98] ${
                activeDept.is_acting_hod_active
                  ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100"
                  : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {togglingDeptId === activeDept.id
                ? "Updating..."
                : activeDept.is_acting_hod_active
                ? "Resume Primary HOD"
                : "Enable Leave Cover"}
            </button>
          ) : activeDept.is_acting_hod_active ? (
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold inline-flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              Acting Cover Active
            </span>
          ) : null}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs"
        >
          {error}
        </div>
      )}

      {/* Full-Width Authorized Event Team */}
      <section className="flex-1 flex flex-col min-w-0">
        <div className="px-4 py-3 sm:px-6 border-b border-zinc-200/80 flex items-center justify-between gap-2.5 bg-white">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-zinc-500" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">
              Authorized Event Team
            </h3>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60">
              {members.length} {members.length === 1 ? "member" : "members"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsRosterOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Member</span>
            {availableUsers.length > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-white/15 text-[10px] tabular-nums">
                {availableUsers.length}
              </span>
            )}
          </button>
        </div>

        {loadingTeam ? (
          <div className="py-12 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : members.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-2.5">
            <Users className="w-8 h-8 text-zinc-300 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-zinc-800">
              No team members assigned yet
            </p>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
              Only the department HOD can propose events for {activeDept.code} until team members are added from the {activeDept.code} roster.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {members.map((member) => {
              const isRemoving = removingUserId === member.userId;
              return (
                <div
                  key={member.id}
                  className="px-4 py-3.5 sm:px-6 flex items-center justify-between gap-3 hover:bg-zinc-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      name={member.fullName}
                      email={member.email}
                      role={member.userRole}
                      avatarUrl={member.avatarUrl}
                      size={32}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-zinc-900 truncate">
                          {member.fullName}
                        </span>
                        <button
                          type="button"
                          disabled={addingUserId === member.userId || isRemoving}
                          onClick={() => handleRoleToggle(member)}
                          title="Click to switch between Coordinator and Department Staff"
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                            member.role === "staff"
                              ? "bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100"
                              : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                          }`}
                        >
                          {member.role === "staff"
                            ? "Department Staff"
                            : "Coordinator"}
                        </button>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 uppercase font-medium">
                          {member.userRole}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {member.email}
                        {member.designation ? ` · ${member.designation}` : ""}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isRemoving}
                    onClick={() => handleRemoveMember(member)}
                    aria-label={`Remove ${member.fullName}`}
                    title={`Remove ${member.fullName}`}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-500 hover:text-rose-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0 active:scale-[0.98]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {isRemoving ? "Removing..." : "Remove"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Slide-Over Roster Drawer */}
      <div
        aria-hidden={!isRosterOpen}
        className={`fixed inset-0 z-50 flex justify-end bg-zinc-950/30 backdrop-blur-[1px] transition-all duration-200 ease-out ${
          isRosterOpen
            ? "opacity-100 pointer-events-auto visible"
            : "opacity-0 pointer-events-none invisible"
        }`}
        onClick={() => setIsRosterOpen(false)}
      >
        <aside
          role="dialog"
          aria-modal={isRosterOpen}
          aria-label={`${activeDept.code} Roster`}
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-md h-full bg-white border-l border-zinc-200 shadow-2xl flex flex-col overflow-hidden transform transition-transform duration-250 ease-out ${
            isRosterOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
            <div className="px-4 py-3.5 sm:px-5 border-b border-zinc-200/80 flex items-center justify-between gap-2 bg-white shrink-0">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-zinc-900">
                  {activeDept.code} Roster
                </h3>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60">
                  {availableUsers.length} eligible
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsRosterOpen(false)}
                aria-label="Close roster drawer"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(availableUsers.length > 0 || Boolean(userSearch)) && (
              <div className="px-4 py-3 sm:px-5 border-b border-zinc-200/70 space-y-2.5 bg-zinc-50/50 shrink-0">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="hod-team-user-search"
                    name="hod-team-user-search"
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={`Search ${activeDept.code} staff & coordinators...`}
                    className="w-full h-8 pl-8 pr-7 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                  />
                  {userSearch && (
                    <button
                      type="button"
                      onClick={() => setUserSearch("")}
                      aria-label="Clear roster search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-zinc-500">
                    Assign as
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-200/70 border border-zinc-200">
                    <button
                      type="button"
                      onClick={() => setSelectedRole("coordinator")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedRole === "coordinator"
                          ? "bg-white text-zinc-900 shadow-2xs"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      Coordinator
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRole("staff")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedRole === "staff"
                          ? "bg-white text-zinc-900 shadow-2xs"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      Department Staff
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              {loadingTeam ? (
                <div className="py-12 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : availableUsers.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  {userSearch ? (
                    <p className="text-xs text-zinc-500 leading-relaxed">
                      No {activeDept.code} members match &ldquo;{userSearch}&rdquo;.
                    </p>
                  ) : eligibleDeptUsers.length > 0 ? (
                    <>
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-600 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <p className="text-xs font-semibold text-zinc-900">
                        Full {activeDept.code} roster authorized
                      </p>
                      <p className="text-[11px] text-zinc-500 max-w-xs mx-auto leading-relaxed">
                        All active {activeDept.code} staff &amp; coordinators are on the event team. Ask an administrator to assign new accounts to {activeDept.code} if needed.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="w-9 h-9 rounded-xl bg-zinc-100 border border-zinc-200/80 text-zinc-500 flex items-center justify-center mx-auto">
                        <Users className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <p className="text-xs font-semibold text-zinc-900">
                        No {activeDept.code} accounts available
                      </p>
                      <p className="text-[11px] text-zinc-500 max-w-xs mx-auto leading-relaxed">
                        No active staff or coordinators are currently assigned to {activeDept.code}. Ask an administrator to assign users to this department first.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 bg-white">
                  {availableUsers.map((user) => {
                    const isAdding = addingUserId === user.id;
                    return (
                      <div
                        key={user.id}
                        className="px-4 py-3 sm:px-5 flex items-center justify-between gap-3 hover:bg-zinc-50/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            name={user.fullName}
                            email={user.email}
                            role={user.role}
                            avatarUrl={user.avatarUrl}
                            size={32}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-zinc-900 truncate">
                                {user.fullName}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 uppercase font-medium">
                                {user.role}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                              {user.email}
                              {user.designation ? ` · ${user.designation}` : ""}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isAdding || addingUserId !== null}
                          onClick={() => handleAddMember(user)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap active:scale-[0.98]"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>{isAdding ? "Adding..." : "Add"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
          </div>
        </aside>
      </div>
    </div>
  );
}
