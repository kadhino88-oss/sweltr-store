import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CJ_API_BASE_URL, getCjAccessToken, getEligibleShippingOptions } from "@/lib/cj";

export const runtime = "nodejs";

const CANDIDATES: Record<string, RegExp> = {
  "2410100547241617300": /blanket|quilt|throw/i,
  "1721083907707244544": /blanket|quilt|throw/i,
  "1374599054109052928": /hoodie|wearable blanket/i,
  "1836582311094538240": /slipper/i,
  "1836583268863856640": /slipper/i,
  "2410160822341604500": /hand.?warmer/i,
  "1694170605223944192": /thermal underwear|thermal clothing/i,
};
const DESTINATIONS = new Set(["CH", "FR", "US", "CA", "GB"]);
let lastCjCallAt = 0;

async function paceCjCalls() {
  const delay = Math.max(0, 1_100 - (Date.now() - lastCjCallAt));
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  lastCjCallAt = Date.now();
}

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function authorized(req: NextRequest) {
  const expected = process.env.CJ_DIAGNOSTIC_TOKEN || "";
  const expiresAt = Number(process.env.CJ_DIAGNOSTIC_TOKEN_EXPIRES_AT);
  const supplied = req.headers.get("x-admin-secret") || "";
  if (!expected || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

type CjProduct = Record<string, unknown>;

async function queryProduct(pid: string, token: string): Promise<CjProduct> {
  await paceCjCalls();
  const response = await fetch(`${CJ_API_BASE_URL}/product/productDetail/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "CJ-Access-Token": token },
    body: JSON.stringify({ id: pid }),
    cache: "no-store",
  });
  const body = await response.json() as { result?: boolean; message?: string; code?: number; data?: CjProduct };
  if (!response.ok || !body.result || !body.data || String(body.data.id) !== pid) {
    throw new Error(`CJ produit HTTP ${response.status} (${body.code ?? "sans code"}: ${body.message || "réponse invalide"})`);
  }
  const name = String(body.data.nameen || body.data.nameEn || body.data.productNameEn || "");
  if (!CANDIDATES[pid].test(name)) throw new Error("Le produit CJ ne correspond pas à l'article attendu.");
  return body.data;
}

function summarizeVariants(product: CjProduct) {
  const source = Array.isArray(product.variants) ? product.variants
    : Array.isArray(product.stanProducts) ? product.stanProducts
      : Array.isArray(product.variantList) ? product.variantList : [];
  const inventoryRows = Array.isArray(product.variantInventory) ? product.variantInventory as CjProduct[] : [];
  const inventoryByVid = new Map(inventoryRows.map((row) => [String(row.vid || row.id || ""), row]));
  return source.flatMap((value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return [];
    const row = value as CjProduct;
    const vid = String(row.vid || row.id || row.variantId || "");
    if (!vid) return [];
    const inventory = inventoryByVid.get(vid);
    const entries = Array.isArray(inventory?.inventory) ? inventory.inventory as CjProduct[]
      : Array.isArray(row.inventories) ? row.inventories as CjProduct[] : [];
    const stock = entries.map((entry) => ({
      countryCode: String(entry.countryCode || ""),
      total: Number(entry.totalInventory ?? entry.totalInventoryNum ?? 0) || 0,
      cj: Number(entry.cjInventory ?? entry.cjInventoryNum ?? 0) || 0,
      factory: Number(entry.factoryInventory ?? entry.factoryInventoryNum ?? 0) || 0,
      verifiedWarehouse: entry.verifiedWarehouse ?? null,
    }));
    const directTotal = Number(row.totalInventory ?? 0) || 0;
    return [{
      variantId: vid,
      sku: String(row.variantSku || row.sku || ""),
      label: String(row.variantKeyEn || row.variantkey || row.variantNameEn || row.nameen || row.name || "").slice(0, 180),
      imageUrl: String(row.variantImage || row.img || ""),
      priceUsd: Number(row.variantSellPrice ?? row.sellPrice ?? row.sellprice ?? 0) || 0,
      weightGrams: Number(row.variantWeight ?? row.weight ?? 0) || 0,
      stock: stock.length ? stock : [{ countryCode: "", total: directTotal, cj: 0, factory: directTotal, verifiedWarehouse: null }],
    }];
  }).sort((a, b) => a.priceUsd - b.priceUsd).slice(0, 80);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return reply({ error: "Non autorisé." }, 401);
  if (!process.env.CJ_API_KEY) return reply({ error: "Configuration fournisseur absente." }, 503);

  let body: { productIds?: unknown; variants?: unknown; destinations?: unknown; includeMaterials?: unknown };
  try { body = await req.json(); } catch { return reply({ error: "Requête invalide." }, 400); }

  const productIds = Array.isArray(body.productIds)
    ? body.productIds.filter((pid): pid is string => typeof pid === "string" && Boolean(CANDIDATES[pid]))
    : [];
  const selections = Array.isArray(body.variants) ? body.variants : [];
  const destinations = Array.isArray(body.destinations)
    ? body.destinations.filter((code): code is string => typeof code === "string" && DESTINATIONS.has(code))
    : [];
  if (productIds.length > 1 || selections.length > 1 || destinations.length > 1) {
    return reply({ error: "La requête dépasse la limite de contrôle." }, 400);
  }
  if (!productIds.length && !selections.length) return reply({ error: "Aucun article autorisé fourni." }, 400);

  try {
    const { accessToken } = await getCjAccessToken();
    await paceCjCalls();
    if (productIds.length) {
      const products = [];
      for (const pid of [...new Set(productIds)]) {
        const product = await queryProduct(pid, accessToken);
        let certificationFiles: Array<{ name: string; files: string[] }> | null = null;
        let materialsAccess: string | null = null;
        if (body.includeMaterials === true && pid === "2410160822341604500") {
          const materialUrl = new URL(`${CJ_API_BASE_URL}/product/material/query`);
          materialUrl.searchParams.set("pid", pid);
          await paceCjCalls();
          const materialResponse = await fetch(materialUrl, {
            headers: { "CJ-Access-Token": accessToken },
            cache: "no-store",
          });
          const materialResult = await materialResponse.json() as {
            result?: boolean; code?: number; message?: string;
            data?: Array<{ nameEn?: unknown; nameAbb?: unknown; type?: unknown; files?: Array<{ name?: unknown }> }>;
          };
          if (materialResult.result && Array.isArray(materialResult.data)) {
            certificationFiles = materialResult.data.filter((item) => Number(item.type) === 0).map((item) => ({
              name: String(item.nameEn || item.nameAbb || "Certification"),
              files: Array.isArray(item.files) ? item.files.map((file) => String(file.name || "file")).slice(0, 5) : [],
            }));
          } else {
            materialsAccess = `indisponible (${materialResponse.status}, code ${materialResult.code ?? "inconnu"})`;
          }
        }
        products.push({
          productId: pid,
          name: String(product.nameen || product.nameEn || product.productNameEn || ""),
          sku: String(product.sku || ""),
          priceRangeUsd: String(product.sellprice || product.sellPrice || ""),
          material: String(product.materialen || product.materialEn || "").slice(0, 500),
          properties: String(product.propertyen || product.propertyEn || "").slice(0, 300),
          certifications: certificationFiles ?? (Array.isArray(product.certificationMaterialList) ? product.certificationMaterialList.length : 0),
          ...(materialsAccess ? { materialsAccess } : {}),
          variants: summarizeVariants(product),
        });
      }
      return reply({ products, readOnly: true });
    }

    if (!destinations.length) return reply({ error: "Indique les pays à contrôler." }, 400);
    const audited = [];
    for (const value of selections) {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return reply({ error: "Variante invalide." }, 400);
      const selection = value as Record<string, unknown>;
      const pid = typeof selection.productId === "string" ? selection.productId : "";
      const vid = typeof selection.variantId === "string" ? selection.variantId : "";
      if (!CANDIDATES[pid] || !vid) return reply({ error: "Produit ou variante non autorisé." }, 400);
      const product = await queryProduct(pid, accessToken);
      if (!summarizeVariants(product).some((variant) => variant.variantId === vid)) {
        return reply({ error: "La variante ne correspond pas au produit CJ." }, 409);
      }
      const url = new URL(`${CJ_API_BASE_URL}/product/variant/queryByVid`);
      url.searchParams.set("vid", vid);
      url.searchParams.set("features", "enable_inventory");
      await paceCjCalls();
      const response = await fetch(url, { headers: { "CJ-Access-Token": accessToken }, cache: "no-store" });
      if (!response.ok) throw new Error(`CJ variante HTTP ${response.status}`);
      const variantResult = await response.json() as { result?: boolean; data?: CjProduct };
      const variant = variantResult.data;
      if (!variantResult.result || !variant || String(variant.vid) !== vid || String(variant.pid) !== pid) {
        throw new Error("La variante CJ n'est pas confirmée.");
      }
      const inventories = Array.isArray(variant.inventories) ? variant.inventories as CjProduct[] : [];
      const totalStock = inventories.reduce((sum, entry) => sum + Math.max(0, Number(entry.totalInventory) || 0), 0);
      const shipping = [];
      for (const countryCode of destinations) {
        await paceCjCalls();
        const options = await getEligibleShippingOptions(countryCode, [{ vid, quantity: 1 }]);
        shipping.push({ countryCode, options });
      }
      audited.push({
        productId: pid,
        productName: String(product.nameen || product.nameEn || product.productNameEn || ""),
        variantId: vid,
        sku: String(variant.variantSku || ""),
        label: String(variant.variantKey || variant.variantNameEn || "").slice(0, 180),
        costUsd: Number(variant.variantSellPrice),
        stock: { total: totalStock, byCountry: inventories.map((entry) => ({
          countryCode: String(entry.countryCode || ""),
          total: Number(entry.totalInventory) || 0,
          cj: Number(entry.cjInventory) || 0,
          factory: Number(entry.factoryInventory) || 0,
          verifiedWarehouse: entry.verifiedWarehouse ?? null,
        })) },
        shipping,
      });
    }
    return reply({ variants: audited, readOnly: true });
  } catch (error: unknown) {
    console.error("Audit catalogue CJ échoué :", error instanceof Error ? error.message : "erreur inconnue");
    return reply({ error: "CJ n'a pas pu confirmer les produits pour le moment." }, 502);
  }
}
