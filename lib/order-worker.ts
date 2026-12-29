import { randomUUID } from "node:crypto";
import { blockAmbiguousSupplierResult, claimOrderJob, deferTracking, quarantineExpiredExternalJobs, recordSupplierPaymentReference, type LeasedJob, type OrderAction, type SqlStore } from "@/lib/order-outbox";

type Order = { stripe_session_id: string; cj_order_number: string; cj_order_id: string | null; state: string };
type SupplierOrder = { id: string; paid: boolean; trackingNumber?: string | null; trackingUrl?: string | null };

export interface OrderWorkerProviders {
  /** Must distinguish a confirmed absence from an API error. */
  findSupplierOrder(orderNumber: string): Promise<SupplierOrder | null>;
  createSupplierOrder(orderNumber: string, sessionId: string): Promise<{ id: string }>;
  supplierCostApproved(sessionId: string, supplierOrderId: string): Promise<boolean>;
  prepareSupplierPayment(supplierOrderId: string): Promise<{ shipmentOrderId: string; payId: string; amountUsdCents: number }>;
  financialProof(sessionId: string, supplierOrderId: string): Promise<{
    sessionId: string; status: string; currency: string; customerAmountCents: number;
    supplierAmountCents: number; authorizationExpiresAt: number;
  }>;
  paySupplierOrder(shipmentOrderId: string, payId: string): Promise<void>;
  customerPaymentCaptured(sessionId: string): Promise<boolean>;
  captureCustomerPayment(sessionId: string): Promise<void>;
  /** Explicit test-only authorization; production must stay false until piloted. */
  allowExternalWrites: boolean;
}

async function blockedActions(store: SqlStore, sessionId: string): Promise<Set<string>> {
  const rows = await store.transaction((tx) => tx.query<{ action: string }>(
    `SELECT action FROM order_outbox WHERE stripe_session_id=$1 AND state='blocked'`, [sessionId],
  ));
  return new Set(rows.rows.map((row) => row.action));
}

async function assertLiveLease(store: SqlStore, job: LeasedJob, expectedState: string): Promise<void> {
  const result = await store.transaction((tx) => tx.query<{ id: number }>(
    `SELECT j.id FROM order_outbox j JOIN store_orders o ON o.stripe_session_id=j.stripe_session_id
     WHERE j.id=$1 AND j.lease_token=$2::uuid AND j.action=$3 AND j.state='leased'
     AND j.leased_until>now()+interval '30 seconds' AND o.state=$4`,
    [job.id, job.lease_token, job.action, expectedState],
  ));
  if (!result.rows.length) throw new Error("Lease or order state changed before external write");
}

async function assertFinancialProof(providers: OrderWorkerProviders, sessionId: string, supplierId: string): Promise<void> {
  const proof = await providers.financialProof(sessionId, supplierId);
  if (proof.sessionId !== sessionId || proof.status !== "requires_capture" || proof.currency !== "chf"
    || !Number.isSafeInteger(proof.customerAmountCents) || !Number.isSafeInteger(proof.supplierAmountCents)
    || proof.supplierAmountCents < 0 || proof.customerAmountCents <= proof.supplierAmountCents
    || proof.authorizationExpiresAt < Date.now() + 60_000) throw new Error("Financial proof invalid or expired");
}

async function readOrder(store: SqlStore, sessionId: string): Promise<Order> {
  return store.transaction(async (tx) => {
    const result = await tx.query<Order>(
      `SELECT stripe_session_id,cj_order_number,cj_order_id,state FROM store_orders WHERE stripe_session_id=$1`,
      [sessionId],
    );
    if (!result.rows[0]) throw new Error("Order missing");
    return result.rows[0];
  });
}

async function finish(
  store: SqlStore, job: LeasedJob, state: string, next: OrderAction | null,
  supplier?: SupplierOrder,
): Promise<void> {
  await store.transaction(async (tx) => {
    const claim = await tx.query<{ id: number }>(
      `UPDATE order_outbox SET state='done',lease_token=NULL,leased_until=NULL,updated_at=now()
       WHERE id=$1 AND lease_token=$2::uuid AND action=$3 AND state='leased'
       AND leased_until>now() RETURNING id`, [job.id, job.lease_token, job.action],
    );
    if (!claim.rows.length) throw new Error("Job lease lost");
    const updated = await tx.query<{ stripe_session_id: string }>(
      `UPDATE store_orders SET state=$2,
       cj_order_id=COALESCE($3,cj_order_id),tracking_number=COALESCE($4,tracking_number),
       tracking_url=COALESCE($5,tracking_url),updated_at=now()
       WHERE stripe_session_id=$1 AND ($3::text IS NULL OR cj_order_id IS NULL OR cj_order_id=$3::text)
       AND (state<>'captured' OR $2='captured')
       RETURNING stripe_session_id`,
      [job.stripe_session_id, state, supplier?.id ?? null, supplier?.trackingNumber ?? null, supplier?.trackingUrl ?? null],
    );
    if (!updated.rows.length) throw new Error("Supplier order conflict");
    if (next) await tx.query(
      `INSERT INTO order_outbox(stripe_session_id,action) VALUES ($1,$2)
       ON CONFLICT (stripe_session_id,action) DO UPDATE SET state='pending',updated_at=now()
       WHERE order_outbox.state IN ('done','blocked')`, [job.stripe_session_id, next],
    );
  });
}

/** Processes at most one job. The caller supplies a real transactional store and external providers. */
export async function runOneOrderJob(store: SqlStore, providers: OrderWorkerProviders): Promise<OrderAction | null> {
  await quarantineExpiredExternalJobs(store);
  const job = await claimOrderJob(store, randomUUID());
  if (!job) return null;
  try {
    const order = await readOrder(store, job.stripe_session_id);
    const current = await providers.findSupplierOrder(order.cj_order_number);
    if (job.action === "reconcile_cj") {
      const blocked = await blockedActions(store, order.stripe_session_id);
      if (blocked.has("capture_stripe")) {
        if (current?.paid && await providers.customerPaymentCaptured(order.stripe_session_id)) await finish(store, job, "captured", "sync_tracking", current);
        else await blockAmbiguousSupplierResult(store, job, "Capture ambiguous; manual reconciliation required");
      } else if (blocked.has("pay_cj") && !current?.paid) {
        await blockAmbiguousSupplierResult(store, job, "Supplier payment ambiguous; manual reconciliation required");
      } else if (blocked.has("create_cj") && !current) {
        await blockAmbiguousSupplierResult(store, job, "Supplier creation ambiguous; manual reconciliation required");
      } else if (current) await finish(store, job, current.paid ? "supplier_paid" : "created", current.paid ? "capture_stripe" : "pay_cj", current);
      else if (order.state === "authorized" && providers.allowExternalWrites) await finish(store, job, "authorized", "create_cj");
      else await blockAmbiguousSupplierResult(store, job, "Supplier absence cannot be trusted after an ambiguous write");
    } else if (job.action === "create_cj") {
      if (!providers.allowExternalWrites) throw new Error("Supplier writes disabled");
      if (current) await finish(store, job, current.paid ? "supplier_paid" : "created", current.paid ? "capture_stripe" : "pay_cj", current);
      else {
        await assertLiveLease(store, job, "authorized");
        const created = await providers.createSupplierOrder(order.cj_order_number, order.stripe_session_id);
        if (!created.id) throw new Error("Supplier ID missing");
        await finish(store, job, "created", "pay_cj", { id: created.id, paid: false });
      }
    } else if (job.action === "pay_cj") {
      if (!current || current.id !== order.cj_order_id) throw new Error("Supplier order not confirmed");
      if (!current.paid) {
        if (!providers.allowExternalWrites || !await providers.supplierCostApproved(order.stripe_session_id, current.id)) throw new Error("Supplier payment not approved");
        const payable = await providers.prepareSupplierPayment(current.id);
        await recordSupplierPaymentReference(store, job,
          payable.shipmentOrderId, payable.payId, payable.amountUsdCents);
        await assertFinancialProof(providers, order.stripe_session_id, current.id);
        await assertLiveLease(store, job, "created");
        await providers.paySupplierOrder(payable.shipmentOrderId, payable.payId);
      }
      const paid = await providers.findSupplierOrder(order.cj_order_number);
      if (!paid?.paid || paid.id !== current.id) throw new Error("Supplier payment unconfirmed");
      await finish(store, job, "supplier_paid", "capture_stripe", paid);
    } else if (job.action === "capture_stripe") {
      if (!current?.paid || current.id !== order.cj_order_id) throw new Error("Supplier payment unconfirmed");
      if (!await providers.customerPaymentCaptured(order.stripe_session_id)) {
        if (!providers.allowExternalWrites) throw new Error("Customer capture disabled");
        await assertFinancialProof(providers, order.stripe_session_id, current.id);
        await assertLiveLease(store, job, "supplier_paid");
        await providers.captureCustomerPayment(order.stripe_session_id);
      }
      if (!await providers.customerPaymentCaptured(order.stripe_session_id)) throw new Error("Customer capture unconfirmed");
      await finish(store, job, "captured", "sync_tracking", current);
    } else if (job.action === "sync_tracking") {
      if (!current?.trackingNumber || current.id !== order.cj_order_id) await deferTracking(store, job);
      else await finish(store, job, "captured", null, current);
    }
    return job.action;
  } catch (error) {
    if (job.action === "sync_tracking") { await deferTracking(store, job); return job.action; }
    await blockAmbiguousSupplierResult(store, job, error instanceof Error ? error.message : "Unknown worker failure");
    return job.action;
  }
}
