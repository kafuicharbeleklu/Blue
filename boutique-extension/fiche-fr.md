# Blue pour le navigateur : la fiche des boutiques (français)

Les textes à coller dans la fiche de chaque boutique. Ils décrivent la version 0.4.1 telle qu'elle est (`navigateur/fond.js`, `navigateur/manifest.json`) ; une nouvelle commande ou permission demande de les relire. Les passages entre crochets « [À REMPLIR : …] » attendent l'éditeur.

---

## Nom

> Blue pour le navigateur

23 caractères (Chrome : 75 au plus ; addons.mozilla.org : 50 au plus). Le nom vient du manifeste : le Chrome Web Store et Edge le reprennent tel quel.

## Résumé (132 caractères au plus)

Le Chrome Web Store et Edge le tirent du champ `description` du manifeste ; `empaqueter.cjs` l'y met (121 caractères) :

> Relie ce navigateur à l'application Blue de cet ordinateur : il lit la page, la remplit avec votre accord, ouvre un site.

Pour addons.mozilla.org, le résumé peut aller jusqu'à 250 caractères (186 ici) :

> Relie ce navigateur à l'application Blue de cet ordinateur : il lit la page, la remplit avec votre accord, ouvre un site. Il ne lit jamais un mot de passe, un code ni une carte bancaire.

## Catégorie

| Boutique | Catégorie | Remarque |
| --- | --- | --- |
| Chrome Web Store | Outils (Tools) | « Workflow et planification » conviendrait aussi ; « Outils » dit le mieux un lien vers une application |
| Microsoft Edge Add-ons | Productivité (Productivity) | à choisir dans la liste de Partner Center, page Properties |
| addons.mozilla.org | Autre (Other) | la liste de Firefox n'a pas de catégorie de productivité ; une seule suffit |

## Description complète

Pour le Chrome Web Store (champ « Description »), Edge (250 caractères au moins, 10 000 au plus : celle-ci en a environ 2 000) et addons.mozilla.org (champ « Description »). Remplacer le lien de la politique avant de coller.

> Blue pour le navigateur relie votre navigateur à Blue, l'application compagnon installée sur votre ordinateur. Seule, l'extension ne fait rien : elle fait ce que Blue lui demande, quand vous le demandez à Blue.
>
> Ce que Blue peut alors faire dans l'onglet ouvert :
> • lire la page (son titre, son texte, ses champs et ses boutons) pour vous en parler ;
> • remplir des champs, après une carte où vous voyez chaque valeur et confirmez ; le formulaire n'est pas envoyé : vous vérifiez, puis vous l'envoyez ;
> • cliquer un bouton que vous nommez, faire défiler la page, revenir en arrière, avancer, recharger ;
> • ouvrir une adresse, ou retrouver un site par son nom parmi vos onglets ouverts et votre historique ;
> • avec un service d'IA que vous avez réglé dans Blue, faire une tâche entière dans vos sites (« dans mon navigateur, … ») : après votre accord, l'IA lit les pages et y agit ; avant de cliquer un bouton qui enregistre, envoie, valide, supprime ou paie, Blue vous demande votre accord ; « arrête » l'arrête.
>
> Ce qu'elle ne fait jamais :
> • lire ou remplir un mot de passe, un code à usage unique ou un numéro de carte bancaire ;
> • communiquer avec autre chose que Blue : elle se connecte seulement à 127.0.0.1, sur cet ordinateur ; elle n'a ni serveur, ni compte, ni publicité, ni statistiques ;
> • exécuter du code venu d'ailleurs : Blue lui envoie des commandes d'une liste fermée.
>
> Se relier : dans Blue, dites ou tapez « relie mon navigateur » et validez la carte. Chrome et Edge se relient seuls dans les minutes qui suivent ; dans Firefox, entrez dans la fenêtre de l'extension le code à 6 chiffres que Blue montre. « Oublier », dans cette fenêtre, défait le lien.
>
> Ce qui part, et où : ce que l'extension lit va à Blue, sur votre ordinateur. Blue n'en envoie une partie à un service d'IA que si vous le demandez, après une carte qui dit ce qui part (le résumé d'une page, une tâche dans le navigateur). Le détail : [À REMPLIR : adresse de la politique de confidentialité].
>
> Il faut l'application Blue sur le même ordinateur (Windows, macOS ou Linux) : [À REMPLIR : adresse de téléchargement de Blue]. L'interface est en français.

Pour addons.mozilla.org seulement, ajouter une dernière ligne :

> Firefox 140 ou plus. Firefox vous montre à l'installation ce que l'extension transmet à Blue : le contenu des pages, votre activité de navigation et ce qu'un formulaire peut porter de personnel.

## Captures d'écran

À faire par l'éditeur, sur une page inventée (aucun portail ni nom réel ; par exemple le formulaire de `demo/` ou une page de test faite pour l'occasion, avec « Camille Martin » comme nom). Une même série de 1280 × 800 sert aux trois boutiques.

| Boutique | Exigé | Tailles |
| --- | --- | --- |
| Chrome Web Store | 1 au moins, 5 au plus | 1280 × 800 ou 640 × 400, coins carrés, sans marge |
| Edge Add-ons | facultatif, 6 au plus | 1280 × 800 ou 640 × 480 |
| addons.mozilla.org | facultatif | 1280 × 800 conseillé |

Proposition de série, avec sa légende :

1. La carte « Je relie votre navigateur à Blue ? » et son bouton « Relier ». Légende : « Se relier une fois, d'un clic, dans Blue. »
2. Une carte de remplissage, chaque champ et sa valeur cochés, au-dessus du formulaire. Légende : « Rien n'est rempli avant votre accord. »
3. La réponse de Blue à « que dit cette page ? ». Légende : « Blue lit la page ouverte pour vous en parler. »
4. La fenêtre de l'extension : « Relié à Blue. ». Légende : « Elle ne parle qu'à Blue, sur cet ordinateur. »
5. (facultatif) La carte d'une tâche dans le navigateur, avec ce qui part vers l'IA. Légende : « Avec une IA, une tâche entière, après votre accord. »

Ces visuels montrent Blue : l'éditeur les valide avant de les déposer.

## Icône et logo

- Icône de la fiche Chrome : `dist/visuels/icone-boutique-128.png` (128 × 128, dessin de 96, marge transparente de 16).
- Logo de la fiche Edge : `dist/visuels/logo-edge-300.png` (300 × 300).
- addons.mozilla.org prend l'icône du paquet.

Toutes viennent de `assets/corps.png`, l'image dont l'application du bureau fait déjà son icône ; l'éditeur peut poser les siennes dans `boutique-extension/icones/` (voir `README.md`).

## Mots de recherche (Edge : 7 au plus, 30 caractères chacun, 21 mots en tout)

> Blue · compagnon de bureau · remplir un formulaire · lire la page · assistant · agent IA · automatisation

## Coordonnées

| Champ | Valeur |
| --- | --- |
| Site de l'extension (Chrome « Page d'accueil », Edge « Website », Firefox « Site d'assistance ») | [À REMPLIR : page de Blue sur le site de l'éditeur] |
| Assistance (Chrome « URL d'assistance », Edge « Support contact detail », Firefox « Adresse électronique d'assistance ») | [À REMPLIR : adresse électronique ou page d'assistance] |
| Politique de confidentialité | [À REMPLIR : adresse publique de `confidentialite.md` mise en page] |
| addons.mozilla.org : adresse de la fiche | `blue-pour-le-navigateur` (proposition ; elle donne `addons.mozilla.org/firefox/addon/blue-pour-le-navigateur/`) |
| addons.mozilla.org : licence | [À REMPLIR : choix de l'éditeur, par exemple « Tous droits réservés »] |
