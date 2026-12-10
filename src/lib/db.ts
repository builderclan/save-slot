import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/schema";

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  drizzleDb?: NodePgDatabase<typeof schema>;
};

export function resetDbPool(): void {
  if (globalForDb.pgPool) {
    const oldPool = globalForDb.pgPool;
    globalForDb.pgPool = undefined;
    globalForDb.drizzleDb = undefined;
    oldPool.end().catch(() => {});
  }
}

export function getDrizzleDb(): NodePgDatabase<typeof schema> {
  if (!globalForDb.drizzleDb) {
    globalForDb.drizzleDb = drizzle(getDbPool(), { schema });
  }
  return globalForDb.drizzleDb;
}

/**
 * Type-safe Drizzle ORM client wrapping the shared connection pool.
 * Uses lazy proxying to ensure safe module evaluation and connection reuse.
 */
export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_target, prop, receiver) {
    const instance = getDrizzleDb();
    const value = Reflect.get(instance, prop, receiver);
    if (typeof value === "function") {
      return value.bind(instance);
    }
    return value;
  },
});

/**
 * Executes an idempotent Drizzle database query with automatic retries on transient connection errors.
 * Passes the dynamic proxy `db` client so retries automatically acquire a fresh pool if reset.
 */
export async function withDbRetry<T>(
  operation: (client: NodePgDatabase<typeof schema>) => Promise<T>
): Promise<T> {
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation(db);
    } catch (err: unknown) {
      lastError = err;
      if (isTransientConnectionError(err) && attempt < maxAttempts) {
        console.warn(
          `Database connection issue encountered during Drizzle query (attempt ${attempt}/${maxAttempts}); refreshing connection pool and retrying in ${attempt * 150}ms...`
        );
        resetDbPool();
        await new Promise((resolve) => setTimeout(resolve, attempt * 150));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}


/**
 * Resolves the PostgreSQL connection string using the hybrid resolution strategy:
 * 1. Returns process.env.DATABASE_URL if set.
 * 2. Otherwise constructs connection string from DB_* variables (DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, DB_NAME).
 * 3. Returns empty string if credentials are insufficient.
 */
export function getDatabaseConnectionString(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  const password = process.env.DB_PASSWORD || process.env.DB_password;
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT || "6543";
  const user = process.env.DB_USER;
  const database = process.env.DB_NAME || "postgres";

  if (host && user && password) {
    return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}?sslmode=require`;
  }
  return "";
}

export function getDbPool(): Pool {
  if (!globalForDb.pgPool) {
    const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === "true";
    const connectionTimeoutMillis = parseInt(
      process.env.DB_CONNECTION_TIMEOUT_MS || "10000",
      10
    );

    const max = parseInt(
      process.env.DB_POOL_MAX || (process.env.VERCEL ? "2" : "10"),
      10
    );

    const baseConfig = {
      ssl: { rejectUnauthorized },
      max,
      idleTimeoutMillis: process.env.VERCEL ? 10000 : 30000,
      connectionTimeoutMillis,
      statement_timeout: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    };

    let pool: Pool;
    if (process.env.DATABASE_URL) {
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ...baseConfig,
      });
    } else {
      const password = process.env.DB_PASSWORD || process.env.DB_password;
      const host = process.env.DB_HOST;
      const port = parseInt(process.env.DB_PORT || "6543", 10);
      const user = process.env.DB_USER;
      const database = process.env.DB_NAME || "postgres";

      if (!password || !host || !user) {
        throw new Error(
          "Database configuration error: Missing required database credentials. Provide DATABASE_URL or DB_HOST, DB_USER, and DB_PASSWORD."
        );
      }

      pool = new Pool({
        host,
        port,
        user,
        password,
        database,
        ...baseConfig,
      });
    }

    pool.on("error", (err) => {
      console.warn("Unexpected error on idle PostgreSQL client:", err?.message || err);
      // If idle client encounters socket termination or reset, reset pool reference
      if (isTransientConnectionError(err)) {
        resetDbPool();
      }
    });

    globalForDb.pgPool = pool;
  }
  return globalForDb.pgPool;
}

export function isTransientConnectionError(err: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = err;

  for (let depth = 0; current && depth < 5 && !seen.has(current); depth++) {
    seen.add(current);
    const rawMessage = (current as { message?: unknown })?.message;
    const errorMsg =
      typeof rawMessage === "string" ? rawMessage.toLowerCase() : "";
    const errorCode = (current as { code?: string })?.code;

    if (
      errorMsg.includes("timeout exceeded") ||
      errorMsg.includes("connection timeout") ||
      errorMsg.includes("connection terminated") ||
      errorMsg.includes("terminating connection") ||
      errorMsg.includes("econnreset") ||
      errorMsg.includes("etimedout") ||
      errorMsg.includes("enotfound") ||
      errorMsg.includes("eai_again") ||
      errorMsg.includes("after calling end") ||
      errorMsg.includes("pool has ended") ||
      errorMsg.includes("closed pool") ||
      errorCode === "ECONNRESET" ||
      errorCode === "ETIMEDOUT" ||
      errorCode === "ENOTFOUND" ||
      errorCode === "EAI_AGAIN" ||
      errorCode === "57P01" ||
      errorCode === "08006" ||
      errorCode === "08001" ||
      errorCode === "08004"
    ) {
      return true;
    }

    current = (current as { cause?: unknown })?.cause;
  }

  return false;
}

/**
 * @deprecated - Legacy raw SQL helper preserved for backward compatibility (# BACKWARD COMPATIBILITY).
 * 100% of application code uses Drizzle ORM (`db` or `withDbRetry`).
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const db = getDbPool();
    try {
      return await db.query<T>(text, params);
    } catch (err: unknown) {
      lastError = err;
      if (isTransientConnectionError(err) && attempt < maxAttempts) {
        console.warn(
          `Database connection issue encountered (attempt ${attempt}/${maxAttempts}); refreshing connection pool and retrying in ${attempt * 150}ms...`
        );
        resetDbPool();
        await new Promise((resolve) => setTimeout(resolve, attempt * 150));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

/**
 * @deprecated - Legacy raw connection transaction helper preserved for backward compatibility (# BACKWARD COMPATIBILITY).
 * 100% of application code uses Drizzle ORM (`db.transaction` or `withDbRetry`).
 */
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getDbPool();
  let client: PoolClient;

  try {
    client = await pool.connect();
  } catch (err) {
    if (isTransientConnectionError(err)) {
      console.warn("Database connection issue during withTransaction connect; resetting pool and retrying...");
      resetDbPool();
      client = await getDbPool().connect();
    } else {
      throw err;
    }
  }

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
