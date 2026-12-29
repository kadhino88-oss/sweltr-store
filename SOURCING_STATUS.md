# SWELTR — état du sourcing fournisseur
Mise à jour : 29 décembre 2026

## Mise à jour ciblée du 29 décembre 2026
- Chaussettes de remplacement vérifiées en lecture seule dans le compte CJ : PID `2412030748231604400`, produit « Winter Floor Socks Velvet Thicken Warm Coral Velvet Cute Socks Japanese-style Home Footwear Non-slip Socks ». Les deux variantes conservées sont noir (VID `2412030748231606000`, SKU `CJWZ223144309IR`) et blanc (VID `2412030748231606900`, SKU `CJWZ223144315OL`), taille unique indiquée par CJ, polyester, une paire. Prix fournisseur de ces variantes : 1,32 USD chacune.
- Stock CJ physique au dépôt Chine lors du contrôle : 9 noires et 11 blanches. Le reste affiché par CJ est du stock usine, exclu de la validation d’achat SWELTR. Ces quantités sont variables et seront relues au devis.
- Devis pour les codes postaux testés, pour une paire : CH 1201 — CJPacket Sensitive, 5–10 jours, 6,95 USD de transport ; US 10001 — CJPacket Ordinary, 4–9 jours, 6,69 USD ; CA M5V 2T6 — CJPacket Ordinary, 4–7 jours, 5,18 USD ; GB SW1A 1AA — CJPacket Ordinary, 4–9 jours, 4,35 USD. Ces prix et délais sont des estimations par code postal et ne garantissent pas le même résultat pour une autre adresse.
- La fiche SWELTR des chaussettes a été reliée à ces variantes et à des images locales correspondantes. Prix public conservé à 10,00 CHF. Le Kit Grand Froid utilise désormais la variante noire de cette référence. Cela ne rend pas le kit commandable à lui seul : l’écharpe chauffante actuellement reliée au kit n’a pas de stock physique suffisant.
- Le portefeuille CJ affichait 0,00 USD au même contrôle. La boutique de production conserve ses gardes de vente fermées.

## Inventaire CJ authentifié du 13 décembre 2026
- Les 21 variantes reliées aux huit produits individuels et aux trois kits ont toutes un stock total positif : couverture 11 365 ; pyjama-plaid 10 486 ; chaussons (cinq pointures) 10 869 à 13 034 ; gants (cinq coloris) 10 049 à 14 554 ; écharpe 12 271 ; chaussettes 11 618 ; chauffe-mains brun 13 412 et blanc 11 023 ; ensemble thermique (cinq tailles) 10 444 à 14 950.
- Ces chiffres incluent le stock fournisseur. Seuls certains coloris de gants ont quelques unités en stock CJ ; la majorité des références n'est pas prépositionnée dans un entrepôt CJ. Le stock positif ne garantit donc ni une préparation immédiate ni une livraison dans le délai souhaité.
- Devis CJ vérifiés vers CH/FR pour des variantes précises : couverture 100 × 150 cm, chaussons brun 36–37 et pyjama-plaid vert armée proposent au moins une méthode estimée à 10 jours maximum. Pour le chauffe-mains brun et blanc, aucune méthode sous 10 jours n'est proposée vers CH/FR. Les autres tailles, coloris, produits et paniers composés restent à contrôler par destination.
- Aucun test de paiement n'a été entrepris dans cet inventaire. Les ventes restent fermées en production ; la disponibilité à la commande dépend encore du transport, du coût rendu, des documents applicables et du financement CJ.

## État vérifié le 7 décembre 2026
- Production au début de cette mise à jour : le déploiement `e0f5874` était READY sur https://sweltr-store-five.vercel.app ; accueil, boutique, catalogue et panier répondaient HTTP 200.
- Les API de devis et de checkout restent fermées tant que les validations de lancement ne sont pas présentes. Aucun achat, paiement ou envoi réel n’a été effectué.
- L’accès CJ demande une nouvelle validation humaine. Les références, stocks et devis fournisseur doivent être recontrôlés dans le compte avant de rendre d’autres articles commandables.
- La limite de livraison appliquée par le checkout est une estimation maximale annoncée de 10 jours par destination. Ce n’est pas une garantie de réception ; si aucun transporteur ne respecte cette limite pour le panier choisi, le devis et le checkout restent fermés.

## Contrôle de lancement du 13 novembre 2026
- Les 26 images actuellement utilisées ont été copiées dans `public/images/catalog/` et les 44 références des catalogues ont été remplacées par des chemins locaux. Les images montrent les bons articles, mais certaines photos contiennent encore les marquages du fabricant visibles sur le produit.
- Les prix confirmés des kits restent 36,99 CHF, 52,99 CHF et 62,99 CHF. Les prix unitaires gants 36,99 CHF, écharpe 16,00 CHF et chaussettes 10,00 CHF reprennent l’écart exact entre les prix des kits ; leur marge fournisseur et leur éligibilité logistique restent à confirmer.
- Le checkout de production n’est pas ouvert : `STORE_SALES_ENABLED` est absent des variables du projet. Le code bloque désormais les paiements en mode test comme en mode réel sans activation explicite.
- Le code recalcule le stock et le prix d’achat des variantes, choisit un transporteur disponible par destination et refuse le devis si son délai estimé maximal dépasse 10 jours. La disponibilité et le transporteur sont revérifiés au webhook. Si la vérification post-paiement échoue, le code lance un remboursement idempotent.
- Le compte CJ a été rouvert via la connexion Google. Le solde fournisseur doit être approvisionné avant de financer des commandes réelles. Les références CJ actuellement reliées au catalogue SWELTR et les transports par destination doivent encore être validés avant l’ouverture des ventes.
- `STORE_SALES_ENABLED` et `CJ_PAYMENT_FLOW_VALIDATED` sont absents des variables de production ; la vente reste donc fermée. Aucun paiement, achat ni envoi réel n’a été effectué.
- Les références enregistrées dans le catalogue doivent être vérifiées en direct : le contrôle de nom du produit, stock, coût et délai fait désormais échouer le devis si une VID ne correspond pas à l’article attendu.

## Objectif non négociable
Conserver les huit produits actuellement présents dans la collection hiver. Ne pas ajouter de catégories. Ne jamais déclarer un produit prêt à vendre sans référence exacte, variante, stock, frais/délai d'expédition et conformité vérifiés.

## État du dépôt et du site
- Dépôt : https://github.com/kadhino88-oss/sweltr-store
- Branche de référence actuelle : `main` (ne pas se baser sur l'ancienne branche `sweltr-catalogue-7-products` sans comparer les commits).
- Catalogue : `lib/winter-products.ts`
- Client API CJ : `lib/cj.ts`
- Route admin existante : `app/api/admin/find-vid/route.ts`
- Site de production indiqué dans le dépôt : https://sweltr-store-five.vercel.app
- Expédition visée à l’international, notamment aux États-Unis, au Canada et au Royaume-Uni. Les méthodes, coûts et délais CJ restent propres au produit et à la destination ; ne pas appliquer le devis CH de la couverture aux autres pays.
- Contrôles du 7 décembre 2026 : l’accueil, la boutique, le catalogue et le panier de production répondent HTTP 200 ; le déploiement de `main` est READY.
- Une tentative de lecture d'une route de déploiement protégée par Vercel a été refusée par l'authentification du déploiement. Aucun secret n'a été contourné.
- La route CJ existante exige `x-admin-secret` et ne cherche que dans `product/myProduct/query`. Sans accès autorisé au secret, le stock réel et les VID ne peuvent pas être interrogés à partir de cette route.

## Les huit produits actuellement au catalogue
1. `plaid-velours-bulle` — couverture velours à bulles.
2. `pyjama-plaid` — pyjama-plaid géant.
3. `bottes-plaid` — chaussons fourrés.
4. `gants-thermiques-hiver` — gants d’hiver.
5. `echarpe-chauffante` — écharpe chauffante USB.
6. `chauffe-mains` — chauffe-mains rechargeable.
7. `sous-vetements-thermiques` — ensemble haut + pantalon.
8. `chaussettes-thermiques` — chaussettes d’hiver.

## Résultats vérifiables des recherches publiques

### Couverture velours à bulles — fiche correspondante, stock et expédition confirmés pour une configuration CH
- Fiche CJ : https://cjdropshipping.com/product/soft-wind-bubble-velvet-blanket-warm-solid-rabbit-fur-blankets-double-sided-thickening-cover-throw-warm-fur-blanket-p-2410100547241617300.html
- SKU : `CJCS215603101AZ`. Correspondance visuelle avec l’image déjà utilisée sur SWELTR.
- CJ annonce une couverture en polyester, effet fausse fourrure façon lapin, double face épaissie, emballage 1 ou 2 pièces. Options affichées : 10 coloris et 7 dimensions, de 70×100 à 230×250 cm.
- Prix public CJ affiché entre 1,34 et 14,18 USD selon les variantes. Le prix SWELTR reste celui déjà validé : 49,99 CHF.
- Relevé d’inventaire transmis par le client le 02.11.2026 : 12’681 unités affichées (CJ : 0 ; Factory : 12’681) pour la configuration consultée. La taille et le coloris sélectionnés n’étaient pas indiqués ; le stock peut évoluer.
- Transport vers CH transmis par le client : YunExpress Ordinary disponible, traitement estimé 1–4 jours pour 55,7 % des commandes, livraison estimée 8–15 jours, frais affichés à 12,45 USD pour la configuration consultée. Ce coût peut varier selon la taille et le conditionnement.
- Le client confirme que le stock et l’expédition ont été consultés pour les deux articles documentés ici. Pour cette configuration de couverture vers CH, l’estimation CJ de 8–15 jours dépasse la limite SWELTR de 10 jours : elle ne peut pas produire de devis achetable tant qu’une autre méthode conforme n’est pas confirmée. La fiche SWELTR conserve le prix public de 49,99 CHF. Les données CH ne sont pas des tarifs mondiaux.

### Chaussettes thermiques et écharpe chauffante — fiches candidates, lien exact au SKU SWELTR non établi
- Une fiche CJ de chaussettes polaire indique une paire, taille unique, 8 couleurs, polyester et semelle antidérapante : https://cjdropshipping.com/product/winter-warm-fuzzy-coral-fleece-socks-women-men-velvet-thickened-home-sleepping-floor-socks-p-1732222258162585600.html
- Cette fiche affiche le stock « -- » et son SKU (`CJWZ191410901AZ`) n’est pas la référence actuellement reliée au kit SWELTR ; ne pas l’utiliser comme confirmation du produit vendu.
- Une fiche publique d’écharpe chauffante USB indique trois réglages (42/48/55 °C), 5 V, 8 W, tailles 80×10 cm et batterie externe non incluse : https://cjdropshipping.com/product/usb-women-men-heating-scarf-temperature-scarf-3-gears-adjustable-usb-charging-heat-control-neck-warmer-for-cycling-camping-usb-heated-scarf---temperature-adjustable-heating-scarf-p-1707960135605702656.html
- La référence d’écharpe actuellement enregistrée dans `lib/data.ts` ne correspond pas de façon démontrée au SKU de cette fiche ; son stock public est « -- ». Ne pas publier ces caractéristiques comme celles de l’article du kit avant rapprochement exact.

### Pyjama-plaid géant — référence exacte rapprochée par l’image CJ
- Fiche CJ : https://www.cjdropshipping.com/product/hoodie-sweatshirt-with-big-pocket-tops-sweater-comfortable-loose-double-sided-fleece-thicker-wearable-blanket-p-1374599054109052928.html
- L’image principale est exactement la même que celle déjà utilisée sur SWELTR. SKU CJ : `CJWY105347801AZ`.
- CJ décrit un sweat à capuche en velours double face, matière principale annoncée à 80 % polyester. Taille unique : poitrine 156 cm, longueur 100 cm. Coloris : noir, gris, marron, bordeaux et bleu marine. Le conditionnement indiqué contient un sweat.
- Le client confirme stock et expédition pour cette référence. La page « Produits ajoutés » CJ affiche le SPU `CJWY1053478` à 1,98–11,24 USD et un stock agrégé de 651’764 ; la variante sélectionnée vert armée (SKU `CJWY105347816PK`), taille unique, 600 g, apparaît à 4,86 USD avec 10’486 unités. Ces stocks CJ ne sont pas synchronisés avec SWELTR.
- Relevés CJ du 02.11.2026 pour cette variante vers la France : le tarif standard sélectionné affiche 11,24 USD de transport, 4,86 USD de produit (16,10 USD au total) et 12–50 jours selon CJPacket EUB ; l’option CJPacket Ordinary I affiche 11,24 USD et 8–18 jours. L’option DHL Official est disponible à 44,30 USD de transport, 49,16 USD au total et 4–7 jours. Le délai DHL correspond à l’objectif SWELTR de 10 jours pour cette configuration, mais le tarif élevé doit être intégré au calcul de marge avant toute ouverture de vente.
- Autres devis CJ observés pour la même variante, quantité 1 : Royaume-Uni — YunExpress Clothing Line 8,08 USD, total fournisseur 12,94 USD, estimation 4–6 jours pour 49 % des colis puis 7 jours pour 38 % et 8+ jours pour 13 % ; DHL Official 63,63 USD, total 68,49 USD, estimation 3–7 jours. Canada — CJPacket Ordinary 10,77 USD, total 15,63 USD, estimation 4–7 jours pour 66 %, 8–9 jours pour 26 % et 10+ pour 8 %. États-Unis — LuWei Ordinary US 12,85 USD, total 17,71 USD, estimation 5–11 jours pour 62 % ; CJPacket Ordinary 13,74 USD, total 18,60 USD, estimation 4–9 jours pour 62 %, 10–12 jours pour 31 % et 13+ pour 7 %. Ces estimations et coûts peuvent évoluer ; seuls les tarifs avec délai documenté sont consignés, sans promesse générale de 10 jours hors France.
- La fiche SWELTR conserve son prix public existant de 44,99 CHF. Les coûts fournisseur ci-dessus sont internes, pas des prix à montrer aux clients.

### Chaussons — références similaires repérées, sans correspondance exacte vérifiée
- CJ propose plusieurs chaussons pelucheux avec pointures et stocks variables, mais les fiches consultées ne prouvent pas que la paire fantaisie montrée sur SWELTR est la même variante. Garder les détails et le stock en attente d’une correspondance exacte.

### Gants chauffants — piste publique distincte, non rapprochée du kit
- Fiche CJ : https://cjdropshipping.com/product/rechargeable-heated-gloves-p-18B762E9-2F4C-4244-B64E-5404E02EA7EA.html
- La fiche décrit une paire tricotée, couleurs khaki/rouge et environ 4 h de maintien en température ; le SKU public affiché est `CJNSFJST00039-Grey`, avec stock « -- ».
- Ce SKU n’est pas la variante déjà enregistrée pour les kits SWELTR : ne pas attribuer ces caractéristiques au produit du kit avant confirmation authentifiée.

### Ensemble thermique noir et épais — NON VALIDÉ
- Fiche CJ publique : https://cjdropshipping.com/product/winter-dralon-quick-hot-thermal-underwear-set-p-1694170605223944192.html
- SKU affiché sur la variante publique par défaut : `CJYD182864101AZ`
- Prix affiché : 6,27 USD ; poids annoncé : 520–560 g.
- La description cite des variantes noires, mais la variante chargée par défaut est café. La page publique affiche « Inventory: -- » et exige une connexion pour calculer l'expédition.
- Conclusion : piste de recherche uniquement. Ne pas publier cette référence tant que la variante noire précise, le stock et le coût livré ne sont pas vérifiés.
- Autre piste publique : https://cjdropshipping.com/product/plush-thermal-underwear-set-winter-keep-werm-p-CEA1A402-F09E-415A-B3F5-076A0ECAB5B4.html — 6,48–12,94 USD affichés, 340–700 g, mais la variante sélectionnée est gris foncé et le stock reste non indiqué. Ne répond pas encore au critère noir confirmé.
- Le modèle slimfit à 220 g/m² est écarté : il ne répond pas au critère d'un ensemble très épais.

### Écharpe chauffante USB — piste publique, non validée
- Fiche repérée : https://cjdropshipping.com/product/usb-women-men-heating-scarf-temperature-scarf-3-gears-adjustable-usb-charging-heat-control-neck-warmer-for-cycling-camping-usb-heated-scarf---temperature-adjustable-heating-scarf-p-1707960135605702656.html
- Prix public précédemment observé autour de 9,98 USD pour une variante grise ; le noir, le stock et la correspondance avec le produit actuel de SWELTR doivent être confirmés.

### Prix CJ relevés — autres produits (coût produit uniquement, pas le prix SWELTR)
- Couverture velours à bulles : CJ affiche 1,34–14,18 USD selon coloris, taille et quantité. Les frais de livraison vers CH relevés séparément sont de 12,45 USD pour la configuration transmise ; le total rendu dépend de la variante.
- Pyjama-plaid géant : la variante vert armée examinée coûte 4,86 USD ; DHL France revient à 44,30 USD de transport, soit 49,16 USD fournisseur avant éventuels frais/taxes. Ne pas comparer directement ce total en USD au prix public de 44,99 CHF : calculer le coût rendu et la marge après conversion, frais de paiement, taxes/douane et choix de facturation du transport avant d’ouvrir la vente.
- Ensemble thermique : références candidates à 6,27 USD et 6,48–12,94 USD, non équivalentes/confirmées. Écharpe chauffante : environ 9,98 USD observés auparavant pour une variante grise non rapprochée. Gants : la fiche candidate consultée ne publiait pas de prix/stock exploitable ; chauffe-mains et chaussons : pas de prix CJ apparié à une variante SWELTR confirmée. Ne pas transformer ces prix incomplets en fiches vendables.

### Autres articles
- Contrôle API CJ authentifié le 12 décembre 2026 : brun `2410160822341604700` (13 412 unités fournisseur) et blanc `2410160822341604800` (11 023), 5,80 USD pièce. Aucun transport sous 10 jours proposé vers CH ou FR pour ces deux variantes. Brun : US 5–11 jours / 7,66 USD, CA 13–18 jours / 9,11 USD, GB 13–18 jours / 6,21 USD pour les options les moins chères admissibles. Blanc : US 5–11 jours / 7,66 USD. Les délais sont des estimations CJ, non des garanties. Le site bloque CH/FR si aucune option conforme n’existe et vérifie à nouveau coût, stock, transport et solde CJ au devis. Prix public SWELTR fixé à 19,99 CHF hors livraison. Paiements clients maintenus fermés jusqu’à recharge du portefeuille CJ et validation du flux de paiement fournisseur.
- Couverture, pyjama-plaid, chaussons, gants et chauffe-mains : des images et/ou pistes publiques figurent déjà dans `lib/winter-products.ts` et les échanges de recherche, mais aucun coût livré CH/FR ni stock réel n'a été authentifié dans cette session.
- Les photos du pyjama-plaid ont été remplies sur la branche `main` au moment du dernier contrôle, mais la référence fournisseur exacte et la variante doivent encore être validées.

## Ce que CJ confirme sur l'expédition
- La documentation CJ précise que les frais et délais varient selon destination, poids, dimensions, attributs et canal logistique. Le calculateur public peut demander une connexion et donne une estimation ; le coût réel peut varier.
- Tutoriel CJ sur le calcul des frais/délais : https://cjdropship.com/fr/comment-v%C3%A9rifier-les-d%C3%A9lais-et-les-frais-d%27exp%C3%A9dition-sur-cj/
- Documentation API officielle produits/variantes : https://developers.cjdropshipping.com/en/api/api2/api/product.html

## Prochaines actions, dans l'ordre
1. Obtenir un résultat authentifié depuis l'API CJ via la configuration sécurisée existante, sans afficher ni demander les secrets dans le chat.
2. Pour chaque produit : récupérer le product ID, les VID des variantes exactes, les couleurs/tailles, le stock et le prix fournisseur.
3. Calculer séparément l'expédition vers CH et FR avec le poids/dimensions et une méthode de transport disponible ; noter méthode, délai estimé et coût.
4. Pour l'ensemble thermique, ne garder que du noir confirmé et une vraie doublure chaude/polaire confirmée par fiche ou photos détaillées. Ne pas substituer un modèle fin.
5. Contrôler les exigences de conformité pour les produits électriques/chauffants et batteries avant vente.
6. Calculer le coût rendu, puis la marge après livraison, frais de paiement, taxes/douane et retours potentiels.
7. Ne modifier les fiches produits qu'après validation ; vérifier ensuite build et déploiement.
8. Ne pas activer le paiement automatique CJ. Le code protège les paiements derrière `CJ_PAYMENT_FLOW_VALIDATED`; ne pas modifier cette garde sans test complet.

## Statut synthétique
- Page de production : répond HTTP 200 lors des contrôles du 7 décembre 2026 ; checkout fermé par les gardes de lancement.
- Sept produits conservés.
- Stocks et expéditions : relevés documentés pour la couverture vers CH et une variante du pyjama-plaid vers FR/UK/CA/US ; les autres produits et destinations ne sont pas tous confirmés.
- Ensemble thermique noir épais : NON VALIDÉ.
- Aucun achat ni paiement fournisseur effectué.

## Mise à jour de sourcing du 29 décembre 2026 — variantes de chaussettes et d’écharpe

Contrôles en lecture seule via l’API CJ connectée. Ces observations sont ponctuelles et ne remplacent pas une vérification de stock au moment d’un devis ou d’une commande.

### Chaussettes thermiques
- Variantes SWELTR reliées aux nouvelles couleurs noires et blanches : noir `CJWZ223144309IR`, VID `2412030748231606000`, 9 unités CJ physiques ; blanc `CJWZ223144315OL`, VID `2412030748231606900`, 11 unités CJ physiques. Les stocks usine ne sont pas comptés comme stock CJ.
- Le prix affiché par SWELTR reste 10,00 CHF. Le kit Grand Froid emploie la variante noire.
- Les devis précédemment relevés respectent 10 jours pour les codes postaux contrôlés CH 1201, US 10001, CA M5V 2T6 et GB SW1A 1AA. Ils restent indicatifs et les frais sont recalculés à destination.

### Écharpe chauffante USB
- Fiche CJ exacte : https://www.cjdropshipping.com/product/heating-scarf-usb-electric-heated-neck-wrap-heating-pad-pain-relief-three-gear-temperature-control-neck-warmer-for-women-men-p-2410090540211619700.html ; PID `2410090540211619700` ; SKU produit `CJYD2155152`.
- Variantes noires et grises reliées à SWELTR : noir `CJYD215515203CX`, VID `2410090540221611000` ; gris `CJYD215515201AZ`, VID `2410090540221610200`. Au contrôle, chacune avait 1 unité physique CJ en Chine. Les grandes quantités affichées provenaient du stock usine et ne sont pas considérées disponibles.
- Prix fournisseur observé : 4,53 USD par variante. Le prix public SWELTR reste 16,00 CHF. Le kit Duo et le Kit Grand Froid utilisent le noir. Avec une seule unité noire observée, ces kits ne peuvent pas être considérés comme approvisionnables en volume et tout devis/commande doit refaire un contrôle de stock.
- La fiche indique une alimentation de 5 V, une puissance de 4 W, trois réglages de température annoncés à 42, 48 et 55 °C, et un colis contenant une écharpe. La source USB n’est pas incluse. Ces données sont reprises comme caractéristiques fournisseur, sans promesse médicale. Entretien et précautions doivent suivre la notice fournie avec l’article.
- Devis de fret combiné CJ observés le 29 décembre 2026. Pour une unité de chaque ligne du kit, les coûts sont des estimations fournisseur en USD et les délais sont des plages estimées.

| Panier testé | CH 1201 | US 10001 | CA M5V 2T6 | GB SW1A 1AA |
| --- | --- | --- | --- | --- |
| Écharpe noire seule | CJPacket Sensitive, 5–10 jours, 8,02 USD | CJPacket Ordinary, 4–9 jours, 7,80 USD | CJPacket Ordinary, 4–7 jours, 5,72 USD | CJPacket Ordinary, 4–9 jours, 4,95 USD |
| Duo, gants beige + écharpe noire | CJPacket Sensitive, 5–10 jours, 9,68 USD | YunExpress Ordinary, 4–7 jours, 9,13 USD | CJPacket Ordinary, 4–7 jours, 6,57 USD | YunExpress Ordinary, 4–7 jours, 5,84 USD |
| Kit Grand Froid, gants beige + écharpe noire + chaussettes noires | CJPacket Sensitive, 5–10 jours, 12,17 USD | YunExpress Ordinary, 4–7 jours, 11,40 USD | CJPacket Ordinary, 4–7 jours, 7,92 USD | YunExpress Ordinary, 4–7 jours, 7,25 USD |

Ces simulations montrent des options de fret sous 10 jours estimés pour quatre codes postaux de test uniquement. Elles ne valident pas tous les pays, adresses, taxes, coûts de change, frais Stripe ou la marge nette. Les quantités physiques disponibles restent très basses. Le checkout de production et les ventes demeurent fermés.
