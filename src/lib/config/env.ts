import { z } from "zod";

const HttpUrlSchema = z
  .string()
  .trim()
  .pipe(z.url())
  .refine((value) => /^https?:\/\//i.test(value), {
    message: "Must be an http:// or https:// URL",
  });

const ServerEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    NEXT_PUBLIC_SUPABASE_URL: HttpUrlSchema,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().min(1),
    NEXT_PUBLIC_APP_URL: HttpUrlSchema.optional().or(z.literal("")),
    DATABASE_URL: z.string().trim().optional().or(z.literal("")),
    DB_HOST: z.string().trim().optional().or(z.literal("")),
    DB_USER: z.string().trim().optional().or(z.literal("")),
    DB_PASSWORD: z.string().trim().optional().or(z.literal("")),
    DB_password: z.string().trim().optional().or(z.literal("")),
    DB_PORT: z.string().trim().optional().or(z.literal("")),
    DB_NAME: z.string().trim().optional().or(z.literal("")),
  })
  .superRefine((env, ctx) => {
    const hasDatabaseUrl = Boolean(env.DATABASE_URL);
    const hasDiscreteDb =
      Boolean(env.DB_HOST) &&
      Boolean(env.DB_USER) &&
      Boolean(env.DB_PASSWORD || env.DB_password);

    if (!hasDatabaseUrl && !hasDiscreteDb) {
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "Provide DATABASE_URL or DB_HOST, DB_USER, and DB_PASSWORD",
      });
    }

    if (env.NODE_ENV === "production" && !env.NEXT_PUBLIC_APP_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["NEXT_PUBLIC_APP_URL"],
        message: "NEXT_PUBLIC_APP_URL is required in production",
      });
    }
  });

export type ValidatedServerEnv = z.infer<typeof ServerEnvSchema>;

let cachedEnv: ValidatedServerEnv | null = null;

/**
 * Lazily validates required server environment variables once per process.
 * Throws a descriptive error listing variable names only (never secret values).
 */
export function validateServerEnv(
  source: NodeJS.ProcessEnv = process.env
): ValidatedServerEnv {
  if (source === process.env && cachedEnv) {
    return cachedEnv;
  }

  const parsed = ServerEnvSchema.safeParse({
    NODE_ENV: source.NODE_ENV,
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: source.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: source.NEXT_PUBLIC_APP_URL,
    DATABASE_URL: source.DATABASE_URL,
    DB_HOST: source.DB_HOST,
    DB_USER: source.DB_USER,
    DB_PASSWORD: source.DB_PASSWORD,
    DB_password: source.DB_password,
    DB_PORT: source.DB_PORT,
    DB_NAME: source.DB_NAME,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  if (source === process.env) {
    cachedEnv = parsed.data;
  }
  return parsed.data;
}

export function resetEnvCacheForTesting(): void {
  cachedEnv = null;
}
