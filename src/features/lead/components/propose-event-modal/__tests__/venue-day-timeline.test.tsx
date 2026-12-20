import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { VenueDayTimeline } from "../venue-day-timeline";

describe("VenueDayTimeline", () => {
  it("renders empty-day message when no other bookings exist", () => {
    const html = renderToString(
      <VenueDayTimeline
        venueName="Turing Auditorium"
        dateStr="2027-01-12"
        startTimeStr="10:00"
        endTimeStr="12:00"
        isOvernight={false}
        dayBookings={[]}
        hasConflict={false}
        hasWarning={false}
      />,
    );
    expect(html).toContain("Turing Auditorium");
    expect(html.replaceAll("<!-- -->", "")).toContain(
      "No other bookings in this venue on 2027-01-12.",
    );
    expect(html).toContain("bg-indigo-600/85");
  });

  it("distinguishes confirmed bookings from tentative soft holds and highlights overlaps", () => {
    const html = renderToString(
      <VenueDayTimeline
        venueName="Turing Auditorium"
        dateStr="2027-01-12"
        startTimeStr="10:00"
        endTimeStr="12:00"
        isOvernight={false}
        dayBookings={[
          {
            id: "b-confirmed",
            title: "Morning Talk",
            start_time: "2027-01-12T04:30:00.000Z", // 10:00 IST
            end_time: "2027-01-12T06:00:00.000Z", // 11:30 IST
            status: "published",
            is_soft_hold: false,
          },
          {
            id: "b-soft",
            title: "Pending Club Meet",
            start_time: "2027-01-12T08:30:00.000Z", // 14:00 IST
            end_time: "2027-01-12T10:30:00.000Z", // 16:00 IST
            status: "pending_stage2",
            is_soft_hold: true,
          },
        ]}
        hasConflict={true}
        hasWarning={false}
      />,
    );
    expect(html).toContain("Morning Talk");
    expect(html).toContain("Pending Club Meet");
    expect(html).toContain("border-dashed");
    expect(html).toContain("bg-rose-500/80");
    expect(html).not.toContain("No other bookings in this venue");
  });
});
