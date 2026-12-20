"use client";

import Link from "next/link";
import { format, parseISO, differenceInCalendarDays } from "date-fns";
import {
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  Clock3,
  XCircle,
  Eye,
  Pencil,
  Trash2,
  Sparkles,
  ExternalLink,
  ShieldAlert,
  Users,
  Send,
  Ban,
  FileCheck2,
  Printer,
} from "lucide-react";
import { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events";

export interface LeadEventsListProps {
  events: CampusEvent[];
  hasActiveFilters: boolean;
  onPreview: (event: CampusEvent) => void;
  onEdit: (event: CampusEvent) => void;
  onWithdraw: (event: CampusEvent) => void;
  onShowRejectionNotice?: (event: CampusEvent) => void;
  onSubmitDraft?: (event: CampusEvent) => void;
  onCancelPublished?: (event: CampusEvent) => void;
  onFileReport?: (event: CampusEvent) => void;
  onProposeNew: () => void;
  onResetFilters: () => void;
  canPropose?: boolean;
  canManageEvent?: (event: CampusEvent) => boolean;
  canFileReport?: (event: CampusEvent) => boolean;
}

export function hasEventEnded(endTime: string): boolean {
  return parseISO(endTime).getTime() <= Date.now();
}

export function getRelativeDateBadge(startTime: string) {
  const date = parseISO(startTime);
  const today = new Date();
  const daysUntil = differenceInCalendarDays(date, today);

  if (daysUntil < 0) {
    return {
      label: "Concluded",
      className: "bg-zinc-100 text-zinc-600 border-zinc-200/80",
    };
  }
  if (daysUntil === 0) {
    return {
      label: "Today",
      className: "bg-indigo-50 text-indigo-700 border-indigo-200/80 font-semibold",
    };
  }
  if (daysUntil === 1) {
    return {
      label: "Tomorrow",
      className: "bg-blue-50 text-blue-700 border-blue-200/80 font-medium",
    };
  }
  return {
    label: `In ${daysUntil} days`,
    className: "bg-zinc-50 text-zinc-700 border-zinc-200/80",
  };
}

export function LeadEventsList({
  events,
  hasActiveFilters,
  onPreview,
  onEdit,
  onWithdraw,
  onShowRejectionNotice,
  onSubmitDraft,
  onCancelPublished,
  onFileReport,
  onProposeNew,
  onResetFilters,
  canPropose = true,
  canManageEvent,
  canFileReport,
}: LeadEventsListProps) {
  if (events.length === 0) {
    return (
      <div className="text-center py-16 px-4">
        <div className="w-12 h-12 rounded-2xl bg-zinc-100 flex items-center justify-center mx-auto mb-3 text-zinc-400">
          <Calendar className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-semibold text-zinc-900 mb-1">
          {hasActiveFilters ? "No matching proposals found" : "No event proposals submitted yet"}
        </h3>
        <p className="text-xs text-zinc-500 max-w-sm mx-auto mb-5 leading-relaxed">
          {hasActiveFilters
            ? "Try adjusting your search terms or clearing status and category filters to find what you need."
            : "Your club has not submitted any event proposals yet. Submit your first proposal with automated Safe-Slot collision checks."}
        </p>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="px-4 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-all cursor-pointer shadow-2xs"
          >
            Reset All Filters
          </button>
        ) : canPropose ? (
          <button
            type="button"
            onClick={onProposeNew}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-all cursor-pointer shadow-xs active:scale-[0.98]"
          >
            Submit Your First Event
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="divide-y divide-zinc-100">
      {events.map((ev) => {
        const startDate = parseISO(ev.start_time);
        const endDate = parseISO(ev.end_time);
        const relativeBadge = getRelativeDateBadge(ev.start_time);
        const venueName = ev.venue?.name || ev.location_name;
        const canManage = canManageEvent ? canManageEvent(ev) : true;
        const canReport = canFileReport ? canFileReport(ev) : canManage;

        return (
          <div
            key={ev.id}
            className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-50/70 transition-colors"
          >
            <div className="space-y-2 flex-1 min-w-0">
              {/* Status & Category Badges */}
              <div className="flex items-center gap-2 flex-wrap">
                <CategoryBadge category={ev.category} size="sm" />

                {/* Origin Badge */}
                {ev.origin_type === "department" && ev.department && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/80 text-[10px] font-semibold">
                    Dept · {ev.department.code}
                  </span>
                )}
                {ev.origin_type === "community" && ev.community && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-semibold">
                    {ev.community.code} ({ev.community.scope})
                  </span>
                )}
                {ev.reference_number && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200 font-mono text-[10px] font-semibold">
                    {ev.reference_number}
                  </span>
                )}

                {/* Status Chip */}
                {ev.status === "published" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 text-[10px] font-medium">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Approved & Live</span>
                  </span>
                )}

                {ev.status === "pending_report_verification" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-indigo-200 bg-indigo-50 text-indigo-800 text-[10px] font-medium">
                    <FileCheck2 className="w-3 h-3 text-indigo-600" />
                    <span>Report Verifying</span>
                  </span>
                )}

                {ev.status === "completed" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-teal-200 bg-teal-50 text-teal-800 text-[10px] font-medium">
                    <CheckCircle2 className="w-3 h-3 text-teal-600" />
                    <span>Completed & Filed</span>
                  </span>
                )}

                {ev.status === "draft" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-zinc-200 bg-zinc-100 text-zinc-700 text-[10px] font-medium">
                    <span>Draft</span>
                  </span>
                )}

                {(ev.status === "pending_stage2" || ev.status === "pending_executive") && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-medium">
                    <Clock3 className="w-3 h-3 text-amber-600" />
                    <span>
                      {ev.status === "pending_stage2" ? "Pending Stage 2 Review" : "Pending Executive"}
                    </span>
                  </span>
                )}

                {ev.status === "needs_reschedule" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-orange-200 bg-orange-50 text-orange-800 text-[10px] font-medium">
                    <ShieldAlert className="w-3 h-3 text-orange-600" />
                    <span>Reschedule Required</span>
                  </span>
                )}

                {ev.status === "cancelled" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-zinc-300 bg-zinc-100 text-zinc-600 text-[10px] font-medium">
                    <span>Cancelled</span>
                  </span>
                )}

                {ev.status === "rejected" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-800 text-[10px] font-medium">
                    <XCircle className="w-3 h-3 text-rose-600" />
                    <span>Needs Revision</span>
                  </span>
                )}

                {/* Relative Timing Pill */}
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] ${relativeBadge.className}`}
                >
                  {relativeBadge.label}
                </span>
              </div>

              {/* Title */}
              <div className="flex items-baseline gap-2">
                <h3
                  onClick={() => onPreview(ev)}
                  className="text-sm font-semibold text-zinc-900 hover:text-indigo-600 cursor-pointer transition-colors leading-snug truncate"
                  title={ev.title}
                >
                  {ev.title}
                </h3>
              </div>

              {/* Timestamps & Venue Info */}
              <div className="flex items-center gap-4 text-xs text-zinc-500 flex-wrap">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>{format(startDate, "EEE, MMM d, yyyy")}</span>
                </span>

                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>
                    {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")}
                  </span>
                </span>

                <span className="flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">{venueName}</span>
                  {ev.venue?.capacity && (
                    <span className="text-zinc-400 font-mono text-[11px]">
                      ({ev.venue.capacity} cap)
                    </span>
                  )}
                </span>

                {ev.target_audience && ev.target_audience.length > 0 && (
                  <span className="flex items-center gap-1.5 text-zinc-500">
                    <Users className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>{ev.target_audience.join(", ")}</span>
                  </span>
                )}
              </div>

              {/* Stage 2 Co-Host Progress Pills */}
              {ev.stage2_approvals && ev.stage2_approvals.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {ev.stage2_approvals.map((s2) => (
                    <span
                      key={s2.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium ${
                        s2.approval_status === "approved"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : s2.approval_status === "rejected"
                          ? "bg-rose-50 border-rose-200 text-rose-700"
                          : "bg-zinc-50 border-zinc-200 text-zinc-600"
                      }`}
                    >
                      <span>{s2.entity_code || s2.entity_name || s2.entity_type}:</span>
                      <span className="capitalize">{s2.approval_status}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Inline Feedback Snippet for Rejected / Needs Reschedule Events */}
              {(ev.status === "rejected" || ev.status === "needs_reschedule") && ev.rejection_reason && (
                <div
                  onClick={() => onShowRejectionNotice?.(ev)}
                  className="mt-2 p-3 rounded-xl bg-rose-50/80 border border-rose-200/90 text-xs text-rose-900 flex items-start gap-2.5 cursor-pointer hover:bg-rose-100/70 transition-colors"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 flex-1 min-w-0">
                    <strong className="font-semibold block text-rose-950">
                      {ev.status === "needs_reschedule"
                        ? "Executive Reschedule Notice (click to view):"
                        : "Reviewer Feedback (click to view full notice):"}
                    </strong>
                    <p className="text-rose-900/90 leading-relaxed line-clamp-2">
                      {ev.rejection_reason}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Actions Suite */}
            <div className="flex items-center gap-2 pt-2 lg:pt-0 self-end lg:self-center shrink-0 flex-wrap">
              {/* Preview Button */}
              <button
                type="button"
                onClick={() => onPreview(ev)}
                title="Preview public event card"
                className="px-2.5 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-[0.98]"
              >
                <Eye className="w-3.5 h-3.5 text-zinc-400" />
                <span>Preview</span>
              </button>

              {/* Actions for Published / Report / Completed Events */}
              {(ev.status === "published" || ev.status === "pending_report_verification" || ev.status === "completed") && (
                <>
                  {(ev.status === "completed" || ev.status === "pending_report_verification") && (
                    <Link
                      href={`/reports/events/${ev.id}`}
                      title="View Event Dossier"
                      className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 shadow-2xs active:scale-[0.98] ${
                        ev.status === "completed"
                          ? "border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700"
                          : "border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Dossier</span>
                    </Link>
                  )}
                  {((ev.status === "published" && !ev.report && hasEventEnded(ev.end_time)) ||
                    ev.status === "pending_report_verification") &&
                    canReport &&
                    onFileReport && (
                    <button
                      type="button"
                      onClick={() => onFileReport(ev)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-[0.98]"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>
                        {ev.status === "pending_report_verification"
                          ? "Update Report"
                          : "File Report"}
                      </span>
                    </button>
                  )}
                  {ev.status === "published" && (
                    <Link
                      href="/"
                      title="View on Campus Notice Board"
                      className="px-2.5 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center gap-1.5 shadow-2xs active:scale-[0.98]"
                    >
                      <span>View Live</span>
                      <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                    </Link>
                  )}
                  {ev.status === "published" && canManage && onCancelPublished && !ev.report && (
                    <button
                      type="button"
                      onClick={() => onCancelPublished(ev)}
                      className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-xs font-medium text-rose-700 transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Cancel Event</span>
                    </button>
                  )}
                </>
              )}

              {/* Submit Draft Quick Action */}
              {ev.status === "draft" && canManage && onSubmitDraft && (
                <button
                  type="button"
                  onClick={() => onSubmitDraft(ev)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-[0.98]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit</span>
                </button>
              )}

              {/* Revise & Resubmit for Rejected / Needs Reschedule Events */}
              {(ev.status === "rejected" || ev.status === "needs_reschedule") && canManage && (
                <button
                  type="button"
                  onClick={() => onEdit(ev)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-[0.98]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{ev.status === "needs_reschedule" ? "Reschedule & Resubmit" : "Revise & Resubmit"}</span>
                </button>
              )}

              {/* Edit Proposal for Draft / Pending Stage 2 */}
              {(ev.status === "pending_stage2" || ev.status === "draft") && canManage && (
                <button
                  type="button"
                  onClick={() => onEdit(ev)}
                  title="Edit proposal details before review"
                  className="px-2.5 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-[0.98]"
                >
                  <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Edit</span>
                </button>
              )}

              {/* Withdraw / Delete Button */}
              {(ev.status === "draft" ||
                ev.status === "rejected" ||
                ev.status === "needs_reschedule" ||
                ev.status === "pending_stage2") &&
                canManage && (
                <button
                  type="button"
                  onClick={() => onWithdraw(ev)}
                  title="Withdraw this event proposal"
                  className="p-1.5 rounded-xl border border-zinc-200 hover:border-rose-200 hover:bg-rose-50 text-zinc-400 hover:text-rose-600 transition-colors cursor-pointer active:scale-[0.98]"
                  aria-label="Withdraw proposal"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
