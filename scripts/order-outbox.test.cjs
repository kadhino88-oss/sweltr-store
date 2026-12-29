const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/order-outbox.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports, require: () => require("./load-reference.cjs") });
const { acceptAuthorizedCheckout, findCheckoutAttempt, recordCheckoutQuote, bindCheckoutSession, recordSupplierPaymentReference, claimOrderJob, recordSupplierOrder, quarantineExpiredExternalJobs, blockAmbiguousSupplierResult } = moduleObject.exports;
const proof = { paymentIntentId: "pi_test_123", amountCents: 3699, currency: "chf", cartSnapshot: "[]", postalCode: "1201",
  logisticName: "CJPacket Ordinary", captureBefore: Date.now() + 600000 };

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
  let eventReads = 0;
  const db = fakeStore((sql) => sql.includes("UPDATE checkout_quotes")
    ? { rows: [{ request_id: "request-1" }] }
    : sql.includes("SELECT checkout_request_id FROM store_orders") ? { rows: [{ checkout_request_id: "request-1" }] }
    : sql.includes("SELECT stripe_session_id FROM stripe_events")
      ? { rows: eventReads++ === 0 ? [] : [{ stripe_session_id: "cs_test_123" }] } : { rows: [] });
  await acceptAuthorizedCheckout(db.store, "evt_test123", "cs_test_123", proof);
  assert.equal(db.commits, 1);
  assert.equal(db.queries.length, 7);
  assert.match(db.queries[4].sql, /ON CONFLICT \(stripe_event_id\) DO NOTHING/);
  assert.match(db.queries[6].sql, /ON CONFLICT \(stripe_session_id,action\) DO NOTHING/);
  const broken = fakeStore((sql) => {
    if (sql.includes("INSERT INTO order_outbox")) throw new Error("database unavailable");
    return { rows: [] };
  });
  await assert.rejects(acceptAuthorizedCheckout(broken.store, "evt_test456", "cs_test_456", proof));
  assert.equal(broken.commits, 0);
});

test("a replayed Stripe event cannot be assigned to a different checkout", async () => {
  const db = fakeStore((sql) => sql.includes("SELECT stripe_session_id FROM stripe_events")
      ? { rows: [{ stripe_session_id: "cs_test_original" }] } : { rows: [] });
  await assert.rejects(acceptAuthorizedCheckout(db.store, "evt_test123", "cs_test_other", proof), /different session/);
  assert.equal(db.commits, 0);
  assert.equal(db.queries.length, 1);
});

test("same signed Stripe event replay does not require a fresh quote or enqueue another job", async () => {
  const db = fakeStore((sql) => sql.includes("SELECT stripe_session_id FROM stripe_events")
    ? { rows: [{ stripe_session_id: "cs_test_123" }] } : { rows: [] });
  await acceptAuthorizedCheckout(db.store, "evt_test123", "cs_test_123", proof);
  assert.equal(db.commits, 1);
  assert.equal(db.queries.length, 1);
});

test("post-authorization intake follows the verified card deadline rather than pre-Stripe quote TTL", () => {
  const source = fs.readFileSync(path.join(__dirname, "../lib/order-outbox.ts"), "utf8");
  assert.match(source, /to_timestamp\(\$7\/1000\.0\)>now\(\)\+interval '1 minute'/);
  assert.doesNotMatch(source, /quoted_at>now\(\)-interval '15 minutes'/);
  const checkout = fs.readFileSync(path.join(__dirname, "../app/api/checkout/route.ts"), "utf8");
  assert.match(checkout, /session\.expires_at \* 1000 <= Date\.now\(\)/);
  assert.doesNotMatch(checkout, /now - prior\.quotedAt/);
});

test("checkout quote replay must match the first server-side quote", async () => {
  const quote = { requestId: "00000000-0000-4000-8000-000000000001", amountCents: 3699, itemsAmountCents: 2999,
    supplierUsdCents: 900, usdToChf: 0.9, fxRateDate: new Date().toISOString().slice(0, 10), cartSnapshot: "[]", skuSnapshot: "[]",
    destinationCountry: "CH", postalCode: "1201", customerEmailSha256: "a".repeat(64),
    logisticName: "CJPacket Ordinary", quotedAt: Date.now() };
  const db = fakeStore((sql) => sql.includes("SELECT request_id FROM checkout_quotes")
    ? { rows: [{ request_id: quote.requestId }] } : { rows: [] });
  await recordCheckoutQuote(db.store, quote);
  assert.equal(db.commits, 1);
  assert.match(db.queries[0].sql, /customer_email_sha256/);
  assert.match(db.queries[0].sql, /postal_code/);
  assert.equal(db.queries[0].values[3], quote.customerEmailSha256);
  assert.equal(db.queries[0].values[6], quote.fxRateDate);
  assert.equal(db.queries[0].values[10], quote.postalCode);
  const mismatch = fakeStore(() => ({ rows: [] }));
  await assert.rejects(recordCheckoutQuote(mismatch.store, { ...quote, amountCents: 9999 }), /differs/);
  assert.equal(mismatch.commits, 0);
  await assert.rejects(recordCheckoutQuote(mismatch.store, { ...quote, fxRateDate: "2999-01-01" }), /Invalid server quote/);
  await assert.rejects(recordCheckoutQuote(mismatch.store, { ...quote, fxRateDate: "2026-99-99" }), /Invalid server quote/);
  const bound = fakeStore(() => ({ rows: [{ request_id: quote.requestId }] }));
  await bindCheckoutSession(bound.store, quote.requestId, "cs_test_123");
  assert.equal(bound.commits, 1);
});

test("existing checkout intent is found before supplier pricing, divergent intent fails closed", async () => {
  const found = fakeStore((sql) => sql.includes("AND cart_snapshot=")
    ? { rows: [{ stripe_session_id: "cs_test_123", quoted_at_ms: "100000" }] } : { rows: [] });
  assert.equal((await findCheckoutAttempt(found.store, "00000000-0000-4000-8000-000000000001", "[]", "[]", 2999, "CH", "1201", "a".repeat(64))).sessionId, "cs_test_123");
  assert.equal(found.queries.length, 1);
  assert.match(found.queries[0].sql, /customer_email_sha256=\$7/);
  assert.match(found.queries[0].sql, /postal_code=\$6/);
  const changed = fakeStore((sql) => sql.includes("SELECT request_id FROM checkout_quotes")
    ? { rows: [{ request_id: "00000000-0000-4000-8000-000000000001" }] } : { rows: [] });
  await assert.rejects(findCheckoutAttempt(changed.store, "00000000-0000-4000-8000-000000000001", "other", "[]", 2999, "CH", "1201", "a".repeat(64)));
  assert.equal(changed.queries.length, 2);
});

test("supplier parent payment reference requires the exact approved USD cost", async () => {
  const job = { id: 1, stripe_session_id: "cs_test_123", action: "pay_cj", lease_token: "00000000-0000-4000-8000-000000000001" };
  const accepted = fakeStore(() => ({ rows: [{ request_id: "request-1" }] }));
  await recordSupplierPaymentReference(accepted.store, job, "PARENT-1", "PAY-1", 1000);
  assert.equal(accepted.commits, 1);
  assert.match(accepted.queries[0].sql, /supplier_usd_cents=\$4/);
  assert.match(accepted.queries[0].sql, /j\.lease_token=\$6::uuid/);
  const changed = fakeStore(() => ({ rows: [] }));
  await assert.rejects(recordSupplierPaymentReference(changed.store, job, "PARENT-1", "PAY-1", 1200));
  assert.equal(changed.commits, 0);
});

test("checkout persists a server quote and binds the Stripe session before returning its URL", () => {
  const checkout = fs.readFileSync(path.join(__dirname, "../app/api/checkout/route.ts"), "utf8");
  assert.match(checkout, /const store = getOrderStore\(\)/);
  const prior = checkout.indexOf("await findCheckoutAttempt(store");
  const quote = checkout.indexOf("await recordCheckoutQuote(store");
  const create = checkout.indexOf("stripe.checkout.sessions.create(");
  const bind = checkout.indexOf("await bindCheckoutSession(store");
  const respond = checkout.lastIndexOf("return NextResponse.json({ url: session.url }");
  assert.ok(prior >= 0 && prior < quote && quote < create && create < bind && bind < respond);
  assert.match(checkout, /integration_identifier: `sweltr-nextjs-\$\{suppliedRequestId\.replace/);
  assert.doesNotMatch(checkout, /randomBytes/);
  assert.match(checkout, /stripe\.checkout\.sessions\.retrieve\(prior\.sessionId\)/);
  assert.match(checkout, /CHECKOUT_RECONCILIATION_REQUIRED/);
  assert.match(checkout, /CHECKOUT_INTENT_CHANGED/);
  assert.match(checkout, /expires_at: Math\.floor\(Date\.now\(\) \/ 1000\) \+ 31 \* 60/);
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
