"use client";

import { type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from "lucide-react";

export type NotificationType = "success" | "error" | "info" | "warning";

export interface NotificationBannerProps {
  message: ReactNode;
  title?: string;
  type?: NotificationType;
  variant?: "toast" | "inline";
  onClose?: () => void;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

const TYPE_CONFIG = {
  success: {
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
    iconBadge: "bg-emerald-50 text-emerald-600 border-emerald-200",
    inlineBg: "bg-emerald-50/80 border-emerald-200 text-emerald-950",
    role: "status",
  },
  error: {
    icon: AlertCircle,
    iconColor: "text-rose-600",
    iconBadge: "bg-rose-50 text-rose-600 border-rose-200",
    inlineBg: "bg-rose-50/80 border-rose-200 text-rose-950",
    role: "alert",
  },
  warning: {
    icon: AlertTriangle,
    iconColor: "text-amber-600",
    iconBadge: "bg-amber-50 text-amber-600 border-amber-200",
    inlineBg: "bg-amber-50/80 border-amber-200 text-amber-950",
    role: "alert",
  },
  info: {
    icon: Info,
    iconColor: "text-indigo-600",
    iconBadge: "bg-indigo-50 text-indigo-600 border-indigo-200",
    inlineBg: "bg-indigo-50/80 border-indigo-200 text-indigo-950",
    role: "status",
  },
} as const;

export function NotificationBanner({
  message,
  title,
  type = "info",
  variant = "toast",
  onClose,
  action,
  className = "",
}: NotificationBannerProps) {
  const config = TYPE_CONFIG[type];
  const IconComponent = config.icon;

  if (variant === "inline") {
    return (
      <div
        role={config.role}
        className={`w-full p-3.5 sm:p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 shadow-2xs ${config.inlineBg} ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <IconComponent className={`w-4 h-4 shrink-0 ${config.iconColor}`} />
          <div className="leading-relaxed font-medium">{message}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer"
            >
              {action.label}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-black/5 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // Floating Top-Right Toast variant (SaveSlot crisp zinc-* design)
  return (
    <div
      role={config.role}
      className={`fixed top-16 right-4 sm:right-6 z-50 w-[min(356px,calc(100vw-2rem))] px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-lg flex items-start gap-2.5 animate-in fade-in slide-in-from-top-2 duration-150 ${className}`}
    >
      <div
        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${config.iconBadge}`}
      >
        <IconComponent className="w-3.5 h-3.5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        {title && (
          <div className="text-xs font-semibold text-zinc-900 leading-snug">
            {title}
          </div>
        )}
        <div
          className={`text-xs leading-relaxed ${
            title ? "text-zinc-500 mt-0.5" : "font-medium text-zinc-800"
          }`}
        >
          {message}
        </div>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-1.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 underline underline-offset-2 cursor-pointer"
          >
            {action.label}
          </button>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0 active:scale-95"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
