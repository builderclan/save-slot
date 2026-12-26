"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  X,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Check,
} from "lucide-react";
import { format, addDays, parseISO } from "date-fns";
import {
  ConflictCheckResult,
  SafeSlotSuggestion,
  EventCategory,
  EventAudience,
} from "@/types/database";
import {
  DEFAULT_STUDENT_AUDIENCE,
  formatAudienceLabels,
  legacyAudienceToSelection,
} from "@/lib/conflicts/audience";
import { conflictsApi } from "@/features/conflicts/api";
import { workspaceApi } from "@/features/events/api";
import {
  CoHostEntityInput,
  EventMentorInput,
  PRESET_COVERS,
  ProposeEventModalProps,
} from "./types";
import { StepBasics } from "./step-basics";
import { StepAudience } from "./step-audience";
import { StepSchedule } from "./step-schedule";
import { StepPoster } from "./step-poster";

const STEP_LABELS = [
  "Basics",
  "Audience & Co-Hosts",
  "Schedule & Venue",
  "Budget & Poster",
] as const;

export { type ProposeEventModalProps } from "./types";

export function ProposeEventModal({
  venues,
  communityId,
  communityName,
  departmentId,
  departments = [],
  teamDepartments = [],
  communities = [],
  leadCommunities = [],
  overdueCount = 0,
  initialEvent,
  mode = "create",
  onClose,
  onSuccess,
}: ProposeEventModalProps) {
  const isEditMode =
    mode === "edit" || (mode !== "duplicate" && Boolean(initialEvent));
  const isDuplicateMode = mode === "duplicate" && Boolean(initialEvent);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const canChooseCommunity = leadCommunities.length > 0 || Boolean(communityId);
  const canChooseDepartment = teamDepartments.length > 0 || Boolean(departmentId);

  const initialOrigin: "community" | "department" =
    initialEvent?.origin_type === "department"
      ? "department"
      : initialEvent?.origin_type === "community"
      ? "community"
      : !canChooseCommunity && canChooseDepartment
      ? "department"
      : "community";

  const [originType, setOriginType] = useState<"community" | "department">(initialOrigin);
  const [hostCommunityId, setHostCommunityId] = useState<string>(
    initialEvent?.community_id || communityId || leadCommunities[0]?.id || ""
  );
  const [hostDepartmentId, setHostDepartmentId] = useState<string>(
    initialEvent?.department_id || departmentId || teamDepartments[0]?.id || ""
  );
  const [coHosts, setCoHosts] = useState<CoHostEntityInput[]>(() =>
    (initialEvent?.stage2_approvals || [])
      .filter((s) => !s.is_primary)
      .map((s) => ({
        entityType: s.entity_type,
        id: s.entity_type === "community" ? s.community_id || "" : s.department_id || "",
      }))
      .filter((ch) => Boolean(ch.id))
  );

  const initDate =
    isEditMode && initialEvent
      ? format(parseISO(initialEvent.start_time), "yyyy-MM-dd")
      : format(addDays(new Date(), 8), "yyyy-MM-dd");
  const initStartTime = initialEvent
    ? format(parseISO(initialEvent.start_time), "HH:mm")
    : "14:00";
  const initEndTime = initialEvent
    ? format(parseISO(initialEvent.end_time), "HH:mm")
    : "17:00";
  const initEndsNextDay = initialEvent
    ? format(parseISO(initialEvent.end_time), "yyyy-MM-dd") !==
      format(parseISO(initialEvent.start_time), "yyyy-MM-dd")
    : false;

  const [title, setTitle] = useState(
    isDuplicateMode && initialEvent
      ? `${initialEvent.title.slice(0, 248)} (Copy)`
      : initialEvent?.title || ""
  );
  const [category, setCategory] = useState<EventCategory>(initialEvent?.category || "Tech");
  const [audience, setAudience] = useState<EventAudience>(() =>
    initialEvent?.audience ??
    (initialEvent
      ? legacyAudienceToSelection(initialEvent.target_audience, initialEvent.origin_type)
      : { ...DEFAULT_STUDENT_AUDIENCE }),
  );
  const [isVirtual, setIsVirtual] = useState(Boolean(initialEvent?.is_virtual));
  const [virtualLink, setVirtualLink] = useState(initialEvent?.virtual_link || "");
  const [venueId, setVenueId] = useState(
    initialEvent?.venue?.id || initialEvent?.venue_id || venues[0]?.id || ""
  );
  const [dateStr, setDateStr] = useState(initDate);
  const [startTimeStr, setStartTimeStr] = useState(initStartTime);
  const [endTimeStr, setEndTimeStr] = useState(initEndTime);
  const [endsNextDay, setEndsNextDay] = useState(initEndsNextDay);
  const [description, setDescription] = useState(initialEvent?.description || "");
  const [estimatedBudget, setEstimatedBudget] = useState(
    initialEvent?.estimated_budget !== undefined ? String(initialEvent.estimated_budget) : "0"
  );
  const [fundingSource, setFundingSource] = useState(
    initialEvent?.funding_source || "No Cost"
  );
  const [mentors, setMentors] = useState<EventMentorInput[]>(() =>
    (initialEvent?.mentors || [])
      .filter((m) => m.phase === "planned")
      .map((m) => ({
        name: m.name,
        roleTitle: m.role_title,
        organization: m.organization,
        mentorType: m.mentor_type,
      }))
  );
  const [coverImageUrl, setCoverImageUrl] = useState(
    initialEvent?.cover_image_url || PRESET_COVERS[0].url
  );
  const [registrationUrl, setRegistrationUrl] = useState(
    initialEvent?.external_registration_url || ""
  );

  const [stepError, setStepError] = useState<string | null>(null);
  const [checkingConflict, setCheckingConflict] = useState(false);
  const [conflictResult, setConflictResult] = useState<ConflictCheckResult | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [conflictRetryKey, setConflictRetryKey] = useState(0);
  const [submitting, setSubmitting] = useState<"draft" | "submit" | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleToggleCoHost = (entity: CoHostEntityInput) => {
    setCoHosts((prev) => {
      const exists = prev.some(
        (ch) => ch.entityType === entity.entityType && ch.id === entity.id
      );
      if (exists) {
        return prev.filter(
          (ch) => !(ch.entityType === entity.entityType && ch.id === entity.id)
        );
      }
      return [...prev, entity];
    });
  };

  const isOvernight = endsNextDay;
  const hasInvalidDuration = Boolean(
    startTimeStr && endTimeStr && !endsNextDay && endTimeStr <= startTimeStr
  );

  const getIsoTimestamps = useCallback(() => {
    try {
      const start = new Date(`${dateStr}T${startTimeStr}:00`);
      let end = new Date(`${dateStr}T${endTimeStr}:00`);
      if (endsNextDay) {
        end = addDays(end, 1);
      }
      return { startIso: start.toISOString(), endIso: end.toISOString() };
    } catch {
      return { startIso: null, endIso: null };
    }
  }, [dateStr, startTimeStr, endTimeStr, endsNextDay]);

  useEffect(() => {
    if (isVirtual || !audience.students && !audience.faculty && !audience.staff) {
      setCheckingConflict(false);
      setConflictResult(null);
      setConflictError(null);
      return;
    }

    if (!venueId || !dateStr || !startTimeStr || !endTimeStr) return;

    if (hasInvalidDuration) {
      setCheckingConflict(false);
      setConflictResult(null);
      setConflictError(null);
      return;
    }

    const { startIso, endIso } = getIsoTimestamps();
    if (!startIso || !endIso) return;

    let isCurrent = true;
    setCheckingConflict(true);
    setConflictError(null);

    const timer = setTimeout(async () => {
      try {
        const data = await conflictsApi.check({
          venueId,
          startTime: startIso,
          endTime: endIso,
          category,
          audience,
          excludeEventId: isEditMode ? initialEvent?.id : undefined,
        });

        if (isCurrent) {
          setConflictResult(data);
          setConflictError(null);
        }
      } catch (err) {
        console.error("Conflict check error:", err);
        if (isCurrent) {
          setConflictResult(null);
          setConflictError(
            err instanceof Error
              ? err.message
              : "Could not verify room availability. Please try again.",
          );
        }
      } finally {
        if (isCurrent) setCheckingConflict(false);
      }
    }, 350);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isVirtual, venueId, dateStr, startTimeStr, endTimeStr, endsNextDay, hasInvalidDuration, category, audience, isEditMode, initialEvent?.id, getIsoTimestamps, conflictRetryKey]);

  const applySafeSlot = (slot: SafeSlotSuggestion) => {
    const start = new Date(slot.start_time);
    const end = new Date(slot.end_time);

    setDateStr(format(start, "yyyy-MM-dd"));
    setStartTimeStr(format(start, "HH:mm"));
    setEndTimeStr(format(end, "HH:mm"));
    setEndsNextDay(
      format(end, "yyyy-MM-dd") !== format(start, "yyyy-MM-dd")
    );
    if (slot.venue_id) {
      setVenueId(slot.venue_id);
    }
    setStepError(null);
    setSubmitError(null);
  };

  const handleNextFromStep1 = () => {
    if (originType === "community" && !hostCommunityId) {
      setStepError("Please select the primary hosting club/community.");
      return;
    }
    if (originType === "department" && !hostDepartmentId) {
      setStepError("Please select the primary hosting department.");
      return;
    }
    if (title.trim().length < 3) {
      setStepError("Please provide an event title (minimum 3 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setStepError("Please provide an event description (minimum 10 characters).");
      return;
    }
    setStepError(null);
    setCurrentStep(2);
  };

  const handleNextFromStep2 = () => {
    if (!audience.students && !audience.faculty && !audience.staff) {
      setStepError("Please select at least one audience group.");
      return;
    }
    setStepError(null);
    setCurrentStep(3);
  };

  const hasScheduleBlocker = isVirtual
    ? !dateStr || !startTimeStr || !endTimeStr || hasInvalidDuration
    : !venueId ||
      !dateStr ||
      !startTimeStr ||
      !endTimeStr ||
      hasInvalidDuration ||
      checkingConflict ||
      Boolean(conflictError) ||
      !conflictResult ||
      conflictResult.severity === "blocker" ||
      Boolean(conflictResult.hasConflict) ||
      Boolean(conflictResult.hasLeadTimeViolation);

  const handleNextFromStep3 = () => {
    if (hasScheduleBlocker) {
      return;
    }
    setStepError(null);
    setSubmitError(null);
    setCurrentStep(4);
  };

  const submitProposal = async (action: "draft" | "submit") => {
    setSubmitting(action);
    setSubmitError(null);

    const { startIso, endIso } = getIsoTimestamps();
    if (!startIso || !endIso) {
      setSubmitError("Invalid date or time selected.");
      setSubmitting(null);
      return;
    }

    const hasIncompleteMentor = mentors.some((m) => {
      const hasAnyField = Boolean(
        m.name.trim() || m.roleTitle.trim() || m.organization.trim()
      );
      const hasAllFields = Boolean(
        m.name.trim() && m.roleTitle.trim() && m.organization.trim()
      );
      return hasAnyField && !hasAllFields;
    });
    if (hasIncompleteMentor) {
      setSubmitError(
        "Complete Name, Designation, and Organization for each mentor row, or remove incomplete rows."
      );
      setSubmitting(null);
      return;
    }

    const cleanedMentors = mentors
      .filter((m) => m.name.trim() && m.roleTitle.trim() && m.organization.trim())
      .map((m) => ({
        ...m,
        name: m.name.trim(),
        roleTitle: m.roleTitle.trim(),
        organization: m.organization.trim(),
      }));

    const filteredCoHosts = coHosts.filter(
      (ch) =>
        !(originType === "community" && ch.entityType === "community" && ch.id === hostCommunityId) &&
        !(originType === "department" && ch.entityType === "department" && ch.id === hostDepartmentId)
    );

    try {
      const payload = {
        originType,
        communityId: originType === "community" ? hostCommunityId : null,
        departmentId: originType === "department" ? hostDepartmentId : null,
        coHosts: filteredCoHosts,
        title: title.trim(),
        category,
        audience,
        isVirtual,
        virtualLink: isVirtual ? virtualLink.trim() || null : null,
        venueId: isVirtual ? null : venueId,
        startTime: startIso,
        endTime: endIso,
        description: description.trim(),
        coverImageUrl: coverImageUrl || null,
        externalRegistrationUrl: registrationUrl || null,
        estimatedBudget: fundingSource === "No Cost" ? 0 : Number(estimatedBudget) || 0,
        fundingSource: fundingSource || "No Cost",
        mentors: cleanedMentors,
        action,
      };

      if (isEditMode && initialEvent) {
        await workspaceApi.update(initialEvent.id, payload);
      } else {
        await workspaceApi.propose(payload);
      }

      onSuccess(action);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(null);
    }
  };

  const selectedVenue = isVirtual
    ? undefined
    : venues.find((v) => v.id === venueId);

  const originLabel = useMemo(() => {
    if (originType === "department") {
      const dept = departments.find((d) => d.id === hostDepartmentId);
      return dept ? `Dept · ${dept.code}` : "Department Event";
    }
    const comm =
      communities.find((c) => c.id === hostCommunityId) ||
      leadCommunities.find((c) => c.id === hostCommunityId);
    return comm ? `${comm.name} (${comm.scope || "internal"})` : communityName || "Community Event";
  }, [originType, departments, hostDepartmentId, leadCommunities, communities, hostCommunityId, communityName]);

  const requestClose = useCallback(() => {
    if (submitting) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [submitting, isDirty, onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        requestClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [requestClose, submitting]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto overscroll-contain">
      <div className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs" onClick={requestClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="propose-event-modal-title"
        className="relative w-full max-w-2xl rounded-2xl border border-zinc-200/90 bg-white text-zinc-900 shadow-2xl overflow-hidden z-10 my-auto flex flex-col max-h-[94vh] sm:max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-zinc-100 flex items-center justify-between gap-2.5 bg-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h2 id="propose-event-modal-title" className="text-sm sm:text-base font-semibold text-zinc-900 tracking-tight truncate">
                {isEditMode
                  ? initialEvent?.status === "needs_reschedule"
                    ? "Reschedule & Resubmit"
                    : initialEvent?.status === "rejected"
                    ? "Revise Proposal"
                    : "Edit Proposal"
                  : "Propose Event"}
              </h2>
              <span className="text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200/60 truncate shrink-0">
                {originLabel}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5 truncate tabular-nums">
              Step {currentStep} of 4 — {STEP_LABELS[currentStep - 1]}
            </p>
          </div>

          <button
            type="button"
            onClick={requestClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1 w-full bg-zinc-100 shrink-0 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-indigo-600 transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${(currentStep / 4) * 100}%` }}
          />
        </div>

        {/* Unsaved Changes Confirmation */}
        {confirmDiscard && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 shrink-0"
          >
            <span className="font-medium">Discard unsaved changes?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="px-2.5 py-1 rounded-lg border border-amber-300/80 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                Keep Editing
              </button>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => {
                  if (!submitting) onClose();
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-xs font-medium text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Feedback Banner */}
        {initialEvent?.rejection_reason && (
          <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-rose-50/90 border border-rose-200/90 text-xs text-rose-950 flex items-start gap-2.5 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <strong className="font-semibold text-rose-900 block">
                {initialEvent.status === "needs_reschedule"
                  ? "College Reschedule Notice:"
                  : "Revision Feedback:"}
              </strong>
              <p className="leading-relaxed text-rose-900/90">{initialEvent.rejection_reason}</p>
            </div>
          </div>
        )}

        {overdueCount > 0 && (currentStep === 1 || currentStep === 4) && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              You have {overdueCount} overdue closure report{overdueCount === 1 ? "" : "s"}. You can save a draft now, but submitting for Stage 2 review is paused until overdue reports are filed.
            </span>
          </div>
        )}

        {stepError && (
          <div
            role="alert"
            aria-live="polite"
            className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2.5 shrink-0"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
            <span>{stepError}</span>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            aria-live="polite"
            className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2.5 shrink-0"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Step Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {currentStep === 1 && (
            <StepBasics
              originType={originType}
              setOriginType={setOriginType}
              canChooseCommunity={canChooseCommunity}
              canChooseDepartment={canChooseDepartment}
              hostCommunityId={hostCommunityId}
              setHostCommunityId={setHostCommunityId}
              hostDepartmentId={hostDepartmentId}
              setHostDepartmentId={setHostDepartmentId}
              leadCommunities={leadCommunities}
              teamDepartments={teamDepartments}
              departments={departments}
              originLabel={originLabel}
              title={title}
              setTitle={setTitle}
              category={category}
              setCategory={setCategory}
              description={description}
              setDescription={setDescription}
              onFieldChange={() => {
                setIsDirty(true);
                setConfirmDiscard(false);
                if (stepError) setStepError(null);
              }}
            />
          )}

          {currentStep === 2 && (
            <StepAudience
              originType={originType}
              hostCommunityId={hostCommunityId}
              hostDepartmentId={hostDepartmentId}
              departments={departments}
              allCommunities={communities}
              audience={audience}
              onAudienceChange={(nextAudience) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setStepError(null);
                setAudience(nextAudience);
              }}
              coHosts={coHosts}
              onToggleCoHost={(entity) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                handleToggleCoHost(entity);
              }}
            />
          )}

          {currentStep === 3 && (
            <StepSchedule
              venues={venues}
              venueId={venueId}
              setVenueId={(id) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setVenueId(id);
              }}
              isVirtual={isVirtual}
              setIsVirtual={(val) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setIsVirtual(val);
              }}
              virtualLink={virtualLink}
              setVirtualLink={(val) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setVirtualLink(val);
              }}
              dateStr={dateStr}
              setDateStr={(d) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setDateStr(d);
              }}
              startTimeStr={startTimeStr}
              setStartTimeStr={(t) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setStartTimeStr(t);
              }}
              endTimeStr={endTimeStr}
              setEndTimeStr={(t) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setEndTimeStr(t);
              }}
              isOvernight={isOvernight}
              endsNextDay={endsNextDay}
              setEndsNextDay={(val) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setEndsNextDay(val);
              }}
              checkingConflict={checkingConflict}
              conflictResult={conflictResult}
              conflictError={conflictError}
              onRetryConflictCheck={() => setConflictRetryKey((k) => k + 1)}
              onApplySafeSlot={(slot) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                applySafeSlot(slot);
              }}
              onClearErrors={() => {
                setStepError(null);
                setSubmitError(null);
              }}
            />
          )}

          {currentStep === 4 && (
            <StepPoster
              title={title}
              description={description}
              category={category}
              dateStr={dateStr}
              startTimeStr={startTimeStr}
              endTimeStr={endTimeStr}
              isOvernight={isOvernight}
              selectedVenue={selectedVenue}
              targetAudience={formatAudienceLabels(audience)}
              originLabel={originLabel}
              coHostCount={coHosts.length}
              estimatedBudget={estimatedBudget}
              setEstimatedBudget={(val) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setEstimatedBudget(val);
              }}
              fundingSource={fundingSource}
              setFundingSource={(val) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setFundingSource(val);
              }}
              mentors={mentors}
              setMentors={(m) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setMentors(m);
              }}
              coverImageUrl={coverImageUrl}
              setCoverImageUrl={(url) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setCoverImageUrl(url);
              }}
              registrationUrl={registrationUrl}
              setRegistrationUrl={(url) => {
                setIsDirty(true);
                setConfirmDiscard(false);
                setRegistrationUrl(url);
              }}
            />
          )}
        </div>

        {/* Navigation Footer */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-zinc-100 bg-zinc-50/50 flex items-center justify-between gap-2.5 shrink-0">
          {currentStep === 1 ? (
            <button
              type="button"
              onClick={requestClose}
              className="px-3.5 sm:px-4 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer shadow-2xs whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                setCurrentStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : 1));
              }}
              className="px-3.5 sm:px-4 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              <span>Back</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            {currentStep >= 2 && (
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => submitProposal("draft")}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                {submitting === "draft" ? "Saving…" : "Save Draft"}
              </button>
            )}

            <button
              type="button"
              onClick={
                currentStep === 1
                  ? handleNextFromStep1
                  : currentStep === 2
                  ? handleNextFromStep2
                  : currentStep === 3
                  ? handleNextFromStep3
                  : () => submitProposal("submit")
              }
              disabled={
                submitting !== null ||
                (currentStep === 3 && hasScheduleBlocker) ||
                (currentStep === 4 && overdueCount > 0)
              }
              className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium text-xs transition-colors flex items-center gap-1.5 sm:gap-2 shadow-2xs cursor-pointer active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              {submitting === "submit" ? (
                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <span className="hidden sm:inline">
                    {currentStep === 1
                      ? "Continue to Audience"
                      : currentStep === 2
                      ? "Continue to Schedule"
                      : currentStep === 3
                      ? "Continue to Budget & Poster"
                      : isEditMode
                      ? "Resubmit for Stage 2"
                      : "Submit for Stage 2"}
                  </span>
                  <span className="sm:hidden">
                    {currentStep === 1
                      ? "Next: Audience"
                      : currentStep === 2
                      ? "Next: Schedule"
                      : currentStep === 3
                      ? "Next: Poster"
                      : isEditMode
                      ? "Resubmit"
                      : "Submit"}
                  </span>
                  {currentStep === 4 ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
