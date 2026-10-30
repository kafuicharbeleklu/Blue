# Plan : le personnage, le bureau, la qualité

Décidé le 30/10/2026 avec le propriétaire : les améliorations 1 (le personnage), 4 (le bureau) et 5 (la qualité et la sécurité), suivies de bout en bout. On commence par la qualité, pour avancer ensuite sur une base vérifiée partout.

Chaque étape suit les mêmes règles :
- **un commit par étape**, avec une vérification qui échoue sur le code d'avant et passe après (`verif/verif.cjs` ou `verif/bureau.cjs`) ;
- **ce qui se voit passe d'abord par le propriétaire** : une planche d'images ou l'aperçu en direct, puis le commit seulement s'il valide ;
- **une branche et une pull request par phase**, CI verte avant la fusion ;
- `CLAUDE.md` et `README.md` sont tenus à jour au fil des étapes, et la case de l'étape est cochée ici.

## Phase A · La qualité et la sécurité

- [x] **A1. La CI de la pull request n° 1.** Lancer la CI sur Chromium, Firefox, WebKit et le bureau sous Linux. C'est le premier essai sous Firefox et WebKit : corriger chaque échec à sa cause, sans désactiver de vérification. Fini quand tout est vert.
- [x] **A2. Le bureau sous Windows et macOS dans la CI.** Ajouter `windows-latest` et `macos-latest` au travail `bureau` de `.github/workflows/verif.yml` (sans `xvfb-run`). Adapter ce qui dépend du système dans `bureau/main.cjs` et `verif/bureau.cjs` : la corbeille, le démarrage avec la session (Windows : `app.setLoginItemSettings`), les chemins en `\` et les lecteurs (`C:`), le refus des chemins qui sortent des dossiers permis (`..`, liens, chemins UNC `\\serveur`).
- [x] **A3. La revue de sécurité du bureau.** Relire chaque canal entre la page et le processus principal (`preload.cjs`, `main.cjs`) : les arguments vérifiés côté principal, les tailles, les chemins, `shell.openExternal` limité aux destinations, la politique de sécurité du contenu de `page.html`, l'interdiction de naviguer ou d'ouvrir une fenêtre. Chaque faille trouvée devient une vérification dans `verif/bureau.cjs`.
- [ ] **A4. `NOTICE.md`.** Recopier la ligne de droits exacte du dépôt de Coucou. **Il faut l'adresse du dépôt de Coucou** : le propriétaire la donne, ou je la cherche et il la confirme.
- [x] **A5. La fusion.** Le propriétaire fusionne la pull request n° 1 ; la branche de travail repart de `main`.

## Phase B · Le personnage

- [x] **B1. Un visage triste et un visage fâché nets.** Un outil `outils-image/expressions-blue.py` tire de `Blue.png` des sourcils plus inclinés (triste : relevés au centre ; fâché : froncés vers le nez), toujours ses propres sourcils, inclinés et resserrés, jamais redessinés. La bouche triste est sa propre bouche retournée, plus étroite ; la fâchée, une ligne serrée et un peu de travers. Planche de validation : neutre, triste, fâché, de face et la tête tournée. Vérification : l'angle des sourcils et la courbure de la bouche franchissent un seuil dans chaque humeur.
- [x] ~~**B2. Un voile de face, symétrique.**~~ *Abandonné le 30/10/2026 (décision déléguée par le propriétaire) : le voile est un ruban torsadé qui passe en biais devant le corps ; une moitié en miroir fait un « V » au milieu, et décaler ses colonnes fait onduler la bande avant et ouvre un jour à droite. Sans le redessiner, il ne devient pas symétrique sans s'abîmer : le voile redressé actuel reste.*
- [x] **B3. Des réactions au contexte.**
  - **le soir** (après 21 h, l'heure du poste), il bâille plus tôt et s'endort plus vite ;
  - **le retour** sur l'onglet après plus de 10 minutes : un petit sursaut, puis un regard vers la personne ;
  - **après une écriture**, il regarde les éléments qui s'éclairent (`eclairer`), dans l'ordre.

  Une vérification par réaction, avec l'heure et l'absence simulées.

## Phase C · Le bureau

- [x] **C1. Les installateurs.** `electron-builder` dans `bureau/` : un installateur Windows (NSIS), une image macOS (dmg) et une AppImage Linux, construits par la CI quand une étiquette `bureau-v*` est poussée et joints à la publication GitHub. Sans signature au début : Windows et macOS afficheront un avertissement au premier lancement. **La signature est une décision du propriétaire** (certificat payant pour Windows, compte Apple Developer pour macOS). Les « fusibles » d'Electron sont coupés dans le paquet (pas de `RunAsNode`, ni de `NODE_OPTIONS`, ni d'inspecteur ; l'application ne se charge que depuis son archive `asar`), et la politique de sécurité ne permet plus que les fichiers de l'archive. Vérification : la CI installe le paquet construit et y relance `verif/bureau.cjs`.
  *Fait le 30/10/2026 : `electron-builder` 26.17.0 et Electron 43.8.3 (43.7.7 avait une faille, GHSA-jr5w-w6x2-84p9). La page et le pont sont dans l'archive `app.asar` ; `src/`, `assets/` et `relais.cjs` sont posés à côté (`resources/`), là où leurs chemins `../` mènent encore. Fusibles coupés : RunAsNode, NODE_OPTIONS, inspecteur ; seulement l'archive, intégrité vérifiée. Le fusible des privilèges de `file://` reste allumé : la page ne lit pas son archive sans lui ; le couper, et resserrer la politique de sécurité, demande un protocole propre à Blue (plus tard). Playwright ne se branche pas sur un paquet sans inspecteur : `verif/paquet.cjs` lance le vrai exécutable avec le port de débogage de Chromium (3 vérifications), sur les trois systèmes dans la CI. Reste au propriétaire : la signature, et l'installateur Windows sur sa machine.*
- [x] **C2. Les fichiers proposés par l'IA.** Les fichiers deviennent des outils décrits au modèle (`outil.modele`) : créer, ajouter une ligne, remplacer, renommer, déplacer vers un dossier, mettre à la corbeille. Renommer et déplacer sont nouveaux dans `main.cjs`, avec les mêmes contrôles que les autres : dans les dossiers permis, sans `..`, une copie gardée dans `versions/`. Le modèle ne reçoit que les noms de fichiers masqués (`FICHIER_1`) et jamais leur contenu. `valider()` n'accepte qu'un jeton présent dans la question. Chaque action passe par sa carte, et plusieurs actions passent par une seule carte à cocher (« range mes factures de mars »).
  *Fait le 30/10/2026 : `fichiers:renommer`, `fichiers:deplacer` (vers un dossier existant ou créé, `fichiers:dossiers` pour les reconnaître) dans `main.cjs`, avec les contrôles des autres écritures et rien d'écrasé. Six outils décrits au modèle dans `page.js` : `creer_fichier`, `ajouter_ligne`, `renommer_fichier`, `ranger_fichiers`, `ranger_par_motif`, `corbeille`. Les noms de fichiers et les dossiers des racines partent masqués (FICHIER_n, DOSSIER_n) ; une phrase qu'aucune règle locale ne fait part au modèle (avant, toute phrase qui nommait un fichier restait privée). `verif/bureau.cjs` simule le service d'IA : 25 vérifications.*
- [x] **C3. Déposer un fichier sur Blue pour le résumer.** Il le mange, puis dit ce qu'il contient, calculé sur le poste : taille, lignes, titres d'un texte, colonnes et nombre de lignes d'un tableau `.csv` ou `.xlsx`, pages d'un `.pdf`. Rien ne part vers l'IA : un résumé rédigé par un modèle viendra avec un modèle local (l'amélioration 2, hors de ce plan). Vérification : un fichier déposé donne son résumé, et le relais simulé ne reçoit rien.
  *Fait le 30/10/2026 : `depot.recevoir(f)` peut rendre une phrase qui décrit le fichier ; la carte « prêt » la montre à la place de son sous-titre (`R.chSous`, dans blue.js, pour tout hôte). Sur le bureau, `resumer(f)` la calcule dans la page : taille ; lignes, mots et titres d'un texte ; lignes et colonnes d'un .csv ; feuilles, lignes et colonnes d'un .xlsx (lu comme un zip, stocké ou deflate) ; pages d'un PDF ; dimensions d'une image. Rien ne part vers l'IA (vérifié avec le faux service : 27 vérifications du bureau).*

## Phase D · Les suggestions retenues (30/10/2026)

Le propriétaire : « on applique tout, oublie ce qui concerne Wazuh pour le moment, ajoute aussi qu'il faut améliorer l'animation où il mange » ; puis « des options sur la couleur et d'autres options pour sa forme dans le menu d'édition de Blue ». Mêmes règles que les phases A à C : une vérification qui échoue sur le code d'avant, une planche ou l'aperçu pour ce qui se voit, Blue jamais redessiné.

- [x] **D1. Le repas, amélioré.** L'anticipation : ses yeux suivent le fichier qu'on traîne, sa bouche s'ouvre plus grand à mesure qu'il approche, la langue se montre. La bouchée : la bouche claque, quelques miettes s'échappent. La gorgée : une petite bosse descend. La mastication en rythme (la tête et les pétales avec la mâchoire), plus longue pour un gros fichier. La fin : il se lèche les babines. Un fichier refusé rebondit sur sa bouche.
  *Fait le 30/10/2026 : `faim` (la bouche s'ouvre selon la distance du fichier traîné à la bouche, la langue bouge, `bouche.lx`) ; `croc` à l'arrivée de la page (la bouche claque, des miettes `k: 'miette'` avec pesanteur) ; `gulp` bouche fermée (la bosse `gorgeeT0` descend sous la bouche) ; la tête et les nageoires suivent la mâchoire (`mache`, 2,2 Hz) ; `bouchee` (taille du fichier) : joues plus pleines et 1,2 à 3,6 s de mastication après ; la fin : il se lèche les babines (`lecheT0`), puis il est content ; un fichier refusé rebondit sur sa bouche fermée (`recrache`, `refus`). 4 vérifications (69), qui échouent sur le code d'avant.*
- [x] **D2. Plus vivant.** Le réveil (un œil, puis l'autre, un regard autour) ; l'idée (les pétales se dressent quand la réponse arrive) ; concentré quand il agit ; il lit (les yeux suivent les lignes d'une longue réponse) ; il s'occupe quand on l'oublie (pétales, nageoire, regard sur ce qui bouge).
  *Fait le 30/10/2026 : le réveil (`reveil`, `oeil(i, t)` : l'œil gauche à 0,4 s, le droit à 0,75 s, un regard à gauche puis à droite, puis content) ; l'idée (`idee` : les pétales montent et frémissent quand une réponse commence) ; concentré pendant `agit()` (`concentre`) ; il lit (son attention suit la fin du texte qui s'écrit, par `Range.getClientRects`) ; il s'occupe après 20 s sans geste (`island.occuper` : pétales, nageoire, un regard sur la page, un petit saut, toutes les 7 à 14 s). En passant, sur les retours du propriétaire : les yeux fermés tracés dans l'axe redressé (ils sortaient penchés de 15°) et d'un trait plus fin ; l'anticipation du repas revue (une bouche en « O » qui reste droite, les dents de devant tout près, les sourcils qui montent, la langue sur les lèvres, la mâchoire qui claque d'impatience, le corps penché vers le fichier). 75 vérifications ; les nouvelles échouent sur le code d'avant.*
- [ ] **D3. Le menu « Personnaliser ».** Une roue dans l'en-tête de l'île : la teinte du corps, du voile et des pétales (ses propres calques recolorés, jamais redessinés), sa forme (rond, ovale, large), sa taille, ses yeux ; puis les réglages de cette phase (sons, voix, tutoiement, langue). Gardé sur le poste ; l'hôte peut le fermer (`personnaliser: false`) ou fixer des valeurs.
- [ ] **D4. Sons et accessoires.** De petits sons faits par le navigateur (un « croc », une bulle, un bâillement), coupés par défaut. Pour la notification, le propriétaire voulait le son de l'iPhone : il appartient à Apple et ne peut pas être livré avec Blue ; à la place, un carillon court et cristallin, dans le même esprit, et dans « Personnaliser » le choix de son propre fichier son, gardé sur le poste. Les accessoires de saison : le mécanisme (une image par période, posée sur sa tête) ; les images viennent du propriétaire.
- [ ] **D5. Annuler, et son journal.** Après une action, « Annuler » pendant 30 secondes (l'outil dit comment défaire) ; « qu'as-tu fait aujourd'hui ? » liste ses actions, gardées sur le poste.
- [ ] **D6. Les tâches en plusieurs étapes.** Le modèle propose une suite d'outils ; chaque étape est validée sur la liste fermée ; tout le plan dans une seule carte ; puis chaque étape s'exécute, cochée en direct.
- [ ] **D7. Blue proactif, et une IA locale.** `blue.signaler({ texte, gestes })` : l'hôte signale un événement, Blue vient le dire, sans rien faire avant l'accord. Le relais accepte un service sur le poste sans clé (Ollama) ; sur le bureau, il se règle dans `blue.json`.
- [ ] **D8. Le bureau.** Un minuteur de concentration (Blue discret, puis il félicite) ; des rappels récurrents (« tous les lundis à 9 h ») ; chercher dans le contenu des fichiers, sur le poste ; expliquer le presse-papiers, envoyé à l'IA seulement après l'accord, pour cette fois ; lire ses réponses à voix haute (les voix du système ; la dictée attendra un moteur local).
- [ ] **D9. Tutoyer, et l'anglais.** Un réglage tutoyer ou vouvoyer (les textes et la consigne du modèle) ; l'anglais (les textes, la consigne, les règles locales principales).

## Ce qu'il faut au propriétaire, et quand

| Quand | Quoi |
| --- | --- |
| A4 | l'adresse du dépôt de Coucou, ou la confirmation de celle trouvée |
| A5, puis la fin de chaque phase | fusionner la pull request |
| B1, B2 | valider les planches |
| C1 | décider de la signature ; lancer l'installateur Windows sur sa machine |
| C2 | dire quels dossiers Blue peut ranger (`racines` dans `blue.json`) |

## Décisions du 30/10/2026 (déléguées par le propriétaire)

- **B2** : abandonné, le voile redressé actuel reste.
- **Signature des installateurs** : pas pour l'instant (certificat payant chaque année pour Windows, compte Apple payant) ; l'avertissement au premier lancement suffit pour un usage personnel.
- **A4** : en attente de l'adresse du dépôt de Coucou ; le dépôt de Blue et ses publications sont privés, la mention n'est exigée qu'avant une diffusion publique.
- **A5** : la pull request n° 1 est fusionnée une fois la CI verte, puis l'étiquette `bureau-v0.1.0` construit les installateurs dans une publication privée, pour essayer celui de Windows.

