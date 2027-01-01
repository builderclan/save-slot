"use client";

import { format, parseISO } from "date-fns";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  IndianRupee,
  Loader2,
  MapPin,
  RefreshCw,
  User,
  XCircle,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  formatStage2StatusLabel,
  getStage2BadgeClass,
} from "../formatters";

export interface Stage2InboxViewProps {
  pendingEvents: CampusEvent[];
  busyEventIds: Set<string>;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectEvent: (ev: CampusEvent) => void;
  onApprove: (ev: CampusEvent) => void;
  onOpenReject: (ev: CampusEvent) => void;
  onNavigateReports: () => void;
  onNavigateHistory: () => void;
  reportCount: number;
  historyCount: number;
  emptyDescription?: string;
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

export function Stage2InboxView({
  pendingEvents,
  busyEventIds,
  refreshing,
  onRefresh,
  onSelectEvent,
  onApprove,
  onOpenReject,
  onNavigateReports,
  onNavigateHistory,
  reportCount,
  historyCount,
  emptyDescription = "No proposals awaiting your Stage 2 sign-off.",
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: Stage2InboxViewProps) {
  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-base font-bold text-zinc-900 tracking-tight truncate">
            Review Inbox
          </h1>
          <span
            role="status"
            aria-atomic="true"
            className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60 shrink-0"
          >
            {totalCount ?? pendingEvents.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 active:scale-[0.98]"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {pendingEvents.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 bg-white">
          <div className="w-10 h-10 rounded-2xl bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-zinc-600 mb-3">
            <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-900">All caught up</h2>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs text-center leading-relaxed">
            {emptyDescription}
          </p>
          <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2 w-full max-w-xs sm:max-w-none px-4">
            <button
              type="button"
              onClick={onNavigateReports}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              <span>Closure Reports</span>
              <span className="text-[11px] text-zinc-400 font-normal">({reportCount})</span>
            </button>
            <button
              type="button"
              onClick={onNavigateHistory}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
            >
              <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              <span>Reviewed History</span>
              <span className="text-[11px] text-zinc-400 font-normal">({historyCount})</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {pendingEvents.map((ev) => {
            const isBusy = busyEventIds.has(ev.id);
            return (
              <div
                key={ev.id}
                className="px-4 py-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-zinc-50/70 active:bg-zinc-100/70 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="block text-left text-sm font-medium text-zinc-900 hover:text-indigo-600 transition-colors cursor-pointer truncate max-w-full"
                  >
                    {ev.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                    <span>{ev.category}</span>
                    {ev.origin_type === "community" && ev.community && (
                      <>
                        <span className="text-zinc-300">·</span>
                        <span className="capitalize">
                          {ev.community.code} · {ev.community.scope}
                        </span>
                      </>
                    )}
                    {ev.origin_type === "department" && ev.department && (
                      <>
                        <span className="text-zinc-300">·</span>
                        <span>Dept · {ev.department.code}</span>
                      </>
                    )}
                    {ev.reference_number && (
                      <>
                        <span className="text-zinc-300">·</span>
                        <span className="font-mono text-zinc-400">
                          {ev.reference_number}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      {format(parseISO(ev.start_time), "EEE, MMM d, yyyy")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      {format(parseISO(ev.start_time), "h:mm a")} –{" "}
                      {format(parseISO(ev.end_time), "h:mm a")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      {ev.venue?.name || ev.location_name}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      {Number(ev.estimated_budget || 0) > 0
                        ? `₹${Number(ev.estimated_budget).toLocaleString()}${
                            ev.funding_source ? ` (${ev.funding_source})` : ""
                          }`
                        : "No cost"}
                    </span>
                    {ev.creator && (
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                        {ev.creator.full_name}
                      </span>
                    )}
                  </div>

                  {ev.stage2_approvals &&
                    (ev.stage2_approvals.length > 1 ||
                      ev.stage2_approvals.some(
                        (s2) => s2.approval_status !== "pending"
                      )) && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {ev.stage2_approvals.map((s2) => (
                          <span
                            key={s2.id}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium ${getStage2BadgeClass(
                              s2.approval_status
                            )}`}
                          >
                            {s2.entity_code || s2.entity_name || s2.entity_type}:{" "}
                            {formatStage2StatusLabel(s2.approval_status)}
                          </span>
                        ))}
                      </div>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98]"
                  >
                    <Eye className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    <span>Details</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onOpenReject(ev)}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onApprove(ev)}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBusy ? "Saving..." : "Approve"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(hasMore || (totalCount !== null && totalCount > pendingEvents.length)) && (
        <div className="px-4 py-3.5 sm:px-6 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
          <span className="text-xs text-zinc-500 tabular-nums">
            {totalCount !== null
              ? `Showing ${pendingEvents.length} of ${totalCount}`
              : `Showing ${pendingEvents.length} loaded`}
          </span>
          {hasMore && onLoadMore && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              leftIcon={
                isLoadingMore ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : undefined
              }
            >
              {isLoadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
