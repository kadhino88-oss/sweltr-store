const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/postgres-runtime.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
let pools = 0;
const moduleObject = { exports: {} };
vm.runInNewContext(output, {
  module: moduleObject, exports: moduleObject.exports,
  require: (id) => id === "pg" ? { Pool: class { constructor() { pools++; } } }
    : { makeSqlStore: () => ({ transaction: async () => {} }) },
});

test("Postgres runtime stays disconnected without validated pipeline and URL", () => {
  const { getOrderStore } = moduleObject.exports;
  assert.equal(getOrderStore({ ORDER_PIPELINE_VALIDATED: "false", DATABASE_URL: "postgresql://example.invalid/db" }), null);
  assert.equal(getOrderStore({ ORDER_PIPELINE_VALIDATED: "true" }), null);
  assert.equal(getOrderStore({ ORDER_PIPELINE_VALIDATED: "true", DATABASE_URL: "https://example.invalid" }), null);
  assert.equal(pools, 0);
});

test("QA database can only be selected by a non-production preview runtime", () => {
  const { getOrderStore } = moduleObject.exports;
  assert.equal(getOrderStore({
    ORDER_PIPELINE_VALIDATED: "true", VERCEL_ENV: "production",
    SWELTR_QA_DATABASE_URL: "postgresql://qa.invalid/db",
  }), null);
  const qaStore = getOrderStore({
    ORDER_PIPELINE_VALIDATED: "true", VERCEL_ENV: "preview", NODE_ENV: "production",
    SWELTR_QA_DATABASE_URL: "postgresql://qa.invalid/db",
  });
  assert.ok(qaStore);
  assert.equal(pools, 1);
});
