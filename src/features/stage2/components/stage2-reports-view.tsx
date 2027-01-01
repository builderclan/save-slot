"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  Calendar,
  Eye,
  FileCheck2,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
  Users,
  XCircle,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events/components/category-badge";
import { Button } from "@/components/ui/button";

export function resolveInitialReportFilter(
  pendingCount: number,
  completedCount: number
): "pending" | "completed" {
  return pendingCount === 0 && completedCount > 0 ? "completed" : "pending";
}

export interface Stage2ReportsViewProps {
  reportEvents: CampusEvent[];
  completedReportEvents: CampusEvent[];
  busyEventIds: Set<string>;
  staleVerifiedReportIds: Set<string>;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectEvent: (ev: CampusEvent) => void;
  onVerifyReport: (ev: CampusEvent) => void;
  onOpenRevision: (ev: CampusEvent) => void;
  onReportFilterChange?: (filter: "pending" | "completed") => void;
  emptyPendingDescription?: string;
  showCommunityBadge?: boolean;
  totalPendingCount?: number | null;
  totalCompletedCount?: number | null;
  hasMorePending?: boolean;
  isLoadingMorePending?: boolean;
  onLoadMorePending?: () => void;
  hasMoreCompleted?: boolean;
  isLoadingMoreCompleted?: boolean;
  onLoadMoreCompleted?: () => void;
}

export function Stage2ReportsView({
  reportEvents,
  completedReportEvents,
  busyEventIds,
  staleVerifiedReportIds,
  refreshing,
  onRefresh,
  onSelectEvent,
  onVerifyReport,
  onOpenRevision,
  onReportFilterChange,
  emptyPendingDescription = "Submitted post-event reports will appear here for sign-off.",
  showCommunityBadge = false,
  totalPendingCount = null,
  totalCompletedCount = null,
  hasMorePending = false,
  isLoadingMorePending = false,
  onLoadMorePending,
  hasMoreCompleted = false,
  isLoadingMoreCompleted = false,
  onLoadMoreCompleted,
}: Stage2ReportsViewProps) {
  const [reportFilter, setReportFilter] = useState<"pending" | "completed">(() =>
    resolveInitialReportFilter(reportEvents.length, completedReportEvents.length)
  );

  const handleFilterChange = (next: "pending" | "completed") => {
    setReportFilter(next);
    onReportFilterChange?.(next);
  };

  const notifiedInitialCompletedRef = useRef(reportFilter !== "completed");
  useEffect(() => {
    if (
      !notifiedInitialCompletedRef.current &&
      reportFilter === "completed" &&
      onReportFilterChange
    ) {
      notifiedInitialCompletedRef.current = true;
      onReportFilterChange("completed");
    }
  }, [reportFilter, onReportFilterChange]);

  const visibleEvents =
    reportFilter === "pending" ? reportEvents : completedReportEvents;
  const activeTotal =
    reportFilter === "pending" ? totalPendingCount : totalCompletedCount;
  const activeHasMore =
    reportFilter === "pending" ? hasMorePending : hasMoreCompleted;
  const activeLoadingMore =
    reportFilter === "pending" ? isLoadingMorePending : isLoadingMoreCompleted;
  const activeOnLoadMore =
    reportFilter === "pending" ? onLoadMorePending : onLoadMoreCompleted;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center justify-between sm:justify-start gap-2.5">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-zinc-900 tracking-tight">
              Closure Reports
            </h1>
            <span
              role="status"
              aria-atomic="true"
              className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
            >
              {totalPendingCount ?? reportEvents.length} pending
            </span>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="sm:hidden px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 active:scale-[0.98]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200/70">
            <button
              type="button"
              onClick={() => handleFilterChange("pending")}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                reportFilter === "pending"
                  ? "bg-white text-zinc-900 shadow-2xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Pending ({totalPendingCount ?? reportEvents.length})
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange("completed")}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                reportFilter === "completed"
                  ? "bg-white text-zinc-900 shadow-2xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Completed ({totalCompletedCount ?? completedReportEvents.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="hidden sm:inline-flex px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 active:scale-[0.98]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
          <div className="w-10 h-10 rounded-2xl bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-zinc-500 mb-3">
            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-900">
            {reportFilter === "pending"
              ? "No closure reports pending verification"
              : "No completed closure reports yet"}
          </h2>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs leading-relaxed">
            {reportFilter === "pending"
              ? emptyPendingDescription
              : "Verified and filed post-event closure reports will appear here."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {visibleEvents.map((ev) => {
            const isBusy = busyEventIds.has(ev.id);
            const isPending = ev.status === "pending_report_verification";
            const totalAttended =
              (ev.report?.student_count || 0) +
              (ev.report?.faculty_count || 0) +
              (ev.report?.external_count || 0);

            return (
              <div
                key={ev.id}
                className="px-4 py-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-zinc-50/70 active:bg-zinc-100/70 transition-colors"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CategoryBadge category={ev.category} size="sm" />
                    {showCommunityBadge && ev.community && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold capitalize">
                        {ev.community.code} · {ev.community.scope}
                      </span>
                    )}
                    {ev.reference_number && (
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 font-mono text-[10px] font-semibold text-zinc-700">
                        {ev.reference_number}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                        isPending
                          ? "bg-amber-50 border-amber-200/80 text-amber-800"
                          : "bg-emerald-50 border-emerald-200/80 text-emerald-800"
                      }`}
                    >
                      {isPending ? "Pending Verification" : "Completed & Filed"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="block text-left text-sm font-semibold text-zinc-900 hover:text-indigo-600 transition-colors cursor-pointer truncate max-w-full"
                  >
                    {ev.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      {format(parseISO(ev.start_time), "EEE, MMM d, yyyy")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      {ev.venue?.name || ev.location_name}
                    </span>
                    {ev.report && (
                      <span className="inline-flex items-center gap-1 text-zinc-700 font-medium">
                        <Users className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                        {totalAttended} attended
                      </span>
                    )}
                    {ev.report?.submitted_at && (
                      <span className="text-zinc-400">
                        Submitted {format(parseISO(ev.report.submitted_at), "MMM d, yyyy")}
                      </span>
                    )}
                  </div>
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
                  <Link
                    href={`/reports/events/${ev.id}`}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98]"
                  >
                    <Printer className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    <span>Dossier</span>
                  </Link>

                  {isPending &&
                    (staleVerifiedReportIds.has(ev.id) ? (
                      <span className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 whitespace-nowrap">
                        Saved (Refresh Queue)
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onOpenRevision(ev)}
                          className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Request Revision</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onVerifyReport(ev)}
                          className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap active:scale-[0.98]"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isBusy ? "Saving..." : "Forward to Principal/VP"}</span>
                        </button>
                      </>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(activeHasMore || (activeTotal !== null && activeTotal > visibleEvents.length)) && (
        <div className="px-4 py-3.5 sm:px-6 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
          <span className="text-xs text-zinc-500 tabular-nums">
            {activeTotal !== null
              ? `Showing ${visibleEvents.length} of ${activeTotal}`
              : `Showing ${visibleEvents.length} loaded`}
          </span>
          {activeHasMore && activeOnLoadMore && (
            <Button
              variant="secondary"
              size="sm"
              onClick={activeOnLoadMore}
              disabled={activeLoadingMore}
              leftIcon={
                activeLoadingMore ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : undefined
              }
            >
              {activeLoadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
