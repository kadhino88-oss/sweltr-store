import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Footer from "@/components/Footer";
import SiteHeader from "@/components/SiteHeader";
import ProductCard from "@/components/ProductCard";
import AddProductToCartButton from "@/components/AddProductToCartButton";
import { TIERS } from "@/lib/data";
import { WINTER_PRODUCTS } from "@/lib/winter-products";
import { formatPrice } from "@/lib/format";
import { getSiteUrl } from "@/lib/site";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Boutique — Kits et produits d’hiver | SWELTR",
  description:
    "Retrouve les trois kits SWELTR et les produits d’hiver disponibles à l’unité. Consulte les photos, les coloris, les détails et les prix en CHF.",
  alternates: { canonical: `${siteUrl}/boutique` },
  openGraph: { title: "Boutique SWELTR — Kits et produits d’hiver", description: "Compare les kits et les produits d’hiver SWELTR, leurs détails et leurs prix.", url: `${siteUrl}/boutique`, siteName: "SWELTR", locale: "fr_CH", type: "website" },
};

export default function BoutiquePage() {
  const availableProducts = WINTER_PRODUCTS.filter((product) => product.availability === "existing");
  return (
    <main className="min-h-screen bg-[#F8F6F0] text-slate-950">
      <SiteHeader />
      <header className="bg-[#10151D] px-4 py-9 text-white sm:px-6 md:px-10 md:py-14">
        <div className="mx-auto max-w-7xl">
          <p className="font-mono text-xs font-bold uppercase tracking-[.22em] text-amber-300">Boutique SWELTR · Collection hiver</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-black leading-tight sm:text-4xl md:text-5xl">Les produits d’hiver, seuls ou en kit.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-white/75 sm:text-base sm:leading-7">Compare les trois kits et choisis aussi les accessoires individuellement. Les coloris, le contenu et les prix sont affichés sur les fiches.</p>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 md:px-10 md:py-12">
        <section aria-labelledby="winter-kits-title">
          <div className="mb-6"><p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-amber-700">Prix confirmés · en CHF</p><h2 id="winter-kits-title" className="mt-2 font-display text-2xl font-black sm:text-3xl">Les kits d’hiver SWELTR</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Chaque fiche présente les articles inclus et le prix complet du kit.</p></div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">{TIERS.map((tier) => <ProductCard key={tier.id} tier={tier} />)}</div>
        </section>
        <section aria-labelledby="winter-products-title">
          <div className="mb-6"><p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-amber-700">À l’unité</p><h2 id="winter-products-title" className="mt-2 font-display text-2xl font-black sm:text-3xl">Choisis seulement les articles qu’il te faut</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Chaque accessoire a sa propre fiche, son prix et ses variantes disponibles.</p></div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {availableProducts.map((product) => <article key={product.slug} className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
              <Link href={`/produits/${product.slug}`} className="block"><div className="relative aspect-[4/3] bg-white"><Image src={product.image} alt={product.alt} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-contain p-5"/></div></Link>
              <div className="flex flex-1 flex-col p-5"><p className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-700">{product.category}</p><h3 className="mt-2 text-xl font-bold">{product.name}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{product.short}</p><p className="mt-auto pt-4 text-2xl font-black">{product.retailPrice !== undefined ? formatPrice(product.retailPrice) : "Bientôt disponible · prix à confirmer"}</p><div className="mt-3 grid gap-2"><AddProductToCartButton productSlug={product.slug}/><Link href={`/produits/${product.slug}`} className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-300 px-4 text-sm font-semibold transition hover:border-amber-500 hover:bg-amber-50">Détails du produit <ArrowRight size={15}/></Link></div></div>
            </article>)}
          </div>
        </section>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 md:px-7">
          <p className="font-display text-lg font-semibold">Besoin d’un conseil ou envie de voir le catalogue complet ?</p>
          <div className="flex flex-wrap gap-3"><Link href="/produits" className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold">Tous les produits</Link><Link href="/faq" className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold">FAQ</Link><Link href="/contact" className="rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold">Nous contacter</Link></div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
