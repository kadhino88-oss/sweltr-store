/** Transaction boundary supplied by a Postgres adapter; no global connection is created here. */
export interface SqlTx {
  query<T extends Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
}
export interface SqlStore {
  transaction<T>(operation: (tx: SqlTx) => Promise<T>): Promise<T>;
}

export type OrderAction = "reconcile_cj" | "create_cj" | "pay_cj" | "capture_stripe" | "sync_tracking";
export type LeasedJob = { id: number; stripe_session_id: string; action: OrderAction; lease_token: string };

/** The Stripe webhook may acknowledge only after this transaction commits. */
export async function acceptAuthorizedCheckout(store: SqlStore, eventId: string, sessionId: string): Promise<void> {
  if (!/^evt_[A-Za-z0-9]+$/.test(eventId) || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    throw new Error("Invalid Stripe identifiers");
  }
  await store.transaction(async (tx) => {
    const orderNumber = `SWELTR-${sessionId}`;
    await tx.query(
      `INSERT INTO store_orders(stripe_session_id,cj_order_number) VALUES ($1,$2)
       ON CONFLICT (stripe_session_id) DO NOTHING`, [sessionId, orderNumber],
    );
    await tx.query(
      `INSERT INTO stripe_events(stripe_event_id,stripe_session_id) VALUES ($1,$2)
       ON CONFLICT (stripe_event_id) DO NOTHING`, [eventId, sessionId],
    );
    const owner = await tx.query<{ stripe_session_id: string }>(
      `SELECT stripe_session_id FROM stripe_events WHERE stripe_event_id=$1 FOR UPDATE`, [eventId],
    );
    if (owner.rows[0]?.stripe_session_id !== sessionId) throw new Error("Stripe event belongs to a different session");
    await tx.query(
      `INSERT INTO order_outbox(stripe_session_id,action) VALUES ($1,'reconcile_cj')
       ON CONFLICT (stripe_session_id,action) DO NOTHING`, [sessionId],
    );
  });
}

/** One transaction grants one worker a finite lease. Replays cannot claim a live lease. */
export async function claimOrderJob(store: SqlStore, leaseToken: string): Promise<LeasedJob | null> {
  const result = await store.transaction((tx) => tx.query<LeasedJob>(
    `UPDATE order_outbox SET state='leased', lease_token=$1::uuid,
       leased_until=now()+interval '5 minutes', attempts=attempts+1, updated_at=now()
     WHERE id=(SELECT id FROM order_outbox
       WHERE (state='pending' AND available_at<=now()) OR (state='leased' AND leased_until<now()
         AND action IN ('reconcile_cj','sync_tracking'))
       ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id,stripe_session_id,action,lease_token`, [leaseToken],
  ));
  return result.rows[0] ?? null;
}

export async function deferTracking(store: SqlStore, job: LeasedJob): Promise<void> {
  if (job.action !== "sync_tracking") throw new Error("Only tracking can be deferred");
  await store.transaction(async (tx) => {
    const result = await tx.query<{ id: number }>(
      `UPDATE order_outbox SET state=CASE WHEN attempts>=48 THEN 'blocked' ELSE 'pending' END,
       available_at=now()+interval '30 minutes',lease_token=NULL,leased_until=NULL,
       last_error='Tracking not yet available',updated_at=now()
       WHERE id=$1 AND lease_token=$2::uuid AND state='leased' AND leased_until>now()
       RETURNING id`, [job.id, job.lease_token],
    );
    if (!result.rows.length) throw new Error("Tracking job lease lost");
  });
}

/** External writes with expired leases require observation before any new action. */
export async function quarantineExpiredExternalJobs(store: SqlStore): Promise<number> {
  return store.transaction(async (tx) => {
    const expired = await tx.query<{ stripe_session_id: string }>(
      `UPDATE order_outbox SET state='blocked',last_error='lease expired; reconciliation required',
       lease_token=NULL,leased_until=NULL,updated_at=now()
       WHERE state='leased' AND leased_until<now()
       AND action IN ('create_cj','pay_cj','capture_stripe')
       RETURNING stripe_session_id`,
    );
    for (const row of expired.rows) {
      const changed = await tx.query<{ stripe_session_id: string }>(
        `UPDATE store_orders SET state='reconcile_required',updated_at=now()
         WHERE stripe_session_id=$1 AND state<>'captured' RETURNING stripe_session_id`, [row.stripe_session_id],
      );
      if (!changed.rows.length) continue;
      await tx.query(
        `INSERT INTO order_outbox(stripe_session_id,action) VALUES ($1,'reconcile_cj')
         ON CONFLICT (stripe_session_id,action) DO UPDATE
         SET state='pending',lease_token=NULL,leased_until=NULL,updated_at=now()
         WHERE order_outbox.state='done'`, [row.stripe_session_id],
      );
    }
    return expired.rows.length;
  });
}

/** An uncertain supplier response is never retried as a blind create or pay. */
export async function blockAmbiguousSupplierResult(store: SqlStore, job: LeasedJob, reason: string): Promise<void> {
  await store.transaction(async (tx) => {
    const result = await tx.query<{ id: number }>(
      `UPDATE order_outbox SET state='blocked',last_error=$3,lease_token=NULL,leased_until=NULL,updated_at=now()
       WHERE id=$1 AND lease_token=$2::uuid AND state='leased' RETURNING id`,
      [job.id, job.lease_token, reason.slice(0, 500)],
    );
    if (!result.rows.length) throw new Error("Job lease lost");
    const changed = await tx.query<{ stripe_session_id: string }>(
      `UPDATE store_orders SET state='reconcile_required',updated_at=now()
       WHERE stripe_session_id=$1 AND state<>'captured' RETURNING stripe_session_id`, [job.stripe_session_id],
    );
    if (job.action === "reconcile_cj" || !changed.rows.length) return;
    await tx.query(
      `INSERT INTO order_outbox(stripe_session_id,action) VALUES ($1,'reconcile_cj')
       ON CONFLICT (stripe_session_id,action) DO UPDATE SET state='pending',updated_at=now()
       WHERE order_outbox.state='done'`, [job.stripe_session_id],
    );
  });
}

/** Persist the exact CJ identifier. Payment is a separate, verified transition. */
export async function recordSupplierOrder(store: SqlStore, job: LeasedJob, cjOrderId: string): Promise<void> {
  if (job.action !== "create_cj" && job.action !== "reconcile_cj") throw new Error("Invalid job action");
  if (!cjOrderId) throw new Error("CJ order id missing");
  await store.transaction(async (tx) => {
    const result = await tx.query<{ stripe_session_id: string }>(
      `UPDATE order_outbox SET state='done',lease_token=NULL,leased_until=NULL,updated_at=now()
       WHERE id=$1 AND lease_token=$2::uuid AND state='leased' RETURNING stripe_session_id`,
      [job.id, job.lease_token],
    );
    if (!result.rows.length) throw new Error("Job lease lost");
    const updated = await tx.query<{ stripe_session_id: string }>(
      `UPDATE store_orders SET cj_order_id=$2,state='created',updated_at=now()
       WHERE stripe_session_id=$1 AND (cj_order_id IS NULL OR cj_order_id=$2)
       RETURNING stripe_session_id`,
      [job.stripe_session_id, cjOrderId],
    );
    if (!updated.rows.length) throw new Error("Conflicting CJ order id");
  });
}
