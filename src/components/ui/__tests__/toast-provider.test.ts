import { describe, it, expect } from "vitest";
import {
  buildToastKey,
  DEFAULT_TOAST_DURATIONS,
  groupToastsByType,
  upsertToast,
  type ToastItem,
} from "../toast-provider";

describe("ToastProvider helpers (src/components/ui/toast-provider.tsx)", () => {
  it("builds deterministic grouping keys with explicit dedupeKey override", () => {
    expect(buildToastKey({ type: "info", title: "Synced", description: "3 events" })).toBe(
      "info|Synced|3 events"
    );
    expect(
      buildToastKey({ type: "info", title: "Synced", dedupeKey: "calendar-sync" })
    ).toBe("calendar-sync");
  });

  it("inserts new toast at the front with severity default duration", () => {
    const first = upsertToast([], { type: "success", title: "Saved" }, "t-1");
    expect(first.grouped).toBe(false);
    expect(first.items).toHaveLength(1);
    expect(first.target.duration).toBe(DEFAULT_TOAST_DURATIONS.success);
    expect(first.target.count).toBe(1);

    const err = upsertToast(first.items, { type: "error", title: "Failed" }, "t-2");
    expect(err.items[0].id).toBe("t-2");
    expect(err.target.duration).toBe(0); // sticky
  });

  it("groups identical toasts, bumps count, resets remaining, and moves to top", () => {
    const s1 = upsertToast([], { type: "info", title: "Synced", description: "ok" }, "t-1");
    const s2 = upsertToast(s1.items, { type: "warning", title: "Cap" }, "t-2");
    const s3 = upsertToast(
      s2.items,
      { type: "info", title: "Synced", description: "ok" },
      "t-3"
    );

    expect(s3.grouped).toBe(true);
    expect(s3.items).toHaveLength(2);
    expect(s3.items[0].id).toBe("t-1");
    expect(s3.items[0].count).toBe(2);
    expect(s3.items[0].bumpSeq).toBe(1);
    expect(s3.items[0].remaining).toBe(DEFAULT_TOAST_DURATIONS.info);
  });

  it("does not group into a toast that is already leaving", () => {
    const leavingItem: ToastItem = {
      id: "t-1",
      key: "info|Synced|",
      type: "info",
      title: "Synced",
      count: 1,
      duration: 4500,
      remaining: 0,
      bumpSeq: 0,
      leaving: true,
    };
    const next = upsertToast([leavingItem], { type: "info", title: "Synced" }, "t-2");
    expect(next.grouped).toBe(false);
    expect(next.items).toHaveLength(2);
    expect(next.items[0].id).toBe("t-2");
  });

  it("groups toasts by type in priority order: error, warning, success, info", () => {
    const items: ToastItem[] = [
      { id: "1", key: "k1", type: "info", title: "i1", count: 1, duration: 4500, remaining: 4500, bumpSeq: 0 },
      { id: "2", key: "k2", type: "success", title: "s1", count: 1, duration: 4500, remaining: 4500, bumpSeq: 0 },
      { id: "3", key: "k3", type: "info", title: "i2", count: 1, duration: 4500, remaining: 4500, bumpSeq: 0 },
      { id: "4", key: "k4", type: "error", title: "e1", count: 1, duration: 0, remaining: 0, bumpSeq: 0 },
    ];

    const groups = groupToastsByType(items);
    expect(groups.map((g) => g.type)).toEqual(["error", "success", "info"]);
    expect(groups[2].items).toHaveLength(2);
  });
});
