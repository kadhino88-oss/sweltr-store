const test = require("node:test");
const assert = require("node:assert/strict");
const { getCjReference, isSweltrReference } = require("./load-reference.cjs");
test("CJ reference is deterministic, opaque, bounded and separated by Stripe mode", () => {
  const session = "cs_test_" + "a".repeat(200);
  const ref = getCjReference(session);
  assert.equal(ref.length, 49);
  assert.equal(getCjReference(session), ref);
  assert.notEqual(getCjReference(session.replace("test", "live")), ref);
  assert.equal(isSweltrReference(ref), true);
  assert.equal(isSweltrReference("SWELTR-cs_test_123"), true);
  assert.equal(isSweltrReference("another-store-123"), false);
  assert.throws(() => getCjReference("invalid"));
});
