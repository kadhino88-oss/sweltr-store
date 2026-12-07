"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Flower2, Leaf, ShieldCheck, Snowflake, Sun } from "lucide-react";
import AddToCartButton from "@/components/AddToCartButton";
import AddProductToCartButton from "@/components/AddProductToCartButton";
import KitCompositionImage from "@/components/KitCompositionImage";
import { PRODUCT_IMAGES, TIERS } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { WINTER_PRODUCTS } from "@/lib/winter-products";

const seasons = [
  { name: "Hiver", detail: "Kits disponibles", icon: Snowflake, active: true },
  { name: "Printemps", detail: "En préparation", icon: Flower2, active: false },
  { name: "Été", detail: "En préparation", icon: Sun, active: false },
  { name: "Automne", detail: "En préparation", icon: Leaf, active: false },
];

export default function WinterShowcase() {
  const reduceMotion = useReducedMotion();
  const featured = TIERS.find((tier) => tier.id === "trio")!;
  const pricedProducts = WINTER_PRODUCTS.filter((product) => product.retailPrice !== undefined);
  const upcomingProducts = pricedProducts.filter((product) => product.availability === "planned");
  const transition = reduceMotion ? { duration: 0 } : { duration: 0.5, ease: "easeOut" as const };

  return (
    <section className="overflow-hidden bg-[#10151D] text-white">
      <div className="mx-auto max-w-[1600px] px-3 pb-4 pt-3 sm:px-5 md:px-8 md:pb-6 md:pt-5">
        <div className="relative isolate overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#10151D] shadow-2xl md:rounded-[2rem]">
          <Image src="/images/sweltr-winter-hero.png" alt="Salon chaleureux face à un paysage de montagne enneigé" fill priority sizes="100vw" className="z-0 object-cover" />
          <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#08111d]/95 via-[#08111d]/75 to-[#08111d]/45 md:bg-gradient-to-r md:from-[#08111d]/95 md:via-[#08111d]/75 md:to-[#08111d]/20" />
          <div className="relative z-20 grid gap-6 px-4 py-5 sm:px-7 sm:py-7 xl:min-h-[470px] xl:grid-cols-[minmax(0,1fr)_410px] xl:items-center xl:gap-8 xl:px-10 xl:py-10">
            <motion.div initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={transition} className="order-last max-w-3xl xl:order-none">
              <p className="inline-flex items-center gap-2 rounded-full border border-amber-200/40 bg-black/40 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[.2em] text-amber-200"><Snowflake size={14}/> Collection hiver</p>
              <p className="mt-5 font-mono text-xs font-bold uppercase tracking-[.2em] text-amber-300 sm:text-sm">Confort en toute saison</p>
              <h1 className="mt-2 max-w-2xl font-display text-3xl font-black leading-[1.05] text-white sm:text-4xl md:text-5xl lg:text-6xl">SWELTR, les essentiels pour l’hiver.</h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-white/90 sm:text-base sm:leading-7">Découvre nos trois kits d’hiver : gants thermiques, écharpe chauffante USB et chaussettes thermiques. Chaque fiche indique clairement les articles inclus et le prix du kit.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/boutique" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:-translate-y-0.5 hover:bg-amber-300">Découvrir les kits <ArrowRight size={17}/></Link>
                <Link href="/produits" className="inline-flex min-h-12 items-center rounded-full border border-white/60 bg-black/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Voir tous les produits</Link>
              </div>
            </motion.div>

            <motion.aside initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...transition, delay: reduceMotion ? 0 : 0.12 }} className="order-first w-full max-w-3xl justify-self-center rounded-2xl border border-white/20 bg-white/95 p-4 text-slate-950 shadow-2xl backdrop-blur-sm sm:p-5 xl:order-none xl:max-w-none">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-amber-800">Kit complet · hiver</p><h2 className="mt-1 font-display text-xl font-black">{featured.name}</h2></div>
                <ShieldCheck size={20} className="mt-1 shrink-0 text-amber-700" aria-label="Contenu du kit détaillé" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[PRODUCT_IMAGES.winterGloves, PRODUCT_IMAGES.heatedScarf, PRODUCT_IMAGES.thermalSocks].map((src, index) => <div key={src} className="relative aspect-square overflow-hidden rounded-xl bg-slate-50">
                  <Image src={src} alt={featured.items[index]} fill sizes="(max-width: 640px) 24vw, 100px" className="object-contain p-1" />
                </div>)}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-600">Gants chauffants · Écharpe chauffante USB · Chaussettes thermiques</p>
              <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-slate-200 pt-3">
                <span className="text-xs font-semibold text-slate-600">Prix du kit complet</span>
                <span className="font-display text-2xl font-black">{formatPrice(featured.price)}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-2">
                <Link href="/produit/kit-grand-froid" className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-900 transition hover:border-amber-500 hover:bg-amber-50">Détails du kit</Link>
                <AddToCartButton tierId={featured.id} compact />
              </div>
              {upcomingProducts.length > 0 && <div className="mt-4 border-t border-slate-200 pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-mono text-[9px] font-bold uppercase tracking-[.14em] text-slate-600 sm:text-[10px]">Autres produits d’hiver</p>
                  <Link href="/produits" className="text-[10px] font-bold text-amber-800 underline underline-offset-2">Tout voir</Link>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2" aria-label="Produits complémentaires de la collection hiver">
                  {upcomingProducts.map((product) => <Link key={product.slug} href={`/produits/${product.slug}`} aria-label={`Découvrir ${product.name}, prix public ${formatPrice(product.retailPrice!)}, sélection en préparation`} className="group min-w-0 rounded-xl border border-slate-200 bg-white p-1.5 transition hover:border-amber-400 hover:bg-amber-50/50 sm:p-2">
                    <span className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-slate-50">
                      <Image src={product.image} alt={product.alt} fill sizes="(max-width: 640px) 30vw, 120px" className={`transition duration-300 group-hover:scale-105 ${product.slug === "plaid-velours-bulle" ? "object-cover object-[center_74%]" : "object-contain p-1"}`} />
                    </span>
                    <span className="mt-1 block truncate text-[9px] font-bold leading-4 text-slate-900 sm:text-[10px]">{product.name}</span>
                    <span className="block truncate text-[9px] text-slate-500">En préparation</span>
                    <span className="block text-[10px] font-black text-slate-950 sm:text-xs">{product.retailPrice !== undefined ? formatPrice(product.retailPrice) : "Bientôt disponible · prix à confirmer"}</span>
                  </Link>)}
                </div>
              </div>}
            </motion.aside>
          </div>
        </div>
      </div>

      <section id="essentiels" className="scroll-mt-20 bg-[#F8F6F0] px-3 py-8 text-slate-950 sm:px-5 md:px-8 md:py-12" aria-labelledby="featured-title">
        <div className="mx-auto max-w-[1540px]">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
            <div><p className="font-mono text-[10px] font-bold uppercase tracking-[.2em] text-amber-800">À découvrir chez SWELTR</p><h2 id="featured-title" className="mt-2 font-display text-2xl font-black sm:text-3xl">Nos kits et essentiels d’hiver</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Choisis un kit ou découvre les accessoires à l’unité, avec leur prix affiché.</p></div>
            <Link href="/produits" className="inline-flex items-center gap-2 text-sm font-bold text-amber-900 transition hover:gap-3">Voir tout le catalogue <ArrowRight size={16}/></Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
            {TIERS.map((tier) => <article key={tier.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg">
              <Link href={`/produit/${tier.slug}`} className="relative block aspect-square bg-white" aria-label={`Découvrir ${tier.name}`}><KitCompositionImage tier={tier} className="h-full w-full"/><span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-slate-950">Kit hiver</span></Link>
              <div className="flex flex-1 flex-col p-3 sm:p-4"><h3 className="font-display text-sm font-black leading-tight sm:text-base">{tier.name}</h3><p className="mt-1 line-clamp-2 text-[11px] leading-4 text-slate-600">{tier.tagline}</p><p className="mt-auto pt-3 text-lg font-black">{formatPrice(tier.price)}</p><Link href={`/produit/${tier.slug}`} className="mt-2 inline-flex min-h-10 items-center justify-center rounded-full bg-amber-400 px-3 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300">Voir le kit</Link></div>
            </article>)}
            {pricedProducts.map((product) => <article key={product.slug} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg">
              <Link href={`/produits/${product.slug}`} className="relative block aspect-square bg-white" aria-label={`Découvrir ${product.name}`}><Image src={product.image} alt={product.alt} fill sizes="(max-width: 640px) 45vw, (max-width: 1200px) 30vw, 16vw" className="object-contain p-3"/><span className="absolute left-2 top-2 rounded-full bg-slate-950/80 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-white">Hiver</span></Link>
              <div className="flex flex-1 flex-col p-3 sm:p-4"><h3 className="font-display text-sm font-black leading-tight sm:text-base">{product.name}</h3><p className="mt-1 line-clamp-2 text-[11px] leading-4 text-slate-600">{product.short}</p><p className="mt-auto pt-3 text-lg font-black">{formatPrice(product.retailPrice!)}</p>{product.availability === "existing" ? <div className="mt-2"><AddProductToCartButton productSlug={product.slug}/></div> : <Link href={`/produits/${product.slug}`} className="mt-2 inline-flex min-h-10 items-center justify-center rounded-full border border-slate-300 px-3 text-[11px] font-bold transition hover:border-amber-500 hover:bg-amber-50">Découvrir le produit</Link>}</div>
            </article>)}
          </div>
        </div>
      </section>

      <div className="border-y border-white/10 bg-black/20 px-3 py-4 sm:px-5 md:px-8">
        <div className="mx-auto grid max-w-[1540px] grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {[
            { title: "Trois kits", text: "Des contenus distincts à comparer." },
            { title: "Prix visibles", text: "36,99 · 52,99 · 62,99 CHF." },
            { title: "Fiches détaillées", text: "Articles inclus et consignes." },
            { title: "Sélection honnête", text: "Les nouveautés restent en préparation." },
          ].map(({ title, text }) => <div key={title} className="rounded-xl border border-white/10 bg-white/[.04] px-3 py-3 sm:px-4">
            <strong className="block text-xs font-bold text-white sm:text-sm">{title}</strong><span className="mt-1 block text-[10px] leading-4 text-white/65 sm:text-xs">{text}</span>
          </div>)}
        </div>
      </div>

      <div id="saisons" className="scroll-mt-20 px-3 py-4 sm:px-5 md:px-8 md:py-6">
        <div className="mx-auto grid max-w-[1540px] grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {seasons.map(({ name, detail, icon: Icon, active }) => active ? (
            <Link key={name} href="/boutique" className="group flex min-h-[94px] items-center gap-3 rounded-2xl border border-sky-300/60 bg-gradient-to-br from-sky-950 via-slate-900 to-slate-950 p-3 transition hover:-translate-y-0.5 hover:border-amber-300 sm:min-h-[110px] sm:px-5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/50 text-sky-100"><Icon size={25}/></span>
              <span><strong className="block text-base font-black uppercase tracking-wide sm:text-lg">{name}</strong><span className="mt-1 block text-[10px] text-white/70 sm:text-xs">{detail}</span></span><ArrowRight size={16} className="ml-auto shrink-0 text-amber-300 transition group-hover:translate-x-1"/>
            </Link>
          ) : (
            <div key={name} aria-label={`${name} : collection en préparation`} className="flex min-h-[94px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-3 text-white/55 sm:min-h-[110px] sm:px-5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15"><Icon size={23}/></span>
              <span><strong className="block text-base font-black uppercase tracking-wide sm:text-lg">{name}</strong><span className="mt-1 block text-[10px] text-white/50 sm:text-xs">En préparation</span></span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
