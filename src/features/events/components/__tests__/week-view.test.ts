import { describe, it, expect } from "vitest";
import { layoutDayEvents } from "../week-view";
import type { CampusEvent } from "@/types/database";

function makeEvent(id: string, title: string): CampusEvent {
  return {
    id,
    title,
    start_time: "2027-01-05T10:00:00Z",
    end_time: "2027-01-05T11:00:00Z",
    description: "",
    category: "Tech",
    location_name: "Hall A",
    origin_type: "college",
    status: "published",
  } as CampusEvent;
}

describe("layoutDayEvents (Week View overlap packing)", () => {
  it("gives non-overlapping events full column width", () => {
    const result = layoutDayEvents([
      {
        event: makeEvent("a", "Morning"),
        startMinutes: 9 * 60,
        endMinutes: 10 * 60,
        displayStart: new Date("2027-01-05T09:00:00"),
        displayEnd: new Date("2027-01-05T10:00:00"),
      },
      {
        event: makeEvent("b", "Afternoon"),
        startMinutes: 14 * 60,
        endMinutes: 15 * 60,
        displayStart: new Date("2027-01-05T14:00:00"),
        displayEnd: new Date("2027-01-05T15:00:00"),
      },
    ]);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ column: 0, totalColumns: 1 });
    expect(result[1]).toMatchObject({ column: 0, totalColumns: 1 });
  });

  it("places overlapping events side-by-side in separate columns", () => {
    const result = layoutDayEvents([
      {
        event: makeEvent("a", "Workshop A"),
        startMinutes: 10 * 60,
        endMinutes: 12 * 60,
        displayStart: new Date("2027-01-05T10:00:00"),
        displayEnd: new Date("2027-01-05T12:00:00"),
      },
      {
        event: makeEvent("b", "Talk B"),
        startMinutes: 11 * 60,
        endMinutes: 13 * 60,
        displayStart: new Date("2027-01-05T11:00:00"),
        displayEnd: new Date("2027-01-05T13:00:00"),
      },
    ]);

    const a = result.find((r) => r.event.id === "a");
    const b = result.find((r) => r.event.id === "b");
    expect(a).toMatchObject({ column: 0, totalColumns: 2 });
    expect(b).toMatchObject({ column: 1, totalColumns: 2 });
  });

  it("reuses freed columns in a three-event chain cluster", () => {
    const result = layoutDayEvents([
      {
        event: makeEvent("a", "First"),
        startMinutes: 9 * 60,
        endMinutes: 10 * 60,
        displayStart: new Date("2027-01-05T09:00:00"),
        displayEnd: new Date("2027-01-05T10:00:00"),
      },
      {
        event: makeEvent("b", "Bridge"),
        startMinutes: 9 * 60 + 30,
        endMinutes: 11 * 60 + 30,
        displayStart: new Date("2027-01-05T09:30:00"),
        displayEnd: new Date("2027-01-05T11:30:00"),
      },
      {
        event: makeEvent("c", "Third"),
        startMinutes: 10 * 60 + 30,
        endMinutes: 12 * 60,
        displayStart: new Date("2027-01-05T10:30:00"),
        displayEnd: new Date("2027-01-05T12:00:00"),
      },
    ]);

    const a = result.find((r) => r.event.id === "a");
    const b = result.find((r) => r.event.id === "b");
    const c = result.find((r) => r.event.id === "c");
    expect(a).toMatchObject({ column: 0, totalColumns: 2 });
    expect(b).toMatchObject({ column: 1, totalColumns: 2 });
    expect(c).toMatchObject({ column: 0, totalColumns: 2 });
  });

  it("uses the 30-minute visual floor when packing short back-to-back events", () => {
    const result = layoutDayEvents([
      {
        event: makeEvent("short", "Quick Standup"),
        startMinutes: 9 * 60,
        endMinutes: 9 * 60 + 15,
        displayStart: new Date("2027-01-05T09:00:00"),
        displayEnd: new Date("2027-01-05T09:15:00"),
      },
      {
        event: makeEvent("next", "Main Talk"),
        startMinutes: 9 * 60 + 20,
        endMinutes: 10 * 60,
        displayStart: new Date("2027-01-05T09:20:00"),
        displayEnd: new Date("2027-01-05T10:00:00"),
      },
    ]);

    const shortEv = result.find((r) => r.event.id === "short");
    const nextEv = result.find((r) => r.event.id === "next");
    expect(shortEv).toMatchObject({ column: 0, totalColumns: 2 });
    expect(nextEv).toMatchObject({ column: 1, totalColumns: 2 });
  });
});
