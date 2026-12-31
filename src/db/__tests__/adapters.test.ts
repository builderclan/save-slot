import { describe, it, expect } from "vitest";
import {
  formatCampusEvent,
  formatCommunity,
  formatPublicCampusEvent,
  type DrizzleEventRow,
} from "../adapters";

describe("formatCampusEvent adapter", () => {
  it("maps creator and community lead_name accurately", () => {
    const rawRow: DrizzleEventRow = {
      id: "ev-1",
      originType: "community",
      communityId: "comm-1",
      title: "Startup Pitch Arena",
      slug: "startup-pitch-arena",
      description: "Pitch competition",
      category: "Career",
      targetAudience: ["All Students"],
      startTime: new Date("2026-10-25T14:00:00Z"),
      endTime: new Date("2026-10-25T17:00:00Z"),
      locationName: "Central Quad",
      status: "published",
      community: {
        id: "comm-1",
        name: "Entrepreneurship Cell",
        slug: "ecell",
        code: "ECELL",
        scope: "internal",
        category: "Career",
        leadName: "Marcus Vance (E-Cell Lead)",
      },
      creator: {
        id: "user-lead-1",
        fullName: "Marcus Vance (E-Cell Lead)",
        email: "lead.ecell@campus.edu",
        role: "lead",
      },
      reviewer: {
        id: "user-admin-1",
        fullName: "Dr. Veena V (Vice Principal)",
        email: "vp@campus.edu",
        role: "vice_principal",
      },
    };

    const formatted = formatCampusEvent(rawRow);

    expect(formatted.id).toBe("ev-1");
    expect(formatted.community?.name).toBe("Entrepreneurship Cell");
    expect(formatted.community?.lead_name).toBe("Marcus Vance (E-Cell Lead)");
    expect(formatted.creator).toEqual({
      id: "user-lead-1",
      full_name: "Marcus Vance (E-Cell Lead)",
      email: "lead.ecell@campus.edu",
      role: "lead",
    });
    expect(formatted.reviewer?.full_name).toBe("Dr. Veena V (Vice Principal)");
  });

  it("handles missing creator gracefully and maps community fallback", () => {
    const rawRow: DrizzleEventRow = {
      id: "ev-2",
      originType: "community",
      communityId: "comm-2",
      title: "Legacy Event",
      slug: "legacy-event",
      description: "No direct creator",
      category: "Tech",
      startTime: new Date("2026-10-25T14:00:00Z"),
      endTime: new Date("2026-10-25T17:00:00Z"),
      locationName: "Lab 1",
      status: "published",
      community: {
        id: "comm-2",
        name: "Coding Club",
        slug: "coding-club",
        code: "CC",
        scope: "internal",
        leadName: "Alex Chen (Coding Lead)",
      },
    };

    const formatted = formatCampusEvent(rawRow);

    expect(formatted.creator).toBeUndefined();
    expect(formatted.community?.lead_name).toBe("Alex Chen (Coding Lead)");
  });

  it("normalizes legacy audience tags into the new dimensions", () => {
    const formatted = formatCampusEvent({
      id: "ev-legacy",
      originType: "department",
      title: "Legacy ECE event",
      slug: "legacy-ece-event",
      description: "Legacy audience conversion",
      category: "Academic",
      targetAudience: ["ECE", "Final Year", "Faculty & Staff"],
      startTime: new Date("2026-10-25T14:00:00Z"),
      endTime: new Date("2026-10-25T17:00:00Z"),
      locationName: "Lab 1",
      status: "published",
    });

    expect(formatted.audience).toEqual({
      departments: ["ECE"],
      students: true,
      studentYears: ["4th Year"],
      faculty: true,
      staff: true,
    });
    expect(formatted.target_audience).toEqual([
      "ECE",
      "4th Year Students",
      "Faculty",
      "Staff",
    ]);
  });

  it("treats College-origin events as campus-wide for every audience group", () => {
    const formatted = formatCampusEvent({
      id: "ev-college",
      originType: "college",
      title: "College event",
      slug: "college-event",
      description: "Campus-wide audience",
      category: "Academic",
      targetAudience: ["All Students"],
      startTime: new Date("2026-10-25T14:00:00Z"),
      endTime: new Date("2026-10-25T17:00:00Z"),
      locationName: "Main Hall",
      status: "published",
    });

    expect(formatted.audience).toEqual({
      departments: [],
      students: true,
      studentYears: [],
      faculty: true,
      staff: true,
    });
    expect(formatted.target_audience).toEqual(["All Campus"]);
  });
});

describe("formatCommunity adapter", () => {
  it("extracts lead and active fic_names from community members", () => {
    const formatted = formatCommunity({
      id: "comm-3",
      name: "Coding Club",
      slug: "coding-club",
      code: "CC",
      scope: "internal",
      category: "Tech",
      members: [
        { role: "lead", user: { fullName: "Alex Chen", email: "alex@aisat.ac.in" } },
        { role: "fic", user: { fullName: "Prof. Arun Kumar", email: "arun@aisat.ac.in" } },
        { role: "fic", user: { fullName: "Prof. Deepa George", email: "deepa@aisat.ac.in" } },
      ],
    } as Parameters<typeof formatCommunity>[0]);

    expect(formatted.lead_name).toBe("Alex Chen");
    expect(formatted.lead_email).toBe("alex@aisat.ac.in");
    expect(formatted.fic_names).toEqual(["Prof. Arun Kumar", "Prof. Deepa George"]);
  });
});

describe("formatPublicCampusEvent adapter", () => {
  it("strips virtual_link and internal governance fields", () => {
    const publicEvent = formatPublicCampusEvent({
      id: "ev-public",
      originType: "community",
      title: "Online Seminar",
      slug: "online-seminar",
      description: "Public webinar",
      category: "Tech",
      startTime: new Date("2026-10-25T14:00:00Z"),
      endTime: new Date("2026-10-25T15:00:00Z"),
      locationName: "Online",
      isVirtual: true,
      virtualLink: "https://meet.example.com/secret-room",
      status: "published",
      estimatedBudget: 5000,
    } as DrizzleEventRow);

    expect(publicEvent.virtual_link).toBeUndefined();
    expect(publicEvent.estimated_budget).toBeUndefined();
  });
});
