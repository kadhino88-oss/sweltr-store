import SuccessPageClient from "@/components/SuccessPageClient";
import { findCjOrderByOrderNumber, getCjOrderNumber, isCjOrderPaid } from "@/lib/cj";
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

    let tracking: { number: string; url: string; carrier?: string; status?: string } | undefined;
    const savedTrackingNumber = session.metadata?.cjTrackingNumber;
    if (savedTrackingNumber) {
      tracking = {
        number: savedTrackingNumber,
        url: getSafeTrackingUrl(session.metadata?.cjTrackingUrl, savedTrackingNumber),
        ...(session.metadata?.cjTrackingCarrier ? { carrier: session.metadata.cjTrackingCarrier } : {}),
        ...(session.metadata?.cjTrackingStatusLabel
          ? { status: session.metadata.cjTrackingStatusLabel }
          : session.metadata?.cjOrderStatusLabel
            ? { status: session.metadata.cjOrderStatusLabel }
            : {}),
      };
    }
    const savedProviderPaid = Boolean(session.metadata?.cjOrderStatus && isCjOrderPaid(session.metadata.cjOrderStatus));
    try {
      const order = await findCjOrderByOrderNumber(getCjOrderNumber(session.id));
      if (!order || !isCjOrderPaid(order.orderStatus)) {
        if (!savedProviderPaid && !tracking) {
          return <SuccessPageClient status="pending" sessionId={sessionId} />;
        }
      }
      if (order?.trackingNumber) {
        tracking = {
          number: order.trackingNumber,
          url: getSafeTrackingUrl(order.trackingUrl, order.trackingNumber),
          ...(order.logisticName ? { carrier: order.logisticName } : {}),
          ...(getCjTrackingStatusLabel(order.trackingStatus) || getCjTrackingStatusLabel(order.orderStatus)
            ? { status: getCjTrackingStatusLabel(order.trackingStatus) || getCjTrackingStatusLabel(order.orderStatus) }
            : {}),
        };
      }
    } catch (error: unknown) {
      console.error("Consultation du suivi CJ indisponible :", getStripeErrorDetails(error));
      if (!savedProviderPaid && !tracking) {
        return <SuccessPageClient status="pending" sessionId={sessionId} />;
      }
    }

    return (
      <SuccessPageClient
        status="confirmed"
        tracking={tracking}
        sessionId={sessionId}
        deliveryIssue={session.metadata?.cjDeliveryIssue || undefined}
      />
    );
  } catch (error: unknown) {
    console.error("Vérification de la session de paiement impossible :", getStripeErrorDetails(error));
    return <SuccessPageClient status="unverified" />;
  }
}
