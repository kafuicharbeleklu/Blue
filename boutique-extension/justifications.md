# Blue pour le navigateur : les justifications demandées par les boutiques

Les textes à coller dans l'onglet **Confidentialité** du Chrome Web Store, la page **Privacy** de Partner Center (Edge) et les **Notes aux examinateurs** d'addons.mozilla.org. Chaque bloc existe en français et en anglais : les examinateurs lisent l'un ou l'autre ; l'anglais est le plus sûr pour le Chrome Web Store et Edge.

Ils décrivent la version 0.4.1 (`navigateur/fond.js`, `navigateur/appairage.js`, `bureau/navigateur.cjs`). Une version qui ajoute une permission ou une commande demande de les relire.

Chaque champ de justification du Chrome Web Store tient en 1 000 caractères : les blocs ci-dessous restent en dessous.

---

## Objectif unique (Single purpose)

**Français**

> Relier le navigateur à l'application de bureau Blue installée sur le même ordinateur, pour que Blue puisse, à la demande de la personne, lire la page ouverte, y remplir des champs après son accord, y cliquer, la faire défiler, ouvrir une adresse et retrouver un site par son nom parmi les onglets et l'historique. L'extension ne fait rien seule : elle n'agit que sur une commande de Blue, reçue sur 127.0.0.1, après un appairage que la personne a validé.

**English**

> Connect the browser to the Blue desktop application installed on the same computer, so that Blue can, at the person's request, read the open page, fill in fields after the person approves, click, scroll, open an address and find a site by name among open tabs and history. The extension does nothing on its own: it only acts on a command from Blue, received on 127.0.0.1, after a pairing the person approved.

---

## Permissions

### `scripting`

**Français**

> Pour exécuter, dans l'onglet actif, les deux fonctions livrées dans l'extension (`dansLaPage` et `pourAgent` dans fond.js) quand Blue le demande : lire les titres, le texte, les champs et les boutons de la page, remplir les champs que la personne a validés, cliquer un bouton, faire défiler. `chrome.scripting.executeScript` n'est appelé qu'avec ces fonctions du paquet (`func`), jamais avec un fichier ni un texte venu d'ailleurs. Les champs de mot de passe, de code à usage unique et de carte bancaire ne sont jamais lus ni remplis.

**English**

> To run, in the active tab, the two functions shipped in the extension (`dansLaPage` and `pourAgent` in fond.js) when Blue asks: read the page's headings, text, fields and buttons, fill in the fields the person approved, click a button, scroll. `chrome.scripting.executeScript` is only called with these packaged functions (`func`), never with a file or a string from elsewhere. Password, one-time code and payment card fields are never read nor filled.

### `tabs`

**Français**

> Pour trouver l'onglet actif et dire à Blue son titre et son adresse ; pour ouvrir une adresse que la personne a demandée (dans l'onglet, un nouvel onglet, ou l'onglet déjà ouvert sur ce site), revenir en arrière, avancer et recharger ; pour retrouver un site par son nom parmi les onglets ouverts (« ouvre … » d'un site que Blue ne connaît pas). Seules les pages qui portent ce nom (cinq au plus) sont dites à Blue.

**English**

> To find the active tab and tell Blue its title and address; to open an address the person asked for (in the tab, a new tab, or the tab already open on that site), go back, go forward and reload; to find a site by name among open tabs (« open … » for a site Blue does not know yet). Only the pages carrying that name (five at most) are passed to Blue.

### `storage`

**Français**

> Pour garder, dans `chrome.storage.local`, le jeton que Blue donne à l'appairage (32 octets au hasard) et le numéro de port de Blue sur cet ordinateur. Rien d'autre n'y est écrit. « Oublier », dans la fenêtre de l'extension, efface le jeton.

**English**

> To keep, in `chrome.storage.local`, the token Blue gives at pairing (32 random bytes) and Blue's port number on this computer. Nothing else is written there. « Oublier » (Forget) in the extension's window erases the token.

### `alarms`

**Français**

> Le service worker d'une extension Manifest V3 s'endort : une alarme toutes les 30 secondes le réveille pour garder la connexion locale avec Blue (un signe de vie) ou la reprendre, et, avant l'appairage, pour se présenter à Blue pendant les minutes où la personne a validé « Relier ». Aucune requête ne part vers Internet.

**English**

> A Manifest V3 extension's service worker goes to sleep: an alarm every 30 seconds wakes it to keep the local connection with Blue alive (a heartbeat) or restore it, and, before pairing, to introduce itself to Blue during the minutes after the person approved « Relier » (Pair). No request goes to the Internet.

### `history`

**Français**

> Pour retrouver un site par son nom quand la personne demande à Blue d'ouvrir un site qu'il ne connaît pas (« ouvre le portail des congés ») : `chrome.history.search` sur les six derniers mois, comparé dans l'extension. Seules les pages qui portent ce nom partent vers Blue, cinq au plus, une par site, leur titre et leur adresse sans paramètres ni ancre (ils peuvent porter un jeton de session). L'historique n'est ni copié, ni gardé, ni envoyé en entier.

**English**

> To find a site by name when the person asks Blue to open a site it does not know (« open the leave portal »): `chrome.history.search` over the last six months, compared inside the extension. Only the pages carrying that name are sent to Blue, five at most, one per site, with their title and their address without query string or fragment (these may carry a session token). The history is never copied, kept or sent as a whole.

### Autorisation d'hôte `<all_urls>`

**Français**

> La personne demande à Blue d'agir sur la page qu'elle a sous les yeux, quelle qu'elle soit : un portail de son entreprise, un intranet, un formulaire, un site qu'elle ouvre pour la première fois. La liste des sites ne peut pas être connue d'avance. `activeTab` ne suffit pas : la demande arrive par l'application de bureau (au clavier ou à la voix), sans geste dans le navigateur, alors que `activeTab` ne s'accorde qu'après un clic sur l'extension, un menu ou un raccourci du navigateur. L'extension ne lit une page que sur une commande de Blue, et seulement l'onglet actif ; elle n'injecte rien d'elle-même, n'a aucun script de contenu permanent et n'observe pas la navigation.

**English**

> The person asks Blue to act on the page in front of them, whatever it is: a company portal, an intranet, a form, a site opened for the first time. The list of sites cannot be known in advance. `activeTab` is not enough: the request comes through the desktop application (typed or spoken), with no gesture in the browser, whereas `activeTab` is only granted after a click on the extension, a context menu or a browser shortcut. The extension reads a page only on a command from Blue, and only the active tab; it injects nothing by itself, has no persistent content script and does not observe browsing.

---

## Code à distance (Remote code)

Cocher : **Non, je n'utilise pas de code à distance** / **No, I am not using remote code**.

**Français** (si un champ de précision est offert)

> Tout le code est dans le paquet. Blue envoie des commandes en JSON, d'une liste fermée (lire, remplir, cliquer, défiler, aller, précédent, suivant, recharger, chercher, voir, agir, arrêter), dont les arguments sont validés des deux côtés ; aucune commande ne porte de code. Il n'y a ni `eval`, ni `new Function`, ni script chargé depuis le réseau.

**English**

> All code is in the package. Blue sends JSON commands from a closed list (read, fill, click, scroll, go, back, forward, reload, search, view, act, stop), whose arguments are validated on both ends; no command carries code. There is no `eval`, no `new Function` and no script loaded from the network.

---

## Utilisation des données (Data usage)

Le Chrome Web Store compte comme traitement ce qui reste sur l'ordinateur (FAQ « User Data », question 3) ; addons.mozilla.org compte comme transmission ce qui sort de l'extension, vers une application du poste comprise. L'extension transmet à Blue, sur l'ordinateur, ce qu'elle lit ; Blue peut ensuite, à la demande de la personne et après une carte qui le dit, en envoyer une partie à un service d'IA (voir `confidentialite.md`).

**Chrome Web Store et Edge : cases à cocher**

| Catégorie | Cocher | Pourquoi |
| --- | --- | --- |
| Contenu des sites Web (Website content) | oui | le texte, les titres, les champs et les boutons de la page lue |
| Historique Web (Web history) | oui | le titre et l'adresse de l'onglet actif, les pages retrouvées par leur nom dans les onglets et l'historique |
| Informations permettant d'identifier personnellement l'utilisateur (Personally identifiable information) | oui | la valeur des champs d'un formulaire lu (un nom, une adresse électronique, un téléphone) |
| Informations d'authentification (Authentication information) | non | les champs de mot de passe, de code et de carte ne sont jamais lus ; les cookies non plus |
| Informations financières et de paiement | non | les champs de carte bancaire ne sont jamais lus |
| Activité de l'utilisateur (User activity) | non | ni frappe, ni clic, ni mouvement de la souris de la personne ne sont observés |
| Santé, communications personnelles, localisation | non | rien de cela n'est recherché ni demandé ; ce qu'une page en montre est du contenu de site, déjà coché |

Les trois certifications sont vraies et se cochent : pas de vente ni de transfert à des tiers hors des cas permis ; pas d'usage étranger à l'objectif unique ; pas d'usage pour la solvabilité ou le prêt.

**Firefox** : le paquet Firefox déclare `data_collection_permissions.required` : `websiteContent`, `browsingActivity`, `personallyIdentifyingInfo` (les mêmes trois catégories ; Firefox 140 et plus les montre à l'installation). Si l'éditeur juge que la troisième n'a pas lieu d'être, il la retire de `COLLECTE_FIREFOX` dans `empaqueter.cjs` et décoche la case correspondante au Chrome Web Store et dans Edge, pour que les trois boutiques disent la même chose.

---

## Instructions pour les examinateurs (Test instructions, Notes for certification, Notes to reviewers)

L'extension ne fait rien sans l'application de bureau. Sans ces instructions, un examinateur voit une fenêtre « Pas encore relié » et risque de refuser pour fonctionnalité absente.

**Français**

> Cette extension est le lien entre le navigateur et l'application de bureau Blue, sur le même ordinateur ; seule, elle ne fait rien.
> 1. Installez Blue : [À REMPLIR : adresse de téléchargement de l'installateur de Blue pour Windows, macOS ou Linux]. Aucun compte n'est demandé.
> 2. Lancez Blue (il apparaît en haut de l'écran), ouvrez son île d'un clic et tapez « relie mon navigateur », puis cliquez « Relier » sur la carte.
> 3. Chrome et Edge : l'extension se relie seule dans les minutes qui suivent. Firefox : cliquez l'icône de l'extension et entrez le code à 6 chiffres que Blue montre.
> 4. Ouvrez une page avec un formulaire, puis tapez dans Blue : « que dit cette page ? », « liste les champs de la page », « descends », « écris Camille Martin dans le champ Nom ». Chaque remplissage montre d'abord une carte à confirmer.
> Les fonctions qui demandent une IA (« dans mon navigateur, … ») demandent une clé de service d'IA dans Blue ; elles ne sont pas nécessaires pour vérifier l'extension.

**English**

> This extension is the link between the browser and the Blue desktop application, on the same computer; on its own it does nothing.
> 1. Install Blue: [TO FILL IN: download address of the Blue installer for Windows, macOS or Linux]. No account is required.
> 2. Launch Blue (it appears at the top of the screen), open its island with a click and type « relie mon navigateur » (pair my browser), then click « Relier » (Pair) on the card.
> 3. Chrome and Edge: the extension pairs by itself within the next minutes. Firefox: click the extension's icon and enter the 6-digit code Blue shows.
> 4. Open a page with a form, then type in Blue: « que dit cette page ? » (what does this page say?), « liste les champs de la page » (list the fields of the page), « descends » (scroll down), « écris Camille Martin dans le champ Nom » (type Camille Martin in the Name field). Every fill first shows a card to confirm.
> Features that need an AI (« dans mon navigateur, … ») require an AI service key in Blue; they are not needed to review the extension.
>
> Blue's interface is in French only.

**Firefox seulement : code source**

À la question « Faut-il envoyer le code source ? », répondre **Non** : le code n'est ni minifié, ni transpilé, ni assemblé ; ce que contient le paquet est la source.
