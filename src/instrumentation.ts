import { validateServerEnv } from "@/lib/config/env";

/**
 * Next.js server startup hook: validates required environment variables
 * once when the Node.js runtime boots in production.
 */
export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NODE_ENV === "production"
  ) {
    validateServerEnv();
  }
}
