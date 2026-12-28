# SWELTR : passage en production du traitement CJ

Le site reste fermé à la vente. Cette branche corrige la réception des notifications CJ ; elle ne crée ni commande fournisseur réelle ni débit.

## Preuves en lecture seule

- Le compte CJ est relié à une boutique de type API nommée SWELTR.
- La variante beige des gants du kit Solo (`1715565863660687360`) affichait 10 049 unités au total lors du contrôle, dont **27 unités CJ** et **10 022 unités fournisseur**. Ces stocks ne sont pas interchangeables pour évaluer le délai de préparation.
- Le solde CJ disponible était de 0 USD. Aucun paiement fournisseur n'a été tenté.
- Les 21 variantes enregistrées dans le catalogue avaient un stock total positif lors du dernier inventaire. La disponibilité par destination et par panier doit encore être validée au devis.

## Parcours actuel et limite du correctif

Stripe autorise la carte du client. Le checkout reste fermé par `STORE_SALES_ENABLED=false` et `CJ_PAYMENT_FLOW_VALIDATED=false`. Dans cette PR, le webhook Stripe vérifie la signature et l'autorisation de carte, puis appelle `acceptAuthorizedCheckout` pour écrire l'événement et son outbox dans une transaction. Il n'appelle plus CJ ni la capture Stripe. Sans adaptateur Postgres raccordé, `getOrderStore()` renvoie `null` et un événement de commande autorisé reçoit 503 : aucun acquittement mensonger, aucune commande fournisseur.

Le webhook CJ vérifie la signature du corps brut et relit l'état de la commande. Cette branche attend désormais l'enregistrement du suivi dans les métadonnées Stripe **avant** de répondre 200. Une erreur d'écriture renvoie 502 et reste visible. Le worker CJ et l'adaptateur Postgres ne sont pas encore raccordés : la vente ne peut pas être ouverte.

## Blocage constaté et verrou supplémentaire

Le dépôt ne contient ni client de base de données, ni schéma de commandes, ni worker persistant. La configuration Vercel consultée pour ce projet ne contient aucune variable de connexion Postgres/Redis ; seules les variables Stripe/CJ et les drapeaux de vente sont présents. Une métadonnée Stripe ne remplace pas une réservation atomique de commande fournisseur. Cette branche ajoute donc `ORDER_PIPELINE_VALIDATED=false` à la condition d'ouverture : même si les trois anciens drapeaux sont mis à `true`, le checkout reste fermé tant que ce pipeline n'est pas installé et testé. Ce drapeau ne valide rien par lui-même et ne doit jamais être levé sur la seule présence d'une base.

Fondation ajoutée dans cette PR : `sql/001_order_outbox.sql` définit les clés uniques commande/événement et la file d'opérations ; `lib/order-outbox.ts` définit le contrat transactionnel injectable, l'écriture de l'événement avec son outbox, la réservation atomique d'un job avec `FOR UPDATE SKIP LOCKED` et la mise en quarantaine des réponses fournisseur ambiguës. La route Stripe utilise désormais la fonction d'écriture, mais **aucun adaptateur de production n'est raccordé**. Des tests locaux utilisent des dépendances simulées ; le moteur Docker local ne répond pas, donc les verrous Postgres n'ont pas été testés contre une base réelle. Cette PR ne constitue pas une automatisation opérationnelle.
`lib/sql-store-adapter.ts` fournit désormais une transaction BEGIN/COMMIT/ROLLBACK pour un pool SQL injecté. `lib/order-worker.ts` fournit un worker invocable avec des fournisseurs CJ/Stripe injectés : réconciliation, création, vérification financière, paiement CJ, capture Stripe et suivi. Les tests simulent le parcours et les coupures. **Aucun pool, fournisseur réel ou ordonnanceur n'est branché** ; le worker ne tourne pas en production, et les propriétés transactionnelles doivent encore être testées sur Postgres. Les méthodes injectées de capture et de paiement doivent être idempotentes ou relues de façon autoritative avant l'ouverture.
Une création ou un paiement CJ, ou une capture Stripe au résultat ambigu, reste bloqué après expiration du bail. La réconciliation n'autorise une avancée que si l'état externe payé/capturé est prouvé ; une réponse encore négative ou absente exige une revue humaine. Le suivi manquant est différé de 30 minutes, avec plafond de 48 essais, sans modifier l'état `captured`. Avant chaque écriture distante, le worker revérifie le bail et l'état de commande ; le paiement et la capture exigent aussi une preuve d'autorisation Stripe valide, de devise et de marge. Une preuve positive doit venir des adaptateurs réels, qui restent à écrire et à tester sur données de test.

Les helpers existants à réutiliser dans ces adaptateurs sont `findCjOrderByOrderNumber`, `createCjOrder`, `prepareCjOrderForPayment`, `payCjOrder`, `getEligibleShippingOptions` dans `lib/cj.ts`, et `getStripeClient` dans `lib/stripe.ts`. Le contrat du worker ne remplace pas les détails du paiement parent CJ (`shipmentOrderId`, `payId`) ni le contrôle réel des montants et adresses ; ces valeurs devront être persistées avant tout débit. Aucune méthode externe n'a été appelée en écriture pour cette PR.

Option gratuite vérifiée, **non provisionnée ici** : Neon Postgres Free via la place de marché Vercel. Le plan Free annoncé par Neon comprend 1 Go de stockage par projet et 100 CU-heures mensuelles par projet ; l'intégration Vercel peut fournir les variables de connexion. Il faut vérifier les limites applicables au compte avant de créer la ressource. Aucune nouvelle permission ni dépense n'a été engagée.

Le traitement durable devra réserver en transaction une ligne unique par `stripe_session_id` et insérer un événement d'outbox unique par `stripe_event_id`. Un worker réclamera les opérations par verrou/lease, vérifiera d'abord la référence `SWELTR-<session>` dans CJ, puis créera au plus une commande. Il enregistrera `cj_order_id` avant de préparer ou payer, relira l'état CJ après toute réponse ambiguë, et n'autorisera la capture Stripe qu'après paiement CJ confirmé. Un second passage réconciliera les autorisations Stripe, commandes CJ, remboursements et suivis. Les webhooks reçus plusieurs fois devront produire le même état final. Ce schéma doit être testé avec une coupure entre chaque appel externe et chaque écriture ; aucun essai en mémoire ne prouverait cette propriété.

Le contrôle CJ en lecture seule du gant Solo beige (`1715565863660687360`) montre 27 unités CJ et 10 022 unités usine. Sans code postal, le devis CJ pour la Suisse affichait par exemple CJPacket Ordinary à 5,88 USD avec 5–11 jours estimés ; pour les États-Unis, CJPacket Ordinary à 6,19 USD avec 4–9 jours estimés. Ces montants n'incluent pas nécessairement l'ensemble des frais, taxes ou zones éloignées, et ne constituent pas un engagement de livraison sous dix jours. Le solde CJ reste à 0 USD. L'option « Auto Pay Order » du compte CJ n'a pas été activée ni prouvée sur les commandes API de ce site.

## Vérifications avant ouverture

1. Confirmer pour chaque variante et destination vendue le stock CJ/usine, le coût rendu, la route logistique, le délai estimé et les documents applicables. Le chauffe-mains n'a pas de route sous dix jours vers CH/FR dans le dernier contrôle.
2. Vérifier le mode de financement CJ retenu. L'API actuelle paie par solde ; l'option CJ de paiement automatique par carte pour les commandes dans le panier est programmée, et son application aux commandes API SWELTR n'a pas été prouvée. Ne pas la traiter comme un transfert instantané du solde Stripe.
3. Ajouter une persistance transactionnelle des commandes, événements, tentatives et références fournisseur, une file avec reprise, une clé d'unicité par session Stripe et une réconciliation périodique Stripe/CJ. Ne lever `ORDER_PIPELINE_VALIDATED` qu'après recette de ces composants.
4. Exécuter la recette sur données synthétiques : webhook Stripe signé et rejoué, réponse CJ perdue, commande déjà créée, coût modifié, rupture de stock, paiement CJ refusé, capture Stripe refusée, callback CJ dupliqué ou hors ordre. Simuler le segment CJ tant qu'aucun environnement de test fournisseur n'est confirmé.
5. Après approbation spécifique d'un pilote réel et de son montant maximal, vérifier paiement fournisseur, capture client, suivi et remboursement sur une commande de faible valeur. N'activer `STORE_SALES_ENABLED` qu'après ces preuves.

Références : [API CJ Shopping](https://developers.cjdropshipping.com/en/api/api2/api/shopping.html), [paiement automatique CJ par portefeuille ou carte](https://cjdropshipping.com/article-details/CJ-Cart-Orders-Auto-Payment-Guide--Wallet---Card).

Infrastructure : [Neon Free](https://neon.com/pricing), [Neon pour Vercel](https://vercel.com/marketplace/neon), [stockage Vercel](https://vercel.com/docs/marketplace-storage).
