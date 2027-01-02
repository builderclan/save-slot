import { eq } from "drizzle-orm";
import { collegeSettings } from "@/db/schema";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";
import { DEFAULT_SCHEDULING_POLICY } from "@/lib/conflicts/timezone";
import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import type { DbClientOrTx } from "@/server/conflicts";

export interface SchedulingPolicySnapshot {
  timezone: string;
  allowSundays: boolean;
  campusOpenTime: string | null;
  campusCloseTime: string | null;
  leadTimeEnabled: boolean;
  leadTimeDays: number;
}

export async function getSchedulingPolicySnapshot(
  client: DbClientOrTx,
): Promise<SchedulingPolicySnapshot> {
  const [row] = await client
    .select({
      timezone: collegeSettings.timezone,
      allowSundays: collegeSettings.allowSundays,
      campusOpenTime: collegeSettings.campusOpenTime,
      campusCloseTime: collegeSettings.campusCloseTime,
      leadTimeEnabled: collegeSettings.leadTimeEnabled,
      leadTimeDays: collegeSettings.leadTimeDays,
    })
    .from(collegeSettings)
    .where(eq(collegeSettings.id, 1))
    .limit(1);

  if (!row) {
    return { ...DEFAULT_SCHEDULING_POLICY };
  }

  return {
    timezone: row.timezone || DEFAULT_CAMPUS_TIMEZONE,
    allowSundays: row.allowSundays ?? DEFAULT_SCHEDULING_POLICY.allowSundays,
    campusOpenTime:
      row.campusOpenTime === undefined
        ? DEFAULT_SCHEDULING_POLICY.campusOpenTime
        : row.campusOpenTime,
    campusCloseTime:
      row.campusCloseTime === undefined
        ? DEFAULT_SCHEDULING_POLICY.campusCloseTime
        : row.campusCloseTime,
    leadTimeEnabled: row.leadTimeEnabled ?? true,
    leadTimeDays: row.leadTimeDays ?? DEFAULT_LEAD_TIME_DAYS,
  };
}
