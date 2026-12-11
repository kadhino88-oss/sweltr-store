import { after, NextRequest, NextResponse } from "next/server";
import { findCjOrderByOrderNumber, getStripeSessionIdFromCjOrderNumber } from "@/lib/cj";
import { getCjTrackingStatusLabel, getSafeTrackingUrl, parseCjOrderUpdate, verifyCjWebhookSignature } from "@/lib/cj-webhook";
import { getStripeClient, getStripeErrorDetails } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(status = 200) {
  return new NextResponse(null, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

async function persistOrderUpdate(orderNumber: string, sessionId: string, messageId: string, event: NonNullable<ReturnType<typeof parseCjOrderUpdate>>) {
  const stripe = getStripeClient();
  if (!stripe) throw new Error("Stripe indisponible pour enregistrer le suivi fournisseur.");

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.metadata?.cjOrderNumber !== orderNumber) return;
  if (session.metadata?.cjLastMessageId === messageId) return;

  // CJ pushes may be repeated or arrive out of order. Query the current order
  // state when possible; use the signed event as a fallback if CJ is unavailable.
  let latestOrder: Awaited<ReturnType<typeof findCjOrderByOrderNumber>> = null;
  try {
    latestOrder = await findCjOrderByOrderNumber(orderNumber);
  } catch (error: unknown) {
    console.warn("État CJ relu depuis le message signé :", getStripeErrorDetails(error));
  }

  const metadata: Record<string, string> = {
    ...(session.metadata ?? {}),
    cjLastMessageId: messageId.slice(0, 500),
    cjUpdatedAt: new Date().toISOString(),
  };
  const orderStatus = latestOrder?.orderStatus || event.orderStatus;
  const trackingNumber = latestOrder?.trackingNumber || event.trackingNumber;
  const trackingUrl = latestOrder?.trackingUrl || event.trackingUrl;
  const carrier = latestOrder?.logisticName || event.trackingProvider || event.logisticName;
  const trackingStatus = latestOrder?.trackingStatus ?? event.trackingStatus;

  if (orderStatus) {
    metadata.cjOrderStatus = orderStatus.slice(0, 500);
    const label = getCjTrackingStatusLabel(orderStatus);
    if (label) metadata.cjOrderStatusLabel = label;
  }
  if (trackingNumber) metadata.cjTrackingNumber = trackingNumber.slice(0, 500);
  if (trackingNumber) metadata.cjTrackingUrl = getSafeTrackingUrl(trackingUrl, trackingNumber).slice(0, 500);
  if (carrier) metadata.cjTrackingCarrier = carrier.slice(0, 500);
  if (typeof trackingStatus === "number") {
    metadata.cjTrackingStatus = String(trackingStatus);
    const label = getCjTrackingStatusLabel(trackingStatus);
    if (label) metadata.cjTrackingStatusLabel = label;
  }

  if (event.type === "UNDELIVERED_ORDER" && event.deliveryIssue) {
    metadata.cjDeliveryIssue = event.deliveryIssue.slice(0, 500);
  } else if (
    (event.type === "UNDELIVERED_ORDER" && ["RESENDED", "SELF_PICKED_UP"].includes(event.messageType.toUpperCase()))
    || (trackingStatus !== undefined && trackingStatus !== 13 && trackingStatus !== 14)
  ) {
    metadata.cjDeliveryIssue = "";
  }

  await stripe.checkout.sessions.update(sessionId, { metadata });
}

export async function POST(req: NextRequest) {
  const openId = process.env.CJ_WEBHOOK_OPEN_ID?.trim() || "";
  const signature = req.headers.get("sign") || "";
  if (!openId) return response(503);
  if (!signature) return response(401);

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > 64 * 1024) return response(413);

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > 64 * 1024) return response(413);
  if (!verifyCjWebhookSignature(rawBody, signature, openId)) return response(401);

  let body: unknown;
  try {
    body = JSON.parse(rawBody) as unknown;
  } catch {
    return response(400);
  }

  const event = parseCjOrderUpdate(body);
  if (!event) return response(200);

  const sessionId = getStripeSessionIdFromCjOrderNumber(event.orderNumber);
  if (!sessionId) return response(200);

  after(async () => {
    try {
      await persistOrderUpdate(event.orderNumber, sessionId, event.messageId, event);
    } catch (error: unknown) {
      // The success page also reads the current CJ order directly, so a
      // temporary Stripe metadata write failure cannot hide the live tracking.
      console.error("Mise à jour différée du suivi CJ impossible :", getStripeErrorDetails(error));
    }
  });

  return response(200);
}
