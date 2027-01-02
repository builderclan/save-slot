import { describe, it, expect } from "vitest";
import {
  LoginSchema,
  EventAudienceSchema,
  WorkspaceEventSchema,
  ExecutiveApproveSchema,
  ExecutiveRejectSchema,
  ClosureReportSchema,
  ConflictCheckSchema,
  CreateVenueSchema,
  UpdateVenueFullSchema,
  CreateUserSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  CreateDepartmentSchema,
  UpdateDepartmentSchema,
  UpdateCollegeSettingsSchema,
} from "../index";


describe("Zod Validation Schemas", () => {
  describe("EventAudienceSchema", () => {
    it("accepts independent groups and normalizes department codes", () => {
      const result = EventAudienceSchema.safeParse({
        departments: ["ece"],
        students: true,
        studentYears: ["1st Year"],
        faculty: true,
        staff: false,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.departments).toEqual(["ECE"]);
      }
    });

    it("requires at least one group and prevents years without students", () => {
      expect(
        EventAudienceSchema.safeParse({
          departments: ["ECE"],
          students: false,
          studentYears: ["1st Year"],
          faculty: false,
          staff: false,
        }).success,
      ).toBe(false);
      expect(
        EventAudienceSchema.safeParse({
          departments: [],
          students: false,
          studentYears: [],
          faculty: false,
          staff: false,
        }).success,
      ).toBe(false);
    });
  });

  describe("LoginSchema", () => {
    it("accepts valid email and password", () => {
      const result = LoginSchema.safeParse({
        email: "lead.coding@campus.edu",
        password: "securePassword123",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe("lead.coding@campus.edu");
      }
    });

    it("trims whitespace around emails", () => {
      const result = LoginSchema.safeParse({
        email: "  admin@campus.edu  ",
        password: "adminPassword",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe("admin@campus.edu");
      }
    });

    it("rejects invalid email formats", () => {
      const result = LoginSchema.safeParse({
        email: "not-an-email",
        password: "password123",
      });
      expect(result.success).toBe(false);
    });

    it("rejects empty password", () => {
      const result = LoginSchema.safeParse({
        email: "user@campus.edu",
        password: "",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("WorkspaceEventSchema (core rules & SafeUrlSchema)", () => {
    const validProposal = {
      originType: "community" as const,
      communityId: "11111111-1111-4111-8111-111111111111",
      title: "Annual Hackathon 2026",
      category: "Tech",
      venueId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      startTime: "2026-10-20T10:00:00.000Z",
      endTime: "2026-10-20T18:00:00.000Z",
      description: "An intensive 8-hour sprint for campus developers and engineers.",
      coverImageUrl: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5",
      externalRegistrationUrl: "https://eventbrite.com/e/hackathon",
    };

    it("accepts a complete, valid event proposal", () => {
      expect(WorkspaceEventSchema.safeParse(validProposal).success).toBe(true);
    });

    it("rejects when endTime is before or equal to startTime", () => {
      const result = WorkspaceEventSchema.safeParse({
        ...validProposal,
        startTime: "2026-10-20T18:00:00.000Z",
        endTime: "2026-10-20T10:00:00.000Z",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain("End time must be after start time");
      }
    });

    it("rejects invalid venue UUID, short titles, and unrecognized categories", () => {
      expect(
        WorkspaceEventSchema.safeParse({ ...validProposal, venueId: "not-a-valid-uuid" }).success
      ).toBe(false);
      expect(
        WorkspaceEventSchema.safeParse({ ...validProposal, title: "Hi" }).success
      ).toBe(false);
      expect(
        WorkspaceEventSchema.safeParse({ ...validProposal, category: "GamingParty" }).success
      ).toBe(false);
    });

    it("rejects javascript: URLs in externalRegistrationUrl and coverImageUrl (Stored XSS defense)", () => {
      const regResult = WorkspaceEventSchema.safeParse({
        ...validProposal,
        externalRegistrationUrl: "javascript:alert(document.cookie)",
      });
      expect(regResult.success).toBe(false);
      if (!regResult.success) {
        expect(regResult.error.issues[0]?.message).toContain("URL must start with http:// or https://");
      }

      const coverResult = WorkspaceEventSchema.safeParse({
        ...validProposal,
        coverImageUrl: "javascript:void(0)",
      });
      expect(coverResult.success).toBe(false);
    });
  });

  describe("ExecutiveApproveSchema & ExecutiveRejectSchema", () => {
    it("accepts optional override fields and remarks on approval", () => {
      expect(ExecutiveApproveSchema.safeParse({}).success).toBe(true);
      expect(
        ExecutiveApproveSchema.safeParse({
          overrideLeadTime: true,
          overrideReason: "Principal directive",
          remarks: "Approved for Main Hall",
        }).success
      ).toBe(true);
    });

    it("requires a clear rejectionReason (minimum 5 chars) on rejection", () => {
      expect(
        ExecutiveRejectSchema.safeParse({ rejectionReason: "Venue booked" }).success
      ).toBe(true);
      expect(ExecutiveRejectSchema.safeParse({ rejectionReason: "No" }).success).toBe(false);
      expect(ExecutiveRejectSchema.safeParse({}).success).toBe(false);
    });
  });

  describe("ClosureReportSchema (fundingSource)", () => {
    it("returns a string validation error instead of invalid_union for invalid fundingSource", () => {
      const result = ClosureReportSchema.safeParse({
        fundingSource: "x",
        eventSummary: "A complete summary of the event for reporting purposes.",
        keyOutcomes: "Students built prototypes and presented final demos.",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.code).not.toBe("invalid_union");
      }
    });
  });

  describe("ConflictCheckSchema", () => {
    it("validates required venue and ISO times", () => {
      const valid = {
        venueId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        startTime: "2026-10-25T14:00:00.000Z",
        endTime: "2026-10-25T17:00:00.000Z",
      };
      expect(ConflictCheckSchema.safeParse(valid).success).toBe(true);
    });

    it("rejects missing venueId or invalid timestamp", () => {
      expect(
        ConflictCheckSchema.safeParse({
          venueId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
          startTime: "invalid-date",
          endTime: "2026-10-25T17:00:00.000Z",
        }).success
      ).toBe(false);
    });
  });

  describe("CreateVenueSchema", () => {
    it("coerces numeric string capacity to integer", () => {
      const result = CreateVenueSchema.safeParse({
        name: "Seminar Hall B",
        building: "Block 2",
        capacity: "150",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.capacity).toBe(150);
      }
    });
  });

  describe("UpdateVenueFullSchema", () => {
    it("accepts valid partial venue updates and active status toggles", () => {
      expect(UpdateVenueFullSchema.safeParse({ is_active: false }).success).toBe(true);
      expect(
        UpdateVenueFullSchema.safeParse({
          name: "Turing Auditorium",
          capacity: "250",
          is_active: true,
        }).success
      ).toBe(true);
    });

    it("rejects non-boolean is_active, short names, and non-positive capacity", () => {
      expect(UpdateVenueFullSchema.safeParse({ is_active: "yes" }).success).toBe(false);
      expect(UpdateVenueFullSchema.safeParse({ name: "A" }).success).toBe(false);
      expect(UpdateVenueFullSchema.safeParse({ capacity: 0 }).success).toBe(false);
    });
  });


  describe("CreateUserSchema", () => {
    it("accepts valid administrator provisioning payload", () => {
      const result = CreateUserSchema.safeParse({
        fullName: "Dr. Paul Mathew",
        email: "paul.mathew@campus.edu",
        password: "TempPass#2026",
        role: "admin",
      });
      expect(result.success).toBe(true);
    });

    it("accepts valid vice_principal provisioning payload", () => {
      const result = CreateUserSchema.safeParse({
        fullName: "Dr. Sarah Varghese (Vice Principal)",
        email: "viceprincipal@campus.edu",
        password: "viceprincipal123",
        role: "vice_principal",
      });
      expect(result.success).toBe(true);
    });

    it("rejects passwords shorter than 10 characters or longer than 128", () => {
      const tooShort = CreateUserSchema.safeParse({
        fullName: "Student Lead",
        email: "lead@campus.edu",
        password: "short1234",
        role: "lead",
      });
      expect(tooShort.success).toBe(false);
      if (!tooShort.success) {
        expect(tooShort.error.issues[0]?.message).toContain("at least 10 characters");
      }

      const tooLong = CreateUserSchema.safeParse({
        fullName: "Student Lead",
        email: "lead@campus.edu",
        password: "a".repeat(129),
        role: "lead",
      });
      expect(tooLong.success).toBe(false);
    });

    it("accepts all v1.0.0 faculty and student roles (hod, fic, staff, lead)", () => {
      for (const role of ["hod", "fic", "staff", "lead"] as const) {
        expect(
          CreateUserSchema.safeParse({
            fullName: "AISAT Member",
            email: `${role}@aisat.ac.in`,
            password: "Password123",
            role,
          }).success
        ).toBe(true);
      }
    });

    it("rejects unauthorized/unknown roles", () => {
      const result = CreateUserSchema.safeParse({
        fullName: "Guest Speaker",
        email: "speaker@campus.edu",
        password: "Password123",
        role: "superuser",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("ForgotPasswordSchema", () => {
    it("accepts valid email and trims whitespace", () => {
      const result = ForgotPasswordSchema.safeParse({
        email: "  student@campus.edu  ",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe("student@campus.edu");
      }
    });

    it("rejects invalid email addresses", () => {
      const result = ForgotPasswordSchema.safeParse({
        email: "not-an-email",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("Please enter a valid college email address");
      }
    });

    it("rejects empty email string", () => {
      const result = ForgotPasswordSchema.safeParse({
        email: "",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("ResetPasswordSchema", () => {
    it("accepts valid matching passwords of 10+ characters", () => {
      const result = ResetPasswordSchema.safeParse({
        password: "newSecurePassword123",
        confirmPassword: "newSecurePassword123",
      });
      expect(result.success).toBe(true);
    });

    it("rejects passwords shorter than 10 characters", () => {
      const result = ResetPasswordSchema.safeParse({
        password: "short1234",
        confirmPassword: "short1234",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain("at least 10 characters");
      }
    });

    it("rejects when confirmPassword does not match password", () => {
      const result = ResetPasswordSchema.safeParse({
        password: "secretPassword123",
        confirmPassword: "differentPassword456",
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("Passwords do not match");
        expect(result.error.issues[0]?.path).toContain("confirmPassword");
      }
    });
  });

  describe("Department & College Settings Schemas (v1.0.0)", () => {
    it("accepts valid department payload and uppercases code", () => {
      const result = CreateDepartmentSchema.safeParse({
        name: "Computer Science & Engineering",
        code: "cse",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.code).toBe("CSE");
      }
    });

    it("rejects invalid department code symbols", () => {
      expect(
        CreateDepartmentSchema.safeParse({ name: "CSE Dept", code: "C$E!" }).success
      ).toBe(false);
    });

    it("validates partial department Acting HOD toggles", () => {
      expect(
        UpdateDepartmentSchema.safeParse({ isActingHodActive: true }).success
      ).toBe(true);
    });

    it("validates college settings update payload", () => {
      const result = UpdateCollegeSettingsSchema.safeParse({
        collegeName: "AISAT",
        shortCode: "aisat",
        academicYearStartMonth: 7,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.shortCode).toBe("AISAT");
      }
    });

    it("rejects college settings when campusOpenTime >= campusCloseTime or unpaired", () => {
      const reversed = UpdateCollegeSettingsSchema.safeParse({
        campusOpenTime: "18:00",
        campusCloseTime: "08:00",
      });
      expect(reversed.success).toBe(false);

      const equal = UpdateCollegeSettingsSchema.safeParse({
        campusOpenTime: "09:00",
        campusCloseTime: "09:00",
      });
      expect(equal.success).toBe(false);

      const unpaired = UpdateCollegeSettingsSchema.safeParse({
        campusOpenTime: "08:00",
        campusCloseTime: null,
      });
      expect(unpaired.success).toBe(false);

      const omittedClose = UpdateCollegeSettingsSchema.safeParse({
        campusOpenTime: null,
      });
      expect(omittedClose.success).toBe(false);

      const validRange = UpdateCollegeSettingsSchema.safeParse({
        campusOpenTime: "08:00",
        campusCloseTime: "18:00",
      });
      expect(validRange.success).toBe(true);

      const bothCleared = UpdateCollegeSettingsSchema.safeParse({
        campusOpenTime: null,
        campusCloseTime: null,
      });
      expect(bothCleared.success).toBe(true);
    });

    it("validates IANA timezones in college settings", () => {
      expect(
        UpdateCollegeSettingsSchema.safeParse({ timezone: "Asia/Kolkata" }).success
      ).toBe(true);
      expect(
        UpdateCollegeSettingsSchema.safeParse({ timezone: "UTC" }).success
      ).toBe(true);
      expect(
        UpdateCollegeSettingsSchema.safeParse({ timezone: "Not/A_Timezone" }).success
      ).toBe(false);
    });

    it("validates leadTimeEnabled and strict integer leadTimeDays (1–365)", () => {
      expect(
        UpdateCollegeSettingsSchema.safeParse({ leadTimeEnabled: false }).success
      ).toBe(true);
      expect(
        UpdateCollegeSettingsSchema.safeParse({
          leadTimeEnabled: true,
          leadTimeDays: 1,
        }).success
      ).toBe(true);
      expect(
        UpdateCollegeSettingsSchema.safeParse({
          leadTimeEnabled: true,
          leadTimeDays: 7,
        }).success
      ).toBe(true);
      expect(
        UpdateCollegeSettingsSchema.safeParse({
          leadTimeEnabled: true,
          leadTimeDays: 365,
        }).success
      ).toBe(true);

      for (const bad of [0, -1, 366, 1.5, "", null, "7"]) {
        expect(
          UpdateCollegeSettingsSchema.safeParse({ leadTimeDays: bad }).success
        ).toBe(false);
      }
    });
  });
});

