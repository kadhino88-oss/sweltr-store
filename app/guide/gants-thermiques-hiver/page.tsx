import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { getSiteUrl } from "@/lib/site";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Gants thermiques d’hiver : taille et coloris | SWELTR",
  description: "Découvre les gants thermiques d’hiver SWELTR : matière, taille unique, coloris disponibles, prix à l’unité et contenu des trois kits.",
  alternates: { canonical: `${siteUrl}/guide/gants-thermiques-hiver` },
  openGraph: { title: "Bien choisir ses gants thermiques d’hiver | SWELTR", description: "Repères de taille, coloris et prix pour les gants d’hiver SWELTR, seuls ou en kit.", url: `${siteUrl}/guide/gants-thermiques-hiver`, siteName: "SWELTR", locale: "fr_CH", type: "article" },
};

export default function GuideGantsThermiquesHiver() {
  return (
    <LegalPage title="Bien choisir ses gants thermiques d’hiver" updated="Décembre 2026">
      <section><h2>Une paire à doigts pour les sorties d’hiver</h2><p>Ces gants sont conçus pour accompagner les trajets et les sorties par temps frais. La fiche du modèle indique une matière principale en fibre acrylique et une fonction de maintien au chaud. Ce modèle est thermique, mais il n’est pas électrique et ne comporte pas de batterie.</p></section>
      <section><h2>Vérifie les mesures avant de choisir</h2><p>La taille proposée est unique. Les mesures indicatives de la paire sont d’environ 23,5 × 9,5 × 3 cm. Compare-les à tes besoins avant d’acheter. Le modèle existe en beige, noir, brun, gris et rose ; le coloris se choisit sur la fiche produit.</p></section>
      <section><h2>Choisis l’article seul ou un kit</h2><p>La paire seule coûte 36,99 CHF. Si tu veux aussi un accessoire pour le cou, le <Link href="/produit/duo">Duo Chaleur Totale</Link> comprend les gants beige et une écharpe chauffante USB pour 52,99 CHF. Le <Link href="/produit/kit-grand-froid">Kit Grand Froid</Link> ajoute des chaussettes thermiques pour 62,99 CHF. Le <Link href="/produit/solo">Solo Chaleur Mains</Link> contient une paire beige à 36,99 CHF.</p></section>
      <section><h2>Port et entretien</h2><p>Choisis un coloris, enfile les gants et vérifie que la taille unique te convient. Pour le lavage et l’entretien, suis l’étiquette du produit livré. La fiche ne promet ni autonomie électrique, ni température réglable, ni performance d’étanchéité.</p></section>
      <section><h2>Questions fréquentes</h2><p><strong>Les gants sont-ils chauffants électriquement ?</strong> Non. Ce sont des gants thermiques d’hiver sans alimentation ni batterie.</p><p><strong>Quelles couleurs puis-je choisir ?</strong> Beige, noir, brun, gris ou rose, selon les variantes affichées sur la fiche produit.</p><p><strong>Peut-on les acheter seuls ?</strong> Oui, au prix public de 36,99 CHF. Les trois kits SWELTR ont des prix et des contenus distincts détaillés dans leurs fiches.</p><p><strong>Quelle taille choisir ?</strong> Le modèle est en taille unique ; vérifie les mesures indiquées sur la fiche avant de commander.</p></section>
      <section><h2>Voir les produits et les kits</h2><p>Découvre la <Link href="/produits/gants-thermiques-hiver">fiche des gants thermiques SWELTR</Link>, les <Link href="/boutique">kits d’hiver</Link> ou nos autres <Link href="/guides">guides et conseils</Link>.</p></section>
    </LegalPage>
  );
}
