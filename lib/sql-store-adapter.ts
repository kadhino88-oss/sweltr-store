import type { SqlStore, SqlTx } from "@/lib/order-outbox";

export interface PoolClient extends SqlTx { release(): void }
export interface SqlPool { connect(): Promise<PoolClient> }

/** Accepts any pg-compatible pool; no connection or credential is created here. */
export function makeSqlStore(pool: SqlPool): SqlStore {
  return {
    async transaction<T>(operation: (tx: SqlTx) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await operation(client);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try { await client.query("ROLLBACK"); }
        catch { /* preserve the original failure; the connection is discarded by its pool */ }
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
