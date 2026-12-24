import { createClient } from "@supabase/supabase-js";

/**
 * Creates a server-only Supabase client authenticated with the service role key.
 * Never import this module from Client Components or expose `SUPABASE_SERVICE_ROLE_KEY`.
 */
export function createAdminClient(fetcher: typeof fetch = fetch) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    const missing = [
      !supabaseUrl ? "NEXT_PUBLIC_SUPABASE_URL" : null,
      !serviceRoleKey ? "SUPABASE_SERVICE_ROLE_KEY" : null,
    ].filter(Boolean);
    throw new Error(
      `Missing required Supabase admin environment variable(s): ${missing.join(", ")}`
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: { fetch: fetcher },
  });
}
