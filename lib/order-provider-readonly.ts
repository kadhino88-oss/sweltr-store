/** Narrow read-only contracts. Real Stripe/CJ clients can be supplied later. */
export interface SupplierLookupResult {
  orderId: string;
  orderNumber: string;
  orderStatus?: string;
  trackingNumber?: string;
  trackingUrl?: string;
}
export interface StripeSessionSnapshot {
  id: string;
  paymentIntentId: string | null;
  currency: string | null;
  amountTotal: number | null;
  cartSnapshot: string | null;
  logisticName: string | null;
}
export interface StripeIntentSnapshot {
  id: string;
  status: string;
  currency: string;
  amount: number;
  amountCapturable: number;
  captureBefore: number | null;
}
export interface ImmutableOrderQuote {
  sessionId: string;
  currency: string;
  amountCents: number;
  supplierUsdCents: number;
  usdToChf: number;
  quotedAt: number;
  cartSnapshot: string;
  logisticName: string;
}

export async function readExactSupplierOrder(
  orderNumber: string, lookup: (orderNumber: string) => Promise<SupplierLookupResult | null>,
) {
  if (!/^SWELTR-(?:[TL]-[0-9a-f]{40}|cs_(?:test|live)_[A-Za-z0-9_]+)$/.test(orderNumber)) throw new Error("Invalid supplier reference");
  const found = await lookup(orderNumber);
  if (!found) return null;
  if (!found.orderId || found.orderNumber !== orderNumber) throw new Error("Supplier identity mismatch");
  const status = (found.orderStatus || "").trim().toUpperCase();
  if (!status) throw new Error("Supplier status missing");
  // PENDING and PROCESSING are not proof of a completed supplier debit.
  const paid = ["PAID", "UNSHIPPED", "SHIPPED", "DELIVERED"].includes(status);
  if (!paid && !["CREATED", "IN_CART", "UNPAID", "PENDING", "PROCESSING"].includes(status)) {
    throw new Error("Unrecognized supplier status");
  }
  return { id: found.orderId, paid, trackingNumber: found.trackingNumber, trackingUrl: found.trackingUrl };
}

/** Refuses absent, stale or mismatched immutable cost and authorization data. */
export function verifyFinancialProof(
  quote: ImmutableOrderQuote | null, session: StripeSessionSnapshot, intent: StripeIntentSnapshot,
  now = Date.now(),
) {
  if (!quote || quote.sessionId !== session.id || !session.paymentIntentId || session.paymentIntentId !== intent.id
    || quote.currency !== "chf" || session.currency !== quote.currency || intent.currency !== quote.currency
    || quote.amountCents !== session.amountTotal || intent.amount !== quote.amountCents
    || intent.amountCapturable < quote.amountCents || intent.status !== "requires_capture"
    || quote.cartSnapshot !== session.cartSnapshot || quote.logisticName !== session.logisticName
    || !Number.isFinite(quote.usdToChf) || quote.usdToChf <= 0
    || !Number.isSafeInteger(quote.supplierUsdCents) || quote.supplierUsdCents < 0
    || !Number.isFinite(quote.quotedAt) || quote.quotedAt > now
    || !intent.captureBefore || intent.captureBefore < now + 60_000) {
    throw new Error("Financial authorization or immutable quote not verified");
  }
  const supplierAmountCents = Math.ceil(quote.supplierUsdCents * quote.usdToChf);
  if (supplierAmountCents >= quote.amountCents) throw new Error("Supplier cost exceeds sale amount");
  return {
    sessionId: session.id, status: intent.status, currency: intent.currency,
    customerAmountCents: quote.amountCents, supplierAmountCents,
    authorizationExpiresAt: intent.captureBefore,
  };
}
