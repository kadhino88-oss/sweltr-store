const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/stripe.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const clients = [];
function load() {
  const moduleObject = { exports: {} };
  class FakeStripe { constructor(key) { this.key = key; clients.push(key); } }
  vm.runInNewContext(output, {
    module: moduleObject,
    exports: moduleObject.exports,
    require: () => ({ __esModule: true, default: FakeStripe }),
  });
  return moduleObject.exports;
}

test("Stripe runtime uses the QA key only in Preview and rejects a non-test QA key", () => {
  const { getStripeClient } = load();
  assert.ok(getStripeClient({ VERCEL_ENV: "preview", ORDER_WORKER_QA_STRIPE_KEY: "sk_test_qa" }));
  assert.equal(clients.at(-1), "sk_test_qa");
  assert.equal(load().getStripeClient({ VERCEL_ENV: "preview", ORDER_WORKER_QA_STRIPE_KEY: "sk_live_wrong", STRIPE_SECRET_KEY: "sk_test_fallback" }), null);
  assert.ok(load().getStripeClient({ VERCEL_ENV: "production", ORDER_WORKER_QA_STRIPE_KEY: "sk_test_qa", STRIPE_SECRET_KEY: "sk_live_prod" }));
  assert.equal(clients.at(-1), "sk_live_prod");
});
