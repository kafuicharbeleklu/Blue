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
- [ ] **A5. La fusion.** Le propriétaire fusionne la pull request n° 1 ; la branche de travail repart de `main`.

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

