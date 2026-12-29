import { timingSafeEqual } from "node:crypto";
import Stripe from "stripe";
import {
  createCjOrder, exactMoneyCents, findCjOrderByOrderNumber, getCjBalance, isCjOrderPaid,
  payCjOrder, prepareCjOrderForPayment,
} from "@/lib/cj";
import type { CjLineItem, CjShippingInfo } from "@/lib/cj";
import type { SqlStore } from "@/lib/order-outbox";
import type { OrderWorkerProviders } from "@/lib/order-worker";
import { getCaptureBeforeMs } from "@/lib/stripe-capture-deadline";
import { isCjApiStoreConfigured } from "@/lib/fulfillment-readiness";
import { verifyFinancialProof, type ImmutableOrderQuote } from "@/lib/order-provider-readonly";

type StoredOrder = {
  stripe_session_id: string;
  cj_order_number: string;
  cj_order_id: string | null;
  state: string;
  currency: string;
  customer_amount_cents: number;
  supplier_usd_cents: number;
  usd_to_chf: string | number;
  quoted_at_ms: string | number;
  cart_snapshot: unknown;
  sku_snapshot: unknown;
  logistic_name: string;
  destination_country: string;
  postal_code: string;
};

function parseSnapshot<T>(value: unknown, label: string): T {
  if (typeof value === "string") {
    try { return JSON.parse(value) as T; } catch { throw new Error(`${label} is invalid`); }
  }
  return value as T;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

async function readOrder(store: SqlStore, sessionId: string): Promise<StoredOrder> {
  const result = await store.transaction((tx) => tx.query<StoredOrder>(
    `SELECT o.stripe_session_id,o.cj_order_number,o.cj_order_id,o.state,
       q.currency,q.customer_amount_cents,q.supplier_usd_cents,q.usd_to_chf,
       EXTRACT(EPOCH FROM q.quoted_at)*1000 AS quoted_at_ms,q.cart_snapshot,q.sku_snapshot,
       q.logistic_name,q.destination_country,q.postal_code
     FROM store_orders o JOIN checkout_quotes q ON q.request_id=o.checkout_request_id
     WHERE o.stripe_session_id=$1`, [sessionId],
  ));
  if (!result.rows[0]) throw new Error("Order quote missing");
  return result.rows[0];
}

function quoteFrom(order: StoredOrder): ImmutableOrderQuote {
  return {
    sessionId: order.stripe_session_id,
    currency: order.currency,
    amountCents: Number(order.customer_amount_cents),
    supplierUsdCents: Number(order.supplier_usd_cents),
    usdToChf: Number(order.usd_to_chf),
    quotedAt: Number(order.quoted_at_ms),
    cartSnapshot: canonicalJson(parseSnapshot(order.cart_snapshot, "Cart snapshot")),
    logisticName: order.logistic_name,
  };
}

function asCjLines(value: unknown): CjLineItem[] {
  const rows = parseSnapshot<unknown>(value, "SKU snapshot");
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 50) throw new Error("SKU snapshot is invalid");
  return rows.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("SKU row is invalid");
    const line = row as Record<string, unknown>;
    if (typeof line.vid !== "string" || !/^[0-9]{10,30}$/.test(line.vid)
      || !Number.isSafeInteger(line.quantity) || Number(line.quantity) < 1 || Number(line.quantity) > 10) {
      throw new Error("SKU row is invalid");
    }
    return { vid: line.vid, quantity: Number(line.quantity) };
  });
}

function isSandbox(): boolean {
  return process.env.CJ_SANDBOX_MODE === "true"
    && process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") === true;
}

export function makeOrderWorkerProviders(store: SqlStore, stripe: Stripe): OrderWorkerProviders {
  const sandbox = isSandbox();
  const allowExternalWrites = process.env.ORDER_WORKER_EXTERNAL_WRITES_ENABLED === "true"
    && process.env.ORDER_PIPELINE_VALIDATED === "true"
    && process.env.CJ_PAYMENT_FLOW_VALIDATED === "true"
    && process.env.CJ_API_WALLET_PAYMENT_ENABLED === "true"
    && isCjApiStoreConfigured(process.env)
    && (sandbox || process.env.STORE_SALES_ENABLED === "true");

  async function stripeObjects(sessionId: string) {
    const order = await readOrder(store, sessionId);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.id !== sessionId || session.metadata?.orderType !== "store-cart"
      || !session.metadata?.cartItems
      || canonicalJson(JSON.parse(session.metadata.cartItems)) !== canonicalJson(parseSnapshot(order.cart_snapshot, "Cart snapshot"))) {
      throw new Error("Stripe session differs from the immutable order");
    }
    const paymentIntentId = typeof session.payment_intent === "string"
      ? session.payment_intent : session.payment_intent?.id;
    if (!paymentIntentId) throw new Error("Stripe PaymentIntent missing");
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
    const charge = intent.latest_charge && typeof intent.latest_charge !== "string" ? intent.latest_charge : null;
    const proof = verifyFinancialProof(quoteFrom(order), {
      id: session.id,
      paymentIntentId,
      currency: session.currency,
      amountTotal: session.amount_total,
      cartSnapshot: session.metadata?.cartItems
        ? canonicalJson(JSON.parse(session.metadata.cartItems)) : null,
      logisticName: session.metadata?.logisticName ?? null,
    }, {
      id: intent.id,
      status: intent.status,
      currency: intent.currency,
      amount: intent.amount,
      amountCapturable: intent.amount_capturable,
      captureBefore: getCaptureBeforeMs(charge),
    });
    return { order, session, intent, proof };
  }

  return {
    allowExternalWrites,
    async findSupplierOrder(orderNumber) {
      const found = await findCjOrderByOrderNumber(orderNumber);
      if (!found) return null;
      if (found.orderNumber !== orderNumber || !found.orderId) throw new Error("CJ order identity mismatch");
      const paid = isCjOrderPaid(found.orderStatus);
      if (!paid && !found.orderStatus) throw new Error("CJ order status unavailable");
      return {
        id: found.orderId,
        paid,
        trackingNumber: found.trackingNumber,
        trackingUrl: found.trackingUrl,
      };
    },
    async createSupplierOrder(orderNumber, sessionId) {
      if (!allowExternalWrites) throw new Error("Supplier writes disabled");
      const { order, session } = await stripeObjects(sessionId);
      if (order.cj_order_number !== orderNumber) throw new Error("CJ reference mismatch");
      const shipping = session.collected_information?.shipping_details;
      const address = shipping?.address;
      const phone = session.customer_details?.phone;
      const email = session.customer_details?.email ?? session.customer_email;
      if (!shipping?.name || !address?.country || !address.line1 || !address.city || !address.postal_code || !phone || !email
        || address.country !== order.destination_country || address.postal_code.trim().toUpperCase() !== order.postal_code.trim().toUpperCase()) {
        throw new Error("Stripe shipping address differs from quoted destination");
      }
      const cjShipping: CjShippingInfo = {
        orderNumber,
        shippingCustomerName: shipping.name,
        shippingCountryCode: address.country,
        shippingProvince: address.state ?? "",
        shippingCity: address.city,
        shippingAddress: address.line1,
        ...(address.line2 ? { shippingAddress2: address.line2 } : {}),
        shippingZip: address.postal_code,
        shippingPhone: phone,
        email,
      };
      const result = await createCjOrder(cjShipping, asCjLines(order.sku_snapshot), order.logistic_name, { isSandbox: sandbox });
      return { id: result.orderId };
    },
    async supplierCostApproved(sessionId, supplierOrderId) {
      try {
        const { order, proof } = await stripeObjects(sessionId);
        const supplier = await findCjOrderByOrderNumber(order.cj_order_number);
        const balance = sandbox ? Number.POSITIVE_INFINITY : await getCjBalance();
        return supplier?.orderId === supplierOrderId
          && Number.isSafeInteger(order.supplier_usd_cents)
          && order.supplier_usd_cents >= 0
          && balance >= order.supplier_usd_cents / 100
          && proof.supplierAmountCents < proof.customerAmountCents;
      } catch { return false; }
    },
    async prepareSupplierPayment(supplierOrderId) {
      if (!allowExternalWrites) throw new Error("Supplier payment preparation disabled");
      const prepared = await prepareCjOrderForPayment(supplierOrderId);
      if (!prepared.payId) throw new Error("CJ payId missing");
      return {
        shipmentOrderId: prepared.shipmentOrderId,
        payId: prepared.payId,
        amountUsdCents: exactMoneyCents(prepared.payableAmountUsd),
      };
    },
    async financialProof(sessionId, supplierOrderId) {
      const { order, proof } = await stripeObjects(sessionId);
      const supplier = await findCjOrderByOrderNumber(order.cj_order_number);
      if (!supplier || supplier.orderId !== supplierOrderId) throw new Error("CJ order identity mismatch");
      return proof;
    },
    async paySupplierOrder(shipmentOrderId, payId) {
      if (!allowExternalWrites) throw new Error("Supplier payment disabled");
      await payCjOrder(shipmentOrderId, payId, { isSandbox: sandbox });
    },
    async customerPaymentCaptured(sessionId) {
      const order = await readOrder(store, sessionId);
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      if (!intentId) return false;
      const intent = await stripe.paymentIntents.retrieve(intentId);
      return intent.status === "succeeded" && intent.currency === order.currency && intent.amount === Number(order.customer_amount_cents);
    },
    async captureCustomerPayment(sessionId) {
      if (!allowExternalWrites) throw new Error("Customer capture disabled");
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      if (!intentId) throw new Error("Stripe PaymentIntent missing");
      await stripe.paymentIntents.capture(intentId, {}, { idempotencyKey: `sweltr-capture-${sessionId}` });
    },
  };
}

export function safeSecretEquals(candidate: string, expected: string): boolean {
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}
