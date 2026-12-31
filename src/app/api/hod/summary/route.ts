import { NextResponse } from "next/server";
import { handleStage2SummaryGet } from "@/server/stage2";

export async function GET() {
  try {
    return await handleStage2SummaryGet("hod");
  } catch (err: unknown) {
    console.error("[GET /api/hod/summary] Error:", err);
    return NextResponse.json(
      { error: "Failed to load HOD summary" },
      { status: 500 },
    );
  }
}
