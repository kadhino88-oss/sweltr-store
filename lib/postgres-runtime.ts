import { Pool } from "pg";
import { makeSqlStore, type SqlPool } from "@/lib/sql-store-adapter";
import type { SqlStore } from "@/lib/order-outbox";

let cachedStore: SqlStore | null = null;

/** Remains null until a validated pipeline and a server-side Postgres URL exist. */
export function getOrderStore(env: NodeJS.ProcessEnv = process.env): SqlStore | null {
  // The isolated SWELTR QA project uses a separately named connection. It may
  // never be selected in a production deployment, even if copied by mistake.
  const isProduction = env.VERCEL_ENV === "production"
    || (!env.VERCEL_ENV && env.NODE_ENV === "production");
  const qaUrl = !isProduction && env.VERCEL_ENV === "preview" ? env.SWELTR_QA_DATABASE_URL : undefined;
  const url = qaUrl || env.DATABASE_URL;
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
