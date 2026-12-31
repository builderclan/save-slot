"use client";

import { useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import {
  Calendar,
  FileCheck2,
  MapPin,
  Printer,
  Users,
  XCircle,
  Loader2,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events/components/category-badge";
import { RevisionRemarksModal } from "@/components/revision-remarks-modal";
import { Button } from "@/components/ui/button";
import { principalApi } from "../api";

interface PrincipalReportsViewProps {
  reportEvents: CampusEvent[];
  completedReportEvents?: CampusEvent[];
  onRefresh: () => Promise<void> | void;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onSelectEvent: (ev: CampusEvent) => void;
  totalPendingCount?: number | null;
  hasMorePending?: boolean;
  isLoadingMorePending?: boolean;
  onLoadMorePending?: () => void;
}

export function PrincipalReportsView({
  reportEvents,
  completedReportEvents = [],
  onRefresh,
  onNotify,
  onSelectEvent,
  totalPendingCount = null,
  hasMorePending = false,
  isLoadingMorePending = false,
  onLoadMorePending,
}: PrincipalReportsViewProps) {
  const [reportFilter, setReportFilter] = useState<"pending" | "completed">(() =>
    reportEvents.length === 0 && completedReportEvents.length > 0
      ? "completed"
      : "pending"
  );
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [revisingEvent, setRevisingEvent] = useState<CampusEvent | null>(null);
  const [revisionRemarks, setRevisionRemarks] = useState("");
  const [revisionError, setRevisionError] = useState<string | null>(null);

  const setEventBusy = (id: string, busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleVerify = async (
    ev: CampusEvent,
    decision: "verify" | "request_revision",
    remarks?: string
  ) => {
    const targetId = ev.id;
    const reportVersion = ev.report?.updated_at ?? ev.report?.submitted_at ?? null;
    try {
      setEventBusy(targetId, true);
      await principalApi.verifyReport(targetId, decision, remarks, reportVersion);
      await onRefresh();
      onNotify(
        decision === "verify"
          ? `Closure report for "${ev.title}" verified and event marked completed.`
          : `Returned "${ev.title}" closure report for revision.`
      );
      if (decision === "request_revision") {
        setRevisingEvent((current) => {
          if (current?.id !== targetId) return current;
          setRevisionRemarks("");
          setRevisionError(null);
          return null;
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to verify report";
      if (decision === "request_revision") {
        setRevisionError(msg);
      } else {
        onNotify(msg, "error");
      }
    } finally {
      setEventBusy(targetId, false);
    }
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingEvent) return;
    const trimmed = revisionRemarks.trim();
    if (trimmed.length < 5) {
      setRevisionError("Please provide clear revision remarks (minimum 5 characters).");
      return;
    }
    setRevisionError(null);
    await handleVerify(revisingEvent, "request_revision", trimmed);
  };

  const visibleEvents = reportFilter === "pending" ? reportEvents : completedReportEvents;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      <div className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight">
            Closure Reports
          </h3>
          <span
            role="status"
            aria-atomic="true"
            className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
          >
            {reportFilter === "pending"
              ? `${totalPendingCount ?? visibleEvents.length} pending`
              : `${visibleEvents.length} completed`}
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setReportFilter("pending")}
            className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
              reportFilter === "pending"
                ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Pending ({totalPendingCount ?? reportEvents.length})
          </button>
          <button
            type="button"
            onClick={() => setReportFilter("completed")}
            className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
              reportFilter === "completed"
                ? "bg-white text-zinc-900 shadow-2xs font-semibold"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Completed ({completedReportEvents.length})
          </button>
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="px-6 py-16 text-center space-y-2">
          <FileCheck2 className="w-8 h-8 text-zinc-300 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-zinc-800">
            {reportFilter === "pending"
              ? "No closure reports pending executive verification"
              : "No completed closure reports yet"}
          </p>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            {reportFilter === "pending"
              ? "Reports verified by HOD/FIC or submitted directly will appear here."
              : "Verified closure reports appear here so you can revisit or reopen them later."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100 bg-white">
          {visibleEvents.map((ev) => {
            const isBusy = busyIds.has(ev.id);
            const totalParticipants = ev.report
              ? (ev.report.student_count ?? 0) +
                (ev.report.faculty_count ?? 0) +
                (ev.report.external_count ?? 0)
              : 0;
            return (
              <div
                key={ev.id}
                className="px-4 sm:px-6 md:px-10 lg:px-12 py-4.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-50/70 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={ev.category} size="sm" />
                    {ev.reference_number && (
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 font-mono text-[10px] font-semibold text-zinc-700">
                        {ev.reference_number}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${
                        ev.status === "completed"
                          ? "bg-teal-50 border-teal-200 text-teal-800"
                          : "bg-indigo-50 border-indigo-200 text-indigo-800"
                      }`}
                    >
                      {ev.status === "completed"
                        ? "Completed & Filed"
                        : "Pending Report Verification"}
                    </span>
                  </div>
                  <h3
                    onClick={() => onSelectEvent(ev)}
                    className="text-sm font-bold text-zinc-900 hover:text-indigo-600 cursor-pointer truncate"
                  >
                    {ev.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      {format(parseISO(ev.start_time), "EEE, MMM d, yyyy")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                      {ev.venue?.name || ev.location_name}
                    </span>
                    {ev.report && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-zinc-400" />
                        {totalParticipants} participants ·{" "}
                        {Number(ev.report.actual_fund_used ?? 0) === 0 &&
                        ev.report.funding_source === "No Cost"
                          ? "No cost"
                          : `₹${Number(ev.report.actual_fund_used ?? 0).toLocaleString("en-IN")} used`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <Link
                    href={`/reports/events/${ev.id}`}
                    className="px-2.5 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Dossier</span>
                  </Link>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setRevisingEvent(ev);
                      setRevisionRemarks("");
                      setRevisionError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>
                      {ev.status === "completed" ? "Reopen for Revision" : "Request Revision"}
                    </span>
                  </button>
                  {ev.status === "pending_report_verification" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleVerify(ev, "verify")}
                      className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>{isBusy ? "Saving..." : "Verify & Complete"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reportFilter === "pending" &&
        (hasMorePending || (totalPendingCount !== null && totalPendingCount > reportEvents.length)) && (
          <div className="px-4 sm:px-6 md:px-10 lg:px-12 py-3.5 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <span className="text-xs text-zinc-500 tabular-nums">
              {totalPendingCount !== null
                ? `Showing ${reportEvents.length} of ${totalPendingCount}`
                : `${reportEvents.length} loaded`}
            </span>
            {hasMorePending && onLoadMorePending && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onLoadMorePending}
                disabled={isLoadingMorePending}
                leftIcon={
                  isLoadingMorePending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : undefined
                }
              >
                {isLoadingMorePending ? "Loading…" : "Load more"}
              </Button>
            )}
          </div>
        )}

      {/* Report Revision Remarks Modal */}
      <RevisionRemarksModal
        isOpen={Boolean(revisingEvent)}
        onClose={() => setRevisingEvent(null)}
        eventTitle={revisingEvent?.title}
        remarks={revisionRemarks}
        onRemarksChange={setRevisionRemarks}
        onSubmit={handleRevisionSubmit}
        error={revisionError}
        isSubmitting={Boolean(revisingEvent && busyIds.has(revisingEvent.id))}
        placeholder="Specify what needs correction (e.g., attendance count, fund receipt, or NAAC outcomes)..."
        textareaId="principal-revision-remarks"
      />
    </div>
  );
}
