const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function read(relativePath) {
  return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
}

test("Stripe checkout remains blocked in every mode until store release approval", () => {
  const route = read("app/api/checkout/route.ts");
  assert.match(route, /isStoreFulfillmentReady\(\)/);
  assert.match(route, /STORE_NOT_LAUNCH_READY/);
  assert.match(read(".env.local.example"), /STORE_SALES_ENABLED=false/);
});

test("live checkout requires sales approval and validated automatic CJ payment", () => {
  const readiness = read("lib/fulfillment-readiness.ts");
  assert.match(readiness, /STORE_SALES_ENABLED === "true"/);
  assert.match(readiness, /ORDER_PIPELINE_VALIDATED === "true"/);
  assert.match(read("lib/cj.ts"), /process\.env\.ORDER_PIPELINE_VALIDATED !== "true"/);
  assert.match(readiness, /CJ_API_WALLET_PAYMENT_ENABLED === "true"/);
  assert.match(readiness, /CJ_PAYMENT_FLOW_VALIDATED === "true"/);
  assert.match(read("lib/stripe-event-intake.ts"), /checkout\.session\.async_payment_succeeded/);
  assert.match(read("app/api/webhooks/stripe/route.ts"), /acceptAuthorizedCheckout/);
});

test("sales stay closed when the transactional order pipeline is absent", () => {
  const ts = require("typescript");
  const vm = require("node:vm");
  const source = read("lib/fulfillment-readiness.ts");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(compiled, { module, exports: module.exports });
  const { isStoreFulfillmentReady } = module.exports;
  const previouslySufficient = {
    STORE_SALES_ENABLED: "true",
    CJ_API_WALLET_PAYMENT_ENABLED: "true",
    CJ_PAYMENT_FLOW_VALIDATED: "true",
    CJ_API_STORE_NAME: "SWELTR",
  };
  assert.equal(isStoreFulfillmentReady(previouslySufficient), false);
  assert.equal(isStoreFulfillmentReady({ ...previouslySufficient, ORDER_PIPELINE_VALIDATED: "false" }), false);
  assert.equal(isStoreFulfillmentReady({ ...previouslySufficient, ORDER_PIPELINE_VALIDATED: "true" }), true);
  assert.equal(isStoreFulfillmentReady({ ...previouslySufficient, CJ_API_STORE_NAME: "" }), false);
});

test("CJ API orders are pinned to an explicit store and cannot silently use the account default", () => {
  const cj = read("lib/cj.ts");
  assert.match(cj, /CJ_API_STORE_NAME must name the intended API store/);
  assert.match(cj, /storeName,\s*\.\.\./);
  assert.match(read("lib/fulfillment-readiness.ts"), /isCjApiStoreConfigured\(env\)/);
});

test("legacy direct thermal checkout endpoint stays closed; curated products use the store cart", () => {
  const route = read("app/api/products/thermal-underwear/variants/route.ts");
  assert.match(route, /PRODUCT_NOT_LAUNCH_READY/);
  assert.match(route, /Bientôt disponible · prix à confirmer/);
  assert.match(route, /status: 503/);
  assert.doesNotMatch(route, /getCjAccessToken|supplierPrice|variantSellPrice/);
  const products = read("lib/winter-products.ts");
  assert.match(products, /slug: "sous-vetements-thermiques"[\s\S]*?availability: "existing"[\s\S]*?retailPrice: 39\.99[\s\S]*?purchaseVariants:/);
  assert.match(read("lib/kit-order.ts"), /product\.purchaseVariants\.some\(\(variant\) => variant\.id === selectedVariantId\)/);
});

test("the retired thermal-only checkout request is blocked before contacting Stripe", () => {
  const route = read("app/api/checkout/route.ts");
  const unavailable = route.indexOf('productType === "thermal-underwear"');
  const stripeClient = route.indexOf("const stripe = getStripeClient()");
  assert.notEqual(unavailable, -1, "checkout must explicitly block the planned item");
  assert.ok(stripeClient > unavailable, "the planned item must be blocked before creating a Stripe session");
  assert.match(route, /Bientôt disponible · prix à confirmer/);
});

test("planned product pages display the same unavailable status and hide buying actions", () => {
  const page = read("app/produits/[slug]/page.tsx");
  assert.match(page, /Bientôt disponible · prix à confirmer/);
  assert.match(page, /product\.availability === "existing"/);
  assert.match(page, /Voir les kits disponibles/);
  assert.doesNotMatch(page, /Stripe|supplierPrice/);
});

test("the example configuration keeps thermal product sales disabled", () => {
  assert.match(read(".env.local.example"), /THERMAL_PRODUCT_SALES_ENABLED=false/);
});

test("newly verified product variants are allowlisted for live stock and freight checks", () => {
  const products = read("lib/winter-products.ts");
  const cj = read("lib/cj.ts");
  for (const variantId of [
    "2410100547241619400",
    "2410090540221610200",
    "2410090540221611000",
    "1729442345210359808",
    "1836583268918382602",
    "1836583268918382603",
    "1836583268918382604",
    "1836583268918382605",
    "1836583268918382606",
    "1694170606784225280",
    "1694170606872305664",
    "1694170606926831616",
    "1694170606989746176",
    "1694170607052660736",
    "2412030748231606000",
    "2412030748231606900",
  ]) {
    assert.ok(products.includes(variantId), `catalog should map verified CJ variant ${variantId}`);
    assert.ok(cj.includes(`"${variantId}"`), `checkout should validate CJ variant ${variantId}`);
  }
});

test("thermal socks use the freshly verified CJ variants and accurate local product images", () => {
  const products = read("lib/winter-products.ts");
  const kits = read("lib/data.ts");
  const order = read("lib/kit-order.ts");
  const socks = products.slice(products.indexOf('slug: "chaussettes-thermiques"'), products.indexOf('slug: "chauffe-mains"'));
  assert.match(socks, /retailPrice: 10\.00/);
  assert.match(socks, /2412030748231606000/);
  assert.match(socks, /2412030748231606900/);
  assert.match(socks, /thermal-socks-black\.jpg/);
  assert.match(socks, /thermal-socks-white\.jpg/);
  assert.match(kits, /thermal-socks-black\.jpg/);
  assert.match(order, /trio:[\s\S]*?2412030748231606000/);
});

test("heated scarf only offers verified physical colors and both kits use a stocked scarf variant", () => {
  const products = read("lib/winter-products.ts");
  const kits = read("lib/data.ts");
  const order = read("lib/kit-order.ts");
  const scarf = products.slice(products.indexOf('slug: "echarpe-chauffante"'), products.indexOf('slug: "chaussettes-thermiques"'));
  assert.match(scarf, /retailPrice: 16\.00/);
  assert.match(scarf, /2410090540221611000/);
  assert.match(scarf, /2410090540221610200/);
  assert.match(scarf, /source d’alimentation USB n’est pas incluse/);
  assert.match(scarf, /heated-scarf-black\.jpg/);
  assert.match(scarf, /heated-scarf-gray\.jpg/);
  assert.match(kits, /heatedScarf: "\/images\/catalog\/heated-scarf-black\.jpg"/);
  assert.match(order, /duo:[\s\S]*?2410090540221611000/);
  assert.match(order, /trio:[\s\S]*?2410090540221611000/);
});
