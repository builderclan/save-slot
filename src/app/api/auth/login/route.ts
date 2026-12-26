import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthSessionForUser, getDefaultRedirectPath } from "@/server/auth";
import { LoginSchema } from "@/lib/validations";
import {
  getClientIp,
  getClientRateLimitKey,
  checkAuthRateLimit,
  recordFailedAuthAttempt,
  recordRateLimitAttempt,
  clearAuthRateLimit,
  clearRateLimitMemoryCacheForTesting,
  pickLongestRateLimit,
  LOGIN_IP_POLICY,
} from "@/lib/rate-limit";

export { clearRateLimitMemoryCacheForTesting as clearLoginAttemptsForTesting };

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = LoginSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMessage = parsed.error.issues[0]?.message || "Invalid login credentials";
      return NextResponse.json({ error: errorMessage }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const pairKey = `login:pair:${getClientRateLimitKey(request, normalizedEmail)}`;
    const ipKey = `login:ip:${getClientIp(request)}`;

    const [pairLimit, ipLimit] = await Promise.all([
      checkAuthRateLimit(pairKey),
      checkAuthRateLimit(ipKey),
    ]);
    const activeLimit = pickLongestRateLimit(pairLimit, ipLimit);

    if (activeLimit.isLocked) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Please wait ${activeLimit.remainingMinutes} minute${
            activeLimit.remainingMinutes === 1 ? "" : "s"
          } before trying again.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(activeLimit.remainingSeconds),
          },
        }
      );
    }

    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (authError || !authData.user) {
      await Promise.all([
        recordFailedAuthAttempt(pairKey),
        recordRateLimitAttempt(ipKey, LOGIN_IP_POLICY),
      ]);
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const session = await resolveAuthSessionForUser(authData.user.id, authData.user.email);
    if (!session) {
      try {
        await supabase.auth.signOut();
      } catch (signOutErr) {
        console.warn("[POST /api/auth/login] signOut after inactive rejection failed:", signOutErr);
      }
      return NextResponse.json(
        { error: "Account is inactive or not provisioned. Please contact Campus Admin." },
        { status: 403 }
      );
    }

    // Clear only the IP+email bucket so valid logins do not reset IP-level spray tracking
    await clearAuthRateLimit(pairKey);

    const redirectUrl = getDefaultRedirectPath(session);

    return NextResponse.json({
      success: true,
      user: {
        id: session.userId,
        email: session.email,
        fullName: session.profile.full_name,
        role: session.profile.role,
      },
      redirectUrl,
    });
  } catch (err: unknown) {
    console.error("[POST /api/auth/login] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
