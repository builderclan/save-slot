import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { withDbRetry } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await withDbRetry((client) => client.execute(sql`SELECT 1`));
    return NextResponse.json(
      { status: "ok", db: "up" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("[GET /api/health] Database readiness check failed:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { status: "degraded", db: "down" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
