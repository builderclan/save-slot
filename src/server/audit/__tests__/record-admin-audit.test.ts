import { describe, it, expect, vi } from "vitest";
import { recordAdminAudit } from "../index";
import type { AuthSession } from "@/server/auth";

const session: AuthSession = {
  userId: "admin-1",
  email: "admin@aisat.ac.in",
  profile: {
    id: "admin-1",
    email: "admin@aisat.ac.in",
    full_name: "Rakesh Menon",
    role: "admin",
  },
  leadCommunities: [],
  ficCommunities: [],
  hodDepartments: [],
  isAdmin: true,
  isPrincipal: false,
  isVicePrincipal: false,
  isHod: false,
  isActingHod: false,
  isFic: false,
  isStaff: false,
  isLead: false,
};

describe("recordAdminAudit()", () => {
  it("records actor snapshots and strips sensitive metadata keys", async () => {
    const valuesSpy = vi.fn().mockResolvedValue([]);
    const tx = {
      insert: vi.fn().mockReturnValue({ values: valuesSpy }),
    } as unknown as Parameters<typeof recordAdminAudit>[0];

    await recordAdminAudit(tx, {
      actorSession: session,
      action: "user.created",
      targetType: "user",
      targetId: "user-123",
      metadata: {
        email: "new@aisat.ac.in",
        role: "staff",
        password: "should-be-stripped",
        serviceKey: "nope",
        authToken: "nope",
        nested: { safe: true, secretValue: "strip-me" },
      },
    });

    expect(valuesSpy).toHaveBeenCalledWith({
      actorId: "admin-1",
      actorNameSnapshot: "Rakesh Menon",
      actorRoleSnapshot: "admin",
      action: "user.created",
      targetType: "user",
      targetId: "user-123",
      metadata: {
        email: "new@aisat.ac.in",
        role: "staff",
        nested: { safe: true },
      },
    });
  });

  it("falls back to email when full_name is empty and handles null targetId", async () => {
    const valuesSpy = vi.fn().mockResolvedValue([]);
    const tx = {
      insert: vi.fn().mockReturnValue({ values: valuesSpy }),
    } as unknown as Parameters<typeof recordAdminAudit>[0];

    await recordAdminAudit(tx, {
      actorSession: {
        ...session,
        profile: { ...session.profile, full_name: "" },
      },
      action: "settings.updated",
      targetType: "settings",
      targetId: null,
    });

    expect(valuesSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        actorNameSnapshot: "admin@aisat.ac.in",
        targetId: null,
        metadata: {},
      })
    );
  });
});
