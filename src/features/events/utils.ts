import { parseISO } from "date-fns";

/**
 * Safely parses an ISO date string or Date instance into a Date object.
 */
export function toDate(val: string | Date): Date {
  return typeof val === "string" ? parseISO(val) : new Date(val);
}
