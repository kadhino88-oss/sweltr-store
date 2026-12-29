const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/stripe-capture-deadline.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports });
const { getCaptureBeforeMs } = moduleObject.exports;

test("Stripe card charge capture deadline is normalized from seconds to milliseconds", () => {
  assert.equal(getCaptureBeforeMs({ payment_method_details: { card: { capture_before: 1790000000 } } }), 1790000000000);
  assert.equal(getCaptureBeforeMs({ payment_method_details: { card: {} } }), null);
  assert.equal(getCaptureBeforeMs(null), null);
});

test("webhook retrieves expanded latest_charge rather than guessing authorization lifetime", () => {
  const route = fs.readFileSync(path.join(__dirname, "../app/api/webhooks/stripe/route.ts"), "utf8");
  assert.match(route, /expand: \["latest_charge"\]/);
  assert.match(route, /getCaptureBeforeMs\(charge\)/);
});
