/**
 * Client pour l'API CJ Dropshipping (api2.0).
 * Doc : https://developers.cjdropshipping.com/
 *
 * Flux :
 * 1. getAccessToken()  -> échange ta clé API CJ contre un accessToken (mis en cache 24h côté CJ)
 * 2. createOrder()     -> crée la commande chez CJ avec l'adresse du client final
 * 3. payOrder()        -> paie la commande avec le SOLDE de ton compte CJ (argent réel dépensé)
 *
 * Le checkout reste fermé tant que l'autopaiement et la validation sandbox ne sont
 * pas activés. Une fois prêt, le webhook paie la commande CJ avec le solde SWELTR.
 */

import { getCjReference } from "@/lib/cj-reference";
export const CJ_API_BASE_URL = "https://developers.cjdropshipping.com/api2.0/v1";

// Keep the Stripe session id in CJ's store-order reference so that signed CJ
// order/logistics callbacks can be mapped back to the customer's Stripe session.
export function getCjOrderNumber(stripeSessionId: string) {
  return getCjReference(stripeSessionId);
}

export function getStripeSessionIdFromCjOrderNumber(orderNumber: string) {
  const match = /^SWELTR-(cs_(?:live|test)_[A-Za-z0-9_]+)$/.exec(orderNumber.trim());
  return match?.[1] ?? null;
}

let cachedToken: { accessToken: string; expiresAt: number } | null = null;
let pendingToken: Promise<string> | null = null;
let cjRequestQueue: Promise<void> = Promise.resolve();
let lastCjRequestAt = 0;

/** Keep concurrent checkout/webhook calls below CJ's per-account request rate. */
async function fetchCj(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  let release!: () => void;
  const previous = cjRequestQueue;
  cjRequestQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;

  try {
    const delay = Math.max(0, 1_100 - (Date.now() - lastCjRequestAt));
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    lastCjRequestAt = Date.now();
    return await fetch(input, init);
  } finally {
    release();
  }
}

type CjAccessTokenResponse = {
  result: boolean;
  message: string;
  data: {
    openId?: string | number;
    accessToken: string;
    accessTokenExpiryDate: string;
  };
};

type CjAccessTokenOptions = {
  missingApiKeyMessage?: string;
  authenticationErrorPrefix?: string;
};

export async function getCjAccessToken({
  missingApiKeyMessage = "CJ_API_KEY manquante.",
  authenticationErrorPrefix = "",
}: CjAccessTokenOptions = {}): Promise<CjAccessTokenResponse["data"]> {
  const apiKey = process.env.CJ_API_KEY;
  if (!apiKey) throw new Error(missingApiKeyMessage);

  let data: CjAccessTokenResponse | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetchCj(`${CJ_API_BASE_URL}/authentication/getAccessToken`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey }),
      cache: "no-store",
    });
    if (!res.ok) {
      let errorCode: number | undefined;
      let errorMessage = "";
      try {
        const body = await res.json() as { code?: unknown; message?: unknown };
        const parsedCode = Number(body.code);
        errorCode = Number.isFinite(parsedCode) ? parsedCode : undefined;
        errorMessage = typeof body.message === "string" ? body.message : "";
      } catch {
        // Keep the status-only error when CJ does not return JSON.
      }
      const pointsExhausted = errorCode === 429 || /insufficient.*points/i.test(errorMessage);
      if (res.status === 429 && !pointsExhausted && attempt < 2) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(5000, retryAfter * 1000)
          : 1200 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw new Error(`Échec HTTP de l'authentification CJ (HTTP ${res.status}${errorCode ? `, code ${errorCode}` : ""}).`);
    }

    try {
      data = (await res.json()) as CjAccessTokenResponse;
    } catch {
      throw new Error("Réponse d'authentification CJ invalide.");
    }
    break;
  }

  if (!data?.result || !data.data?.accessToken || !data.data?.accessTokenExpiryDate || data.data.openId == null) {
    throw new Error(
      authenticationErrorPrefix ? `${authenticationErrorPrefix}${data?.message || "réponse CJ invalide"}` : data?.message || "Réponse CJ invalide."
    );
  }

  return data.data;
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.accessToken;
  }

  if (!pendingToken) {
    pendingToken = (async () => {
      const data = await getCjAccessToken({
        missingApiKeyMessage: "CJ_API_KEY manquante dans les variables d'environnement.",
        authenticationErrorPrefix: "Échec d'authentification CJ : ",
      });

      const expiresAt = Date.parse(data.accessTokenExpiryDate);
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() + 60_000) {
        throw new Error("CJ a retourné un jeton dont la date d'expiration est invalide ou trop proche.");
      }

      cachedToken = { accessToken: data.accessToken, expiresAt };
      return cachedToken.accessToken;
    })().finally(() => {
      pendingToken = null;
    });
  }
  return pendingToken;
}

export type CjShippingInfo = {
  orderNumber: string; // ton identifiant interne (ex: session Stripe)
  shippingCustomerName: string;
  shippingCountryCode: string; // ex: "FR", "US"
  shippingProvince: string;
  shippingCity: string;
  shippingAddress: string;
  shippingAddress2?: string;
  shippingZip: string;
  shippingPhone: string;
  email?: string;
};

export type CjLineItem = {
  vid: string; // variant ID CJ du produit — à récupérer sur la fiche produit CJ
  quantity: number;
};

export type CjFreightOption = {
  logisticName?: unknown;
  logisticPrice?: unknown;
  totalPostageFee?: unknown;
  logisticAging?: unknown;
};

export function exactMoneyCents(value: unknown): number {
  if (typeof value !== "string" && typeof value !== "number") throw new Error("Invalid monetary amount");
  const text = String(value);
  if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(text)) throw new Error("Monetary precision exceeds cents");
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new Error("Monetary amount out of range");
  return cents;
}

export type EligibleCjFreight = { logisticName: string; costUsd: number; minDays: number; maxDays: number };
export const MAX_DELIVERY_DAYS = 10;
export const MAX_EXTENDED_DELIVERY_DAYS = 30;

export function deliveryDayRange(value: unknown): { minDays: number; maxDays: number } | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const match = String(value).trim().match(/^(\d+)\s*(?:[-–—]\s*(\d+))?(?=\D|$)/);
  if (!match) return null;
  const minDays = Number(match[1]);
  const maxDays = Number(match[2] ?? match[1]);
  return Number.isInteger(minDays) && minDays > 0 && Number.isInteger(maxDays) && maxDays >= minDays
    ? { minDays, maxDays }
    : null;
}

export function maxDeliveryDays(value: unknown): number | null {
  return deliveryDayRange(value)?.maxDays ?? null;
}

export function maxDeliveryDaysForCountry(countryCode: string): number {
  return countryCode === "CH" || countryCode === "FR"
    ? MAX_DELIVERY_DAYS
    : MAX_EXTENDED_DELIVERY_DAYS;
}

export function physicalCjChinaStock(inventories: Array<Record<string, unknown>>): number {
  const seen = new Set<string>();
  return inventories.reduce((total, row) => {
    if (row.countryCode !== "CN") return total;
    if (typeof row.stockId !== "string" || !row.stockId.trim()) return total;
    if (seen.has(row.stockId)) throw new Error("Duplicate CJ warehouse inventory");
    seen.add(row.stockId);
    const quantity = Number(row.cjInventory);
    return total + (Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0);
  }, 0);
}

export async function getEligibleShippingOptions(
  destinationCountryCode: string,
  products: CjLineItem[],
  postalCode?: string,
): Promise<EligibleCjFreight[]> {
  const token = await getAccessToken();
  const res = await fetchCj(CJ_API_BASE_URL + "/logistic/freightCalculate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CJ-Access-Token": token },
    body: JSON.stringify({
      startCountryCode: "CN",
      endCountryCode: destinationCountryCode,
      ...(postalCode ? { zip: postalCode } : {}),
      products: products.map(({ vid, quantity }) => ({ vid, quantity })),
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Échec HTTP du calcul de transport (HTTP " + res.status + ").");
  const data = await res.json() as { result?: boolean; message?: string; data?: unknown };
  if (data.result !== true || !Array.isArray(data.data)) throw new Error("Aucun tarif de livraison disponible pour cette destination.");
  return (data.data as CjFreightOption[]).flatMap((option) => {
    const logisticName = typeof option.logisticName === "string" ? option.logisticName.trim() : "";
    const costUsd = exactMoneyCents(option.totalPostageFee) / 100;
    const deliveryRange = deliveryDayRange(option.logisticAging);
    return logisticName && Number.isFinite(costUsd) && costUsd >= 0 && deliveryRange !== null
      ? [{ logisticName, costUsd, ...deliveryRange }]
      : [];
  }).filter((option) => option.maxDays <= maxDeliveryDaysForCountry(destinationCountryCode))
    .sort((a, b) => a.costUsd - b.costUsd);
}

export async function getVariantCostAndStock(vid: string): Promise<{ costUsd: number; availableQuantity: number }> {
  const token = await getAccessToken();
  const url = new URL(CJ_API_BASE_URL + "/product/variant/queryByVid");
  url.searchParams.set("vid", vid);
  url.searchParams.set("features", "enable_inventory");
  const res = await fetchCj(url, { headers: { "CJ-Access-Token": token }, cache: "no-store" });
  if (!res.ok) throw new Error("Impossible de vérifier la disponibilité d’un article.");
  const result = await res.json() as { result?: boolean; data?: Record<string, unknown> };
  if (!result.result || !result.data || result.data.vid !== vid) throw new Error("Référence d’article indisponible.");
  if (vid === "1715565863660687360" && result.data.variantSku !== "CJYD187607403CX") {
    throw new Error("SKU de la variante Solo beige non confirmé.");
  }
  const expectedProductPattern: Record<string, RegExp> = {
    "1715565863660687360": /glove|mitten/i,
    "1715565863715213312": /glove|mitten/i,
    "1715565863551635456": /glove|mitten/i,
    "1715565863769739264": /glove|mitten/i,
    "1715565863606161408": /glove|mitten/i,
    "2410090540221610300": /scarf|neck.?warmer/i,
    "2410090540221610200": /scarf|neck.?warmer/i,
    "2410090540221611000": /scarf|neck.?warmer/i,
    "1573872746495488003": /sock/i,
    "2412030748231606000": /sock/i,
    "2412030748231606900": /sock/i,
    "2410160822341604700": /hand.?warmer/i,
    "2410160822341604800": /hand.?warmer/i,
    "2410100547241619400": /blanket|quilt|throw/i,
    "1729442345210359808": /hoodie|wearable blanket/i,
    "1836583268918382602": /slipper/i,
    "1836583268918382603": /slipper/i,
    "1836583268918382604": /slipper/i,
    "1836583268918382605": /slipper/i,
    "1836583268918382606": /slipper/i,
    "1694170606784225280": /thermal underwear|thermal clothing/i,
    "1694170606872305664": /thermal underwear|thermal clothing/i,
    "1694170606926831616": /thermal underwear|thermal clothing/i,
    "1694170606989746176": /thermal underwear|thermal clothing/i,
    "1694170607052660736": /thermal underwear|thermal clothing/i,
  };
  const expectedName = expectedProductPattern[vid];
  const pid = typeof result.data.pid === "string" ? result.data.pid : "";
  if (!expectedName || !pid) throw new Error("Référence d’article non vérifiée.");
  const productUrl = new URL(CJ_API_BASE_URL + "/product/query");
  productUrl.searchParams.set("pid", pid);
  const productResponse = await fetchCj(productUrl, { headers: { "CJ-Access-Token": token }, cache: "no-store" });
  if (!productResponse.ok) throw new Error("Identité du produit temporairement indisponible.");
  const productResult = await productResponse.json() as { result?: boolean; data?: Record<string, unknown> };
  const productName = typeof productResult.data?.productNameEn === "string" ? productResult.data.productNameEn : "";
  if (!productResult.result || !expectedName.test(productName)) throw new Error("La référence choisie ne correspond pas au produit attendu.");
  const costUsd = exactMoneyCents(result.data.variantSellPrice) / 100;
  const inventories = Array.isArray(result.data.inventories) ? result.data.inventories as Array<Record<string, unknown>> : [];
  const availableQuantity = physicalCjChinaStock(inventories);
  if (!Number.isFinite(costUsd) || costUsd <= 0) throw new Error("Prix d’achat temporairement indisponible.");
  return { costUsd, availableQuantity };
}

export async function getCjBalance(): Promise<number> {
  const token = await getAccessToken();
  const res = await fetchCj(`${CJ_API_BASE_URL}/shopping/pay/getBalance`, {
    headers: { "CJ-Access-Token": token },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Impossible de vérifier le solde fournisseur (HTTP ${res.status}).`);
  const result = await res.json() as { result?: boolean; data?: { amount?: unknown } };
  const amount = Number(result.data?.amount);
  if (!result.result || !Number.isFinite(amount) || amount < 0) {
    throw new Error("Le solde fournisseur n’a pas pu être confirmé.");
  }
  return amount;
}

async function getCheapestAvailableLogistics(
  destinationCountryCode: string,
  products: CjLineItem[],
  requestedLogisticName?: string,
): Promise<string> {
  const options = await getEligibleShippingOptions(destinationCountryCode, products);
  const selected = requestedLogisticName
    ? options.find((option) => option.logisticName === requestedLogisticName)
    : options[0];
  if (!selected) throw new Error("Aucun transporteur n’est actuellement disponible pour cette destination.");
  return selected.logisticName;
}

/**
 * Retrouve une commande déjà créée avec notre référence partenaire stable.
 * CJ documente getOrderDetailBatch comme acceptant l'identifiant de commande
 * ou le numéro de commande de la boutique. En cas d'erreur de lookup, on échoue
 * fermé : mieux vaut retenter que risquer de créer un doublon.
 */
export async function findCjOrderByOrderNumber(
  orderNumber: string,
): Promise<{
  orderId: string;
  orderNumber: string;
  orderCode?: string;
  shipmentOrderId?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingStatus?: number;
  logisticName?: string;
  orderStatus?: string;
} | null> {
  const token = await getAccessToken();
  const res = await fetchCj(`${CJ_API_BASE_URL}/shopping/order/getOrderDetailBatch`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CJ-Access-Token": token,
    },
    body: JSON.stringify({ orderIds: [orderNumber] }),
  });

  if (!res.ok) {
    throw new Error(`Échec HTTP de recherche de commande CJ (HTTP ${res.status}).`);
  }

  let data: {
    result?: boolean;
    message?: string;
    data?: unknown;
  };
  try {
    data = (await res.json()) as {
      result?: boolean;
      message?: string;
      data?: unknown;
    };
  } catch {
    throw new Error("Réponse de recherche de commande CJ invalide.");
  }

  return parseCjOrderLookupPayload(data, orderNumber);
}

/** A malformed successful lookup is not proof that an order is absent. */
export function parseCjOrderLookupPayload(
  data: { result?: boolean; message?: string; data?: unknown }, orderNumber: string,
) {
  if (!data.result) {
    throw new Error(`Échec de recherche de commande CJ : ${data.message || "réponse invalide"}`);
  }
  if (!Array.isArray(data.data) || !data.data.every((row) =>
    row && typeof row === "object" && !Array.isArray(row))) {
    throw new Error("Réponse de recherche de commande CJ sans liste de commandes valide.");
  }
  const orders = data.data as Array<Record<string, unknown>>;

  const byStoreReference = orderNumber.startsWith("SWELTR-");
  const existing = orders.find((item) => byStoreReference
    ? item.orderNum === orderNumber || item.orderNumber === orderNumber
    : item.orderId === orderNumber || item.cjOrderId === orderNumber);

  if (!existing) return null;

  const orderId =
    typeof existing.orderId === "string"
      ? existing.orderId
      : typeof existing.cjOrderId === "string"
        ? existing.cjOrderId
        : "";

  if (!orderId) {
    throw new Error("CJ a retrouvé la référence mais n'a retourné aucun identifiant de commande.");
  }

  const shipmentOrderId =
    typeof existing.shipmentOrderId === "string" && existing.shipmentOrderId
      ? existing.shipmentOrderId
      : undefined;
  const trackingNumber = typeof existing.trackNumber === "string" && existing.trackNumber ? existing.trackNumber : undefined;
  const trackingUrl = typeof existing.trackingUrl === "string" && existing.trackingUrl ? existing.trackingUrl : undefined;
  const logisticName = typeof existing.logisticName === "string" && existing.logisticName ? existing.logisticName : undefined;
  const orderStatus = typeof existing.orderStatus === "string" && existing.orderStatus ? existing.orderStatus : undefined;
  const trackingStatus = Number(existing.trackingStatus);

  return {
    orderId,
    orderNumber: typeof existing.orderNum === "string" ? existing.orderNum
      : typeof existing.orderNumber === "string" ? existing.orderNumber : orderNumber,
    ...(shipmentOrderId ? { shipmentOrderId } : {}),
    ...(trackingNumber ? { trackingNumber } : {}),
    ...(trackingUrl ? { trackingUrl } : {}),
    ...(Number.isInteger(trackingStatus) && trackingStatus >= 0 ? { trackingStatus } : {}),
    ...(logisticName ? { logisticName } : {}),
    ...(orderStatus ? { orderStatus } : {}),
    ...(typeof existing.orderCode === "string" ? { orderCode: existing.orderCode } : {}),
    ...(typeof existing.cjOrderCode === "string" ? { orderCode: existing.cjOrderCode } : {}),
  };
}

export function isCjOrderPaid(orderStatus?: string) {
  return ["PAID", "UNSHIPPED", "SHIPPED", "DELIVERED"]
    .includes((orderStatus || "").trim().toUpperCase());
}

export async function createCjOrder(
  shipping: CjShippingInfo,
  products: CjLineItem[],
  logisticName?: string,
  options: { isSandbox?: boolean; storeName?: string } = {},
) {
  const storeName = (options.storeName ?? process.env.CJ_API_STORE_NAME)?.trim();
  if (!storeName || storeName.length > 50 || /[\r\n\t]/.test(storeName)) {
    throw new Error("CJ_API_STORE_NAME must name the intended API store");
  }
  const token = await getAccessToken();
  const selectedLogisticName = await getCheapestAvailableLogistics(shipping.shippingCountryCode, products, logisticName);
  const shippingCountry = new Intl.DisplayNames(["en"], { type: "region" }).of(shipping.shippingCountryCode)
    || shipping.shippingCountryCode;

  const res = await fetchCj(`${CJ_API_BASE_URL}/shopping/order/createOrderV2`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CJ-Access-Token": token,
    },
    body: JSON.stringify({
      orderNumber: shipping.orderNumber,
      shippingCustomerName: shipping.shippingCustomerName,
      shippingCountryCode: shipping.shippingCountryCode,
      shippingCountry,
      logisticName: selectedLogisticName,
      // Crée la commande sans paiement via le flux CJ hébergé obsolète.
      payType: 3,
      shippingProvince: shipping.shippingProvince,
      shippingCity: shipping.shippingCity,
      shippingAddress: shipping.shippingAddress,
      shippingAddress2: shipping.shippingAddress2 || "",
      shippingZip: shipping.shippingZip,
      shippingPhone: shipping.shippingPhone,
      email: shipping.email || "",
      shippingCounty: "",
      remark: "Commande SWELTR",
      fromCountryCode: "CN",
      platform: "api",
      orderFlow: 1,
      storeName,
      ...(options.isSandbox ? { isSandbox: 1 } : {}),
      products,
    }),
  });

  if (!res.ok) {
    throw new Error(`Échec HTTP de création de commande CJ (HTTP ${res.status}).`);
  }

  let data: { result?: boolean; message?: string; data?: { orderId?: string; orderCode?: string; shipmentOrderId?: string } };
  try {
    data = await res.json();
  } catch {
    throw new Error("Réponse de création de commande CJ invalide.");
  }

  if (!data.result || typeof data.data?.orderId !== "string" || !data.data.orderId) {
    throw new Error(`Échec de création de commande CJ : ${data.message || "identifiant de commande absent"}`);
  }
  return data.data as { orderId: string; orderCode?: string; shipmentOrderId?: string };
}

/**
 * Finalise la préparation CJ sans débiter le solde : ajout au panier, confirmation,
 * puis génération de la commande parent. Le paiement reste une action séparée.
 */
export async function prepareCjOrderForPayment(orderId: string, knownShipmentOrderId?: string) {
  if (!orderId) throw new Error("Préparation CJ impossible : orderId manquant.");
  const token = await getAccessToken();
  const headers = { "Content-Type": "application/json", "CJ-Access-Token": token };

  let shipmentOrderId = knownShipmentOrderId;

  // A retry can find an order already confirmed in CJ. Reuse its parent order
  // instead of adding/confirming it again; regenerate the payment quote below.
  if (!shipmentOrderId) {
    const addRes = await fetchCj(`${CJ_API_BASE_URL}/shopping/order/addCart`, {
      method: "POST", headers, body: JSON.stringify({ cjOrderIdList: [orderId] }), cache: "no-store",
    });
    if (!addRes.ok) throw new Error(`Échec HTTP ajout au panier CJ (HTTP ${addRes.status}).`);
    const addData = await addRes.json() as { result?: boolean; success?: boolean; code?: number; message?: string };
    if (addData.result === false && addData.code !== 200) {
      console.warn("Ajout au panier CJ non confirmé, tentative de confirmation : " + (addData.message || "réponse sans détail"));
    }

    const confirmRes = await fetchCj(`${CJ_API_BASE_URL}/shopping/order/addCartConfirm`, {
      method: "POST", headers, body: JSON.stringify({ cjOrderIdList: [orderId] }), cache: "no-store",
    });
    if (!confirmRes.ok) throw new Error(`Échec HTTP confirmation CJ (HTTP ${confirmRes.status}).`);
    const confirmData = await confirmRes.json() as {
      result?: boolean; success?: boolean; code?: number; message?: string;
      data?: {
        submitSuccess?: boolean; shipmentsId?: string; shipmentOrderId?: string; result?: number;
        interceptOrders?: unknown[]; unMatchOrderCodes?: unknown[]; unMatchProductCodes?: unknown[];
      };
    };
    if (confirmData.result === false || (!confirmData.result && !confirmData.success && confirmData.code !== 200)) {
      throw new Error("CJ n’a pas confirmé la commande : " + (confirmData.message || "confirmation en attente"));
    }
    const confirmationResult = confirmData.data?.result;
    const hasBlockingDetails = Boolean(
      confirmData.data?.interceptOrders?.length
      || confirmData.data?.unMatchOrderCodes?.length
      || confirmData.data?.unMatchProductCodes?.length
    );
    const alreadySubmitted = confirmationResult === 3 && !hasBlockingDetails;
    if (alreadySubmitted) {
      shipmentOrderId = confirmData.data?.shipmentOrderId || confirmData.data?.shipmentsId;
      if (!shipmentOrderId) {
        const existingOrder = await findCjOrderByOrderNumber(orderId);
        shipmentOrderId = existingOrder?.shipmentOrderId;
      }
      if (!shipmentOrderId) {
        throw new CjOrderPreparationRejectedError("CJ indique que la commande est déjà confirmée, mais son identifiant de paiement reste introuvable.");
      }
    } else if (
      confirmData.data?.submitSuccess === false
      || confirmationResult === 1
      || confirmationResult === 2
      || hasBlockingDetails
    ) {
      const intercepts = (confirmData.data?.interceptOrders ?? []).flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const reasons = (entry as { interceptReason?: unknown }).interceptReason;
        return Array.isArray(reasons) ? reasons.flatMap((reason) => {
          if (!reason || typeof reason !== "object") return [];
          const detail = reason as { interceptReasonCode?: unknown; simpleTip?: unknown };
          const code = typeof detail.interceptReasonCode === "number" ? String(detail.interceptReasonCode) : "?";
          const tip = typeof detail.simpleTip === "string" ? detail.simpleTip : "motif fournisseur";
          return [`${code}: ${tip}`];
        }) : [];
      });
      const result = confirmData.data?.result;
      const summary = [
        `résultat ${typeof result === "number" ? result : "incomplet"}`,
        `confirmation ${String(confirmData.data?.submitSuccess ?? "non renseignée")}`,
        `${confirmData.data?.unMatchOrderCodes?.length ?? 0} commande(s) bloquée(s)`,
        `${confirmData.data?.unMatchProductCodes?.length ?? 0} ligne(s) de conditionnement indisponible(s)`,
        `identifiant de paiement ${confirmData.data?.shipmentOrderId || confirmData.data?.shipmentsId ? "présent" : "absent"}`,
      ];
      if (intercepts.length) summary.push(intercepts.slice(0, 4).join("; "));
      throw new CjOrderPreparationRejectedError(`CJ a bloqué la confirmation : ${summary.join(" · ")}.`);
    } else {
      shipmentOrderId = confirmData.data?.shipmentOrderId || confirmData.data?.shipmentsId;
    }
  }
  if (!shipmentOrderId) {
    throw new Error("CJ a confirmé la commande mais n’a retourné aucun shipmentOrderId. Paiement automatique bloqué.");
  }

  const parentRes = await fetchCj(`${CJ_API_BASE_URL}/shopping/order/saveGenerateParentOrder`, {
    method: "POST", headers, body: JSON.stringify({ shipmentOrderId }), cache: "no-store",
  });
  if (!parentRes.ok) throw new Error(`Échec HTTP génération de commande parent CJ (HTTP ${parentRes.status}).`);
  const parentData = await parentRes.json() as {
    result?: boolean; success?: boolean; code?: number; message?: string;
    data?: {
      submitSuccess?: boolean; successOrders?: string[]; unMatchOrderCodes?: string[];
      unMatchProductCodes?: string[]; interceptOrders?: unknown[]; payId?: string; orderMoney?: unknown;
      paymentInformation?: { payableAmount?: unknown; actualPayment?: unknown };
    };
  };
  if (parentData.result === false || parentData.data?.submitSuccess === false || (!parentData.result && !parentData.success && parentData.code !== 200)) {
    throw new Error("CJ n’a pas généré la commande parent : " + (parentData.message || "réponse invalide"));
  }
  if (
    (Array.isArray(parentData.data?.successOrders) && parentData.data.successOrders.length === 0)
    || parentData.data?.interceptOrders?.length
    || parentData.data?.unMatchOrderCodes?.length
    || parentData.data?.unMatchProductCodes?.length
  ) {
    throw new CjOrderPreparationRejectedError("CJ a exclu un article de la commande parent.");
  }

  const payableAmount = parentData.data?.paymentInformation?.payableAmount
    ?? parentData.data?.paymentInformation?.actualPayment
    ?? parentData.data?.orderMoney;
  if ((typeof payableAmount !== "number" && typeof payableAmount !== "string") || String(payableAmount).trim() === "") {
    throw new CjOrderPreparationRejectedError("CJ n’a pas fourni le montant exact à payer pour cette commande.");
  }
  const payableAmountUsd = Number(payableAmount);
  if (!Number.isFinite(payableAmountUsd) || payableAmountUsd < 0) {
    throw new CjOrderPreparationRejectedError("Le montant fournisseur retourné par CJ n’est pas exploitable.");
  }

  return { shipmentOrderId, payId: parentData.data?.payId, payableAmountUsd };
}

export class CjOrderPreparationRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CjOrderPreparationRejectedError";
  }
}

export class CjPaymentRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CjPaymentRejectedError";
  }
}

export async function payCjOrder(shipmentOrderId: string, payId?: string, options: { isSandbox?: boolean } = {}) {
  // Safety gate: createOrderV2 alone is not the complete CJ fulfillment/payment flow.
  // Do not allow a real balance debit until the full CJ flow has been implemented
  // and verified against a real test order and the returned parent/payment IDs.
  if (!options.isSandbox && (
    process.env.CJ_PAYMENT_FLOW_VALIDATED !== "true"
    || process.env.ORDER_PIPELINE_VALIDATED !== "true"
  )) {
    throw new Error(
      "Paiement automatique CJ bloqué : pipeline transactionnel et flux fournisseur non validés."
    );
  }

  if (!shipmentOrderId) throw new Error("Paiement CJ impossible : shipmentOrderId manquant dans la réponse de création.");

  const token = await getAccessToken();

  const sandboxSimulation = options.isSandbox === true;
  const endpoint = sandboxSimulation
    ? "shopping/sandbox/simulatePay"
    : "shopping/pay/payBalanceV2";
  const res = await fetchCj(`${CJ_API_BASE_URL}/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CJ-Access-Token": token,
    },
    body: JSON.stringify(sandboxSimulation
      ? { shipmentOrderId }
      : { shipmentOrderId, ...(payId ? { payId } : {}) }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Échec HTTP ${sandboxSimulation ? "de simulation du paiement CJ" : "de paiement CJ"} (HTTP ${res.status}).`);
  }

  let data: { result?: boolean; message?: string; data?: unknown };
  try {
    data = await res.json();
  } catch {
    throw new Error("Réponse de paiement CJ invalide.");
  }

  if (!data.result) {
    throw new CjPaymentRejectedError(`${sandboxSimulation ? "Échec de simulation du paiement CJ" : "Échec de paiement CJ"} : ${data.message || "réponse invalide"}`);
  }
  return data.data;
}
