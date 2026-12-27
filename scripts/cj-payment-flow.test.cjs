const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("customer checkout is not offered unless CJ balance payment is enabled and validated", () => {
  const checkout = read("app/api/checkout/route.ts");
  const gate = read("lib/fulfillment-readiness.ts");
  assert.match(checkout, /isStoreFulfillmentReady\(\)/);
  assert.match(gate, /CJ_AUTO_PAY === "true"/);
  assert.match(gate, /CJ_PAYMENT_FLOW_VALIDATED === "true"/);
  assert.match(read("lib/shipping-quote.ts"), /getCjBalance/);
});

test("card funds are authorized first and captured only after provider payment is confirmed", () => {
  const checkout = read("app/api/checkout/route.ts");
  const webhook = read("app/api/webhooks/stripe/route.ts");
  assert.match(checkout, /allowed_payment_method_types: \["card"\]/);
  assert.match(checkout, /capture_method: "manual"/);
  assert.match(webhook, /paymentIntents\.cancel\(paymentIntentId/);
  assert.match(webhook, /amount_to_capture: session\.amount_total/);
  const providerPaidCheck = webhook.indexOf("!paidOrder || !isCjOrderPaid(paidOrder.orderStatus)");
  const customerCaptureAfterProvider = webhook.indexOf("await captureCustomerPayment(stripe, session);", providerPaidCheck);
  assert.ok(providerPaidCheck >= 0, "CJ paid status must be verified");
  assert.ok(customerCaptureAfterProvider > providerPaidCheck, "customer capture must follow the CJ paid status check");
  assert.match(webhook, /sweltr-cj-unpaid-/);
  assert.match(webhook, /error instanceof CjPaymentRejectedError && currentOrder\?\.orderStatus\?\.toUpperCase\(\) === "UNPAID"/);
  assert.match(read("lib/cj.ts"), /class CjPaymentRejectedError extends Error/);
});

test("success page confirms only a captured card payment and a provider-paid order", () => {
  const page = read("app/succes/page.tsx");
  const client = read("components/SuccessPageClient.tsx");
  assert.match(page, /paymentIntent\?\.status !== "succeeded"/);
  assert.match(page, /status="pending" sessionId=\{sessionId\}/);
  assert.match(page, /isCjOrderPaid\(order\.orderStatus\)/);
  assert.match(client, /Commande en cours de confirmation/);
  assert.match(client, /Le montant est réservé sur ta carte/);
  assert.match(client, /Paiement non encaissé/);
  assert.match(client, /router\.refresh\(\)/);
});

test("webhook retries ambiguous CJ payment failures instead of acknowledging unpaid fulfillment", () => {
  const webhook = read("app/api/webhooks/stripe/route.ts");
  assert.match(webhook, /Paiement fournisseur non confirmé : nouvelle vérification nécessaire/);
  assert.match(webhook, /currentOrder\?\.orderStatus\?\.toUpperCase\(\) === "UNPAID"/);
  assert.match(webhook, /sweltr-cj-unpaid-/);
  assert.match(webhook, /payBalanceV2|payCjOrder/);
  assert.match(webhook, /statut CJ non confirmé/);
});

test("CJ blocks incomplete parent orders and checks the exact supplier amount before payment", () => {
  const cj = read("lib/cj.ts");
  const webhook = read("app/api/webhooks/stripe/route.ts");
  assert.match(cj, /unMatchOrderCodes\?\.length/);
  assert.match(cj, /interceptOrders\?\.length/);
  assert.match(cj, /data\?\.submitSuccess === false/);
  assert.match(cj, /hasBlockingDetails/);
  assert.match(cj, /interceptReasonCode/);
  assert.match(cj, /confirmationResult === 3/);
  assert.match(cj, /findCjOrderByOrderNumber\(orderId\)/);
  assert.match(cj, /CjOrderPreparationRejectedError/);
  assert.match(cj, /paymentInformation\?\.payableAmount/);
  assert.match(cj, /payableAmountUsd/);
  const supplierAmountCheck = webhook.indexOf("const supplierAmountCents");
  const supplierPayments = Array.from(webhook.matchAll(/await payCjOrder\(shipmentOrderId!/g), (match) => match.index);
  const supplierPayment = supplierPayments.at(-1) ?? -1;
  assert.ok(supplierAmountCheck >= 0, "exact CJ cost must be checked against the customer's payment");
  assert.ok(supplierPayment > supplierAmountCheck, "CJ must not be paid before the exact cost check");
  assert.match(webhook, /supplierAmountCents >= session\.amount_total/);
  assert.match(webhook, /sweltr-cj-cost-exceeds-sale-/);
});

test("CJ marks sandbox orders explicitly and blocks real payment until validated", () => {
  const cj = read("lib/cj.ts");
  assert.match(cj, /options\.isSandbox \? \{ isSandbox: 1 \} : \{\}/);
  assert.match(cj, /!options\.isSandbox && \(/);
  assert.match(cj, /process\.env\.CJ_PAYMENT_FLOW_VALIDATED !== "true"/);
  assert.match(cj, /process\.env\.ORDER_PIPELINE_VALIDATED !== "true"/);
  assert.match(cj, /shopping\/sandbox\/simulatePay/);
  assert.match(cj, /shopping\/pay\/payBalanceV2/);
});

test("CJ wallet quote diagnostics are authenticated and cannot place orders", () => {
  const route = read("app/api/admin/cj-wallet-quote/route.ts");
  assert.match(route, /x-admin-secret/);
  assert.match(route, /ADMIN_SECRET/);
  assert.match(route, /CJ_DIAGNOSTIC_TOKEN_EXPIRES_AT/);
  assert.match(route, /request\.tierId !== "solo"/);
  assert.match(route, /request\.countryCode !== "FR"/);
  assert.match(route, /getStoreShippingDiagnostics/);
  assert.doesNotMatch(route, /createCjOrder|payCjOrder|getStripeClient|checkout\.sessions\.create/);
});

test("CJ sandbox validation is time-limited, authenticated, and uses simulated payment only", () => {
  const route = read("app/api/admin/cj-sandbox-validation/route.ts");
  const cj = read("lib/cj.ts");
  assert.match(route, /CJ_DIAGNOSTIC_TOKEN_EXPIRES_AT/);
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /isSandbox: true/);
  assert.match(route, /payCjOrder\(prepared\.shipmentOrderId, prepared\.payId, \{ isSandbox: true \}\)/);
  assert.match(route, /const countryCode = "US"/);
  assert.match(route, /shippingCountryCode: countryCode/);
  assert.match(cj, /shopping\/sandbox\/simulatePay/);
  assert.doesNotMatch(route, /paymentIntents\.capture|checkout\.sessions\.create/);
});

test("parallel CJ checks share one token request and retry transient auth throttling", () => {
  const cj = read("lib/cj.ts");
  assert.match(cj, /let pendingToken: Promise<string> \| null = null/);
  assert.match(cj, /if \(!pendingToken\)/);
  assert.match(cj, /res\.status === 429 && !pointsExhausted && attempt < 2/);
  assert.match(cj, /let cjRequestQueue: Promise<void> = Promise\.resolve\(\)/);
  assert.match(cj, /1_100 - \(Date\.now\(\) - lastCjRequestAt\)/);
  assert.equal((cj.match(/await fetch\(/g) || []).length, 1, "only the paced queue should call the raw fetch API");
  assert.match(cj, /return await fetch\(input, init\)/);
});
