import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { StepSchedule } from "../step-schedule";
import type { ConflictCheckResult, Venue } from "@/types/database";

const mockVenues: Venue[] = [
  {
    id: "venue-1",
    name: "Turing Auditorium",
    building: "CS Block",
    capacity: 250,
    is_active: true,
  },
];

function renderStep(overrides: Partial<React.ComponentProps<typeof StepSchedule>>) {
  return renderToString(
    <StepSchedule
      venues={mockVenues}
      venueId="venue-1"
      setVenueId={vi.fn()}
      dateStr="2027-01-12"
      setDateStr={vi.fn()}
      startTimeStr="10:00"
      setStartTimeStr={vi.fn()}
      endTimeStr="12:00"
      setEndTimeStr={vi.fn()}
      isOvernight={false}
      checkingConflict={false}
      conflictResult={null}
      onApplySafeSlot={vi.fn()}
      onClearErrors={vi.fn()}
      {...overrides}
    />
  );
}

describe("StepSchedule conflict states", () => {
  it("renders Invalid Duration when start and end time match", () => {
    const html = renderStep({ startTimeStr: "10:00", endTimeStr: "10:00" });
    expect(html).toContain("Invalid Duration");
    expect(html).not.toContain("Safe Slot Verified");
  });

  it("renders Invalid Duration when end time is earlier than start time without Ends next day", () => {
    const html = renderStep({
      startTimeStr: "16:00",
      endTimeStr: "14:00",
      isOvernight: false,
      endsNextDay: false,
      setEndsNextDay: vi.fn(),
    });
    expect(html).toContain("Invalid Duration");
    expect(html).toContain("End time is earlier than start time");
    expect(html).not.toContain("Safe Slot Verified");
  });

  it("allows reversed times when Ends next day is explicitly enabled", () => {
    const html = renderStep({
      startTimeStr: "16:00",
      endTimeStr: "14:00",
      isOvernight: true,
      endsNextDay: true,
      setEndsNextDay: vi.fn(),
      conflictResult: {
        hasConflict: false,
        hasAudienceConflict: false,
        hasLeadTimeViolation: false,
        policyWarnings: ["Scheduled outside campus hours (08:00–18:00) — flagged for review."],
        leadTimeDays: 12,
        message: "Outside campus hours",
        safeSlots: [],
      },
    });
    expect(html).not.toContain("Invalid Duration");
    expect(html).toContain("Ends next day • 22h");
    expect(html).toContain("Campus Scheduling Policy Notice");
  });

  it("renders conflict error banner with Retry action when availability check fails", () => {
    const html = renderStep({
      conflictError: "Network error checking room",
      onRetryConflictCheck: vi.fn(),
    });
    expect(html).toContain("Availability Check Failed");
    expect(html).toContain("Network error checking room");
    expect(html).toContain("Retry");
    expect(html).not.toContain("Safe Slot Verified");
  });

  it("hides Safe Slot Verified banner when policy warnings exist", () => {
    const conflictResult: ConflictCheckResult = {
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      hasSundayViolation: true,
      policyWarnings: ["Scheduled on a Sunday — campus policy flags Sunday events for review."],
      leadTimeDays: 12,
      message: "Scheduled on a Sunday",
      safeSlots: [],
    };
    const html = renderStep({ conflictResult });
    expect(html).not.toContain("Safe Slot Verified");
    expect(html).toContain("Campus Scheduling Policy Notice");
    expect(html).toContain("Scheduled on a Sunday");
  });

  it("shows Safe Slot Verified when slot is clean with no policy warnings", () => {
    const conflictResult: ConflictCheckResult = {
      hasConflict: false,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      policyWarnings: [],
      leadTimeDays: 12,
      message: "This slot is verified and completely clash-free.",
      safeSlots: [],
    };
    const html = renderStep({ conflictResult });
    expect(html).toContain("Safe Slot Verified");
  });

  it("distinguishes Tentative Hold in Venue and renders safe-slot fixes tags", () => {
    const conflictResult: ConflictCheckResult = {
      hasConflict: true,
      hasVenueConflict: true,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      severity: "blocker",
      reasons: [
        {
          code: "VENUE_SOFT_HOLD",
          severity: "blocker",
          title: "Tentative Hold in Venue",
          message: "Pending Stage 2 approval.",
          eventId: "pending-1",
          eventStatus: "pending_stage2",
        },
      ],
      leadTimeDays: 12,
      message: "Turing Auditorium has a tentative hold.",
      safeSlots: [
        {
          type: "alternative_venue",
          label: "Innovation Hall (Same Time)",
          venue_id: "v-2",
          venue_name: "Innovation Hall",
          start_time: "2027-01-12T04:30:00.000Z",
          end_time: "2027-01-12T06:30:00.000Z",
          reason: "Unoccupied during this time window.",
          fixes: ["Avoids venue clash", "Best-fit (120 seats)"],
        },
      ],
    };
    const html = renderStep({ conflictResult });
    expect(html).toContain("Tentative Hold in Venue");
    expect(html).toContain("Avoids venue clash");
    expect(html).toContain("Best-fit (120 seats)");
  });

  it("prioritizes Venue Already Booked when both hard conflict and soft hold overlap", () => {
    const conflictResult: ConflictCheckResult = {
      hasConflict: true,
      hasVenueConflict: true,
      hasAudienceConflict: false,
      hasLeadTimeViolation: false,
      severity: "blocker",
      reasons: [
        {
          code: "VENUE_SOFT_HOLD",
          severity: "blocker",
          title: "Tentative Hold in Venue",
          message: "Pending Stage 2.",
        },
        {
          code: "VENUE_HARD_CONFLICT",
          severity: "blocker",
          title: "Venue Already Booked",
          message: "Published event.",
        },
      ],
      leadTimeDays: 12,
      message: "Turing Auditorium is already booked.",
      safeSlots: [],
    };
    const html = renderStep({ conflictResult });
    expect(html).toContain("Venue Already Booked");
    expect(html).not.toContain("Tentative Hold in Venue");
  });

  it("renders custom notice days and disabled notice states accurately", () => {
    const customHtml = renderStep({
      leadTimeEnabled: true,
      leadTimeDays: 14,
      conflictResult: {
        hasConflict: false,
        hasLeadTimeViolation: false,
        leadTimeEnabled: true,
        requiredLeadTimeDays: 14,
        leadTimeDays: 18,
        severity: "none",
        message: "Verified.",
        safeSlots: [],
      },
    });
    expect(customHtml).toContain("14 days notice");
    expect(customHtml).toContain("meets the 14-day notice rule");

    const disabledVirtualHtml = renderStep({
      isVirtual: true,
      leadTimeEnabled: false,
      leadTimeDays: 14,
    });
    expect(disabledVirtualHtml).toContain("No notice limit");
    expect(disabledVirtualHtml).toContain("Advance notice policy is currently disabled.");

    const disabledSafeHtml = renderStep({
      leadTimeEnabled: false,
      leadTimeDays: 14,
      conflictResult: {
        hasConflict: false,
        hasLeadTimeViolation: false,
        leadTimeEnabled: false,
        requiredLeadTimeDays: 14,
        leadTimeDays: 1,
        severity: "none",
        message: "Verified.",
        safeSlots: [],
      },
    });
    expect(disabledSafeHtml).toContain("No notice limit");
    expect(disabledSafeHtml).not.toContain("notice rule");
  });
});
