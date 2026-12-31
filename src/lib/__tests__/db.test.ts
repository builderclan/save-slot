import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  extractPgErrorInfo,
  getDatabaseConnectionString,
  getDbPool,
  isPoolClosedError,
  isTransientConnectionError,
  resetDbPool,
  withDbRetry,
} from "../db";
import { Pool, type PoolConfig } from "pg";

// Mock pg.Pool to inspect constructor arguments
vi.mock("pg", () => {
  class MockPool {
    config: PoolConfig;
    on = vi.fn();
    query = vi.fn();
    connect = vi.fn();
    end = vi.fn().mockResolvedValue(undefined);

    constructor(config: PoolConfig) {
      this.config = config;
    }
  }

  return {
    Pool: vi.fn().mockImplementation(function (config: PoolConfig) {
      return new MockPool(config);
    }),
  };
});

describe("Database Configuration & Hybrid Resolution", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    resetDbPool();
    process.env = { ...originalEnv };
    delete process.env.DATABASE_URL;
    delete process.env.DB_HOST;
    delete process.env.DB_PORT;
    delete process.env.DB_USER;
    delete process.env.DB_PASSWORD;
    delete process.env.DB_password;
    delete process.env.DB_NAME;
    delete process.env.DB_CONNECTION_TIMEOUT_MS;
  });

  afterEach(() => {
    resetDbPool();
    process.env = originalEnv;
  });

  describe("getDatabaseConnectionString()", () => {
    it("returns DATABASE_URL directly when present", () => {
      process.env.DATABASE_URL = "postgresql://user:pass@remotehost:6543/db?sslmode=require";
      expect(getDatabaseConnectionString()).toBe(
        "postgresql://user:pass@remotehost:6543/db?sslmode=require"
      );
    });

    it("constructs connection string from DB_* variables when DATABASE_URL is missing", () => {
      process.env.DB_HOST = "aws-0.pooler.supabase.com";
      process.env.DB_PORT = "6543";
      process.env.DB_USER = "postgres.proj";
      process.env.DB_PASSWORD = "my-secret-password";
      process.env.DB_NAME = "postgres";

      const conn = getDatabaseConnectionString();
      expect(conn).toBe(
        "postgresql://postgres.proj:my-secret-password@aws-0.pooler.supabase.com:6543/postgres?sslmode=require"
      );
    });

    it("URL-encodes special characters in user and password", () => {
      process.env.DB_HOST = "db.example.com";
      process.env.DB_PORT = "5432";
      process.env.DB_USER = "user@special";
      process.env.DB_PASSWORD = "pass#word/with%chars";
      process.env.DB_NAME = "testdb";

      const conn = getDatabaseConnectionString();
      expect(conn).toBe(
        "postgresql://user%40special:pass%23word%2Fwith%25chars@db.example.com:5432/testdb?sslmode=require"
      );
    });

    it("returns empty string when required DB_* variables are missing", () => {
      process.env.DB_HOST = "db.example.com";
      // Missing user and password
      expect(getDatabaseConnectionString()).toBe("");
    });
  });

  describe("getDbPool()", () => {
    it("initializes Pool with connectionString when DATABASE_URL is present", () => {
      process.env.DATABASE_URL = "postgresql://unified:url@remote:6543/prod";

      const pool = getDbPool();
      expect(Pool).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionString: "postgresql://unified:url@remote:6543/prod",
          statement_timeout: 10000,
        })
      );
      expect(pool).toBeDefined();
    });

    it("initializes Pool with discrete parameters when DATABASE_URL is missing but DB_* is set", () => {
      process.env.DB_HOST = "cluster.pooler.supabase.com";
      process.env.DB_PORT = "6543";
      process.env.DB_USER = "postgres.ref";
      process.env.DB_PASSWORD = "secure-pass-123";
      process.env.DB_NAME = "postgres";

      const pool = getDbPool();
      expect(Pool).toHaveBeenCalledWith(
        expect.objectContaining({
          host: "cluster.pooler.supabase.com",
          port: 6543,
          user: "postgres.ref",
          password: "secure-pass-123",
          database: "postgres",
        })
      );
      expect(pool).toBeDefined();
    });

    it("throws descriptive error when neither DATABASE_URL nor DB_* credentials exist", () => {
      expect(() => getDbPool()).toThrowError(
        /Missing required database credentials/i
      );
    });

    it("defaults connectionTimeoutMillis to 10000 and respects DB_CONNECTION_TIMEOUT_MS", () => {
      process.env.DATABASE_URL = "postgresql://unified:url@remote:6543/prod";

      getDbPool();
      expect(Pool).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionTimeoutMillis: 10000,
        })
      );

      resetDbPool();
      process.env.DB_CONNECTION_TIMEOUT_MS = "15000";
      getDbPool();
      expect(Pool).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionTimeoutMillis: 15000,
        })
      );
    });

    it("enables TLS rejectUnauthorized by default in production unless explicitly disabled", () => {
      process.env.DATABASE_URL = "postgresql://unified:url@remote:6543/prod";
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.DB_SSL_CA;
      delete process.env.DB_SSL_REJECT_UNAUTHORIZED;

      getDbPool();
      expect(Pool).toHaveBeenLastCalledWith(
        expect.objectContaining({
          ssl: { rejectUnauthorized: true },
        })
      );

      resetDbPool();
      process.env.DB_SSL_REJECT_UNAUTHORIZED = "false";
      getDbPool();
      expect(Pool).toHaveBeenLastCalledWith(
        expect.objectContaining({
          ssl: { rejectUnauthorized: false },
        })
      );

      vi.unstubAllEnvs();
    });
  });

  describe("isTransientConnectionError()", () => {
    it("detects direct transient connection errors", () => {
      expect(
        isTransientConnectionError(new Error("timeout exceeded when trying to connect"))
      ).toBe(true);
      expect(
        isTransientConnectionError(Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }))
      ).toBe(true);
    });

    it("detects Drizzle-wrapped transient errors via err.cause", () => {
      const wrapped = new Error(
        'Failed query: select "id" from "departments"',
        { cause: new Error("timeout exceeded when trying to connect") }
      );
      expect(isTransientConnectionError(wrapped)).toBe(true);

      const nestedCode = new Error("Failed query", {
        cause: Object.assign(new Error("terminated"), { code: "57P01" }),
      });
      expect(isTransientConnectionError(nestedCode)).toBe(true);
    });

    it("returns false for non-transient errors and handles circular causes safely", () => {
      expect(isTransientConnectionError(new Error("duplicate key value violates unique constraint"))).toBe(false);

      const circular: Error & { cause?: unknown } = new Error("application error");
      circular.cause = circular;
      expect(isTransientConnectionError(circular)).toBe(false);

      const nonStringCause = new Error("validation failed", {
        cause: { message: 503 },
      });
      expect(isTransientConnectionError(nonStringCause)).toBe(false);
    });
  });

  describe("extractPgErrorInfo()", () => {
    it("unwraps code and constraint from Drizzle-wrapped errors", () => {
      const wrapped = new Error("Failed query", {
        cause: Object.assign(new Error("duplicate key"), {
          code: "23505",
          constraint: "communities_slug_unique",
        }),
      });
      expect(extractPgErrorInfo(wrapped)).toEqual({
        code: "23505",
        constraint: "communities_slug_unique",
      });
    });

    it("handles circular causes without infinite recursion", () => {
      const circular: Error & { cause?: unknown } = new Error("loop");
      circular.cause = circular;
      expect(extractPgErrorInfo(circular)).toEqual({});
    });
  });

  describe("withDbRetry()", () => {
    it("retries when a Drizzle-wrapped transient connection error is thrown", async () => {
      process.env.DATABASE_URL = "postgresql://unified:url@remote:6543/prod";
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      let attempts = 0;
      const result = await withDbRetry(async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('Failed query: select "id" from "departments"', {
            cause: new Error("timeout exceeded when trying to connect"),
          });
        }
        return "ok";
      });

      expect(result).toBe("ok");
      expect(attempts).toBe(2);
      warnSpy.mockRestore();
    });

    it("does not reset the shared pool on single-query transient errors", async () => {
      process.env.DATABASE_URL = "postgresql://unified:url@remote:6543/prod";
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const poolBefore = getDbPool();
      let attempts = 0;
      const result = await withDbRetry(async () => {
        attempts += 1;
        if (attempts === 1) {
          throw Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
        }
        return "ok";
      });

      expect(result).toBe("ok");
      expect(getDbPool()).toBe(poolBefore);
      expect(isPoolClosedError(new Error("pool has ended"))).toBe(true);
      expect(isPoolClosedError(Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }))).toBe(false);
      warnSpy.mockRestore();
    });

    it("resets and recreates the shared pool when a pool-ended error occurs", async () => {
      process.env.DATABASE_URL = "postgresql://unified:url@remote:6543/prod";
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const poolBefore = getDbPool();
      let attempts = 0;
      const result = await withDbRetry(async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error("Cannot use a pool after calling end on the pool");
        }
        return "ok";
      });

      expect(result).toBe("ok");
      expect(attempts).toBe(2);
      expect(getDbPool()).not.toBe(poolBefore);
      warnSpy.mockRestore();
    });
  });
});
