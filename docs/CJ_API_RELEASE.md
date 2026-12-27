# SWELTR : passage en production du traitement CJ

Le site reste fermé à la vente. Cette branche corrige la réception des notifications CJ ; elle ne crée ni commande fournisseur réelle ni débit.

## Preuves en lecture seule

- Le compte CJ est relié à une boutique de type API nommée SWELTR.
- La variante beige des gants du kit Solo (`1715565863660687360`) affichait 10 049 unités au total lors du contrôle, dont **27 unités CJ** et **10 022 unités fournisseur**. Ces stocks ne sont pas interchangeables pour évaluer le délai de préparation.
- Le solde CJ disponible était de 0 USD. Aucun paiement fournisseur n'a été tenté.
- Les 21 variantes enregistrées dans le catalogue avaient un stock total positif lors du dernier inventaire. La disponibilité par destination et par panier doit encore être validée au devis.

## Parcours actuel et limite du correctif

Stripe autorise la carte du client. Le webhook Stripe vérifie le panier, le prix, le stock, le transport et le solde CJ, recherche la commande fournisseur par une référence stable, la crée si elle manque, tente le paiement CJ par solde et capture le paiement client seulement après confirmation CJ. Le checkout reste fermé par `STORE_SALES_ENABLED=false` et `CJ_PAYMENT_FLOW_VALIDATED=false`.

Le webhook CJ vérifie la signature du corps brut et relit l'état de la commande. Cette branche attend désormais l'enregistrement du suivi dans les métadonnées Stripe **avant** de répondre 200. Une erreur d'écriture renvoie 502 et reste visible. Ce changement ne constitue pas une file durable : la création et le paiement CJ sont encore exécutés dans le webhook Stripe. Il faut une base transactionnelle et un worker durable avant une ouverture commerciale à volume réel pour empêcher les courses de webhook et réconcilier les échecs réseau.

## Vérifications avant ouverture

1. Confirmer pour chaque variante et destination vendue le stock CJ/usine, le coût rendu, la route logistique, le délai estimé et les documents applicables. Le chauffe-mains n'a pas de route sous dix jours vers CH/FR dans le dernier contrôle.
2. Vérifier le mode de financement CJ retenu. L'API actuelle paie par solde ; l'option CJ de paiement automatique par carte pour les commandes dans le panier est programmée, et son application aux commandes API SWELTR n'a pas été prouvée. Ne pas la traiter comme un transfert instantané du solde Stripe.
3. Ajouter une persistance transactionnelle des commandes, événements, tentatives et références fournisseur, une file avec reprise, une clé d'unicité par session Stripe et une réconciliation périodique Stripe/CJ.
4. Exécuter la recette sur données synthétiques : webhook Stripe signé et rejoué, réponse CJ perdue, commande déjà créée, coût modifié, rupture de stock, paiement CJ refusé, capture Stripe refusée, callback CJ dupliqué ou hors ordre. Simuler le segment CJ tant qu'aucun environnement de test fournisseur n'est confirmé.
5. Après approbation spécifique d'un pilote réel et de son montant maximal, vérifier paiement fournisseur, capture client, suivi et remboursement sur une commande de faible valeur. N'activer `STORE_SALES_ENABLED` qu'après ces preuves.

Références : [API CJ Shopping](https://developers.cjdropshipping.com/en/api/api2/api/shopping.html), [paiement automatique CJ par portefeuille ou carte](https://cjdropshipping.com/article-details/CJ-Cart-Orders-Auto-Payment-Guide--Wallet---Card).
