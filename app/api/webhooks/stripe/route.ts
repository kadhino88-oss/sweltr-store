import { NextRequest, NextResponse } from "next/server";
import { getStripeClient } from "@/lib/stripe";
import { handleStripeEvent, type StripeIntakeDependencies } from "@/lib/stripe-event-intake";
import { acceptAuthorizedCheckout, type SqlStore } from "@/lib/order-outbox";

export const runtime = "nodejs";

// No production Postgres adapter is configured yet. Never acknowledge an
// authorized purchase without a committed order and outbox record.
function getOrderStore(): SqlStore | null { return null; }

export async function POST(req: NextRequest) {
  const stripe = getStripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const store = getOrderStore();
  const dependencies: StripeIntakeDependencies = {
    verify: (raw, signature) => {
      if (!stripe || !secret) throw new Error("Stripe webhook unavailable");
      return stripe.webhooks.constructEvent(raw, signature, secret);
    },
    loadSession: async (id) => {
      if (!stripe) throw new Error("Stripe unavailable");
      const session = await stripe.checkout.sessions.retrieve(id);
      return {
        id: session.id,
        paymentIntentId: typeof session.payment_intent === "string"
          ? session.payment_intent : session.payment_intent?.id ?? null,
        orderType: session.metadata?.orderType ?? null,
      };
    },
    loadIntent: async (id) => {
      if (!stripe) throw new Error("Stripe unavailable");
      const intent = await stripe.paymentIntents.retrieve(id);
      return { status: intent.status };
    },
    accept: async (eventId, sessionId) => {
      if (!store) throw new Error("Transactional order store unavailable");
      await acceptAuthorizedCheckout(store, eventId, sessionId);
    },
    ready: () => Boolean(store) && process.env.ORDER_PIPELINE_VALIDATED === "true",
  };
  const result = await handleStripeEvent(await req.text(), req.headers.get("stripe-signature"), dependencies);
  return NextResponse.json({ received: result.status === 200 }, {
    status: result.status, headers: { "Cache-Control": "no-store" },
  });
}
