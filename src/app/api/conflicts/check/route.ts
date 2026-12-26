import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { checkEventConflicts, type SchedulingPolicy } from "@/lib/conflicts/engine";
import { DEFAULT_SCHEDULING_POLICY } from "@/lib/conflicts/timezone";
import { ConflictCheckSchema } from "@/lib/validations";
import { withDbRetry } from "@/lib/db";
import { collegeSettings } from "@/db/schema";
import { validateAudienceDepartments } from "@/lib/validations/validate-audience";

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = ConflictCheckSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMsg = parsed.error.issues[0]?.message || "Invalid conflict check parameters";
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    const {
      venueId,
      startTime,
      endTime,
      category,
      audience,
      targetAudience,
      excludeEventId,
    } = parsed.data;

    if (audience) {
      const audienceCheck = await validateAudienceDepartments(audience.departments);
      if (!audienceCheck.valid) {
        return NextResponse.json(
          {
            error: `Unknown or inactive department code(s): ${audienceCheck.invalidCodes.join(", ")}`,
          },
          { status: 400 },
        );
      }
    }

    let schedulingPolicy: SchedulingPolicy = { ...DEFAULT_SCHEDULING_POLICY };
    try {
      const rows = await withDbRetry((client) =>
        client
          .select({
            timezone: collegeSettings.timezone,
            allowSundays: collegeSettings.allowSundays,
            campusOpenTime: collegeSettings.campusOpenTime,
            campusCloseTime: collegeSettings.campusCloseTime,
          })
          .from(collegeSettings)
          .where(eq(collegeSettings.id, 1))
          .limit(1)
      );
      if (rows?.[0]) {
        schedulingPolicy = rows[0];
      }
    } catch (settingsErr) {
      console.warn(
        "[POST /api/conflicts/check] Failed to load collegeSettings; using default scheduling policy.",
        settingsErr,
      );
    }

    const result = await checkEventConflicts({
      venueId,
      startTime,
      endTime,
      category,
      audience,
      targetAudience,
      excludeEventId,
      schedulingPolicy,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    console.error("[POST /api/conflicts/check] Error:", err);
    return NextResponse.json({ error: "Conflict check failed" }, { status: 500 });
  }
}
