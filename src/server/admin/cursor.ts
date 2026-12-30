import { isValidUuid } from "@/lib/validations";

export interface KeysetCursor {
  v: string;
  id: string;
}

export function encodeKeysetCursor(cursor: KeysetCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeKeysetCursor(raw: string): KeysetCursor | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as unknown;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as KeysetCursor).v !== "string" ||
      typeof (parsed as KeysetCursor).id !== "string"
    ) {
      return null;
    }
    const { v, id } = parsed as KeysetCursor;
    if (!isValidUuid(id)) return null;
    return { v, id };
  } catch {
    return null;
  }
}

export function parsePageLimit(
  raw: string | null,
  fallback: number,
  max = 100,
): number {
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}
