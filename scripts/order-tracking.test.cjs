const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/order-tracking.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
vm.runInNewContext(output, { module: mod, exports: mod.exports, require: () => require("./load-reference.cjs") });
const { acceptCjTrackingUpdate } = mod.exports;
const update = { messageId: "msg-1", sessionId: "cs_test_123",
  supplierOrderId: "CJ-123",
  orderNumber: "SWELTR-cs_test_123", trackingNumber: "TRACK-123",
  trackingUrl: "https://www.17track.net/fr?nums=TRACK-123", orderStatus: "SHIPPED" };

function fixture({ prior = null, fail = false } = {}) {
  const calls = [];
  let commits = 0;
  return {
    calls, get commits() { return commits; },
    store: { transaction: async (fn) => {
      const result = await fn({ query: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.includes("FROM store_orders")) return { rows: [{ stripe_session_id: update.sessionId, cj_order_id: "CJ-123" }] };
        if (sql.includes("FROM cj_events")) return { rows: prior ? [{ stripe_session_id: prior }] : [] };
        if (fail && sql.includes("UPDATE store_orders")) throw new Error("write failed");
        return { rows: [] };
      } });
      commits++;
      return result;
    } },
  };
}

test("signed CJ tracking is acknowledged after order lookup, event and status commit", async () => {
  const db = fixture();
  await acceptCjTrackingUpdate(db.store, update);
  assert.equal(db.commits, 1);
  assert.equal(db.calls.length, 4);
  assert.match(db.calls[0].sql, /FOR UPDATE/);
  assert.match(db.calls[2].sql, /INSERT INTO cj_events/);
  assert.match(db.calls[3].sql, /UPDATE store_orders/);
  const broken = fixture({ fail: true });
  await assert.rejects(acceptCjTrackingUpdate(broken.store, update), /write failed/);
  assert.equal(broken.commits, 0);
});

test("duplicate CJ callback cannot update another session or overwrite tracking", async () => {
  const same = fixture({ prior: update.sessionId });
  await acceptCjTrackingUpdate(same.store, update);
  assert.equal(same.calls.length, 2);
  const other = fixture({ prior: "cs_test_other" });
  await assert.rejects(acceptCjTrackingUpdate(other.store, update), /another order/);
  assert.equal(other.commits, 0);
  await assert.rejects(acceptCjTrackingUpdate(same.store, { ...update, supplierOrderId: "CJ-other" }), /identity changed/);
  await assert.rejects(acceptCjTrackingUpdate(same.store, { ...update, orderNumber: "SWELTR-cs_test_other" }), /Invalid/);
});
