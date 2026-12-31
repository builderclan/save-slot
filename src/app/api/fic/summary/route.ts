import { NextResponse } from "next/server";
import { handleStage2SummaryGet } from "@/server/stage2";

export async function GET() {
  try {
    return await handleStage2SummaryGet("fic");
  } catch (err: unknown) {
    console.error("[GET /api/fic/summary] Error:", err);
    return NextResponse.json(
      { error: "Failed to load FIC summary" },
      { status: 500 },
    );
  }
}
