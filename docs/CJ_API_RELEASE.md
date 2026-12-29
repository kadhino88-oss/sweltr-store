# SWELTR : passage en production du traitement CJ

Le site reste fermé à la vente. Cette branche corrige la réception des notifications CJ ; elle ne crée ni commande fournisseur réelle ni débit.

## Preuves en lecture seule

- Le compte CJ est relié à une boutique de type API nommée SWELTR.
- La variante beige des gants du kit Solo (`1715565863660687360`) affichait 10 049 unités au total lors du contrôle, dont **27 unités CJ** et **10 022 unités fournisseur**. Ces stocks ne sont pas interchangeables pour évaluer le délai de préparation.
- Le solde CJ disponible était de 0 USD. Aucun paiement fournisseur n'a été tenté.
- Les 21 variantes enregistrées dans le catalogue avaient un stock total positif lors du dernier inventaire. La disponibilité par destination et par panier doit encore être validée au devis.

## Parcours raccordé et état réel

Stripe autorise la carte du client. Le checkout reste fermé par `STORE_SALES_ENABLED=false` et `CJ_PAYMENT_FLOW_VALIDATED=false`. Dans cette PR, le webhook Stripe vérifie la signature et l'autorisation de carte, puis appelle `acceptAuthorizedCheckout` pour écrire l'événement et son outbox dans une transaction. Il n'appelle plus CJ ni la capture Stripe. Sans adaptateur Postgres raccordé, `getOrderStore()` renvoie `null` et un événement de commande autorisé reçoit 503 : aucun acquittement mensonger, aucune commande fournisseur.

Le webhook CJ vérifie la signature du corps brut, relit la commande fournisseur et enregistre le suivi transactionnel avant de répondre 200. La page de confirmation exige Stripe encaissé et la commande en état `captured`.

## Blocage constaté et verrou supplémentaire

Le projet Vercel de production n'a ni `DATABASE_URL` ni `ORDER_PIPELINE_VALIDATED`; il reste fermé. Un projet Vercel QA distinct possède des variables Postgres Neon, Stripe de test et CJ en portée Preview. Le runtime sélectionne `SWELTR_QA_DATABASE_URL` seulement en Preview et refuse cette variable en Production. La migration n'a pas encore été exécutée sur cette base et l'identité de la source du déploiement QA doit être vérifiée avant de s'en servir.

`sql/001_order_outbox.sql` et `lib/order-outbox.ts` définissent les écritures idempotentes, les transactions, les verrous et la mise en quarantaine. `lib/order-worker-runtime.ts` raccorde maintenant les helpers Stripe/CJ réels au worker, sous drapeaux explicites, et `api/scheduled-order-worker.ts` expose un traitement planifié privé. `vercel.json` prévoit un passage toutes les quinze minutes, avec la fenêtre de dispersion requise sur l'offre Hobby. La route Stripe ne fait toujours aucun appel mutatif CJ ; elle écrit seulement l'événement et la tâche durable.
Une création ou un paiement CJ, ou une capture Stripe au résultat ambigu, reste bloqué après expiration du bail. La réconciliation n'autorise une avancée que si l'état externe payé/capturé est prouvé ; une réponse encore négative ou absente exige une revue humaine. Le suivi manquant est différé de 30 minutes, avec plafond de 48 essais, sans modifier l'état `captured`. Avant chaque écriture distante, le worker revérifie le bail et l'état de commande ; le paiement et la capture exigent aussi une preuve d'autorisation Stripe valide, de devise et de marge. Une preuve positive doit venir des adaptateurs réels, qui restent à écrire et à tester sur données de test.

L'adaptateur vérifie la session et l'intention Stripe, le panier, la destination, le code postal, la date de capture, la référence CJ, l'identifiant de commande et le solde. Il persiste `shipmentOrderId`/`payId` et refuse un coût final différent du devis USD. Les fonctions d'écriture restent inactives tant que les drapeaux dédiés ne sont pas tous activés. Aucun appel fournisseur mutatif n'a été fait dans ce travail.
`lib/order-provider-readonly.ts` ajoute des vérifications injectables sans appel réseau dans les tests : référence CJ exacte et statut prudent (un statut `PENDING` n'est pas une preuve de paiement), puis cohérence de la session Stripe, de l'intention de paiement, du panier, du transporteur, du devis USD/CHF daté et de l'expiration de l'autorisation. La conversion utilise un taux et un coût fournisseur immuables, désormais prévus dans le schéma mais non migrés sur une base réelle. Si Stripe ne fournit pas une date `captureBefore` vérifiable, ou si CJ ne fournit pas le coût total confirmé, l'adaptateur réel devra refuser le paiement automatique. Aucun prix fournisseur ou taux implicite n'est inventé.
Le schéma contient maintenant `checkout_quotes` : panier et variantes CJ normalisés côté serveur, destination, transporteur, montant CHF, coût total CJ estimé en cents USD, taux USD/CHF et horodatage. Le checkout doit insérer le devis avant la création Stripe puis lier l'ID de session ; le webhook refuse un montant, une devise, un panier, un transporteur, un PaymentIntent ou une date de capture différents. Un rejeu avec le même `request_id` mais un autre devis échoue. Les identifiants CJ `shipmentOrderId`/`payId` et le montant final USD doivent être enregistrés ensemble et correspondre exactement au devis avant tout débit. Le runtime `getOrderStore()` reste `null` tant que `DATABASE_URL` est absent ou `ORDER_PIPELINE_VALIDATED` est faux ; ce code n'ouvre donc aucun paiement. La route Stripe lit maintenant `payment_method_details.card.capture_before` dans le `latest_charge` développé et convertit les secondes Unix en millisecondes ; si ce champ manque, elle renvoie 503. Le taux daté et les frais finaux devront être vérifiés sur une base de test avant toute vente. [Source Stripe](https://support.stripe.com/questions/does-stripe-support-holding-an-authorization-for-more-than-7-days-before-capture).
Une réconciliation qui reste ambiguë devient terminale et n'enfile plus une nouvelle réconciliation ; le traitement manuel est requis. Les transitions de blocage et de bail expiré ne régressent plus un état `captured`.

La recette Neon QA est séparée du projet de production. Sa migration et la recette contre la vraie base restent à effectuer ; les variables ont été consultées uniquement par nom et portée. Aucun secret n'a été déchiffré ni affiché.

Le worker traite au plus cinq tâches durables par exécution. Vercel Schedules est configuré toutes les quinze minutes, fréquence compatible avec le quota mensuel Hobby annoncé. Les déclenchements de Preview restent inactifs par défaut. La recette Vercel exacte, le lancement du schedule, la migration QA et le parcours externe signé restent à vérifier avant toute activation. Le solde CJ constaté précédemment est nul, donc le paiement fournisseur échouerait aujourd'hui et les ventes restent fermées.

Le contrôle CJ en lecture seule du gant Solo beige (`1715565863660687360`) montre 27 unités CJ et 10 022 unités usine. Sans code postal, le devis CJ pour la Suisse affichait par exemple CJPacket Ordinary à 5,88 USD avec 5–11 jours estimés ; pour les États-Unis, CJPacket Ordinary à 6,19 USD avec 4–9 jours estimés. Ces montants n'incluent pas nécessairement l'ensemble des frais, taxes ou zones éloignées, et ne constituent pas un engagement de livraison sous dix jours. Le solde CJ reste à 0 USD. L'option « Auto Pay Order » du compte CJ n'a pas été activée ni prouvée sur les commandes API de ce site.

## Vérifications avant ouverture

1. Confirmer pour chaque variante et destination vendue le stock CJ/usine, le coût rendu, la route logistique, le délai estimé et les documents applicables. Le chauffe-mains n'a pas de route sous dix jours vers CH/FR dans le dernier contrôle.
2. Vérifier le mode de financement CJ retenu. L'API actuelle paie par solde ; l'option CJ de paiement automatique par carte pour les commandes dans le panier est programmée, et son application aux commandes API SWELTR n'a pas été prouvée. Ne pas la traiter comme un transfert instantané du solde Stripe.
3. Appliquer la migration sur la base QA isolée et prouver concurrence/rejeu/rollback avec ce runtime exact. Ne lever `ORDER_PIPELINE_VALIDATED` qu'après recette complète.
4. Exécuter la recette sur données synthétiques : webhook Stripe signé et rejoué, réponse CJ perdue, commande déjà créée, coût modifié, rupture de stock, paiement CJ refusé, capture Stripe refusée, callback CJ dupliqué ou hors ordre. Simuler le segment CJ tant qu'aucun environnement de test fournisseur n'est confirmé.
5. Après approbation spécifique d'un pilote réel et de son montant maximal, vérifier paiement fournisseur, capture client, suivi et remboursement sur une commande de faible valeur. N'activer `STORE_SALES_ENABLED` qu'après ces preuves.

Références : [API CJ Shopping](https://developers.cjdropshipping.com/en/api/api2/api/shopping.html), [paiement automatique CJ par portefeuille ou carte](https://cjdropshipping.com/article-details/CJ-Cart-Orders-Auto-Payment-Guide--Wallet---Card).

Infrastructure : [Neon Free](https://neon.com/pricing), [Neon pour Vercel](https://vercel.com/marketplace/neon), [stockage Vercel](https://vercel.com/docs/marketplace-storage).

Le client `pg` est maintenant présent et `lib/postgres-runtime.ts` instancie le pool uniquement si une URL Postgres serveur et `ORDER_PIPELINE_VALIDATED=true` sont configurés. Aucun de ces réglages n'a été activé. La migration SQL reste à appliquer et à tester sur une base isolée avant toute utilisation.
