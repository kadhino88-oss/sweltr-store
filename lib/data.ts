export type Tier = {
  id: string;
  /** Public, SEO-friendly URL slug. Keep id stable for carts and supplier orders. */
  slug: string;
  name: string;
  tagline: string;
  price: number;
  items: string[];
  images: string[];
  /** Product label for each corresponding image in the product gallery. */
  imageLabels: string[];
  // Une seule vignette par article, pour les petites cartes de la page d'accueil
  cardImages: string[];
  description: string;
};

// Visuels de la collection hiver SWELTR.
export const PRODUCT_IMAGES = {
  winterGloves: "/images/catalog/winter-gloves-colors.webp",
  heatedScarf: "/images/catalog/product-8a5d97402aa6.jpg",
  thermalSocks: "/images/catalog/product-01829a433b99.jpg",
};

// Galerie des gants thermiques d’hiver.
export const WINTER_GLOVES_GALLERY = [
  "/images/catalog/winter-gloves-colors.webp",
  "/images/catalog/winter-gloves-pair.webp",
  "/images/catalog/winter-gloves-worn.webp",
];

// Galerie de l’écharpe chauffante.
export const HEATED_SCARF_GALLERY = [
  "/images/catalog/product-8a5d97402aa6.jpg",
  "/images/catalog/product-9a661085539e.jpg",
  "/images/catalog/product-209fb4e6eadb.jpg",
  "/images/catalog/product-9636159893f8.jpg",
  "/images/catalog/product-9b20be5c7876.jpg",
  "/images/catalog/product-45ce274ff496.jpg",
];

// Galerie des chaussettes thermiques.
export const THERMAL_SOCKS_GALLERY = [
  "/images/catalog/product-b939c723d765.jpg",
  "/images/catalog/product-6658f6545325.jpg",
  "/images/catalog/product-990070a85694.jpg",
  "/images/catalog/product-0819606a11a9.jpg",
  "/images/catalog/product-01829a433b99.jpg",
];

export const TIERS: Tier[] = [
  {
    id: "solo",
    slug: "solo-chaleur-mains",
    name: "Solo Chaleur Mains",
    tagline: "1 paire de gants thermiques · coloris beige",
    price: 36.99,
    items: ["1× Gants thermiques d’hiver SWELTR · beige"],
    images: WINTER_GLOVES_GALLERY,
    imageLabels: ["Gants thermiques d’hiver", "Gants thermiques d’hiver", "Gants thermiques d’hiver"],
    cardImages: [PRODUCT_IMAGES.winterGloves],
    description:
      "Tu veux un accessoire d’hiver centré sur les mains ? Le Solo comprend une paire de gants thermiques en coloris beige, à taille unique. Le contenu et le prix complet sont visibles avant l’ajout au panier.",
  },
  {
    id: "duo",
    slug: "duo-chaleur-totale",
    name: "Duo Chaleur Totale",
    tagline: "Gants thermiques beige + écharpe chauffante USB",
    price: 52.99,
    items: ["1× Gants thermiques d’hiver SWELTR · beige", "1× Écharpe chauffante USB"],
    images: [...WINTER_GLOVES_GALLERY, ...HEATED_SCARF_GALLERY.slice(0, 3)],
    imageLabels: [
      "Gants thermiques d’hiver", "Gants thermiques d’hiver", "Gants thermiques d’hiver",
      "Écharpe chauffante USB", "Écharpe chauffante USB", "Écharpe chauffante USB",
    ],
    cardImages: [PRODUCT_IMAGES.winterGloves, PRODUCT_IMAGES.heatedScarf],
    description:
      "Choisis le Duo pour réunir une paire de gants thermiques d’hiver beige et une écharpe chauffante USB. Le contenu et le prix total du kit sont affichés avant l’ajout au panier.",
  },
  {
    id: "trio",
    slug: "kit-grand-froid",
    name: "Kit Grand Froid",
    tagline: "Gants thermiques beige + écharpe chauffante USB + chaussettes thermiques",
    price: 62.99,
    items: [
      "1× Gants thermiques d’hiver SWELTR · beige",
      "1× Écharpe chauffante USB",
      "1× Chaussettes thermiques",
    ],
    images: [
      ...WINTER_GLOVES_GALLERY.slice(0, 2),
      ...HEATED_SCARF_GALLERY.slice(0, 2),
      ...THERMAL_SOCKS_GALLERY.slice(0, 2),
    ],
    imageLabels: [
      "Gants thermiques d’hiver", "Gants thermiques d’hiver",
      "Écharpe chauffante USB", "Écharpe chauffante USB",
      "Chaussettes thermiques", "Chaussettes thermiques",
    ],
    cardImages: [PRODUCT_IMAGES.winterGloves, PRODUCT_IMAGES.heatedScarf, PRODUCT_IMAGES.thermalSocks],
    description:
      "Pour une composition d’hiver plus complète, ce kit réunit une paire de gants thermiques beige, une écharpe chauffante USB et des chaussettes thermiques. Chaque article et le prix complet sont indiqués.",
  },
];

export const FAQS = [
  {
    q: "Comment connaître les consignes d’utilisation ?",
    a: "Les consignes de fonctionnement, d’alimentation et d’entretien dépendent du modèle fourni. Consulte toujours la notice jointe à l’article ; nous ne publions que les caractéristiques confirmées.",
  },
  {
    q: "En combien de temps je suis livré ?",
    a: "Les délais varient selon la destination et le traitement logistique. Consulte la page Livraison et retours et les conditions présentées avant le paiement.",
  },
  {
    q: "Quel kit choisir ?",
    a: "Le Solo comprend des gants thermiques beige. Le Duo ajoute une écharpe chauffante USB, et le Kit Grand Froid réunit aussi des chaussettes thermiques. Compare le contenu indiqué et choisis selon les accessoires dont tu as besoin.",
  },
  {
    q: "Et si ça ne me réchauffe pas assez ?",
    a: "Les modalités de retour et les éventuelles garanties commerciales sont détaillées dans les conditions générales de vente. Consulte-les avant de commander ou contacte notre service client.",
  },
];

export function heatCopy(t: number) {
  if (t > 10)
    return {
      label: "DOUX",
      desc: "Confortable pour l'instant, mais la météo va vite changer.",
      color: "#4FE3C1",
    };
  if (t > 0)
    return {
      label: "FRAIS",
      desc: "C'est le moment de choisir une paire de gants d’hiver adaptée à tes sorties.",
      color: "#FFD23F",
    };
  if (t > -8)
    return {
      label: "FROID",
      desc: "Les journées froides rendent une bonne paire de gants particulièrement utile.",
      color: "#FF7A3C",
    };
  return {
    label: "GLACIAL",
    desc: "En période de grand froid, pense à couvrir tes mains lors des sorties.",
    color: "#FF2E63",
  };
}
