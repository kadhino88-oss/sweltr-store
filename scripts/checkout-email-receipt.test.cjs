const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("checkout collects a valid receipt email and attaches it to Stripe Checkout and the PaymentIntent", () => {
  const cart = read("components/CartPageClient.tsx");
  const checkout = read("app/api/checkout/route.ts");
  assert.match(cart, /type="email"/);
  assert.match(cart, /customerEmail: normalizedEmail/);
  assert.match(cart, /globalThis\.crypto\.randomUUID\(\)/);
  assert.match(checkout, /customerEmail\.length > 254/);
  assert.match(checkout, /checkoutRequestId/);
  assert.match(checkout, /idempotencyKey: `sweltr-checkout-/);
  assert.match(checkout, /customer_email: customerEmail/);
  assert.match(checkout, /receipt_email: customerEmail/);
});

test("CJ receives the checkout email and the customer can keep refreshing shipment status", () => {
  const webhook = read("app/api/webhooks/stripe/route.ts");
  const success = read("app/succes/page.tsx");
  const client = read("components/SuccessPageClient.tsx");
  assert.equal((webhook.match(/session\.customer_details\?\.email \|\| session\.customer_email/g) || []).length, 2);
  assert.match(success, /sessionId=\{sessionId\}/);
  assert.match(client, /status === "confirmed"/);
  assert.match(client, /waitForPayment \? 3000 : 60000/);
  assert.match(client, /24 \* 60/);
});
