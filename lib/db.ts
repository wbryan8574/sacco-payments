import { Pool } from "pg";

const globalForPool = globalThis as unknown as { saccoPool?: Pool };
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured for SACCO Payments.");
}

export const pool =
  globalForPool.saccoPool ??
  new Pool({
    connectionString,
    max: 4,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    ssl: { rejectUnauthorized: true },
  });

if (process.env.NODE_ENV !== "production") globalForPool.saccoPool = pool;
