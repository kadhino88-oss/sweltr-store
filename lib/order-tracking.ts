import type { SqlStore } from "@/lib/order-outbox";
import { getCjReference } from "@/lib/cj-reference";

export type DurableCjTracking = {
  messageId: string;
  sessionId: string;
  orderNumber: string;
  supplierOrderId: string;
  orderStatus?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  deliveryIssue?: string;
};

/** The signed CJ callback is acknowledged only after this transaction commits. */
export async function acceptCjTrackingUpdate(store: SqlStore, update: DurableCjTracking): Promise<void> {
  if (!/^cs_(?:live|test)_[A-Za-z0-9_]+$/.test(update.sessionId)
    || !update.supplierOrderId
    || (update.orderNumber !== `SWELTR-${update.sessionId}` && update.orderNumber !== getCjReference(update.sessionId))
    || !update.messageId || update.messageId.length > 500
    || (update.trackingNumber?.length ?? 0) > 500
    || (update.deliveryIssue?.length ?? 0) > 500
    || (update.trackingUrl && !/^https:\/\//i.test(update.trackingUrl))) {
    throw new Error("Invalid CJ tracking update");
  }
  await store.transaction(async (tx) => {
    const order = await tx.query<{ stripe_session_id: string; cj_order_id: string | null }>(
      `SELECT stripe_session_id,cj_order_id FROM store_orders WHERE stripe_session_id=$1 AND cj_order_number=$2 FOR UPDATE`,
      [update.sessionId, update.orderNumber],
    );
    if (!order.rows.length) throw new Error("CJ tracking order is not yet durable");
    if (order.rows[0].cj_order_id !== update.supplierOrderId) throw new Error("CJ supplier identity changed");
    const existing = await tx.query<{ stripe_session_id: string }>(
      `SELECT stripe_session_id FROM cj_events WHERE cj_message_id=$1`, [update.messageId],
    );
    if (existing.rows.length) {
      if (existing.rows[0].stripe_session_id !== update.sessionId) throw new Error("CJ message belongs to another order");
      return;
    }
    await tx.query(
      `INSERT INTO cj_events(cj_message_id,stripe_session_id) VALUES ($1,$2)`,
      [update.messageId, update.sessionId],
    );
    await tx.query(
      `UPDATE store_orders SET
       tracking_number=COALESCE($2,tracking_number),
       tracking_url=COALESCE($3,tracking_url),
       cj_order_status=COALESCE($4,cj_order_status),
       delivery_issue=COALESCE($5,delivery_issue),
       updated_at=now() WHERE stripe_session_id=$1`,
      [update.sessionId, update.trackingNumber ?? null, update.trackingUrl ?? null,
        update.orderStatus ?? null, update.deliveryIssue ?? null],
    );
  });
}
