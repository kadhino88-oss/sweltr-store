import { NextRequest, NextResponse } from "next/server";
import { normalizeStoreOrder } from "@/lib/kit-order";
import { getStoreShippingDiagnostics } from "@/lib/shipping-quote";

export async function POST(req: NextRequest) {
  const providedSecret = req.headers.get("x-admin-secret");
  const expectedAdminSecret = process.env.ADMIN_SECRET;
  const temporarySecret = process.env.CJ_DIAGNOSTIC_TOKEN;
  const temporarySecretExpiresAt = Number(process.env.CJ_DIAGNOSTIC_TOKEN_EXPIRES_AT || "0");
  const temporarySecretIsValid = Boolean(
    temporarySecret
    && providedSecret === temporarySecret
    && Number.isFinite(temporarySecretExpiresAt)
    && Date.now() < temporarySecretExpiresAt,
  );
  const adminSecretIsValid = Boolean(expectedAdminSecret && providedSecret === expectedAdminSecret);

  if (!temporarySecretIsValid && !adminSecretIsValid) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Sélection invalide." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const request = body as Record<string, unknown>;
  if (request.tierId !== "solo" || request.countryCode !== "FR") {
    return NextResponse.json({ error: "Diagnostic limité au kit Solo vers la France." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const items = normalizeStoreOrder({ tierId: "solo" });
  if (!items) {
    return NextResponse.json({ error: "Kit de diagnostic indisponible." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const result = await getStoreShippingDiagnostics(items, "FR");
    return NextResponse.json({
      currency: "USD",
      destinationCountry: result.destinationCountry,
      logisticName: result.logisticName,
      minDays: result.minDays,
      maxDays: result.maxDays,
      supplierProductCostUsd: result.supplierProductCostUsd,
      supplierShippingCostUsd: result.supplierShippingCostUsd,
      requiredWalletUsd: result.requiredWalletUsd,
      cjBalanceUsd: result.cjBalanceUsd,
      topUpNeededUsd: result.topUpNeededUsd,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Le diagnostic fournisseur n’a pas pu aboutir." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
