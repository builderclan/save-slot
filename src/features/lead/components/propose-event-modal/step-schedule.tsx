"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Globe,
  MapPin,
  Sparkles,
  Users,
} from "lucide-react";
import { Select, DatePicker, TimePicker } from "@/components/ui";
import { ConflictCheckResult, SafeSlotSuggestion, Venue } from "@/types/database";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";
import {
  addDaysToDateKey,
  getCampusDateParts,
} from "@/lib/conflicts/timezone";
import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import { VenueDayTimeline } from "./venue-day-timeline";

interface StepScheduleProps {
  venues: Venue[];
  venueId: string;
  setVenueId: (id: string) => void;
  isVirtual?: boolean;
  setIsVirtual?: (val: boolean) => void;
  virtualLink?: string;
  setVirtualLink?: (val: string) => void;
  dateStr: string;
  setDateStr: (date: string) => void;
  startTimeStr: string;
  setStartTimeStr: (time: string) => void;
  endTimeStr: string;
  setEndTimeStr: (time: string) => void;
  isOvernight: boolean;
  endsNextDay?: boolean;
  setEndsNextDay?: (value: boolean) => void;
  checkingConflict: boolean;
  conflictResult: ConflictCheckResult | null;
  conflictError?: string | null;
  leadTimeEnabled?: boolean;
  leadTimeDays?: number;
  campusTimezone?: string;
  onRetryConflictCheck?: () => void;
  onApplySafeSlot: (slot: SafeSlotSuggestion) => void;
  onClearErrors: () => void;
  errors?: Record<string, string>;
}

export function StepSchedule({
  venues,
  venueId,
  setVenueId,
  isVirtual = false,
  setIsVirtual,
  virtualLink = "",
  setVirtualLink,
  dateStr,
  setDateStr,
  startTimeStr,
  setStartTimeStr,
  endTimeStr,
  setEndTimeStr,
  isOvernight,
  endsNextDay,
  setEndsNextDay,
  checkingConflict,
  conflictResult,
  conflictError,
  leadTimeEnabled = true,
  leadTimeDays = DEFAULT_LEAD_TIME_DAYS,
  campusTimezone = DEFAULT_CAMPUS_TIMEZONE,
  onRetryConflictCheck,
  onApplySafeSlot,
  onClearErrors,
  errors = {},
}: StepScheduleProps) {
  const effectiveLeadEnabled =
    conflictResult?.leadTimeEnabled ?? leadTimeEnabled;
  const effectiveLeadDays =
    conflictResult?.requiredLeadTimeDays ?? leadTimeDays;
  const campusTodayKey = getCampusDateParts(
    new Date(),
    campusTimezone,
  ).dateKey;
  const minDateKey = effectiveLeadEnabled
    ? addDaysToDateKey(campusTodayKey, effectiveLeadDays)
    : campusTodayKey;
  const overnightEnabled = endsNextDay ?? isOvernight;
  const hasInvalidDuration = Boolean(
    startTimeStr && endTimeStr && !overnightEnabled && endTimeStr <= startTimeStr
  );
  const durationLabel = (() => {
    if (!startTimeStr || !endTimeStr || hasInvalidDuration) return null;
    const [sh, sm] = startTimeStr.split(":").map(Number);
    const [eh, em] = endTimeStr.split(":").map(Number);
    if (![sh, sm, eh, em].every(Number.isFinite)) return null;
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em + (overnightEnabled ? 24 * 60 : 0);
    const diff = endMins - startMins;
    if (diff <= 0) return null;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
    if (hrs > 0) return `${hrs}h`;
    return `${mins}m`;
  })();

  return (
    <div className="space-y-4 sm:space-y-6">
      {setIsVirtual && (
        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200/90 bg-zinc-50/60 hover:bg-zinc-50 cursor-pointer transition-colors">
          <input
            type="checkbox"
            checked={isVirtual}
            onChange={(e) => setIsVirtual(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500/30"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              <span>Online / Virtual event</span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              No physical campus room will be reserved or conflict-checked.
            </p>
          </div>
        </label>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
        {/* Target Campus Venue or Virtual Link */}
        {isVirtual ? (
          <div>
            <label
              htmlFor="virtual-meeting-link"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              Meeting Link <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <input
              id="virtual-meeting-link"
              type="url"
              aria-invalid={Boolean(errors.virtualLink)}
              value={virtualLink}
              onChange={(e) => {
                setVirtualLink?.(e.target.value);
                onClearErrors();
              }}
              placeholder="https://meet.google.com/…"
              className={`w-full h-10 px-4 rounded-lg border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none transition-colors ${
                errors.virtualLink
                  ? "border-rose-600 bg-rose-50/30 focus:ring-2 focus:ring-rose-500/20"
                  : "border-zinc-200 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              }`}
            />
            {errors.virtualLink && (
              <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{errors.virtualLink}</span>
              </p>
            )}
          </div>
        ) : (
          <div>
            <Select
              label="Target Campus Venue"
              leftIcon={<MapPin className="w-3.5 h-3.5" />}
              value={venueId}
              onChange={(val) => setVenueId(val)}
              options={venues.map((v) => ({
                value: v.id,
                label: v.name,
                description: `${v.capacity} seats • ${v.building || "Campus"}`,
              }))}
            />
          </div>
        )}

        {/* Event Date */}
        <div>
          <DatePicker
            label="Event Date"
            badge={
              <span className="text-[11px] text-zinc-400 font-normal">
                {effectiveLeadEnabled
                  ? `≥ ${effectiveLeadDays} day${effectiveLeadDays === 1 ? "" : "s"} notice`
                  : "No notice limit"}
              </span>
            }
            minDate={minDateKey}
            leadTimeEnabled={effectiveLeadEnabled}
            leadTimeDays={effectiveLeadDays}
            timezone={campusTimezone}
            value={dateStr}
            onChange={(val) => setDateStr(val)}
          />
        </div>

        {/* Start & End Times in 2 columns */}
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-2 sm:gap-4">
          <div>
            <TimePicker
              label="Start Time"
              value={startTimeStr}
              onChange={(val) => setStartTimeStr(val)}
            />
          </div>

          <div>
            <TimePicker
              label="End Time"
              badge={
                overnightEnabled ? (
                  <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 border border-indigo-200/70 px-1 py-0.2 rounded-md">
                    +1d
                  </span>
                ) : undefined
              }
              value={endTimeStr}
              onChange={(val) => {
                setEndTimeStr(val);
                onClearErrors();
              }}
            />
          </div>

          <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {setEndsNextDay ? (
              <label className="inline-flex items-center gap-2 text-xs text-zinc-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overnightEnabled}
                  onChange={(e) => {
                    setEndsNextDay(e.target.checked);
                    onClearErrors();
                  }}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500/40"
                />
                <span>Ends next day (overnight event)</span>
              </label>
            ) : (
              <span />
            )}
            {durationLabel && (
              <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                {overnightEnabled ? `Ends next day • ${durationLabel}` : `Duration: ${durationLabel}`}
              </span>
            )}
          </div>
        </div>
      </div>

        {/* REAL-TIME SAFE SLOT ASSISTANT PANEL */}
        <div className="pt-3 border-t border-zinc-200/80" aria-live="polite">
          {hasInvalidDuration ? (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 text-xs flex items-start gap-2.5 shadow-2xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
              <div className="space-y-0.5">
                <div className="font-semibold text-xs sm:text-sm">Invalid Duration</div>
                <div className="text-xs leading-relaxed opacity-90">
                  {startTimeStr === endTimeStr
                    ? "End time cannot be identical to start time."
                    : "End time is earlier than start time. Choose a later end time, or enable \"Ends next day\" for an overnight event."}
                </div>
              </div>
            </div>
          ) : isVirtual ? (
            <div className="p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 text-emerald-900 text-xs flex items-start gap-2.5 shadow-2xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
              <div className="space-y-0.5">
                <div className="font-semibold text-xs sm:text-sm">No Room Lock Required</div>
                <div className="text-xs leading-relaxed opacity-90">
                  {effectiveLeadEnabled
                    ? `Online events skip physical venue reservation. The ${effectiveLeadDays}-day notice policy still applies at submission.`
                    : "Online events skip physical venue reservation. Advance notice policy is currently disabled."}
                </div>
              </div>
            </div>
          ) : checkingConflict ? (
            <div className="p-3.5 rounded-xl border border-zinc-200/90 bg-white text-xs text-zinc-500 flex items-center gap-2 shadow-2xs">
              <div className="w-4 h-4 border-2 border-zinc-300 border-t-indigo-600 rounded-full animate-spin" aria-hidden="true" />
              <span>Checking room availability…</span>
            </div>
          ) : conflictError ? (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 text-xs flex items-start justify-between gap-3 shadow-2xs"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-xs sm:text-sm">Availability Check Failed</div>
                  <div className="text-xs leading-relaxed opacity-90">{conflictError}</div>
                </div>
              </div>
              {onRetryConflictCheck && (
                <button
                  type="button"
                  onClick={onRetryConflictCheck}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-100/60 text-xs font-semibold text-rose-800 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                >
                  Retry
                </button>
              )}
            </div>
          ) : conflictResult ? (
            <div className="space-y-3">
              {conflictResult.dayBookings && (
                <VenueDayTimeline
                  venueName={venues.find((v) => v.id === venueId)?.name}
                  dateStr={dateStr}
                  startTimeStr={startTimeStr}
                  endTimeStr={endTimeStr}
                  isOvernight={overnightEnabled}
                  dayBookings={conflictResult.dayBookings}
                  hasConflict={Boolean(
                    conflictResult.hasConflict ||
                      conflictResult.severity === "blocker",
                  )}
                  hasWarning={Boolean(
                    conflictResult.hasAudienceConflict ||
                      conflictResult.hasLeadTimeViolation ||
                      (conflictResult.policyWarnings &&
                        conflictResult.policyWarnings.length > 0),
                  )}
                />
              )}
              {/* Status Banner */}
              {!conflictResult.hasConflict &&
              !conflictResult.hasLeadTimeViolation &&
              !conflictResult.hasAudienceConflict &&
              conflictResult.severity !== "blocker" &&
              !(conflictResult.policyWarnings && conflictResult.policyWarnings.length > 0) ? (
                <div className="p-3.5 rounded-xl border border-emerald-200/90 bg-emerald-50 text-emerald-900 text-xs flex items-center gap-2.5 shadow-2xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Safe Slot Verified:</strong>{" "}
                    {effectiveLeadEnabled
                      ? `Venue is available, no audience clash, and meets the ${effectiveLeadDays}-day notice rule (${conflictResult.leadTimeDays} days ahead).`
                      : `Venue is available and no audience clash detected (${conflictResult.leadTimeDays} days ahead).`}
                  </span>
                </div>
              ) : !conflictResult.hasConflict &&
                !conflictResult.hasLeadTimeViolation &&
                !conflictResult.hasAudienceConflict &&
                conflictResult.severity !== "blocker" ? null : (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 shadow-2xs ${
                    conflictResult.hasConflict || conflictResult.severity === "blocker"
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  {conflictResult.hasConflict || conflictResult.severity === "blocker" ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  ) : conflictResult.hasAudienceConflict ? (
                    <Users className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  )}
                  <div className="flex-1 space-y-1">
                    <div className="font-semibold text-xs sm:text-sm">
                      {conflictResult.reasons?.some((r) => r.code === "VENUE_INACTIVE")
                        ? "Venue Unavailable"
                        : conflictResult.reasons?.some((r) => r.code === "VENUE_NOT_FOUND")
                        ? "Venue Not Found"
                        : conflictResult.reasons?.some((r) => r.code === "PAST_DATE")
                        ? "Past Date Selected"
                        : conflictResult.reasons?.some((r) => r.code === "VENUE_SOFT_HOLD") &&
                          !conflictResult.reasons?.some((r) => r.code === "VENUE_HARD_CONFLICT")
                        ? "Tentative Hold in Venue"
                        : conflictResult.hasConflict
                        ? "Venue Already Booked"
                        : conflictResult.hasAudienceConflict
                        ? "Audience Overlap with Another Event"
                        : "Short Advance Notice"}
                    </div>
                    <div className="text-xs leading-relaxed opacity-90">
                      {conflictResult.message}
                    </div>
                    {conflictResult.hasAudienceConflict && !conflictResult.hasConflict && (
                      <div className="text-[11px] font-medium text-amber-800 bg-amber-100/70 px-2 py-1 rounded-md inline-block mt-1">
                        Note: You may still submit, but choosing a recommended slot below avoids splitting student attendance.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Advisory Scheduling Policy Flags (Sunday / After-Hours — non-blocking) */}
              {conflictResult.policyWarnings && conflictResult.policyWarnings.length > 0 && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2.5 shadow-2xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div className="space-y-1">
                    <div className="font-semibold text-xs sm:text-sm">
                      Campus Scheduling Policy Notice
                    </div>
                    <ul className="space-y-0.5 text-xs leading-relaxed opacity-90 list-disc pl-4">
                      {conflictResult.policyWarnings.map((warning, i) => (
                        <li key={i}>{warning}</li>
                      ))}
                    </ul>
                    <div className="text-[11px] font-medium text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-md inline-block">
                      Advisory only — you may still proceed with this slot.
                    </div>
                  </div>
                </div>
              )}

              {/* Safe Slot Suggestions */}
              {conflictResult.safeSlots && conflictResult.safeSlots.length > 0 && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-zinc-700 mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    <span>Recommended safe slots (1-click apply)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {conflictResult.safeSlots.map((slot) => (
                      <button
                        key={`${slot.venue_id}-${slot.start_time}`}
                        type="button"
                        onClick={() => onApplySafeSlot(slot)}
                        className="text-left p-3 rounded-xl border border-zinc-200/90 bg-white hover:border-indigo-600 hover:shadow-xs transition-colors text-xs cursor-pointer group shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                      >
                        <div className="font-bold text-zinc-900 flex items-center justify-between">
                          <span>{slot.label}</span>
                          <ArrowRight className="w-3 h-3 text-zinc-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                        </div>
                        <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                          {slot.venue_name}
                        </div>
                        <div className="text-[11px] text-zinc-600 mt-1 leading-snug">
                          {slot.reason}
                        </div>
                        {slot.fixes && slot.fixes.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {slot.fixes.slice(0, 2).map((fix) => (
                              <span
                                key={fix}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] font-medium text-zinc-600"
                              >
                                {fix}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
  );
}
