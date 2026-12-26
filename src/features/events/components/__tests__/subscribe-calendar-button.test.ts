import { describe, expect, it } from "vitest";
import {
  buildFeedQueryPath,
  buildGoogleCalendarSubscribeUrl,
} from "../subscribe-calendar-button";

describe("subscribe-calendar-button helpers", () => {
  it("omits 'all' filters and maps community scopes to originType + communityScope", () => {
    expect(buildFeedQueryPath("all", "all")).toBe("/api/events/feed.ics");
    expect(buildFeedQueryPath("college", "all")).toBe(
      "/api/events/feed.ics?originType=college"
    );
    expect(buildFeedQueryPath("community_internal", "dept-1")).toBe(
      "/api/events/feed.ics?originType=community&communityScope=internal&departmentId=dept-1"
    );
    expect(buildFeedQueryPath("community_external", "all")).toBe(
      "/api/events/feed.ics?originType=community&communityScope=external"
    );
  });

  it("encodes the webcal URL into a Google Calendar subscribe link", () => {
    expect(
      buildGoogleCalendarSubscribeUrl(
        "webcal://events.aisat.ac.in/api/events/feed.ics?originType=college"
      )
    ).toBe(
      "https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fevents.aisat.ac.in%2Fapi%2Fevents%2Ffeed.ics%3ForiginType%3Dcollege"
    );
  });
});
