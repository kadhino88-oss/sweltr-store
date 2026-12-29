const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("CJ callbacks authenticate the exact raw body with a timing-safe HMAC check", () => {
  const helper = read("lib/cj-webhook.ts");
  const route = read("app/api/webhooks/cj/route.ts");
  assert.match(helper, /createHmac\("sha256", openId\)\.update\(rawBody, "utf8"\)\.digest\("base64"\)/);
  assert.match(helper, /timingSafeEqual\(expectedBytes, suppliedBytes\)/);
  assert.match(route, /const rawBody = await req\.text\(\)/);
  assert.match(route, /verifyCjWebhookSignature\(rawBody, signature, openId\)/);
  assert.doesNotMatch(route, /console\.(?:log|error).*rawBody/);
});

test("CJ order references resolve to Stripe sessions and reject non-SWELTR orders", () => {
  const cj = read("lib/cj.ts");
  const checkout = read("app/api/checkout/route.ts");
  assert.match(cj, /return getCjReference\(stripeSessionId\)/);
  assert.match(cj, /getStripeSessionIdFromCjOrderNumber/);
  assert.match(cj, /cs_\(\?:live\|test\)/);
  assert.match(checkout, /cjOrderNumber: getCjOrderNumber\(session\.id\)/);
});

test("valid CJ events are acknowledged only after the durable tracking transaction", () => {
  const route = read("app/api/webhooks/cj/route.ts");
  const helper = read("lib/cj-webhook.ts");
  const success = read("app/succes/page.tsx");
  assert.match(route, /await acceptCjTrackingUpdate\(store/);
  assert.doesNotMatch(route, /after\(async \(\) =>/);
  assert.match(route, /return response\(503\)/);
  assert.match(route, /getOrderStore\(\)/);
  assert.doesNotMatch(route, /stripe\.checkout\.sessions\.update/);
  assert.match(helper, /storeOrderNumbers/);
  assert.match(helper, /trackingStatus/);
  assert.match(success, /order\.state !== "captured"/);
  assert.match(success, /getSafeTrackingUrl/);
});
