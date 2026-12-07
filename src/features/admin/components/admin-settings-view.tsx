"use client";

import { useState, useEffect } from "react";
import { Save } from "lucide-react";
import type { CollegeSettings } from "@/types/database";
import { Select } from "@/components/ui/select";
import { TimePicker } from "@/components/ui/time-picker";

interface AdminSettingsViewProps {
  settings: CollegeSettings | null;
  onSaveSettings: (data: {
    collegeName: string;
    shortCode: string;
    letterheadSubtitle: string;
    logoUrl: string;
    academicYearStartMonth: number;
    timezone: string;
    allowSundays: boolean;
    campusOpenTime: string | null;
    campusCloseTime: string | null;
  }) => Promise<void>;
  isSaving?: boolean;
}

const MONTH_OPTIONS = [
  { value: "1", label: "January (Jan – Dec)" },
  { value: "4", label: "April (Apr – Mar)" },
  { value: "6", label: "June (Jun – May)" },
  { value: "7", label: "July (Jul – Jun • Standard)" },
  { value: "8", label: "August (Aug – Jul)" },
];

export function AdminSettingsView({
  settings,
  onSaveSettings,
  isSaving = false,
}: AdminSettingsViewProps) {
  const [collegeName, setCollegeName] = useState("");
  const [shortCode, setShortCode] = useState("AISAT");
  const [letterheadSubtitle, setLetterheadSubtitle] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [academicYearStartMonth, setAcademicYearStartMonth] = useState("7");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [allowSundays, setAllowSundays] = useState(false);
  const [campusOpenTime, setCampusOpenTime] = useState("08:00");
  const [campusCloseTime, setCampusCloseTime] = useState("18:00");
  const [hoursError, setHoursError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setCollegeName(settings.college_name || "");
      setShortCode(settings.short_code || "AISAT");
      setLetterheadSubtitle(settings.letterhead_subtitle || "");
      setLogoUrl(settings.logo_url || "");
      setAcademicYearStartMonth(String(settings.academic_year_start_month || 7));
      setTimezone(settings.timezone || "Asia/Kolkata");
      setAllowSundays(settings.allow_sundays ?? false);
      setCampusOpenTime(
        settings.campus_open_time === undefined
          ? "08:00"
          : settings.campus_open_time ?? ""
      );
      setCampusCloseTime(
        settings.campus_close_time === undefined
          ? "18:00"
          : settings.campus_close_time ?? ""
      );
      setHoursError(null);
    }
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const open = campusOpenTime.trim() || null;
    const close = campusCloseTime.trim() || null;
    if ((open && !close) || (!open && close)) {
      setHoursError("Provide both campus open and close times, or clear both to disable.");
      return;
    }
    if (open && close && open >= close) {
      setHoursError("Campus close time must be later than campus open time.");
      return;
    }
    setHoursError(null);

    await onSaveSettings({
      collegeName: collegeName.trim(),
      shortCode: shortCode.trim().toUpperCase(),
      letterheadSubtitle: letterheadSubtitle.trim(),
      logoUrl: logoUrl.trim(),
      academicYearStartMonth: parseInt(academicYearStartMonth, 10) || 7,
      timezone: timezone.trim(),
      allowSundays,
      campusOpenTime: open,
      campusCloseTime: close,
    });
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-white">
      {/* Sticky Section Header */}
      <div className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight">
            College Settings
          </h3>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200/70">
            {shortCode || "AISAT"}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between">
        <div className="divide-y divide-zinc-200/70">
          {/* Section 1: College Identity */}
          <section className="px-4 py-5 sm:px-6 sm:py-6 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,560px)] gap-4 lg:gap-10 items-start">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900">College Identity</h4>
              <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                Controls official notice board headers and the reference code prefix.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="settings-college-name"
                  className="block text-xs font-semibold text-zinc-900 mb-1.5"
                >
                  Official College Name *
                </label>
                <input
                  id="settings-college-name"
                  type="text"
                  required
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-short-code"
                  className="block text-xs font-semibold text-zinc-900 mb-1.5"
                >
                  Reference Prefix *
                </label>
                <input
                  id="settings-short-code"
                  type="text"
                  required
                  value={shortCode}
                  onChange={(e) =>
                    setShortCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))
                  }
                  placeholder="AISAT"
                  spellCheck={false}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-mono font-bold text-zinc-900 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
              </div>
            </div>
          </section>

          {/* Section 2: A4 Letterhead & Branding */}
          <section className="px-4 py-5 sm:px-6 sm:py-6 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,560px)] gap-4 lg:gap-10 items-start">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900">
                A4 Letterhead &amp; Branding
              </h4>
              <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                Appears on generated event closure dossiers and summary registers.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="settings-letterhead-subtitle"
                  className="block text-xs font-semibold text-zinc-900 mb-1.5"
                >
                  Letterhead Subtitle
                </label>
                <input
                  id="settings-letterhead-subtitle"
                  type="text"
                  value={letterheadSubtitle}
                  onChange={(e) => setLetterheadSubtitle(e.target.value)}
                  placeholder="e.g. Affiliated to APJ Abdul Kalam Technological University"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-logo-url"
                  className="block text-xs font-semibold text-zinc-900 mb-1.5"
                >
                  College Logo URL (for A4 Dossiers)
                </label>
                <input
                  id="settings-logo-url"
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://…"
                  spellCheck={false}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs text-zinc-900 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Academic Calendar */}
          <section className="px-4 py-5 sm:px-6 sm:py-6 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,560px)] gap-4 lg:gap-10 items-start">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900">Academic Calendar</h4>
              <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                Controls academic year rollover and campus scheduling timezone.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Academic Year Start Month"
                value={academicYearStartMonth}
                onChange={setAcademicYearStartMonth}
                options={MONTH_OPTIONS}
              />

              <div>
                <label
                  htmlFor="settings-timezone"
                  className="block text-xs font-semibold text-zinc-900 mb-1.5"
                >
                  Timezone *
                </label>
                <input
                  id="settings-timezone"
                  type="text"
                  required
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  spellCheck={false}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs font-mono text-zinc-900 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
              </div>
            </div>
          </section>
          {/* Section 4: Scheduling Policy (Advisory Flags) */}
          <section className="px-4 py-5 sm:px-6 sm:py-6 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,560px)] gap-4 lg:gap-10 items-start">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900">Scheduling Policy</h4>
              <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                Flags Sunday or after-hours event proposals with an advisory warning without blocking submission.
              </p>
            </div>

            <div className="space-y-4">
              <label className="flex items-start gap-3 p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSundays}
                  onChange={(e) => setAllowSundays(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="text-xs">
                  <span className="font-semibold text-zinc-900 block">
                    Allow Sunday Scheduling Without Warning
                  </span>
                  <span className="text-zinc-500">
                    When unchecked, events proposed on Sundays are flagged in the Schedule step.
                  </span>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TimePicker
                  label="Campus Open Time"
                  value={campusOpenTime}
                  onChange={(val) => {
                    setCampusOpenTime(val);
                    setHoursError(null);
                  }}
                />
                <TimePicker
                  label="Campus Close Time"
                  value={campusCloseTime}
                  onChange={(val) => {
                    setCampusCloseTime(val);
                    setHoursError(null);
                  }}
                />
              </div>
              {hoursError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {hoursError}
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-zinc-500">
                  {campusOpenTime && campusCloseTime
                    ? `Events starting before ${campusOpenTime}, ending after ${campusCloseTime}, or running overnight are flagged as after-hours.`
                    : "Campus operating hours check is disabled when open/close times are cleared."}
                </p>
                {(campusOpenTime || campusCloseTime) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCampusOpenTime("");
                      setCampusCloseTime("");
                      setHoursError(null);
                    }}
                    className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 underline shrink-0 cursor-pointer"
                  >
                    Clear hours
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Sticky/Bottom Save Bar */}
        <div className="px-4 py-3.5 sm:px-6 bg-zinc-50/80 border-t border-zinc-200/80 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono text-zinc-500">
            Preview Ref: {shortCode || "AISAT"}/2026-27/CSE/001
          </span>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isSaving ? "Saving…" : "Save Settings"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
