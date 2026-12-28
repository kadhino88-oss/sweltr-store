import { Pool } from "pg";
import { makeSqlStore, type SqlPool } from "@/lib/sql-store-adapter";
import type { SqlStore } from "@/lib/order-outbox";

let cachedStore: SqlStore | null = null;

/** Remains null until a validated pipeline and a server-side Postgres URL exist. */
export function getOrderStore(env: NodeJS.ProcessEnv = process.env): SqlStore | null {
  const url = env.DATABASE_URL;
  if (env.ORDER_PIPELINE_VALIDATED !== "true" || !url || !/^postgres(?:ql)?:\/\//.test(url)) return null;
  if (cachedStore) return cachedStore;
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: true }, max: 3 });
  const adapter: SqlPool = {
    async connect() {
      const client = await pool.connect();
      return {
        query: async <T extends Record<string, unknown>>(sql: string, values?: unknown[]) => {
          const result = await client.query(sql, values);
          return { rows: result.rows as T[] };
        },
        release: (error?: Error) => client.release(error),
      };
    },
  };
  cachedStore = makeSqlStore(adapter);
  return cachedStore;
}
