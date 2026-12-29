import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { normalizeStoreOrder, storeOrderTotalCents } from "@/lib/kit-order";
import { getStoreShippingDiagnostics } from "@/lib/shipping-quote";
import { exactMoneyCents } from "@/lib/cj";

export const runtime = "nodejs";
function response(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
function authorized(req: NextRequest) {
  const expected = process.env.CJ_DIAGNOSTIC_TOKEN || "";
  const expiry = Number(process.env.CJ_DIAGNOSTIC_TOKEN_EXPIRES_AT);
  const supplied = req.headers.get("x-admin-secret") || "";
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  return Boolean(expected) && Number.isSafeInteger(expiry) && Date.now() < expiry
    && expiry <= Date.now() + 24 * 60 * 60 * 1000
    && a.length === b.length && timingSafeEqual(a, b);
}

/** This legacy endpoint cannot create another pilot order. */
export async function POST(req: NextRequest) {
  if (!authorized(req)) return response({ error: "Non autorisé." }, 401);
  return response({ code: "PILOT_RUN_NOT_ENABLED", error: "Utiliser la recette isolée après validation du pilote." }, 409);
}

/** Recompute the approved pilot amounts from server prices and current freight. */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return response({ error: "Non autorisé." }, 401);
  const items = normalizeStoreOrder({ tierId: "solo" });
  if (!items) return response({ error: "Kit indisponible." }, 503);
  try {
    const quote = await getStoreShippingDiagnostics(items, "CH", "CJPacket Sensitive", "1201");
    if (!authorized(req)) return response({ error: "Autorisation expirée." }, 401);
    const customerAmountCents = storeOrderTotalCents(items) + quote.shippingAmountCents;
    const supplierAmountUsdCents = exactMoneyCents(quote.supplierCostUsd);
    const matchesApprovedAmounts = customerAmountCents === 4308 && supplierAmountUsdCents === 855;
    return response({
      action: "quote_preview", customerAmountCents, supplierAmountUsdCents,
      matchesApprovedAmounts, mutationsEnabled: false,
      destinationCountry: "CH", postalCode: "1201", logisticName: quote.logisticName,
    }, matchesApprovedAmounts ? 200 : 409);
  } catch {
    return response({ error: "Devis de recette indisponible." }, 503);
  }
}
