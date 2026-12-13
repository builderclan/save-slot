import { and, eq, inArray } from "drizzle-orm";
import { departments } from "@/db/schema";
import { withDbRetry } from "@/lib/db";
/**
 * Verifies that every selected department code is currently active.
 */
export async function validateAudienceDepartments(
  departmentCodes: string[],
): Promise<{ valid: true } | { valid: false; invalidCodes: string[] }> {
  const selectedCodes = Array.from(new Set(departmentCodes));

  if (selectedCodes.length === 0) {
    return { valid: true };
  }

  const rows = await withDbRetry((client) =>
    client
      .select({ code: departments.code })
      .from(departments)
      .where(and(eq(departments.isActive, true), inArray(departments.code, selectedCodes))),
  );

  const activeCodes = new Set(rows.map((r) => r.code));
  const invalidCodes = selectedCodes.filter((code) => !activeCodes.has(code));

  if (invalidCodes.length > 0) {
    return { valid: false, invalidCodes };
  }

  return { valid: true };
}
