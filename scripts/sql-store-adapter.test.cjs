const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/sql-store-adapter.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports });
const { makeSqlStore } = moduleObject.exports;

test("SQL adapter commits success and releases the connection", async () => {
  const calls = [];
  const store = makeSqlStore({ connect: async () => ({
    query: async (sql) => { calls.push(sql); return { rows: [] }; },
    release: (error) => calls.push(error ? "RELEASE-BROKEN" : "RELEASE"),
  }) });
  await store.transaction(async (tx) => { await tx.query("INSERT TEST"); });
  assert.deepEqual(calls, ["BEGIN", "INSERT TEST", "COMMIT", "RELEASE"]);
});

test("failed rollback discards the SQL connection", async () => {
  const calls = [];
  const store = makeSqlStore({ connect: async () => ({
    query: async (sql) => { calls.push(sql); if (sql === "ROLLBACK") throw new Error("socket lost"); return { rows: [] }; },
    release: (error) => calls.push(error ? "RELEASE-BROKEN" : "RELEASE"),
  }) });
  await assert.rejects(store.transaction(async () => { throw new Error("operation failed"); }));
  assert.deepEqual(calls, ["BEGIN", "ROLLBACK", "RELEASE-BROKEN"]);
});

test("failed commit discards the SQL connection even if rollback succeeds", async () => {
  const calls = [];
  const store = makeSqlStore({ connect: async () => ({
    query: async (sql) => { calls.push(sql); if (sql === "COMMIT") throw new Error("connection lost"); return { rows: [] }; },
    release: (error) => calls.push(error ? "RELEASE-BROKEN" : "RELEASE"),
  }) });
  await assert.rejects(store.transaction(async () => 1));
  assert.deepEqual(calls, ["BEGIN", "COMMIT", "ROLLBACK", "RELEASE-BROKEN"]);
});
