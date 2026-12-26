import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";

const mockConsumeRateLimit = vi.fn();

vi.mock("@/server/reports", () => ({
  getPublicVerifyPayload: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  VERIFY_IP_POLICY: { maxAttempts: 60, windowMs: 60000, cooldownMs: 60000 },
  getClientIp: vi.fn(() => "127.0.0.1"),
  consumeRateLimit: (...args: unknown[]) => mockConsumeRateLimit(...args),
}));

import { getPublicVerifyPayload } from "@/server/reports";

describe("GET /api/verify/[...code]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConsumeRateLimit.mockResolvedValue({
      isLocked: false,
      remainingSeconds: 0,
      remainingMinutes: 0,
    });
  });

  it("returns 404 when reference code is not found", async () => {
    vi.mocked(getPublicVerifyPayload).mockResolvedValue({
      ok: false,
      status: 404,
      error: "No verified event record found for this reference code.",
    });

    const res = await GET(new Request("http://localhost/api/verify/AISAT-INVALID"), {
      params: Promise.resolve({ code: ["AISAT-INVALID"] }),
    });
    expect(res.status).toBe(404);
  });

  it("returns verified payload without auth for slash-separated reference codes", async () => {
    vi.mocked(getPublicVerifyPayload).mockResolvedValue({
      ok: true,
      data: {
        reference_number: "AISAT/CSE/2026-27/001",
        academic_year: "2026-27",
        title: "AI Workshop",
        origin_type: "department",
        host_name: "Computer Science & Engineering",
        host_code: "CSE",
        community_scope: null,
        category: "technical",
        start_time: "2026-11-20T09:00:00Z",
        end_time: "2026-11-20T16:00:00Z",
        location_name: "Main Seminar Hall",
        venue_name: "Main Seminar Hall",
        venue_building: "Academic Block A",
        status: "completed",
        is_lead_time_overridden: false,
        college_name: "AISAT",
        college_short_code: "AISAT",
        letterhead_subtitle: null,
        co_hosts: [],
        approval_chain: [],
      },
    });

    const res = await GET(new Request("http://localhost/api/verify/AISAT/CSE/2026-27/001"), {
      params: Promise.resolve({ code: ["AISAT", "CSE", "2026-27", "001"] }),
    });
    expect(res.status).toBe(200);
    expect(getPublicVerifyPayload).toHaveBeenCalledWith("AISAT/CSE/2026-27/001");
    const json = await res.json();
    expect(json.reference_number).toBe("AISAT/CSE/2026-27/001");
    expect(json.status).toBe("completed");
  });

  it("returns 429 with Retry-After when verification rate limit is exceeded", async () => {
    mockConsumeRateLimit.mockResolvedValueOnce({
      isLocked: true,
      remainingSeconds: 45,
      remainingMinutes: 1,
    });

    const res = await GET(new Request("http://localhost/api/verify/AISAT/CSE/2026-27/001"), {
      params: Promise.resolve({ code: ["AISAT", "CSE", "2026-27", "001"] }),
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("45");
    expect(getPublicVerifyPayload).not.toHaveBeenCalled();
  });

  it("returns 400 when reference code contains malformed percent-encoding", async () => {
    const res = await GET(new Request("http://localhost/api/verify/BAD"), {
      params: Promise.resolve({ code: ["%E0%A4%A"] }),
    });
    expect(res.status).toBe(400);
    expect(getPublicVerifyPayload).not.toHaveBeenCalled();
  });
});
