"use client";

import { useEffect, useState } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { WINTER_PRODUCTS } from "@/lib/winter-products";

export default function AddProductToCartButton({ productSlug, label = "Ajouter seul au panier" }: { productSlug: string; label?: string }) {
  const { addProductItem } = useCart();
  const product = WINTER_PRODUCTS.find((item) => item.slug === productSlug);
  const options = product?.purchaseVariants ?? [];
  const [selectedVariantId, setSelectedVariantId] = useState(options[0]?.id ?? "");
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setSelectedVariantId(options[0]?.id ?? "");
    setAdded(false);
  }, [productSlug]);

  function handleAdd() {
    addProductItem(productSlug, 1, selectedVariantId || undefined);
    setAdded(true);
  }

  return (
    <div className="grid gap-2">
      {options.length > 1 && <label className="grid gap-1 text-xs font-semibold text-slate-700">
        {product?.variantLabel ?? "Option"}
        <select aria-label={`Coloris ${product?.name ?? "du produit"}`} value={selectedVariantId} onChange={(event) => { setSelectedVariantId(event.target.value); setAdded(false); }} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-200">
          {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>}
      <button type="button" onClick={handleAdd} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-center text-xs font-bold text-slate-950 transition hover:-translate-y-0.5 hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
        {added ? <Check size={16} aria-hidden="true"/> : <ShoppingCart size={16} aria-hidden="true"/>}
        {added ? "Ajouté au panier" : label}
      </button>
      <span className="sr-only" role="status" aria-live="polite">{added ? "Article ajouté au panier." : ""}</span>
    </div>
  );
}
