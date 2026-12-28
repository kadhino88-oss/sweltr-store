import { randomUUID } from "node:crypto";
import { blockAmbiguousSupplierResult, claimOrderJob, quarantineExpiredExternalJobs, type LeasedJob, type OrderAction, type SqlStore } from "@/lib/order-outbox";

type Order = { stripe_session_id: string; cj_order_number: string; cj_order_id: string | null; state: string };
type SupplierOrder = { id: string; paid: boolean; trackingNumber?: string | null; trackingUrl?: string | null };

export interface OrderWorkerProviders {
  /** Must distinguish a confirmed absence from an API error. */
  findSupplierOrder(orderNumber: string): Promise<SupplierOrder | null>;
  createSupplierOrder(orderNumber: string, sessionId: string): Promise<{ id: string }>;
  supplierCostApproved(sessionId: string, supplierOrderId: string): Promise<boolean>;
  paySupplierOrder(supplierOrderId: string): Promise<void>;
  customerPaymentCaptured(sessionId: string): Promise<boolean>;
  captureCustomerPayment(sessionId: string): Promise<void>;
  /** Explicit test-only authorization; production must stay false until piloted. */
  allowExternalWrites: boolean;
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
       WHERE stripe_session_id=$1 AND ($3 IS NULL OR cj_order_id IS NULL OR cj_order_id=$3)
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
      if (current) await finish(store, job, current.paid ? "supplier_paid" : "created", current.paid ? "capture_stripe" : "pay_cj", current);
      else if (order.state === "authorized" && providers.allowExternalWrites) await finish(store, job, "authorized", "create_cj");
      else await blockAmbiguousSupplierResult(store, job, "Supplier absence cannot be trusted after an ambiguous write");
    } else if (job.action === "create_cj") {
      if (!providers.allowExternalWrites) throw new Error("Supplier writes disabled");
      if (current) await finish(store, job, current.paid ? "supplier_paid" : "created", current.paid ? "capture_stripe" : "pay_cj", current);
      else {
        const created = await providers.createSupplierOrder(order.cj_order_number, order.stripe_session_id);
        if (!created.id) throw new Error("Supplier ID missing");
        await finish(store, job, "created", "pay_cj", { id: created.id, paid: false });
      }
    } else if (job.action === "pay_cj") {
      if (!current || current.id !== order.cj_order_id) throw new Error("Supplier order not confirmed");
      if (!current.paid) {
        if (!providers.allowExternalWrites || !await providers.supplierCostApproved(order.stripe_session_id, current.id)) throw new Error("Supplier payment not approved");
        await providers.paySupplierOrder(current.id);
      }
      const paid = await providers.findSupplierOrder(order.cj_order_number);
      if (!paid?.paid || paid.id !== current.id) throw new Error("Supplier payment unconfirmed");
      await finish(store, job, "supplier_paid", "capture_stripe", paid);
    } else if (job.action === "capture_stripe") {
      if (!current?.paid || current.id !== order.cj_order_id) throw new Error("Supplier payment unconfirmed");
      if (!await providers.customerPaymentCaptured(order.stripe_session_id)) {
        if (!providers.allowExternalWrites) throw new Error("Customer capture disabled");
        await providers.captureCustomerPayment(order.stripe_session_id);
      }
      if (!await providers.customerPaymentCaptured(order.stripe_session_id)) throw new Error("Customer capture unconfirmed");
      await finish(store, job, "captured", "sync_tracking", current);
    } else if (job.action === "sync_tracking") {
      if (!current?.trackingNumber || current.id !== order.cj_order_id) throw new Error("Tracking not available");
      await finish(store, job, "captured", null, current);
    }
    return job.action;
  } catch (error) {
    await blockAmbiguousSupplierResult(store, job, error instanceof Error ? error.message : "Unknown worker failure");
    return job.action;
  }
}
