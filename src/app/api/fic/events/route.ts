import { NextResponse } from "next/server";
import { handleStage2EventsGet } from "@/server/stage2";

export async function GET(request: Request) {
  try {
    return await handleStage2EventsGet(request, "fic");
  } catch (err: unknown) {
    console.error("[GET /api/fic/events] Error:", err);
    return NextResponse.json(
      { error: "Failed to load FIC events" },
      { status: 500 },
    );
  }
}
