const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/stripe-event-intake.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports });
const { handleStripeEvent } = moduleObject.exports;

function fixture(overrides = {}) {
  const calls = [];
  const dependencies = {
    verify: () => ({ id: "evt_test123", type: "checkout.session.completed", data: { object: { id: "cs_test_123" } } }),
    loadSession: async () => ({ id: "cs_test_123", orderType: "store-cart", paymentIntentId: "pi_test_123",
      amountCents: 3699, currency: "chf", cartSnapshot: "solo:1", logisticName: "CJPacket Ordinary",
      destinationCountry: "CH", shippingCountry: "CH", quotedPostalCode: "1201", shippingPostalCode: "1201" }),
    loadIntent: async () => ({ status: "requires_capture", amountCents: 3699, currency: "chf",
      amountCapturable: 3699, captureBefore: Date.now() + 600000 }),
    accept: async (...args) => { calls.push(args); },
    ready: () => true,
    ...overrides,
  };
  return { calls, dependencies };
}

test("signed authorized checkout is acknowledged only after persisted acceptance", async () => {
  const x = fixture();
  assert.equal((await handleStripeEvent("{}", "valid", x.dependencies)).status, 200);
  assert.equal(x.calls.length, 1);
  assert.deepEqual(Array.from(x.calls[0]).slice(0, 2), ["evt_test123", "cs_test_123"]);
});

test("invalid signature, unrelated event, unavailable store and unauthorized card never enqueue", async () => {
  const cases = [
    [fixture(), null, 400],
    [fixture({ verify: () => { throw new Error("bad signature"); } }), "bad", 400],
    [fixture({ verify: () => ({ id: "evt_test123", type: "charge.refunded", data: { object: {} } }) }), "valid", 200],
    [fixture({ ready: () => false }), "valid", 503],
    [fixture({ loadIntent: async () => ({ status: "succeeded" }) }), "valid", 503],
    [fixture({ loadIntent: async () => ({ status: "requires_capture", amountCents: 3699, currency: "chf", amountCapturable: 3699, captureBefore: null }) }), "valid", 503],
  ];
  for (const [x, signature, status] of cases) {
    assert.equal((await handleStripeEvent("{}", signature, x.dependencies)).status, status);
    assert.equal(x.calls.length, 0);
  }
});

test("transaction failure is retried by Stripe and no acknowledgement is sent", async () => {
  const x = fixture({ accept: async () => { throw new Error("commit failed"); } });
  assert.equal((await handleStripeEvent("{}", "valid", x.dependencies)).status, 503);
});

test("changed postal destination never queues a supplier order", async () => {
  const x = fixture({ loadSession: async () => ({
    id: "cs_test_123", orderType: "store-cart", paymentIntentId: "pi_test_123",
    amountCents: 3699, currency: "chf", cartSnapshot: "solo:1", logisticName: "CJPacket Ordinary",
    destinationCountry: "CH", shippingCountry: "CH", quotedPostalCode: "1201", shippingPostalCode: "8001",
  }) });
  assert.equal((await handleStripeEvent("{}", "valid", x.dependencies)).status, 503);
  assert.equal(x.calls.length, 0);
});
