const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/order-provider-readonly.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports });
const { readExactSupplierOrder, verifyFinancialProof } = moduleObject.exports;

test("supplier pending is not treated as paid and unknown status fails closed", async () => {
  const pending = await readExactSupplierOrder("SWELTR-cs_test_123", async () => ({ orderId: "CJ-1", orderNumber: "SWELTR-cs_test_123", orderStatus: "PENDING" }));
  assert.equal(pending.paid, false);
  await assert.rejects(readExactSupplierOrder("SWELTR-cs_test_123", async () => ({ orderId: "CJ-1", orderNumber: "SWELTR-cs_test_123", orderStatus: "UNKNOWN" })));
  await assert.rejects(readExactSupplierOrder("SWELTR-cs_test_123", async () => ({ orderId: "CJ-1", orderNumber: "SWELTR-cs_test_other", orderStatus: "PAID" })));
});

test("financial proof binds session, cart, logistics, currency, quote timestamp and capture expiry", () => {
  const now = 100000000;
  const quote = { sessionId: "cs_test_123", currency: "chf", amountCents: 3699, supplierUsdCents: 1000,
    usdToChf: 0.9, quotedAt: now - 1000, cartSnapshot: "solo:1", logisticName: "CJPacket Ordinary" };
  const session = { id: "cs_test_123", paymentIntentId: "pi_test_123", currency: "chf", amountTotal: 3699,
    cartSnapshot: "solo:1", logisticName: "CJPacket Ordinary" };
  const intent = { id: "pi_test_123", status: "requires_capture", currency: "chf", amount: 3699,
    amountCapturable: 3699, captureBefore: now + 600000 };
  assert.equal(verifyFinancialProof(quote, session, intent, now).supplierAmountCents, 900);
  assert.throws(() => verifyFinancialProof({ ...quote, cartSnapshot: "other" }, session, intent, now));
  assert.doesNotThrow(() => verifyFinancialProof({ ...quote, quotedAt: now - 3600000 }, session, intent, now));
  assert.throws(() => verifyFinancialProof({ ...quote, quotedAt: now + 1000 }, session, intent, now));
  assert.throws(() => verifyFinancialProof(quote, session, { ...intent, captureBefore: null }, now));
  assert.throws(() => verifyFinancialProof(quote, session, { ...intent, currency: "usd" }, now));
});
