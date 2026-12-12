import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import Footer from "@/components/Footer";
import SiteHeader from "@/components/SiteHeader";
import AddProductToCartButton from "@/components/AddProductToCartButton";
import { TIERS } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { getSiteUrl } from "@/lib/site";
import { getWinterProduct, WINTER_PRODUCTS } from "@/lib/winter-products";

const siteUrl = getSiteUrl();

const productGuides: Record<string, { forWho: string; reason: string; use: string; caution: string }> = {
  "plaid-velours-bulle": {
    forWho: "Pour aménager un coin lecture, regarder un film au chaud ou offrir une pause douce à la maison.",
    reason: "Son relief à bulles apporte une texture douce et du caractère au canapé. Le modèle SWELTR proposé ici est blanc lait, au format 100 × 150 cm, à 49,99 CHF.",
    use: "Déplie la couverture sur un canapé ou un lit, puis suis l’étiquette fournie pour le lavage et le séchage.",
    caution: "La composition et les consignes d’entretien dépendent de la variante finale ; vérifie l’étiquette avant le premier lavage.",
  },
  "pyjama-plaid": {
    forWho: "Pour celles et ceux qui aiment prolonger les soirées à la maison dans une tenue ample et décontractée.",
    reason: "Une pièce cocooning facile à enfiler pour lire, regarder un film ou télétravailler au calme. Le modèle vert armée à taille unique est proposé à 44,99 CHF.",
    use: "Porte-le par-dessus une tenue adaptée à la température de la pièce et suis l’étiquette du vêtement pour l’entretien.",
    caution: "Les mesures peuvent varier légèrement d’un article à l’autre. Compare-les avec celles d’un sweat que tu portes confortablement ; les couleurs peuvent aussi légèrement varier selon l’écran.",
  },
  "bottes-plaid": {
    forWho: "Pour compléter les moments cocooning à la maison avec une paire de chaussons fantaisie.",
    reason: "Le motif vache brun et blanc apporte un détail ludique à une tenue détente. La paire est proposée à 29,99 CHF dans cinq pointures fournisseur.",
    use: "À porter en intérieur. Sélectionne une pointure avant l’ajout au panier et compare l’indication 36–37, 38–39, 40–41, 42–43 ou 44–45 à ta pointure habituelle.",
    caution: "Les pointures sont celles indiquées pour la variante fournisseur. Si tu hésites entre deux tailles, vérifie les mesures de tes chaussons actuels avant de choisir.",
  },
  "chauffe-mains": {
    forWho: "Pour emporter une source de chaleur compacte lors des sorties par temps froid.",
    reason: "Le modèle sélectionné associe une housse douce, une recharge USB-C et trois réglages indiqués sur sa fiche fabricant. Son format permet de le garder à portée de main dans un sac.",
    use: "Recharge l’appareil par USB-C, puis sélectionne le réglage souhaité selon la notice fournie avec le produit. Le colis contient un chauffe-mains.",
    caution: "Évite le contact prolongé avec la peau, particulièrement au réglage le plus chaud. Ne l’utilise pas pendant la charge ou s’il est endommagé ; respecte la notice fabricant. Le transport dépend du pays : si aucun mode admissible ne s’affiche au panier, cette destination n’est pas desservie pour cet article.",
  },
  "sous-vetements-thermiques": {
    forWho: "Pour celles et ceux qui souhaitent étudier une couche supplémentaire sous leur tenue d’hiver.",
    reason: "Le haut à manches longues et le pantalon assorti composent une tenue coordonnée pour la maison ou sous une tenue d’hiver. Le modèle noir à col rond est proposé à 39,99 CHF.",
    use: "Choisis la taille L, XL, 2XL, 3XL ou 4XL affichée sur la fiche, puis respecte les instructions d’entretien inscrites sur l’étiquette du vêtement.",
    caution: "Aucun tableau de mesures détaillé n’est fourni pour cette sélection. Compare les tailles fournisseur à un ensemble que tu portes déjà avant de commander.",
  },
  "gants-thermiques-hiver": {
    forWho: "Pour les trajets, les promenades et les journées fraîches où une paire de gants pratique complète ta tenue d’hiver.",
    reason: "Tu peux les choisir seuls à 36,99 CHF ou retrouver le coloris beige dans les trois kits SWELTR. La fiche précise les coloris, la matière, les dimensions et le contenu avant l’achat.",
    use: "Enfile la paire en choisissant le coloris souhaité. Vérifie que la taille unique convient à ta main et suis les indications d’entretien de l’étiquette du produit.",
    caution: "La taille est unique : compare les dimensions indiquées (environ 23,5 × 9,5 × 3 cm) avec tes besoins avant de commander. La matière principale indiquée est la fibre acrylique.",
  },
  "echarpe-chauffante": {
    forWho: "Pour les personnes qui souhaitent ajouter un accessoire pour le cou à leur équipement d’hiver.",
    reason: "Choisis l’écharpe seule ou associe-la aux gants dans un kit d’hiver.",
    use: "Suis la notice du modèle fourni pour l’alimentation et l’utilisation. Débranche l’accessoire avant de le nettoyer et respecte les instructions d’entretien.",
    caution: "Consulte la notice avant utilisation et nettoyage. N’utilise pas l’article si le câble ou le boîtier est visiblement endommagé.",
  },
  "chaussettes-thermiques": {
    forWho: "Pour compléter une tenue d’hiver avec un accessoire dédié au confort des pieds.",
    reason: "Choisis les chaussettes seules ou retrouve-les dans le Kit Grand Froid avec les gants et l’écharpe.",
    use: "Respecte les consignes d’entretien inscrites sur l’étiquette du produit livré.",
    caution: "Vérifie l’étiquette d’entretien et choisis des chaussures adaptées à ton confort.",
  },
};

export function generateStaticParams() {
  return [...WINTER_PRODUCTS.map((product) => ({ slug: product.slug })), { slug: "gants-chauffants" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = getWinterProduct(slug === "gants-chauffants" ? "gants-thermiques-hiver" : slug);
  if (!product) return {};
  const title = `${product.name}${product.retailPrice !== undefined ? ` à ${formatPrice(product.retailPrice)}` : ""} | SWELTR`;
  const description = product.availability === "existing"
    ? `${product.short} Découvrez les kits SWELTR qui le contiennent, leurs tarifs et les conseils d’utilisation.`
    : `${product.name} chez SWELTR : ${product.short} ${product.retailPrice !== undefined ? `Prix public ${formatPrice(product.retailPrice)}.` : "Produit en préparation, prix à confirmer."} Consultez les détails et les informations avant sa mise en vente.`;
  const canonical = `${siteUrl}/produits/${product.slug}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, siteName: "SWELTR", locale: "fr_CH", type: "website", images: [{ url: product.image, alt: product.alt }] },
    twitter: { card: "summary_large_image", title, description, images: [product.image] },
  };
}

export default async function WinterProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "gants-chauffants") permanentRedirect("/produits/gants-thermiques-hiver");
  const product = getWinterProduct(slug);
  if (!product) notFound();

  const isAvailable = product.availability === "existing";
  const guide = productGuides[product.slug];
  const relatedTiers = product.slug === "gants-thermiques-hiver"
    ? TIERS
    : product.slug === "echarpe-chauffante"
      ? TIERS.filter((tier) => tier.id === "duo" || tier.id === "trio")
      : product.slug === "chaussettes-thermiques"
        ? TIERS.filter((tier) => tier.id === "trio")
        : [];
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images?.length ? product.images : [product.image],
    category: product.category,
    url: `${siteUrl}/produits/${product.slug}`,
    brand: { "@type": "Brand", name: "SWELTR" },
    ...(isAvailable && product.retailPrice !== undefined ? { offers: { "@type": "Offer", url: `${siteUrl}/produits/${product.slug}`, priceCurrency: "CHF", price: product.retailPrice.toFixed(2), availability: "https://schema.org/InStock" } } : {}),
  };

  return (
    <main className="min-h-screen bg-[#F8F6F0] text-slate-950">
      <SiteHeader />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd).replace(/</g, "\\u003c") }} />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/produits" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-slate-950"><ArrowLeft size={16}/> Retour au catalogue</Link><Link href="/boutique" className="text-sm font-semibold text-amber-800 hover:text-slate-950">Comparer les kits →</Link></div>

        <section className="mt-5 grid overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm lg:grid-cols-2">
          <div className="bg-slate-100 p-3 sm:p-5">
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-white"><Image src={product.image} alt={product.alt} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className={product.slug === "plaid-velours-bulle" ? "object-cover object-[center_74%]" : "object-contain p-4"}/><span className="absolute bottom-4 left-4 rounded-full border border-white/50 bg-slate-950/75 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-white">{product.category}</span></div>
            {(product.images?.length ?? 0) > 1 && <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label="Photos du produit">{product.images?.slice(0, 8).map((image, index) => <div key={image} className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-white"><Image src={image} alt={`${product.name} — photo ${index + 1}`} fill sizes="(max-width: 640px) 22vw, 100px" className="object-contain p-1"/></div>)}</div>}
          </div>

          <div className="flex flex-col justify-center p-6 sm:p-8 md:p-12">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[.22em] text-amber-700 sm:text-xs">SWELTR · Collection hiver</p>
            <h1 className="mt-3 font-display text-3xl font-black leading-tight sm:text-4xl md:text-5xl">{product.name}</h1>
            <p className="mt-4 text-base leading-7 text-slate-700">{product.short}</p>
            {product.retailPrice !== undefined && <p className="mt-4 text-3xl font-black">{formatPrice(product.retailPrice)} <span className="text-sm font-medium text-slate-500">prix public SWELTR</span></p>}
            <p className="mt-3 text-sm leading-7 text-slate-600">{product.description}</p>

            <ul className="mt-5 space-y-2" aria-label="Les points forts du produit">
              {product.highlights.map((highlight) => <li key={highlight} className="flex items-start gap-2 text-sm leading-6 text-slate-700"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-amber-700"/><span>{highlight}</span></li>)}
            </ul>

            {isAvailable && <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="inline-flex items-center gap-2 text-sm font-bold"><CheckCircle2 size={17} className="text-emerald-700"/>Disponible à l’unité{relatedTiers.length ? " et dans les kits associés" : ""}</p>
              <p className="mt-1 text-xs leading-5 text-slate-600">Le prix affiché correspond à l’article seul. Les variantes proposées sont précisées avant l’ajout au panier.</p>
            </div>}

            {isAvailable && <div className="mt-6"><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Kits qui contiennent cet article</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{relatedTiers.map((tier) => <Link key={tier.id} href={`/produit/${tier.slug}`} className="rounded-xl border border-slate-200 bg-white p-3 transition hover:border-amber-400 hover:bg-amber-50"><span className="block text-sm font-bold">{tier.name}</span><span className="mt-1 block text-lg font-black">{formatPrice(tier.price)}</span><span className="mt-1 block text-[11px] leading-4 text-slate-600">{tier.items.join(" · ")}</span></Link>)}</div></div>}

            {isAvailable
              ? <div className="mt-6 grid gap-3">
                  {product.retailPrice !== undefined && <AddProductToCartButton productSlug={product.slug} />}
                  {relatedTiers.length > 0 && <Link href={relatedTiers.length === 1 ? `/produit/${relatedTiers[0].slug}` : "/boutique"} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-slate-300 px-6 py-3 text-sm font-bold text-slate-950 transition hover:border-amber-400 hover:bg-amber-50">Comparer les kits avec cet article <ArrowRight size={16}/></Link>}
                </div>
              : <Link href="/boutique" className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800">Voir les kits disponibles <ArrowRight size={16}/></Link>}
          </div>
        </section>

        <section className="mt-8 grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8"><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-amber-700">L’usage au quotidien</p><h2 className="mt-2 text-2xl font-black">Comment l’utiliser ?</h2><p className="mt-3 text-sm leading-7 text-slate-600">{guide?.use || "Suis les consignes d’utilisation et d’entretien indiquées sur le produit."}</p></article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8"><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-amber-700">Pourquoi ce choix ?</p><h2 className="mt-2 text-2xl font-black">Un achat facile à comparer</h2><p className="mt-3 text-sm leading-7 text-slate-600">{guide?.forWho || "Une référence envisagée pour compléter la sélection d’hiver SWELTR. Consulte cette fiche pour suivre son état de préparation."}</p><p className="mt-3 text-sm leading-7 text-slate-600">{guide?.reason || "Le produit reste en préparation. Nous confirmerons les caractéristiques, le contenu, le prix et la disponibilité avant de le proposer à l’achat."}</p></article>
        </section>

        {isAvailable && product.variants?.length ? <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 md:p-8" aria-label="Détails du produit"><h2 className="text-2xl font-black">Détails du produit</h2><ul className="mt-4 space-y-2 text-sm leading-6 text-slate-700">{product.variants.map((variant) => <li key={variant} className="flex gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-amber-700"/>{variant}</li>)}</ul></section> : null}

        <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-6 md:p-8"><h2 className="text-xl font-black">Précautions et informations à vérifier</h2><p className="mt-3 text-sm leading-7 text-slate-700">{guide?.caution || "Les précautions, le mode d’emploi et l’entretien seront ajoutés après validation du produit retenu et des documents du fabricant."}</p></section>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8" aria-labelledby="product-faq-title"><p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-amber-700">Questions fréquentes</p><h2 id="product-faq-title" className="mt-2 text-2xl font-black">Ce qu’il faut savoir avant de choisir</h2><div className="mt-4 divide-y divide-slate-200">
          <details className="group py-4"><summary className="cursor-pointer list-none font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">Peut-on commander cet article seul ?<span className="float-right text-amber-700" aria-hidden="true">＋</span></summary><p className="mt-3 text-sm leading-7 text-slate-600">{isAvailable && product.retailPrice !== undefined ? `Oui. ${product.name} est proposé seul à ${formatPrice(product.retailPrice)}.${relatedTiers.length ? " Tu peux aussi le retrouver dans les kits associés." : ""}` : "Cet article est présenté dans la sélection SWELTR. Consulte le catalogue pour découvrir les produits actuellement proposés."}</p></details>
          <details className="group py-4"><summary className="cursor-pointer list-none font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">Quel est son prix ?<span className="float-right text-amber-700" aria-hidden="true">＋</span></summary><p className="mt-3 text-sm leading-7 text-slate-600">{isAvailable && product.retailPrice !== undefined ? `${product.name} coûte ${formatPrice(product.retailPrice)} à l’unité. Les kits associés ont leurs propres prix et leur composition est détaillée sur chaque fiche.` : product.retailPrice !== undefined ? `Le prix public SWELTR est ${formatPrice(product.retailPrice)}. La commande sera ouverte après vérification finale des variantes et de l’expédition.` : "Bientôt disponible · prix à confirmer. Le tarif sera publié après validation de la référence et des coûts de livraison."}</p></details>
          <details className="group py-4"><summary className="cursor-pointer list-none font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">Pourquoi acheter chez SWELTR ?<span className="float-right text-amber-700" aria-hidden="true">＋</span></summary><p className="mt-3 text-sm leading-7 text-slate-600">Tu peux comparer le contenu exact des kits, voir leur prix complet avant de choisir et consulter les consignes disponibles. Les nouveautés qui ne sont pas encore validées restent clairement indiquées comme en préparation.</p></details>
        </div></section>
      </div>
      <Footer />
    </main>
  );
}
