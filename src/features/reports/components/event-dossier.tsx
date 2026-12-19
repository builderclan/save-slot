import { format, parseISO } from "date-fns";
import type { DossierPayload } from "@/server/reports";
import { ApprovalLogTable } from "./approval-log-table";
import { MentorTable } from "./mentor-table";
import { DossierQR } from "./dossier-qr";
import { PrintControls } from "./print-controls";

interface EventDossierProps extends DossierPayload {
  verifyUrl: string;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pt-2 print:pt-1.5 print:break-inside-avoid">
      <div className="border-b border-zinc-300 pb-1 mb-2">
        <h2 className="text-[11px] font-bold text-zinc-900 uppercase tracking-wider print:text-[10px]">
          {title}
        </h2>
      </div>
      <div>{children}</div>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-3 text-[12px] py-1 border-b border-zinc-100 last:border-b-0 print:text-[11px] print:py-0.5">
      <span className="w-40 shrink-0 text-zinc-500 font-medium print:w-36">{label}</span>
      <span className="text-zinc-900 flex-1">{value ?? "—"}</span>
    </div>
  );
}

export async function EventDossier({ event, collegeSettings, coordinator, verifyUrl }: EventDossierProps) {
  const startDate = parseISO(event.start_time);
  const endDate = parseISO(event.end_time);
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
  let sectionNo = 0;
  const nextSection = (label: string) => `${++sectionNo}. ${label}`;

  return (
    <>
      {/* Print controls – hidden on print */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          @page { size: A4 portrait; margin: 12mm 14mm; }
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          section, tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <PrintControls />

      <div className="max-w-[794px] mx-auto px-6 py-8 space-y-4 font-sans text-zinc-900 print:max-w-none print:px-0 print:py-0 print:space-y-2.5">
        {/* Letterhead */}
        <div className="border-b-2 border-zinc-900 pb-4 mb-2 print:pb-2.5 print:mb-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-zinc-900 leading-tight">
                {collegeSettings.college_name}
              </h1>
              {collegeSettings.letterhead_subtitle && (
                <p className="text-[11px] text-zinc-500 mt-0.5">{collegeSettings.letterhead_subtitle}</p>
              )}
              <p className="text-[11px] text-zinc-500 mt-1">
                Campus Events &amp; Scheduling — Post-Event Dossier
              </p>
            </div>
            <div className="text-right shrink-0">
              {event.reference_number && (
                <div className="font-mono text-xs font-bold bg-zinc-100 border border-zinc-200 px-2 py-1 rounded-sm text-zinc-800">
                  {event.reference_number}
                </div>
              )}
              {event.academic_year && (
                <div className="text-[10px] text-zinc-500 mt-1">AY {event.academic_year}</div>
              )}
            </div>
          </div>
        </div>

        {/* Event Title */}
        <div className="pt-3 pb-2.5 border-b border-zinc-200 print:pt-2.5 print:pb-2">
          <h2 className="text-base font-bold text-zinc-900">{event.title}</h2>
          <p className="text-[11px] text-zinc-500 mt-0.5 capitalize">
            {event.category.replace(/_/g, " ")} · {event.origin_type.replace(/_/g, " ")} event
            {event.status === "completed" && (
              <span className="ml-2 inline-block px-1.5 py-0.5 rounded-sm bg-teal-100 text-teal-800 text-[10px] font-semibold print:bg-transparent print:border print:border-zinc-400 print:text-zinc-900">
                Completed &amp; Filed
              </span>
            )}
          </p>
        </div>

        {/* Basic Details */}
        <Section title={nextSection("Event Details")}>
          <InfoRow label="Date" value={format(startDate, "EEEE, MMMM d, yyyy")} />
          <InfoRow label="Time" value={`${format(startDate, "h:mm a")} – ${format(endDate, "h:mm a")}`} />
          <InfoRow label="Venue" value={event.venue?.name ?? event.location_name} />
          {event.venue?.building && <InfoRow label="Building / Block" value={event.venue.building} />}
          <InfoRow label="Target Audience" value={event.target_audience?.join(", ")} />
          {event.description && <InfoRow label="Description" value={event.description} />}
        </Section>

        {/* Host / Organizer */}
        <Section title={nextSection("Organizing Club / Department")}>
          <InfoRow
            label="Host"
            value={
              event.community?.name ??
              event.department?.name ??
              collegeSettings.college_name
            }
          />
          {(event.community?.code || event.department?.code) && (
            <InfoRow label="Code" value={event.community?.code ?? event.department?.code} />
          )}
          {event.community?.scope && (
            <InfoRow label="Scope" value={<span className="capitalize">{event.community.scope}</span>} />
          )}
          {coordinator && (
            <InfoRow label="Coordinator" value={`${coordinator.full_name} (${coordinator.email})`} />
          )}
        </Section>

        {/* Mentors */}
        {mentors.length > 0 && (
          <Section title={nextSection("Faculty Mentors & Coordinators")}>
            <MentorTable
              mentors={mentors.map((m) => ({
                id: m.id,
                name: m.name,
                designation: m.role_title,
                department: m.organization,
                confirmed: m.phase === "confirmed",
                attended: m.phase === "confirmed" ? true : null,
              }))}
            />
          </Section>
        )}

        {/* Budget */}
        <Section title={nextSection("Budget & Finance")}>
          <InfoRow
            label="Estimated Budget"
            value={event.estimated_budget ? `₹${Number(event.estimated_budget).toLocaleString("en-IN")}` : "Not specified"}
          />
          {report && (
            <>
              <InfoRow
                label="Actual Fund Used"
                value={`₹${Number(report.actual_fund_used ?? 0).toLocaleString("en-IN")}`}
              />
              <InfoRow label="Funding Source" value={report.funding_source} />
              {report.fund_notes && <InfoRow label="Finance Notes" value={report.fund_notes} />}
            </>
          )}
        </Section>

        {/* Attendance */}
        {report && (
          <Section title={nextSection("Attendance & Participation")}>
            <InfoRow label="Students" value={String(report.student_count ?? 0)} />
            <InfoRow label="Faculty" value={String(report.faculty_count ?? 0)} />
            <InfoRow label="External Guests" value={String(report.external_count ?? 0)} />
            <InfoRow
              label="Total Participants"
              value={
                <strong className="text-zinc-900">
                  {((report.student_count ?? 0) + (report.faculty_count ?? 0) + (report.external_count ?? 0)).toLocaleString("en-IN")}
                </strong>
              }
            />
          </Section>
        )}

        {/* NAAC / NBA Summary */}
        {report && (
          <Section title={nextSection("NAAC / NBA Summary & Outcomes")}>
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide mb-1">Summary</p>
                <p className="text-[12px] text-zinc-800 leading-relaxed whitespace-pre-line">{report.summary}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide mb-1">Outcomes &amp; Impact</p>
                <p className="text-[12px] text-zinc-800 leading-relaxed whitespace-pre-line">{report.outcomes}</p>
              </div>
              {report.evidence_url && (
                <div>
                  <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide mb-1">Evidence / Documentation</p>
                  <p className="text-[12px] text-indigo-700 break-all">{report.evidence_url}</p>
                </div>
              )}
            </div>
          </Section>
        )}

        {/* Approval Log */}
        {allApprovalRows.length > 0 && (
          <Section title={nextSection("Approval Audit Log")}>
            <ApprovalLogTable rows={allApprovalRows} />
          </Section>
        )}

        {/* QR + Verification */}
        <Section title={nextSection("Verification")}>
          <div className="flex items-start gap-6">
            <div className="flex-1 space-y-2">
              <p className="text-[12px] text-zinc-700 leading-relaxed">
                This document was generated by the SaveSlot campus scheduling system and can be verified
                at the URL below using the event reference number.
              </p>
              <p className="font-mono text-[11px] text-indigo-700 print:text-zinc-900 break-all">{verifyUrl}</p>
              {event.reference_number && (
                <InfoRow label="Reference No." value={<span className="font-mono font-bold">{event.reference_number}</span>} />
              )}
            </div>
            <DossierQR url={verifyUrl} label={event.reference_number ?? "Scan to verify"} />
          </div>
        </Section>

        {/* Signature Block + Footer grouped so footer never orphans onto a blank page */}
        <div className="print:break-inside-avoid">
          <div className="mt-6 pt-4 border-t border-zinc-200 grid grid-cols-2 gap-10 print:mt-4 print:pt-3 print:border-zinc-300">
            <div>
              <div className="h-14 border-b border-zinc-400 mb-1.5 print:h-12" />
              <p className="text-[11px] text-zinc-600 font-semibold print:text-zinc-900">Coordinator / Club Lead</p>
              <p className="text-[10px] text-zinc-400 print:text-zinc-600">Signature &amp; Date</p>
            </div>
            <div>
              <div className="h-14 border-b border-zinc-400 mb-1.5 print:h-12" />
              <p className="text-[11px] text-zinc-600 font-semibold print:text-zinc-900">Principal / Vice Principal</p>
              <p className="text-[10px] text-zinc-400 print:text-zinc-600">Signature, Stamp &amp; Date</p>
            </div>
          </div>

          <p className="text-[9px] text-zinc-400 print:text-zinc-600 text-center pt-3 print:pt-2">
            Generated by SaveSlot · {collegeSettings.college_name} · {format(new Date(), "dd MMM yyyy, h:mm a")}
          </p>
        </div>
      </div>
    </>
  );
}
