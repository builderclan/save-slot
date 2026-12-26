import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockNotFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
const mockGetCurrentUser = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
  notFound: () => mockNotFound(),
}));

vi.mock("@/server/auth", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

vi.mock("@/server/reports", () => ({
  getDossierPayload: vi.fn(),
}));

import InternalEventDetailPage from "../page";

describe("InternalEventDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated visitors to login with returnTo", async () => {
    mockGetCurrentUser.mockResolvedValue(null);

    await expect(
      InternalEventDetailPage({
        params: Promise.resolve({ id: "event-123" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?returnTo=/events/event-123");

    expect(mockRedirect).toHaveBeenCalledWith("/login?returnTo=/events/event-123");
  });
});
