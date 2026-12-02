"use client";

import { RefreshCw } from "lucide-react";

interface AdminRefreshButtonProps {
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

/** Shared refresh trigger placed inside admin view toolbars. */
export function AdminRefreshButton({
  onRefresh,
  isRefreshing = false,
}: AdminRefreshButtonProps) {
  if (!onRefresh) return null;

  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={isRefreshing}
      aria-label={isRefreshing ? "Refreshing data" : "Refresh data"}
      title="Refresh"
      className="h-8 px-2.5 sm:px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
    >
      <RefreshCw
        className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      <span className="hidden sm:inline">{isRefreshing ? "Refreshing…" : "Refresh"}</span>
    </button>
  );
}
