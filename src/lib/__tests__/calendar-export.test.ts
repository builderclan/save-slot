import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getGoogleCalendarUrl,
  downloadIcsFile,
  escapeIcsText,
  buildIcsFeed,
} from "../calendar-export";
import { CampusEvent } from "@/types/database";

describe("Calendar Export Utility (src/lib/calendar-export.ts)", () => {
  const sampleEvent: CampusEvent = {
    id: "event-uuid-1234",
    origin_type: "community",
    community_id: "comm-uuid-1",
    venue_id: "venue-uuid-1",
    title: "AI & Robotics Summit",
    slug: "ai-robotics-summit",
    description: "Annual keynote on autonomous systems.\nJoin us for workshops.",
    category: "Tech",
    start_time: "2026-10-25T10:00:00.000Z",
    end_time: "2026-10-25T16:00:00.000Z",
    location_name: "Turing Hall",
    status: "published",
    external_registration_url: "https://campus.edu/register/summit",
    community: {
      id: "comm-uuid-1",
      name: "Robotics Club",
      slug: "robotics-club",
      code: "RC",
      scope: "internal",
      category: "Tech",
    },
    venue: {
      id: "venue-uuid-1",
      name: "Turing Auditorium",
      building: "CS Block",
      capacity: 250,
      is_active: true,
    },
  };

  describe("getGoogleCalendarUrl", () => {
    it("generates a valid Google Calendar URL with correct parameters", () => {
      const url = getGoogleCalendarUrl(sampleEvent);

      expect(url).toContain("https://calendar.google.com/calendar/render?action=TEMPLATE");
      expect(url).toContain("text=AI%20%26%20Robotics%20Summit");
      expect(url).toContain("dates=20261025T100000Z/20261025T160000Z");
      expect(url).toContain("location=Turing%20Auditorium%20(CS%20Block)");
      expect(url).toContain("Register%3A%20https%3A%2F%2Fcampus.edu%2Fregister%2Fsummit");
    });

    it("falls back to location_name when venue is not assigned", () => {
      const eventWithoutVenue: CampusEvent = {
        ...sampleEvent,
        venue: undefined,
        location_name: "Open Lawn B",
      };

      const url = getGoogleCalendarUrl(eventWithoutVenue);
      expect(url).toContain("location=Open%20Lawn%20B");
    });

    it("handles events without external registration URL", () => {
      const eventWithoutReg: CampusEvent = {
        ...sampleEvent,
        external_registration_url: undefined,
      };

      const url = getGoogleCalendarUrl(eventWithoutReg);
      expect(url).not.toContain("Register%3A");
    });
  });

  describe("downloadIcsFile", () => {
    beforeEach(() => {
      const mockElement = {
        href: "",
        setAttribute: vi.fn(),
        click: vi.fn(),
      };

      // Mock DOM globals in Node.js test environment
      vi.stubGlobal("window", {
        URL: {
          createObjectURL: vi.fn().mockReturnValue("blob:mock-ics-url"),
          revokeObjectURL: vi.fn(),
        },
      });

      vi.stubGlobal("document", {
        createElement: vi.fn().mockReturnValue(mockElement),
        body: {
          appendChild: vi.fn(),
          removeChild: vi.fn(),
        },
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("creates and triggers download of RFC-compliant .ics file", () => {
      downloadIcsFile(sampleEvent);

      expect(window.URL.createObjectURL).toHaveBeenCalled();
      expect(document.body.appendChild).toHaveBeenCalled();
      expect(document.body.removeChild).toHaveBeenCalled();

      const blobCall = vi.mocked(window.URL.createObjectURL).mock.calls[0][0] as Blob;
      expect(blobCall).toBeInstanceOf(Blob);
      expect(blobCall.type).toContain("text/calendar");
    });
  });

  describe("escapeIcsText", () => {
    it("escapes backslashes before commas, semicolons, and newlines", () => {
      expect(escapeIcsText("A\\B, C; D\nE\r\nF\rG")).toBe(
        "A\\\\B\\, C\\; D\\nE\\nF\\nG"
      );
    });

    it("prevents iCalendar property injection via newlines", () => {
      const malicious = "Workshop\nMETHOD:CANCEL\r\nATTENDEE:evil@example.com";
      const escaped = escapeIcsText(malicious);
      expect(escaped).not.toContain("\n");
      expect(escaped).not.toContain("\r");
      expect(escaped).toBe("Workshop\\nMETHOD:CANCEL\\nATTENDEE:evil@example.com");
    });

    it("returns plain text unchanged when no special characters exist", () => {
      expect(escapeIcsText("Annual Tech Fest 2026")).toBe("Annual Tech Fest 2026");
    });
  });

  describe("buildIcsFeed", () => {
    it("builds a multi-event RFC 5545 calendar feed with CRLF endings and safe URLs", () => {
      const unsafeEvent: CampusEvent = {
        ...sampleEvent,
        id: "event-uuid-5678",
        external_registration_url: "javascript:alert(1)",
      };
      const feed = buildIcsFeed([sampleEvent, unsafeEvent], {
        calendarName: "AISAT CSE Events",
        timezone: "Asia/Kolkata",
        now: new Date("2026-10-01T00:00:00.000Z"),
      });

      expect(feed).toContain("BEGIN:VCALENDAR\r\n");
      expect(feed).toContain("X-WR-CALNAME:AISAT CSE Events\r\n");
      expect(feed).toContain("X-WR-TIMEZONE:Asia/Kolkata\r\n");
      expect(feed).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT6H\r\n");
      expect(feed).toContain("URL:https://campus.edu/register/summit\r\n");
      expect(feed).not.toContain("javascript:");
      expect(feed.match(/BEGIN:VEVENT/g)).toHaveLength(2);
      expect(feed.endsWith("END:VCALENDAR\r\n")).toBe(true);
    });
  });
});
