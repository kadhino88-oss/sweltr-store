import type { SqlStore, SqlTx } from "@/lib/order-outbox";

export interface PoolClient extends SqlTx { release(error?: Error): void }
export interface SqlPool { connect(): Promise<PoolClient> }

/** Accepts any pg-compatible pool; no connection or credential is created here. */
export function makeSqlStore(pool: SqlPool): SqlStore {
  return {
    async transaction<T>(operation: (tx: SqlTx) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      let broken: Error | undefined;
      let stage: "begin" | "operation" | "commit" = "begin";
      try {
        await client.query("BEGIN");
        stage = "operation";
        const result = await operation(client);
        stage = "commit";
        await client.query("COMMIT");
        return result;
      } catch (error) {
        if (stage !== "operation") broken = error instanceof Error ? error : new Error("Transaction connection failure");
        try { await client.query("ROLLBACK"); }
        catch (rollbackError) { broken = rollbackError instanceof Error ? rollbackError : new Error("Rollback failed"); }
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}
