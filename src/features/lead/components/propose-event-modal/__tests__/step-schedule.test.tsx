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
});
