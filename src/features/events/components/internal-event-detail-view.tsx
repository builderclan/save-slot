"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format, parseISO, differenceInMinutes, isSameDay } from "date-fns";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  FileCheck2,
  IndianRupee,
  MapPin,
  Printer,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { formatDisplayName } from "@/lib/utils";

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
import { ApprovalLogTable, MentorTable } from "@/features/reports/components";
import { CategoryBadge } from "./category-badge";
import { EventOriginBadge, getEventHostLabel } from "./event-origin-badge";

interface InternalEventDetailViewProps {
  event: CampusEvent;
  coordinator: {
    id: string;
    full_name: string;
    email: string;
    role: string;
  } | null;
  backHref: string;
  backLabel: string;
  onBack?: () => void;
  embedded?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  pending_fic: "Pending FIC",
  pending_stage2: "Pending Stage 2",
  pending_executive: "Pending Executive",
  needs_reschedule: "Needs Reschedule",
  pending_report_verification: "Pending Report Verification",
  published: "Published",
  completed: "Completed & Filed",
  rejected: "Declined",
  cancelled: "Cancelled",
};

function getStatusBadgeClass(status: string): string {
  if (status === "published" || status === "completed") {
    return "bg-emerald-50 border-emerald-200/80 text-emerald-800";
  }
  if (
    status === "pending_fic" ||
    status === "pending_stage2" ||
    status === "pending_executive" ||
    status === "needs_reschedule" ||
    status === "pending_report_verification"
  ) {
    return "bg-amber-50 border-amber-200/80 text-amber-800";
  }
  if (status === "draft") {
    return "bg-zinc-100 border-zinc-200 text-zinc-700";
  }
  return "bg-rose-50 border-rose-200/80 text-rose-800";
}

function MetaRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-zinc-100 last:border-b-0 text-xs">
      <span className="text-zinc-500 shrink-0">{label}</span>
      <span className="text-zinc-900 font-medium text-right break-words min-w-0">
        {value ?? "—"}
      </span>
    </div>
  );
}

export function InternalEventDetailView({
  event: initialEvent,
  coordinator: initialCoordinator,
  backHref,
  backLabel,
  onBack,
  embedded = false,
}: InternalEventDetailViewProps) {
  const [hydratedDossier, setHydratedDossier] = useState<{
    eventId: string;
    event: CampusEvent;
    coordinator: InternalEventDetailViewProps["coordinator"];
  } | null>(null);

  useEffect(() => {
    if (!embedded) return;
    const controller = new AbortController();
    fetch(`/api/reports/events/${initialEvent.id}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.event) {
          setHydratedDossier({
            eventId: initialEvent.id,
            event: data.event as CampusEvent,
            coordinator: data.coordinator ?? null,
          });
        }
      })
      .catch(() => {
        // Keep initial queue event if background hydration fails or aborts
      });
    return () => controller.abort();
  }, [embedded, initialEvent.id]);

  const event =
    hydratedDossier?.eventId === initialEvent.id
      ? hydratedDossier.event
      : initialEvent;
  const coordinator =
    hydratedDossier?.eventId === initialEvent.id
      ? hydratedDossier.coordinator
      : initialCoordinator;

  const startDate = parseISO(event.start_time);
  const endDate = parseISO(event.end_time);
  const isSameDayEvent = isSameDay(startDate, endDate);
  const durationMins = Math.max(0, differenceInMinutes(endDate, startDate));
  const durationHours = Math.floor(durationMins / 60);
  const remainingMins = durationMins % 60;
  const durationLabel =
    durationHours > 0
      ? remainingMins > 0
        ? `${durationHours}h ${remainingMins}m`
        : `${durationHours}h`
      : `${remainingMins}m`;

  const report = event.report;
  const mentors = event.mentors ?? [];
  const approvals = event.approvals ?? [];
  const auditedStages = new Set(approvals.map((approval) => approval.stage));
  const stage2Rows = (event.stage2_approvals ?? [])
    .filter((approval) => {
      const stage = `stage2_${approval.entity_type === "department" ? "hod" : "fic"}`;
      return Boolean(approval.approved_at) && !auditedStages.has(stage);
    })
    .map((approval) => ({
      id: approval.id,
      stage: `stage2_${approval.entity_type === "department" ? "hod" : "fic"}`,
      action:
        approval.approval_status === "approved"
          ? "approved"
          : approval.approval_status === "rejected"
            ? "rejected"
            : "pending",
      actorName: approval.entity_name ?? approval.entity_code ?? null,
      actorRole: approval.entity_type === "department" ? "HOD" : "FIC",
      timestamp:
        approval.approved_at ?? event.created_at ?? event.start_time,
      remarks: approval.approval_remarks ?? null,
    }));
  const approvalChainRows = approvals.map((approval) => ({
    id: approval.id,
    stage: approval.stage,
    action: approval.action,
    actorName: approval.actor_name_snapshot,
    actorRole: approval.actor_role_snapshot,
    timestamp: approval.created_at,
    remarks: approval.remarks,
  }));
  const allApprovalRows = [...stage2Rows, ...approvalChainRows];

  const mentorRows = mentors.map((m) => ({
    id: m.id,
    name: m.name,
    designation: m.role_title,
    department: m.organization,
    confirmed: m.phase === "confirmed",
    attended: null,
  }));

  const isFacultyOnlyEvent = Boolean(
    event.audience &&
      !event.audience.students &&
      (event.audience.faculty || event.audience.staff),
  );

  const safeRegistrationUrl = toSafeExternalUrl(event.external_registration_url);
  const safeEvidenceUrl = toSafeExternalUrl(report?.evidence_url);
  const safeCoverUrl = toSafeExternalUrl(event.cover_image_url);

  const isNoCostReport =
    report &&
    Number(report.actual_fund_used ?? 0) === 0 &&
    report.funding_source === "No Cost";

  const closureReportSection = (
    <section className="pt-5 border-t border-zinc-200/80">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
          <FileCheck2 className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
          <span>Post-Event Closure Report</span>
        </h2>
        {report && (
          <span className="text-[11px] font-mono text-zinc-500">
            Submitted {format(parseISO(report.submitted_at), "MMM d, yyyy")}
          </span>
        )}
      </div>

      {!report ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 py-4 text-xs text-zinc-500">
          No closure report has been submitted for this event yet.
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200/80 bg-white p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 border-b border-zinc-100">
            <div>
              <div className="text-[11px] text-zinc-500">Students</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums mt-0.5">
                {isFacultyOnlyEvent && (report.student_count ?? 0) === 0
                  ? "N/A"
                  : (report.student_count ?? 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Faculty</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums mt-0.5">
                {(report.faculty_count ?? 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">External</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums mt-0.5">
                {(report.external_count ?? 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Total Attended</div>
              <div className="text-base font-bold text-indigo-700 tabular-nums mt-0.5">
                {(
                  (report.student_count ?? 0) +
                  (report.faculty_count ?? 0) +
                  (report.external_count ?? 0)
                ).toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
              Summary
            </div>
            <p className="text-xs text-zinc-800 leading-relaxed whitespace-pre-line">
              {report.summary}
            </p>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
              Outcomes &amp; Impact
            </div>
            <p className="text-xs text-zinc-800 leading-relaxed whitespace-pre-line">
              {report.outcomes}
            </p>
          </div>

          {safeEvidenceUrl && (
            <div className="pt-1">
              <a
                href={safeEvidenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                <span>View Supporting Evidence</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className={embedded ? "flex-1 h-full overflow-y-auto bg-white" : "min-h-[calc(100dvh-3.5rem)] bg-white"}>
      {/* Sticky Top Subheader */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md">
        <div
          className={
            embedded
              ? "w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
              : "max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
          }
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{backLabel}</span>
              </button>
            ) : (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{backLabel}</span>
              </Link>
            )}
            {event.reference_number && (
              <span className="hidden sm:inline-flex font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200/70 shrink-0">
                {event.reference_number}
              </span>
            )}
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${getStatusBadgeClass(event.status)}`}
            >
              {STATUS_LABELS[event.status] ?? event.status.replace(/_/g, " ")}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {safeRegistrationUrl && (
              <a
                href={safeRegistrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors whitespace-nowrap"
              >
                <span>Registration</span>
                <ExternalLink className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              </a>
            )}
            <Link
              href={`/reports/events/${event.id}`}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors whitespace-nowrap active:scale-[0.98]"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sm:hidden">Dossier</span>
              <span className="hidden sm:inline">Printable Dossier</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div
        className={
          embedded
            ? "max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            : "max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        }
      >
        {/* Left: Core Details, Approvals, Mentors, Report */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* Header & Description */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-800">
                {getEventHostLabel(event)}
              </span>
              <EventOriginBadge event={event} />
              <CategoryBadge category={event.category} size="sm" showDot />
              {event.reference_number && (
                <span className="sm:hidden font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 border border-zinc-200/70">
                  {event.reference_number}
                </span>
              )}
              {event.academic_year && (
                <span className="text-[11px] font-mono text-zinc-500">
                  AY {event.academic_year}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
              {event.title}
            </h1>

            {safeCoverUrl && (
              <div className="relative w-full h-52 sm:h-64 rounded-xl overflow-hidden border border-zinc-200/80 bg-zinc-100">
                <img
                  src={safeCoverUrl}
                  alt={event.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {(event.status === "rejected" || event.status === "needs_reschedule") &&
              event.rejection_reason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 flex items-start gap-2.5 text-xs text-rose-900">
                  <AlertTriangle
                    className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="font-semibold">
                      {event.status === "needs_reschedule"
                        ? "Reschedule Requested"
                        : "Proposal Declined"}
                    </div>
                    <p className="mt-0.5 text-rose-800">{event.rejection_reason}</p>
                  </div>
                </div>
              )}

            {event.override_reason && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle
                  className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <div className="font-semibold">Advance Notice Override Note</div>
                  <p className="mt-0.5 text-amber-800">{event.override_reason}</p>
                </div>
              </div>
            )}

            {event.description && (
              <div className="pt-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                  Overview
                </h2>
                <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
                  {event.description}
                </p>
              </div>
            )}

            {event.tags && event.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {event.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200/60 font-medium"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </section>

          {report && closureReportSection}

          {/* Approval & Audit Trail */}
          <section className="pt-5 border-t border-zinc-200/80">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Approval &amp; Audit Trail</span>
            </h2>
            <div className="rounded-xl border border-zinc-200/80 bg-white p-3">
              <ApprovalLogTable rows={allApprovalRows} />
            </div>
          </section>

          {/* Mentors */}
          {mentorRows.length > 0 && (
            <section className="pt-5 border-t border-zinc-200/80">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
                Mentors &amp; Resource Persons
              </h2>
              <div className="rounded-xl border border-zinc-200/80 bg-white p-3">
                <MentorTable mentors={mentorRows} />
              </div>
            </section>
          )}

          {!report && closureReportSection}
        </div>

        {/* Right: Logistics, Host/Audience, Budget */}
        <aside className="lg:col-span-4 space-y-4 min-w-0">
          {/* Schedule & Venue */}
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Schedule &amp; Venue</span>
            </h3>
            <MetaRow
              label="Date"
              value={
                isSameDayEvent
                  ? format(startDate, "EEE, MMM d, yyyy")
                  : `${format(startDate, "MMM d")} – ${format(endDate, "MMM d, yyyy")}`
              }
            />
            <MetaRow
              label="Time"
              value={
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <Clock className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                  {format(startDate, "h:mm a")} – {format(endDate, "h:mm a")} ({durationLabel})
                </span>
              }
            />
            <MetaRow
              label="Venue"
              value={
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                  <span>{event.venue?.name || event.location_name}</span>
                </span>
              }
            />
            {event.venue?.building && (
              <MetaRow label="Building" value={event.venue.building} />
            )}
            {event.venue?.capacity && (
              <MetaRow
                label="Capacity"
                value={<span className="tabular-nums">{event.venue.capacity} seats</span>}
              />
            )}
          </div>

          {/* Host & Audience */}
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Organizers &amp; Audience</span>
            </h3>
            <MetaRow label="Primary Host" value={getEventHostLabel(event)} />
            {event.creator?.full_name && (
              <MetaRow
                label="Proposed By"
                value={formatDisplayName(event.creator.full_name)}
              />
            )}
            {coordinator?.full_name && (
              <MetaRow
                label="Coordinator"
                value={formatDisplayName(coordinator.full_name)}
              />
            )}
            {event.reviewer?.full_name && (
              <MetaRow
                label="Executive Sign-Off"
                value={formatDisplayName(event.reviewer.full_name)}
              />
            )}
            <MetaRow
              label="Target Audience"
              value={
                event.target_audience && event.target_audience.length > 0
                  ? event.target_audience.join(", ")
                  : "All Campus"
              }
            />
          </div>

          {/* Budget & Finance */}
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/40 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2 flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Budget &amp; Finance</span>
            </h3>
            <MetaRow
              label="Estimated Budget"
              value={
                event.estimated_budget && Number(event.estimated_budget) > 0
                  ? `₹${Number(event.estimated_budget).toLocaleString("en-IN")}`
                  : "Not specified"
              }
            />
            <MetaRow
              label="Funding Source"
              value={
                (report?.funding_source || event.funding_source) === "No Cost"
                  ? "Not Applicable (No Cost)"
                  : report?.funding_source || event.funding_source || "No Cost"
              }
            />
            {report && (
              <MetaRow
                label="Actual Fund Used"
                value={
                  isNoCostReport
                    ? "Not Applicable"
                    : `₹${Number(report.actual_fund_used ?? 0).toLocaleString("en-IN")}`
                }
              />
            )}
            {report?.fund_notes && (
              <MetaRow label="Finance Notes" value={report.fund_notes} />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
