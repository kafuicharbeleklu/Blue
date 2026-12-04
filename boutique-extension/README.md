# Publier « Blue pour le navigateur » dans les boutiques

Le 04/12/2026, l'éditeur a décidé de publier l'extension sur le Chrome Web Store, Microsoft Edge Add-ons et Firefox Add-ons (addons.mozilla.org), pour que « Relier » ouvre la page de la boutique et qu'un clic sur « Ajouter » l'installe, avec ses mises à jour automatiques. Aujourd'hui, elle se charge à la main, en mode développeur : une personne sans connaissances techniques n'y arrive pas.

Ce dossier prépare tout. Il ne publie rien, ne se connecte nulle part et ne touche ni à `navigateur/` ni à Blue : l'éditeur crée les comptes et dépose les paquets lui-même.

| Fichier | Ce qu'il contient |
| --- | --- |
| `README.md` | ce mode d'emploi : les comptes, les dépôts, les délais, et ce qui change dans Blue ensuite |
| `empaqueter.cjs` | fabrique les deux paquets depuis `navigateur/`, avec les réglages propres à chaque boutique, puis les relit |
| `fiche-fr.md`, `fiche-en.md` | les textes des fiches : nom, résumé, catégorie, description, captures à faire, mots de recherche |
| `confidentialite.md` | le brouillon de la politique de confidentialité, en français et en anglais |
| `justifications.md` | l'objectif unique, la justification de chaque permission, le code à distance, les données déclarées, les instructions pour les examinateurs |
| `dist/` | ce que fabrique le script (ignoré par git) |

Les passages « [À REMPLIR : …] » attendent l'éditeur : `grep -n "REMPLIR\|TO FILL IN" boutique-extension/*.md` les liste tous.

---

## Fabriquer les paquets

```
node boutique-extension/empaqueter.cjs
node boutique-extension/empaqueter.cjs --id-firefox=blue-navigateur@exemple.fr   # un autre identifiant Firefox
```

Node 22 ou plus, sans rien installer. Le script lit `navigateur/` tel qu'il est sur le disque : le lancer depuis un état validé (commité) de l'extension, celui qu'on veut publier.

Il rend, dans `boutique-extension/dist/` :

- `blue-chrome-edge-<version>.zip` : le même paquet pour le Chrome Web Store et pour Edge ;
- `blue-firefox-<version>.zip` : le paquet de Firefox ;
- `visuels/` : les icônes du paquet (16, 32, 48, 128), l'icône de la fiche Chrome (`icone-boutique-128.png`) et le logo de la fiche Edge (`logo-edge-300.png`).

Ce qu'il change dans le manifeste de chaque paquet (le dossier `navigateur/` reste tel quel) :

| Réglage | Chrome et Edge | Firefox | Pourquoi |
| --- | --- | --- | --- |
| `description` | ramenée à 121 caractères | la même | Chrome limite ce champ à 132 caractères (celui de `navigateur/` en a 231) ; le Chrome Web Store et Edge en tirent le résumé de la fiche |
| `icons`, `action.default_icon` | ajoutées (16, 32, 48, 128) | ajoutées | le Chrome Web Store exige une icône de 128 × 128 dans le paquet ; `navigateur/` n'en a pas |
| `key` | retirée | retirée | la boutique donne son propre identifiant ; un `key` dans le paquet d'un nouvel article est refusé d'après des développeurs et une réponse de l'équipe d'Edge (voir les sources) ; la clé privée n'ayant pas été gardée, l'identifiant publié changera de toute façon |
| `background` | `service_worker` seul | `scripts` seul | Chrome ignore `scripts` depuis la 121 ; Firefox ignore `service_worker` (l'outil de contrôle d'addons.mozilla.org le signale) |
| `browser_specific_settings` | retiré | gardé | propre à Firefox |
| `minimum_chrome_version` | gardé (121) | retiré | propre à Chrome |
| `gecko.data_collection_permissions` | | `websiteContent`, `browsingActivity`, `personallyIdentifyingInfo` au lieu de `none` | depuis le 3 novembre 2025, une nouvelle extension Firefox déclare ce qu'elle transmet ; Mozilla compte comme transmission ce qui sort de l'extension, vers une application du poste comprise, et l'extension transmet à Blue le contenu des pages, des adresses et la valeur des champs |
| `gecko.strict_min_version` | | 140.0 (128.0 dans `navigateur/`) | Firefox ne montre lui-même ce consentement qu'à partir de la 140 ; en dessous, il faudrait le faire dans l'extension |
| `gecko_android.strict_min_version` | | 142.0 | l'équivalent pour Android, qui fait taire l'avertissement ; l'extension ne vise pas Android |

Ce que le script vérifie à chaque fois : chaque archive est relue (répertoire central, CRC, tailles, chaque fichier comparé octet par octet à sa source), et son manifeste contrôlé (pas de `key`, description de 132 caractères au plus, aucun tiret long, chaque fichier nommé présent, identifiant Firefox bien formé). La liste des entrées s'affiche ; la moindre faute finit en ✘ et rien n'est prêt à déposer.

Vérifié aussi le 04/12/2026, hors du script, sur la version 0.4.1 :

- les deux archives s'ouvrent avec l'archiveur de Windows (`Expand-Archive`, `tar.exe`) ;
- le paquet Chrome, extrait et chargé dans le Chromium de Playwright du dépôt : le service worker démarre, la fenêtre « Blue pour le navigateur » s'affiche sans erreur, les quatre icônes se servent ;
- le paquet Firefox passé à l'outil de contrôle de Mozilla (`addons-linter` 10.17.0, celui que lance addons.mozilla.org au dépôt) : 0 erreur, 0 avertissement (le dossier `navigateur/` tel quel en donne 3).

**Les icônes.** Sans rien d'autre, le script les fait depuis `assets/corps.png`, l'image dont l'application du bureau fait déjà son icône et celle de la barre des tâches : le disque recadré, réduit. Ce sont des visuels de Blue : l'éditeur les regarde dans `dist/visuels/` avant le premier dépôt. Pour en mettre d'autres, poser dans `boutique-extension/icones/` des PNG carrés à leur taille : `icone-16.png`, `icone-32.png`, `icone-48.png`, `icone-128.png`, et, pour les fiches, `icone-boutique-128.png` et `logo-edge-300.png` ; le script les prend à la place.

---

## Ce que l'éditeur fournit ou décide avant de commencer

1. **Le nom de l'éditeur** (il s'affiche sur les trois fiches) et **une adresse de contact**.
2. **Une adresse publique pour la politique de confidentialité** : `confidentialite.md`, complétée et mise en page sur le site de l'éditeur. Le Chrome Web Store et Edge l'exigent dès qu'une extension traite des données de l'utilisateur, même sur l'ordinateur seul ; addons.mozilla.org dès que des données sortent de l'extension.
3. **L'adresse de téléchargement de Blue** : sans l'application, l'extension ne fait rien ; les examinateurs en ont besoin (`justifications.md`, instructions) et la fiche la donne.
4. **Les captures d'écran** (`fiche-fr.md`) : une au moins pour le Chrome Web Store, sur une page inventée.
5. **Les visuels** : valider les icônes de `dist/visuels/`, ou fournir les siennes.
6. **L'identifiant Firefox**, définitif dès le premier dépôt : garder `blue-navigateur@local` (celui de `navigateur/`) ou en prendre un à son nom de domaine, par exemple `blue-navigateur@exemple.fr`, avec `--id-firefox=`.
7. **Les données déclarées** : les trois catégories proposées (`justifications.md`) ; en retirer une se fait dans les trois boutiques à la fois.
8. **La licence** demandée par addons.mozilla.org.
9. **Le service d'IA** : si l'éditeur fournit lui-même l'accès à un service d'IA (des clés achetées pour la production), le dire dans la section 5 de la politique.
10. **Les déclarations des comptes** : vendeur professionnel ou non (« trader » ou « non-trader ») au Chrome Web Store, compte individuel ou d'entreprise chez Microsoft (choix définitif).

---

## 1. Chrome Web Store

**Le compte**

- Un compte Google avec la validation en deux étapes : exigée pour publier ou mettre à jour depuis 2021.
- Les frais d'inscription : payés une fois. Google annonce 5 dollars US depuis 2010 ; sa page d'inscription parle d'« un paiement unique » sans montant, et l'affiche au moment de payer.
- L'adresse électronique du compte ne change plus ensuite. Vérifier l'adresse de contact est obligatoire ; le nom d'éditeur s'affiche sous « Proposé par ».
- La déclaration « trader » ou « non-trader » (règlement européen sur les services numériques) : un trader donne un nom légal, un téléphone et une adresse, affichés sur la fiche.
- Un nouvel éditeur publie deux extensions au plus.

**Le dépôt** : tableau de bord des développeurs, « Ajouter un élément », puis `dist/blue-chrome-edge-<version>.zip`.

**Les onglets à remplir**

| Onglet | Champ | Avec |
| --- | --- | --- |
| Package | rien (lecture seule) | noter l'**identifiant de l'article** (32 lettres de a à p) : ce sera l'identifiant de l'extension installée |
| Fiche de l'article (Store listing) | Description | `fiche-fr.md`, « Description complète » |
| | Catégorie | Outils |
| | Langue | Français |
| | Icône | `dist/visuels/icone-boutique-128.png` |
| | Captures d'écran | 1 à 5, 1280 × 800 ou 640 × 400 |
| | Petite vignette promotionnelle | facultative (440 × 280) ; sans elle, la fiche passe après celles qui en ont une |
| | Vignette marquee | facultative (1400 × 560) |
| | Page d'accueil, assistance | `fiche-fr.md`, « Coordonnées » |
| | Contenu pour adultes | non |
| Confidentialité / Privacy | Objectif unique | `justifications.md` |
| | Justification de chaque permission | `justifications.md` (cinq permissions et `<all_urls>`) |
| | Code à distance | « Non, je n'utilise pas de code à distance » |
| | Utilisation des données | les trois cases et les trois certifications de `justifications.md` |
| | Politique de confidentialité | l'adresse publique de `confidentialite.md` |
| Distribution | Paiement, régions, visibilité | gratuit ; toutes les régions ; « Public », ou « Non répertorié » (installable par son lien seulement, ce que fait « Relier ») |
| Instructions de test | | `justifications.md`, « Instructions pour les examinateurs » |

**Soumettre** : « Envoyer pour examen ». On peut décocher la publication automatique : l'article attend alors, accepté, jusqu'à 30 jours.

**Le délai** : la plupart des examens finissent en quelques jours, certains prennent quelques semaines ; `<all_urls>`, un nouvel éditeur et une nouvelle extension l'allongent. Au-delà de trois semaines, écrire à l'assistance des développeurs.

**Ensuite** : la fiche est à `https://chromewebstore.google.com/detail/<identifiant>`. Facultatif : Package, « Afficher la clé publique », copier le texte entre les lignes `BEGIN` et `END` sur une seule ligne dans le `key` de `navigateur/manifest.json` ; le dossier chargé à la main aura alors le même identifiant que la boutique (et plus celui d'aujourd'hui, `dkdhnaoiffhimnbojkddnciefplgmmfj`).

---

## 2. Microsoft Edge Add-ons

**Le compte**

- Partner Center, avec un compte Microsoft personnel (Outlook.com, Live.com, Hotmail.com, ou une connexion par GitHub) ; un compte professionnel ou scolaire ne s'inscrit pas.
- **Aucuns frais.**
- Compte **individuel** (vérification courte : le nom d'éditeur est-il libre ?) ou **d'entreprise** (nom légal, approbateur, documents ; de quelques jours à quelques semaines, appels possibles) ; le pays et le type de compte ne changent plus ensuite, et une entreprise ne redevient pas individuelle.
- Nom d'éditeur : 50 caractères au plus.

**Le dépôt** : Partner Center, Edge, « Create new extension », puis le **même** `dist/blue-chrome-edge-<version>.zip`.

**Les pages à remplir**

| Page | Champ | Avec |
| --- | --- | --- |
| Availability | Visibility | « Public », ou « Hidden » (installable par son lien seulement) |
| | Markets | tous |
| Properties | Category | Productivité |
| | Website, Support contact detail | `fiche-fr.md`, « Coordonnées » |
| | Mature content | non |
| Privacy | Single Purpose, Permission justification, remote code, Data usage, Privacy Policy URL | comme au Chrome Web Store (`justifications.md`, `confidentialite.md`) |
| Store listings | Description | `fiche-fr.md` (250 caractères au moins) |
| | Extension logo | `dist/visuels/logo-edge-300.png` (exigé) |
| | Screenshots | facultatives, 6 au plus, 1280 × 800 ou 640 × 480 |
| | Small / Large promotional tile | facultatives (440 × 280, 1400 × 560) |
| | Search terms | `fiche-fr.md` |
| | Extension name, Short description | lus dans le paquet (le nom et le résumé du manifeste) |
| Publish | Notes for certification | `justifications.md`, « Instructions pour les examinateurs » |

Le paquet n'a pas de dossier `_locales` : Partner Center ne propose qu'une langue de fiche.

**Le délai** : la certification peut prendre jusqu'à sept jours ouvrés.

**Ensuite** : noter l'**identifiant** de l'extension publiée (page Overview de Partner Center) et l'adresse de sa fiche, `https://microsoftedge.microsoft.com/addons/detail/<identifiant>`. Il diffère de celui du Chrome Web Store : Microsoft le dit pour ses propres exemples. Edge installe aussi les extensions du Chrome Web Store ; une personne qui passe par là a l'identifiant du Chrome Web Store : Blue doit connaître les deux.

---

## 3. Firefox (addons.mozilla.org)

**Le compte** : un compte Mozilla, avec l'authentification à deux facteurs (exigée des développeurs depuis le 15 mars 2021). **Aucuns frais.**

**Avant le premier dépôt** : choisir l'identifiant (point 6 plus haut). Une extension Manifest V3 doit le porter dans son manifeste ; addons.mozilla.org vérifie qu'il est unique et ne le change plus.

**Le dépôt** : Developer Hub, « Soumettre un nouveau module », « Sur ce site » (la fiche publique), puis `dist/blue-firefox-<version>.zip`.

| Étape | Avec |
| --- | --- |
| Compatibilité | Firefox seulement (décocher Firefox pour Android) |
| Code source à envoyer ? | Non : le code n'est ni minifié, ni transpilé, ni assemblé |
| Nom, résumé, description | `fiche-fr.md` (le résumé : 250 caractères au plus) |
| Adresse de la fiche | `blue-pour-le-navigateur` (proposition) |
| Catégorie | Autre |
| Adresse et site d'assistance | `fiche-fr.md`, « Coordonnées » |
| Licence | le choix de l'éditeur |
| Politique de confidentialité | le texte de `confidentialite.md` (champ texte) |
| Notes aux examinateurs | `justifications.md`, « Instructions pour les examinateurs » |

La fiche anglaise s'ajoute ensuite par « Gérer les traductions » (`fiche-en.md`).

**Le délai** : addons.mozilla.org ne publie pas de délai. Ses contrôles automatiques passent tout de suite ; une petite part des modules va en examen humain, que l'équipe de Mozilla estimait en juillet 2026 entre 3 jours et 3 semaines, parfois 3 à 5 semaines.

**Ensuite** : la fiche est à `https://addons.mozilla.org/firefox/addon/blue-pour-le-navigateur/`. À l'installation, Firefox 140 et plus montre ce que l'extension transmet. L'extension installée reste installée (aujourd'hui, chargée comme module temporaire, Firefox l'oublie à sa fermeture). Firefox donne à l'extension, dans chaque navigateur, une adresse interne tirée au hasard (`moz-extension://…`), qui n'est pas son identifiant : Blue ne peut pas la reconnaître d'avance, et Firefox garde le code à 6 chiffres.

---

## 4. Ce qui change dans Blue après la publication

**Pour la personne** : quand la carte « Relier » ne voit pas l'extension, Blue ouvre la page de la boutique dans le navigateur choisi ; un clic sur « Ajouter à Chrome » (Chrome), « Obtenir » (Edge) ou « Ajouter à Firefox », puis la confirmation du navigateur ; Chrome et Edge se relient seuls dans les minutes qui suivent, Firefox après le code. Plus de mode développeur, de dossier ni de chemin copié. Les nouvelles versions arrivent seules.

**Dans le code** (une autre session, une fois les identifiants et l'adresse Firefox connus ; ce dossier ne change rien dans Blue) :

- `bureau/navigateur.cjs` : une liste fermée des identifiants des boutiques (Chrome Web Store, Edge) et leurs origines (`originesDe` les donne déjà, `chrome-extension://` et `extension://`) ; `lien()` n'a pas à changer, `AUTO` prend déjà une liste.
- `bureau/main.cjs` : donner à `Nav.lien` ces origines en plus de celle du dossier (`auto: originesExtension().concat(…)`) ; écouter dès le démarrage aussi quand une boutique est connue ; dans `NAVS_INSTALL`, l'adresse de la fiche de chaque boutique, et `navigateur:installer` ouvre cette adresse dans le navigateur choisi (une adresse `https://` passe en ligne de commande, ce qui lève le doute noté sur `chrome://extensions`), sans copier de chemin ; le dossier reste pour qui développe (« ouvre le dossier de l'extension »).
- `bureau/page.js` : `installerDans` dit un ou deux gestes au lieu de trois, et ne dit plus que Firefox oublie l'extension à sa fermeture.
- `verif/bureau.cjs` : les vérifications « IL DEMANDE AU LIEU … » (le chemin copié, la page des extensions) suivent ; une nouvelle vérifie qu'une extension à l'origine d'une boutique se relie sans code après « Relier », et qu'une autre origine ne le peut pas.
- `bureau/package.json` : garder ou non le dossier `navigateur` à côté de l'application (`extraResources`).
- Puis une ligne dans `DECISIONS.md` et `CLAUDE.md`.

La limite connue reste la même : la clé publique d'une extension installée depuis une boutique se lit dans son manifeste sur le disque, et une extension chargée à la main avec cette clé aurait le même identifiant ; qui peut faire cela a déjà l'ordinateur, et l'appairage demande toujours « Relier » dans Blue.

---

## 5. Chaque nouvelle version

1. Monter `version` dans `navigateur/manifest.json` : chaque boutique refuse une version égale ou plus basse.
2. Si une permission ou une commande change : mettre à jour `justifications.md`, `confidentialite.md` (et sa page publique, avant la version) et les fiches. Chrome désactive une extension qui demande une permission nouvelle, jusqu'à ce que la personne l'accepte.
3. Valider (commit), puis `node boutique-extension/empaqueter.cjs`.
4. Déposer : Chrome Web Store, l'article, Package, importer le nouveau paquet ; Partner Center, l'extension, Packages, déposer le nouveau paquet ; addons.mozilla.org, le module, « Importer une nouvelle version ».
5. Penser aux délais : pendant l'examen, une nouvelle version de Blue fonctionne avec l'extension d'avant. Blue lit déjà la version que l'extension annonce en se reliant ; une fonction qui demande une extension plus récente doit le dire au lieu d'échouer.

---

## Sources (consultées le 04/12/2026)

**Chrome Web Store**

- Le champ `key` et l'identifiant (le déposer sans publier, copier la clé publique du tableau de bord pour garder le même identifiant) : https://developer.chrome.com/docs/extensions/reference/manifest/key
- `key` refusé au dépôt d'un nouvel article (« key field is not allowed in manifest », signalé par des développeurs ; non documenté par Google) : https://groups.google.com/a/chromium.org/g/chromium-extensions/c/x_NBS6_-NKs
- Le paquet : manifeste à la racine, `description` de 132 caractères au plus, `icons` : https://developer.chrome.com/docs/webstore/prepare et https://developer.chrome.com/docs/extensions/reference/manifest/description
- Les images (icône de 128 dans le paquet, icône de fiche 96 + 16 de marge, une capture au moins) : https://developer.chrome.com/docs/webstore/images
- L'inscription et son paiement unique : https://developer.chrome.com/docs/webstore/register ; le montant de 5 dollars : https://blog.chromium.org/2020/03/new-developer-dashboard-and.html
- La validation en deux étapes : https://developer.chrome.com/docs/webstore/program-policies/two-step-verification
- Le compte (adresse de contact vérifiée, nom d'éditeur) : https://developer.chrome.com/docs/webstore/set-up-account ; trader ou non : https://developer.chrome.com/docs/webstore/program-policies/trader-verification-faq
- Publier (onglets, publication différée de 30 jours, deux extensions pour un nouvel éditeur) : https://developer.chrome.com/docs/webstore/publish
- L'examen et ses délais : https://developer.chrome.com/docs/webstore/review-process
- L'onglet Confidentialité : https://developer.chrome.com/docs/webstore/cws-dashboard-privacy ; ce qui compte comme donnée, même gardée sur l'ordinateur, et quand une politique est exigée : https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- Les catégories : https://developer.chrome.com/docs/webstore/best-practices
- Manifest V2 retiré du Chrome Web Store (le 31 août 2026, plus aucune) : https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline

**Microsoft Edge Add-ons**

- Le compte, sans frais, individuel ou d'entreprise : https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account
- Le dépôt, la page Privacy, la fiche (description de 250 caractères au moins, logo de 300), le délai de sept jours ouvrés : https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension
- L'identifiant publié qui diffère, et les deux boutiques à lister : https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging
- `key` à retirer au premier dépôt, identifiants différents entre Chrome et Edge (questions et réponses, dont une de l'équipe de Microsoft) : https://learn.microsoft.com/en-us/answers/questions/1411624/how-can-i-ensure-that-the-extension-id-remains-the

**Firefox (addons.mozilla.org)**

- L'identifiant obligatoire en Manifest V3, sa forme, son unicité : https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings
- Le consentement aux données (obligatoire pour une nouvelle extension depuis le 3 novembre 2025, Firefox 140 et Android 142, les catégories) : https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/
- Les règles des modules (la transmission, y compris vers une application du poste, la politique de confidentialité, le code source, le code à distance) : https://extensionworkshop.com/documentation/publish/add-on-policies/
- Le dépôt (fiche, deux catégories, politique de confidentialité exigée quand des données sortent) : https://extensionworkshop.com/documentation/publish/submitting-an-add-on/
- Les catégories : https://addons.mozilla.org/api/v5/addons/categories/
- `background.scripts` et `service_worker` dans Firefox et Chrome : https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background
- L'accès aux sites accordé à l'installation depuis Firefox 127 : https://bugzilla.mozilla.org/show_bug.cgi?id=1889402
- L'authentification à deux facteurs : https://blog.mozilla.org/addons/2021/03/11/two-factor-authentication-required-for-extension-developers
- Les délais d'examen (estimation de l'équipe, juillet 2026) : https://discourse.mozilla.org/t/important-update-addressing-the-long-manual-review-times/148498
- L'adresse interne (`moz-extension://…`) tirée au hasard pour chaque navigateur, qui n'est pas l'identifiant de l'extension : https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/web_accessible_resources
- Résumé de 250 caractères, nom de 50 : https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/
