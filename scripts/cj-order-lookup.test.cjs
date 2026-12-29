const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/cj.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
vm.runInNewContext(output, { module: mod, exports: mod.exports, require: () => require("./load-reference.cjs") });
const { parseCjOrderLookupPayload, isCjOrderPaid } = mod.exports;

test("supplier cents preserve exact decimal prices and reject extra precision", () => {
  const { exactMoneyCents } = mod.exports;
  assert.equal(exactMoneyCents(8.55), 855);
  assert.equal(exactMoneyCents("8.55"), 855);
  assert.equal(exactMoneyCents("2.43") + exactMoneyCents("6.13"), 856);
  for (const value of [8.554, undefined, null, "", "6.120", "NaN", -1, 1e20]) {
    assert.throws(() => exactMoneyCents(value));
  }
});

test("malformed CJ lookup is never mistaken for confirmed absence", () => {
  assert.throws(() => parseCjOrderLookupPayload({ result: true, data: null }, "SWELTR-cs_test_123"));
  assert.throws(() => parseCjOrderLookupPayload({ result: true, data: {} }, "SWELTR-cs_test_123"));
  assert.equal(parseCjOrderLookupPayload({ result: true, data: [] }, "SWELTR-cs_test_123"), null);
  const order = parseCjOrderLookupPayload({ result: true, data: [
    { orderNum: "SWELTR-cs_test_123", orderId: "CJ-123", orderStatus: "PAID" },
  ] }, "SWELTR-cs_test_123");
  assert.equal(order.orderId, "CJ-123");
  assert.equal(parseCjOrderLookupPayload({ result: true, data: [
    { orderId: "SWELTR-cs_test_123", orderNum: "OTHER", orderStatus: "PAID" },
  ] }, "SWELTR-cs_test_123"), null);
  assert.equal(isCjOrderPaid("PENDING"), false);
  assert.equal(isCjOrderPaid("PROCESSING"), false);
  assert.equal(isCjOrderPaid("PAID"), true);
});
