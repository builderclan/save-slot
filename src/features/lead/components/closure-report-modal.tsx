"use client";

import { useState, type FormEvent } from "react";
import {
  FileCheck2,
  IndianRupee,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import type { CampusEvent } from "@/types/database";

interface MentorDraft {
  name: string;
  roleTitle: string;
  organization: string;
  mentorType: "internal" | "external";
}

interface ClosureReportModalProps {
  event: CampusEvent;
  onClose: () => void;
  onSuccess: (nextStatus: string) => void;
}

const FUNDING_SOURCES = [
  "No Cost",
  "College Fund",
  "Department Fund",
  "Sponsor / External",
  "Self-Funded",
] as const;

export function ClosureReportModal({
  event,
  onClose,
  onSuccess,
}: ClosureReportModalProps) {
  const existingReport = event.report;
  const confirmedMentors = (event.mentors || []).filter(
    (m) => m.phase === "confirmed"
  );
  const initialMentors: MentorDraft[] = (
    confirmedMentors.length > 0 ? confirmedMentors : event.mentors || []
  ).map((m) => ({
    name: m.name,
    roleTitle: m.role_title,
    organization: m.organization,
    mentorType: m.mentor_type,
  }));

  const [actualFundUsed, setActualFundUsed] = useState<string>(
    String(existingReport?.actual_fund_used ?? event.estimated_budget ?? 0)
  );
  const [fundingSource, setFundingSource] = useState<string>(
    existingReport?.funding_source || event.funding_source || "No Cost"
  );
  const [fundNotes, setFundNotes] = useState<string>(
    existingReport?.fund_notes || ""
  );
  const [studentCount, setStudentCount] = useState<string>(
    String(existingReport?.student_count ?? 0)
  );
  const [facultyCount, setFacultyCount] = useState<string>(
    String(existingReport?.faculty_count ?? 0)
  );
  const [externalCount, setExternalCount] = useState<string>(
    String(existingReport?.external_count ?? 0)
  );
  const [summary, setSummary] = useState<string>(existingReport?.summary || "");
  const [outcomes, setOutcomes] = useState<string>(existingReport?.outcomes || "");
  const [evidenceUrl, setEvidenceUrl] = useState<string>(
    existingReport?.evidence_url || ""
  );
  const [mentors, setMentors] = useState<MentorDraft[]>(initialMentors);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalParticipants =
    (Number(studentCount) || 0) +
    (Number(facultyCount) || 0) +
    (Number(externalCount) || 0);

  const addMentorRow = () => {
    setMentors((prev) => [
      ...prev,
      { name: "", roleTitle: "", organization: "", mentorType: "external" },
    ]);
  };

  const updateMentor = (index: number, patch: Partial<MentorDraft>) => {
    setMentors((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, ...patch } : m))
    );
  };

  const removeMentor = (index: number) => {
    setMentors((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (summary.trim().length < 20) {
      setError("NAAC/NBA summary must be at least 20 characters.");
      return;
    }
    if (outcomes.trim().length < 10) {
      setError("Key outcomes must be at least 10 characters.");
      return;
    }

    const cleanedMentors = mentors
      .map((m) => ({
        name: m.name.trim(),
        roleTitle: m.roleTitle.trim(),
        organization: m.organization.trim(),
        mentorType: m.mentorType,
      }))
      .filter((m) => m.name || m.roleTitle || m.organization);

    for (const m of cleanedMentors) {
      if (m.name.length < 2 || m.roleTitle.length < 2 || m.organization.length < 2) {
        setError("Each confirmed mentor must include Name, Role/Designation, and Organization.");
        return;
      }
    }

    try {
      setSubmitting(true);
      const res = await apiClient.post<{ success: boolean; status: string }>(
        `/api/workspace/events/${event.id}/report`,
        {
          actualFundUsed: Number(actualFundUsed) || 0,
          fundingSource,
          fundNotes: fundNotes.trim() || null,
          studentCount: Math.max(0, Math.trunc(Number(studentCount) || 0)),
          facultyCount: Math.max(0, Math.trunc(Number(facultyCount) || 0)),
          externalCount: Math.max(0, Math.trunc(Number(externalCount) || 0)),
          summary: summary.trim(),
          outcomes: outcomes.trim(),
          evidenceUrl: evidenceUrl.trim() || null,
          confirmedMentors: cleanedMentors,
        }
      );
      onSuccess(res.status);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit closure report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={event.title}
      description={
        event.reference_number
          ? `Post-event NAAC/NBA closure report · ${event.reference_number}`
          : "Post-event NAAC/NBA closure report"
      }
      maxWidth="2xl"
      disabled={submitting}
      className="max-h-[92vh] flex flex-col"
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
          <FileCheck2 className="w-4 h-4" aria-hidden="true" />
        </div>
      }
    >
        {/* Form */}
        <form onSubmit={handleSubmit} className="max-h-[68vh] overflow-y-auto pr-1 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          {/* Attendance */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-zinc-500" />
                <span>Attendance Breakdown</span>
              </label>
              <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 font-semibold">
                Total: {totalParticipants}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="closure-student-count" className="block text-[11px] text-zinc-500 mb-1">Students</label>
                <input
                  id="closure-student-count"
                  type="number"
                  min={0}
                  value={studentCount}
                  onChange={(e) => setStudentCount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="closure-faculty-count" className="block text-[11px] text-zinc-500 mb-1">Faculty</label>
                <input
                  id="closure-faculty-count"
                  type="number"
                  min={0}
                  value={facultyCount}
                  onChange={(e) => setFacultyCount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="closure-external-count" className="block text-[11px] text-zinc-500 mb-1">External</label>
                <input
                  id="closure-external-count"
                  type="number"
                  min={0}
                  value={externalCount}
                  onChange={(e) => setExternalCount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Financials */}
          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-zinc-500" />
              <span>Actual Funds Used (Estimated: ₹{Number(event.estimated_budget || 0).toLocaleString("en-IN")})</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="closure-actual-fund" className="block text-[11px] text-zinc-500 mb-1">Total Fund Used (INR)</label>
                <input
                  id="closure-actual-fund"
                  type="number"
                  min={0}
                  step="0.01"
                  value={actualFundUsed}
                  onChange={(e) => setActualFundUsed(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="closure-funding-source" className="block text-[11px] text-zinc-500 mb-1">Funding Source</label>
                <select
                  id="closure-funding-source"
                  value={fundingSource}
                  onChange={(e) => setFundingSource(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  {FUNDING_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <input
              id="closure-fund-notes"
              aria-label="Optional spending notes"
              type="text"
              value={fundNotes}
              onChange={(e) => setFundNotes(e.target.value)}
              placeholder="Optional spending notes (e.g. hospitality, speaker honorarium)"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* Confirmed Mentors / Resource Persons */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-800">
                Confirmed Mentors / Resource Persons
              </label>
              <button
                type="button"
                onClick={addMentorRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-[11px] font-medium text-zinc-700 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Mentor</span>
              </button>
            </div>
            {mentors.length === 0 ? (
              <p className="text-xs text-zinc-400 italic">
                No confirmed mentors added. Click &quot;Add Mentor&quot; if external/internal speakers participated.
              </p>
            ) : (
              <div className="space-y-2">
                {mentors.map((mentor, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/50 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={mentor.name}
                      onChange={(e) => updateMentor(idx, { name: e.target.value })}
                      placeholder="Full name…"
                      aria-label={`Mentor ${idx + 1} full name`}
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={mentor.roleTitle}
                      onChange={(e) => updateMentor(idx, { roleTitle: e.target.value })}
                      placeholder="Designation…"
                      aria-label={`Mentor ${idx + 1} designation`}
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={mentor.organization}
                      onChange={(e) => updateMentor(idx, { organization: e.target.value })}
                      placeholder="Organization…"
                      aria-label={`Mentor ${idx + 1} organization`}
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs"
                    />
                    <select
                      value={mentor.mentorType}
                      aria-label={`Mentor ${idx + 1} type`}
                      onChange={(e) =>
                        updateMentor(idx, {
                          mentorType: e.target.value === "internal" ? "internal" : "external",
                        })
                      }
                      className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs"
                    >
                      <option value="external">External</option>
                      <option value="internal">Internal</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeMentor(idx)}
                      className="sm:col-span-1 p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer justify-self-end"
                      aria-label={`Remove mentor ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* NAAC/NBA Summary & Outcomes */}
          <div className="space-y-3">
            <div>
              <label htmlFor="closure-summary" className="block text-xs font-semibold text-zinc-800 mb-1">
                NAAC / NBA Event Summary *
              </label>
              <textarea
                id="closure-summary"
                rows={3}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Summarize session flow, topics covered, and key highlights (min 20 chars)…"
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="closure-outcomes" className="block text-xs font-semibold text-zinc-800 mb-1">
                Key Outcomes & Learning Impact *
              </label>
              <textarea
                id="closure-outcomes"
                rows={2}
                required
                value={outcomes}
                onChange={(e) => setOutcomes(e.target.value)}
                placeholder="Describe measurable student/faculty outcomes (min 10 chars)…"
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="closure-evidence-url" className="block text-xs font-semibold text-zinc-800 mb-1">
                Photos / Attendance Sheet Link (Optional)
              </label>
              <input
                id="closure-evidence-url"
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://drive.google.com/…"
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer active:scale-[0.98]"
            >
              {submitting ? "Submitting…" : existingReport ? "Update & resubmit report" : "Submit closure report"}
            </button>
          </div>
        </form>
    </Modal>
  );
}
