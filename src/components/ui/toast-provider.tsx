"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from "lucide-react";
import type { NotificationType } from "./notification-banner";

export interface ToastInput {
  type: NotificationType;
  title: string;
  description?: string;
  /** Auto-dismiss delay in ms. Pass 0 for sticky until dismissed. */
  duration?: number;
  /** Optional explicit key for grouping identical notifications. */
  dedupeKey?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface ToastItem {
  id: string;
  key: string;
  type: NotificationType;
  title: string;
  description?: string;
  count: number;
  duration: number;
  remaining: number;
  bumpSeq: number;
  leaving?: boolean;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const TOAST_TYPE_ORDER: readonly NotificationType[] = [
  "error",
  "warning",
  "success",
  "info",
];

export const DEFAULT_TOAST_DURATIONS: Record<NotificationType, number> = {
  success: 4500,
  info: 4500,
  warning: 6000,
  error: 0, // sticky so errors aren't missed
};

const TYPE_STYLES: Record<
  NotificationType,
  {
    icon: typeof Info;
    iconBadge: string;
    progress: string;
    role: "status" | "alert";
  }
> = {
  success: {
    icon: CheckCircle2,
    iconBadge: "bg-emerald-50 text-emerald-600 border-emerald-200",
    progress: "bg-emerald-500",
    role: "status",
  },
  warning: {
    icon: AlertTriangle,
    iconBadge: "bg-amber-50 text-amber-600 border-amber-200",
    progress: "bg-amber-500",
    role: "alert",
  },
  error: {
    icon: AlertCircle,
    iconBadge: "bg-rose-50 text-rose-600 border-rose-200",
    progress: "bg-rose-500",
    role: "alert",
  },
  info: {
    icon: Info,
    iconBadge: "bg-indigo-50 text-indigo-600 border-indigo-200",
    progress: "bg-indigo-500",
    role: "status",
  },
};

export function buildToastKey(input: ToastInput): string {
  return input.dedupeKey ?? `${input.type}|${input.title}|${input.description ?? ""}`;
}

export function upsertToast(
  current: ToastItem[],
  input: ToastInput,
  id: string
): { items: ToastItem[]; target: ToastItem; grouped: boolean } {
  const key = buildToastKey(input);
  const duration = input.duration ?? DEFAULT_TOAST_DURATIONS[input.type];
  const existingIndex = current.findIndex((item) => item.key === key && !item.leaving);

  if (existingIndex !== -1) {
    const existing = current[existingIndex];
    const updated: ToastItem = {
      ...existing,
      count: existing.count + 1,
      duration,
      remaining: duration,
      bumpSeq: existing.bumpSeq + 1,
      action: input.action ?? existing.action,
    };
    const next = [updated, ...current.filter((_, idx) => idx !== existingIndex)];
    return { items: next, target: updated, grouped: true };
  }

  const created: ToastItem = {
    id,
    key,
    type: input.type,
    title: input.title,
    description: input.description,
    count: 1,
    duration,
    remaining: duration,
    bumpSeq: 0,
    action: input.action,
  };
  return { items: [created, ...current], target: created, grouped: false };
}

export function groupToastsByType(
  items: ToastItem[]
): Array<{ type: NotificationType; items: ToastItem[] }> {
  return TOAST_TYPE_ORDER.map((type) => ({
    type,
    items: items.filter((item) => item.type === type),
  })).filter((group) => group.items.length > 0);
}

interface ToastContextValue {
  push: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  dismissType: (type: NotificationType) => void;
  clearAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

interface TimerMeta {
  timerId: ReturnType<typeof setTimeout> | null;
  startedAt: number;
  remaining: number;
  duration: number;
  paused: boolean;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);
  const timersRef = useRef<Map<string, TimerMeta>>(new Map());
  const leaveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pausedGroupsRef = useRef<Set<NotificationType>>(new Set());

  const clearTimer = useCallback((id: string) => {
    const meta = timersRef.current.get(id);
    if (meta?.timerId) {
      clearTimeout(meta.timerId);
    }
    timersRef.current.delete(id);
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      if (leaveTimersRef.current.has(id)) return;

      setToasts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, leaving: true } : item))
      );

      const leaveId = setTimeout(() => {
        leaveTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 170);
      leaveTimersRef.current.set(id, leaveId);
    },
    [clearTimer]
  );

  const scheduleTimer = useCallback(
    (id: string, type: NotificationType, remaining: number, duration: number) => {
      if (duration <= 0) return;
      const existing = timersRef.current.get(id);
      if (existing?.timerId) {
        clearTimeout(existing.timerId);
      }

      const isPaused = pausedGroupsRef.current.has(type);
      if (isPaused) {
        timersRef.current.set(id, {
          timerId: null,
          startedAt: 0,
          remaining,
          duration,
          paused: true,
        });
        return;
      }

      const timerId = setTimeout(() => {
        dismiss(id);
      }, remaining);

      timersRef.current.set(id, {
        timerId,
        startedAt: Date.now(),
        remaining,
        duration,
        paused: false,
      });
    },
    [dismiss]
  );

  const push = useCallback(
    (input: ToastInput): string => {
      const candidateId = `toast-${++seqRef.current}`;
      let targetId = candidateId;
      let targetDuration = input.duration ?? DEFAULT_TOAST_DURATIONS[input.type];

      setToasts((prev) => {
        const result = upsertToast(prev, input, candidateId);
        targetId = result.target.id;
        targetDuration = result.target.duration;
        return result.items;
      });

      scheduleTimer(targetId, input.type, targetDuration, targetDuration);
      return targetId;
    },
    [scheduleTimer]
  );

  const dismissType = useCallback(
    (type: NotificationType) => {
      setToasts((prev) => {
        prev
          .filter((item) => item.type === type)
          .forEach((item) => {
            clearTimer(item.id);
          });
        return prev.map((item) =>
          item.type === type ? { ...item, leaving: true } : item
        );
      });

      const leaveId = setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.type !== type || !item.leaving));
      }, 170);
      leaveTimersRef.current.set(`type-${type}-${Date.now()}`, leaveId);
    },
    [clearTimer]
  );

  const clearAll = useCallback(() => {
    timersRef.current.forEach((meta) => {
      if (meta.timerId) clearTimeout(meta.timerId);
    });
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const pauseGroup = useCallback((type: NotificationType) => {
    pausedGroupsRef.current.add(type);
    const now = Date.now();
    setToasts((prev) => {
      prev
        .filter((item) => item.type === type)
        .forEach((item) => {
          const meta = timersRef.current.get(item.id);
          if (!meta || meta.duration <= 0 || meta.paused) return;
          if (meta.timerId) clearTimeout(meta.timerId);
          const elapsed = now - meta.startedAt;
          meta.remaining = Math.max(0, meta.remaining - elapsed);
          meta.timerId = null;
          meta.paused = true;
        });
      return prev;
    });
  }, []);

  const resumeGroup = useCallback(
    (type: NotificationType) => {
      pausedGroupsRef.current.delete(type);
      setToasts((prev) => {
        prev
          .filter((item) => item.type === type && !item.leaving)
          .forEach((item) => {
            const meta = timersRef.current.get(item.id);
            if (!meta || meta.duration <= 0 || !meta.paused) return;
            scheduleTimer(item.id, type, meta.remaining, meta.duration);
          });
        return prev;
      });
    },
    [scheduleTimer]
  );

  useEffect(() => {
    const timers = timersRef.current;
    const leaveTimers = leaveTimersRef.current;
    return () => {
      timers.forEach((meta) => {
        if (meta.timerId) clearTimeout(meta.timerId);
      });
      timers.clear();
      leaveTimers.forEach((id) => clearTimeout(id));
      leaveTimers.clear();
    };
  }, []);

  const contextValue = useMemo<ToastContextValue>(
    () => ({ push, dismiss, dismissType, clearAll }),
    [push, dismiss, dismissType, clearAll]
  );

  const groups = groupToastsByType(toasts);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {groups.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-16 right-4 sm:right-6 z-50 w-[min(356px,calc(100vw-2rem))] flex flex-col gap-2.5 pointer-events-none"
        >
          {groups.map((group) => {
            const isMulti = group.items.length > 1;
            const depth = Math.min(3, group.items.length);

            return (
              <div
                key={group.type}
                data-multi={isMulti ? "true" : "false"}
                data-depth={depth}
                className="ss-toast-group pointer-events-auto flex flex-col relative"
                onMouseEnter={() => pauseGroup(group.type)}
                onMouseLeave={() => resumeGroup(group.type)}
                onFocus={() => pauseGroup(group.type)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    resumeGroup(group.type);
                  }
                }}
              >
                <div className="ss-toast-group-head flex items-center justify-between px-0.5 text-[11px] text-zinc-500">
                  <span>
                    {group.items.length} {group.type} notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissType(group.type)}
                    className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <div className="ss-toast-deck">
                  {group.items.map((item, idx) => {
                    const style = TYPE_STYLES[item.type];
                    const Icon = style.icon;
                    const idxAttr = idx < 3 ? String(idx) : "more";

                    return (
                      <div
                        key={item.id}
                        data-idx={idxAttr}
                        data-leaving={item.leaving ? "true" : "false"}
                        className="ss-toast-card"
                      >
                        <div
                          role={style.role}
                          className="relative overflow-hidden flex items-start gap-2.5 px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-lg animate-in fade-in slide-in-from-top-2 duration-150"
                        >
                        <div
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${style.iconBadge}`}
                        >
                          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-xs font-semibold text-zinc-900 leading-snug">
                              {item.title}
                            </span>
                            {item.count > 1 && (
                              <span
                                key={item.bumpSeq}
                                className="ss-badge-pop text-[10px] font-mono font-bold px-1.5 py-0 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-600 shrink-0"
                              >
                                ×{item.count}
                              </span>
                            )}
                            {isMulti && idx === 0 && (
                              <span className="ss-toast-stack-pill text-[10px] font-semibold px-1.5 py-0 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 shrink-0">
                                {group.items.length} {group.type}
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="text-[11px] text-zinc-500 mt-0.5 leading-relaxed">
                              {item.description}
                            </p>
                          )}

                          {item.action && (
                            <button
                              type="button"
                              onClick={() => {
                                item.action?.onClick();
                                dismiss(item.id);
                              }}
                              className="mt-1.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 underline underline-offset-2 cursor-pointer"
                            >
                              {item.action.label}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => dismiss(item.id)}
                          aria-label="Dismiss notification"
                          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0 active:scale-95"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>

                        {item.duration > 0 && (
                          <div
                            key={`${item.id}-${item.bumpSeq}`}
                            aria-hidden="true"
                            style={{ animationDuration: `${item.duration}ms` }}
                            className={`ss-toast-progress absolute left-0 bottom-0 h-0.5 w-full ${style.progress}`}
                          />
                        )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
