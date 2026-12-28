import { NextRequest, NextResponse } from "next/server";
import { findCjOrderByOrderNumber, getStripeSessionIdFromCjOrderNumber } from "@/lib/cj";
import { getSafeTrackingUrl, parseCjOrderUpdate, verifyCjWebhookSignature } from "@/lib/cj-webhook";
import { acceptCjTrackingUpdate } from "@/lib/order-tracking";
import { getOrderStore } from "@/lib/postgres-runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(status = 200) {
  return new NextResponse(null, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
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
  try { body = JSON.parse(rawBody) as unknown; }
  catch { return response(400); }
  const event = parseCjOrderUpdate(body);
  if (!event) return response(200);

  const sessionId = getStripeSessionIdFromCjOrderNumber(event.orderNumber);
  if (!sessionId) return response(200);
  const store = getOrderStore();
  if (!store) return response(503);
  try {
    // Read the current supplier order so an old callback cannot overwrite a
    // newer tracking state. An unavailable lookup is retried, never assumed absent.
    const latest = await findCjOrderByOrderNumber(event.orderNumber);
    if (!latest || latest.orderNumber !== event.orderNumber) return response(503);
    await acceptCjTrackingUpdate(store, {
      messageId: event.messageId, sessionId, orderNumber: event.orderNumber,
      ...(latest.orderStatus ? { orderStatus: latest.orderStatus } : {}),
      ...(latest.trackingNumber ? {
        trackingNumber: latest.trackingNumber,
        trackingUrl: getSafeTrackingUrl(latest.trackingUrl, latest.trackingNumber),
      } : {}),
      deliveryIssue: event.type === "UNDELIVERED_ORDER"
        && (latest.trackingStatus === 13 || latest.trackingStatus === 14)
        ? event.deliveryIssue ?? "" : "",
    });
    return response(200);
  } catch {
    // CJ retries on non-2xx. Do not log addresses, phone numbers or callback bodies.
    return response(503);
  }
}
