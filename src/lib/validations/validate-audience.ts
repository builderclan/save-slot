import { and, eq, inArray } from "drizzle-orm";
import { departments } from "@/db/schema";
import { withDbRetry } from "@/lib/db";
import { TARGET_AUDIENCE_OPTIONS } from "@/lib/validations";

const STANDARD_COHORTS = new Set<string>(TARGET_AUDIENCE_OPTIONS);

/**
 * Verifies that any non-cohort entries in `targetAudience` match active department codes in the DB.
 */
export async function validateTargetAudienceAgainstDb(
  targetAudience: string[],
): Promise<{ valid: true } | { valid: false; invalidCodes: string[] }> {
  const customCodes = Array.from(
    new Set(targetAudience.filter((item) => !STANDARD_COHORTS.has(item))),
  );

  if (customCodes.length === 0) {
    return { valid: true };
  }

  const rows = await withDbRetry((client) =>
    client
      .select({ code: departments.code })
      .from(departments)
      .where(and(eq(departments.isActive, true), inArray(departments.code, customCodes))),
  );

  const activeCodes = new Set(rows.map((r) => r.code));
  const invalidCodes = customCodes.filter((code) => !activeCodes.has(code));

  if (invalidCodes.length > 0) {
    return { valid: false, invalidCodes };
  }

  return { valid: true };
}
