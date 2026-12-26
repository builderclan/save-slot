import { NextResponse } from "next/server";
import { getPublicVerifyPayload } from "@/server/reports";
import {
  consumeRateLimit,
  getClientIp,
  VERIFY_IP_POLICY,
} from "@/lib/rate-limit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string[] }> }
) {
  try {
    const rateLimit = await consumeRateLimit(
      `verify:ip:${getClientIp(request)}`,
      VERIFY_IP_POLICY
    );
    if (rateLimit.isLocked) {
      return NextResponse.json(
        { error: "Too many verification requests. Please wait before trying again." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.remainingSeconds),
          },
        }
      );
    }

    const { code } = await params;
    let refCode: string;
    try {
      refCode = code.map((s) => decodeURIComponent(s)).join("/");
    } catch {
      return NextResponse.json(
        { error: "Invalid reference code encoding" },
        { status: 400 }
      );
    }
    const result = await getPublicVerifyPayload(refCode);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data);
  } catch (err: unknown) {
    console.error("[GET /api/verify/[...code]] Error:", err);
    return NextResponse.json({ error: "Failed to verify event reference" }, { status: 500 });
  }
}
