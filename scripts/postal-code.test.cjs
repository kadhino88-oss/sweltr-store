const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/postal-code.ts"), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
vm.runInNewContext(output, { module: mod, exports: mod.exports });
const { normalizePostalCode } = mod.exports;

test("postal code sent to CJ is canonical for Switzerland, France, US and Canada", () => {
  assert.equal(normalizePostalCode("CH", " 1201 "), "1201");
  assert.equal(normalizePostalCode("FR", "75001"), "75001");
  assert.equal(normalizePostalCode("US", "10001-1234"), "10001-1234");
  assert.equal(normalizePostalCode("CA", "h2x1y4"), "H2X 1Y4");
  assert.equal(normalizePostalCode("CH", "75001"), null);
  assert.equal(normalizePostalCode("FR", "1201"), null);
  assert.equal(normalizePostalCode("US", "abc"), null);
  assert.equal(normalizePostalCode("CA", "D2X 1Y4"), null);
});
