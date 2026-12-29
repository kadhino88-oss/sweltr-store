const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const assert = require("node:assert/strict");
const { Pool } = require("pg");
const url = new URL(process.env.SWELTR_CI_DATABASE_URL || "");
if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/sweltr_ci")
  throw new Error("Only ephemeral local CI database is permitted");
const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const mod = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../lib", name + ".ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { module: mod, exports: mod.exports, require: id => id.startsWith("@/lib/") ? load(id.slice(6)) : require(id), Date, Set });
  return cache[name] = mod.exports;
}
async function main() {
  const pool = new Pool({ connectionString: url.toString(), max: 4 });
  const store = load("sql-store-adapter").makeSqlStore(pool);
  try {
    await pool.query(fs.readFileSync(path.join(__dirname, "../sql/001_order_outbox.sql"), "utf8"));
    const { getCjReference } = load("cj-reference");
    const { acceptCjTrackingUpdate } = load("order-tracking");
    for (const legacy of [false, true]) {
      const session = legacy ? "cs_test_legacy" : "cs_test_opaque";
      const ref = legacy ? "SWELTR-" + session : getCjReference(session);
      await pool.query("INSERT INTO store_orders(stripe_session_id,cj_order_number,cj_order_id,state) VALUES($1,$2,$3,'captured')", [session, ref, session + "_cj"]);
      const update = { sessionId: session, orderNumber: ref, supplierOrderId: session + "_cj", messageId: session + "_event", trackingNumber: "SYNTHETIC" };
      await Promise.all(Array.from({ length: 8 }, () => acceptCjTrackingUpdate(store, update)));
      await acceptCjTrackingUpdate(store, update); // replay after lost acknowledgement
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM cj_events WHERE cj_message_id=$1", [update.messageId])).rows[0].n, 1);
      await assert.rejects(acceptCjTrackingUpdate(store, { ...update, supplierOrderId: "contradiction" }));
      const crashing = { transaction: fn => store.transaction(async tx => { await fn(tx); throw new Error("simulated crash before commit"); }) };
      await assert.rejects(acceptCjTrackingUpdate(crashing, { ...update, messageId: session + "_crash" }));
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM cj_events WHERE cj_message_id=$1", [session + "_crash"])).rows[0].n, 0);
    }
    // Execute the actual worker finish transaction with a null supplier ID.
    const session = "cs_test_worker";
    await pool.query("INSERT INTO store_orders(stripe_session_id,cj_order_number) VALUES($1,$2)", [session, getCjReference(session)]);
    await pool.query("INSERT INTO order_outbox(stripe_session_id,action) VALUES($1,'reconcile_cj')", [session]);
    await load("order-worker").runOneOrderJob(store, { allowExternalWrites: true, findSupplierOrder: async () => null });
    assert.equal((await pool.query("SELECT state FROM order_outbox WHERE stripe_session_id=$1 AND action='reconcile_cj'", [session])).rows[0].state, "done");
    console.log("PostgreSQL: concurrent callbacks, replay, rollback, legacy, identity and worker null cast passed");
  } finally {
    await pool.query("DROP TABLE IF EXISTS cj_events,stripe_events,order_outbox,store_orders,checkout_quotes");
    await pool.end();
  }
}
main().catch(() => { console.error("PostgreSQL integration failed"); process.exitCode = 1; });
