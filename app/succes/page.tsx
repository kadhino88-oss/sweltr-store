import SuccessPageClient from "@/components/SuccessPageClient";
import { getOrderStore } from "@/lib/postgres-runtime";
import { getCjTrackingStatusLabel, getSafeTrackingUrl } from "@/lib/cj-webhook";
import { getStripeClient, getStripeErrorDetails } from "@/lib/stripe";

export const metadata = {
  title: "Commande — SWELTR",
  robots: { index: false, follow: false },
};

type SuccessPageProps = {
  searchParams: Promise<{ session_id?: string | string[] }>;
};

export default async function SuccesPage({ searchParams }: SuccessPageProps) {
  const resolvedSearchParams = await searchParams;
  const sessionId =
    typeof resolvedSearchParams.session_id === "string" ? resolvedSearchParams.session_id : undefined;

  if (!sessionId || !sessionId.startsWith("cs_")) {
    return <SuccessPageClient status="unverified" />;
  }

  const stripe = getStripeClient();
  if (!stripe) {
    console.error("Impossible de vérifier la page de succès : STRIPE_SECRET_KEY manquante.");
    return <SuccessPageClient status="unverified" />;
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const paymentIntentId = typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
    const paymentIntent = paymentIntentId
      ? await stripe.paymentIntents.retrieve(paymentIntentId)
      : null;

    if (paymentIntent?.status === "canceled" || paymentIntent?.status === "requires_payment_method") {
      return <SuccessPageClient status="cancelled" />;
    }
    if (session.payment_status !== "paid" || paymentIntent?.status !== "succeeded") {
      return <SuccessPageClient status="pending" sessionId={sessionId} />;
    }

    const store = getOrderStore();
    if (!store) return <SuccessPageClient status="pending" sessionId={sessionId} />;
    const result = await store.transaction((tx) => tx.query<{
      state: string; tracking_number: string | null; tracking_url: string | null;
      cj_order_status: string | null; delivery_issue: string | null;
    }>(
      `SELECT state,tracking_number,tracking_url,cj_order_status,delivery_issue
       FROM store_orders WHERE stripe_session_id=$1`, [sessionId],
    ));
    const order = result.rows[0];
    if (!order || order.state !== "captured") {
      return <SuccessPageClient status="pending" sessionId={sessionId} />;
    }
    const tracking = order.tracking_number ? {
      number: order.tracking_number,
      url: getSafeTrackingUrl(order.tracking_url, order.tracking_number),
      ...(getCjTrackingStatusLabel(order.cj_order_status ?? undefined)
        ? { status: getCjTrackingStatusLabel(order.cj_order_status ?? undefined) } : {}),
    } : undefined;

    return (
      <SuccessPageClient
        status="confirmed"
        tracking={tracking}
        sessionId={sessionId}
        deliveryIssue={order.delivery_issue || undefined}
      />
    );
  } catch (error: unknown) {
    console.error("Vérification de la session de paiement impossible :", getStripeErrorDetails(error));
    return <SuccessPageClient status="unverified" />;
  }
}
