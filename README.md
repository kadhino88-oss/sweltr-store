# SWELTR — boutique confort saisonnier, livraison internationale

SWELTR est une boutique saisonnière de produits pour l'hiver, construite avec Next.js 15 (App Router), TypeScript, Tailwind CSS, Framer Motion, Stripe Checkout et l'API CJ Dropshipping.

## Catalogue actuel

Les prix de vente affichés sont en CHF :
- **Solo Chaleur Mains** — gants chauffants — CHF 36.99
- **Duo Chaleur Totale** — gants chauffants + écharpe chauffante USB — CHF 52.99
- **Kit Grand Froid** — gants chauffants + écharpe chauffante USB + chaussettes thermiques — CHF 62.99

Les prix de vente ne sont pas une confirmation de marge nette. Avant d'ouvrir les ventes, vérifier les prix fournisseur actuels, frais d'expédition, taxes/douane éventuelles, frais Stripe et coûts de retour pour la Suisse et la France.

## Développement local

Prérequis : Node.js compatible avec Next.js 15 et npm.

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

Le site démarre sur http://localhost:3000.

## Variables d'environnement

Configurer les valeurs dans Vercel (Production et Preview séparément selon les besoins) :
- `STRIPE_SECRET_KEY` — clé Stripe du mode de test ou live utilisé.
- `STRIPE_WEBHOOK_SECRET` — secret de signature de l'endpoint webhook Stripe.
- `SITE_URL` — URL canonique du déploiement utilisé.
- `CJ_API_KEY` — clé API CJ Dropshipping.
- `CJ_API_STORE_NAME` — nom exact de la boutique API CJ visée. Obligatoire, car CJ attribue sinon la commande à sa boutique API par défaut.
- `ADMIN_SECRET` — secret long et aléatoire pour la route d'administration de recherche de variantes.
- `CJ_API_WALLET_PAYMENT_ENABLED` — autoriser le worker SWELTR à payer une commande via `payBalanceV2` et le portefeuille CJ ; laisser `false` tant que le sandbox n'a pas validé le flux.
- `THERMAL_PRODUCT_SALES_ENABLED` — laisser `false` tant que la variante exacte, le stock, l’expédition et le coût livré de l’ensemble thermique n’ont pas été confirmés pour CH et FR.
- `CJ_PAYMENT_FLOW_VALIDATED` — garder `false` jusqu'à ce que le test sandbox confirme la création, la confirmation, la génération du paiement parent et le paiement simulé.
- `STORE_SALES_ENABLED` — garder `false` jusqu'à ce que les tests fournisseurs/Stripe passent et que les prix, stocks, transports, règles de livraison et pages légales soient validés.

Ne jamais committer de fichier `.env.local`, de clé Stripe, de clé CJ ou de secret administrateur.

## Activation des ventes en mode live

Le checkout reste fermé tant que les ventes, le worker, le pipeline, le paiement par portefeuille CJ et le nom exact de la boutique API ne sont pas explicitement validés. Il vérifie à nouveau la variante, le stock, la marge, un transporteur disponible pour le pays avec son délai estimé, et le solde CJ avant de créer une session de paiement. Les délais peuvent dépasser 10 jours et sont affichés selon le pays ; une destination sans route valide, ou un solde CJ insuffisant pour financer produit et transport, est refusé avant le paiement Stripe.

## Disponibilité de l’ensemble thermique

La fiche « Ensemble thermique » reste consultable, mais les variantes et le paiement sont bloqués par défaut. Ne définir `THERMAL_PRODUCT_SALES_ENABLED=true` qu’après validation documentée de la couleur et de la taille exactes, du stock réel, du coût et délai d’expédition vers la Suisse et la France, de la marge après frais, et d’un parcours de commande test. La simple présence d’un VID dans la réponse API CJ ne prouve pas le stock ni la disponibilité logistique.

## Paiement et traitement des commandes

1. Le panier demande l’e-mail du client. Stripe Checkout autorise le montant sur sa carte sans le capturer et prépare un reçu automatique adressé à cet e-mail. Stripe envoie le reçu après capture, une fois le fournisseur payé. Le Checkout utilise uniquement les cartes compatibles avec la capture manuelle.
2. Le webhook signé vérifie l'autorisation, puis revalide la commande et le transport.
3. Après acceptation durable du webhook signé Stripe, le worker crée la commande fournisseur CJ avec l'adresse de livraison du client, l'ajoute au panier CJ, la confirme et génère l'ordre parent / identifiant de paiement.
4. Avant tout débit CJ, le worker rejette les articles bloqués ou exclus de la commande parent et exige le montant fournisseur exact retourné par CJ. Converti en CHF, ce total doit être inférieur au montant client ; sinon la réservation Stripe est levée sans débiter CJ.
5. `CJ_API_WALLET_PAYMENT_ENABLED=true` autorise le worker SWELTR à payer la commande fournisseur avec le portefeuille CJ via `payBalanceV2`. Le nom exact de la boutique API est envoyé à CJ. Ne pas activer simultanément le réglage natif « Auto Pay Order » de cette boutique, car deux mécanismes de paiement concurrents pourraient traiter la même commande. Le guide CJ indique que son réglage natif exige d'abord la préoccupation de stock et que cette préoccupation ne s'applique qu'au stock privé dédié lorsque la commande entière peut être couverte.
6. Seulement après confirmation du statut payé par CJ, le webhook capture le montant autorisé sur la carte client. Stripe envoie alors le reçu à l’e-mail transmis au Checkout. La page de confirmation vérifie ensuite automatiquement l’arrivée du numéro de suivi pendant 10 minutes, puis propose le lien transporteur pour le suivi jusqu’à livraison. Si CJ refuse explicitement le paiement et que la commande est toujours impayée, le webhook annule l'autorisation Stripe ; les commandes anciennes déjà capturées sont remboursées avec une clé idempotente. Une erreur réseau ou un statut ambigu déclenche une nouvelle tentative et garde l'autorisation en attente, sans supposer que le paiement fournisseur a échoué.

**Flux de trésorerie :** Stripe ne capture le paiement client qu'après confirmation que CJ a reçu le paiement fournisseur. Stripe ne programme pas un virement de chaque commande vers CJ dans ce flux. Le coût produit et le transport sont débités du solde CJ du compte SWELTR par l'API CJ. Le chiffre d'affaires encaissé et la marge brute restent dans le solde Stripe, moins les frais Stripe, remboursements, impôts/taxes et autres charges. Le versement bancaire suit le calendrier Stripe. Le réglage natif CJ « Auto Pay Order » est un autre mode, configuré par boutique API et dépendant du solde CJ ainsi que de ses conditions de préoccupation de stock. Il doit être prouvé séparément avant utilisation. Si CJ ne peut pas être payé, Stripe annule la réservation ; le délai d'affichage dépend de la banque.

Le webhook Stripe peut être rejoué. Une commande fournisseur doit être vérifiée dans MyCJ en cas d'erreur ou de réponse réseau ambiguë. Ne pas considérer une commande comme payée, expédiée ou livrée tant que son statut fournisseur n'a pas été vérifié.

## Marchés et devise

Le paiement Checkout est configuré en CHF. La boutique peut proposer les destinations de sa liste internationale lorsqu’une route CJ est disponible pour les articles et l’adresse concernés. Elle affiche alors le délai estimé propre au pays, y compris lorsqu’il dépasse 10 jours ; elle ne promet pas un délai universel. La Suisse, la France, les États-Unis, le Canada et le Royaume-Uni sont inclus dans la liste de destinations, mais chaque route et son coût doivent être confirmés avant d’ouvrir les ventes. Les taxes, droits de douane et éventuels frais à réception dépendent du pays de destination. Vérifier les obligations locales avant le lancement commercial.

## Vérifications avant lancement

- [ ] Vérifier que les variables Stripe et CJ de Production sont configurées et valides sans afficher leurs valeurs dans les logs.
- [ ] Vérifier le domaine canonique `SITE_URL` et les redirections de paiement.
- [ ] Vérifier que l'endpoint Stripe de production écoute `checkout.session.completed` et `checkout.session.async_payment_succeeded`.
- [ ] Exécuter le flux CJ en sandbox (sans débit réel ni expédition) avec un kit et confirmer l'état fournisseur.
- [ ] Tester Stripe en mode test et vérifier le webhook ainsi que les pages de succès/annulation.
- [ ] Vérifier dans CJ les trois variantes et les coûts livrés vers la Suisse et la France.
- [ ] Vérifier un solde CJ suffisant avant d'activer `CJ_API_WALLET_PAYMENT_ENABLED` et l'ouverture des ventes.
- [ ] Vérifier les CGV, mentions légales, retours, garantie, identité juridique du vendeur et informations fiscales avec les données réelles de l'entreprise.
- [ ] Vérifier le site sur mobile, les liens, les images, les pages produits, le sitemap et les métadonnées SEO.

## Déploiement

Le projet est relié à GitHub et Vercel. Les commits fusionnés sur `main` déclenchent le déploiement selon la configuration Vercel du projet.
