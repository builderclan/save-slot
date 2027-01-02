"use client";

import Image from "next/image";
import { format, parseISO } from "date-fns";
import {
  DEFAULT_CAMPUS_TIMEZONE,
  differenceInCampusCalendarDays,
} from "@/lib/conflicts/timezone";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";
import {
  formatAudienceLabels,
  legacyAudienceToSelection,
} from "@/lib/conflicts/audience";
import {
  Check,
  Calendar,
  Clock,
  Eye,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Users,
  Loader2,
} from "lucide-react";
import { CampusEvent, ConflictCheckResult } from "@/types/database";
import { CategoryBadge } from "@/features/events/components/category-badge";
import { Button } from "@/components/ui/button";

export const CATEGORY_DEFAULT_IMAGES: Record<string, string> = {
  Tech: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=800&auto=format&fit=crop&q=80",
  Arts: "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=800&auto=format&fit=crop&q=80",
  Career: "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?w=800&auto=format&fit=crop&q=80",
  Social: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800&auto=format&fit=crop&q=80",
  Sports: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&auto=format&fit=crop&q=80",
  Academic: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=800&auto=format&fit=crop&q=80",
  Workshop: "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=800&auto=format&fit=crop&q=80",
};

function getQueueNoticeBadge(
  leadNotice: number,
  isSelected: boolean,
  checkingActiveConflict: boolean,
  activeConflictResult: ConflictCheckResult | null,
  leadTimeEnabled: boolean,
  leadTimeDays: number,
): { label: string; className: string } {
  if (isSelected && !checkingActiveConflict && activeConflictResult) {
    if (activeConflictResult.hasConflict) {
      return {
        label: "Conflict",
        className: "text-rose-800 bg-rose-50 border-rose-200",
      };
    }
    if (activeConflictResult.severity === "blocker") {
      return {
        label: "Blocked",
        className: "text-rose-800 bg-rose-50 border-rose-200",
      };
    }
    if (activeConflictResult.hasAudienceConflict) {
      return {
        label: "Overlap",
        className: "text-amber-800 bg-amber-50 border-amber-200",
      };
    }
    if (activeConflictResult.hasLeadTimeViolation) {
      return {
        label: `${activeConflictResult.leadTimeDays ?? leadNotice}d notice`,
        className: "text-amber-800 bg-amber-50 border-amber-200",
      };
    }
    if ((activeConflictResult.policyWarnings?.length ?? 0) > 0) {
      return {
        label: "Policy notice",
        className: "text-amber-800 bg-amber-50 border-amber-200",
      };
    }
    return {
      label: "✓ Safe Slot",
      className: "text-emerald-800 bg-emerald-50 border-emerald-200",
    };
  }

  if (leadTimeEnabled && leadNotice < leadTimeDays) {
    return {
      label: `${leadNotice}d notice`,
      className: "text-amber-800 bg-amber-50 border-amber-200",
    };
  }
  return {
    label: `${leadNotice}d notice`,
    className: "text-zinc-600 bg-zinc-100 border-zinc-200",
  };
}

interface PrincipalInboxViewProps {
  pendingEvents: CampusEvent[];
  activeEvent: CampusEvent | null;
  onSelectEvent: (eventId: string) => void;
  mobileDetailView: boolean;
  onSetMobileDetailView: (show: boolean) => void;
  checkingActiveConflict: boolean;
  activeConflictResult: ConflictCheckResult | null;
  activeConflictError?: string | null;
  campusTimezone?: string;
  leadTimeEnabled?: boolean;
  leadTimeDays?: number;
  onInspectLiveNotice: (event: CampusEvent) => void;
  onOpenReject: (event: CampusEvent) => void;
  onSuggestReschedule?: (event: CampusEvent, note: string) => void;
  onApprove: (eventId: string) => void;
  actionInProgress: string | null;
  onNavigateSchedule: () => void;
  onNavigateHistory: () => void;
  approvedCount: number;
  historyCount: number;
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

export function PrincipalInboxView({
  pendingEvents,
  activeEvent,
  onSelectEvent,
  mobileDetailView,
  onSetMobileDetailView,
  checkingActiveConflict,
  activeConflictResult,
  activeConflictError,
  campusTimezone = DEFAULT_CAMPUS_TIMEZONE,
  leadTimeEnabled = true,
  leadTimeDays = DEFAULT_LEAD_TIME_DAYS,
  onInspectLiveNotice,
  onOpenReject,
  onSuggestReschedule,
  onApprove,
  actionInProgress,
  onNavigateSchedule,
  onNavigateHistory,
  approvedCount,
  historyCount,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: PrincipalInboxViewProps) {
  if (pendingEvents.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 bg-white">
        <div className="w-10 h-10 rounded-2xl bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-zinc-600 mb-3">
          <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
        </div>
        <h2 className="text-sm font-semibold text-zinc-900">All caught up</h2>
        <p className="text-xs text-zinc-500 mt-1 max-w-xs text-center leading-relaxed">
          No club proposals waiting for review. You will be notified when new events are submitted.
        </p>
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2 w-full max-w-xs sm:max-w-none px-4">
          <button
            type="button"
            onClick={onNavigateSchedule}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
          >
            <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
            <span>Master Calendar</span>
            <span className="text-xs text-zinc-400 font-normal">({approvedCount})</span>
          </button>
          <button
            type="button"
            onClick={onNavigateHistory}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
          >
            <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
            <span>Decision History</span>
            <span className="text-xs text-zinc-400 font-normal">({historyCount})</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row min-w-0 h-full overflow-hidden bg-white">
      {/* PANE 2: Submissions Queue */}
      <div
        className={`w-full md:w-72 xl:w-88 shrink-0 border-b md:border-b-0 md:border-r border-zinc-200/80 bg-white flex-col h-full overflow-hidden ${
          mobileDetailView ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="px-4 py-3 border-b border-zinc-200/80 bg-white flex items-center justify-between text-sm font-semibold text-zinc-900 shrink-0">
          <div className="flex items-center gap-2">
            <span>Awaiting Review</span>
            <span
              role="status"
              aria-atomic="true"
              className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
            >
              {totalCount ?? pendingEvents.length}
            </span>
          </div>
          <span className="text-xs text-zinc-400 font-normal whitespace-nowrap">Oldest first</span>
        </div>

        <div className="divide-y divide-zinc-100 overflow-y-auto flex-1">
          {pendingEvents.map((ev) => {
            const isSelected = ev.id === activeEvent?.id;
            const startDate = parseISO(ev.start_time);
            const leadNotice = differenceInCampusCalendarDays(
              startDate,
              new Date(),
              campusTimezone,
            );
            const queueBadge = getQueueNoticeBadge(
              leadNotice,
              isSelected,
              checkingActiveConflict,
              activeConflictResult,
              isSelected
                ? (activeConflictResult?.leadTimeEnabled ?? leadTimeEnabled)
                : leadTimeEnabled,
              isSelected
                ? (activeConflictResult?.requiredLeadTimeDays ?? leadTimeDays)
                : leadTimeDays,
            );

            return (
              <div
                key={ev.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onSelectEvent(ev.id);
                  onSetMobileDetailView(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onSelectEvent(ev.id);
                    onSetMobileDetailView(true);
                  }
                }}
                className={`text-left transition-colors cursor-pointer group ${
                  isSelected
                    ? "md:bg-[#eef0ff]/55 md:border-l-2 md:border-indigo-600 bg-white"
                    : "hover:bg-zinc-50/80 text-zinc-700 bg-white md:border-l-2 md:border-transparent"
                }`}
              >
                {/* MOBILE DATE-RAIL ITEM (< md) */}
                <div className="md:hidden p-4 flex items-center gap-3.5 hover:bg-zinc-50 active:bg-zinc-100 transition-colors">
                  {/* Left Date Block */}
                  <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-lg bg-zinc-100/80 border border-zinc-200/70 py-1.5 group-hover:bg-indigo-50/70 group-hover:border-indigo-200/80 transition-colors">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 group-hover:text-indigo-600 transition-colors leading-none">
                      {format(startDate, "MMM")}
                    </span>
                    <span className="text-sm font-bold text-zinc-800 group-hover:text-indigo-700 transition-colors tabular-nums leading-tight my-0.5">
                      {format(startDate, "d")}
                    </span>
                    <span className="text-xs font-medium text-zinc-400 leading-none">
                      {format(startDate, "EEE")}
                    </span>
                  </div>

                  {/* Center Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-xs font-medium text-zinc-500 truncate max-w-[120px]">
                        {ev.community?.name}
                      </span>
                      <span className="text-xs text-zinc-300">•</span>
                      <CategoryBadge category={ev.category} size="sm" showDot />
                    </div>
                    <h4 className="text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors leading-snug line-clamp-1">
                      {ev.title}
                    </h4>
                    <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                      <span className="truncate max-w-[120px]">{ev.venue?.name}</span>
                      <span className="text-xs text-zinc-300">•</span>
                      <span
                        className={`text-xs font-semibold px-1.5 py-0.2 rounded border shrink-0 whitespace-nowrap ${queueBadge.className}`}
                      >
                        {queueBadge.label}
                      </span>
                    </div>
                  </div>

                  {/* Right Action Affordance */}
                  <div className="shrink-0 flex items-center gap-1 text-indigo-600 font-semibold text-xs pl-1">
                    <span className="hidden xs:inline">Review</span>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>

                {/* DESKTOP SPLIT-QUEUE ITEM (md+) */}
                <div className="hidden md:block p-4">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-zinc-800 truncate">
                      {ev.community?.name}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${queueBadge.className}`}
                    >
                      {queueBadge.label}
                    </span>
                  </div>

                  <div className="font-semibold text-zinc-900 text-sm line-clamp-1 mb-1">
                    {ev.title}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span>{format(startDate, "MMM d, yyyy")}</span>
                    <span>•</span>
                    <span className="truncate">{ev.venue?.name}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {(hasMore || (totalCount !== null && totalCount > pendingEvents.length)) && (
          <div className="px-4 py-2.5 border-t border-zinc-100 bg-white flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-zinc-500 tabular-nums">
              {totalCount !== null
                ? `Showing ${pendingEvents.length} of ${totalCount}`
                : `${pendingEvents.length} loaded`}
            </span>
            {hasMore && onLoadMore && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                leftIcon={
                  isLoadingMore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : undefined
                }
              >
                {isLoadingMore ? "Loading…" : "Load more"}
              </Button>
            )}
          </div>
        )}

        <div className="hidden md:flex px-4 py-2.5 border-t border-zinc-200/70 bg-white text-xs text-zinc-400 text-center items-center justify-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1 py-0.5 bg-zinc-50 border border-zinc-200 rounded font-mono text-xs">↑</kbd>
            <kbd className="px-1 py-0.5 bg-zinc-50 border border-zinc-200 rounded font-mono text-xs">↓</kbd>
            <span>Use keys to navigate queue</span>
          </span>
        </div>
      </div>

      {/* PANE 3: Cardless Review Inspector */}
      {activeEvent ? (
        <div
          className={`flex-1 flex-col bg-white h-full min-w-0 overflow-hidden ${
            mobileDetailView ? "flex" : "hidden md:flex"
          }`}
        >
          {/* Scrollable Content Area */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-8 lg:px-10 py-6 sm:py-8 @container">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Mobile Sub-Navigation Bar (Hidden on desktop) */}
              <div className="flex items-center justify-between pb-3 border-b border-zinc-100 md:hidden">
                <button
                  type="button"
                  onClick={() => onSetMobileDetailView(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-semibold cursor-pointer active:scale-95 transition-all whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Queue ({pendingEvents.length})</span>
                </button>

                {(() => {
                  const days = differenceInCampusCalendarDays(
                    parseISO(activeEvent.start_time),
                    new Date(),
                    campusTimezone,
                  );
                  const effectiveLeadEnabled =
                    activeConflictResult?.leadTimeEnabled ?? leadTimeEnabled;
                  const effectiveLeadDays =
                    activeConflictResult?.requiredLeadTimeDays ?? leadTimeDays;
                  return (
                    <span
                      className={`text-xs font-medium px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                        effectiveLeadEnabled && days < effectiveLeadDays
                          ? "text-amber-800 bg-amber-50 border-amber-200"
                          : "text-emerald-700 bg-emerald-50 border-emerald-200"
                      }`}
                    >
                      {days}d lead notice
                    </span>
                  );
                })()}
              </div>

              {/* Proposal Document Header */}
              <div className="pb-5 border-b border-zinc-200/80">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="text-xs font-semibold text-zinc-700">
                    {activeEvent.community?.name}
                  </span>
                  <span className="text-zinc-300">•</span>
                  <CategoryBadge category={activeEvent.category} size="sm" showDot />
                </div>

                <h2 className="text-2xl font-bold text-zinc-900 tracking-tight">
                  {activeEvent.title}
                </h2>
                {activeEvent.description && (
                  <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
                    {activeEvent.description}
                  </p>
                )}
              </div>

              {/* Key Specs (Cardless Hairline Grid) */}
              <div className="grid grid-cols-1 @lg:grid-cols-3 gap-5 pb-5 border-b border-zinc-200/80 text-sm">
                <div>
                  <div className="text-xs font-medium text-zinc-400">
                    Target Schedule
                  </div>
                  <div className="font-semibold text-zinc-900 mt-1">
                    {format(parseISO(activeEvent.start_time), "EEE, MMM d, yyyy")}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                    {format(parseISO(activeEvent.start_time), "h:mm a")} –{" "}
                    {format(parseISO(activeEvent.end_time), "h:mm a")}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-zinc-400">
                    {activeEvent.is_virtual ? "Format" : "Venue & Capacity"}
                  </div>
                  {activeEvent.is_virtual ? (
                    <>
                      <div className="font-semibold text-zinc-900 mt-1">
                        Online / Virtual
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5 truncate">
                        {activeEvent.virtual_link || "No physical room lock"}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold text-zinc-900 mt-1">
                        {activeEvent.venue?.name || "Campus Venue"}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                        <span>{activeEvent.venue?.building}</span>
                        <span aria-hidden="true">•</span>
                        <span className="whitespace-nowrap">
                          Capacity: {activeEvent.venue?.capacity || "N/A"}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <div className="text-xs font-medium text-zinc-400">
                    Target Audience
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {formatAudienceLabels(
                      activeEvent.audience ??
                        legacyAudienceToSelection(
                          activeEvent.target_audience,
                          activeEvent.origin_type,
                        ),
                    ).map((aud) => (
                      <span
                        key={aud}
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-zinc-100 text-zinc-700 whitespace-nowrap"
                      >
                        {aud}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dynamic Safe Slot Clearance / Conflict Alert */}
              <div className="space-y-2">
                {checkingActiveConflict ? (
                  <div className="flex items-center gap-2 text-xs text-zinc-500 py-1">
                    <div className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin shrink-0" />
                    <span>Verifying venue occupancy &amp; campus schedule…</span>
                  </div>
                ) : activeConflictError ? (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex-1">
                      <span className="font-semibold text-rose-950">Check Unavailable: </span>
                      <span className="text-rose-800 leading-relaxed">
                        {activeConflictError}
                      </span>
                    </div>
                  </div>
                ) : activeConflictResult ? (
                  (() => {
                    const warnings = activeConflictResult.policyWarnings ?? [];
                    const blockerOnlyReason =
                      !activeConflictResult.hasConflict &&
                      activeConflictResult.severity === "blocker"
                        ? activeConflictResult.reasons?.find(
                            (r) => r.severity === "blocker",
                          )
                        : undefined;
                    const hasAnyFlag =
                      activeConflictResult.hasConflict ||
                      activeConflictResult.hasAudienceConflict ||
                      activeConflictResult.hasLeadTimeViolation ||
                      activeConflictResult.severity === "blocker" ||
                      warnings.length > 0;

                    if (!hasAnyFlag) {
                      return (
                        <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50/70 px-3.5 py-2.5 rounded-lg border border-emerald-200/80">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span className="font-medium">
                            All clear • Venue is open and no audience overlap detected
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-2">
                        {blockerOnlyReason && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="flex-1">
                              <span className="font-semibold text-rose-950">
                                {blockerOnlyReason.title}:{" "}
                              </span>
                              <span className="text-rose-800 leading-relaxed">
                                {blockerOnlyReason.message}
                              </span>
                            </div>
                          </div>
                        )}
                        {activeConflictResult.hasConflict && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="flex-1">
                              <span className="font-semibold text-rose-950">
                                {activeConflictResult.reasons?.some((r) => r.code === "VENUE_SOFT_HOLD") &&
                                !activeConflictResult.reasons?.some((r) => r.code === "VENUE_HARD_CONFLICT")
                                  ? "Tentative Hold: "
                                  : "Venue Clash: "}
                              </span>
                              <span className="text-rose-800 leading-relaxed">
                                {activeConflictResult.message}
                              </span>
                            </div>
                          </div>
                        )}
                        {activeConflictResult.hasAudienceConflict && !activeConflictResult.hasConflict && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                            <Users className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="flex-1">
                              <span className="font-semibold text-amber-950">Audience Overlap: </span>
                              <span className="text-amber-800 leading-relaxed">
                                {activeConflictResult.message}
                              </span>
                            </div>
                          </div>
                        )}
                        {activeConflictResult.hasLeadTimeViolation && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="flex-1">
                              <span className="font-semibold text-amber-950">Short Notice: </span>
                              <span className="text-amber-800">
                                {`Submitted with ${activeConflictResult.leadTimeDays}d notice (policy asks for ${activeConflictResult.requiredLeadTimeDays ?? leadTimeDays}d).`}
                              </span>
                            </div>
                          </div>
                        )}
                        {warnings.length > 0 && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="flex-1 space-y-0.5">
                              <span className="font-semibold text-amber-950">Scheduling Policy Notice:</span>
                              <ul className="list-disc pl-4 text-amber-800 space-y-0.5">
                                {warnings.map((warning, idx) => (
                                  <li key={idx}>{warning}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : activeEvent.is_virtual ? (
                  (() => {
                    const days = differenceInCampusCalendarDays(
                      parseISO(activeEvent.start_time),
                      new Date(),
                      campusTimezone,
                    );
                    const isShortNotice = leadTimeEnabled && days < leadTimeDays;
                    return (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50/70 px-3.5 py-2.5 rounded-lg border border-emerald-200/80">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span className="font-medium">
                            Online / Virtual • No physical venue reservation required
                          </span>
                        </div>
                        {isShortNotice && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="flex-1">
                              <span className="font-semibold text-amber-950">Short Notice: </span>
                              <span className="text-amber-800">
                                {`Submitted with ${days}d notice (policy asks for ${leadTimeDays}d).`}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : null}
              </div>

              {/* Compact Poster Preview */}
              <div>
                <div className="text-xs font-medium text-zinc-400 mb-2">
                  Event Poster
                </div>
                <div
                  onClick={() => onInspectLiveNotice(activeEvent)}
                  className="relative aspect-[21/9] max-h-36 sm:max-h-40 w-full rounded-xl overflow-hidden bg-zinc-100 border border-zinc-200/80 cursor-pointer group"
                >
                  <Image
                    src={
                      activeEvent.cover_image_url ||
                      CATEGORY_DEFAULT_IMAGES[activeEvent.category] ||
                      CATEGORY_DEFAULT_IMAGES.Tech
                    }
                    alt={activeEvent.title}
                    fill
                    loading="eager"
                    sizes="(max-width: 1024px) 100vw, 800px"
                    className="object-cover group-hover:scale-102 transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-black/10 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 text-xs font-medium text-zinc-900 shadow-sm">
                      <Eye className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                      Preview Notice
                    </span>
                  </div>
                </div>
              </div>

              {/* Decision Action Bar */}
              <div className="pt-4 border-t border-zinc-200/80 flex flex-col @2xl:flex-row items-stretch @2xl:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onInspectLiveNotice(activeEvent)}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Eye className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                  <span>Preview Notice</span>
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  {onSuggestReschedule &&
                    !checkingActiveConflict &&
                    activeConflictResult &&
                    activeConflictResult.safeSlots.length > 0 &&
                    (activeConflictResult.hasConflict ||
                      activeConflictResult.hasAudienceConflict ||
                      activeConflictResult.hasLeadTimeViolation ||
                      activeConflictResult.severity === "blocker" ||
                      (activeConflictResult.policyWarnings?.length ?? 0) > 0) && (
                      <button
                        type="button"
                        disabled={actionInProgress === activeEvent.id}
                        onClick={() => {
                          const slot = activeConflictResult.safeSlots[0];
                          const note =
                            slot.type === "alternative_venue"
                              ? `Please reschedule to ${slot.label}. ${slot.reason}`
                              : `Please reschedule to ${slot.label} at ${slot.venue_name}. ${slot.reason}`;
                          onSuggestReschedule(activeEvent, note);
                        }}
                        className="flex-1 @2xl:flex-initial h-9 px-3.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-sm font-medium text-indigo-700 transition-colors cursor-pointer text-center active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Suggest Safe Slot
                      </button>
                    )}

                  <button
                    type="button"
                    disabled={actionInProgress === activeEvent.id}
                    onClick={() => onOpenReject(activeEvent)}
                    className="flex-1 @2xl:flex-initial h-9 px-3.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-sm font-medium text-rose-700 transition-colors cursor-pointer text-center active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Decline with Note
                  </button>

                  <button
                    type="button"
                    disabled={actionInProgress === activeEvent.id}
                    onClick={() => onApprove(activeEvent.id)}
                    className="flex-1 @2xl:flex-initial h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-center whitespace-nowrap shrink-0 active:scale-[0.98]"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{actionInProgress === activeEvent.id ? "Publishing…" : "Approve & Publish"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
