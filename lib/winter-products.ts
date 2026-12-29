export type WinterProduct = {
  slug: string;
  name: string;
  eyebrow: string;
  short: string;
  description: string;
  image: string;
  images?: string[];
  alt: string;
  highlights: string[];
  category: string;
  availability: "planned" | "existing";
  /** Prix public SWELTR en CHF. */
  retailPrice?: number;
  /** Variantes client confirmées. */
  variants?: string[];
  /** Choix de variante reliés à une référence fournisseur vérifiée. */
  purchaseVariants?: Array<{ id: string; label: string }>;
  /** Libellé adapté au type de choix (taille, pointure, format…). */
  variantLabel?: string;
  href?: string;
};

export const WINTER_PRODUCTS: WinterProduct[] = [
  {
    slug: "plaid-velours-bulle",
    name: "Couverture velours à bulles",
    eyebrow: "DOUCEUR HIVERNALE",
    short: "Une grande couverture ivoire à relief de bulles pour rendre les soirées à la maison plus douces et accueillantes.",
    description: "La couverture velours à bulles SWELTR apporte une texture en relief et une finition épaisse sur les deux faces. Le modèle proposé mesure 100 × 150 cm, en blanc lait : un format facile à poser sur un fauteuil, à garder près du canapé ou à emporter pour une pause confortable. Sa matière polyester façon fausse fourrure et son aspect lumineux en font une pièce douce pour compléter un coin détente.",
    image: "/images/catalog/product-21132f894bf8.jpg",
    alt: "Couverture ivoire à relief de bulles posée sur un lit dans un intérieur clair",
    highlights: ["Texture à bulles en fausse fourrure façon lapin", "Format confirmé : 100 × 150 cm · blanc lait", "Prix SWELTR : 49,99 CHF"],
    category: "Confort maison",
    availability: "existing",
    retailPrice: 49.99,
    variants: ["Coloris : blanc lait (Milky White)", "Dimensions indiquées par le fournisseur : 100 × 150 cm", "Matière indiquée : fibre polyester", "Contenu : une couverture"],
    variantLabel: "Format et coloris",
    purchaseVariants: [{ id: "2410100547241619400", label: "Blanc lait · 100 × 150 cm" }],
  },
  {
    slug: "pyjama-plaid",
    name: "Pyjama-plaid géant",
    eyebrow: "COCOONING",
    short: "Enfile une grande couche douillette pour lire, regarder un film ou savourer un moment tranquille à la maison.",
    description: "Ce sweat-plaid à capuche en velours double face offre une coupe ample pour les moments de détente à la maison. La taille unique présentée mesure environ 156 cm de tour de poitrine et 100 cm de longueur. Porte-le par-dessus une tenue légère pour lire, regarder un film ou profiter d’une soirée cocooning. Sa grande poche complète ce vêtement pensé pour les pauses confortables.",
    image: "/images/catalog/product-a34ccfde403d.jpg",
    alt: "Sweat-plaid ample à capuche avec grande poche pour les soirées à la maison",
    highlights: ["Velours double face et coupe ample", "Taille unique : environ 156 cm de tour de poitrine et 100 cm de longueur", "Prix SWELTR : 44,99 CHF"],
    category: "Vêtements cocooning",
    availability: "existing",
    retailPrice: 44.99,
    variants: ["Coloris vert armée, taille unique", "Mesures indicatives : environ 156 cm de tour de poitrine et 100 cm de longueur", "Composition principale : 80 % polyester"],
    variantLabel: "Coloris et taille",
    purchaseVariants: [{ id: "1729442345210359808", label: "Vert armée · taille unique" }],
  },
  {
    slug: "bottes-plaid",
    name: "Chaussons fourrés imprimé vache",
    eyebrow: "PIEDS AU CHAUD",
    short: "Une paire moelleuse au motif vache pour enfiler une touche fantaisie lors des moments détente à la maison.",
    description: "Ces chaussons fourrés à motif vache réunissent une silhouette ludique et une doublure douce pour les moments de détente en intérieur. Choisis le coloris brun et la pointure fournisseur qui te convient, de 36–37 à 44–45. La fiche affiche précisément la variante sélectionnée afin que tu puisses vérifier la pointure avant de l’ajouter au panier.",
    image: "/images/catalog/product-28eb87691538.jpg",
    alt: "Chaussons fourrés brun et blanc à motif vache portés à la maison",
    highlights: ["Motif vache brun et blanc", "Pointures fournisseur : 36–37 à 44–45", "Prix SWELTR : 29,99 CHF"],
    category: "Confort des pieds",
    availability: "existing",
    retailPrice: 29.99,
    variants: ["Coloris proposé : brun à motif vache", "Pointures indiquées par le fournisseur : 36–37, 38–39, 40–41, 42–43 et 44–45", "Contenu : une paire de chaussons"],
    variantLabel: "Pointure · coloris brun",
    purchaseVariants: [
      { id: "1836583268918382602", label: "Brun · 36–37" },
      { id: "1836583268918382603", label: "Brun · 38–39" },
      { id: "1836583268918382604", label: "Brun · 40–41" },
      { id: "1836583268918382605", label: "Brun · 42–43" },
      { id: "1836583268918382606", label: "Brun · 44–45" },
    ],
  },
  {
    slug: "gants-thermiques-hiver",
    name: "Gants thermiques d’hiver",
    eyebrow: "CHALEUR EN MOUVEMENT",
    short: "Une paire de gants à doigts en fibre acrylique, pensée pour accompagner les trajets et les sorties d’hiver.",
    description: "Une paire de gants d’hiver à doigts pour couvrir les mains lors des trajets et des sorties par temps frais. La fiche du modèle indique une matière principale en fibre acrylique et une fonction de maintien au chaud. Leur format couvre chaque doigt tout en gardant une coupe familière. La taille est unique : environ 23,5 × 9,5 × 3 cm. Choisis un coloris avant l’ajout au panier ; le kit Solo comprend le coloris beige.",
    image: "/images/catalog/winter-gloves-colors.webp",
    images: [
      "/images/catalog/winter-gloves-colors.webp",
      "/images/catalog/winter-gloves-pair.webp",
      "/images/catalog/winter-gloves-worn.webp",
    ],
    alt: "Gants thermiques d’hiver SWELTR présentés en coloris rose, brun, gris et noir",
    highlights: ["Fibre acrylique · taille unique", "Cinq coloris au choix", "Disponibles seuls ou dans les trois kits d’hiver"],
    category: "Gants d’hiver",
    availability: "existing",
    retailPrice: 36.99,
    variants: [
      "Coloris : beige, noir, brun, gris et rose",
      "Taille unique : environ 23,5 × 9,5 × 3 cm",
      "Matière principale indiquée : fibre acrylique",
      "Contenu : une paire de gants",
    ],
    purchaseVariants: [
      { id: "1715565863660687360", label: "Beige" },
      { id: "1715565863715213312", label: "Noir" },
      { id: "1715565863551635456", label: "Brun" },
      { id: "1715565863769739264", label: "Gris" },
      { id: "1715565863606161408", label: "Rose" },
    ],
    href: "/boutique",
  },
  {
    slug: "echarpe-chauffante",
    name: "Écharpe chauffante",
    eyebrow: "CONFORT AU QUOTIDIEN",
    short: "Une écharpe en fausse fourrure à brancher en USB, avec trois réglages de chauffe indiqués par le fournisseur.",
    description: "Cette écharpe d’hiver en fausse fourrure intègre une commande de chauffe. La fiche fournisseur indique une alimentation USB 5 V, une puissance de 4 W et trois réglages annoncés à 42, 48 et 55 °C. La source d’alimentation USB n’est pas incluse. Choisis le coloris noir ou gris, en taille unique. Le colis contient une écharpe. Elle est proposée seule à 16,00 CHF ou dans le Duo Chaleur Totale et le Kit Grand Froid. Lis les consignes fournies avant utilisation et entretien.",
    image: "/images/catalog/heated-scarf-black.jpg",
    images: ["/images/catalog/heated-scarf-black.jpg", "/images/catalog/heated-scarf-gray.jpg"],
    alt: "Écharpe chauffante en fausse fourrure noire avec commande intégrée",
    highlights: ["Alimentation USB 5 V · 4 W indiqués par le fournisseur", "Trois réglages annoncés : 42, 48 et 55 °C", "Noir ou gris · prix à l’unité : 16,00 CHF"],
    category: "Accessoires chauffants",
    availability: "existing",
    retailPrice: 16.00,
    variants: ["Coloris : noir ou gris", "Taille unique indiquée par le fournisseur", "Alimentation USB 5 V · puissance 4 W selon la fiche fournisseur", "Trois réglages annoncés : 42, 48 et 55 °C", "Contenu : une écharpe ; source d’alimentation USB non incluse"],
    variantLabel: "Coloris",
    purchaseVariants: [
      { id: "2410090540221611000", label: "Noir" },
      { id: "2410090540221610200", label: "Gris" },
    ],
    href: "/boutique",
  },
  {
    slug: "chaussettes-thermiques",
    name: "Chaussettes fourrées antidérapantes",
    eyebrow: "PIEDS AU CHAUD",
    short: "Une paire épaisse et moelleuse pour les moments détente à la maison, avec des picots antidérapants sous le pied.",
    description: "Ces chaussettes d’intérieur en polyester sont épaisses et doublées d’une matière douce façon velours corail. Les picots antidérapants sont placés sous la plante du pied. Choisis le coloris noir ou blanc, en taille unique. Chaque article contient une paire. Elles sont proposées seules à 10,00 CHF ou dans le Kit Grand Froid. Consulte l’étiquette du modèle livré pour les consignes d’entretien.",
    image: "/images/catalog/thermal-socks-black.jpg",
    images: ["/images/catalog/thermal-socks-black.jpg", "/images/catalog/thermal-socks-white.jpg"],
    alt: "Chaussette d’intérieur noire épaisse et moelleuse, variante à taille unique",
    highlights: ["Épaisseur moelleuse et picots sous le pied", "Noir ou blanc · taille unique", "Prix à l’unité : 10,00 CHF"],
    category: "Accessoires thermiques",
    availability: "existing",
    retailPrice: 10.00,
    variants: ["Coloris noir ou blanc", "Taille unique indiquée par le fournisseur", "Matière principale indiquée : fibre polyester", "Contenu : une paire de chaussettes"],
    variantLabel: "Coloris · taille unique",
    purchaseVariants: [
      { id: "2412030748231606000", label: "Noir · taille unique" },
      { id: "2412030748231606900", label: "Blanc · taille unique" },
    ],
    href: "/produit/kit-grand-froid",
  },
  {
    slug: "chauffe-mains",
    name: "Chauffe-mains",
    eyebrow: "ACCESSOIRE D’HIVER À L’UNITÉ",
    short: "Un chauffe-mains rechargeable compact, en blanc ou brun. Livraison selon le pays choisi.",
    description: "Ce chauffe-mains rechargeable se glisse dans un sac pour les sorties par temps froid. La fiche du modèle sélectionné indique une batterie de 1 200 mAh, une recharge USB-C et trois réglages de température. Le colis comprend un chauffe-mains. Choisis le coloris et vérifie les frais et délais de livraison pour ton pays avant de commander.",
    image: "/images/catalog/product-f9d03d973d76.jpg",
    alt: "Chauffe-mains rechargeable compact décliné en blanc et en brun",
    highlights: ["Prix SWELTR : 19,99 CHF hors livraison", "Recharge USB-C et trois réglages indiqués par le fabricant", "Un chauffe-mains par colis ; livraison selon destination"],
    category: "Accessoires hiver",
    availability: "existing",
    retailPrice: 19.99,
    variantLabel: "Coloris",
    purchaseVariants: [
      { id: "2410160822341604700", label: "Brun" },
      { id: "2410160822341604800", label: "Blanc" },
    ],
  },
  {
    slug: "sous-vetements-thermiques",
    name: "Ensemble thermique deux pièces",
    eyebrow: "UNE COUCHE DE CHALEUR",
    short: "Un haut à manches longues et son pantalon assorti pour composer une tenue douce sous les vêtements ou à la maison.",
    description: "Cet ensemble thermique deux pièces associe un haut à manches longues et un pantalon assorti. Le modèle proposé est noir, avec un col rond et une doublure intérieure orangée visible sur la photo. Choisis la taille affichée par le fournisseur parmi L, XL, 2XL, 3XL et 4XL ; compare-la à un vêtement que tu portes déjà, car aucun tableau de mesures détaillé n’est fourni pour cette sélection.",
    image: "/images/catalog/product-f7892b0a40b2.jpg",
    images: [
      "/images/catalog/product-f7892b0a40b2.jpg",
      "/images/catalog/product-ed13478eaba7.jpg",
      "/images/catalog/product-f5354257d2f5.jpg",
      "/images/catalog/product-9a18dd04844b.jpg",
      "/images/catalog/product-4ff2bc53931d.jpg",
      "/images/catalog/product-70874939116e.jpg",
      "/images/catalog/product-c8d0e8709ce7.jpg",
      "/images/catalog/product-7212126e7499.jpg",
    ],
    alt: "Ensemble thermique noir deux pièces avec intérieur orangé, haut et pantalon assortis",
    highlights: ["Ensemble composé d’un haut et d’un pantalon", "Noir · col rond · tailles fournisseur L à 4XL", "Prix SWELTR : 39,99 CHF"],
    category: "Vêtements thermiques",
    availability: "existing",
    retailPrice: 39.99,
    variants: ["Coloris : noir", "Modèle choisi : col rond", "Tailles actuellement reliées au panier : L, XL, 2XL, 3XL et 4XL", "Contenu : un haut à manches longues et un pantalon assorti", "Aucun tableau de mesures détaillé n’est fourni pour cette sélection."],
    variantLabel: "Taille",
    purchaseVariants: [
      { id: "1694170606784225280", label: "Noir · col rond · L" },
      { id: "1694170606872305664", label: "Noir · col rond · XL" },
      { id: "1694170606926831616", label: "Noir · col rond · 2XL" },
      { id: "1694170606989746176", label: "Noir · col rond · 3XL" },
      { id: "1694170607052660736", label: "Noir · col rond · 4XL" },
    ],
  },
];

export function getWinterProduct(slug: string) {
  return WINTER_PRODUCTS.find((product) => product.slug === slug);
}
