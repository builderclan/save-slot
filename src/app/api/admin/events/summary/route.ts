import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { withDbRetry } from "@/lib/db";
import { selectAdminEventSummary } from "@/server/admin/events-sql";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json(
        { error: "Unauthorized admin access" },
        { status: 403 },
      );
    }

    const summary = await withDbRetry((client) =>
      selectAdminEventSummary(client),
    );

    return NextResponse.json(summary, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/admin/events/summary] Error:", err);
    return NextResponse.json(
      { error: "Failed to load event summary" },
      { status: 500 },
    );
  }
}
