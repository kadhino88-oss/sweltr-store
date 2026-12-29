const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../app/api/internal/order-worker/route.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const scheduleConfig = JSON.parse(fs.readFileSync(path.join(__dirname, "../vercel.json"), "utf8"));

function harness({ env = {}, action = null, failure = false } = {}) {
  const calls = [];
  const moduleObject = { exports: {} };
  const next = { NextResponse: { json: (body, init = {}) => ({ body, status: init.status ?? 200, headers: init.headers }) } };
  const providers = { makeOrderWorkerProviders: () => ({ marker: "providers" }), safeSecretEquals: (a, b) => a === b };
  const entry = { runOrderWorkerTick: async () => {
    calls.push("run");
    if (failure) throw new Error("dependencies unavailable");
    return { processed: action !== null, actions: action === null ? [] : [action] };
  } };
  vm.runInNewContext(output, {
    module: moduleObject,
    exports: moduleObject.exports,
    process: { env },
    require: (id) => id === "next/server" ? next
      : id.endsWith("order-worker-runtime") ? providers
        : entry,
  });
  return { get: moduleObject.exports.GET, calls };
}

const req = (authorization = "") => ({ headers: { get: (name) => name === "authorization" ? authorization : null } });

test("worker endpoint rejects missing and invalid credentials", async () => {
  const x = harness({ env: { ORDER_WORKER_CRON_SECRET: "qa-only" } });
  assert.equal((await x.get(req())).status, 401);
  assert.equal((await x.get(req("Bearer wrong"))).status, 401);
  assert.equal(x.calls.length, 0);
});

test("worker endpoint is inert while the worker gate is closed", async () => {
  const x = harness({ env: { ORDER_WORKER_CRON_SECRET: "qa-only", ORDER_WORKER_ENABLED: "false", ORDER_PIPELINE_VALIDATED: "false" } });
  assert.equal((await x.get(req("Bearer qa-only"))).status, 503);
  assert.equal(x.calls.length, 0);
});

test("worker endpoint returns unavailable when durable store or Stripe is absent", async () => {
  const x = harness({ env: { ORDER_WORKER_CRON_SECRET: "qa-only", ORDER_WORKER_ENABLED: "true", ORDER_PIPELINE_VALIDATED: "true" }, failure: true });
  assert.equal((await x.get(req("Bearer qa-only"))).status, 503);
  assert.equal(x.calls.length, 1);
});

test("authenticated endpoint invokes exactly one durable worker job", async () => {
  const x = harness({
    env: { ORDER_WORKER_CRON_SECRET: "qa-only", ORDER_WORKER_ENABLED: "true", ORDER_PIPELINE_VALIDATED: "true" },
    action: "reconcile_cj",
  });
  const result = await x.get(req("Bearer qa-only"));
  assert.equal(result.status, 200);
  assert.equal(result.body.processed, true);
  assert.deepEqual(Array.from(result.body.actions), ["reconcile_cj"]);
  assert.equal(x.calls.length, 1);
});

test("Vercel runs the worker privately every fifteen minutes", () => {
  assert.equal(scheduleConfig.schedules["sweltr-order-worker"].schedule, "*/15 * * * *");
  assert.equal(scheduleConfig.schedules["sweltr-order-worker"].function, "api/scheduled-order-worker");
  assert.equal(scheduleConfig.functions["api/scheduled-order-worker.ts"].experimentalTriggers[0].type, "schedule/v1beta");
});
