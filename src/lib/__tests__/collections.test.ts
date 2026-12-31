import { describe, expect, it } from "vitest";
import { mergeById, upsertById } from "../collections";

describe("collections helpers", () => {
  it("mergeById overwrites existing items in place and appends new ones", () => {
    const existing = [
      { id: "a", label: "old-a" },
      { id: "b", label: "old-b" },
    ];
    const incoming = [
      { id: "b", label: "new-b" },
      { id: "c", label: "new-c" },
    ];

    expect(mergeById(existing, incoming)).toEqual([
      { id: "a", label: "old-a" },
      { id: "b", label: "new-b" },
      { id: "c", label: "new-c" },
    ]);
  });

  it("upsertById replaces matching id or appends when missing", () => {
    const items = [{ id: "1", value: 10 }, { id: "2", value: 20 }];
    expect(upsertById(items, { id: "1", value: 99 })).toEqual([
      { id: "1", value: 99 },
      { id: "2", value: 20 },
    ]);
    expect(upsertById(items, { id: "3", value: 30 })).toEqual([
      { id: "1", value: 10 },
      { id: "2", value: 20 },
      { id: "3", value: 30 },
    ]);
  });
});
