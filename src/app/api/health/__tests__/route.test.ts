import { describe, it, expect, vi, beforeEach } from "vitest";

const mockExecute = vi.fn();
vi.mock("@/lib/db", () => ({
  withDbRetry: (op: (client: { execute: typeof mockExecute }) => Promise<unknown>) =>
    op({ execute: mockExecute }),
}));

import { GET } from "../route";

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 ok with no-store when database responds", async () => {
    mockExecute.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "ok", db: "up" });
  });

  it("returns 503 degraded without leaking internal error details when database fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockExecute.mockRejectedValueOnce(new Error("FATAL: password auth failed for secret-host"));

    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body).toEqual({ status: "degraded", db: "down" });
    expect(JSON.stringify(body)).not.toContain("secret-host");
    errorSpy.mockRestore();
  });
});
