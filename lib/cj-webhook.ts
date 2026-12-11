import { createHmac, timingSafeEqual } from "node:crypto";

export type CjOrderUpdate = {
  messageId: string;
  messageType: string;
  type: "ORDER" | "LOGISTIC" | "UNDELIVERED_ORDER";
  orderNumber: string;
  orderStatus?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingProvider?: string;
  logisticName?: string;
  trackingStatus?: number;
  deliveryIssue?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function verifyCjWebhookSignature(rawBody: string, suppliedSignature: string, openId: string) {
  if (!rawBody || !suppliedSignature || !openId) return false;

  const expected = createHmac("sha256", openId).update(rawBody, "utf8").digest("base64");
  const expectedBytes = Buffer.from(expected, "ascii");
  const suppliedBytes = Buffer.from(suppliedSignature, "ascii");
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

/** Parse only the CJ message types used to keep a SWELTR order's delivery status current. */
export function parseCjOrderUpdate(value: unknown): CjOrderUpdate | null {
  if (!isRecord(value) || !isRecord(value.params)) return null;

  const type = value.type;
  if (type !== "ORDER" && type !== "LOGISTIC" && type !== "UNDELIVERED_ORDER") return null;

  const params = value.params;
  const storeOrderNumbers = Array.isArray(params.storeOrderNumbers) ? params.storeOrderNumbers : [];
  const orderNumber = asNonEmptyString(params.orderNumber)
    ?? asNonEmptyString(params.orderNum)
    ?? storeOrderNumbers.map(asNonEmptyString).find(Boolean);
  const messageId = asNonEmptyString(value.messageId);
  const messageType = asNonEmptyString(value.messageType);
  if (!orderNumber || !messageId || !messageType) return null;

  const rawTrackingStatus = params.trackingStatus;
  const parsedTrackingStatus = typeof rawTrackingStatus === "number"
    ? rawTrackingStatus
    : typeof rawTrackingStatus === "string" && rawTrackingStatus.trim()
      ? Number(rawTrackingStatus)
      : Number.NaN;

  return {
    messageId,
    messageType,
    type,
    orderNumber,
    ...(asNonEmptyString(params.orderStatus) ? { orderStatus: asNonEmptyString(params.orderStatus) } : {}),
    ...(asNonEmptyString(params.trackingNumber) || asNonEmptyString(params.trackNumber)
      ? { trackingNumber: asNonEmptyString(params.trackingNumber) || asNonEmptyString(params.trackNumber) }
      : {}),
    ...(asNonEmptyString(params.trackingUrl) ? { trackingUrl: asNonEmptyString(params.trackingUrl) } : {}),
    ...(asNonEmptyString(params.trackingProvider) ? { trackingProvider: asNonEmptyString(params.trackingProvider) } : {}),
    ...(asNonEmptyString(params.logisticName) ? { logisticName: asNonEmptyString(params.logisticName) } : {}),
    ...(Number.isInteger(parsedTrackingStatus) && parsedTrackingStatus >= 0
      ? { trackingStatus: parsedTrackingStatus }
      : {}),
    ...(type === "UNDELIVERED_ORDER" && asNonEmptyString(params.note)
      ? { deliveryIssue: asNonEmptyString(params.note) }
      : {}),
  };
}

export function getCjTrackingStatusLabel(status?: number | string) {
  const normalized = String(status ?? "").trim().toUpperCase();
  const orderLabels: Record<string, string> = {
    CREATED: "Commande reçue",
    IN_CART: "Préparation en cours",
    UNPAID: "Paiement fournisseur en attente",
    PAID: "Préparation en cours",
    PENDING: "Préparation en cours",
    PROCESSING: "Préparation en cours",
    UNSHIPPED: "En attente d’expédition",
    SHIPPED: "Expédié",
    DELIVERED: "Livré",
    CANCELLED: "Commande annulée",
    REFUNDED: "Commande remboursée",
  };
  if (orderLabels[normalized]) return orderLabels[normalized];

  const logisticsLabels: Record<string, string> = {
    "0": "Suivi en attente",
    "1": "Colis remis au transporteur",
    "2": "Colis reçu par le centre logistique",
    "3": "Retour en cours",
    "4": "Expédition en cours",
    "5": "En transit international",
    "6": "Arrivé dans le pays de destination",
    "7": "Contrôle douanier en cours",
    "8": "Contrôle douanier terminé",
    "9": "Pris en charge pour la livraison finale",
    "10": "En cours de livraison",
    "11": "Disponible au point de retrait",
    "12": "Livré",
    "13": "Incident de livraison",
    "14": "Retour à l’expéditeur",
  };
  return logisticsLabels[normalized];
}

export function getSafeTrackingUrl(value: unknown, trackingNumber: string) {
  if (typeof value === "string" && value) {
    try {
      const parsed = new URL(value);
      if (parsed.protocol === "https:") return parsed.toString();
    } catch {
      // Use the universal tracking portal for an invalid provider URL.
    }
  }
  return `https://www.17track.net/fr?nums=${encodeURIComponent(trackingNumber)}`;
}
