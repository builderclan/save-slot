"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronRight,
  ExternalLink,
  Globe,
  Building2,
  MapPin,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  AlertCircle,
  X,
} from "lucide-react";
import { adminApi } from "@/features/admin/api";
import { Select } from "@/components/ui/select";
import type {
  AdminCommunityRow,
  AdminUserRow,
  CommunityDetailResponse,
  CommunityScope,
  EventCategory,
} from "@/types/database";
import { AdminRefreshButton } from "./admin-refresh-button";

interface AdminCommunityDetailPanelProps {
  communityId: string;
  eligibleUsers?: AdminUserRow[];
  refreshTrigger?: number;
  actionInProgress?: string | null;
  onBack: () => void;
  onDeleteCommunityClick: (community: AdminCommunityRow) => void;
  onCommunityUpdated?: () => void;
  onNotice?: (notice: { message: string; type: "success" | "error" }) => void;
}

type CommunityDetailTab = "members" | "events" | "settings";

const CATEGORIES: EventCategory[] = [
  "Tech",
  "Career",
  "Arts",
  "Social",
  "Sports",
  "Academic",
  "Workshop",
];

const SCOPE_OPTIONS = [
  { value: "internal", label: "Internal Club (Campus)" },
  { value: "external", label: "External Chapter (IEEE / ACM)" },
];

const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c, label: c }));

const EVENT_STATUS_STYLES: Record<string, { label: string; className: string }> = {
  published: {
    label: "Published",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  pending_stage2: {
    label: "Pending FIC",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  pending_executive: {
    label: "Pending Executive",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  pending_report_verification: {
    label: "Pending Report",
    className: "bg-sky-50 text-sky-700 border-sky-200",
  },
  completed: {
    label: "Completed",
    className: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  draft: {
    label: "Draft",
    className: "bg-zinc-100 text-zinc-600 border-zinc-200",
  },
};

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatLocalizedDateTime(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return DATE_TIME_FORMATTER.format(date);
}

function getEventStatusBadge(status: string) {
  return (
    EVENT_STATUS_STYLES[status] ?? {
      label: status.replaceAll("_", " "),
      className: "bg-zinc-100 text-zinc-600 border-zinc-200",
    }
  );
}

function toSafeExternalUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function ScopeBadge({ scope }: { scope: CommunityScope }) {
  const isExternal = scope === "external";
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
        isExternal
          ? "bg-amber-50 text-amber-800 border-amber-200/80"
          : "bg-indigo-50 text-indigo-700 border-indigo-200/80"
      }`}
    >
      {isExternal ? (
        <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span>{isExternal ? "External Chapter" : "Internal Club"}</span>
    </span>
  );
}

export function AdminCommunityDetailPanel({
  communityId,
  eligibleUsers = [],
  refreshTrigger = 0,
  actionInProgress,
  onBack,
  onDeleteCommunityClick,
  onCommunityUpdated,
  onNotice,
}: AdminCommunityDetailPanelProps) {
  const [detail, setDetail] = useState<CommunityDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CommunityDetailTab>("members");
  const [memberFilter, setMemberFilter] = useState("");
  const [eventFilter, setEventFilter] = useState<"all" | "active">("all");

  // Inline Leadership state
  const [editingLead, setEditingLead] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [savingLead, setSavingLead] = useState(false);

  const [editingFics, setEditingFics] = useState(false);
  const [selectedFicIds, setSelectedFicIds] = useState<string[]>([]);
  const [savingFics, setSavingFics] = useState(false);

  // Inline Profile & Links form state
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [slug, setSlug] = useState("");
  const [scope, setScope] = useState<CommunityScope>("internal");
  const [category, setCategory] = useState<EventCategory>("Tech");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const requestIdRef = useRef(0);
  const loadedCommunityIdRef = useRef<string | null>(null);
  const activeCommunityIdRef = useRef(communityId);

  const leadOptions = useMemo(
    () => [
      { value: "", label: "Unassigned (No Lead)" },
      ...eligibleUsers
        .filter((u) => u.role === "lead")
        .map((u) => ({
          value: u.id,
          label: `${u.full_name} (${u.role.toUpperCase()})`,
        })),
    ],
    [eligibleUsers]
  );

  const facultyFicPool = useMemo(
    () => eligibleUsers.filter((u) => ["fic", "staff", "hod"].includes(u.role)),
    [eligibleUsers]
  );

  const availableFicOptions = useMemo(() => {
    const remaining = facultyFicPool.filter(
      (u) => !selectedFicIds.includes(u.id)
    );
    return [
      { value: "", label: remaining.length > 0 ? "Add Faculty-in-Charge…" : "All eligible faculty added" },
      ...remaining.map((u) => ({
        value: u.id,
        label: `${u.full_name} (${u.department_code || u.role.toUpperCase()})`,
      })),
    ];
  }, [facultyFicPool, selectedFicIds]);

  const syncProfileForm = useCallback((c: AdminCommunityRow) => {
    setName(c.name || "");
    setCode(c.code || "");
    setSlug(c.slug || "");
    setScope(c.scope || "internal");
    setCategory(c.category || "Tech");
    setDescription(c.description || "");
    setLogoUrl(c.logo_url || "");
    setWebsite(c.website || "");
    setInstagram(c.instagram || "");
    setProfileError(null);
  }, []);

  const loadDetail = useCallback(
    async (refresh = false): Promise<boolean> => {
      if (activeCommunityIdRef.current !== communityId) return false;
      const reqId = ++requestIdRef.current;
      const isSameLoaded = refresh && loadedCommunityIdRef.current === communityId;
      if (isSameLoaded) setIsRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await adminApi.getCommunity(communityId);
        if (
          reqId !== requestIdRef.current ||
          activeCommunityIdRef.current !== communityId
        ) {
          return false;
        }
        loadedCommunityIdRef.current = communityId;
        setDetail(res);
        syncProfileForm(res.community);
        return true;
      } catch (err: unknown) {
        if (
          reqId !== requestIdRef.current ||
          activeCommunityIdRef.current !== communityId
        ) {
          return false;
        }
        const message =
          err instanceof Error ? err.message : "Failed to load community";
        if (isSameLoaded && onNotice) {
          onNotice({ message, type: "error" });
        } else {
          loadedCommunityIdRef.current = null;
          setDetail(null);
          setError(message);
        }
        return false;
      } finally {
        if (
          reqId === requestIdRef.current &&
          activeCommunityIdRef.current === communityId
        ) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [communityId, syncProfileForm, onNotice]
  );

  useEffect(() => {
    activeCommunityIdRef.current = communityId;
    const isEntitySwitch = loadedCommunityIdRef.current !== communityId;
    if (isEntitySwitch) {
      loadedCommunityIdRef.current = null;
      setDetail(null);
      setError(null);
      setActiveTab("members");
      setMemberFilter("");
      setEventFilter("all");
      setEditingLead(false);
      setSelectedLeadId("");
      setEditingFics(false);
      setSelectedFicIds([]);
      setProfileError(null);
    }
    void loadDetail(!isEntitySwitch);
    return () => {
      requestIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityId, refreshTrigger]);

  const members = useMemo(() => detail?.members ?? [], [detail?.members]);
  const filteredMembers = useMemo(() => {
    if (!memberFilter.trim()) return members;
    const q = memberFilter.toLowerCase();
    return members.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
    );
  }, [members, memberFilter]);

  const rawEvents = useMemo(() => detail?.events ?? [], [detail?.events]);
  const filteredEvents = useMemo(() => {
    if (eventFilter === "all") return rawEvents;
    return rawEvents.filter(
      (ev) => !["cancelled", "rejected"].includes(ev.status)
    );
  }, [rawEvents, eventFilter]);

  if (loading && !detail) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white p-12">
        <div className="flex flex-col items-center gap-2.5 text-zinc-500">
          <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-medium">Loading community details…</span>
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white p-6">
        <div className="max-w-md w-full p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold text-zinc-900">Unable to load community</h3>
          <p className="text-xs text-zinc-500">{error || "Community not found."}</p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <span>Back to Communities &amp; Chapters</span>
          </button>
        </div>
      </div>
    );
  }

  const { community, hasMoreMembers } = detail;
  const safeWebsiteUrl = toSafeExternalUrl(community.website);
  const isBusy =
    actionInProgress === community.id || savingLead || savingFics || savingProfile;

  const handleSaveLead = async () => {
    const targetId = community.id;
    setSavingLead(true);
    try {
      await adminApi.updateCommunity(targetId, {
        leadUserId: selectedLeadId || null,
      });
      if (activeCommunityIdRef.current !== targetId) {
        onCommunityUpdated?.();
        return;
      }
      setEditingLead(false);
      const refreshed = await loadDetail(true);
      onCommunityUpdated?.();
      if (!refreshed) return;
      onNotice?.({
        message: selectedLeadId
          ? `Student Lead updated for ${community.name}.`
          : `Student Lead unassigned for ${community.name}.`,
        type: "success",
      });
    } catch (err: unknown) {
      if (activeCommunityIdRef.current !== targetId) return;
      onNotice?.({
        message:
          err instanceof Error ? err.message : "Failed to update Student Lead",
        type: "error",
      });
    } finally {
      setSavingLead(false);
    }
  };

  const toggleFic = (userId: string) => {
    setSelectedFicIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSaveFics = async () => {
    const targetId = community.id;
    setSavingFics(true);
    try {
      await adminApi.updateCommunity(targetId, {
        ficUserIds: selectedFicIds,
      });
      if (activeCommunityIdRef.current !== targetId) {
        onCommunityUpdated?.();
        return;
      }
      setEditingFics(false);
      const refreshed = await loadDetail(true);
      onCommunityUpdated?.();
      if (!refreshed) return;
      onNotice?.({
        message: `Faculty-in-Charge updated for ${community.name}.`,
        type: "success",
      });
    } catch (err: unknown) {
      if (activeCommunityIdRef.current !== targetId) return;
      onNotice?.({
        message:
          err instanceof Error
            ? err.message
            : "Failed to update Faculty-in-Charge",
        type: "error",
      });
    } finally {
      setSavingFics(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const cleanCode = code.trim().toUpperCase();
    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    if (!name.trim() || !/^[A-Z0-9]{2,20}$/.test(cleanCode) || !cleanSlug) {
      setProfileError(
        "Community name, a valid 2–20 character code, and URL slug are required."
      );
      return;
    }

    const targetId = community.id;
    setSavingProfile(true);
    try {
      await adminApi.updateCommunity(targetId, {
        name: name.trim(),
        code: cleanCode,
        slug: cleanSlug,
        scope,
        category,
        description: description.trim(),
        logoUrl: logoUrl.trim(),
        website: website.trim(),
        instagram: instagram.trim(),
      });
      if (activeCommunityIdRef.current !== targetId) {
        onCommunityUpdated?.();
        return;
      }
      const refreshed = await loadDetail(true);
      onCommunityUpdated?.();
      if (!refreshed) return;
      onNotice?.({
        message: `${name.trim()} profile updated.`,
        type: "success",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to save community profile";
      setProfileError(msg);
      onNotice?.({ message: msg, type: "error" });
    } finally {
      setSavingProfile(false);
    }
  };

  const tabs: Array<{ id: CommunityDetailTab; label: string; count?: string | number }> = [
    {
      id: "members",
      label: "Members",
      count: `${members.length}${hasMoreMembers ? "+" : ""}`,
    },
    {
      id: "events",
      label: "Events",
      count: rawEvents.length,
    },
    {
      id: "settings",
      label: "Settings",
    },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white relative">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {/* Sticky 2nd Navbar: Clean Breadcrumb */}
        <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 min-w-0 text-xs sm:text-sm"
          >
            <button
              type="button"
              onClick={onBack}
              className="font-medium text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
            >
              Communities
            </button>
            <ChevronRight
              className="w-3.5 h-3.5 text-zinc-400 shrink-0"
              aria-hidden="true"
            />
            <span className="font-bold text-zinc-900 tracking-tight truncate">
              {community.name}
            </span>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <AdminRefreshButton
              onRefresh={() => loadDetail(true)}
              isRefreshing={isRefreshing}
            />
          </div>
        </div>

        <div className="px-4 sm:px-8 lg:px-12 py-5 sm:py-6 max-w-5xl mx-auto w-full space-y-8">
          {/* Pinned Summary: Leadership & Faculty Oversight */}
          <section aria-labelledby="community-leadership-heading">
            <div className="pb-4 border-b border-zinc-200/80 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h4
                  id="community-leadership-heading"
                  className="text-sm font-semibold text-zinc-900"
                >
                  Leadership &amp; Faculty Oversight
                </h4>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Student Lead and Faculty-in-Charge (FIC) responsible for event proposals and reviews.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  translate="no"
                  className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                >
                  {community.code}
                </span>
                <ScopeBadge scope={community.scope} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-200/80 border-b border-zinc-200/80">
              {/* Student Lead */}
              <div className="py-5 md:pr-6 flex flex-col justify-start gap-3">
                <div className="flex items-center gap-2">
                  {community.lead_name ? (
                    <UserCheck className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <UserMinus className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                  )}
                  <span className="text-xs font-semibold text-zinc-600">
                    Student Lead
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold truncate ${
                          community.lead_name ? "text-zinc-900" : "text-zinc-500"
                        }`}
                      >
                        {community.lead_name || "Unassigned"}
                      </div>
                      {community.lead_email && (
                        <div className="text-xs text-zinc-500 mt-0.5 truncate">
                          {community.lead_email}
                        </div>
                      )}
                    </div>
                    {!editingLead && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingFics(false);
                          setSelectedLeadId(community.lead_id || "");
                          setEditingLead(true);
                        }}
                        className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        {community.lead_name ? "Change" : "Assign Lead"}
                      </button>
                    )}
                  </div>

                  {editingLead && (
                    <div className="mt-3 pt-3 border-t border-zinc-100 space-y-2.5">
                      <Select
                        label="Select Student Lead"
                        value={selectedLeadId}
                        onChange={setSelectedLeadId}
                        options={leadOptions}
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingLead}
                          onClick={() => setEditingLead(false)}
                          className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingLead}
                          onClick={handleSaveLead}
                          className="px-2.5 py-1 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                        >
                          {savingLead ? "Saving…" : "Save Lead"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Faculty-in-Charge (Inline Multi-FIC) */}
              <div className="py-5 md:pl-6 flex flex-col justify-start gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-600">
                    Faculty-in-Charge (FIC)
                  </span>
                  {!editingFics && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingLead(false);
                        setSelectedFicIds(community.fic_ids || []);
                        setEditingFics(true);
                      }}
                      className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      Manage FICs
                    </button>
                  )}
                </div>

                {!editingFics ? (
                  community.fic_names && community.fic_names.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {community.fic_names.map((ficName, idx) => (
                        <span
                          key={community.fic_ids?.[idx] ?? ficName}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-800 border border-zinc-200/80"
                        >
                          {ficName}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm font-semibold text-zinc-500">
                      None assigned
                    </div>
                  )
                ) : (
                  <div className="space-y-3">
                    {selectedFicIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedFicIds.map((ficId) => {
                          const user = facultyFicPool.find((u) => u.id === ficId);
                          const fallbackIdx = (community.fic_ids || []).indexOf(ficId);
                          const label =
                            user?.full_name ||
                            (fallbackIdx >= 0 ? community.fic_names?.[fallbackIdx] : undefined) ||
                            "Unknown";
                          return (
                            <span
                              key={ficId}
                              className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-900 border border-indigo-200"
                            >
                              <span>{label}</span>
                              <button
                                type="button"
                                disabled={savingFics}
                                onClick={() => toggleFic(ficId)}
                                aria-label={`Remove ${label}`}
                                className="p-0.5 rounded hover:bg-indigo-100 text-indigo-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500">
                        No Faculty-in-Charge selected.
                      </p>
                    )}

                    <Select
                      aria-label="Add Faculty-in-Charge"
                      value=""
                      onChange={(val) => {
                        if (val) toggleFic(val);
                      }}
                      options={availableFicOptions}
                      size="sm"
                    />

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={savingFics}
                        onClick={() => setEditingFics(false)}
                        className="px-2.5 py-1 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingFics}
                        onClick={handleSaveFics}
                        className="px-2.5 py-1 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        {savingFics ? "Saving…" : "Save FICs"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Tab Navigation */}
          <div
            role="tablist"
            aria-label="Community sections"
            className="flex items-center gap-1 border-b border-zinc-200 overflow-x-auto"
          >
            {tabs.map((tab, idx) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    let nextIdx: number | null = null;
                    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
                    else if (e.key === "ArrowLeft")
                      nextIdx = (idx - 1 + tabs.length) % tabs.length;
                    else if (e.key === "Home") nextIdx = 0;
                    else if (e.key === "End") nextIdx = tabs.length - 1;
                    if (nextIdx !== null) {
                      e.preventDefault();
                      setActiveTab(tabs[nextIdx].id);
                      tabRefs.current[nextIdx]?.focus();
                    }
                  }}
                  className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-t ${
                    isActive
                      ? "border-indigo-600 text-indigo-600"
                      : "border-transparent text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        isActive
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-zinc-100 text-zinc-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          {activeTab === "members" && (
            <section role="tabpanel" aria-label="Community members">
              <div className="pb-3 border-b border-zinc-200/80 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-zinc-900">Members</h4>
                <Link
                  href="/admin?tab=users"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                >
                  All Users
                </Link>
              </div>

              {members.length > 5 && (
                <div className="py-3 border-b border-zinc-100">
                  <input
                    type="text"
                    name="communityMemberFilter"
                    autoComplete="off"
                    value={memberFilter}
                    onChange={(e) => setMemberFilter(e.target.value)}
                    placeholder="Filter community members…"
                    aria-label="Filter community members"
                    className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  />
                </div>
              )}

              {filteredMembers.length === 0 ? (
                <div className="py-6 text-xs text-zinc-500 flex items-center gap-2">
                  <Users className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                  <span>
                    {members.length === 0
                      ? "No members assigned to this community yet."
                      : "No members match your filter."}
                  </span>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {filteredMembers.map((m) => (
                    <li
                      key={m.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 truncate">
                          {m.full_name}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {m.email}
                          {m.designation ? ` · ${m.designation}` : ""}
                        </div>
                      </div>
                      <span
                        translate="no"
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200 uppercase shrink-0"
                      >
                        {m.role}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {activeTab === "events" && (
            <section role="tabpanel" aria-label="Community events">
              <div className="pb-3 border-b border-zinc-200/80 flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-zinc-900">Recent Events</h4>
                <div className="flex items-center gap-2.5">
                  {rawEvents.length > 0 && (
                    <div
                      role="group"
                      aria-label="Filter recent events"
                      className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => setEventFilter("all")}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                          eventFilter === "all"
                            ? "bg-white text-zinc-900 shadow-2xs"
                            : "text-zinc-500 hover:text-zinc-800"
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setEventFilter("active")}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                          eventFilter === "active"
                            ? "bg-white text-zinc-900 shadow-2xs"
                            : "text-zinc-500 hover:text-zinc-800"
                        }`}
                      >
                        Active
                      </button>
                    </div>
                  )}
                  <Link
                    href="/admin?tab=all-events"
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                  >
                    Master Calendar
                  </Link>
                </div>
              </div>

              {filteredEvents.length === 0 ? (
                <div className="py-6 text-xs text-zinc-500">
                  {rawEvents.length === 0
                    ? "No events recorded for this community yet."
                    : "No active events for this community."}
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {filteredEvents.map((ev) => {
                    const badge = getEventStatusBadge(ev.status);
                    const formattedStart =
                      formatLocalizedDateTime(ev.start_time) ?? ev.start_time;
                    return (
                      <li
                        key={ev.id}
                        className="py-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 leading-snug">
                            {ev.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 mt-1">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {formattedStart}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {ev.location_name}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap shrink-0 ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {activeTab === "settings" && (
            <div role="tabpanel" aria-label="Community settings" className="space-y-8">
              <section>
                <div className="pb-3 border-b border-zinc-200/80 flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-zinc-900">Profile &amp; Links</h4>
                  {safeWebsiteUrl && (
                    <a
                      href={safeWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Visit Website</span>
                    </a>
                  )}
                </div>

                <form onSubmit={handleSaveProfile} className="pt-5 space-y-4">
                  {profileError && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs"
                    >
                      {profileError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="comm-detail-name"
                        className="block text-xs font-semibold text-zinc-900 mb-1.5"
                      >
                        Community Name *
                      </label>
                      <input
                        id="comm-detail-name"
                        name="communityName"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="comm-detail-code"
                        className="block text-xs font-semibold text-zinc-900 mb-1.5"
                      >
                        Ref. Code *
                      </label>
                      <input
                        id="comm-detail-code"
                        name="communityCode"
                        type="text"
                        required
                        spellCheck={false}
                        value={code}
                        onChange={(e) =>
                          setCode(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-mono font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Select
                      label="Governance Scope *"
                      value={scope}
                      onChange={(v) => setScope(v as CommunityScope)}
                      options={SCOPE_OPTIONS}
                    />
                    <Select
                      label="Category *"
                      value={category}
                      onChange={(v) => setCategory(v as EventCategory)}
                      options={CATEGORY_OPTIONS}
                    />
                    <div>
                      <label
                        htmlFor="comm-detail-slug"
                        className="block text-xs font-semibold text-zinc-900 mb-1.5"
                      >
                        URL Slug *
                      </label>
                      <input
                        id="comm-detail-slug"
                        name="communitySlug"
                        type="text"
                        required
                        spellCheck={false}
                        value={slug}
                        onChange={(e) =>
                          setSlug(
                            e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-mono text-zinc-700 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="comm-detail-logo"
                      className="block text-xs font-semibold text-zinc-900 mb-1.5"
                    >
                      Logo URL
                    </label>
                    <input
                      id="comm-detail-logo"
                      name="communityLogoUrl"
                      type="url"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://…"
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="comm-detail-desc"
                      className="block text-xs font-semibold text-zinc-900 mb-1.5"
                    >
                      Description
                    </label>
                    <textarea
                      id="comm-detail-desc"
                      name="communityDescription"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the community's mission and activities…"
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="comm-detail-website"
                        className="block text-xs font-semibold text-zinc-900 mb-1.5"
                      >
                        Website
                      </label>
                      <input
                        id="comm-detail-website"
                        name="communityWebsite"
                        type="url"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        placeholder="https://…"
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="comm-detail-instagram"
                        className="block text-xs font-semibold text-zinc-900 mb-1.5"
                      >
                        Instagram Handle
                      </label>
                      <input
                        id="comm-detail-instagram"
                        name="communityInstagram"
                        type="text"
                        spellCheck={false}
                        value={instagram}
                        onChange={(e) => setInstagram(e.target.value)}
                        placeholder="@aisat.chapter"
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
                    <button
                      type="button"
                      disabled={savingProfile}
                      onClick={() => syncProfileForm(community)}
                      className="px-3 py-1.5 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      Reset
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-3.5 py-1.5 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    >
                      {savingProfile ? "Saving…" : "Save Changes"}
                    </button>
                  </div>
                </form>
              </section>

              <section aria-label="Danger Zone" className="pt-6 border-t border-zinc-200/80">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="text-xs font-semibold text-rose-700">
                      Delete community
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Permanently removes this community. Blocked if active or pending events exist.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDeleteCommunityClick(community)}
                    className="px-3 py-1.5 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete Community</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
