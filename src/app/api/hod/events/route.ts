import { NextResponse } from "next/server";
import { handleStage2EventsGet } from "@/server/stage2";

export async function GET(request: Request) {
  try {
    return await handleStage2EventsGet(request, "hod");
  } catch (err: unknown) {
    console.error("[GET /api/hod/events] Error:", err);
    return NextResponse.json(
      { error: "Failed to load HOD events" },
      { status: 500 },
    );
  }
}
