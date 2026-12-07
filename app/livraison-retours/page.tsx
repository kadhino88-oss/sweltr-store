import type { Metadata } from "next";
import Link from "next/link";
import { Clock3, PackageCheck, RotateCcw } from "lucide-react";
import ContentPage from "@/components/ContentPage";
import { getSiteUrl } from "@/lib/site";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Livraison, rétractation et retours — SWELTR",
  description:
    "Informations SWELTR sur la préparation des commandes, les délais de livraison, le droit de rétractation et les retours.",
  alternates: { canonical: `${siteUrl}/livraison-retours` },
  openGraph: { title: "Livraison et retours — SWELTR", description: "Consultez les délais, les destinations, la rétractation et les retours avant de commander.", url: `${siteUrl}/livraison-retours`, siteName: "SWELTR", locale: "fr_CH", type: "website" },
};

export default function DeliveryReturnsPage() {
  return (
    <ContentPage
      eyebrow="INFORMATIONS COMMANDE"
      title="Livraison et retours"
      description="Informations sur l’expédition internationale, les délais et les retours avant de commander chez SWELTR."
    >
      <section className="grid gap-5 md:grid-cols-3">
        <article className="rounded-2xl border border-line bg-panel p-6">
          <PackageCheck className="text-gold-deep" size={24} />
          <h2 className="mt-5 font-display text-xl font-semibold text-ink">Préparation</h2>
          <p className="mt-3">
            Après confirmation du paiement, les informations de commande sont transmises pour
            organiser son traitement auprès de notre partenaire logistique.
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-panel p-6">
          <Clock3 className="text-gold-deep" size={24} />
          <h2 className="mt-5 font-display text-xl font-semibold text-ink">Délai estimé</h2>
          <p className="mt-3">
            SWELTR dessert les destinations proposées au panier lorsque le transporteur du produit
            accepte l’adresse. Pour la Suisse et la France, nous retenons un délai estimé maximal de
            10 jours. Pour les autres destinations, un délai plus long peut être proposé jusqu’à
            30 jours lorsque c’est nécessaire. L’estimation exacte est affichée avant le paiement ;
            elle dépend du pays et des conditions logistiques et ne garantit pas une date de réception.
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-panel p-6">
          <RotateCcw className="text-gold-deep" size={24} />
          <h2 className="mt-5 font-display text-xl font-semibold text-ink">Retours</h2>
          <p className="mt-3">
            Les CGV décrivent le droit de rétractation de 14 jours calendaires et la garantie
            commerciale de 30 jours annoncée par SWELTR.
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-6 md:p-8">
        <h2 className="font-display text-2xl font-bold text-ink">Exercer ton droit de rétractation</h2>
        <p className="mt-4">
          Selon les conditions générales de vente, tu disposes de 14 jours calendaires à compter de
          la réception pour exercer ton droit de rétractation. Les frais de retour sont à la charge
          du client, sauf si le produit est défectueux ou non conforme. Consulte les{" "}
          <Link href="/cgv" className="text-gold-deep underline">CGV</Link> pour les modalités
          applicables à ta commande.
        </p>
        <p className="mt-3">
          La garantie commerciale satisfait ou remboursé de 30 jours est également décrite dans
          les CGV. Pour initier une demande ou poser une question, contacte le{" "}
          <Link href="/contact" className="text-gold-deep underline">service client</Link> en
          indiquant ton numéro de commande.
        </p>
      </section>

      <section id="suivi-colis" className="rounded-2xl border border-gold/40 bg-panel2 p-6 md:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-gold-deep">Après expédition</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-ink">Suivre ton colis</h2>
            <p className="mt-3 max-w-2xl">
              Dès que le numéro de suivi t'a été communiqué, ouvre le suivi universel du transporteur
              et colle ce numéro pour consulter les dernières étapes d'acheminement. Le suivi n'est
              disponible qu'une fois le colis enregistré par le transporteur.
            </p>
          </div>
          <a
            href="https://www.17track.net/fr"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-gold-strong px-6 py-3 text-sm font-semibold text-ink transition hover:bg-gold"
          >
            Ouvrir le suivi colis ↗
          </a>
        </div>
        <p className="mt-4 text-sm text-muted">
          Tu n'as pas reçu de numéro de suivi ou le suivi ne bouge plus ?{" "}
          <Link href="/contact" className="text-gold-deep underline">Contacte le service client</Link>
          {" "}avec ton numéro de commande.
        </p>
      </section>

      <p>
        Les prix de la boutique sont affichés en CHF. Les transporteurs, frais et délais varient
        selon la destination et le produit. Les délais applicables à ta commande sont communiqués
        avant sa validation. Pour d'autres questions,
        consulte la <Link href="/faq" className="text-gold-deep underline">FAQ</Link>.
      </p>
    </ContentPage>
  );
}
