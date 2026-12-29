# SWELTR — contrôle de sécurité avant ouverture

État de la PR #44. « À vérifier » signifie qu'aucune preuve de production n'a été obtenue ; ce document n'autorise pas l'ouverture.

| # | Contrôle | État / preuve requise |
|---|---|---|
| 1 | Signature Stripe | Testée avec faux événements ; vérifier un événement signé en environnement isolé. |
| 2 | Signature CJ | Corps brut signé et relecture fournisseur avant écriture transactionnelle ; tester callback signé réel sans commande. |
| 3 | Identité de la boutique | Référence opaque T/L déterministe de 49 caractères et compatibilité historique testées ; vérifier compte CJ exact. |
| 4 | Isolation test/production | Service PostgreSQL éphémère GitHub Actions, données synthétiques ; aucun secret de production utilisé. |
| 5 | Clés côté serveur | Variables Vercel prévues ; confirmer leur portée et rotation. |
| 6 | Secrets dans Git | Aucun secret ajouté par cette PR ; scanner l'historique avant publication. |
| 7 | Autorisation administrateur | Routes admin existantes à auditer avant ouverture. |
| 8 | Prix côté serveur | Panier normalisé et montants calculés côté serveur ; tests présents. |
| 9 | Devis fournisseur | Taux USD/CHF daté et non futur enregistré ; coût final, frais et fiscalité par destination restent à prouver. |
| 10 | Stock physique | Stock CJ CN utilisé ; test usine vs CJ. |
| 11 | Adresse et ZIP | Code postal transmis au devis CJ et lié au webhook Stripe ; tester l'adresse réelle dans Stripe/CJ par pays. |
| 12 | Formulaires | Email, UUID et code postal contrôlés ; intention email conservée sous empreinte SHA-256 ; tester toutes variantes et limites de taille. |
| 13 | XSS | Échappement React ; auditer contenu externe CJ et URLs de suivi. |
| 14 | SQL injection | Requêtes paramétrées ; migration exécutée sur PostgreSQL éphémère isolé. |
| 15 | NoSQL injection | Sans magasin NoSQL dans cette PR ; revérifier les intégrations futures. |
| 16 | Téléversements | Aucun upload dans ce parcours ; vérifier routes hors checkout. |
| 17 | Session client | Stripe héberge le paiement ; tester expiration et retour navigateur. |
| 18 | Débit et reprise | Transactions, concurrence, rejeu, rollback, identité CJ et NULL testés sur PostgreSQL éphémère ; appels externes simulés. |
| 19 | Limitation et logs | CJ cadence ses appels ; limiter checkout/webhook et expurger logs avant ouverture. |
| 20 | Dépendances et régression | 66 tests, TypeScript, build 43 pages et CI PostgreSQL réussis pour `827124c`. |

Ouverture bloquée tant que les points 1, 2, 4, 5, 6, 7, 9, 11, 14, 18, 19 et 20 n'ont pas leurs preuves réelles. `ORDER_PIPELINE_VALIDATED` et `STORE_SALES_ENABLED` restent faux.
