const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/cj.ts"), "utf8");
const fragment = source.match(/export function physicalCjChinaStock\([\s\S]*?\n}/)?.[0];
assert.ok(fragment);
const output = ts.transpileModule(fragment, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const moduleObject = { exports: {} };
vm.runInNewContext(output, { module: moduleObject, exports: moduleObject.exports });

test("only physical CJ stock in China counts as available", () => {
  const count = moduleObject.exports.physicalCjChinaStock([
    { stockId: "warehouse-fixture", countryCode: "CN", totalInventory: 10049, cjInventory: 27, factoryInventory: 10022 },
    { countryCode: "US", totalInventory: 10, cjInventory: 10, factoryInventory: 0 },
    { countryCode: "CN", totalInventory: 200, cjInventory: 0, factoryInventory: 200 },
  ]);
  assert.equal(count, 27);
  assert.equal(moduleObject.exports.physicalCjChinaStock([
    { countryCode: "CN", cjInventory: 999 },
    { stockId: "", countryCode: "CN", cjInventory: 999 },
  ]), 0);
  assert.throws(() => moduleObject.exports.physicalCjChinaStock([
    { stockId: "same", countryCode: "CN", cjInventory: 27 },
    { stockId: "same", countryCode: "CN", cjInventory: 27 },
  ]));
  assert.match(source, /availableQuantity = physicalCjChinaStock\(inventories\)/);
});
