import { describe, it, expect } from "vitest";
import {
  formatEventStatusLabel,
  formatStage2StatusLabel,
  getEventStatusClass,
  getStage2BadgeClass,
} from "../formatters";

describe("Stage 2 formatters", () => {
  describe("formatStage2StatusLabel", () => {
    it("defaults empty status to Pending", () => {
      expect(formatStage2StatusLabel("")).toBe("Pending");
    });

    it("capitalizes approval status labels", () => {
      expect(formatStage2StatusLabel("approved")).toBe("Approved");
      expect(formatStage2StatusLabel("REJECTED")).toBe("Rejected");
      expect(formatStage2StatusLabel("pending")).toBe("Pending");
    });
  });

  describe("getStage2BadgeClass", () => {
    it("returns semantic classes for approved, rejected, and pending", () => {
      expect(getStage2BadgeClass("approved")).toContain("emerald");
      expect(getStage2BadgeClass("rejected")).toContain("rose");
      expect(getStage2BadgeClass("pending")).toContain("zinc");
    });
  });

  describe("formatEventStatusLabel", () => {
    it("returns Ended for published events that have already ended", () => {
      expect(formatEventStatusLabel("published", true)).toBe("Ended");
      expect(formatEventStatusLabel("published", false)).toBe("Published");
    });

    it("maps known statuses and formats unknown values", () => {
      expect(formatEventStatusLabel("pending_executive")).toBe("Pending Executive");
      expect(formatEventStatusLabel("pending_stage2")).toBe("Pending Stage 2");
      expect(formatEventStatusLabel("pending_report_verification")).toBe("Pending Report");
      expect(formatEventStatusLabel("needs_reschedule")).toBe("Needs Reschedule");
      expect(formatEventStatusLabel("completed")).toBe("Completed");
      expect(formatEventStatusLabel("rejected")).toBe("Declined");
      expect(formatEventStatusLabel("cancelled")).toBe("Cancelled");
      expect(formatEventStatusLabel("custom_state")).toBe("custom state");
    });
  });

  describe("getEventStatusClass", () => {
    it("returns neutral styling for ended published events", () => {
      expect(getEventStatusClass("published", true)).toContain("zinc");
    });

    it("returns semantic badge classes for event statuses", () => {
      expect(getEventStatusClass("published")).toContain("emerald");
      expect(getEventStatusClass("completed")).toContain("emerald");
      expect(getEventStatusClass("rejected")).toContain("rose");
      expect(getEventStatusClass("cancelled")).toContain("rose");
      expect(getEventStatusClass("pending_stage2")).toContain("amber");
    });
  });
});
