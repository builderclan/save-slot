import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strips redundant parenthetical roles from display names so they don't clash with role badges.
 * e.g. "Dr. K. S. Mathew (Principal)" -> "Dr. K. S. Mathew"
 */
export function formatDisplayName(name?: string | null): string {
  if (!name) return "";
  return name.replace(/\s*\([^)]*(Lead|Principal|Vice Principal|Admin|Campus Admin)[^)]*\)/gi, "").trim();
}

/**
 * Allows only absolute http:// or https:// URLs when rendering external links.
 */
export function toSafeExternalUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Escapes PostgreSQL LIKE/ILIKE pattern metacharacters (`\`, `%`, `_`).
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

