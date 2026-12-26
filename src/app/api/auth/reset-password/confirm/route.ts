import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthSessionForUser } from "@/server/auth";
import { ResetPasswordSchema } from "@/lib/validations";
import { consumeRateLimit, getClientIp, RESET_IP_POLICY } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ipLimit = await consumeRateLimit(
      `reset-confirm:ip:${getClientIp(request)}`,
      RESET_IP_POLICY
    );
    if (ipLimit.isLocked) {
      return NextResponse.json(
        { error: "Too many password reset attempts. Please wait before trying again." },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.remainingSeconds) },
        }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = ResetPasswordSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMessage = parsed.error.issues[0]?.message || "Invalid password";
      return NextResponse.json({ error: errorMessage }, { status: 400 });
    }

    const { password } = parsed.data;

    const supabase = await createClient();
    // Verify that the user has an active authenticated session (provided by the recovery token)
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "Password reset session has expired or is invalid. Please request a new link." },
        { status: 401 }
      );
    }

    const session = await resolveAuthSessionForUser(user.id, user.email);
    if (!session) {
      try {
        await supabase.auth.signOut();
      } catch (signOutErr) {
        console.warn("[POST /api/auth/reset-password/confirm] signOut after inactive rejection failed:", signOutErr);
      }
      return NextResponse.json(
        { error: "Account is inactive or not provisioned. Please contact Campus Admin." },
        { status: 403 }
      );
    }

    // Update the user's password in Supabase Auth
    const { error: updateError } = await supabase.auth.updateUser({
      password,
    });

    if (updateError) {
      console.warn("[POST /api/auth/reset-password/confirm] updateUser failed:", updateError.message);
      const lower = updateError.message.toLowerCase();
      let safeMessage = "Failed to update password. Please try again.";
      if (lower.includes("same password") || lower.includes("different from the old")) {
        safeMessage = "New password must be different from the old password.";
      } else if (lower.includes("weak") || lower.includes("at least")) {
        safeMessage = "Password does not meet minimum strength requirements.";
      } else if (lower.includes("session") || lower.includes("expired")) {
        safeMessage = "Password reset session has expired. Please request a new link.";
      }
      return NextResponse.json({ error: safeMessage }, { status: 400 });
    }

    // Invalidate the recovery session so the user must sign in cleanly with their new credentials
    await supabase.auth.signOut();

    return NextResponse.json({
      success: true,
      message: "Password successfully updated.",
    });
  } catch (err: unknown) {
    console.error("[POST /api/auth/reset-password/confirm] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
