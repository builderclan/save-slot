import { describe, it, expect, beforeEach } from "vitest";
import { resetEnvCacheForTesting, validateServerEnv } from "../env";

describe("validateServerEnv()", () => {
  beforeEach(() => {
    resetEnvCacheForTesting();
  });

  it("accepts a valid configuration with DATABASE_URL", () => {
    const env = validateServerEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      NEXT_PUBLIC_APP_URL: "https://events.aisat.ac.in",
      DATABASE_URL: "postgresql://user:pass@host:6543/postgres",
    });

    expect(env.NEXT_PUBLIC_APP_URL).toBe("https://events.aisat.ac.in");
  });

  it("accepts discrete DB_* variables without DATABASE_URL in development", () => {
    const env = validateServerEnv({
      NODE_ENV: "development",
      NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      DB_HOST: "localhost",
      DB_USER: "postgres",
      DB_PASSWORD: "secret",
    });

    expect(env.DB_HOST).toBe("localhost");
  });

  it("fails when database credentials are missing and never leaks secret values", () => {
    expect(() =>
      validateServerEnv({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "super-secret-anon-token",
      })
    ).toThrow(/DATABASE_URL/);

    try {
      validateServerEnv({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "super-secret-anon-token",
      });
    } catch (err) {
      expect(String(err)).not.toContain("super-secret-anon-token");
    }
  });

  it("requires NEXT_PUBLIC_APP_URL in production", () => {
    expect(() =>
      validateServerEnv({
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        DATABASE_URL: "postgresql://user:pass@host:6543/postgres",
      })
    ).toThrow(/NEXT_PUBLIC_APP_URL/);
  });

  it("rejects non-http(s) URL schemes for app and supabase URLs", () => {
    expect(() =>
      validateServerEnv({
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "ftp://proj.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        NEXT_PUBLIC_APP_URL: "https://events.aisat.ac.in",
        DATABASE_URL: "postgresql://user:pass@host:6543/postgres",
      })
    ).toThrow(/http:\/\/ or https:\/\//);

    expect(() =>
      validateServerEnv({
        NODE_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        NEXT_PUBLIC_APP_URL: "javascript:alert(1)",
        DATABASE_URL: "postgresql://user:pass@host:6543/postgres",
      })
    ).toThrow(/http:\/\/ or https:\/\//);
  });
});
