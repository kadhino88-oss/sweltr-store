export interface StripeIntakeDependencies {
  verify(raw: string, signature: string): { id: string; type: string; data: { object: unknown } };
  loadSession(id: string): Promise<{ id: string; paymentIntentId: string | null; orderType: string | null }>;
  loadIntent(id: string): Promise<{ status: string }>;
  accept(eventId: string, sessionId: string): Promise<void>;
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
    if (intent.status !== "requires_capture") return { status: 503 };
    await dependencies.accept(event.id, session.id);
    return { status: 200 };
  } catch { return { status: 503 }; }
}
