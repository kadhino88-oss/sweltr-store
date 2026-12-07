import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/react";
import { CartProvider } from "@/components/CartProvider";
import { getSiteUrl } from "@/lib/site";
import "./globals.css";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: ["/favicon.svg"],
  },
  title: "SWELTR — Kits d’hiver et accessoires de confort",
  description: "Choisissez vos accessoires d’hiver SWELTR : gants thermiques, écharpe chauffante USB et chaussettes thermiques. Comparez les produits seuls et les kits, avec le contenu et les prix affichés.",
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "SWELTR — Kits et accessoires pour l’hiver",
    description: "Découvrez les produits d’hiver SWELTR, disponibles seuls ou en kits.",
    type: "website",
    url: siteUrl,
    siteName: "SWELTR",
    locale: "fr",
    images: [{ url: "/images/sweltr-winter-hero.png", width: 1536, height: 1024, alt: "Ambiance hivernale chaleureuse SWELTR" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SWELTR — Kits d’hiver et accessoires de confort",
    description: "Découvrez les kits d’hiver SWELTR, leurs articles inclus et leurs prix en CHF.",
    images: ["/images/sweltr-winter-hero.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <body
        className="font-body bg-ivory text-ink antialiased"
        style={{
          ["--font-display" as string]: "Arial, Helvetica, sans-serif",
          ["--font-body" as string]: "Arial, Helvetica, sans-serif",
          ["--font-mono" as string]: "ui-monospace, SFMono-Regular, monospace",
          ["--font-serif" as string]: "Georgia, 'Times New Roman', serif",
        } as React.CSSProperties}
      >
        <CartProvider>
          {children}
          <Analytics />
        </CartProvider>
      </body>
    </html>
  );
}
