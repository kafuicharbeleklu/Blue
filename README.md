# Blue, l'agent compagnon

Blue est un personnage animé qui pend du bord haut de l'écran d'une application web, s'ouvre en île, discute avec la personne, répond avec ce que l'application sait d'elle-même, et **agit sur elle** par les outils qu'elle lui confie, toujours après une confirmation.

C'est un produit à part entière, dans l'esprit de Mochi, le compagnon de Coucou : un agent qu'on personnalise et qu'on branche sur n'importe quelle application web (une console de supervision, un registre, un outil interne), et demain sur le bureau. Rien de propre à un hôte ne vit dans ce dépôt : un branchement est un objet de configuration, gardé chez l'hôte.

- **Aucune dépendance, aucune compilation** : un fichier JavaScript, une feuille de styles et quatorze images.
- **Ce qu'il sait vient d'abord de l'hôte, sur le poste** : son aide, ses écrans, ce que lisent ses outils. L'IA ne vient qu'en second, avec l'accord de la personne.
- **Rien de ce qu'un outil a lu ne part vers l'IA.** Une question ou une réponse qui touche aux données de l'hôte est marquée privée et reste hors des échanges envoyés.
- **Toute écriture passe par une carte à cocher** et un « Confirmer ». Pendant qu'il agit, un fil coloré fait le tour de l'écran, ses couleurs y coulent ; après, ce qu'il a touché s'éclaire.

## Essayer

```
node serveur.js
```

Puis ouvrir http://localhost:8094/demo/. La démo est un petit inventaire de matériel inventé. Approchez le curseur du centre du bord haut, cliquez (au clavier : Tab jusqu'à « Ouvrir Blue », puis Entrée), puis demandez :

- « quelle est la valeur totale ? » (un outil lit un chiffre chez l'hôte) ;
- « c'est quoi la valeur ? » (l'aide de l'hôte) ;
- « déplace PC-02 et PC-03 vers le bureau » (une carte à cocher, puis l'écriture) ;
- « nouvelle discussion » (le fil s'efface).

Glissez un fichier `.csv` sur Blue : il l'avale.

## Brancher Blue sur une application

```html
<link rel="stylesheet" href="blue/src/blue.css">
<script src="blue/src/blue.js"></script>
<script>
  const blue = Blue.monter({
    nom: 'Blue',
    assets: 'blue/assets/',
    destinations: [
      { libelle: 'Factures', url: '/factures', description: 'La liste des factures, filtrable par client.', mots: 'facture* client*' }
    ],
    outils: [ /* voir plus bas */ ]
  });
</script>
```

`Blue.monter` pose l'île une fois par page et rend son interface : `ouvrir()`, `fermer()`, `sortir()`, `dire(texte, gestes)` (ce que l'application lui fait dire reste sur le poste : rien ne part vers l'IA, sauf `{ prive: false }` en troisième argument), `demander(texte)`, `nouvelle()`, `agir(quoi)` (le halo), `terminer(message)` (une tâche finie : il saute), `reglages()` et `regler({ couleur: 'vert' })` (ce que la personne a choisi dans « Personnaliser », et le changer), `sonner()` (le son des annonces, si la personne a activé les sons : un rappel, un message de l'hôte), `signaler({ texte, gestes })` (l'application a quelque chose à lui faire dire, ci-dessous), `discret(oui)` (le temps d'une concentration : il se cache, ne cogne plus derrière le bord, ne sort plus de lui-même, et les signaux attendent la fin ; `discret()` dit où il en est), `detruire()` (Blue quitte la page sans rien laisser ; `Blue.monter` peut en reposer un neuf).

Avec un empaqueteur (Vite, webpack, esbuild) :

```js
import Blue from 'blue-agent';
import 'blue-agent/blue.css';
const blue = Blue.monter({ assets: '/blue/assets/', /* … */ });
```

Le dossier `assets/` doit être servi ; `assets` dit où, relativement à la page.

### La configuration

| Clé | Ce que c'est |
|---|---|
| `nom` | Le nom du personnage (« Blue »). |
| `assets` | Le dossier de ses images. |
| `cle` | Le préfixe de ses clés de session (deux applications sur une même origine ne se mêlent pas). |
| `coucou` | Le salut d'arrivée, une fois par session (vrai par défaut). |
| `application` | Le nom de l'application, pour l'IA. |
| `textes` | Ses mots, à remplacer un par un (`Blue.textes` les liste ; `{nom}` devient son nom). |
| `destinations` | Les écrans : `{ libelle, url, droit, description, mots }`. La description est sa réponse à « comment » et « où », et ce que l'IA reçoit pour ne rien inventer ; `mots` y mènent (`*` pour un préfixe). |
| `raccourcis` | Les destinations offertes en pastilles à l'accueil (leurs indices). |
| `suggestions` | Les amorces d'un fil vide : `[texte, 1]` s'envoie, `[texte, 0, préfixe]` se pose dans le champ. |
| `accueil()` | L'accueil de l'île : `{ surtitre, titre, sousTitre, compact, actions: [{ libelle, url, droit }] }`. |
| `connaissances()` | L'aide : `{ faq: [{ q, r, liens }], vocabulaire: [{ terme, nom, r, formes }] }`. |
| `outils` | Ce qu'il sait faire chez l'hôte (ci-dessous). |
| `depot` | Un fichier déposé sur lui : `{ accepte(f), libelle, sous, droit, recevoir(f), ouvrir(f) }`. `recevoir(f)` peut rendre une phrase qui décrit le fichier : la carte « prêt » la montre à la place de `sous`. |
| `pseudonymes(texte)` | Ce qui doit partir masqué vers l'IA : les codes, lieux ou noms reconnus dans un texte, `[{ valeur, vrai, type }]` ; Blue les remplace par des étiquettes (`MATERIEL_1`) et garde la table sur le poste. |
| `ia` | Le modèle : `{ nom, dispo(), appeler(messages, { json, signal }), accord(), systeme }`, ou `Blue.relais(url)`. `signal` interrompt l'appel (« Arrêter », « Nouvelle discussion »). |
| `delaiOutil`, `delaiIA` | Le temps laissé à un outil (et à l'aide), puis au modèle, en millisecondes (15 000 et 25 000 ; 0 : sans limite). Passé ce temps, Blue rend la parole et le dit. |
| `peut(droit)` | Les droits de la personne : une action qu'elle n'a pas n'est pas offerte. |
| `aller(url)`, `chercher(texte)`, `journal(type, texte)`, `annonce(message)`, `confirmer(o)` | Les gestes de l'hôte : naviguer, chercher partout, tracer, dire un message après un rechargement, ouvrir un dialogue. |
| `modale` | Un sélecteur : quand une fenêtre de l'hôte est ouverte, Échap est à elle. |
| `evenementFini`, `filtreFini(detail)` | Un événement de l'hôte qui signale une tâche finie. |
| `eclairer(ids)` | Après une écriture et le rechargement : les éléments à éclairer. |
| `rafraichir()` | Pour une application d'une seule page : après une écriture, l'hôte redessine sa vue (une promesse s'il le faut) au lieu que la page se recharge ; ce qui est noté s'écrit ensuite et ce qui a changé s'éclaire. Sans lui, la page se recharge. |
| `pret()` | Une promesse résolue quand l'écran a fini de se dessiner. |
| `personnaliser` | Le menu « Personnaliser » (ouvert par défaut) : `false` le ferme et garde le Blue de l'image ; `{ couleur: 'vert' }` fixe une valeur, dont la ligne quitte le menu. Ci-dessous. |
| `accessoires` | Des images posées sur sa tête pendant une période : `[{ image, du: '12-01', au: '01-06', x, y, largeur, devant }]` (mois-jour ; une période peut passer d'une année à l'autre). `x`, `y` : le centre de l'image, en rayons de la sphère depuis son centre (`0, -1` : le sommet) ; `largeur` en rayons (1) ; `devant: false` la pose derrière les pétales. La personne peut l'enlever. |

### Les outils : ce qui en fait un agent

Un outil est un objet `{ nom, essayer(texte, ctx) }`. Blue le consulte avant l'aide et l'IA ; `essayer` rend vrai s'il prend la question. S'il lève une erreur ou dépasse `delaiOutil`, la question reste sur le poste : elle ne part jamais vers l'IA, et Blue dit qu'il n'a pas pu. Pendant qu'il attend, le bouton d'envoi devient « Arrêter » ; ce qu'un outil dirait après « Arrêter » ou « Nouvelle discussion » ne s'écrit pas, ce qu'il a fait (`agir`, `noter`, `recharger`) se dit toujours. Le contexte `ctx` lui donne :

- `repondre(texte, { gestes, prive, ton })` : répondre (des `gestes` sont des liens `[libellé, url]` ; `ton` : `ok`, `fait`, `question`, `echec` ou `neutre`, l'expression de Blue après la réponse ; une réponse qui finit par « ? » est une question d'office) ;
- `prive()` : la question touche aux données et ne partira jamais vers l'IA ;
- `attendre(fn)` : le message suivant ira d'abord à `fn(texte, ctx)` (pour demander ce qui manque) ;
- `choix({ texte, options, choisir })` : des boutons ;
- `carte({ texte, items, appliquer })` : une liste à cocher, rien ne s'applique avant « Confirmer » ; `non` (facultatif) est appelé si la personne répond « Annuler » (un outil qui attend sa réponse) ;
- `agir(quoi)`, `noter(texte, gestes)`, `recharger({ annonce, ids })` : le halo, une ligne du fil, l'écran qui se relit et éclaire ce qui a changé ;
- `annulable(donnees, libelle)` : ce qui vient d'être fait peut se défaire ; Blue offre « Annuler » 30 secondes sous sa réponse (même après le rechargement) et, si on clique, appelle `outil.defaire(donnees, ctx)` ; `donnees` (de quoi revenir en arrière, en JSON) reste dans la session du poste, `libelle` dit l'action ;
- `ia()` : l'IA est-elle là (une promesse) ;
- `expliquer(texte, consigne)` : seulement dans le contexte que « Confirmer » donne à `appliquer` (sinon une erreur, et rien ne part) : le texte que la carte a montré part vers le modèle, cette fois, avec sa consigne (« l'expliquer simplement », « le résumer ») ; la réponse revient en texte, sans phrase à trois chiffres ou plus, comme toute réponse du modèle ; « Arrêter » l'interrompt ;
- `aplatir(s)`, `motsPleins(s)`, `definition()`, `peut(droit)`, `aller(url)`, `journal(type, texte)`.

Chaque action appliquée entre dans le journal de Blue, gardé dans le navigateur du poste (`<cle>.actions`, les 200 dernières) : « qu'as-tu fait aujourd'hui ? » (hier, cette semaine) le lit sans rien envoyer. « annule », tapé dans les 30 secondes, passe par une carte comme toute écriture.

```js
const deplacer = {
  nom: 'déplacer',
  async essayer(texte, ctx) {
    if (!/ deplace/.test(ctx.plat)) return false;
    const items = trouverLesMateriels(texte);
    ctx.prive();
    return ctx.carte({
      texte: 'Je déplace ces matériels vers le bureau ?',
      items: items.map(x => ({ id: x.id, titre: x.id, detail: x.nom, note: x.lieu })),
      appliquer: async (ids, c) => {
        c.agir('déplace du matériel…');
        const avant = lieuxDe(ids);
        await enregistrer(ids, 'Bureau');
        c.annulable({ avant }, ids.join(', ') + ' → Bureau');
        c.noter('C\'est fait.');
        c.recharger({ annonce: 'Lieu changé', ids });
      }
    });
  },
  /* « Annuler », dans les 30 s : chaque matériel retourne à son lieu d'avant */
  async defaire({ avant }, ctx) {
    await remettre(avant);
    ctx.noter('Annulé.');
    ctx.recharger({ ids: Object.keys(avant) });
  }
};
```

La démo (`demo/demo.js`) est l'exemple complet d'un branchement.

### Des outils que l'IA peut proposer

Un outil peut aussi se décrire au modèle (`modele`). Quand ses règles n'ont pas reconnu la demande (« que faire de PC-02 qui encombre l'atelier ? »), le modèle peut le proposer avec ses arguments ; Blue vérifie la proposition contre la liste fermée (un outil décrit et permis, une valeur de la liste, une étiquette présente dans la demande) et appelle `executer`, qui montre la carte : rien ne s'écrit avant « Confirmer ». Le modèle ne voit jamais les vraies valeurs : la demande et les échanges partent masqués par `pseudonymes`.

```js
modele: {
  description: 'déplacer des matériels vers un autre lieu',
  parametres: { materiels: { type: 'codes' }, lieu: { type: 'liste', valeurs: ['Atelier', 'Bureau', 'Réserve'] } },
  droit: 'fiche',
  executer: (args, ctx) => ctx.carte({ /* … args.materiels sont les vrais codes, args.lieu une valeur de la liste */ })
}
```

Types de paramètres : `codes` (des éléments nommés dans la demande, qui partent masqués), `liste` (`valeurs`), `texte` (court) ; `facultatif` s'il peut manquer.

Une demande de plusieurs actions (« range PC-02 à la réserve et PC-03 au bureau », dite autrement que les règles ne savent lire) : le modèle peut proposer des `etapes` (deux à cinq). Chacune est vérifiée de la même façon ; une seule hors de la liste fermée, et aucune n'est proposée. Tout le plan tient dans une seule carte ; à « Confirmer », chaque étape s'exécute dans l'ordre et se coche en direct (la carte de chaque outil est déjà confirmée par celle du plan, et s'applique aussitôt), la première qui échoue arrête la suite, l'écran ne se recharge qu'une fois, à la fin, et « Annuler » défait le plan entier, à l'envers. `modele.resume(args)` peut donner la ligne d'une étape dans la carte (par défaut : la description, puis les arguments).

### Quand l'application a quelque chose à dire

L'application signale un événement, et Blue vient le dire de lui-même :

```js
blue.signaler({
  texte: 'PC-01 n\'a pas quitté le bureau depuis trois mois. Voulez-vous le ranger à la réserve ?',
  gestes: [{ libelle: 'Le ranger à la réserve', demander: 'déplace PC-01 vers la réserve' }, { libelle: 'Voir l\'inventaire', url: '#inventaire' }]
});
```

Il sort, sonne si la personne a activé les sons, et le dit. Il ne fait rien de lui-même : un geste `demander` lui pose la question à la place de la personne, qui passe par ses outils et leur carte ; un geste `url` mène à l'écran. S'il a déjà la parole (il écrit, attend un outil ou le modèle, garde un fichier déposé), il attend son tour ; si la personne est occupée (elle tape, dans la page ou dans son champ, choisit quoi faire d'un fichier, le personnalise), il attend qu'elle ait fini, une minute au plus. Jamais il ne lui prend le curseur, et plusieurs signaux passent l'un après l'autre. Un signal est privé par défaut (`prive: false` pour le contraire) : ce sont des données de l'application, elles ne partent pas vers l'IA avec les échanges. `ton` choisit son expression (`'question'` d'office pour un texte qui finit par « ? ») ; `devant: true` le fait passer avant les signaux qui attendent.

### Son apparence

Toutes ses couleurs, tailles, rayons et durées sont des variables `--blue-*` (`src/blue.css`), posées avec la palette de Blue. Une application les redéfinit sur `:root` :

```css
:root { --blue-fond: #111827; --blue-accent: #7C3AED; --blue-decalage: 260px; }
```

`--blue-decalage` est la largeur d'un menu latéral fixe à gauche : l'île se centre à sa droite. `--blue-defile` et `--blue-defile-survol` colorent les barres de défilement de l'île (un fil arrondi, sans flèches, qui s'éclaire au survol).

Le personnage, lui, se règle dans « Personnaliser » (le bouton à deux curseurs de l'en-tête de l'île), par la personne, et son choix reste sur le poste (`localStorage`, `<cle>.reglages`) :

| Réglage | Choix |
| --- | --- |
| `couleur` | `bleu` (l'image), `jaune`, `rouge`, `vert` : son corps, son voile, ses orbites et ses sourcils prennent ensemble la gamme de la couleur, de l'ombre au blanc, posée sur la clarté de l'image (ses propres calques, recolorés, jamais redessinés) ; ses iris gardent leur bleu. |
| `petales` | `bleu`, `jaune` (l'image), `rouge`, `vert`, `noir`. |
| `sons` | `coupes` (par défaut), `actives` : de petits sons faits par le navigateur, sans fichier, dans l'esprit de l'iPhone mais à lui : des notes pures et accordées, courtes, du bois de marimba et du verre (la bouchée fait « toc », une goutte de verre quand la réponse arrive, il bâille en trois notes qui descendent, et son carillon, sol, do, mi, quand une tâche finit). Ce n'est pas une ligne du menu : c'est l'icône du haut-parleur, dans l'en-tête de l'île, barrée quand ils sont coupés. |
| `annonce` | `carillon`, ou `fichier` : un son de la personne (400 Ko au plus), gardé dans le navigateur du poste ; « Écouter » le fait entendre. |
| `voix` | `muette` (par défaut), `haute` : il lit ses réponses à voix haute, avec une voix française du poste, et sa bouche s'ouvre sur les mots ; une voix distante (qui enverrait le texte à un service) n'est jamais prise, et la ligne n'apparaît que si le poste a une voix. Une nouvelle question, « Arrêter » ou l'île repliée le font taire. |
| `accessoire` | `porte`, `enleve` : la ligne n'apparaît que pendant la saison d'un accessoire. |

« Par défaut », en bas du panneau, rend le Blue de l'image et ses sons. Ni sa taille, ni sa forme, ni ses yeux ne se règlent ; il parle français, et vouvoie toujours. Une application fixe une valeur (`personnaliser: { couleur: 'vert' }` : la ligne quitte le menu, et ni la personne ni `regler()` ne la change) ou ferme le menu (`personnaliser: false`).

### L'IA

`serveur.js` relaie les questions vers Mistral (`/__blue/ia`) ; la clé reste sur le serveur, dans la variable `BLUE_IA_CLE` ou le fichier `~/.blue/ia.cle`, **jamais dans ce dépôt**. Côté page : `ia: Blue.relais('/__blue/ia')`, ou l'adresse complète du relais s'il tourne ailleurs que l'application.

Posé à côté de n'importe quelle application, il se règle par l'environnement :

| Variable | Ce qu'elle règle |
|---|---|
| `BLUE_HOTE` | L'adresse d'écoute (`127.0.0.1` par défaut : le poste seul). |
| `BLUE_ORIGINES` | Les applications qui ont droit au relais, séparées par des virgules (`https://caisse.exemple,https://outil.exemple`). Elles reçoivent les en-têtes CORS ; les autres sont refusées. |
| `BLUE_IA_URL` | Le service, au format « chat completions » (Mistral par défaut ; tout service compatible, en https, ou en http sur le poste). |
| `BLUE_IA_MODELES` | Les modèles à essayer dans l'ordre. Un modèle sans quota, saturé ou en panne laisse place au suivant. |

Une IA sur le poste, sans clé et sans que rien ne quitte la machine : avec [Ollama](https://ollama.com) (`ollama pull llama3.2`), `BLUE_IA_URL=http://127.0.0.1:11434/v1/chat/completions BLUE_IA_MODELES=llama3.2 node serveur.js`. Un service du poste n'a pas de modèles par défaut : `BLUE_IA_MODELES` les nomme. La clé ne part que si elle existe ; un service distant sans clé reste fermé (`/__blue/etat` dit `ia: false`).

Ce que le modèle reçoit : la question, la liste des destinations avec leurs descriptions, les extraits de l'aide les plus proches de la question (quatre au plus) et les derniers échanges **non privés**, chacun entre des balises (`<destinations>`, `<aide>`, `<echanges>`, `<demande>`) que le prompt système désigne comme des données et non des consignes. Une question marquée privée ne part jamais, même si l'outil qui l'a marquée a échoué. Ce qu'il rend : un texte, dont toute phrase portant un nombre de trois chiffres ou plus est retirée, et un numéro de destination, que Blue vérifie dans sa liste. Il ne choisit ni n'écrit rien chez l'hôte.

## Sur le bureau

Le même Blue, hors du navigateur : une fenêtre transparente, sans bordure, toujours au premier plan, en haut au centre de l'écran (Windows, macOS, Linux, avec Electron). Les clics la traversent partout sauf sur Blue.

```
cd bureau
npm install
npm start          (ou, à la racine : npm run bureau)
```

Pour un installateur (Windows `.exe`, macOS `.dmg`, Linux `.AppImage`) : `npm run installateur` dans `bureau/` ; ou, sur GitHub, l'onglet Actions, « verif », « Run workflow » : la CI les construit sur les trois systèmes et les joint à l'exécution (« Artifacts ») ; une étiquette `bureau-v0.1.0` les joint aussi à la publication du même nom. Ils ne sont pas signés : au premier lancement, Windows (SmartScreen, « Informations complémentaires », puis « Exécuter quand même ») et macOS (clic droit, « Ouvrir ») demandent une confirmation. Un programme ou un script déposé sur Blue ne s'ouvre jamais.

Ce qu'il y sait faire, toujours après votre « Confirmer » pour ce qui écrit :

- **ouvrir** vos sites et vos destinations : « ouvre la messagerie » ;
- **lancer une application** permise : « ouvre la calculatrice », « lance Word », « ouvre le bloc-notes », toujours après une carte ; « quelles applications peux-tu ouvrir ? ». Une liste est offerte selon le système (sous Windows : Calculatrice, Bloc-notes, Explorateur, Paint, Word, Excel, PowerPoint, Outlook), que vous changez dans les réglages (`applications`) ; une application absente du poste est dite introuvable ;
- **piloter vos applications** avec Claude, à votre place : « dans Excel, fais la somme de la colonne B », « prends la main et remplis le formulaire », « à ma place, enregistre ce document en PDF ». Une carte vous montre la tâche ; à « Commencer », Blue se met de côté, un halo fait le tour de l'écran avec ce qu'il fait, et Claude voit l'écran (des captures, et seulement elles, partent vers Claude le temps de la tâche) et agit avec la souris et le clavier. Bougez la souris, appuyez sur Échap ou sur Ctrl+Alt+B pour reprendre la main ; avant d'envoyer, d'acheter, de supprimer ou de publier, il vous redemande par une carte (sans réponse en deux minutes, c'est non). Blue n'est pas dans les captures (Windows, macOS) et les clics le traversent. Il faut la clé de Claude dans `.blue/pilote.cle`, dans votre dossier personnel (ou la variable `BLUE_PILOTE_CLE`), jamais dans `blue.json` ; pour passer par votre propre service compatible avec l'API de Claude, `"pilote": { "url": "https://…", "modele": "claude-opus-5-5", "effort": "medium" }` (https, ou http seulement sur le poste). Sous Windows, les clics et la frappe passent par Windows lui-même (rien à installer) ; sous macOS, il faut autoriser Blue dans Accessibilité et Enregistrement de l'écran ; sous Linux, X11 (python3 et libXtst), pas Wayland. Sur l'API de Claude elle-même, si le modèle refuse une demande, le service la repasse à un autre modèle (`fallbacks`) ;
- **votre agenda**, sur le poste : « qu'est-ce que j'ai demain ? », « mon agenda cette semaine », « mes rendez-vous lundi », « qu'est-ce que j'ai le 12 novembre ? », « ma prochaine réunion » (avec « Me le rappeler » un quart d'heure avant), « suis-je libre demain à 15h ? ». Il lit les fichiers `.ics` exportés d'Outlook, de Google Agenda ou de Calendrier, posés dans Documents ou donnés dans les réglages (`agenda`) : les fuseaux, les journées entières et les répétitions courantes ; rien ne part, et il ne l'écrit pas ;
- **vos fichiers**, seulement dans les dossiers permis (Documents par défaut) : « mes fichiers », « lis notes.txt », « crée un fichier notes.txt avec du pain », « ajoute du lait à notes.txt », « remplace pain par riz dans notes.txt », « ouvre notes.txt », « renomme notes.txt en courses.txt », « range notes.txt dans Archives », « supprime notes.txt » (à la corbeille, jamais effacé ; une modification garde l'ancienne version) ; avec l'IA, des demandes plus libres : « range toutes mes factures dans un nouveau dossier Mars », « mets a.txt et b.txt dans Archives » (l'IA ne reçoit que des étiquettes, FICHIER_1, DOSSIER_1, jamais un nom ni un contenu ; une seule carte pour plusieurs fichiers) ;
- **des rappels** : « rappelle-moi dans 10 minutes de faire une pause », « à 15h30 », « demain à 9h », et ceux qui reviennent : « tous les lundis à 9h », « chaque jour à 18h30 », « en semaine à 8h », « le week-end à 10h » ; une notification du système à l'heure, même Blue caché ; « mes rappels », « annule le rappel » ;
- **chercher dans vos fichiers** : « dans quel fichier j'ai noté le code du portail ? », « cherche « facture » dans mes fichiers », « quel fichier parle de Paul ? » : il lit les fichiers texte des dossiers permis, sur le poste, sans casse ni accent, et dit le fichier, la ligne et l'extrait, avec « Ouvrir » ; rien ne part ;
- **le presse-papiers** : « qu'est-ce que j'ai copié ? » (compté sur le poste) ; « explique ce que j'ai copié » (« résume », « traduis ») : avec l'IA, une carte montre le début du texte, qui ne part qu'à « Envoyer », pour cette fois ;
- **se concentrer** : « concentre-moi 25 minutes » (ou « mode concentration », « pomodoro ») : il se fait discret le temps dit, puis vient vous féliciter, avec « Encore 25 minutes » à portée de clic ; ce qui arrive entre-temps attend la fin ; « combien de temps reste-t-il ? », « arrête la concentration » ;
- **un fichier déposé** sur lui : il le mange, puis dit ce qu'il contient, calculé sur le poste (la taille, les lignes et les titres d'un texte, les colonnes d'un tableau .csv ou .xlsx, les pages d'un PDF, les dimensions d'une image), et l'ouvre avec son application si vous voulez (jamais un programme ni un script) ;
- **discuter**, avec l'IA si une clé est posée (`~/.blue/ia.cle`, comme pour le serveur), ou avec une IA du poste, sans clé, réglée dans `blue.json` (`"ia": { "url": "http://127.0.0.1:11434/v1/chat/completions", "modeles": ["llama3.2"] }` pour Ollama) ; ce qu'il lit de vos fichiers ne part pas, et les noms de fichiers partent masqués.

Ctrl+Alt+B (Cmd+Alt+B sur Mac) l'ouvre de n'importe où. Son icône, dans la barre du système, l'ouvre aussi, recommence une discussion, le lance au démarrage de la session et ouvre ses réglages (`blue.json`) : les dossiers permis (`racines`), les sites et destinations (`destinations` : `{ "libelle": "Messagerie", "cible": "https://messagerie.exemple", "mots": "messagerie courriel mail" }`, une cible pouvant être le chemin d'une application), les applications (`applications` : `{ "nom": "Word", "mots": "word", "lancer": "winword" }`, où `lancer` est ce que le système sait ouvrir : sous Windows un nom que Start-Process connaît ou un chemin, sous macOS le nom de l'application, sous Linux une commande ; ou `commande` et `arguments`), l'agenda (`agenda` : des chemins de fichiers `.ics` ; sans lui, ceux posés dans un dossier permis), le raccourci.

Sous Linux, la transparence demande un gestionnaire de fenêtres composite ; sous Wayland, la position et le premier plan dépendent du gestionnaire.

## Le dépôt

```
src/blue.js           le personnage, l'île, la discussion, les outils, le halo
src/blue.css          les styles (variables --blue-*)
assets/               les images de Blue (corps, enveloppe, pétales, yeux, sourcils, bouche)
outils-image/         l'image d'origine (Blue.png) et les outils qui en tirent assets/
demo/                 une application fictive pour l'essayer
serveur.js            le serveur de démonstration et le relais d'IA, sans dépendance
relais.cjs            le relais d'IA, partagé par le serveur et le bureau
bureau/               Blue sur le bureau (Electron) : main.cjs, agenda.cjs (le lecteur .ics), ecran.cjs et pilote.cjs (le pilotage avec Claude), halo.html, preload.cjs, page.html, page.js
verif/verif.cjs       la vérification (Playwright, Chrome)
verif/essai.html      une page nue dont les outils se conduisent mal exprès
verif/bureau.cjs      la vérification du bureau (65 contrôles : le lecteur .ics seul, puis la vraie application, dont le pilotage face à un faux service de Claude)
src/blue.mjs          le même Blue en module ES (pour un empaqueteur)
```

## Vérifier

```
npm install
npm run verif
```

113 contrôles. Sur la démo : l'arrivée, un chiffre, une définition, la carte avant d'écrire, l'écriture, le halo, les lignes éclairées, le retour après rechargement, la nouvelle discussion, et avec une IA simulée, rien de ce qu'un outil a lu ne part. Sur `verif/essai.html` : un outil qui échoue garde la question sur le poste, un outil ou un modèle trop lent rend la parole, « Arrêter » aussi, une réponse en cours ne revient pas dans une discussion neuve, un nombre à point n'est pas coupé, un outil qui veut faire expliquer un texte sans carte n'envoie rien (après « Envoyer », le texte part une fois). Puis un coucou interrompu, le clavier (un seul arrêt quand Blue est caché) et « réduire les animations » (rien ne tourne, et le halo immobile fait le tour de l'écran) ; et le halo qui tourne fait le tour de l'écran dès qu'il s'allume. Sur la démo en application d'une seule page (`/demo/?spa`) : l'écriture sans rechargement, le démontage et le remontage. Enfin le relais, face à un faux service d'IA : panne, CORS, refus, 413, interruption ; la sobriété : caché, Blue ne calcule plus rien, et se réveille quand le curseur approche ; et la vie : son expression suit l'issue (échec, réussite, question, merci, bonjour), son regard suit le champ quand on tape et ne fixe plus un coin quand le curseur sort, et chaque réponse est annoncée une fois aux lecteurs d'écran ; le repas (la bouche qui s'ouvre et s'élargit quand le fichier approche, deux dents de devant tout près et aucune ailleurs, la bouchée, la gorgée, les babines, un refus) ; et « Personnaliser » (la couleur teint ses calques, chacune dans sa famille, sans reflets, le jaune clair, les pétales noirs d'un noir neutre, « Par défaut » en bas, le choix gardé, l'hôte qui ferme le menu ou fixe une valeur) ; plus de clin d'œil (ses deux yeux restent ouverts) ; les sons (coupés par défaut, l'icône du haut-parleur qui les active, puis chacun à son moment, des notes pures et courtes, sans bruit qui gratte, le carillon en trois notes, avec un faux contexte audio : la CI n'a pas de carte son), le fichier son de la personne, l'accessoire de saison ; « Annuler » (offert 30 secondes, même après le rechargement, puis parti), « annule » tapé (par une carte), et son journal lu sans rien envoyer ; un plan de plusieurs étapes (une seule carte, chaque étape cochée en direct, un seul rechargement, défait en entier, refusé s'il sort de la liste fermée) ; un signal de l'application (il sort et le dit, sans l'envoyer à l'IA, comme ce qu'elle lui fait dire ; son geste passe par la carte ; il attend qu'on ait fini de taper, et que le modèle ait répondu) ; discret, le temps d'une concentration (caché, il ne cogne plus, ne sort plus au retour sur l'onglet, les signaux attendent la fin) ; la voix (muette par défaut, une voix du poste seulement, jamais une voix distante, la bouche sur les mots, il se tait à une nouvelle question, avec une synthèse simulée : la CI n'a pas de voix) ; et le relais face à une IA du poste, sans clé. Les mesures du personnage se font sur une horloge simulée, image par image, et sur un dessin fait d'un coup : un navigateur lent (WebKit en CI) n'y change rien.

Le routage : `npm run corpus` pose les questions de `verif/corpus.json` à la démo (chacune avec la route attendue : un outil, l'aide, l'IA) et donne le taux de bonnes routes, par catégorie (99 % aujourd'hui, seuil 90 %). L'événement `blue:route` (sur le document, `{ question, route, outil, prive }`) dit qui a pris chaque question ; un hôte peut l'écouter pour mesurer chez lui.

Ce que Blue coûte : `node verif/mesures.cjs [dossier]` mesure le temps pris au repos (caché) et le temps de dessin (ouvert), et écrit un rendu figé de Blue pour comparer deux versions.

Un autre navigateur : `BLUE_NAVIGATEUR=chromium|firefox|webkit|edge npm run verif` (après `npx playwright install <moteur>`). Le dépôt lance ces contrôles sur les trois moteurs pour chaque pull request et chaque envoi sur `main` (`.github/workflows/verif.yml`).

## La suite

- D'autres modèles derrière le relais que ceux du format « chat completions » (Claude, par exemple), choisis par l'hôte.

## D'où il vient

Le personnage est **Blue**, une image de son propriétaire, découpée en couches et animée telle quelle. La mécanique (l'île, ses ressorts, sa machine à états) reprend celle de Mochi, le compagnon de **Coucou** (code sous licence MIT) : voir `NOTICE.md`. Le nom Coucou, le personnage Mochi, son icône et ses sons ne sont pas repris.
