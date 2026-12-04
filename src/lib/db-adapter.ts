/**
 * Database adapter abstraction for Cosign.
 *
 * - Default (zero-config): Embedded SQLite via better-sqlite3 (WAL mode) at COSIGN_DB_PATH.
 * - Production Postgres readiness: When DATABASE_URL is configured, schema parity is maintained
 *   in `db/schema.postgres.sql` and connections can be routed through a `pg` Pool adapter.
 */
export type DatabaseDriver = "sqlite" | "postgres";

export interface DatabaseAdapterInfo {
  driver: DatabaseDriver;
  target: string;
  postgresSchemaPath: string;
  walEnabled: boolean;
}

export function getDatabaseAdapterInfo(): DatabaseAdapterInfo {
  const databaseUrl = (process.env.DATABASE_URL || "").trim();
  if (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://")) {
    return {
      driver: "postgres",
      target: databaseUrl.replace(/:\/\/[^@]+@/, "://***@"),
      postgresSchemaPath: "db/schema.postgres.sql",
      walEnabled: true,
    };
  }
  return {
    driver: "sqlite",
    target:
      process.env.COSIGN_DB_PATH?.trim() ||
      (process.env.VERCEL ? "/tmp/cosign/cosign.db" : "./data/cosign.db"),
    postgresSchemaPath: "db/schema.postgres.sql",
    walEnabled: true,
  };
}
