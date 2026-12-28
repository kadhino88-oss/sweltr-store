export interface StripeIntakeDependencies {
  verify(raw: string, signature: string): { id: string; type: string; data: { object: unknown } };
  loadSession(id: string): Promise<{ id: string; paymentIntentId: string | null; orderType: string | null;
    amountCents: number | null; currency: string | null; cartSnapshot: string | null; logisticName: string | null;
    quotedPostalCode: string | null; shippingPostalCode: string | null; destinationCountry: string | null; shippingCountry: string | null }>;
  loadIntent(id: string): Promise<{ status: string; amountCents: number; currency: string; amountCapturable: number;
    captureBefore: number | null }>;
  accept(eventId: string, sessionId: string, proof: { paymentIntentId: string; amountCents: number;
    currency: string; cartSnapshot: string; logisticName: string; postalCode: string; captureBefore: number }): Promise<void>;
  ready(): boolean;
}

/** No supplier/network side effect occurs here beyond Stripe reads. */
export async function handleStripeEvent(
  raw: string, signature: string | null, dependencies: StripeIntakeDependencies,
): Promise<{ status: number }> {
  if (!signature) return { status: 400 };
  let event: ReturnType<StripeIntakeDependencies["verify"]>;
  try { event = dependencies.verify(raw, signature); }
  catch { return { status: 400 }; }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return { status: 200 };
  }
  if (!dependencies.ready()) return { status: 503 };
  try {
    const object = event.data.object;
    const eventSessionId = object && typeof object === "object" && "id" in object ? object.id : null;
    if (typeof eventSessionId !== "string") return { status: 503 };
    const session = await dependencies.loadSession(eventSessionId);
    if (session.id !== eventSessionId || session.orderType !== "store-cart" || !session.paymentIntentId) {
      return { status: 503 };
    }
    const intent = await dependencies.loadIntent(session.paymentIntentId);
    if (intent.status !== "requires_capture" || session.currency !== "chf"
      || !Number.isSafeInteger(session.amountCents) || session.amountCents !== intent.amountCents
      || intent.currency !== session.currency || intent.amountCapturable < intent.amountCents
      || !session.cartSnapshot || !session.logisticName || !session.quotedPostalCode
      || !session.shippingPostalCode || session.quotedPostalCode !== session.shippingPostalCode
      || !session.destinationCountry || session.destinationCountry !== session.shippingCountry
      || !intent.captureBefore
      || intent.captureBefore < Date.now() + 60_000) return { status: 503 };
    await dependencies.accept(event.id, session.id, {
      paymentIntentId: session.paymentIntentId, amountCents: intent.amountCents, currency: intent.currency,
      cartSnapshot: session.cartSnapshot, logisticName: session.logisticName,
      postalCode: session.shippingPostalCode, captureBefore: intent.captureBefore,
    });
    return { status: 200 };
  } catch { return { status: 503 }; }
}
