const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/order-worker-runtime.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
function load(env = {}) {
  const moduleObject = { exports: {} };
  const cj = Object.fromEntries([
    "createCjOrder", "exactMoneyCents", "findCjOrderByOrderNumber", "getCjBalance", "isCjOrderPaid",
    "payCjOrder", "prepareCjOrderForPayment",
  ].map((key) => [key, async () => { throw new Error("network must not be called in this test"); }]));
  vm.runInNewContext(output, {
    module: moduleObject,
    exports: moduleObject.exports,
    process: { env },
    Buffer,
    require: (id) => id.endsWith("/cj") ? cj
      : id.endsWith("/fulfillment-readiness") ? { isCjApiStoreConfigured: (value) => Boolean(value.CJ_API_STORE_NAME?.trim()) }
      : id.endsWith("stripe-capture-deadline") ? { getCaptureBeforeMs: () => null }
        : { verifyFinancialProof: () => ({}) },
  });
  return moduleObject.exports;
}

test("worker provider blocks every external write unless the independent gates are all set", async () => {
  const { makeOrderWorkerProviders } = load();
  const provider = makeOrderWorkerProviders({}, {});
  assert.equal(provider.allowExternalWrites, false);
  await assert.rejects(provider.createSupplierOrder("SWELTR-T-abc", "cs_test_abc"), /disabled/);
  await assert.rejects(provider.prepareSupplierPayment("cj-id"), /disabled/);
  await assert.rejects(provider.paySupplierOrder("parent-id", "pay-id"), /disabled/);
  await assert.rejects(provider.captureCustomerPayment("cs_test_abc"), /disabled/);
});

test("sandbox writes require a test Stripe key and every worker/payment gate", () => {
  const env = {
    CJ_SANDBOX_MODE: "true",
    STRIPE_SECRET_KEY: "sk_test_synthetic",
    ORDER_WORKER_EXTERNAL_WRITES_ENABLED: "true",
    ORDER_PIPELINE_VALIDATED: "true",
    CJ_PAYMENT_FLOW_VALIDATED: "true",
    CJ_API_WALLET_PAYMENT_ENABLED: "true",
    CJ_API_STORE_NAME: "SWELTR",
  };
  assert.equal(load(env).makeOrderWorkerProviders({}, {}).allowExternalWrites, true);
  assert.equal(load({ ...env, STRIPE_SECRET_KEY: "sk_live_must_not_be_used" }).makeOrderWorkerProviders({}, {}).allowExternalWrites, false);
  assert.equal(load({ ...env, CJ_API_WALLET_PAYMENT_ENABLED: "false" }).makeOrderWorkerProviders({}, {}).allowExternalWrites, false);
});
