const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/order-worker.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;

function harness(actions, overrides = {}) {
  const calls = [];
  const blocked = [];
  const jobs = actions.map((action, i) => ({ id: i + 1, action, stripe_session_id: "cs_test_123", lease_token: "00000000-0000-4000-8000-000000000001" }));
  let supplier = null;
  let captured = false;
  const order = { stripe_session_id: "cs_test_123", cj_order_number: "SWELTR-cs_test_123", cj_order_id: null, state: "authorized" };
  const fakeOutbox = {
    quarantineExpiredExternalJobs: async () => 0,
    claimOrderJob: async () => jobs.shift() ?? null,
    blockAmbiguousSupplierResult: async (_, job, reason) => blocked.push({ action: job.action, reason }),
  };
  const moduleObject = { exports: {} };
  vm.runInNewContext(output, {
    module: moduleObject, exports: moduleObject.exports,
    require: (id) => id === "node:crypto" ? { randomUUID: () => "00000000-0000-4000-8000-000000000001" } : fakeOutbox,
  });
  const store = { transaction: async (fn) => fn({ query: async (sql, values) => {
    if (sql.includes("SELECT stripe_session_id,cj_order_number")) return { rows: [{ ...order }] };
    if (sql.includes("UPDATE order_outbox")) return { rows: [{ id: 1 }] };
    if (sql.includes("UPDATE store_orders")) {
      order.state = values[1];
      if (values[2]) order.cj_order_id = values[2];
      return { rows: [{ stripe_session_id: order.stripe_session_id }] };
    }
    return { rows: [] };
  } }) };
  const providers = {
    allowExternalWrites: true,
    findSupplierOrder: async () => supplier,
    createSupplierOrder: async () => { calls.push("create"); supplier = { id: "CJ-1", paid: false }; return supplier; },
    supplierCostApproved: async () => true,
    paySupplierOrder: async () => { calls.push("pay"); supplier = { ...supplier, paid: true }; },
    customerPaymentCaptured: async () => captured,
    captureCustomerPayment: async () => { calls.push("capture"); captured = true; },
    ...overrides,
  };
  return { run: moduleObject.exports.runOneOrderJob, store, providers, calls, blocked, order, setSupplier: (value) => { supplier = value; } };
}

test("worker reconciles before create, then pays supplier before customer capture", async () => {
  const x = harness(["reconcile_cj", "create_cj", "pay_cj", "capture_stripe"]);
  for (let i = 0; i < 4; i++) await x.run(x.store, x.providers);
  assert.deepEqual(x.calls, ["create", "pay", "capture"]);
  assert.equal(x.order.state, "captured");
  assert.equal(x.blocked.length, 0);
});

test("ambiguous supplier create is blocked without a blind retry", async () => {
  let attempts = 0;
  const x = harness(["create_cj"], { createSupplierOrder: async () => { attempts++; throw new Error("network lost"); } });
  await x.run(x.store, x.providers);
  assert.equal(attempts, 1);
  assert.equal(x.blocked[0].action, "create_cj");
  assert.equal(await x.run(x.store, x.providers), null);
  assert.equal(attempts, 1);
});

test("worker refuses supplier payment without cost approval", async () => {
  const x = harness(["pay_cj"], { supplierCostApproved: async () => false });
  x.order.cj_order_id = "CJ-1";
  x.setSupplier({ id: "CJ-1", paid: false });
  await x.run(x.store, x.providers);
  assert.deepEqual(x.calls, []);
  assert.equal(x.blocked[0].action, "pay_cj");
});
