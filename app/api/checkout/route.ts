import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getStripeClient, getStripeErrorDetails } from "@/lib/stripe";
import { normalizeStoreOrder, storeOrderItems, storeOrderTotalCents } from "@/lib/kit-order";
import { SHIPPING_COUNTRIES } from "@/lib/shipping-countries";
import { createStoreShippingQuote } from "@/lib/shipping-quote";
import { isStoreFulfillmentReady } from "@/lib/fulfillment-readiness";
import { exactMoneyCents, getCjOrderNumber } from "@/lib/cj";
import { bindCheckoutSession, CheckoutIntentConflictError, findCheckoutAttempt, recordCheckoutQuote } from "@/lib/order-outbox";
import { getOrderStore } from "@/lib/postgres-runtime";
import { normalizePostalCode } from "@/lib/postal-code";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Sélection invalide." }, { status: 400 });
  }

  if ((body as Record<string, unknown>).productType === "thermal-underwear") {
    return NextResponse.json(
      { code: "PRODUCT_NOT_AVAILABLE", error: "Bientôt disponible · prix à confirmer." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const suppliedEmail = (body as Record<string, unknown>).customerEmail;
  const customerEmail = typeof suppliedEmail === "string"
    ? suppliedEmail.trim()
    : "";
  if (customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return NextResponse.json({ error: "Saisis une adresse e-mail valide pour recevoir ton reçu de paiement." }, { status: 400 });
  }
  const suppliedRequestId = (body as Record<string, unknown>).checkoutRequestId;
  if (typeof suppliedRequestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId)) {
    return NextResponse.json({ error: "Actualise ton panier avant de réessayer le paiement." }, { status: 400 });
  }

  const items = normalizeStoreOrder(body);
  if (!items) return NextResponse.json({ error: "Sélection invalide." }, { status: 400 });
  const countryCode = typeof (body as Record<string, unknown>).countryCode === "string"
    ? (body as Record<string, unknown>).countryCode as string
    : "";
  if (!(SHIPPING_COUNTRIES as readonly string[]).includes(countryCode)) {
    return NextResponse.json({ error: "Choisis un pays de livraison valide." }, { status: 400 });
  }
  const postalCode = normalizePostalCode(countryCode, (body as Record<string, unknown>).postalCode);
  if (!postalCode) return NextResponse.json({ error: "Saisis un code postal valide pour la livraison." }, { status: 400 });

  if (!isStoreFulfillmentReady()) {
    return NextResponse.json(
      {
        code: "STORE_NOT_LAUNCH_READY",
        error: "Les commandes en ligne ne sont pas encore ouvertes. Réessaie bientôt ou contacte notre service client.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const store = getOrderStore();
  if (!store) return NextResponse.json({ code: "ORDER_STORE_UNAVAILABLE" }, { status: 503 });

  const stripe = getStripeClient();
  if (!stripe) {
    console.error("Stripe checkout indisponible : STRIPE_SECRET_KEY n'est pas configurée.");
    return NextResponse.json({ error: "Le paiement est momentanément indisponible. Réessaie plus tard." }, { status: 503 });
  }

  try {
    const cartSnapshot = JSON.stringify(items.map((item) => item.kind === "kit"
      ? { tierId: item.tierId, quantity: item.quantity }
      : { productSlug: item.productSlug, ...(item.variantId ? { variantId: item.variantId } : {}), quantity: item.quantity }));
    const skuSnapshot = JSON.stringify(storeOrderItems(items));
    const itemsAmountCents = storeOrderTotalCents(items);
    const customerEmailSha256 = createHash("sha256").update(customerEmail.toLowerCase()).digest("hex");
    const prior = await findCheckoutAttempt(store, suppliedRequestId, cartSnapshot, skuSnapshot, itemsAmountCents, countryCode, postalCode, customerEmailSha256);
    if (prior) {
      if (!prior.sessionId) return NextResponse.json({
        code: "CHECKOUT_RECONCILIATION_REQUIRED",
        error: "Ce paiement doit être vérifié avant un nouvel essai. Contacte le service client.",
      }, { status: 409 });
      const session = await stripe.checkout.sessions.retrieve(prior.sessionId);
      if (session.status !== "open" || !session.url || session.expires_at * 1000 <= Date.now()
        || session.customer_email?.toLowerCase() !== customerEmail.toLowerCase()
        || session.metadata?.cartItems !== cartSnapshot
        || session.metadata?.destinationCountry !== countryCode
        || session.metadata?.shippingPostalCode !== postalCode) {
        return NextResponse.json({
          code: "CHECKOUT_INTENT_EXPIRED_OR_CHANGED",
          error: "Cette session de paiement a expiré ou la sélection a changé. Actualise le panier avant de réessayer.",
        }, { status: 409 });
      }
      return NextResponse.json({ url: session.url }, { headers: { "Cache-Control": "no-store" } });
    }
    const shippingQuote = await createStoreShippingQuote(items, countryCode, undefined, postalCode);
    const quotedAt = Date.now();
    await recordCheckoutQuote(store, {
      requestId: suppliedRequestId, amountCents: itemsAmountCents + shippingQuote.shippingAmountCents,
      itemsAmountCents, customerEmailSha256,
      supplierUsdCents: exactMoneyCents(shippingQuote.supplierCostUsd), usdToChf: shippingQuote.exchangeRate,
      fxRateDate: shippingQuote.exchangeRateDate,
      cartSnapshot, skuSnapshot,
      destinationCountry: countryCode, postalCode, logisticName: shippingQuote.logisticName, quotedAt,
    });
    if (Date.now() - quotedAt >= 15 * 60_000) {
      return NextResponse.json({ code: "CHECKOUT_QUOTE_EXPIRED" }, { status: 409 });
    }
    const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : (process.env.SITE_URL || "https://sweltr-store-five.vercel.app");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      customer_email: customerEmail,
      locale: "auto",
      // Manual capture is only offered for compatible card payments.
      allowed_payment_method_types: ["card"],
      phone_number_collection: { enabled: true },
      // Reserve the customer's card amount first. The webhook captures it only
      // after CJ confirms the supplier order is paid; failures release the hold.
      payment_intent_data: {
        capture_method: "manual",
        // Stripe emails the payment receipt after the webhook captures the
        // authorized payment, once CJ has confirmed the supplier order is paid.
        receipt_email: customerEmail,
        metadata: {
          orderType: "store-cart",
          transactionFlow: "supplier-paid-before-capture-v1",
        },
      },
      line_items: items.map((item) => ({
        price_data: {
          currency: "chf",
          product_data: item.kind === "kit"
            ? { name: `SWELTR — ${item.tier.name}`, description: item.tier.items.join(", ") }
          : {
            name: `SWELTR — ${item.product.name}${item.variantId ? ` · ${item.product.purchaseVariants?.find((variant) => variant.id === item.variantId)?.label ?? ""}` : ""}`,
            description: item.product.short,
          },
          unit_amount: Math.round((item.kind === "kit" ? item.tier.price : item.product.retailPrice!) * 100),
        },
        quantity: item.quantity,
      })),
      metadata: {
        orderType: "store-cart",
        destinationCountry: countryCode,
        shippingPostalCode: postalCode,
        logisticName: shippingQuote.logisticName,
        shippingAmountCents: String(shippingQuote.shippingAmountCents),
        fxUsdToChf: String(shippingQuote.exchangeRate),
        fxRateDate: shippingQuote.exchangeRateDate,
        cartItems: cartSnapshot,
      },
      integration_identifier: `sweltr-nextjs-${suppliedRequestId.replace(/-/g, "")}`,
      shipping_address_collection: { allowed_countries: [countryCode as typeof SHIPPING_COUNTRIES[number]] },
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: { amount: shippingQuote.shippingAmountCents, currency: "chf" },
          display_name: `Livraison estimée : ${shippingQuote.minDays}–${shippingQuote.maxDays} jours (indicatif)`,
          delivery_estimate: {
            minimum: { unit: "day", value: shippingQuote.minDays },
            maximum: { unit: "day", value: shippingQuote.maxDays },
          },
        },
      }],
      success_url: `${siteUrl.replace(/\/$/, "")}/succes?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl.replace(/\/$/, "")}/annulation`,
    }, { idempotencyKey: `sweltr-checkout-${suppliedRequestId}` });
    if (!session.url) {
      console.error("Stripe Checkout n'a retourné aucune URL de paiement.");
      return NextResponse.json({ error: "Impossible d’ouvrir la page de paiement. Réessaie plus tard." }, { status: 502 });
    }
    await bindCheckoutSession(store, suppliedRequestId, session.id);
    // CJ callbacks include our shop order number. Persist the same reference on
    // the Stripe session before returning Checkout so future shipping updates
    // can be linked to this order without exposing customer data in the URL.
    await stripe.checkout.sessions.update(session.id, {
      metadata: {
        ...session.metadata,
        cjOrderNumber: getCjOrderNumber(session.id),
      },
    });
    return NextResponse.json({ url: session.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    if (err instanceof CheckoutIntentConflictError) {
      return NextResponse.json({
        code: "CHECKOUT_INTENT_CHANGED",
        error: "La sélection a changé. Actualise le panier avant de réessayer.",
      }, { status: 409 });
    }
    console.error("Erreur Stripe Checkout:", getStripeErrorDetails(err));
    return NextResponse.json({ error: "Impossible de démarrer le paiement. Réessaie ou contacte le service client." }, { status: 502 });
  }
}
