import { describe, expect, it } from "vitest";
import { resolveNotificationHref } from "../notification-bell";

describe("resolveNotificationHref", () => {
  it("returns null when there is no event_id", () => {
    expect(
      resolveNotificationHref(
        { type: "acting_hod_toggled", event_id: null },
        { isHod: true }
      )
    ).toBeNull();
  });

  it("routes stage2_pending, stage2_approval_reset, and report_verify_pending to the single matching desk", () => {
    expect(
      resolveNotificationHref(
        { type: "stage2_pending", event_id: "ev-1" },
        { isHod: true }
      )
    ).toBe("/hod?event=ev-1");

    expect(
      resolveNotificationHref(
        { type: "stage2_approval_reset", event_id: "ev-1b" },
        { isHod: true }
      )
    ).toBe("/hod?event=ev-1b");

    expect(
      resolveNotificationHref(
        { type: "report_verify_pending", event_id: "ev-2" },
        { isFic: true }
      )
    ).toBe("/fic?event=ev-2");

    expect(
      resolveNotificationHref(
        { type: "report_verify_pending", event_id: "ev-3" },
        { isPrincipal: true }
      )
    ).toBe("/principal?event=ev-3");
  });

  it("falls back to /events/[id] when a user holds both HOD and FIC duties", () => {
    expect(
      resolveNotificationHref(
        { type: "stage2_pending", event_id: "ev-4" },
        { isHod: true, isFic: true }
      )
    ).toBe("/events/ev-4");
  });

  it("routes executive_pending to /principal for executives", () => {
    expect(
      resolveNotificationHref(
        { type: "executive_pending", event_id: "ev-5" },
        { isVicePrincipal: true }
      )
    ).toBe("/principal?event=ev-5");
  });

  it("routes organizer updates to /lead for leads and staff", () => {
    for (const type of [
      "event_rejected",
      "event_bumped",
      "report_revision_requested",
      "college_coordinator_assigned",
      "event_published",
      "stage2_approved",
      "stage2_partial_approved",
      "report_completed",
    ]) {
      expect(
        resolveNotificationHref({ type, event_id: "ev-6" }, { isLead: true })
      ).toBe("/lead?event=ev-6");
    }
  });

  it("falls back to /events/[id] for unknown notification types or roles", () => {
    expect(
      resolveNotificationHref(
        { type: "event_cancelled", event_id: "ev-7" },
        { isAdmin: true } as never
      )
    ).toBe("/events/ev-7");
  });
});
