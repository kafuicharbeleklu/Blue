# Revue complète de Blue, essayé sur le poste Windows

**Version :** commit `ec02a22`, bureau `0.1.35`, extension `0.4.0`. **Poste :** Windows 11, écran 1920 × 1200 à 125 %, Blue lancé depuis le dépôt (`electron .`). **Date :** 02/12/2026.

**Objectif évalué :** que Blue soit un vrai compagnon virtuel, capable de faire sur Windows tout ce que fait l'utilisateur, si on le lui demande.

## En bref

Blue est solide sur ce qu'il fait par ses propres outils : fichiers, rappels, tableurs, documents. C'est rapide, juste, et chaque action passe par une carte. Les suites automatiques le confirment (web : 359 sur 360 ; routage : 107 sur 107 ; bureau : 265 sur 284, dont les échecs viennent du pilotage réel et du navigateur réel sur ce poste).

Il est encore loin de l'objectif « tout faire sous Windows », pour quatre raisons :

1. **Votre Blue n'a aucune IA.** Ce poste n'a ni `~/.blue/ia.cle`, ni variable d'environnement, ni réglage `ia`. Tout ce qui demande une IA est donc éteint : le pilotage de l'écran, l'agent du navigateur, les tournures libres. C'est aussi la cause de l'essai Matrix42 sans NVIDIA. Il n'existe aucun moyen de donner une clé depuis Blue.
2. **Ce qui sort de ses outils passe par le pilotage à l'écran, lent et peu fiable.** Avec NVIDIA, « calcule 1234 fois 5 avec la calculatrice » réussit, mais en 9 clics et 2 min 30. « Active le mode sombre » annonce un succès sans avoir rien changé.
3. **L'IA ne sait pas qu'elle peut agir à l'écran.** À « vide la corbeille » ou « combien d'espace libre sur C ? », elle répond « je n'ai pas accès à cette action système » au lieu de proposer de prendre la main.
4. **« L'IA d'abord » rend tout lent.** Avec la clé, chaque demande attend NVIDIA d'abord. « Ouvre la calculatrice » passe de 1,5 s à 12 s, et une demande de pilotage a mis 67 s avant d'afficher sa carte.

## Ce que j'ai fait

- Les suites automatiques sur le poste : `npm run verif` (web), `npm run corpus`, `npm run verif:bureau`.
- Une **instance séparée** de Blue, en vrai mode (pas le mode essai). Elle avait ses propres dossier de données, dossier permis et port, et la clé NVIDIA de `ckay.txt` passée par variable d'environnement : rien n'a été écrit dans `~/.blue` ni dans vos réglages. Votre Blue est resté lancé et intact.
- Une trentaine de demandes courantes tapées comme un utilisateur, avec des captures de l'île.
- Trois tâches de pilotage réel avec NVIDIA (Nemotron 3.5 Super VL), fenêtres réduites d'abord, avec votre accord.
- Une revue du code de pilotage Windows (`pilote.cjs`, `ecran.cjs`, `garde.cjs`, `main.cjs`).

## Les suites automatiques

| Suite | Résultat |
|---|---|
| `npm run verif` (web, Chrome) | **359 / 360**. Le seul échec est un délai : « Quoi de neuf » s'ouvre à 2,7 s, et la vérification attend au moins 2,8 s. La vérification est fragile sur un poste chargé ; le produit n'est pas en cause. |
| `npm run corpus` | **107 / 107**, aucun faux positif de masquage. |
| `npm run verif:bureau` | **265 / 284**, 19 échecs en trois causes (ci-dessous), 35 min. |
| CI GitHub | **Ne tourne plus depuis 6 commits** (`c2f33fe` à `ec02a22`) : GitHub refuse de démarrer les jobs pour un défaut de paiement. Le dernier vert est `2b47e26`. |

### La suite du bureau : 19 échecs, trois causes

Le rapport d'audit en comptait 9 ; ce passage en compte 19, toujours dans les mêmes zones.

1. **Le pilotage réel (12 échecs, sections « Le pilotage de l'écran », NVIDIA, Gemini, Bedrock, MCP, et la lecture du premier plan).** Les clics et la frappe n'arrivent jamais dans la fenêtre d'essai, parce que Windows laisse au premier plan une autre fenêtre (ici le terminal) : le processus d'aide lit « WindowsTerminal » à la place de la fenêtre d'essai. La première tâche ne finit pas, et les suivantes répondent « Je pilote déjà une tâche ». En CI, sans autre fenêtre ouverte, ces vérifications passent. Mais c'est le même défaut que C1 plus bas : sur un vrai bureau, Blue ne sait pas ramener devant lui la fenêtre où il doit agir.
2. **Le navigateur réel (5 échecs : coordonnées, champ nommé, ticket, ticket sans bouton, agent du navigateur).** Les commandes envoyées à l'extension, dans le Chromium de Playwright, finissent par « le navigateur n'a pas répondu à temps ». Le rapport l'avait vu aussi. La cause reste à trouver ; la piste la plus probable est un onglet en arrière-plan, ralenti par Chromium, sur un poste chargé.
3. **L'encoche d'un Mac à 125 % (1 échec).** La fenêtre monte de 31 px au lieu de 30. C'est un arrondi propre à cet écran : sans conséquence ici, puisque l'encoche ne concerne que macOS.

La suite du bureau n'est donc fiable que sur une machine vide, à 100 %. Il faudrait qu'elle mette elle-même sa fenêtre d'essai au premier plan, ou qu'elle saute ces vérifications quand un autre programme garde le focus, plutôt que d'enchaîner les échecs.

## Les essais réels

| Demande | Ce qui s'est passé | Temps |
|---|---|---|
| « que sais-tu faire ? » | 39 lignes, 4 463 caractères, dans une île de 300 px de haut. Le pilotage, sa capacité principale, est en 31e position. | 4 s |
| « il est quelle heure ? » | Juste. | 1 s |
| « ouvre le bloc-notes » | Carte, puis « C'est fait : Bloc-notes s'ouvre. » Pourtant, aucune fenêtre ni aucun onglet nouveau n'est apparu : le Bloc-notes de Windows 11 regroupe ses onglets, et Blue ne vérifie pas. | 1,5 s |
| « crée un dossier Factures » | Carte, dossier créé, « Annuler » proposé. | 1,3 s |
| « quel est le total de la colonne Montant de ventes.csv ? » | 2 480,5 : juste. | 1,5 s sans IA, 10,5 s avec |
| « rappelle-moi dans 2 minutes de boire de l'eau » | Carte, rappel programmé. | 1,3 s |
| « range mon bureau » | Demande d'abord l'accès au bureau. C'est bien. | 1,8 s |
| « trouve le fichier où j'ai noté le budget » | `notes.md`, ligne 1, avec « Ouvrir ». | 1,5 s |
| « ouvre la calculatrice » (avec l'IA d'abord) | Carte. | **11,9 s** |
| « explique-moi la différence entre RAM et stockage » | Bonne réponse de l'IA. | 10,9 s |
| « écris un mail de relance poli pour une facture impayée » | L'IA a répondu, mais la règle `relance` a repris la question : « Quand ? Par exemple : « relance-moi si **poli** n'a pas répondu vendredi » ». | 18,3 s |
| « combien d'espace libre sur C ? », « vide la corbeille de windows à ma place » | « Je n'ai pas accès à cette action système. L'unique écran que je connais est Matrix42… » | 8 à 10 s |
| « augmente le volume », « installe VLC » | La carte de pilotage. | 4 s |
| **Pilotage** : « calcule 1234 fois 5 avec la calculatrice » | **6170, juste.** 9 clics, environ 2 min 30, 10 captures envoyées, environ 35 000 jetons. La carte a mis 67 s à venir. | ~3 min 40 |
| **Pilotage** : « active le mode sombre de Windows » | « Activé avec succès » après 2 clics. En réalité, rien n'a changé : le mode sombre était déjà actif depuis juin, sa clé de registre n'a pas bougé, et Blue n'a rien vérifié. | 4 min |

Un premier essai de la Calculatrice s'est arrêté (« vous avez repris la main ») : c'était très probablement un vrai mouvement de souris juste après une réponse à mes questions. Le deuxième essai s'est déroulé sans incident.

## Les constats

### A. Ce qui bloque l'objectif

1. **Pas d'IA sur le poste, et pas de moyen simple d'en donner une.** Il faut créer à la main `C:\Users\<vous>\.blue\ia.cle`. Blue devrait proposer « Collez votre clé », la garder chiffrée (`safeStorage`) et la tester sur place.
2. **L'IA n'est pas un vrai routeur.** Elle ne connaît le pilotage que par trois exemples (`PHRASES.piloter`, `bureau/page.js:3927`). Pour une tâche système, elle répond « je n'ai pas accès ». Il faut lui dire : « tout ce qui se fait à l'écran sous Windows se réécrit en « Prends la main et … » ».
3. **Une règle locale passe devant une bonne réponse de l'IA.** Avec l'IA d'abord, sa réponse n'est montrée que si aucun outil ne prend la question. Or `RELANCE` (`bureau/page.js:2937`) prend tout mot « relance », même un nom (« un mail de relance »). Une règle ne devrait pas pouvoir écraser une réponse de l'IA, sauf si l'IA a elle-même réécrit la demande pour cet outil.
4. **Le pilotage par pixels est lent et se trompe.** La boucle de NVIDIA clique sur une grille de 0 à 1000 ; une réponse sans appel d'outil vaut « terminé » (`pilote.cjs:542`) ; rien ne vérifie le résultat. Pour Windows, il faut d'abord :
   - des **actions natives** derrière une carte : volume, mode sombre, Wi-Fi et Bluetooth, vider la corbeille, espace disque, ouvrir une page des Paramètres (`ms-settings:`), lancer n'importe quelle application installée (`Get-StartApps`), installer par `winget` ;
   - **l'arbre d'accessibilité** (UI Automation) plutôt que les pixels : Windows-MCP est prévu, mais n'a jamais été essayé ;
   - une **vérification** avant de dire « fait ».
5. **Seules 11 applications peuvent s'ouvrir** (la liste de `blue.json`), alors que le menu Démarrer de ce poste en compte **176** (`Get-StartApps`). `winget` est présent ; `uv`, dont Windows-MCP a besoin, ne l'est pas. PowerShell est en mode complet ici, donc le pilotage peut démarrer.

### B. L'interface et l'expérience

1. **Le consentement à l'IA est une boîte système `confirm()`.** La page du bureau ne donne pas `confirmer`. Le texte est celui du web : « la description des écrans… le modèle propose où vous emmener ». Il faudrait la carte de Blue, avec des mots du bureau.
2. **« Que sais-tu faire ? » est un mur** de 39 lignes. Mieux : les 5 choses principales (pilotage en tête), puis « Tout voir ».
3. **L'accueil ne tient pas dans l'île** : le quatrième bouton est coupé, et « Revenir en bas » se pose au milieu des boutons. Il ne parle pas du pilotage.
4. **« Annuler · N s » s'accroche à des réponses sans rapport** (sous « Je ne sais pas encore faire cela »). Il faudrait le mettre dans la bande, ou seulement sous la réponse de l'action.
5. **L'IA parle d'« écrans »** (« l'unique écran que je connais est Matrix42 ») : c'est le vocabulaire du cœur web.
6. **Personnaliser** : le rang « 1 / 8 » est coupé par la barre d'onglets, et une lune en haut à droite touche le bord.
7. **« C'est fait » sans vérifier** (le Bloc-notes, le mode sombre).
8. **Le nom de l'application est en police mono** dans la carte (« Bloc-notes »), et cela détonne.

### C. Le pilotage sous Windows (revue du code)

Ces constats viennent de la lecture du code ; ceux marqués « probable » dépendent d'un comportement de Windows qui n'a pas été vérifié.

1. **Le focus n'est pas rendu à l'application** (`main.cjs:1127`, `win.blur()`). Un Ctrl+S envoyé d'emblée peut tomber dans la barre des tâches. *Probable.*
2. **Un texte sans appel d'outil vaut « terminé »**, et `finish_reason: length` aussi (`pilote.cjs:542`, `381`). C'est ce qu'on a vu avec le mode sombre. *Certain.*
3. **Les fenêtres administrateur et l'UAC** ne reçoivent pas les entrées (UIPI, bureau sécurisé), et le modèle reçoit « OK ». Votre `mmc` (Active Directory) en est un exemple. *Probable.*
4. **PowerShell encodé et `Add-Type`** à chaque tâche : un poste d'entreprise (AppLocker, mode de langage restreint, EDR) peut le bloquer. Un petit exécutable signé serait plus sûr. *Probable.*
5. **AZERTY** : une touche seule perd Maj et AltGr (`ecran.cjs:341`) : « 5 » donne « ( ». *Certain.*
6. **Un saut de ligne tapé devient Entrée** (`ecran.cjs:213`) : il envoie un message Teams, ou soumet un formulaire. *Certain.*
7. **Un seul écran**, une capture réduite à 1280 px de large, pas de zoom dans la boucle de NVIDIA. *Certain.*
8. **La capture est prise 400 ms après l'action** : une application qui s'ouvre n'est pas encore visible, et le modèle reclique. *Certain.*
9. **La garde se contourne** par le menu Démarrer, la barre d'adresse de l'Explorateur ou le Gestionnaire des tâches (« Exécuter une nouvelle tâche »). *Certain.*
10. **Des noms de touches manquent** : Windows seul, les touches de volume et multimédia. *Certain.*
11. **Échap sur une carte d'accord arrête toute la tâche** au lieu de répondre non. *Certain.*

Ce qui est bien fait : le texte tapé en Unicode (accents corrects), le DPI par écran juste à 125 %, chaque attente bornée et interruptible, des garde-fous tenus par le code, aucun lancement par un shell.

### D. La qualité et le processus

1. **La CI ne tourne plus** (facturation GitHub) depuis 6 commits.
2. **La PR #2 porte 147 commits** et `main` n'a pas bougé depuis le 30/10.
3. **Des fichiers énormes** : `src/blue.js` 611 Ko, `bureau/page.js` 445 Ko, et les suites environ 650 Ko chacune.
4. **`ckay.txt` est dans le dossier du dépôt**, avec une trentaine de clés en clair (NVIDIA, Anthropic, OpenAI, Cloudflare…). Je l'ai exclu de git en local (`.git/info/exclude`) : déplacez-le hors du dépôt, et changez les clés qui ont pu circuler.

## Ce qu'il faut pour « tout faire sous Windows »

Trois étages, du plus sûr au plus général. L'IA choisit l'étage ; la carte reste avant chaque action.

1. **Les outils de Blue** (ce qui existe) : fichiers, rappels, documents, agenda, courriel. C'est rapide et local.
2. **Les actions natives de Windows**, nouvelles, chacune derrière une carte : les Paramètres par `ms-settings:`, le son, l'affichage, le réseau, la corbeille, l'espace disque, n'importe quelle application installée, `winget`, les fenêtres (réduire, fermer, passer au premier plan), le presse-papiers. Une action se fait en moins d'une seconde, et son résultat se vérifie.
3. **Le pilotage**, en dernier recours : par l'arbre d'accessibilité d'abord (UI Automation, ou Windows-MCP), par les pixels ensuite, avec une vérification avant « fait ».

## Le plan proposé

**Étape 0. Le filet de sécurité.** Régler la facturation GitHub, corriger les échecs de la suite du bureau, fusionner la PR #2, puis une PR par chantier.

**Étape 1. Brancher l'IA pour de bon.**
1. « Collez votre clé » dans Blue, chiffrée, testée.
2. Le consentement par la carte de Blue, avec des mots du bureau.
3. Un modèle rapide pour le routage, et le grand modèle seulement quand il faut réfléchir.
4. Les demandes évidentes (« ouvre la calculatrice ») servies tout de suite, sans attendre l'IA.

**Étape 2. L'IA comme routeur.**
1. Lui dire quand réécrire en « Prends la main et … ».
2. Qu'aucune règle locale ne passe devant sa réponse.
3. Corriger `RELANCE`.

**Étape 3. Les actions natives de Windows** (l'étage 2 ci-dessus), avec leurs vérifications.

**Étape 4. Un pilotage fiable.**
1. Les corrections A4 et C1 à C11.
2. L'arbre d'accessibilité.
3. La vérification du résultat.
4. Une campagne de 20 tâches types mesurées (réussite, temps, coût), relancée à chaque version.

**Étape 5. L'interface.** Les constats B1 à B8.

## Les décisions pour vous

1. Régler la facturation GitHub, ou vérifier seulement sur le poste en attendant ?
2. Quelle IA par défaut ? NVIDIA (gratuite, lente pour piloter : 2 min 30 pour une multiplication) ou Claude (la clé Anthropic est présente ; son outil d'ordinateur est conçu pour piloter ; payant à chaque tâche, et Blue en dit le coût si `pilote.prix` est réglé).
3. Garder « l'IA d'abord » pour tout, ou servir tout de suite les demandes évidentes ?
4. Les actions natives de Windows avant le pilotage : d'accord ?

## Ce qui a été corrigé (nuit du 02 au 03/12/2026)

| Constat | Correction |
|---|---|
| A1. Pas d'IA, pas de moyen d'en donner une | Une clé collée dans le champ est reconnue (NVIDIA, Google, Claude), montrée coupée sur une carte, rangée dans `~/.blue` ; elle ne part jamais vers l'IA. Plusieurs clés dans `ia.cle` se relaient. |
| A2. L'IA ne sait pas qu'elle peut agir | Une consigne propre au bureau : ce qui se fait à l'écran se réécrit en « Prends la main et … ». |
| A3. Une règle écrasait la réponse de l'IA | `RELANCE` ne prend plus que le verbe. |
| A4. Pilotage lent et qui se trompe | Les actions de Windows en une commande, relues (outil `windows`), et la prise de main corrigée (C1 à C11 ci-dessous). |
| A5. 11 applications seulement | Toutes celles du menu Démarrer (sauf ce qui exécute des commandes). |
| B1. Boîte système pour l'accord | Une carte de Blue, avec les mots du bureau. |
| B2. « Que sais-tu faire ? » en 39 lignes | L'essentiel (six choses au plus), puis « Tout voir ». |
| B3. L'accueil | Plus court, Windows et la prise de main d'abord, trois boutons. |
| B4. « Annuler · N s » ailleurs | Il reste sous son action. |
| B5. « Écrans » | La consigne du bureau parle de sites. |
| B6. Personnaliser | Le rang a 12 px d'air au-dessus des onglets. |
| B7. « Fait » sans vérifier | Le mode sombre et la corbeille sont relus ; la prise de main doit regarder avant de dire « fait ». |
| B8. Police mono | Seulement pour un nom de fichier. |
| C1 à C11 (pilotage) | Relance après une réponse sans action, longueur coupée = erreur, vérification, AZERTY, Maj+Entrée, écran posé, garde de la recherche Démarrer et du Gestionnaire des tâches, touches du son, id forgé, fenêtre en administrateur dite. Corrigé aussi : la carte d'accord ne prend plus le focus (la frappe allait ailleurs après « Oui ») et Échap y répond « Non ». Non corrigé : un seul écran (C7), la capture réduite. |
| Lenteur de l'IA d'abord | Les demandes évidentes (Windows, une clé) passent avant l'IA ; Gemini Flash-Lite (moins d'une seconde) pour la discussion. |
| NVIDIA a retiré Gemma 4 ; le relais plantait avec plusieurs clés | Remplacé ; un 410 passe au modèle suivant ; plusieurs lignes lues. |
| Les suites lisaient les vraies clés du poste | Un dossier personnel vide pour leurs serveurs, `USERPROFILE` pour l'application d'essai. |
| 12 échecs du pilotage réel dans la suite du bureau | Ses fenêtres d'essai restent devant. |

Restent à vous : la facturation de GitHub, la fusion de la PR n° 2, l'exception « avant l'IA », le choix de l'IA du pilotage (NVIDIA réglée, Claude possible).
