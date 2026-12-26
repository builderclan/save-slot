import { describe, expect, it } from "vitest";
import { WorkspaceEventSchema } from "../index";

const DEPT_ID = "11111111-1111-4111-8111-111111111111";
const VENUE_ID = "22222222-2222-4222-8222-222222222222";

const basePayload = {
  originType: "department" as const,
  departmentId: DEPT_ID,
  title: "Online Tech Webinar",
  category: "Tech" as const,
  startTime: "2027-01-15T10:00:00.000Z",
  endTime: "2027-01-15T12:00:00.000Z",
  description: "Live remote session covering distributed systems.",
};

describe("WorkspaceEventSchema — virtual / online-only events", () => {
  it("accepts a virtual event without a venueId and with an optional https meeting link", () => {
    const res = WorkspaceEventSchema.safeParse({
      ...basePayload,
      isVirtual: true,
      venueId: null,
      virtualLink: "https://meet.google.com/abc-defg-hij",
    });
    expect(res.success).toBe(true);
  });

  it("rejects non-virtual events missing a venueId", () => {
    const res = WorkspaceEventSchema.safeParse({
      ...basePayload,
      isVirtual: false,
      venueId: null,
    });
    expect(res.success).toBe(false);
  });

  it("rejects unsafe virtualLink schemes", () => {
    const res = WorkspaceEventSchema.safeParse({
      ...basePayload,
      isVirtual: true,
      venueId: null,
      virtualLink: "javascript:alert(1)",
    });
    expect(res.success).toBe(false);
  });

  it("continues accepting in-person events with a valid venueId", () => {
    const res = WorkspaceEventSchema.safeParse({
      ...basePayload,
      isVirtual: false,
      venueId: VENUE_ID,
    });
    expect(res.success).toBe(true);
  });
});
