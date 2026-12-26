import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { getDossierPayload } from "@/server/reports";
import { isValidUuid } from "@/lib/validations";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
    }
    const result = await getDossierPayload(id, session);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/reports/events/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to load event dossier" }, { status: 500 });
  }
}
