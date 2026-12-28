const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/order-outbox.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports });
const { acceptAuthorizedCheckout, claimOrderJob, recordSupplierOrder, quarantineExpiredExternalJobs, blockAmbiguousSupplierResult } = moduleObject.exports;

function fakeStore(handler) {
  const queries = [];
  let commits = 0;
  const store = {
    async transaction(operation) {
      const result = await operation({ query: async (sql, values) => {
        queries.push({ sql, values });
        return handler ? handler(sql, values) : { rows: [] };
      }});
      commits++;
      return result;
    },
  };
  return { store, queries, get commits() { return commits; } };
}

test("Stripe event and order are committed with the outbox before acknowledgement", async () => {
  const db = fakeStore((sql) => sql.includes("SELECT stripe_session_id FROM stripe_events")
    ? { rows: [{ stripe_session_id: "cs_test_123" }] } : { rows: [] });
  await acceptAuthorizedCheckout(db.store, "evt_test123", "cs_test_123");
  assert.equal(db.commits, 1);
  assert.equal(db.queries.length, 4);
  assert.match(db.queries[1].sql, /ON CONFLICT \(stripe_event_id\) DO NOTHING/);
  assert.match(db.queries[3].sql, /ON CONFLICT \(stripe_session_id,action\) DO NOTHING/);
  const broken = fakeStore((sql) => {
    if (sql.includes("INSERT INTO order_outbox")) throw new Error("database unavailable");
    return { rows: [] };
  });
  await assert.rejects(acceptAuthorizedCheckout(broken.store, "evt_test456", "cs_test_456"));
  assert.equal(broken.commits, 0);
});

test("a replayed Stripe event cannot be assigned to a different checkout", async () => {
  const db = fakeStore((sql) => sql.includes("SELECT stripe_session_id FROM stripe_events")
    ? { rows: [{ stripe_session_id: "cs_test_original" }] } : { rows: [] });
  await assert.rejects(acceptAuthorizedCheckout(db.store, "evt_test123", "cs_test_other"), /different session/);
  assert.equal(db.commits, 0);
  assert.equal(db.queries.length, 3);
});

test("job claim uses row locking and a finite lease", async () => {
  const db = fakeStore(() => ({ rows: [{ id: 1, stripe_session_id: "cs_test_123", action: "reconcile_cj", lease_token: "token" }] }));
  const job = await claimOrderJob(db.store, "token");
  assert.equal(job.action, "reconcile_cj");
  assert.match(db.queries[0].sql, /FOR UPDATE SKIP LOCKED/);
  assert.match(db.queries[0].sql, /leased_until<now\(\)/);
  assert.match(db.queries[0].sql, /action IN \('reconcile_cj','sync_tracking'\)/);
});

test("expired supplier writes are quarantined and queued for reconciliation", async () => {
  const db = fakeStore((sql) => sql.includes("RETURNING stripe_session_id")
    ? { rows: [{ stripe_session_id: "cs_test_123" }] } : { rows: [] });
  assert.equal(await quarantineExpiredExternalJobs(db.store), 1);
  assert.equal(db.commits, 1);
  assert.match(db.queries[0].sql, /'create_cj','pay_cj','capture_stripe'/);
  assert.match(db.queries[2].sql, /'reconcile_cj'/);
});

test("an ambiguous reconciliation becomes terminal and cannot queue itself", async () => {
  const db = fakeStore(() => ({ rows: [{ id: 1, stripe_session_id: "cs_test_123" }] }));
  await blockAmbiguousSupplierResult(db.store, {
    id: 1, stripe_session_id: "cs_test_123", action: "reconcile_cj", lease_token: "00000000-0000-4000-8000-000000000001",
  }, "uncertain");
  assert.equal(db.queries.length, 2);
  assert.doesNotMatch(db.queries.map((x) => x.sql).join("\n"), /INSERT INTO order_outbox/);
});

test("captured orders cannot regress or schedule payment reconciliation", async () => {
  const db = fakeStore((sql) => sql.includes("UPDATE order_outbox")
    ? { rows: [{ id: 1, stripe_session_id: "cs_test_123" }] } : { rows: [] });
  await blockAmbiguousSupplierResult(db.store, {
    id: 1, stripe_session_id: "cs_test_123", action: "pay_cj", lease_token: "00000000-0000-4000-8000-000000000001",
  }, "uncertain");
  assert.equal(db.queries.length, 2);
  assert.match(db.queries[1].sql, /state<>'captured'/);
  assert.doesNotMatch(db.queries.map((x) => x.sql).join("\n"), /INSERT INTO order_outbox/);
});

test("a conflicting supplier order id prevents the payment job from being queued", async () => {
  let calls = 0;
  const db = fakeStore(() => ({ rows: calls++ === 0 ? [{ stripe_session_id: "cs_test_123" }] : [] }));
  await assert.rejects(recordSupplierOrder(db.store, {
    id: 1, stripe_session_id: "cs_test_123", action: "create_cj", lease_token: "00000000-0000-4000-8000-000000000001",
  }, "CJ-OTHER"), /Conflicting CJ order id/);
  assert.equal(db.commits, 0);
  assert.equal(db.queries.length, 2);
});
