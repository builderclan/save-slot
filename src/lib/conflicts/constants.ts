/**
 * Statuses that hold a soft or hard reservation on a campus venue slot.
 */
export const ACTIVE_BOOKING_STATUSES = [
  "pending_stage2",
  "pending_executive",
  "published",
  "pending_report_verification",
  "completed",
] as const;

/**
 * Subset of active booking statuses that represent tentative (unapproved) holds.
 */
export const SOFT_HOLD_STATUSES = [
  "pending_stage2",
  "pending_executive",
] as const;

export const DEFAULT_LEAD_TIME_DAYS = 7;
export const MIN_LEAD_TIME_DAYS = 1;
export const MAX_LEAD_TIME_DAYS = 365;
export const MAX_CONFLICT_RESULTS = 5;
export const SAFE_SLOT_BUFFER_MINUTES = 30;
export const SAFE_SLOT_SCAN_DAYS = 5;

export function isSoftHoldStatus(status: string): boolean {
  return (SOFT_HOLD_STATUSES as readonly string[]).includes(status);
}
