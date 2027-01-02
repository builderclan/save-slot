"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Save } from "lucide-react";
import type { CollegeSettings } from "@/types/database";
import { Select } from "@/components/ui/select";
import { TimePicker } from "@/components/ui/time-picker";
import {
  DEFAULT_LEAD_TIME_DAYS,
  MAX_LEAD_TIME_DAYS,
  MIN_LEAD_TIME_DAYS,
} from "@/lib/conflicts/constants";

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
    leadTimeEnabled: boolean;
    leadTimeDays?: number;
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

const BASE_TIMEZONES = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST, UTC+05:30)" },
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST, UTC+04:00)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT, UTC+08:00)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
];

function toSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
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

function getPreviewAcademicYear(startMonth: number): string {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const startYear = currentMonth >= startMonth ? currentYear : currentYear - 1;
  const endShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endShort}`;
}

import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";

function getSettingsBaseline(s: CollegeSettings | null) {
  return {
    collegeName: s?.college_name || "",
    shortCode: s?.short_code || "AISAT",
    letterheadSubtitle: s?.letterhead_subtitle || "",
    logoUrl: s?.logo_url || "",
    academicYearStartMonth: String(s?.academic_year_start_month || 7),
    timezone: s?.timezone || DEFAULT_CAMPUS_TIMEZONE,
    allowSundays: s?.allow_sundays ?? false,
    leadTimeEnabled: s?.lead_time_enabled ?? true,
    leadTimeDays: String(s?.lead_time_days ?? DEFAULT_LEAD_TIME_DAYS),
    campusOpenTime:
      s?.campus_open_time === undefined ? "08:00" : s.campus_open_time ?? "",
    campusCloseTime:
      s?.campus_close_time === undefined ? "18:00" : s.campus_close_time ?? "",
  };
}

export function AdminSettingsView({
  settings,
  onSaveSettings,
  isSaving = false,
}: AdminSettingsViewProps) {
  const [collegeName, setCollegeName] = useState("");
  const [shortCode, setShortCode] = useState("AISAT");
  const [letterheadSubtitle, setLetterheadSubtitle] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [academicYearStartMonth, setAcademicYearStartMonth] = useState("7");
  const [timezone, setTimezone] = useState(DEFAULT_CAMPUS_TIMEZONE);
  const [allowSundays, setAllowSundays] = useState(false);
  const [leadTimeEnabled, setLeadTimeEnabled] = useState(true);
  const [leadTimeDays, setLeadTimeDays] = useState(
    String(DEFAULT_LEAD_TIME_DAYS),
  );
  const [leadTimeError, setLeadTimeError] = useState<string | null>(null);
  const [campusOpenTime, setCampusOpenTime] = useState("08:00");
  const [campusCloseTime, setCampusCloseTime] = useState("18:00");
  const [hoursError, setHoursError] = useState<string | null>(null);

  const syncFromSettings = useCallback((s: CollegeSettings | null) => {
    const baseline = getSettingsBaseline(s);
    setCollegeName(baseline.collegeName);
    setShortCode(baseline.shortCode);
    setLetterheadSubtitle(baseline.letterheadSubtitle);
    setLogoUrl(baseline.logoUrl);
    setLogoLoadError(false);
    setAcademicYearStartMonth(baseline.academicYearStartMonth);
    setTimezone(baseline.timezone);
    setAllowSundays(baseline.allowSundays);
    setLeadTimeEnabled(baseline.leadTimeEnabled);
    setLeadTimeDays(baseline.leadTimeDays);
    setLeadTimeError(null);
    setCampusOpenTime(baseline.campusOpenTime);
    setCampusCloseTime(baseline.campusCloseTime);
    setHoursError(null);
  }, []);

  useEffect(() => {
    syncFromSettings(settings);
  }, [settings, syncFromSettings]);

  const isDirty = useMemo(() => {
    const baseline = getSettingsBaseline(settings);
    return (
      collegeName !== baseline.collegeName ||
      shortCode !== baseline.shortCode ||
      letterheadSubtitle !== baseline.letterheadSubtitle ||
      logoUrl !== baseline.logoUrl ||
      academicYearStartMonth !== baseline.academicYearStartMonth ||
      timezone !== baseline.timezone ||
      allowSundays !== baseline.allowSundays ||
      leadTimeEnabled !== baseline.leadTimeEnabled ||
      (leadTimeEnabled && leadTimeDays !== baseline.leadTimeDays) ||
      campusOpenTime !== baseline.campusOpenTime ||
      campusCloseTime !== baseline.campusCloseTime
    );
  }, [
    settings,
    collegeName,
    shortCode,
    letterheadSubtitle,
    logoUrl,
    academicYearStartMonth,
    timezone,
    allowSundays,
    leadTimeEnabled,
    leadTimeDays,
    campusOpenTime,
    campusCloseTime,
  ]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const timezoneOptions = useMemo(() => {
    const customZones = [settings?.timezone, timezone].filter(
      (tz): tz is string =>
        Boolean(tz) && !BASE_TIMEZONES.some((base) => base.value === tz)
    );
    const uniqueCustom = Array.from(new Set(customZones)).map((tz) => ({
      value: tz,
      label: tz,
    }));
    return uniqueCustom.length > 0 ? [...uniqueCustom, ...BASE_TIMEZONES] : BASE_TIMEZONES;
  }, [settings?.timezone, timezone]);

  const safeLogoUrl = useMemo(() => toSafeHttpUrl(logoUrl), [logoUrl]);
  const previewAcademicYear = useMemo(
    () => getPreviewAcademicYear(parseInt(academicYearStartMonth, 10) || 7),
    [academicYearStartMonth]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const open = campusOpenTime.trim() || null;
    const close = campusCloseTime.trim() || null;
    if ((open && !close) || (!open && close)) {
      setHoursError(
        "Provide both campus open and close times, or clear both to disable."
      );
      return;
    }
    if (open && close && open >= close) {
      setHoursError("Campus close time must be later than campus open time.");
      return;
    }
    setHoursError(null);

    let parsedLeadTimeDays: number | undefined;
    if (leadTimeEnabled) {
      const trimmedDays = leadTimeDays.trim();
      const numDays = Number(trimmedDays);
      if (
        !/^\d+$/.test(trimmedDays) ||
        !Number.isInteger(numDays) ||
        numDays < MIN_LEAD_TIME_DAYS ||
        numDays > MAX_LEAD_TIME_DAYS
      ) {
        setLeadTimeError(
          `Enter a whole number between ${MIN_LEAD_TIME_DAYS} and ${MAX_LEAD_TIME_DAYS} days.`,
        );
        return;
      }
      parsedLeadTimeDays = numDays;
    }
    setLeadTimeError(null);

    await onSaveSettings({
      collegeName: collegeName.trim(),
      shortCode: shortCode.trim().toUpperCase(),
      letterheadSubtitle: letterheadSubtitle.trim(),
      logoUrl: logoUrl.trim(),
      academicYearStartMonth: parseInt(academicYearStartMonth, 10) || 7,
      timezone: timezone.trim(),
      allowSundays,
      leadTimeEnabled,
      ...(parsedLeadTimeDays !== undefined
        ? { leadTimeDays: parsedLeadTimeDays }
        : {}),
      campusOpenTime: open,
      campusCloseTime: close,
    });
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-white">
      {/* Sticky 2nd Navbar */}
      <div className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-zinc-900 tracking-tight">
            College Settings
          </h3>
          <span
            translate="no"
            className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600"
          >
            {shortCode || "AISAT"}
          </span>
        </div>
      </div>

      <form id="college-settings-form" onSubmit={handleSubmit} className="flex-1">
        <div className="px-4 sm:px-8 lg:px-12 py-3 sm:py-6 max-w-6xl mx-auto w-full">
          <div className="divide-y divide-zinc-200/70">
            {/* Section 1: College Identity */}
            <section className="py-7 sm:py-9 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 lg:gap-16 xl:gap-24 items-start">
              <div>
                <h4 className="text-sm font-semibold text-zinc-900">College Identity</h4>
                <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                  Controls official notice board headers and the reference code prefix.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="settings-college-name"
                    className="block text-xs font-semibold text-zinc-900 mb-1.5"
                  >
                    Official College Name *
                  </label>
                  <input
                    id="settings-college-name"
                    name="collegeName"
                    autoComplete="off"
                    type="text"
                    required
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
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
                    name="shortCode"
                    autoComplete="off"
                    type="text"
                    required
                    value={shortCode}
                    onChange={(e) =>
                      setShortCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))
                    }
                    placeholder="AISAT"
                    spellCheck={false}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-mono font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  />
                </div>

                <p
                  translate="no"
                  className="sm:col-span-3 text-[11px] font-mono text-zinc-500 tabular-nums"
                >
                  Preview Ref: {shortCode || "AISAT"}/{previewAcademicYear}/CSE/001
                </p>
              </div>
            </section>

            {/* Section 2: A4 Letterhead & Branding */}
            <section className="py-7 sm:py-9 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 lg:gap-16 xl:gap-24 items-start">
              <div>
                <h4 className="text-sm font-semibold text-zinc-900">
                  A4 Letterhead &amp; Branding
                </h4>
                <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                  Appears on generated event closure dossiers and summary registers.
                </p>
              </div>

              <div className="space-y-5">
                <div>
                  <label
                    htmlFor="settings-letterhead-subtitle"
                    className="block text-xs font-semibold text-zinc-900 mb-1.5"
                  >
                    Letterhead Subtitle
                  </label>
                  <input
                    id="settings-letterhead-subtitle"
                    name="letterheadSubtitle"
                    autoComplete="off"
                    type="text"
                    value={letterheadSubtitle}
                    onChange={(e) => setLetterheadSubtitle(e.target.value)}
                    placeholder="e.g. Affiliated to APJ Abdul Kalam Technological University"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-logo-url"
                    className="block text-xs font-semibold text-zinc-900 mb-1.5"
                  >
                    College Logo URL (for A4 Dossiers)
                  </label>
                  <div className="flex items-center gap-3">
                    {safeLogoUrl && !logoLoadError && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={safeLogoUrl}
                        alt="College logo preview"
                        width={36}
                        height={36}
                        onError={() => setLogoLoadError(true)}
                        className="w-9 h-9 rounded-lg border border-zinc-200 bg-zinc-50 object-contain shrink-0"
                      />
                    )}
                    <input
                      id="settings-logo-url"
                      name="logoUrl"
                      autoComplete="off"
                      type="url"
                      value={logoUrl}
                      onChange={(e) => {
                        setLogoUrl(e.target.value);
                        setLogoLoadError(false);
                      }}
                      placeholder="https://…"
                      spellCheck={false}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3: Academic Calendar */}
            <section className="py-7 sm:py-9 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 lg:gap-16 xl:gap-24 items-start">
              <div>
                <h4 className="text-sm font-semibold text-zinc-900">Academic Calendar</h4>
                <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                  Controls academic year rollover and campus scheduling timezone.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Select
                  label="Academic Year Start Month"
                  value={academicYearStartMonth}
                  onChange={setAcademicYearStartMonth}
                  options={MONTH_OPTIONS}
                />

                <Select
                  label="Timezone *"
                  value={timezone}
                  onChange={setTimezone}
                  options={timezoneOptions}
                />
              </div>
            </section>

            {/* Section 4: Scheduling Policy (Advisory Flags) */}
            <section className="py-7 sm:py-9 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 lg:gap-16 xl:gap-24 items-start">
              <div>
                <h4 className="text-sm font-semibold text-zinc-900">Scheduling Policy</h4>
                <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                  Flags Sunday or after-hours event proposals with an advisory warning without blocking submission.
                </p>
              </div>

              <div className="space-y-5">
                <div className="space-y-3 pb-5 border-b border-zinc-200/70">
                  <label className="flex items-start gap-3 py-1 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={leadTimeEnabled}
                      onChange={(e) => {
                        setLeadTimeEnabled(e.target.checked);
                        setLeadTimeError(null);
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                    />
                    <div className="text-xs">
                      <span className="font-semibold text-zinc-900 block">
                        Enforce Advance Notice Period
                      </span>
                      <span className="text-zinc-500">
                        When unchecked, organizers can submit same-day or short-notice events. Past dates, venue conflicts, and overdue closure reports remain blocked.
                      </span>
                    </div>
                  </label>

                  <div className="max-w-xs pl-7">
                    <label
                      htmlFor="settings-lead-time-days"
                      className={`block text-xs font-semibold mb-1.5 ${
                        leadTimeEnabled ? "text-zinc-900" : "text-zinc-400"
                      }`}
                    >
                      Minimum Notice Period (Days)
                    </label>
                    <input
                      id="settings-lead-time-days"
                      name="leadTimeDays"
                      type="text"
                      inputMode="numeric"
                      disabled={!leadTimeEnabled}
                      value={leadTimeDays}
                      onChange={(e) => {
                        setLeadTimeDays(e.target.value);
                        setLeadTimeError(null);
                      }}
                      placeholder="7"
                      className={`w-full px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium tabular-nums focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 ${
                        leadTimeEnabled
                          ? "border-zinc-200/90 bg-white text-zinc-900"
                          : "border-zinc-200 bg-zinc-50 text-zinc-400 cursor-not-allowed"
                      }`}
                    />
                    {leadTimeError ? (
                      <p
                        role="alert"
                        aria-live="polite"
                        className="mt-1.5 text-xs font-medium text-rose-600"
                      >
                        {leadTimeError}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {leadTimeEnabled
                          ? `Whole number between ${MIN_LEAD_TIME_DAYS} and ${MAX_LEAD_TIME_DAYS} days (default: ${DEFAULT_LEAD_TIME_DAYS}).`
                          : "Saved day count is preserved while notice enforcement is turned off."}
                      </p>
                    )}
                  </div>
                </div>

                <label className="flex items-start gap-3 py-1 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={allowSundays}
                    onChange={(e) => setAllowSundays(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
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
                  <p
                    role="alert"
                    aria-live="polite"
                    className="text-xs font-medium text-rose-600"
                  >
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
                      className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 underline shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded"
                    >
                      Clear hours
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>

        {isDirty && (
          <div className="sticky bottom-4 z-30 mx-auto w-fit max-w-[calc(100%-1.5rem)] my-4 px-2">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 rounded-2xl border border-zinc-200/90 bg-white/95 backdrop-blur-md shadow-lg shadow-zinc-900/10">
              <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap pl-0.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                <span>Unsaved changes</span>
              </span>
              <div className="hidden sm:block h-4 w-px bg-zinc-200 shrink-0" aria-hidden="true" />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => syncFromSettings(settings)}
                  className="px-3 py-1.5 h-8 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 whitespace-nowrap"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-3.5 py-1.5 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSaving ? "Saving…" : "Save Settings"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
