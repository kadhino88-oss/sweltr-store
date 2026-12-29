import { NextRequest, NextResponse } from "next/server";
import { getStripeClient } from "@/lib/stripe";
import { handleStripeEvent, type StripeIntakeDependencies } from "@/lib/stripe-event-intake";
import { acceptAuthorizedCheckout } from "@/lib/order-outbox";
import { getCaptureBeforeMs } from "@/lib/stripe-capture-deadline";
import { getOrderStore } from "@/lib/postgres-runtime";
import { normalizePostalCode } from "@/lib/postal-code";

export const runtime = "nodejs";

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
        amountCents: session.amount_total,
        currency: session.currency,
        cartSnapshot: session.metadata?.cartItems ?? null,
        logisticName: session.metadata?.logisticName ?? null,
        quotedPostalCode: session.metadata?.shippingPostalCode ?? null,
        shippingPostalCode: normalizePostalCode(
          session.collected_information?.shipping_details?.address?.country ?? "",
          session.collected_information?.shipping_details?.address?.postal_code,
        ),
        destinationCountry: session.metadata?.destinationCountry ?? null,
        shippingCountry: session.collected_information?.shipping_details?.address?.country ?? null,
      };
    },
    loadIntent: async (id) => {
      if (!stripe) throw new Error("Stripe unavailable");
      const intent = await stripe.paymentIntents.retrieve(id, { expand: ["latest_charge"] });
      const charge = intent.latest_charge && typeof intent.latest_charge !== "string"
        ? intent.latest_charge : null;
      // Stripe returns capture_before in Unix seconds on the authorized card charge.
      return { status: intent.status, amountCents: intent.amount, currency: intent.currency,
        amountCapturable: intent.amount_capturable,
        captureBefore: getCaptureBeforeMs(charge) };
    },
    accept: async (eventId, sessionId, proof) => {
      if (!store) throw new Error("Transactional order store unavailable");
      await acceptAuthorizedCheckout(store, eventId, sessionId, proof);
    },
    ready: () => Boolean(store) && process.env.ORDER_PIPELINE_VALIDATED === "true",
  };
  const result = await handleStripeEvent(await req.text(), req.headers.get("stripe-signature"), dependencies);
  return NextResponse.json({ received: result.status === 200 }, {
    status: result.status, headers: { "Cache-Control": "no-store" },
  });
}
