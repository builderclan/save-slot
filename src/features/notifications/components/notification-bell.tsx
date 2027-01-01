"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
} from "lucide-react";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import type { NotificationItem } from "@/types/database";
import { useAuth } from "@/context/auth-context";
import { notificationsApi } from "../api";

function getNotificationMeta(type: string): {
  icon: typeof Bell;
  badgeClass: string;
} {
  if (
    type === "event_published" ||
    type === "stage2_approved" ||
    type === "stage2_partial_approved" ||
    type === "report_completed"
  ) {
    return {
      icon: CheckCircle2,
      badgeClass: "bg-emerald-50 text-emerald-600 border-emerald-200/80",
    };
  }
  if (
    type === "event_cancelled" ||
    type === "event_rejected" ||
    type === "report_revision_requested" ||
    type === "event_bumped"
  ) {
    return {
      icon: AlertTriangle,
      badgeClass: "bg-rose-50 text-rose-600 border-rose-200/80",
    };
  }
  if (type === "report_verify_pending") {
    return {
      icon: FileCheck2,
      badgeClass: "bg-teal-50 text-teal-600 border-teal-200/80",
    };
  }
  if (type === "stage2_pending" || type === "executive_pending") {
    return {
      icon: Clock,
      badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/80",
    };
  }
  return {
    icon: Bell,
    badgeClass: "bg-zinc-100 text-zinc-600 border-zinc-200/80",
  };
}

export function resolveNotificationHref(
  item: Pick<NotificationItem, "type" | "event_id">,
  user: {
    isPrincipal?: boolean;
    isVicePrincipal?: boolean;
    isHod?: boolean;
    isActingHod?: boolean;
    isFic?: boolean;
    isLead?: boolean;
    isStaff?: boolean;
  } | null
): string | null {
  if (!item.event_id) return null;
  const eventId = item.event_id;
  const hasHod = Boolean(user?.isHod || user?.isActingHod);
  const hasFic = Boolean(user?.isFic);
  const hasExecutive = Boolean(user?.isPrincipal || user?.isVicePrincipal);
  const hasWorkspace = Boolean(user?.isLead || user?.isStaff);

  if (
    item.type === "stage2_pending" ||
    item.type === "stage2_approval_reset" ||
    item.type === "report_verify_pending"
  ) {
    if (hasHod && !hasFic) return `/hod?event=${eventId}`;
    if (hasFic && !hasHod) return `/fic?event=${eventId}`;
    if (hasExecutive && !hasHod && !hasFic) return `/principal?event=${eventId}`;
    return `/events/${eventId}`;
  }

  if (item.type === "executive_pending" && hasExecutive) {
    return `/principal?event=${eventId}`;
  }

  if (item.type === "report_revision_requested") {
    if (hasHod && !hasFic) return `/hod?event=${eventId}`;
    if (hasFic && !hasHod) return `/fic?event=${eventId}`;
    if (hasExecutive) return `/principal?event=${eventId}`;
    if (hasWorkspace) return `/lead?event=${eventId}`;
  }

  if (
    (item.type === "event_rejected" ||
      item.type === "event_bumped" ||
      item.type === "report_revision_requested" ||
      item.type === "college_coordinator_assigned" ||
      item.type === "event_published" ||
      item.type === "stage2_approved" ||
      item.type === "stage2_partial_approved" ||
      item.type === "report_completed") &&
    hasWorkspace
  ) {
    return `/lead?event=${eventId}`;
  }

  return `/events/${eventId}`;
}

export function NotificationBell() {
  const router = useRouter();
  const { user, isLoggingOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const bellButtonRef = useRef<HTMLButtonElement>(null);
  const unreadFilterRef = useRef<HTMLButtonElement>(null);
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const markActionSeqRef = useRef(0);
  const fetchSeqRef = useRef(0);

  const loadNotifications = useCallback(async () => {
    if (!user || isLoggingOut) return;
    const reqSeq = ++fetchSeqRef.current;
    try {
      setLoading(true);
      const res = await notificationsApi.list();
      if (reqSeq !== fetchSeqRef.current) return;
      setItems(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
    } catch {
      // Ignore silent polling errors
    } finally {
      if (reqSeq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [user, isLoggingOut]);

  useEffect(() => {
    if (!user || isLoggingOut) return;
    loadNotifications();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }, 60000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user, isLoggingOut, loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        bellButtonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const visibleItems = useMemo(
    () => (filter === "unread" ? items.filter((n) => !n.is_read) : items),
    [items, filter]
  );

  const handleMarkRead = async (item: NotificationItem) => {
    if (item.is_read) return;
    const attemptId = ++markActionSeqRef.current;
    const wasRowFocused =
      filter === "unread" &&
      !item.event_id &&
      document.activeElement === rowRefs.current.get(item.id);
    const currentIndex = visibleItems.findIndex((n) => n.id === item.id);
    const nextItemId =
      currentIndex >= 0
        ? visibleItems[currentIndex + 1]?.id ?? visibleItems[currentIndex - 1]?.id
        : undefined;

    setActionError(null);
    try {
      await notificationsApi.markRead(item.id);
      fetchSeqRef.current += 1;
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      setLoading(false);
      if (wasRowFocused) {
        requestAnimationFrame(() => {
          const nextEl = nextItemId ? rowRefs.current.get(nextItemId) : null;
          (nextEl ?? unreadFilterRef.current)?.focus();
        });
      }
    } catch {
      if (attemptId === markActionSeqRef.current) {
        setActionError("Could not mark notification as read. Please try again.");
      }
    }
  };

  const handleNotificationClick = async (item: NotificationItem) => {
    void handleMarkRead(item);
    const href = resolveNotificationHref(item, user);
    if (href) {
      setOpen(false);
      router.push(href);
    }
  };

  const handleMarkAllRead = async () => {
    const attemptId = ++markActionSeqRef.current;
    setActionError(null);
    try {
      await notificationsApi.markAllRead();
      fetchSeqRef.current += 1;
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      setLoading(false);
    } catch {
      if (attemptId === markActionSeqRef.current) {
        setActionError(
          "Could not mark all notifications as read. Please try again."
        );
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={bellButtonRef}
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications (${unreadCount} unread)`}
        className="relative h-8 w-8 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-600 transition-colors flex items-center justify-center cursor-pointer shadow-2xs active:scale-95"
      >
        <Bell className="w-3.5 h-3.5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            key={unreadCount}
            className="ss-badge-pop absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <div
        role="dialog"
        aria-label="Notifications inbox"
        aria-hidden={!open}
        inert={!open}
        className={`fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-2xl border border-zinc-200/90 bg-white shadow-xl z-50 overflow-hidden origin-top sm:origin-top-right transition-all duration-150 ease-out ${
          open
            ? "opacity-100 scale-100 pointer-events-auto visible"
            : "opacity-0 scale-95 pointer-events-none invisible"
        }`}
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-2 bg-white">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-zinc-900">Inbox</span>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200/60">
              <button
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === "all"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                All
              </button>
              <button
                ref={unreadFilterRef}
                type="button"
                aria-pressed={filter === "unread"}
                onClick={() => setFilter("unread")}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  filter === "unread"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <span>Unread</span>
                {unreadCount > 0 && (
                  <span className="text-[10px] text-indigo-600 font-semibold tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-[11px] text-rose-700"
          >
            {actionError}
          </div>
        )}

        {/* List */}
        <div className="max-h-88 overflow-y-auto divide-y divide-zinc-100">
          {loading && items.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              Loading inbox...
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <div className="w-8 h-8 rounded-xl bg-zinc-100 border border-zinc-200/70 text-zinc-400 flex items-center justify-center mx-auto">
                {filter === "unread" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </div>
              <p className="text-xs font-semibold text-zinc-800">
                {filter === "unread"
                  ? unreadCount > 0
                    ? "No recent unread notifications"
                    : "You're all caught up"
                  : "No notifications yet"}
              </p>
              <p className="text-[11px] text-zinc-400">
                {filter === "unread"
                  ? unreadCount > 0
                    ? "Older unread items fall outside the latest 30 notifications."
                    : "All inbox notifications have been read."
                  : "Proposal updates and approvals will appear here."}
              </p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const meta = getNotificationMeta(item.type);
              const Icon = meta.icon;
              const parsedDate = item.created_at
                ? parseISO(item.created_at)
                : null;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(item.id, el);
                    else rowRefs.current.delete(item.id);
                  }}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer flex items-start gap-2.5 group ${
                    item.is_read
                      ? "bg-white hover:bg-zinc-50/90"
                      : "bg-indigo-50/35 hover:bg-indigo-50/65"
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-xs leading-snug ${
                          item.is_read
                            ? "font-medium text-zinc-700"
                            : "font-semibold text-zinc-900"
                        }`}
                      >
                        {item.title}
                      </span>
                      {!item.is_read && (
                        <span
                          aria-label="Unread"
                          className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 mt-1"
                        />
                      )}
                    </div>

                    <p className="text-[11px] text-zinc-600 mt-0.5 leading-relaxed">
                      {item.message}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      {parsedDate ? (
                        <span
                          title={format(parsedDate, "PPp")}
                          className="text-[10px] text-zinc-400"
                        >
                          {formatDistanceToNow(parsedDate, { addSuffix: true })}
                        </span>
                      ) : (
                        <span />
                      )}

                      {item.event_id && (
                        <span className="text-[10px] font-medium text-zinc-400 group-hover:text-indigo-600 inline-flex items-center gap-0.5 transition-colors">
                          <span>View event</span>
                          <ChevronRight
                            className="w-3 h-3 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
