import { getCjReference } from "@/lib/cj-reference";
/** Transaction boundary supplied by a Postgres adapter; no global connection is created here. */
export interface SqlTx {
  query<T extends Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
}
export interface SqlStore {
  transaction<T>(operation: (tx: SqlTx) => Promise<T>): Promise<T>;
}

export type OrderAction = "reconcile_cj" | "create_cj" | "pay_cj" | "capture_stripe" | "sync_tracking";
export type LeasedJob = { id: number; stripe_session_id: string; action: OrderAction; lease_token: string };

export type CheckoutQuoteInput = {
  requestId: string; amountCents: number; itemsAmountCents: number; supplierUsdCents: number; usdToChf: number; fxRateDate: string;
  cartSnapshot: string; skuSnapshot: string; destinationCountry: string; postalCode: string; customerEmailSha256: string;
  logisticName: string; quotedAt: number;
};
export type AuthorizedCheckout = {
  paymentIntentId: string; amountCents: number; currency: string;
  cartSnapshot: string; logisticName: string; postalCode: string; captureBefore: number;
};
export class CheckoutIntentConflictError extends Error {}

export async function findCheckoutAttempt(store: SqlStore, requestId: string, cartSnapshot: string,
  skuSnapshot: string, itemsAmountCents: number, destinationCountry: string, postalCode: string, customerEmailSha256: string): Promise<{
    sessionId: string | null; quotedAt: number;
  } | null> {
  return store.transaction(async (tx) => {
    const existing = await tx.query<{ stripe_session_id: string | null; quoted_at_ms: string }>(
      `SELECT stripe_session_id,EXTRACT(EPOCH FROM quoted_at)*1000 AS quoted_at_ms
       FROM checkout_quotes WHERE request_id=$1 AND cart_snapshot=$2::jsonb
       AND sku_snapshot=$3::jsonb AND items_amount_cents=$4 AND destination_country=$5
       AND postal_code=$6 AND customer_email_sha256=$7`,
      [requestId, cartSnapshot, skuSnapshot, itemsAmountCents, destinationCountry, postalCode, customerEmailSha256],
    );
    if (existing.rows[0]) return { sessionId: existing.rows[0].stripe_session_id,
      quotedAt: Number(existing.rows[0].quoted_at_ms) };
    const used = await tx.query<{ request_id: string }>(
      `SELECT request_id FROM checkout_quotes WHERE request_id=$1`, [requestId],
    );
    if (used.rows.length) throw new CheckoutIntentConflictError("Checkout request intent changed");
    return null;
  });
}

export async function recordCheckoutQuote(store: SqlStore, quote: CheckoutQuoteInput): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(quote.requestId) || !Number.isSafeInteger(quote.amountCents)
    || !Number.isSafeInteger(quote.itemsAmountCents) || quote.itemsAmountCents <= 0
    || quote.amountCents <= 0 || !Number.isSafeInteger(quote.supplierUsdCents)
    || quote.supplierUsdCents < 0 || !Number.isFinite(quote.usdToChf) || quote.usdToChf <= 0
    || !/^\d{4}-\d{2}-\d{2}$/.test(quote.fxRateDate)
    || !Number.isFinite(Date.parse(quote.fxRateDate))
    || new Date(quote.fxRateDate).toISOString().slice(0, 10) !== quote.fxRateDate
    || Date.parse(quote.fxRateDate) > Date.now()
    || !/^[A-Z]{2}$/.test(quote.destinationCountry) || !quote.postalCode
    || !/^[0-9a-f]{64}$/.test(quote.customerEmailSha256) || !quote.logisticName
    || !Number.isFinite(quote.quotedAt)) throw new Error("Invalid server quote");
  await store.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO checkout_quotes(request_id,currency,customer_amount_cents,items_amount_cents,customer_email_sha256,supplier_usd_cents,usd_to_chf,fx_rate_date,
       cart_snapshot,sku_snapshot,destination_country,postal_code,logistic_name,quoted_at)
       VALUES($1,'chf',$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12,to_timestamp($13/1000.0))
       ON CONFLICT (request_id) DO NOTHING`,
      [quote.requestId, quote.amountCents, quote.itemsAmountCents, quote.customerEmailSha256, quote.supplierUsdCents, quote.usdToChf, quote.fxRateDate,
        quote.cartSnapshot, quote.skuSnapshot, quote.destinationCountry, quote.postalCode, quote.logisticName, quote.quotedAt],
    );
    const match = await tx.query<{ request_id: string }>(
      `SELECT request_id FROM checkout_quotes WHERE request_id=$1 AND currency='chf'
       AND customer_amount_cents=$2 AND items_amount_cents=$3 AND customer_email_sha256=$4
       AND supplier_usd_cents=$5 AND usd_to_chf=$6 AND fx_rate_date=$7
       AND cart_snapshot=$8::jsonb AND sku_snapshot=$9::jsonb AND destination_country=$10
       AND postal_code=$11 AND logistic_name=$12 AND quoted_at=to_timestamp($13/1000.0) FOR UPDATE`,
      [quote.requestId, quote.amountCents, quote.itemsAmountCents, quote.customerEmailSha256, quote.supplierUsdCents, quote.usdToChf, quote.fxRateDate,
        quote.cartSnapshot, quote.skuSnapshot, quote.destinationCountry, quote.postalCode, quote.logisticName, quote.quotedAt],
    );
    if (!match.rows.length) throw new Error("Checkout replay differs from immutable quote");
  });
}

export async function bindCheckoutSession(store: SqlStore, requestId: string, sessionId: string): Promise<void> {
  await store.transaction(async (tx) => {
    const bound = await tx.query<{ request_id: string }>(
      `UPDATE checkout_quotes SET stripe_session_id=$2 WHERE request_id=$1
       AND (stripe_session_id IS NULL OR stripe_session_id=$2) RETURNING request_id`, [requestId, sessionId],
    );
    if (!bound.rows.length) throw new Error("Checkout session conflicts with quote");
  });
}

/** Final CJ parent identifiers and amount must match the approved immutable quote. */
export async function recordSupplierPaymentReference(
  store: SqlStore, job: LeasedJob, shipmentOrderId: string, payId: string, supplierUsdCents: number,
): Promise<void> {
  if (job.action !== "pay_cj") throw new Error("Invalid payment job");
  if (!shipmentOrderId || !payId || !Number.isSafeInteger(supplierUsdCents) || supplierUsdCents < 0) {
    throw new Error("Invalid supplier payment reference");
  }
  await store.transaction(async (tx) => {
    const result = await tx.query<{ request_id: string }>(
      `UPDATE checkout_quotes SET cj_shipment_order_id=$2,cj_pay_id=$3
       WHERE stripe_session_id=$1 AND supplier_usd_cents=$4
       AND (cj_shipment_order_id IS NULL OR cj_shipment_order_id=$2)
       AND (cj_pay_id IS NULL OR cj_pay_id=$3)
       AND EXISTS (SELECT 1 FROM order_outbox j JOIN store_orders o
         ON o.stripe_session_id=j.stripe_session_id
         WHERE j.id=$5 AND j.stripe_session_id=$1 AND j.lease_token=$6::uuid
         AND j.action='pay_cj' AND j.state='leased' AND j.leased_until>now()
         AND o.state='created')
       RETURNING request_id`, [job.stripe_session_id, shipmentOrderId, payId, supplierUsdCents, job.id, job.lease_token],
    );
    if (!result.rows.length) throw new Error("Supplier payable amount or parent reference changed");
  });
}

/** The Stripe webhook may acknowledge only after this transaction commits. */
export async function acceptAuthorizedCheckout(store: SqlStore, eventId: string, sessionId: string, proof: AuthorizedCheckout): Promise<void> {
  if (!/^evt_[A-Za-z0-9]+$/.test(eventId) || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    throw new Error("Invalid Stripe identifiers");
  }
  await store.transaction(async (tx) => {
    const priorEvent = await tx.query<{ stripe_session_id: string }>(
      `SELECT stripe_session_id FROM stripe_events WHERE stripe_event_id=$1 FOR UPDATE`, [eventId],
    );
    if (priorEvent.rows.length) {
      if (priorEvent.rows[0].stripe_session_id !== sessionId) throw new Error("Stripe event belongs to a different session");
      return;
    }
    const quote = await tx.query<{ request_id: string }>(
      `UPDATE checkout_quotes SET stripe_payment_intent_id=$2,capture_before=to_timestamp($7/1000.0)
       WHERE stripe_session_id=$1 AND (stripe_payment_intent_id IS NULL OR stripe_payment_intent_id=$2)
       AND (capture_before IS NULL OR capture_before=to_timestamp($7/1000.0))
       AND currency=$3 AND customer_amount_cents=$4 AND cart_snapshot=$5::jsonb AND logistic_name=$6 AND postal_code=$8
       AND stripe_session_id IS NOT NULL AND to_timestamp($7/1000.0)>now()+interval '1 minute'
       RETURNING request_id`,
      [sessionId, proof.paymentIntentId, proof.currency, proof.amountCents,
        proof.cartSnapshot, proof.logisticName, proof.captureBefore, proof.postalCode],
    );
    if (!quote.rows.length) throw new Error("Authorized checkout differs from immutable quote");
    const orderNumber = getCjReference(sessionId);
    await tx.query(
      `INSERT INTO store_orders(stripe_session_id,cj_order_number,checkout_request_id) VALUES ($1,$2,$3)
       ON CONFLICT (stripe_session_id) DO NOTHING`, [sessionId, orderNumber, quote.rows[0].request_id],
    );
    const orderOwner = await tx.query<{ checkout_request_id: string }>(
      `SELECT checkout_request_id FROM store_orders WHERE stripe_session_id=$1 FOR UPDATE`, [sessionId],
    );
    if (orderOwner.rows[0]?.checkout_request_id !== quote.rows[0].request_id) throw new Error("Order quote mismatch");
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
