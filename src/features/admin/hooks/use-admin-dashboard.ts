"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  AdminCommunityRow,
  AdminUserRow,
  CampusEvent,
  CollegeSettings,
  Department,
  Venue,
} from "@/types/database";
import type {
  AdminDeleteTarget,
  AdminTab,
  DepartmentFormData,
  EditCommunityData,
  EditUserData,
  EditVenueData,
  NewCommunityData,
  NewUserData,
  NewVenueData,
} from "../components";
import { adminApi } from "@/features/admin/api";
import { venuesApi } from "@/features/venues/api";
import { useAuth } from "@/context/auth-context";
import {
  type AdminEventSummary,
  type AdminSystemSummary,
} from "../utils/event-archive";

const VALID_TABS: AdminTab[] = [
  "overview",
  "departments",
  "communities",
  "users",
  "venues",
  "settings",
  "all-events",
  "archive",
];

function isValidAdminTab(tab: string | null): tab is AdminTab {
  return tab !== null && VALID_TABS.includes(tab as AdminTab);
}

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item];
}

export interface AdminNotice {
  message: string;
  type: "success" | "error";
}

export function useAdminDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, logout } = useAuth();

  const tabFromUrl = searchParams.get("tab");
  const isArchiveAlias = tabFromUrl === "archive";
  const activeTab: AdminTab = isArchiveAlias
    ? "all-events"
    : isValidAdminTab(tabFromUrl)
      ? tabFromUrl
      : "overview";
  const initialEventsScope: "active" | "archive" = isArchiveAlias
    ? "archive"
    : "active";
  const statusParam = searchParams.get("status");
  const initialEventsStatusFilter: "all" | "published" | "pending" | "rejected" =
    statusParam === "published" ||
    statusParam === "pending" ||
    statusParam === "rejected"
      ? statusParam
      : "all";
  const selectedDepartmentId =
    activeTab === "departments" ? searchParams.get("dept") : null;
  const selectedCommunityId =
    activeTab === "communities" ? searchParams.get("community") : null;

  const [systemSummary, setSystemSummary] =
    useState<AdminSystemSummary | null>(null);
  const [eventSummary, setEventSummary] = useState<AdminEventSummary | null>(
    null,
  );
  const [lastDeletedEvent, setLastDeletedEvent] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [pickerUsers, setPickerUsers] = useState<AdminUserRow[]>([]);
  const [usersPage, setUsersPage] = useState<{
    nextCursor: string | null;
    hasMore: boolean;
    isLoadingMore: boolean;
  }>({ nextCursor: null, hasMore: false, isLoadingMore: false });
  const [venues, setVenues] = useState<Venue[]>([]);
  const [communities, setCommunities] = useState<AdminCommunityRow[]>([]);
  const [pickerCommunities, setPickerCommunities] = useState<
    AdminCommunityRow[]
  >([]);
  const [communitiesPage, setCommunitiesPage] = useState<{
    nextCursor: string | null;
    hasMore: boolean;
    isLoadingMore: boolean;
  }>({ nextCursor: null, hasMore: false, isLoadingMore: false });
  const [departments, setDepartments] = useState<Department[]>([]);
  const [pickerDepartments, setPickerDepartments] = useState<Department[]>([]);
  const [departmentsPage, setDepartmentsPage] = useState<{
    nextCursor: string | null;
    hasMore: boolean;
    isLoadingMore: boolean;
  }>({ nextCursor: null, hasMore: false, isLoadingMore: false });
  const [settings, setSettings] = useState<CollegeSettings | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [notice, setNotice] = useState<AdminNotice | null>(null);

  // Modals & selected entities
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);

  const [showAddVenueModal, setShowAddVenueModal] = useState(false);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);

  const [showAddCommunityModal, setShowAddCommunityModal] = useState(false);
  const [editingCommunity, setEditingCommunity] =
    useState<AdminCommunityRow | null>(null);

  const [showDepartmentModal, setShowDepartmentModal] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(
    null,
  );

  const [deleteTarget, setDeleteTarget] = useState<AdminDeleteTarget | null>(
    null,
  );
  const [previewEvent, setPreviewEvent] = useState<CampusEvent | null>(null);
  const [nowTimestamp, setNowTimestamp] = useState<number>(0);

  useEffect(() => {
    setNowTimestamp(Date.now());
  }, []);

  const showNotice = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setNotice({ message, type });
    },
    [],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const refreshGenerationRef = useRef(0);
  const loadedSectionsRef = useRef({
    users: false,
    venues: false,
    communities: false,
    departments: false,
    settings: false,
  });
  const loadedPickersRef = useRef({
    users: false,
    communities: false,
    departments: false,
  });
  const inflightPickersRef = useRef<Record<string, boolean>>({});
  const inflightSectionsRef = useRef<Record<string, boolean>>({});
  const usersQueryRef = useRef<{ search: string; role: string }>({
    search: "",
    role: "all",
  });
  const communitiesQueryRef = useRef<{
    search: string;
    scope: "all" | "internal" | "external";
  }>({ search: "", scope: "all" });
  const departmentsQueryRef = useRef<{ search: string }>({ search: "" });
  const listRequestIdsRef = useRef({
    users: 0,
    communities: 0,
    departments: 0,
  });
  const loadMoreIdsRef = useRef({
    users: 0,
    communities: 0,
    departments: 0,
  });
  const sectionEpochsRef = useRef({
    events: 0,
    users: 0,
    venues: 0,
    communities: 0,
    departments: 0,
    settings: 0,
  });

  const ensurePickerLoaded = useCallback(
    async (key: keyof typeof loadedPickersRef.current): Promise<void> => {
      if (!user || !user.isAdmin) return;
      if (loadedPickersRef.current[key] || inflightPickersRef.current[key]) {
        return;
      }
      inflightPickersRef.current[key] = true;
      const startEpoch = sectionEpochsRef.current[key];
      try {
        if (key === "users") {
          const v = await adminApi.getUsers();
          if (sectionEpochsRef.current.users === startEpoch) {
            setPickerUsers(v.users || []);
            loadedPickersRef.current.users = true;
          }
        } else if (key === "communities") {
          const v = await adminApi.getCommunities();
          if (sectionEpochsRef.current.communities === startEpoch) {
            setPickerCommunities(v.communities || []);
            loadedPickersRef.current.communities = true;
          }
        } else if (key === "departments") {
          const v = await adminApi.getDepartments();
          if (sectionEpochsRef.current.departments === startEpoch) {
            setPickerDepartments(v.departments || []);
            loadedPickersRef.current.departments = true;
          }
        }
      } catch {
        // Leave unloaded so next modal open or tab visit can retry
      } finally {
        inflightPickersRef.current[key] = false;
      }
    },
    [user],
  );

  const ensureSectionLoaded = useCallback(
    async (
      key: keyof typeof loadedSectionsRef.current,
    ): Promise<void> => {
      if (!user || !user.isAdmin) return;
      if (loadedSectionsRef.current[key] || inflightSectionsRef.current[key]) {
        return;
      }
      inflightSectionsRef.current[key] = true;
      const startEpoch = sectionEpochsRef.current[key];
      const reqId =
        key === "users" || key === "communities" || key === "departments"
          ? ++listRequestIdsRef.current[key]
          : 0;
      try {
        if (key === "users") {
          const v = await adminApi.getUsers({ limit: 20 });
          if (
            sectionEpochsRef.current.users === startEpoch &&
            listRequestIdsRef.current.users === reqId
          ) {
            setUsers(v.users || []);
            setUsersPage({
              nextCursor: v.nextCursor || null,
              hasMore: Boolean(v.hasMore),
              isLoadingMore: false,
            });
            loadedSectionsRef.current.users = true;
          }
        } else if (key === "venues") {
          const v = await venuesApi.getAdminVenues();
          if (sectionEpochsRef.current.venues === startEpoch) {
            setVenues(v.venues || []);
            loadedSectionsRef.current.venues = true;
          }
        } else if (key === "communities") {
          const v = await adminApi.getCommunities({ limit: 20 });
          if (
            sectionEpochsRef.current.communities === startEpoch &&
            listRequestIdsRef.current.communities === reqId
          ) {
            setCommunities(v.communities || []);
            setCommunitiesPage({
              nextCursor: v.nextCursor || null,
              hasMore: Boolean(v.hasMore),
              isLoadingMore: false,
            });
            loadedSectionsRef.current.communities = true;
          }
        } else if (key === "departments") {
          const v = await adminApi.getDepartments({ limit: 20 });
          if (
            sectionEpochsRef.current.departments === startEpoch &&
            listRequestIdsRef.current.departments === reqId
          ) {
            setDepartments(v.departments || []);
            setDepartmentsPage({
              nextCursor: v.nextCursor || null,
              hasMore: Boolean(v.hasMore),
              isLoadingMore: false,
            });
            loadedSectionsRef.current.departments = true;
          }
        } else if (key === "settings") {
          const v = await adminApi.getSettings();
          if (sectionEpochsRef.current.settings === startEpoch) {
            setSettings(v.settings || null);
            loadedSectionsRef.current.settings = true;
          }
        }
      } catch {
        // Leave unloaded so user can retry on next tab visit or refresh
      } finally {
        inflightSectionsRef.current[key] = false;
      }
    },
    [user],
  );

  useEffect(() => {
    if (!user || !user.isAdmin) return;
    if (activeTab === "departments") {
      void ensureSectionLoaded("departments");
      void ensurePickerLoaded("users");
    } else if (activeTab === "communities") {
      void ensureSectionLoaded("communities");
      void ensurePickerLoaded("users");
    } else if (activeTab === "users") {
      void ensureSectionLoaded("users");
      void ensurePickerLoaded("departments");
      void ensurePickerLoaded("communities");
    } else if (activeTab === "venues") {
      void ensureSectionLoaded("venues");
    } else if (activeTab === "settings") {
      void ensureSectionLoaded("settings");
    }
  }, [activeTab, user, ensureSectionLoaded, ensurePickerLoaded]);

  useEffect(() => {
    if (!user || !user.isAdmin) return;
    if (showAddCommunityModal || showDepartmentModal) {
      void ensurePickerLoaded("users");
    }
    if (showAddUserModal || editingUser) {
      void ensurePickerLoaded("departments");
      void ensurePickerLoaded("communities");
    }
  }, [
    user,
    showAddCommunityModal,
    showDepartmentModal,
    showAddUserModal,
    editingUser,
    ensurePickerLoaded,
  ]);

  const loadData = useCallback(
    async (silent = false): Promise<"ok" | "partial" | "superseded"> => {
      if (!user || !user.isAdmin) return "partial";
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      const myGen = ++refreshGenerationRef.current;
      const startEpochs = { ...sectionEpochsRef.current };
      loadedPickersRef.current = {
        users: false,
        communities: false,
        departments: false,
      };
      setNowTimestamp(Date.now());

      const currentTab = activeTabRef.current;
      const shouldFetchUsers =
        loadedSectionsRef.current.users ||
        currentTab === "users" ||
        currentTab === "departments" ||
        currentTab === "communities";
      const shouldFetchVenues =
        loadedSectionsRef.current.venues || currentTab === "venues";
      const shouldFetchComms =
        loadedSectionsRef.current.communities || currentTab === "communities";
      const shouldFetchDepts =
        loadedSectionsRef.current.departments ||
        currentTab === "departments" ||
        currentTab === "users";
      const shouldFetchSettings =
        loadedSectionsRef.current.settings || currentTab === "settings";

      try {
        const [
          summaryResult,
          usersResult,
          venuesResult,
          commsResult,
          deptsResult,
          settingsResult,
        ] = await Promise.allSettled([
          adminApi.getSummary(),
          shouldFetchUsers
            ? adminApi.getUsers({
                limit: 20,
                search: usersQueryRef.current.search || undefined,
                role:
                  usersQueryRef.current.role !== "all"
                    ? usersQueryRef.current.role
                    : undefined,
              })
            : Promise.resolve(null),
          shouldFetchVenues ? venuesApi.getAdminVenues() : Promise.resolve(null),
          shouldFetchComms
            ? adminApi.getCommunities({
                limit: 20,
                search: communitiesQueryRef.current.search || undefined,
                scope:
                  communitiesQueryRef.current.scope !== "all"
                    ? communitiesQueryRef.current.scope
                    : undefined,
              })
            : Promise.resolve(null),
          shouldFetchDepts
            ? adminApi.getDepartments({
                limit: 20,
                search: departmentsQueryRef.current.search || undefined,
              })
            : Promise.resolve(null),
          shouldFetchSettings ? adminApi.getSettings() : Promise.resolve(null),
        ]);

        if (refreshGenerationRef.current !== myGen) {
          return "superseded";
        }

        setNowTimestamp(Date.now());
        const failedSections: string[] = [];
        const invalidatedRetry: Array<Promise<void>> = [];

        const applyOrRetry = <T,>(
          key: keyof typeof sectionEpochsRef.current,
          label: string,
          result: PromiseSettledResult<T>,
          apply: (val: T) => void,
          refetch: () => Promise<T>,
        ) => {
          if (result.status !== "fulfilled") {
            failedSections.push(label);
            return;
          }
          if (sectionEpochsRef.current[key] === startEpochs[key]) {
            apply(result.value);
          } else {
            const retryEpoch = sectionEpochsRef.current[key];
            invalidatedRetry.push(
              refetch()
                .then((fresh) => {
                  if (
                    refreshGenerationRef.current === myGen &&
                    sectionEpochsRef.current[key] === retryEpoch
                  ) {
                    apply(fresh);
                  }
                })
                .catch(() => {
                  failedSections.push(label);
                }),
            );
          }
        };

        if (summaryResult.status !== "fulfilled") {
          if (sectionEpochsRef.current.events === startEpochs.events) {
            setEventSummary(null);
          }
          failedSections.push("system summary");
        } else {
          applyOrRetry(
            "events",
            "system summary",
            summaryResult,
            (v) => {
              setSystemSummary(v);
              setEventSummary(v.events);
            },
            () => adminApi.getSummary(),
          );
        }
        if (shouldFetchUsers) {
          const usersQuery = { ...usersQueryRef.current };
          const usersReqId = listRequestIdsRef.current.users;
          applyOrRetry(
            "users",
            "users",
            usersResult,
            (v) => {
              if (!v || listRequestIdsRef.current.users !== usersReqId) return;
              setUsers(v.users || []);
              setUsersPage({
                nextCursor: v.nextCursor || null,
                hasMore: Boolean(v.hasMore),
                isLoadingMore: false,
              });
              loadedSectionsRef.current.users = true;
            },
            () =>
              adminApi.getUsers({
                limit: 20,
                search: usersQuery.search || undefined,
                role: usersQuery.role !== "all" ? usersQuery.role : undefined,
              }),
          );
        }
        if (shouldFetchVenues) {
          applyOrRetry(
            "venues",
            "venues",
            venuesResult,
            (v) => {
              if (!v) return;
              setVenues(v.venues || []);
              loadedSectionsRef.current.venues = true;
            },
            () => venuesApi.getAdminVenues(),
          );
        }
        if (shouldFetchComms) {
          const commsQuery = { ...communitiesQueryRef.current };
          const commsReqId = listRequestIdsRef.current.communities;
          applyOrRetry(
            "communities",
            "communities",
            commsResult,
            (v) => {
              if (!v || listRequestIdsRef.current.communities !== commsReqId) return;
              setCommunities(v.communities || []);
              setCommunitiesPage({
                nextCursor: v.nextCursor || null,
                hasMore: Boolean(v.hasMore),
                isLoadingMore: false,
              });
              loadedSectionsRef.current.communities = true;
            },
            () =>
              adminApi.getCommunities({
                limit: 20,
                search: commsQuery.search || undefined,
                scope: commsQuery.scope !== "all" ? commsQuery.scope : undefined,
              }),
          );
        }
        if (shouldFetchDepts) {
          const deptsQuery = { ...departmentsQueryRef.current };
          const deptsReqId = listRequestIdsRef.current.departments;
          applyOrRetry(
            "departments",
            "departments",
            deptsResult,
            (v) => {
              if (!v || listRequestIdsRef.current.departments !== deptsReqId) return;
              setDepartments(v.departments || []);
              setDepartmentsPage({
                nextCursor: v.nextCursor || null,
                hasMore: Boolean(v.hasMore),
                isLoadingMore: false,
              });
              loadedSectionsRef.current.departments = true;
            },
            () =>
              adminApi.getDepartments({
                limit: 20,
                search: deptsQuery.search || undefined,
              }),
          );
        }
        if (shouldFetchSettings) {
          applyOrRetry(
            "settings",
            "settings",
            settingsResult,
            (v) => {
              if (!v) return;
              setSettings(v.settings || null);
              loadedSectionsRef.current.settings = true;
            },
            () => adminApi.getSettings(),
          );
        }

        if (invalidatedRetry.length > 0) {
          await Promise.all(invalidatedRetry);
          if (refreshGenerationRef.current !== myGen) {
            return "superseded";
          }
        }

        if (failedSections.length > 0) {
          showNotice(
            `Failed to load ${failedSections.join(", ")}. Click Refresh to retry.`,
            "error",
          );
          return "partial";
        }
        return "ok";
      } catch (err) {
        if (refreshGenerationRef.current === myGen) {
          const msg =
            err instanceof Error ? err.message : "Failed to load console data";
          showNotice(msg, "error");
          return "partial";
        }
        return "superseded";
      } finally {
        if (refreshGenerationRef.current === myGen) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [user, showNotice],
  );

  useEffect(() => {
    if (!authLoading && user && !user.isAdmin) {
      const fallback =
        user.isPrincipal || user.isVicePrincipal
          ? "/principal"
          : user.isHod || user.isFic || user.isStaff || user.isLead
            ? "/lead"
            : "/";
      router.replace(fallback);
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!authLoading && user?.isAdmin) {
      loadData();
    }
  }, [authLoading, user, loadData]);

  const handleTabChange = useCallback(
    (tab: AdminTab, options?: { status?: "all" | "published" | "pending" | "rejected" }) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", tab);
      params.delete("dept");
      params.delete("community");
      if (options?.status && options.status !== "all") {
        params.set("status", options.status);
      } else {
        params.delete("status");
      }
      router.push(`/admin?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const handleSelectDepartment = useCallback(
    (departmentId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "departments");
      if (departmentId) {
        params.set("dept", departmentId);
      } else {
        params.delete("dept");
      }
      router.push(`/admin?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const handleSelectCommunity = useCallback(
    (communityId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "communities");
      if (communityId) {
        params.set("community", communityId);
      } else {
        params.delete("community");
      }
      router.push(`/admin?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  // Settings Handlers
  const handleSaveSettings = useCallback(
    async (data: {
      collegeName: string;
      shortCode: string;
      letterheadSubtitle: string;
      logoUrl: string;
      academicYearStartMonth: number;
      timezone: string;
      allowSundays: boolean;
      campusOpenTime: string | null;
      campusCloseTime: string | null;
    }) => {
      setIsSavingSettings(true);
      try {
        const res = await adminApi.updateSettings({
          collegeName: data.collegeName,
          shortCode: data.shortCode,
          letterheadSubtitle: data.letterheadSubtitle || null,
          logoUrl: data.logoUrl || "",
          academicYearStartMonth: data.academicYearStartMonth,
          timezone: data.timezone,
          allowSundays: data.allowSundays,
          campusOpenTime: data.campusOpenTime || null,
          campusCloseTime: data.campusCloseTime || null,
        });
        sectionEpochsRef.current.settings += 1;
        setSettings(res.settings);
        showNotice("College settings updated.");
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to update settings",
          "error",
        );
      } finally {
        setIsSavingSettings(false);
      }
    },
    [showNotice],
  );

  // Department Handlers
  const handleOpenCreateDepartment = useCallback(() => {
    setEditingDepartment(null);
    setShowDepartmentModal(true);
  }, []);

  const handleOpenEditDepartment = useCallback((dept: Department) => {
    setEditingDepartment(dept);
    setShowDepartmentModal(true);
  }, []);

  const handleSaveDepartment = useCallback(
    async (data: DepartmentFormData, existingId?: string) => {
      setIsSubmittingModal(true);
      try {
        if (existingId) {
          const res = await adminApi.updateDepartment(existingId, {
            name: data.name,
            code: data.code,
            hodUserId: data.hodUserId,
            actingHodUserId: data.actingHodUserId,
            isActingHodActive: data.isActingHodActive,
            isActive: data.isActive,
          });
          sectionEpochsRef.current.departments += 1;
          setDepartments((prev) =>
            prev.map((d) => (d.id === existingId ? res.department : d)),
          );
          showNotice(`Department ${res.department.code} updated.`);
        } else {
          const res = await adminApi.createDepartment({
            name: data.name,
            code: data.code,
            hodUserId: data.hodUserId,
            actingHodUserId: data.actingHodUserId,
            isActive: data.isActive,
          });
          sectionEpochsRef.current.departments += 1;
          setDepartments((prev) =>
            upsertById(prev, res.department).sort((a, b) =>
              a.code.localeCompare(b.code),
            ),
          );
          showNotice(`Department ${res.department.code} created.`);
        }
        setShowDepartmentModal(false);
        setEditingDepartment(null);
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [showNotice],
  );

  const handleToggleActingHod = useCallback(
    async (dept: Department) => {
      const nextActive = !dept.is_acting_hod_active;
      setActionInProgress(dept.id);
      try {
        const res = await adminApi.updateDepartment(dept.id, {
          isActingHodActive: nextActive,
        });
        sectionEpochsRef.current.departments += 1;
        setDepartments((prev) =>
          prev.map((d) => (d.id === dept.id ? res.department : d)),
        );
        showNotice(
          nextActive
            ? `Acting HOD activated for ${dept.code}.`
            : `Substantive HOD restored for ${dept.code}.`,
        );
      } catch (err) {
        showNotice(
          err instanceof Error
            ? err.message
            : "Failed to toggle Acting HOD mode",
          "error",
        );
      } finally {
        setActionInProgress(null);
      }
    },
    [showNotice],
  );

  // User Handlers
  const handleCreateUser = useCallback(
    async (data: NewUserData): Promise<AdminUserRow> => {
      setIsSubmittingModal(true);
      try {
        const res = await adminApi.createUser({
          fullName: data.fullName,
          email: data.email,
          password: data.password,
          role: data.role,
          designation: data.designation || null,
          departmentId: data.departmentId || null,
          communityAssignments: data.communityAssignments,
        });
        sectionEpochsRef.current.users += 1;
        setUsers((prev) => upsertById(prev, res.user));
        const refreshed = await loadData(true);
        setShowAddUserModal(false);
        if (refreshed !== "superseded") {
          showNotice(
            refreshed === "ok"
              ? `Provisioned account for ${data.fullName}.`
              : `Provisioned account for ${data.fullName}, but directory refresh failed. Click Refresh to sync.`,
            refreshed === "ok" ? "success" : "error",
          );
        }
        return res.user;
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to create user",
          "error",
        );
        throw err;
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [loadData, showNotice],
  );

  const handleUpdateUser = useCallback(
    async (id: string, data: EditUserData) => {
      setIsSubmittingModal(true);
      try {
        await adminApi.updateUser(id, {
          fullName: data.fullName,
          role: data.role,
          designation: data.designation || null,
          departmentId: data.departmentId || null,
          communityAssignments: data.communityAssignments,
          isActive: data.isActive,
        });
        const refreshed = await loadData(true);
        setEditingUser(null);
        if (refreshed !== "superseded") {
          showNotice(
            refreshed === "ok"
              ? `Updated profile for ${data.fullName}.`
              : `Updated profile for ${data.fullName}, but directory refresh failed. Click Refresh to sync.`,
            refreshed === "ok" ? "success" : "error",
          );
        }
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to update user",
          "error",
        );
        throw err;
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [loadData, showNotice],
  );

  // Community Handlers
  const handleCreateCommunity = useCallback(
    async (data: NewCommunityData) => {
      setIsSubmittingModal(true);
      try {
        await adminApi.createCommunity({
          name: data.name,
          code: data.code || undefined,
          slug: data.slug || undefined,
          scope: data.scope,
          category: data.category,
          description: data.description || null,
          logoUrl: data.logoUrl || null,
          website: data.website || null,
          instagram: data.instagram || null,
          leadUserId: data.leadUserId || null,
          ficUserIds: data.ficUserIds,
        });
        const refreshed = await loadData(true);
        setShowAddCommunityModal(false);
        if (refreshed !== "superseded") {
          showNotice(
            refreshed === "ok"
              ? `Registered community "${data.name}".`
              : `Registered community "${data.name}", but directory refresh failed. Click Refresh to sync.`,
            refreshed === "ok" ? "success" : "error",
          );
        }
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to create community",
          "error",
        );
        throw err;
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [loadData, showNotice],
  );

  const handleUpdateCommunity = useCallback(
    async (id: string, data: EditCommunityData) => {
      setIsSubmittingModal(true);
      try {
        await adminApi.updateCommunity(id, {
          name: data.name,
          code: data.code,
          slug: data.slug,
          scope: data.scope,
          category: data.category,
          description: data.description || null,
          logoUrl: data.logoUrl || null,
          website: data.website || null,
          instagram: data.instagram || null,
          leadUserId: data.leadUserId || null,
          ficUserIds: data.ficUserIds,
        });
        const refreshed = await loadData(true);
        setEditingCommunity(null);
        if (refreshed !== "superseded") {
          showNotice(
            refreshed === "ok"
              ? `Updated community "${data.name}".`
              : `Updated community "${data.name}", but directory refresh failed. Click Refresh to sync.`,
            refreshed === "ok" ? "success" : "error",
          );
        }
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to update community",
          "error",
        );
        throw err;
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [loadData, showNotice],
  );

  // Venue Handlers
  const handleCreateVenue = useCallback(
    async (data: NewVenueData) => {
      setIsSubmittingModal(true);
      try {
        const res = await venuesApi.createVenue({
          name: data.name,
          building: data.building || "Campus",
          capacity: parseInt(data.capacity, 10) || 100,
          address: data.address || undefined,
          notes: data.notes || undefined,
        });
        sectionEpochsRef.current.venues += 1;
        setVenues((prev) => upsertById(prev, res.venue));
        setShowAddVenueModal(false);
        showNotice(`Added facility "${res.venue.name}".`);
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to create facility",
          "error",
        );
        throw err;
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [showNotice],
  );

  const handleUpdateVenue = useCallback(
    async (venueId: string, data: EditVenueData) => {
      setIsSubmittingModal(true);
      try {
        const res = await venuesApi.updateVenue(venueId, {
          name: data.name,
          building: data.building,
          capacity: data.capacity,
          address: data.address || null,
          notes: data.notes || null,
          is_active: data.is_active,
        });
        sectionEpochsRef.current.venues += 1;
        setVenues((prev) =>
          prev.map((v) => (v.id === venueId ? res.venue : v)),
        );
        setEditingVenue(null);
        showNotice(`Updated facility "${res.venue.name}".`);
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to update facility",
          "error",
        );
        throw err;
      } finally {
        setIsSubmittingModal(false);
      }
    },
    [showNotice],
  );

  const handleToggleVenueActive = useCallback(
    async (venue: Venue) => {
      setActionInProgress(venue.id);
      try {
        const res = await venuesApi.updateVenue(venue.id, {
          is_active: !venue.is_active,
        });
        sectionEpochsRef.current.venues += 1;
        setVenues((prev) =>
          prev.map((v) => (v.id === venue.id ? res.venue : v)),
        );
        showNotice(
          res.venue.is_active
            ? `"${venue.name}" marked active.`
            : `"${venue.name}" placed in maintenance.`,
        );
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : "Failed to toggle venue status",
          "error",
        );
      } finally {
        setActionInProgress(null);
      }
    },
    [showNotice],
  );

  // Delete Requests & Execution
  const requestDeleteEvent = useCallback((event: CampusEvent) => {
    setDeleteTarget({
      type: "event",
      id: event.id,
      title: event.title || "Campus Event",
      subtitle:
        event.community?.name || event.department?.code || undefined,
    });
  }, []);

  const requestDeleteUser = useCallback((targetUser: AdminUserRow) => {
    setDeleteTarget({
      type: "user",
      id: targetUser.id,
      title: targetUser.full_name,
      subtitle: targetUser.email,
    });
  }, []);

  const requestDeleteVenue = useCallback((venue: Venue) => {
    setDeleteTarget({
      type: "venue",
      id: venue.id,
      title: venue.name,
      subtitle: venue.building,
    });
  }, []);

  const requestDeleteCommunity = useCallback((comm: AdminCommunityRow) => {
    setDeleteTarget({
      type: "community",
      id: comm.id,
      title: comm.name,
      subtitle: `${comm.code} • ${comm.scope}`,
    });
  }, []);

  const requestDeleteDepartment = useCallback((dept: Department) => {
    setDeleteTarget({
      type: "department",
      id: dept.id,
      title: `${dept.code} — ${dept.name}`,
      subtitle: dept.hod?.full_name ? `HOD: ${dept.hod.full_name}` : undefined,
    });
  }, []);

  const handleConfirmDelete = useCallback(async (): Promise<boolean> => {
    if (!deleteTarget) return false;
    setActionInProgress(deleteTarget.id);
    try {
      if (deleteTarget.type === "event") {
        const deletedId = deleteTarget.id;
        await adminApi.deleteEvent(deletedId);
        const deleteEpoch = ++sectionEpochsRef.current.events;
        setLastDeletedEvent({ id: deletedId, seq: deleteEpoch });
        void adminApi
          .getEventSummary()
          .then((freshSummary) => {
            if (sectionEpochsRef.current.events === deleteEpoch) {
              setEventSummary(freshSummary);
            }
          })
          .catch(() => {
            // Keep previous summary rather than flashing counts to zero
          });
        showNotice("Event deleted permanently.");
      } else if (deleteTarget.type === "user") {
        await adminApi.deleteUser(deleteTarget.id);
        sectionEpochsRef.current.users += 1;
        setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
        showNotice("User account removed.");
      } else if (deleteTarget.type === "venue") {
        await venuesApi.deleteVenue(deleteTarget.id);
        sectionEpochsRef.current.venues += 1;
        setVenues((prev) => prev.filter((v) => v.id !== deleteTarget.id));
        showNotice("Facility removed.");
      } else if (deleteTarget.type === "community") {
        await adminApi.deleteCommunity(deleteTarget.id);
        sectionEpochsRef.current.communities += 1;
        setCommunities((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        showNotice("Community removed.");
      } else if (deleteTarget.type === "department") {
        await adminApi.deleteDepartment(deleteTarget.id);
        sectionEpochsRef.current.departments += 1;
        setDepartments((prev) => prev.filter((d) => d.id !== deleteTarget.id));
        showNotice("Department removed.");
      }
      setDeleteTarget(null);
      return true;
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Delete failed", "error");
      return false;
    } finally {
      setActionInProgress(null);
    }
  }, [deleteTarget, showNotice]);

  const publishedCount = useMemo(
    () =>
      eventSummary
        ? Math.max(0, eventSummary.total - eventSummary.archived)
        : 0,
    [eventSummary],
  );

  const activePublishedCount = useMemo(
    () => (eventSummary ? eventSummary.activePublished : 0),
    [eventSummary],
  );

  const archivedCount = useMemo(
    () => (eventSummary ? eventSummary.archived : 0),
    [eventSummary],
  );

  const hydratedUsers = useMemo(() => {
    const deptById = new Map(departments.map((d) => [d.id, d]));
    return users.map((u) => {
      if (!u.department_id) {
        return { ...u, department_code: null, department_name: null };
      }
      const dept = deptById.get(u.department_id);
      if (!dept) return u;
      return {
        ...u,
        department_code: dept.code,
        department_name: dept.name,
      };
    });
  }, [users, departments]);

  const eligibleUsers = useMemo(() => {
    const source = pickerUsers.length > 0 ? pickerUsers : hydratedUsers;
    return source.filter((u) => u.is_active !== false);
  }, [pickerUsers, hydratedUsers]);

  const updateUsersQuery = useCallback(
    async (query: { search: string; role: string }) => {
      usersQueryRef.current = query;
      const reqId = ++listRequestIdsRef.current.users;
      const startEpoch = sectionEpochsRef.current.users;
      try {
        const v = await adminApi.getUsers({
          limit: 20,
          search: query.search || undefined,
          role: query.role !== "all" ? query.role : undefined,
        });
        if (
          listRequestIdsRef.current.users !== reqId ||
          sectionEpochsRef.current.users !== startEpoch
        ) {
          return;
        }
        setUsers(v.users || []);
        setUsersPage({
          nextCursor: v.nextCursor || null,
          hasMore: Boolean(v.hasMore),
          isLoadingMore: false,
        });
        loadedSectionsRef.current.users = true;
      } catch {
        if (listRequestIdsRef.current.users === reqId) {
          showNotice("Failed to filter users", "error");
        }
      }
    },
    [showNotice],
  );

  const updateCommunitiesQuery = useCallback(
    async (query: {
      search: string;
      scope: "all" | "internal" | "external";
    }) => {
      communitiesQueryRef.current = query;
      const reqId = ++listRequestIdsRef.current.communities;
      const startEpoch = sectionEpochsRef.current.communities;
      try {
        const v = await adminApi.getCommunities({
          limit: 20,
          search: query.search || undefined,
          scope: query.scope !== "all" ? query.scope : undefined,
        });
        if (
          listRequestIdsRef.current.communities !== reqId ||
          sectionEpochsRef.current.communities !== startEpoch
        ) {
          return;
        }
        setCommunities(v.communities || []);
        setCommunitiesPage({
          nextCursor: v.nextCursor || null,
          hasMore: Boolean(v.hasMore),
          isLoadingMore: false,
        });
        loadedSectionsRef.current.communities = true;
      } catch {
        if (listRequestIdsRef.current.communities === reqId) {
          showNotice("Failed to filter communities", "error");
        }
      }
    },
    [showNotice],
  );

  const updateDepartmentsQuery = useCallback(
    async (query: { search: string }) => {
      departmentsQueryRef.current = query;
      const reqId = ++listRequestIdsRef.current.departments;
      const startEpoch = sectionEpochsRef.current.departments;
      try {
        const v = await adminApi.getDepartments({
          limit: 20,
          search: query.search || undefined,
        });
        if (
          listRequestIdsRef.current.departments !== reqId ||
          sectionEpochsRef.current.departments !== startEpoch
        ) {
          return;
        }
        setDepartments(v.departments || []);
        setDepartmentsPage({
          nextCursor: v.nextCursor || null,
          hasMore: Boolean(v.hasMore),
          isLoadingMore: false,
        });
        loadedSectionsRef.current.departments = true;
      } catch {
        if (listRequestIdsRef.current.departments === reqId) {
          showNotice("Failed to filter departments", "error");
        }
      }
    },
    [showNotice],
  );

  const loadMoreUsers = useCallback(async () => {
    if (!usersPage.nextCursor || usersPage.isLoadingMore) return;
    const reqId = listRequestIdsRef.current.users;
    const loadMoreId = ++loadMoreIdsRef.current.users;
    const startEpoch = sectionEpochsRef.current.users;
    setUsersPage((prev) => ({ ...prev, isLoadingMore: true }));
    try {
      const v = await adminApi.getUsers({
        limit: 20,
        cursor: usersPage.nextCursor,
        search: usersQueryRef.current.search || undefined,
        role:
          usersQueryRef.current.role !== "all"
            ? usersQueryRef.current.role
            : undefined,
      });
      if (
        listRequestIdsRef.current.users !== reqId ||
        sectionEpochsRef.current.users !== startEpoch ||
        loadMoreIdsRef.current.users !== loadMoreId
      ) {
        if (loadMoreIdsRef.current.users === loadMoreId) {
          setUsersPage((prev) => ({ ...prev, isLoadingMore: false }));
        }
        return;
      }
      setUsers((prev) => {
        const seen = new Set(prev.map((u) => u.id));
        return [...prev, ...(v.users || []).filter((u) => !seen.has(u.id))];
      });
      setUsersPage({
        nextCursor: v.nextCursor || null,
        hasMore: Boolean(v.hasMore),
        isLoadingMore: false,
      });
    } catch {
      if (loadMoreIdsRef.current.users === loadMoreId) {
        if (
          listRequestIdsRef.current.users === reqId &&
          sectionEpochsRef.current.users === startEpoch
        ) {
          showNotice("Failed to load more users", "error");
        }
        setUsersPage((prev) => ({ ...prev, isLoadingMore: false }));
      }
    }
  }, [usersPage.nextCursor, usersPage.isLoadingMore, showNotice]);

  const loadMoreCommunities = useCallback(async () => {
    if (!communitiesPage.nextCursor || communitiesPage.isLoadingMore) return;
    const reqId = listRequestIdsRef.current.communities;
    const loadMoreId = ++loadMoreIdsRef.current.communities;
    const startEpoch = sectionEpochsRef.current.communities;
    setCommunitiesPage((prev) => ({ ...prev, isLoadingMore: true }));
    try {
      const v = await adminApi.getCommunities({
        limit: 20,
        cursor: communitiesPage.nextCursor,
        search: communitiesQueryRef.current.search || undefined,
        scope:
          communitiesQueryRef.current.scope !== "all"
            ? communitiesQueryRef.current.scope
            : undefined,
      });
      if (
        listRequestIdsRef.current.communities !== reqId ||
        sectionEpochsRef.current.communities !== startEpoch ||
        loadMoreIdsRef.current.communities !== loadMoreId
      ) {
        if (loadMoreIdsRef.current.communities === loadMoreId) {
          setCommunitiesPage((prev) => ({ ...prev, isLoadingMore: false }));
        }
        return;
      }
      setCommunities((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [
          ...prev,
          ...(v.communities || []).filter((c) => !seen.has(c.id)),
        ];
      });
      setCommunitiesPage({
        nextCursor: v.nextCursor || null,
        hasMore: Boolean(v.hasMore),
        isLoadingMore: false,
      });
    } catch {
      if (loadMoreIdsRef.current.communities === loadMoreId) {
        if (
          listRequestIdsRef.current.communities === reqId &&
          sectionEpochsRef.current.communities === startEpoch
        ) {
          showNotice("Failed to load more communities", "error");
        }
        setCommunitiesPage((prev) => ({ ...prev, isLoadingMore: false }));
      }
    }
  }, [communitiesPage.nextCursor, communitiesPage.isLoadingMore, showNotice]);

  const loadMoreDepartments = useCallback(async () => {
    if (!departmentsPage.nextCursor || departmentsPage.isLoadingMore) return;
    const reqId = listRequestIdsRef.current.departments;
    const loadMoreId = ++loadMoreIdsRef.current.departments;
    const startEpoch = sectionEpochsRef.current.departments;
    setDepartmentsPage((prev) => ({ ...prev, isLoadingMore: true }));
    try {
      const v = await adminApi.getDepartments({
        limit: 20,
        cursor: departmentsPage.nextCursor,
        search: departmentsQueryRef.current.search || undefined,
      });
      if (
        listRequestIdsRef.current.departments !== reqId ||
        sectionEpochsRef.current.departments !== startEpoch ||
        loadMoreIdsRef.current.departments !== loadMoreId
      ) {
        if (loadMoreIdsRef.current.departments === loadMoreId) {
          setDepartmentsPage((prev) => ({ ...prev, isLoadingMore: false }));
        }
        return;
      }
      setDepartments((prev) => {
        const seen = new Set(prev.map((d) => d.id));
        return [
          ...prev,
          ...(v.departments || []).filter((d) => !seen.has(d.id)),
        ];
      });
      setDepartmentsPage({
        nextCursor: v.nextCursor || null,
        hasMore: Boolean(v.hasMore),
        isLoadingMore: false,
      });
    } catch {
      if (loadMoreIdsRef.current.departments === loadMoreId) {
        if (
          listRequestIdsRef.current.departments === reqId &&
          sectionEpochsRef.current.departments === startEpoch
        ) {
          showNotice("Failed to load more departments", "error");
        }
        setDepartmentsPage((prev) => ({ ...prev, isLoadingMore: false }));
      }
    }
  }, [departmentsPage.nextCursor, departmentsPage.isLoadingMore, showNotice]);

  return {
    activeTab,
    initialEventsScope,
    initialEventsStatusFilter,
    selectedDepartmentId,
    selectedCommunityId,
    handleTabChange,
    handleSelectDepartment,
    handleSelectCommunity,
    users: hydratedUsers,
    venues,
    communities,
    departments,
    settings,
    isLoading,
    authLoading,
    isRefreshing,
    actionInProgress,
    isSubmittingModal,
    isSavingSettings,
    notice,
    setNotice,
    showAddUserModal,
    setShowAddUserModal,
    editingUser,
    setEditingUser,
    showAddVenueModal,
    setShowAddVenueModal,
    editingVenue,
    setEditingVenue,
    showAddCommunityModal,
    setShowAddCommunityModal,
    editingCommunity,
    setEditingCommunity,
    showDepartmentModal,
    setShowDepartmentModal,
    editingDepartment,
    setEditingDepartment,
    deleteTarget,
    setDeleteTarget,
    previewEvent,
    setPreviewEvent,
    publishedCount,
    activePublishedCount,
    archivedCount,
    systemSummary,
    eventSummary,
    lastDeletedEvent,
    ensureSectionLoaded,
    usersPage,
    communitiesPage,
    departmentsPage,
    loadMoreUsers,
    loadMoreCommunities,
    loadMoreDepartments,
    updateUsersQuery,
    updateCommunitiesQuery,
    updateDepartmentsQuery,
    pickerCommunities:
      pickerCommunities.length > 0 ? pickerCommunities : communities,
    pickerDepartments:
      pickerDepartments.length > 0 ? pickerDepartments : departments,
    nowTimestamp,
    eligibleUsers,
    loadData,
    handleSaveSettings,
    handleOpenCreateDepartment,
    handleOpenEditDepartment,
    handleSaveDepartment,
    handleToggleActingHod,
    handleCreateUser,
    handleUpdateUser,
    handleCreateCommunity,
    handleUpdateCommunity,
    handleCreateVenue,
    handleUpdateVenue,
    handleToggleVenueActive,
    requestDeleteEvent,
    requestDeleteUser,
    requestDeleteVenue,
    requestDeleteCommunity,
    requestDeleteDepartment,
    handleConfirmDelete,
    user,
    logout,
  };
}
