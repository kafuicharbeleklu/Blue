# Politique de confidentialité : Blue pour le navigateur

> Brouillon à relire par l'éditeur avant publication. Les passages « [À REMPLIR : …] » attendent ses informations : le nom de l'éditeur, une adresse de contact, l'adresse où cette page sera publiée, la date. La version anglaise suit la française ; les deux disent la même chose.
>
> Les boutiques demandent une adresse publique : le Chrome Web Store et Edge la lient depuis la fiche ; addons.mozilla.org accepte aussi le texte collé dans le champ « Politique de confidentialité ».

---

**Éditeur** : [À REMPLIR : nom de l'éditeur]
**Contact** : [À REMPLIR : adresse électronique de contact]
**Adresse de cette page** : [À REMPLIR : adresse publique de la politique]
**En vigueur depuis le** : [À REMPLIR : date], pour la version 0.4.1 de l'extension et les suivantes jusqu'à sa prochaine mise à jour.

## 1. De quoi parle cette politique

« Blue pour le navigateur » est une extension pour Chrome, Edge et Firefox. Elle relie le navigateur à Blue, une application installée sur le même ordinateur, pour que Blue puisse, quand vous le lui demandez, lire la page ouverte et y agir. Seule, l'extension ne fait rien.

Cette politique dit ce que l'extension lit, où cela va, ce qu'elle garde, et ce que Blue peut ensuite en faire.

## 2. Ce que l'extension lit, et quand

L'extension ne lit rien d'elle-même. Elle n'a aucun script posé en permanence dans les pages et n'observe pas votre navigation. Elle lit seulement quand Blue le lui demande, par une commande d'une liste fermée, et seulement l'onglet actif :

- **La page ouverte** : son titre, son adresse, ses titres, son texte visible (une longueur limitée), ses champs (leur intitulé, leur type, leur nom, s'ils sont obligatoires, et leur valeur) et ses boutons et liens (leur texte, l'adresse d'un lien).
- **Pour une tâche avec une IA** (section 5) : une vue courte de la même page, ses éléments numérotés avec leur intitulé et leur valeur, et son adresse sans paramètres.
- **L'onglet actif** : son titre et son adresse.
- **Un site retrouvé par son nom**, quand vous demandez à Blue d'ouvrir un site qu'il ne connaît pas : la comparaison se fait dans l'extension, parmi vos onglets ouverts et votre historique des six derniers mois. Seules les pages qui portent ce nom sont transmises à Blue, cinq au plus, une par site : leur titre et leur adresse sans paramètres ni ancre.

**Jamais lus** : la valeur d'un champ de mot de passe, de code à usage unique ou de carte bancaire (reconnu par son type, son attribut d'auto-remplissage ou son nom) ; les cookies ; le contenu des autres onglets ; votre historique en entier.

## 3. Où cela va

Tout ce que l'extension lit va à Blue, **sur votre ordinateur**, par une connexion locale (127.0.0.1). L'extension ne se connecte à rien d'autre : elle n'a pas de serveur, pas de compte, pas de publicité, pas de mesure d'audience. L'éditeur ne reçoit aucune donnée de l'extension.

L'extension ne se relie à Blue qu'après votre accord : vous validez « Relier » dans Blue (Chrome, Edge), ou vous entrez le code à 6 chiffres que Blue montre (Firefox).

## 4. Ce que l'extension garde

Dans le stockage local du navigateur : le jeton que Blue lui a donné à l'appairage (un nombre tiré au hasard) et le numéro de port de Blue. Rien d'autre.

Blue garde, sur l'ordinateur : l'empreinte de ce jeton et l'identifiant de l'extension, pour la reconnaître ; et vos discussions avec lui, selon ses réglages (section « Discussions »).

« Oublier », dans la fenêtre de l'extension, ou « oublie mon navigateur » dans Blue, défait le lien. Désinstaller l'extension efface tout ce qu'elle garde.

## 5. Ce que Blue peut envoyer à un service d'IA, avec votre accord

Blue suit une règle : ce qu'il lit sur l'ordinateur y reste. Il n'envoie une partie de ce que l'extension lit à un service d'IA que si vous le demandez, et après une carte qui dit ce qui part, où vous confirmez :

- **« Résume cette page »** : un extrait du texte de la page part une fois, après le bouton « Envoyer » ; les adresses électroniques, numéros de téléphone, clés, IBAN, numéros de carte et adresses IP y sont d'abord masqués.
- **Une tâche dans le navigateur** (« dans mon navigateur, … ») : après le bouton « Commencer », votre demande et ce que l'extension lit des pages (leurs intitulés, la valeur de leurs champs, leurs boutons, une partie de leur texte, leur adresse sans paramètres) partent vers le service d'IA à chaque étape, pour qu'il décide quoi faire. Jamais la valeur d'un mot de passe, d'un code ou d'une carte. Avant de cliquer un bouton qui enregistre, envoie, valide, supprime ou paie, Blue vous demande votre accord. « arrête » arrête la tâche.

Le service d'IA est celui que vous avez réglé dans Blue (par exemple Mistral AI, Google Gemini, NVIDIA, ou Anthropic Claude, directement ou par Amazon Bedrock) ; ce qu'il reçoit relève de sa propre politique de confidentialité. [À REMPLIR : si l'éditeur fournit lui-même l'accès à un service d'IA, le nommer ici et dire ce qu'il en garde.] Sans service d'IA réglé, ou avec une IA installée sur l'ordinateur, rien ne quitte l'ordinateur.

## 6. Ce qui n'est jamais fait

- Aucune vente ni location de données, à personne.
- Aucun usage publicitaire, aucun profil, aucune mesure d'audience.
- Aucun usage étranger à ce que vous demandez à Blue ; aucun usage pour juger de la solvabilité ou accorder un prêt.
- Aucun code venu d'Internet : l'extension n'exécute que son propre code.

L'utilisation et le transfert, par l'extension, des informations qu'elle reçoit respectent le règlement du Chrome Web Store sur les données des utilisateurs, y compris ses exigences d'usage limité (Limited Use).

## 7. Vos questions

L'éditeur ne détient aucune donnée de l'extension : il n'a rien à vous transmettre ni à effacer de son côté. Pour toute question sur cette politique : [À REMPLIR : adresse électronique de contact]. Pour ce qu'un service d'IA a reçu, adressez-vous à ce service.

## 8. Changements

Si l'extension change ce qu'elle lit ou transmet, cette page change avant la nouvelle version, et sa date avec elle.

---

# Privacy policy: Blue pour le navigateur

**Publisher**: [TO FILL IN: publisher name]
**Contact**: [TO FILL IN: contact e-mail address]
**Address of this page**: [TO FILL IN: public address of the policy]
**Effective from**: [TO FILL IN: date], for version 0.4.1 of the extension and the following ones until its next update.

## 1. What this policy covers

« Blue pour le navigateur » is an extension for Chrome, Edge and Firefox. It connects the browser to Blue, an application installed on the same computer, so that Blue can, when you ask it, read the open page and act on it. On its own, the extension does nothing.

This policy says what the extension reads, where it goes, what it keeps, and what Blue may then do with it.

## 2. What the extension reads, and when

The extension reads nothing on its own. It has no script permanently placed in pages and does not observe your browsing. It reads only when Blue asks, through a command from a closed list, and only the active tab:

- **The open page**: its title, its address, its headings, its visible text (a limited length), its fields (their label, type, name, whether they are required, and their value) and its buttons and links (their text, a link's address).
- **For a task with an AI** (section 5): a short view of the same page, its numbered elements with their label and value, and its address without query string.
- **The active tab**: its title and address.
- **A site found by name**, when you ask Blue to open a site it does not know: the comparison happens inside the extension, among your open tabs and your history of the last six months. Only the pages carrying that name are passed to Blue, five at most, one per site: their title and their address without query string or fragment.

**Never read**: the value of a password, one-time code or payment card field (recognised by its type, its autocomplete attribute or its name); cookies; the content of other tabs; your history as a whole.

## 3. Where it goes

Everything the extension reads goes to Blue, **on your computer**, over a local connection (127.0.0.1). The extension connects to nothing else: it has no server, no account, no ads, no analytics. The publisher receives no data from the extension.

The extension pairs with Blue only after your approval: you confirm « Relier » (Pair) in Blue (Chrome, Edge), or you enter the 6-digit code Blue shows (Firefox).

## 4. What the extension keeps

In the browser's local storage: the token Blue gave it at pairing (a random number) and Blue's port number. Nothing else.

Blue keeps, on the computer: a digest of that token and the extension's identifier, to recognise it; and your conversations with it, according to its settings (« Discussions » section).

« Oublier » (Forget) in the extension's window, or « oublie mon navigateur » (forget my browser) in Blue, undoes the pairing. Uninstalling the extension erases everything it keeps.

## 5. What Blue may send to an AI service, with your approval

Blue follows a rule: what it reads on the computer stays there. It sends part of what the extension reads to an AI service only if you ask, and after a card that says what leaves, where you confirm:

- **« Résume cette page »** (summarise this page): an excerpt of the page's text leaves once, after the « Envoyer » (Send) button; e-mail addresses, phone numbers, keys, IBANs, card numbers and IP addresses in it are masked first.
- **A task in the browser** (« dans mon navigateur, … »): after the « Commencer » (Start) button, your request and what the extension reads of the pages (their labels, the value of their fields, their buttons, part of their text, their address without query string) go to the AI service at each step, so that it decides what to do. Never the value of a password, a code or a card. Before clicking a button that saves, sends, validates, deletes or pays, Blue asks for your approval. « arrête » (stop) stops the task.

The AI service is the one you set up in Blue (for example Mistral AI, Google Gemini, NVIDIA, or Anthropic Claude, directly or through Amazon Bedrock); what it receives falls under its own privacy policy. [TO FILL IN: if the publisher itself provides access to an AI service, name it here and say what it keeps.] With no AI service set up, or with an AI installed on the computer, nothing leaves the computer.

## 6. What is never done

- No sale or rental of data, to anyone.
- No advertising use, no profiling, no analytics.
- No use unrelated to what you ask Blue; no use to determine creditworthiness or for lending.
- No code from the Internet: the extension only runs its own code.

The use and transfer by the extension of information it receives adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## 7. Your questions

The publisher holds no data from the extension: it has nothing to hand over or erase on its side. For any question about this policy: [TO FILL IN: contact e-mail address]. For what an AI service received, contact that service.

## 8. Changes

If the extension changes what it reads or transmits, this page changes before the new version, and its date with it.
