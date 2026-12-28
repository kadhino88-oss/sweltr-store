import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createCjOrder,
  getEligibleShippingOptions,
  getVariantCostAndStock,
  findCjOrderByOrderNumber,
  isCjOrderPaid,
  payCjOrder,
  prepareCjOrderForPayment,
} from "@/lib/cj";

export const runtime = "nodejs";

function response(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function hasValidDiagnosticToken(req: NextRequest) {
  const expected = process.env.CJ_DIAGNOSTIC_TOKEN || "";
  const expiresAt = Number(process.env.CJ_DIAGNOSTIC_TOKEN_EXPIRES_AT);
  const supplied = req.headers.get("x-admin-secret") || "";
  if (!expected || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) return false;

  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length
    && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export async function POST(req: NextRequest) {
  if (!hasValidDiagnosticToken(req)) return response({ error: "Non autorisé." }, 401);
  if (!process.env.CJ_API_KEY) return response({ error: "Configuration CJ absente." }, 503);

  const variantId = "1715565863660687360";
  const countryCode = "US";
  const products = [{ vid: variantId, quantity: 1 }];

  try {
    const variant = await getVariantCostAndStock(variantId);
    const shippingOptions = await getEligibleShippingOptions(countryCode, products);
    if (variant.availableQuantity < 1) {
      return response({ error: "La variante choisie n'a pas de stock sandbox vérifiable." }, 409);
    }
    const shipping = shippingOptions[0];
    if (!shipping) return response({ error: "Aucun transport éligible disponible pour la validation." }, 409);
    // Exact QA quote guard. Refuse before create/prepare/pay if any live quote
    // changed. This route stays unused until a separately approved one-shot run.
    const customerAmountCents = 4308;
    const supplierAmountUsdCents = Math.round((variant.costUsd + shipping.costUsd) * 100);
    if (supplierAmountUsdCents !== 855) {
      return response({ error: "Le coût fournisseur de recette a changé. Aucun ordre sandbox n'a été créé." }, 409);
    }

    const orderNumber = `SWELTR-SANDBOX-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const order = await createCjOrder({
      orderNumber,
      shippingCustomerName: "SWELTR Sandbox",
      shippingCountryCode: countryCode,
      shippingProvince: "New York",
      shippingCity: "New York",
      shippingAddress: "1 Example Street",
      shippingAddress2: "",
      shippingZip: "10001",
      shippingPhone: "+12125550123",
      email: "sandbox@example.com",
    }, products, shipping.logisticName, { isSandbox: true });

    const prepared = await prepareCjOrderForPayment(order.orderId, order.shipmentOrderId);
    await payCjOrder(prepared.shipmentOrderId, prepared.payId, { isSandbox: true });

    const paidOrder = await findCjOrderByOrderNumber(orderNumber);
    if (!paidOrder || !isCjOrderPaid(paidOrder.orderStatus)) {
      return response({
        result: "pending_confirmation",
        orderNumber,
        orderId: order.orderId,
        orderStatus: paidOrder?.orderStatus || "unknown",
        realCharge: false,
        realFulfillment: false,
      }, 502);
    }

    return response({
      result: "sandbox_validation_passed",
      orderNumber,
      orderId: order.orderId,
      shipmentOrderId: prepared.shipmentOrderId,
      variantId,
      availableQuantity: variant.availableQuantity,
      logisticName: shipping.logisticName,
      deliveryWindowDays: `${shipping.minDays}-${shipping.maxDays}`,
      simulatedPayableUsd: prepared.payableAmountUsd,
      customerAmountCents,
      supplierAmountUsdCents,
      orderStatus: paidOrder.orderStatus,
      realCharge: false,
      realFulfillment: false,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erreur CJ sandbox inconnue.";
    console.error("Validation sandbox CJ SWELTR échouée :", message);
    return response({ result: "sandbox_validation_failed", error: message }, 502);
  }
}
