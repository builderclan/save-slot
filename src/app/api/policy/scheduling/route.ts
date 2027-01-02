import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { getSchedulingPolicySnapshot } from "@/server/settings/policy";
import { withDbRetry } from "@/lib/db";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const snapshot = await withDbRetry((client) =>
      getSchedulingPolicySnapshot(client),
    );

    return NextResponse.json(
      {
        policy: {
          leadTimeEnabled: snapshot.leadTimeEnabled,
          leadTimeDays: snapshot.leadTimeDays,
          timezone: snapshot.timezone,
        },
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err: unknown) {
    console.error("[GET /api/policy/scheduling] Error:", err);
    return NextResponse.json(
      { error: "Failed to load scheduling policy" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
