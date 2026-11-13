# Blue, l'agent compagnon

Blue est un personnage animé qui pend du bord haut de l'écran d'une application web, s'ouvre en île, discute avec la personne, répond avec ce que l'application sait d'elle-même, et **agit sur elle** par les outils qu'elle lui confie, toujours après une confirmation.

C'est un produit à part entière, dans l'esprit de Mochi, le compagnon de Coucou : un agent qu'on personnalise et qu'on branche sur n'importe quelle application web (un registre, un outil de réservation ou d'inventaire, un outil interne), et sur le bureau. Rien de propre à un hôte ne vit dans ce dépôt : un branchement est un objet de configuration, gardé chez l'hôte.

- **Aucune dépendance, aucune compilation** : un fichier JavaScript, une feuille de styles et quatorze images.
- **Ce qu'il sait vient d'abord de l'hôte, sur le poste** : son aide, ses écrans, ce que lisent ses outils. L'IA ne vient qu'en second, avec l'accord de la personne.
- **Rien de ce qu'un outil a lu ne part vers l'IA.** Une question ou une réponse qui touche aux données de l'hôte est marquée privée et reste hors des échanges envoyés. Ce que la personne nomme part masqué : les codes et les noms que l'hôte reconnaît, et d'office un courriel, un téléphone, un IBAN, un numéro de carte, une adresse IP ou une clé d'API, en étiquettes que Blue rend sur le poste.
- **Toute écriture passe par une carte à cocher** et un « Confirmer ». Pendant qu'il agit, un fil coloré fait le tour de l'écran, ses couleurs y coulent ; après, ce qu'il a touché s'éclaire.
- **Ce qu'il fait se voit, et l'application le sait.** L'en-tête dit « demande à l'IA… » tant qu'une question est hors du poste ; l'application reçoit ses cartes, ses écritures et ses appels à l'IA en événements, sans aucun texte.

## Essayer

```
node serveur.js
```

Puis ouvrir http://localhost:8094/demo/. La démo est un petit inventaire de matériel inventé. Approchez le curseur du centre du bord haut, cliquez (au clavier : Tab jusqu'à « Ouvrir Blue », puis Entrée), puis demandez :

- « quelle est la valeur totale ? » (un outil lit un chiffre chez l'hôte) ;
- « c'est quoi la valeur ? » (l'aide de l'hôte) ;
- « déplace PC-02 et PC-03 vers le bureau » (une carte à cocher, puis l'écriture) ;
- cochez deux lignes de l'inventaire, puis « déplace ceux-ci vers la réserve » (la carte des lignes cochées ; rien de coché, Blue demande « Lesquels ? ») ;
- « quelle est la durée d'un prêt ? » (un passage de la documentation de la démo, avec « Lire la suite ») ;
- « que sais-tu faire ? » (calculé sur le poste depuis sa configuration, avec des exemples qui se posent dans le champ) ;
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
| `textes` | Ses mots, à remplacer un par un (`Blue.textes` les liste ; `{nom}` devient son nom). `demandeIA` (« demande à {ia}… », {ia} : le nom du service) et `lIA` (« l'IA ») font l'en-tête pendant qu'une question part au modèle ; vide, `demandeIA` reprend son texte par défaut. |
| `destinations` | Les écrans : `{ libelle, url, droit, description, mots }`. La description est sa réponse à « comment » et « où », et ce que l'IA reçoit pour ne rien inventer ; `mots` y mènent (`*` pour un préfixe). Seuls les écrans que le rôle permet (`droit`) partent vers l'IA, chacun sous son numéro dans la liste. |
| `raccourcis` | Les destinations offertes en pastilles à l'accueil (leurs indices). |
| `suggestions` | Les amorces d'un fil vide : `[texte, 1]` s'envoie, `[texte, 0, préfixe]` se pose dans le champ. |
| `accueil()` | L'accueil de l'île : `{ surtitre, titre, sousTitre, compact, actions: [{ libelle, url, droit }] }`. |
| `connaissances()` | L'aide : `{ faq: [{ q, r, liens }], vocabulaire: [{ terme, nom, r, formes }], documents: [{ titre, url, texte, droit }] }`. Les documents sont une aide exportée en pages, en texte ou en Markdown simple (titres `#` ou soulignés, paragraphes, puces) : Blue y cherche sur le poste et cite sa source (plus bas, « La documentation de l'hôte »). |
| `outils` | Ce qu'il sait faire chez l'hôte (ci-dessous) ; chacun peut dire ce qu'il fait (`aide`, pour « que sais-tu faire ? »). |
| `depot` | Un fichier déposé sur lui : `{ accepte(f), libelle, sous, droit, refusDroit, aide, recevoir(f), ouvrir(f) }`. `recevoir(f)` peut rendre une phrase qui décrit le fichier : la carte « prêt » la montre à la place de `sous`. `refusDroit` : ce qu'il dit à un rôle qui n'a pas `droit`. `aide` : ce que le dépôt fait, dit à « que sais-tu faire ? » (une phrase, ou `{ titre, droit, dispo(c) }`). |
| `pseudonymes(texte)` | Ce qui doit partir masqué vers l'IA : les codes, lieux ou noms reconnus dans un texte, `[{ valeur, vrai, type }]` ; Blue les remplace par des étiquettes (`MATERIEL_1`) et garde la table sur le poste. Appelée pour la demande et pour chaque échange qui part, bornée par `delaiOutil` : si elle lève, ne répond pas ou ne rend pas une liste, rien ne part (la question reste sur le poste, Blue le dit, avec « Réessayer »). |
| `masquage` | Le masquage de base, actif par défaut, après les `pseudonymes` de l'hôte : un courriel, un téléphone, un IBAN, un numéro de carte, une adresse IP ou une clé d'API partent vers l'IA en étiquettes (`COURRIEL_1`, `TELEPHONE_1`, `IBAN_1`, `CARTE_1`, `IP_1`, `CLE_1`), rendues sur le poste. Une date, une heure, un prix, une quantité ou un code ne sont pas pris. `false` le coupe ; une liste (`['courriel', 'telephone']`) ne garde que ces familles (`courriel`, `telephone`, `iban`, `carte`, `ip`, `cle`). |
| `selection()` | Ce que la personne a sous les yeux : `{ ecran, items: [{ valeur, vrai, type }] }`. `ecran` : l'adresse de l'écran, qui ne compte que si c'est celle d'une destination ; `items` : ce qu'elle a coché ou sélectionné (comme les pseudonymes). Appelée une fois au début de chaque question, bornée par `delaiOutil`, figée pour le tour (`ctx.selection`). Vers l'IA, la sélection ne part qu'en étiquettes (`MATERIEL_1`) et en nombre, avec le numéro de l'écran : jamais une valeur, un libellé ni un texte de l'hôte. Un élément sélectionné dont la question écrit la valeur part en étiquette, et le reste jusqu'à la fin de la discussion, même quand la sélection change (les échanges suivants, « Réessayer ») ; si son `vrai` n'est ni un texte, ni un nombre, ni un booléen, sa valeur reste masquée, mais son étiquette ne sert d'argument à aucun outil. |
| `ia` | Le modèle : `{ nom, dispo(), appeler(messages, { json, signal }), accord(), systeme }`, ou `Blue.relais(url, etat, nom)`. `signal` interrompt l'appel (« Arrêter », « Nouvelle discussion »). `nom` se lit dans l'en-tête de l'île pendant qu'une question part au modèle (« demande à Mistral… ») ; sans nom, ou avec « IA » (celui de `Blue.relais`), il dit « demande à l'IA… ». Une erreur d'`appeler` peut porter sa `raison` (`quota`, `cle`, `panne`, `injoignable`, `reglage`, `longue`) : Blue dit la phrase qui lui va ; sans elle, il lit ce que le relais écrit (« quota atteint », « clé refusée »…), ou son code HTTP (`statut`, que `Blue.relais` garde). |
| `delaiOutil`, `delaiIA` | Le temps laissé à un outil (et à l'aide, à `selection()`, à l'écriture d'une carte après « Confirmer »), puis au modèle, en millisecondes (15 000 et 25 000 ; 0 : sans limite). Passé ce temps, Blue rend la parole et le dit. |
| `peut(droit)` | Les droits de la personne : ce qu'elle n'a pas n'est ni offert (destination, raccourci, action d'accueil, lien, dépôt), ni essayé (un outil qui porte `droit`), ni décrit au modèle. |
| `aller(url)`, `chercher(texte)`, `journal(type, detail)`, `annonce(message)`, `confirmer(o)` | Les gestes de l'hôte : naviguer, chercher partout, tracer (les événements de Blue, `blue:carte`, `blue:applique`… plus bas, avec leur objet ; et des lignes de texte : `ia`, l'accord donné ou une panne du modèle, et ce qu'un outil note par `ctx.journal(type, texte)`), dire un message après un rechargement, ouvrir un dialogue. |
| `modale` | Un sélecteur : quand une fenêtre de l'hôte est ouverte, Échap est à elle. |
| `secrets` | Un sélecteur : des champs secrets de plus (le champ, ou ce qui le contient), en plus des mots de passe et des `autocomplete` `current-password`, `new-password` et `one-time-code`. Quand l'un d'eux a le focus, Blue détourne la tête et ferme les yeux ; endormi, il ne bouge pas. Rien n'en est lu, ni la valeur ni la longueur. |
| `evenementFini`, `filtreFini(detail)` | Un événement de l'hôte qui signale une tâche finie. |
| `eclairer(ids)` | Après une écriture et le rechargement : les éléments à éclairer. |
| `rafraichir()` | Pour une application d'une seule page : après une écriture, l'hôte redessine sa vue (une promesse s'il le faut) au lieu que la page se recharge ; ce qui est noté s'écrit ensuite et ce qui a changé s'éclaire. Sans lui, la page se recharge. |
| `halo(oui)` | Pour un hôte dont la page n'est pas l'écran (le bureau : la fenêtre de Blue n'est qu'une bande en haut) : l'hôte dessine lui-même le fil lumineux de « il agit » au bord de l'écran, allumé (`true`) puis éteint (`false`) ; celui de Blue reste éteint. Sans lui, Blue le dessine au bord de la page. |
| `pret()` | Une promesse résolue quand l'écran a fini de se dessiner. |
| `personnaliser` | Le menu « Personnaliser » (ouvert par défaut) : `false` le ferme et garde le Blue de l'image ; `{ couleur: 'vert' }` fixe une valeur, dont la ligne quitte le menu. Ci-dessous. |
| `accessoires` | Des images posées sur sa tête pendant une période : `[{ image, du: '12-01', au: '01-06', x, y, largeur, devant }]` (mois-jour ; une période peut passer d'une année à l'autre). `x`, `y` : le centre de l'image, en rayons de la sphère depuis son centre (`0, -1` : le sommet) ; `largeur` en rayons (1) ; `devant: false` la pose derrière les pétales. La personne peut l'enlever. |

### Les outils : ce qui en fait un agent

Un outil est un objet `{ nom, essayer(texte, ctx), droit, aide }`. Blue le consulte avant l'aide et l'IA ; `essayer` rend vrai s'il prend la question. `droit` (facultatif) : le droit qu'il faut pour que Blue l'essaie et le décrive au modèle ; un rôle qui ne l'a pas (`peut`) ne se le voit pas offrir, ses règles locales comprises. `aide` : ce qu'il dit de lui à « que sais-tu faire ? » (plus bas). S'il lève une erreur ou dépasse `delaiOutil`, la question reste sur le poste : elle ne part jamais vers l'IA, et Blue dit qu'il n'a pas pu, avec « Réessayer ». Pendant qu'il attend, le bouton d'envoi devient « Arrêter » ; ce qu'un outil dirait après « Arrêter » ou « Nouvelle discussion » ne s'écrit pas, ce qu'il a fait (`agir`, `noter`, `recharger`) se dit toujours. Le contexte `ctx` lui donne :

- `repondre(texte, { gestes, prive, ton, reessayer })` : répondre (des `gestes` sont des liens `[libellé, url]`, ou des exemples `[libellé, null, null, null, texte]` qui posent leur texte dans le champ sans l'envoyer ; `ton` : `ok`, `fait`, `question`, `echec` ou `neutre`, l'expression de Blue après la réponse ; une réponse qui finit par « ? » est une question d'office ; `reessayer: true`, sous un échec que l'outil dit lui-même, ajoute « Réessayer » : la question de la personne, reposée par le même chemin ; restée sur le poste, elle y reste) ;
- `prive()` : la question touche aux données et ne partira jamais vers l'IA ;
- `attendre(fn)` : le message suivant ira d'abord à `fn(texte, ctx)` (pour demander ce qui manque) ;
- `choix({ texte, options, choisir })` : des boutons ;
- `carte({ texte, items, appliquer })` : une liste à cocher, rien ne s'applique avant « Confirmer » ; `non` (facultatif) est appelé si la personne répond « Annuler » (un outil qui attend sa réponse). Après « Confirmer », la carte a la parole le temps de son écriture : le champ attend (`textes.patienter`, « Un instant… ») et l'envoi devient « Arrêter ». Elle est bornée par `delaiOutil`, comme un outil (un plan : chacune de ses étapes ; une explication : `delaiIA`, le temps de l'appel). Passé le délai, ou à « Arrêter », Blue rend la main et le dit (`carteLongue`, `arreteCarte`) : ce que l'outil dirait ensuite est laissé, ce qu'il fait arrive encore, et la carte dit l'issue réelle (« Enregistré. », ou `nonEnregistre`, « Non enregistré. ») ; rien ne se refait de soi-même, ni « Réessayer », ni une seconde confirmation. L'écriture a échoué si elle lève, ou si l'outil dit lui-même son échec (`repondre(texte, { ton: 'echec' })`) : la carte dit « Non enregistré. », `blue:applique` « echoue », et le journal des actions ne la compte pas ; un plan arrêté le dit sur sa carte (« Je me suis arrêté après 1 étape(s) sur 3. »). L'écriture finie, la parole revient, sauf s'il écrit encore (sa fin la rendra) ;
- `agir(quoi)`, `noter(texte, gestes)`, `recharger({ annonce, ids })` : le halo, une ligne du fil, l'écran qui se relit et éclaire ce qui a changé ;
- `annulable(donnees, libelle)` : ce qui vient d'être fait peut se défaire ; Blue offre « Annuler » 30 secondes sous sa réponse (même après le rechargement) et, si on clique, appelle `outil.defaire(donnees, ctx)` ; `donnees` (de quoi revenir en arrière, en JSON) reste dans la session du poste, `libelle` dit l'action ;
- `ia()` : l'IA est-elle là (une promesse) ;
- `selection` : ce que la personne a sous les yeux, figé pour le tour (`{ ecran, items }`) ;
- `designe({ noms })` : ce que la question désigne de la sélection (« ceux-ci », « celui-ci », « cette ligne », « la sélection », « les lignes cochées » ; avec les `noms` de l'hôte, « ces matériels »). Elle rend leurs `vrai`, et Blue les regarde ; `null` si la question ne désigne rien. Rien de sélectionné : Blue demande « Lesquels ? » et rend `[]` (l'outil a pris la question), puis la réponse de la personne complète la demande (« voilà » la repose, « PC-02 et PC-03 » prend la place de « ceux-ci »). La question qui désigne reste sur le poste ;
- `expliquer(texte, consigne)` : seulement dans le contexte que « Confirmer » donne à `appliquer` (sinon une erreur, et rien ne part) : le texte que la carte a montré part vers le modèle, cette fois, avec sa consigne (« l'expliquer simplement », « le résumer ») ; il passe par le masquage de base (un courriel, un téléphone ou un IBAN y partent en étiquettes, rendues dans la réponse), et un `<texte>` ou `</texte>` qu'il porterait perd ses chevrons (‹texte›, ‹/texte›) : il ne peut pas fermer son cadre ; la réponse revient en texte, sans phrase à trois chiffres ou plus, comme toute réponse du modèle ; « Arrêter » l'interrompt, et une fois que sa carte n'a plus la parole (« Arrêter », son délai, une autre demande), rien ne part, même si ce qu'il attendait avant l'appel (l'IA, l'accord de l'hôte, `ia.accord`) revient ensuite ; le délai de la carte attend cet accord, le temps de la personne, et l'appel, qui a le sien (`delaiIA`) ; une panne rejette une erreur au message simple (« Le service d'IA a atteint son quota : réessayez dans une minute. », marquée `dite`, avec sa `raison`, et `reessayer: false` quand réessayer ne sert pas) : un outil qui l'attrape peut la relancer pour que sa carte l'affiche ;
- `aplatir(s)`, `motsPleins(s)`, `definition()`, `peut(droit)`, `aller(url)`, `journal(type, texte)`.

Chaque action appliquée (pas une écriture ratée) entre dans le journal de Blue, gardé dans le navigateur du poste (`<cle>.actions`, les 200 dernières) : « qu'as-tu fait aujourd'hui ? » (hier, cette semaine) le lit sans rien envoyer. « annule », tapé dans les 30 secondes, passe par une carte comme toute écriture.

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

« Que sais-tu faire ? » (« qu'est-ce que je peux te demander ? », « à quoi sers-tu ? », « comment peux-tu m'aider ? »…) reçoit une réponse calculée sur le poste, avant les outils, même sans IA, et rien ne part. Elle dit ce que chaque outil fait, le dépôt et les écrans que le rôle permet, puis propose des exemples qui se posent dans le champ d'un clic. Un outil le dit par `aide: { titre, exemples, droit, dispo(c) }`, ou par une phrase (son titre) :

- `titre` : ce qu'il fait, à l'infinitif et en minuscule ;
- `exemples` : des textes, ou des paires `[libellé, texte posé]` ;
- `droit` : un droit de plus pour le citer ;
- `dispo(c)` : vrai s'il est prêt sur ce poste ; sinon faux, ou un texte qui dit la marche à suivre. Il est alors dit « à régler », sans ses exemples. `c.ia()` dit si une IA est là ; un `dispo` qui lève ou dépasse `delaiOutil` compte pour faux.

Sans `aide`, sa description au modèle le dit, seulement si l'IA est là ; `aide: false` le tait. Ce que le rôle n'a pas n'est jamais cité. « aide » tapé seul reste à l'écran d'aide.

Quand quelque chose échoue, Blue le dit simplement et offre « Réessayer » : un outil qui lève une erreur ou dépasse son délai, une écriture ratée après « Confirmer », un choix qui échoue, une panne du modèle. La phrase de la panne suit la raison que le relais donne : quota atteint, clé refusée, service en panne ou injoignable, réglage qui manque, demande trop longue ; il n'y a pas de « Réessayer » quand réessayer ne servirait à rien. La question repasse par le même chemin : restée sur le poste, elle repart privée et ne peut pas partir vers l'IA, même si l'outil ne la marque plus ; une écriture repasse par sa carte ; une question déjà partie vers l'IA peut y repartir, telle qu'elle était partie. Le bouton sert une fois, même après un rechargement. Une erreur qui porte `reessayer: false` ne l'offre pas. Le détail de la panne va à la console, et au `journal` de l'hôte (`'ia'`, « échec : … »). Ces phrases se remplacent par `textes` : `iaQuota`, `iaCle`, `iaPanne`, `iaInjoignable`, `iaReglage`, `iaLongue`, `iaMuette`, `iaLente`, `reessayer`.

### Des outils que l'IA peut proposer

Un outil peut aussi se décrire au modèle (`modele`). Quand ses règles n'ont pas reconnu la demande (« que faire de PC-02 qui encombre l'atelier ? »), le modèle peut le proposer avec ses arguments ; Blue vérifie la proposition contre la liste fermée (un outil décrit et permis, une valeur de la liste, une étiquette présente dans la demande) et appelle `executer`, qui montre la carte : rien ne s'écrit avant « Confirmer ». Le modèle ne voit jamais les vraies valeurs : la demande et les échanges partent masqués par `pseudonymes`, puis par le masquage de base ; ses étiquettes redeviennent les valeurs sur le poste, exactement (FICHIER_10 n'est jamais FICHIER_1 suivi de 0).

```js
modele: {
  description: 'déplacer des matériels vers un autre lieu',
  parametres: { materiels: { type: 'codes' }, lieu: { type: 'liste', valeurs: ['Atelier', 'Bureau', 'Réserve'] } },
  droit: 'fiche',
  executer: (args, ctx) => ctx.carte({ /* … args.materiels sont les vrais codes, args.lieu une valeur de la liste */ })
}
```

Types de paramètres : `codes` (des éléments nommés dans la demande ou sélectionnés à l'écran, qui partent masqués : ceux de l'hôte, ou un courriel, un téléphone, un IBAN, que l'outil reçoit sous leur forme normale, un courriel en minuscules, un téléphone ou une carte en chiffres, un IBAN sans espace), `liste` (`valeurs`), `texte` (court) ; `facultatif` s'il peut manquer. Un `texte` proposé arrive à `executer` démasqué, sur le poste : un rappel ou un fichier créé ne gardent pas « FICHIER_1 ». Tout autre type (une faute de frappe, `code` pour `codes`, ou pas de type du tout) fait refuser la proposition au lieu de passer pour un texte, et Blue l'écrit dans la console au montage. `modele.droit` demande un droit de plus pour que le modèle puisse proposer l'outil ; le `droit` de l'outil vaut aussi pour sa porte du modèle.

Une demande de plusieurs actions (« range PC-02 à la réserve et PC-03 au bureau », dite autrement que les règles ne savent lire) : le modèle peut proposer des `etapes` (deux à cinq). Chacune est vérifiée de la même façon ; une seule hors de la liste fermée, et aucune n'est proposée. Tout le plan tient dans une seule carte ; à « Confirmer », chaque étape s'exécute dans l'ordre et se coche en direct (la carte de chaque outil est déjà confirmée par celle du plan, et s'applique aussitôt), la première qui échoue arrête la suite, l'écran ne se recharge qu'une fois, à la fin, et « Annuler » défait le plan entier, à l'envers. « Arrêter » arrête le plan avant l'étape suivante (celle en cours peut encore aboutir). `modele.resume(args)` peut donner la ligne d'une étape dans la carte (par défaut : la description, puis les arguments).

### La documentation de l'hôte

L'aide exportée en pages se donne dans `connaissances().documents` : `[{ titre, url, texte, droit }]`, en texte ou en Markdown simple. Blue la découpe une fois en passages : ses sections (une ligne `# Titre`, ou un titre souligné), puis ses paragraphes, regroupés jusqu'à environ 600 caractères ; puces, emphase, code et liens s'effacent. Au plus 200 documents, 100 000 caractères par document, un million en tout et 2 000 passages : le reste est ignoré.

- Sur le poste, sans IA : le passage qui nomme chacun des mots pleins de la question (deux au moins) répond, avec « Lire la suite › » vers son `url`, seulement là où un écran que l'aide couvre, le vocabulaire et la FAQ ne répondaient pas déjà.
- Avec l'IA : trois passages au plus partent, numérotés, choisis sur la demande masquée et sans ses étiquettes (un passage n'est pas choisi pour le code que la personne a nommé), et le modèle peut citer sa source. Blue la vérifie dans la liste envoyée et montre « Source : <titre> › » vers la page du passage, jamais une adresse venue du modèle.
- Un document qui porte un `droit` que le rôle n'a pas ne se montre pas et ne part pas.

Ses mots se remplacent par `textes` : `lireSuite`, `source` (avec `{titre}`), `documentation`.

### Quand l'application a quelque chose à dire

L'application signale un événement, et Blue vient le dire de lui-même :

```js
blue.signaler({
  texte: 'PC-01 n\'a pas quitté le bureau depuis trois mois. Voulez-vous le ranger à la réserve ?',
  gestes: [{ libelle: 'Le ranger à la réserve', demander: 'déplace PC-01 vers la réserve' }, { libelle: 'Voir l\'inventaire', url: '#inventaire' }]
});
```

Il sort, sonne si la personne a activé les sons, et le dit. Il ne fait rien de lui-même : un geste `demander` lui pose la question à la place de la personne, qui passe par ses outils et leur carte ; un geste `url` mène à l'écran. S'il a déjà la parole (il écrit, attend un outil ou le modèle, garde un fichier déposé), il attend son tour ; si la personne est occupée (elle tape, dans la page ou dans son champ, choisit quoi faire d'un fichier, le personnalise), il attend qu'elle ait fini, une minute au plus. Jamais il ne lui prend le curseur, et plusieurs signaux passent l'un après l'autre. Un signal est privé par défaut (`prive: false` pour le contraire) : ce sont des données de l'application, elles ne partent pas vers l'IA avec les échanges. `ton` choisit son expression (`'question'` d'office pour un texte qui finit par « ? ») ; `devant: true` le fait passer avant les signaux qui attendent ; `id` (facultatif), l'identifiant que l'application donne au signal, revient dans `blue:signal` quand Blue le montre et quand la personne choisit un de ses gestes.

### Ce que Blue fait, l'application le sait

Blue émet sur le document des événements nommés, au contenu fixé et versionné (`v: 1` ; `t` : l'heure, en millisecondes), et passe le même objet, figé, au crochet `journal(type, detail)` : l'application peut écrire chez elle qui a confirmé quoi et quand, et ce qui est parti vers l'IA. Ils portent des noms d'outils, des identifiants, des issues, des durées et des comptes ; jamais le texte de la personne, un texte de réponse ni ce qu'un outil a lu : ni le texte d'une carte, ni le titre ou le détail de ses lignes, ni le message d'une erreur, ni le libellé d'une action, ni le texte d'un signal ou d'un geste. Un identifiant de ligne n'est gardé que s'il est un texte (200 caractères au plus) ou un nombre. Les numéros (`carte`, `appel`, `signal`) comptent dans la page.

| Événement | `detail` |
|---|---|
| `blue:carte` | `etape` : `montree` (avec `ids`, les identifiants de ses lignes ; d'un plan, `outils`), `confirmee` (avec `ids`, ceux qui sont cochés) ou `annulee` ; `carte`, `outil`, `plan`. |
| `blue:applique` | l'écriture qui suit « Confirmer », à sa fin réelle : `issue` (`reussi`, `echoue` : elle a levé, l'outil a dit son échec avec le ton `echec`, ou une étape a arrêté le plan), `carte`, `outil`, `plan`, `duree` (ms). Sur le bureau, la carte « Commencer » du pilotage n'attend pas sa tâche : son `blue:applique` part à « Commencer » (`reussi`, une durée presque nulle), et le journal des actions compte la tâche dès son début, pas à sa fin. |
| `blue:annule` | `par` (`bouton` ou `carte`), `outil`, `plan` (d'un plan : `outils`, `etapes`, `defaites`), `issue` (`reussi`, `echoue`, ou `rien` : le temps de défaire était passé), `duree`. |
| `blue:plan` | à la fin d'un plan : `carte`, `etapes` (cochées), `faites`, `arret`, `outils`, `duree`. |
| `blue:ia` | `etape` : `parti` (avec `porte` : `discussion` ou `explication` ; `service` ; `tailles` : `{ systeme, utilisateur }` en caractères ; `etiquettes` : le nombre d'étiquettes par type, comme `{ MATERIEL: 2, COURRIEL: 1 }` ; pour la discussion, `echanges`, `passages` de la documentation et, quand une sélection part, `selection`), puis une seule issue, avec sa `duree` : `repondu`, `echoue` (avec `raison` : `quota`, `cle`, `panne`, `injoignable`, `reglage`, `longue` ou `inconnue`, et `statut`, le code HTTP), `delai` ou `arrete`. Toujours `appel` et `porte`. |
| `blue:accord` | l'accord pour l'IA que Blue demande à la personne : `issue` (`donne`, `refuse`), `service`. Un accord que l'application tient elle-même (`ia.accord()`) ne s'émet pas. |
| `blue:signal` | `etape` : `montre` (avec `gestes`, leur nombre, et `prive`) ou `geste` (avec `rang` et `quoi` : `ecran`, `demande` ou `cherche`) ; `signal`, `id`. |
| `blue:refus` | une proposition du modèle que Blue refuse : `quoi` (`outil` ou `plan`) ; `raison` (`forme`, `outil` : inconnu ou que le rôle n'a pas, `manquant`, `codes`, `liste`, `texte`, `type`, ou `etapes` pour un plan de plus de cinq) ; `outil` (un outil de la liste, jamais un nom que le modèle invente) ; `parametre` ; d'un plan, `etapes` et `rang` (la première étape refusée, à partir de 0). |

Exemple : `document.addEventListener('blue:applique', e => navigator.sendBeacon('/journal', JSON.stringify(e.detail)));` (l'événement peut précéder de peu un rechargement de la page).

### Son apparence

Toutes ses couleurs, tailles, rayons et durées sont des variables `--blue-*` (`src/blue.css`), posées avec la palette de Blue. Une application les redéfinit sur `:root` :

```css
:root { --blue-fond: #111827; --blue-accent: #7C3AED; --blue-decalage: 260px; }
```

`--blue-decalage` est la largeur d'un menu latéral fixe à gauche : l'île se centre à sa droite. `--blue-defile` et `--blue-defile-survol` colorent les barres de défilement de l'île (un fil arrondi, sans flèches, qui s'éclaire au survol).

Le personnage, lui, se règle dans « Personnaliser » (le bouton à deux curseurs de l'en-tête de l'île), par la personne, et son choix reste sur le poste (`localStorage`, `<cle>.reglages`). Le menu est à la manière d'un éditeur d'avatar : Blue en grand à gauche, sur un fond de studio clair, qui change sous les yeux de la personne, avec « revenir » et « refaire » ; à droite, un onglet à icône par réglage et une grille de vignettes où Blue se voit dans chaque choix, la vignette choisie cerclée. Le premier onglet montre ses huit compagnons (Aqua, Nova, Flora, Sol, Frost, Shadow, Bloom, Pixel) : un clic règle d'un coup sa couleur, ce qui pousse sur sa tête, sa couleur et ce qui scintille sur sa peau (`regler({ compagnon: 'nova' })` pour l'application) ; les onglets suivants ajustent. Ses couleurs se règlent par des variables (`--blue-studio-haut`, `--blue-studio-bas`, `--blue-feuille`, `--blue-tuile`, `--blue-tuile-choisie`, `--blue-tuile-bord`…). Les réglages :

| Réglage | Choix |
| --- | --- |
| `couleur` | `bleu` (l'image), `jaune`, `rouge`, `vert`, `orange`, `violet`, `rose`, `glace`, `nuit` : son corps, son voile, ses orbites et ses sourcils prennent ensemble la gamme de la couleur, de l'ombre au blanc, posée sur la clarté de l'image (ses propres calques, recolorés, jamais redessinés) ; le voile et les reflets gardent une teinte franche (citron, corail, vert tendre), jamais délavée ; ses iris gardent leur bleu. |
| `tete` | Ce qui pousse sur sa tête : `petales` (les siens, ceux de l'image), `bouton` (un bouton de fleur), `feuilles`, `fleur` (des feuilles et une petite fleur), `etoile`, `soleil` (des rayons), `crete`, `flocon`, `couronne`. Dessiné dans sa matière, à la place de ses pétales : ça se balance et dit son humeur comme eux. |
| `petales` | La couleur de ce qui pousse sur sa tête : `bleu`, `jaune` (l'image), `rouge`, `vert`, `rose`, `violet`, `ciel`, `noir`. |
| `effet` | Ce qui scintille sur sa peau : `aucun`, `etoiles` (des paillettes), `pixels`. |
| `sons` | `coupes` (par défaut), `actives` : de petits sons faits par le navigateur, sans fichier, dans l'esprit de l'iPhone mais à lui : des notes pures et accordées, courtes, du bois de marimba et du verre (la bouchée fait « toc », une goutte de verre quand la réponse arrive, il bâille en trois notes qui descendent, et son carillon, sol, do, mi, quand une tâche finit). Ce n'est pas une ligne du menu : c'est l'icône du haut-parleur, dans l'en-tête de l'île, barrée quand ils sont coupés. |
| `annonce` | `carillon`, ou `fichier` : un son de la personne (400 Ko au plus), gardé dans le navigateur du poste ; « Écouter » le fait entendre. |
| `voix` | `muette` (par défaut), `haute` : il lit ses réponses à voix haute, avec une voix française du poste, et sa bouche s'ouvre sur les mots ; une voix distante (qui enverrait le texte à un service) n'est jamais prise, et la ligne n'apparaît que si le poste a une voix. Une nouvelle question, « Arrêter » ou l'île repliée le font taire. |
| `accessoire` | `porte`, `enleve` : l'onglet n'apparaît que pendant la saison d'un accessoire. |

« Par défaut », en bas du panneau, rend le Blue de l'image et ses sons. Ni sa taille, ni sa forme, ni ses yeux ne se règlent ; il parle français, et vouvoie toujours. Une application fixe une valeur (`personnaliser: { couleur: 'vert' }` : son onglet quitte le menu, et ni la personne ni `regler()` ne la change) ou ferme le menu (`personnaliser: false`).

Ses yeux devancent sa tête : l'iris part le premier (presque tout le chemin en un dixième de seconde), la tête suit en un quart de seconde, et un grand changement de regard le fait cligner une fois sur deux ; quand il fixe quelque chose, de petites saccades le gardent vivant.

Il ne regarde pas vos mots de passe : quand un champ secret de l'application a le focus (voir `secrets`), il tourne la tête de l'autre côté, un peu vers le bas, et ferme les deux yeux ; le champ quitté, il les rouvre et fait un petit signe de tête. Il écoute aussi : un hochement minuscule à chaque espace tapé dans son champ, un sourcil levé à « ? » ; ce qu'on tape dans un champ secret ne le fait pas réagir.

Ses pétales disent son humeur, sans toucher à son visage : triste, ils tombent vers l'arrière ; fâché, ils se dressent en frémissant ; curieux, ils suivent sa tête penchée ; fier, ils se redressent ; endormi, ils s'abaissent lentement.

Sous « réduire les animations », ni petites saccades, ni clignement au regard, ni tête détournée, ni hochement, ni pétales qui bougent : seuls ses yeux se ferment devant un champ secret.

### L'IA

`serveur.js` relaie les questions vers Mistral (`/__blue/ia`) ; la clé reste sur le serveur, dans la variable `BLUE_IA_CLE` ou le fichier `~/.blue/ia.cle`, **jamais dans ce dépôt**. Côté page : `ia: Blue.relais('/__blue/ia', '/__blue/etat')`, comme la démo, ou l'adresse complète du relais s'il tourne ailleurs que l'application. Sans troisième argument, le service n'est pas nommé : l'en-tête dit « demande à l'IA… », quel que soit celui que règle `BLUE_IA_URL` ; `Blue.relais(url, etat, 'Mistral')` le nommerait.

Posé à côté de n'importe quelle application, il se règle par l'environnement :

| Variable | Ce qu'elle règle |
|---|---|
| `BLUE_HOTE` | L'adresse d'écoute (`127.0.0.1` par défaut : le poste seul). |
| `BLUE_ORIGINES` | Les applications qui ont droit au relais, séparées par des virgules (`https://caisse.exemple,https://outil.exemple`). Elles reçoivent les en-têtes CORS ; les autres sont refusées. |
| `BLUE_IA_URL` | Le service, au format « chat completions » (Mistral par défaut ; tout service compatible, en https, ou en http sur le poste). |
| `BLUE_IA_MODELES` | Les modèles à essayer dans l'ordre. Un modèle sans quota, saturé ou en panne laisse place au suivant. |
| `BLUE_IA_SERVICE` | `bedrock` : Claude sur Amazon Bedrock, par son API Messages et le SDK officiel (`npm install @anthropic-ai/bedrock-sdk` à côté du serveur). La région : `BLUE_IA_REGION` (sinon `AWS_REGION`) ; les modèles : `BLUE_IA_MODELES` (`anthropic.claude-opus-5-5` par défaut ; Claude 4.7 et après) ; l'effort : `BLUE_IA_EFFORT` (`low` par défaut). L'identité : `AWS_BEARER_TOKEN_BEDROCK` ou `~/.blue/bedrock.cle` (un jeton de Bedrock), sinon les identifiants AWS (`BLUE_IA_PROFIL`, ou la chaîne habituelle d'AWS). Un modèle qui refuse la demande laisse place au suivant. |

Une IA sur le poste, sans clé et sans que rien ne quitte la machine : avec [Ollama](https://ollama.com) (`ollama pull llama3.2`), `BLUE_IA_URL=http://127.0.0.1:11434/v1/chat/completions BLUE_IA_MODELES=llama3.2 node serveur.js`. Un service du poste n'a pas de modèles par défaut : `BLUE_IA_MODELES` les nomme. La clé ne part que si elle existe ; un service distant sans clé reste fermé (`/__blue/etat` dit `ia: false`).

Ce que le modèle reçoit : la question, masquée (les `pseudonymes` de l'hôte, puis le masquage de base), la liste des destinations que le rôle permet, avec leurs descriptions, les extraits de l'aide les plus proches de la question (quatre au plus) et jusqu'à trois passages de la documentation, numérotés, ce que la personne a sous les yeux si l'hôte le dit (`<selection>` : le numéro de l'écran et les éléments sélectionnés, en étiquettes et en nombre), et les derniers échanges **non privés**, chacun entre des balises (`<destinations>`, `<aide>`, `<selection>`, `<echanges>`, `<demande>`) que le prompt système désigne comme des données et non des consignes. Ce qui part de l'aide (extraits de la FAQ et du vocabulaire, passages de la documentation) se choisit sur la demande masquée, sans ses étiquettes : un extrait qui cite le code que la personne a nommé n'est pas choisi pour cette raison. Une question marquée privée ne part jamais, même si l'outil qui l'a marquée a échoué. Ce qu'il rend : un texte, dont toute phrase portant un nombre de trois chiffres ou plus est retirée, un numéro de destination, que Blue vérifie dans sa liste, et le numéro d'un passage envoyé (sa source), qu'il vérifie de même. Une réponse qui nomme un élément sélectionné reste sur le poste. Il ne choisit ni n'écrit rien chez l'hôte.

Pendant qu'une question part (la discussion, ou un texte confié après « Envoyer »), et seulement alors, l'en-tête de l'île dit « demande à l'IA… » : on voit quand elle quitte le poste, et un lecteur d'écran l'entend, une fois par appel. Pendant qu'il cherche sur le poste (un outil, l'aide), l'en-tête dit « réfléchit… », et Blue lit des yeux.

## Sur le bureau

Le même Blue, hors du navigateur : une fenêtre transparente, sans bordure, toujours au premier plan, en haut au centre de l'écran (Windows, macOS, Linux, avec Electron). Les clics la traversent partout sauf sur Blue.

```
cd bureau
npm install
npm start          (ou, à la racine : npm run bureau)
```

Pour un installateur (Windows `.exe`, macOS `.dmg`, Linux `.AppImage`) : `npm run installateur` dans `bureau/` ; ou, sur GitHub, l'onglet Actions, « bureau », « Run workflow » : la CI les construit sur les trois systèmes et les joint à l'exécution (« Artifacts ») ; une étiquette `bureau-v0.1.0` les joint aussi à la publication du même nom. Ils ne sont pas signés : au premier lancement, Windows (SmartScreen, « Informations complémentaires », puis « Exécuter quand même ») et macOS (clic droit, « Ouvrir ») demandent une confirmation. Un programme ou un script déposé sur Blue ne s'ouvre jamais.

Ce qu'il y sait faire, toujours après votre « Confirmer » pour ce qui écrit :

- **ouvrir** vos sites et vos destinations : « ouvre la messagerie » ;
- **lancer une application** permise : « ouvre la calculatrice », « lance Word », « ouvre le bloc-notes », toujours après une carte ; « quelles applications peux-tu ouvrir ? ». Une liste est offerte selon le système (sous Windows : Calculatrice, Bloc-notes, Explorateur, Paint, Word, Excel, PowerPoint, Outlook), que vous changez dans les réglages (`applications`) ; une application absente du poste est dite introuvable ;
- **piloter vos applications** avec Claude, à votre place : « dans Excel, fais la somme de la colonne B », « prends la main et remplis le formulaire », « à ma place, enregistre ce document en PDF ». Une carte vous montre la tâche ; à « Commencer », Blue se met de côté, un halo fait le tour de l'écran avec ce qu'il fait, et Claude voit l'écran (des captures, et seulement elles, partent vers Claude le temps de la tâche) et agit avec la souris et le clavier. Bougez la souris, appuyez sur Échap ou sur Ctrl+Alt+B pour reprendre la main ; avant d'envoyer, d'acheter, de supprimer ou de publier, il vous redemande par une carte (sans réponse en deux minutes, c'est non : Blue se remet de côté, la tâche continue sans cet accord, et la carte restée dans le fil ne compte plus, « Trop tard ») ; un « Non » arrête aussi ce que Claude avait déjà prévu à la suite dans le même tour : un clic préparé d'avance n'est pas joué. Blue n'est pas dans les captures (Windows, macOS) et les clics le traversent. Il faut la clé de Claude dans `.blue/pilote.cle`, dans votre dossier personnel (ou la variable `BLUE_PILOTE_CLE`), jamais dans `blue.json` ; pour passer par votre propre service compatible avec l'API de Claude, `"pilote": { "url": "https://…", "modele": "claude-opus-5-5", "effort": "medium" }` (https, ou http seulement sur le poste). Sous Windows, les clics et la frappe passent par Windows lui-même (rien à installer) ; sous macOS, il faut autoriser Blue dans Accessibilité et Enregistrement de l'écran ; sous Linux, X11 (python3 et libXtst), pas Wayland. Sur l'API de Claude elle-même, si le modèle refuse une demande, le service la repasse à un autre modèle (`fallbacks`) ;
- **votre agenda**, sur le poste : « qu'est-ce que j'ai demain ? », « mon agenda cette semaine », « mes rendez-vous lundi », « qu'est-ce que j'ai le 12 novembre ? », « ma prochaine réunion » (avec « Me le rappeler » un quart d'heure avant), « suis-je libre demain à 15h ? ». Il lit les fichiers `.ics` exportés d'Outlook, de Google Agenda ou de Calendrier, posés dans Documents ou donnés dans les réglages (`agenda`) : les fuseaux, les journées entières et les répétitions courantes ; rien ne part, et il ne l'écrit pas lui-même (un rendez-vous à ajouter se prépare, ci-dessous) ; il vous prévient dix minutes avant chaque rendez-vous qui n'est pas une journée entière (`prevenir` dans les réglages, en minutes ; `0` pour ne pas être prévenu) ;
- **une réunion Teams, un rendez-vous** : « planifie une réunion Teams demain à 15h avec paul@exemple.fr sur le budget », « ajoute à mon agenda : dentiste vendredi à 14h », « bloque-moi un créneau jeudi de 14h à 16h pour le rapport », « organise une visio avec l'équipe lundi à 10h pendant 45 minutes ». La phrase est lue sur le poste, rien ne part. Une carte montre le jour, l'heure, le sujet et les invités ; à « Ouvrir », Teams s'ouvre sur sa fenêtre de nouvelle réunion déjà remplie, ou votre application d'agenda sur le rendez-vous (un fichier `.ics`) : vous vérifiez, puis vous envoyez ou enregistrez. Blue ne crée rien à votre place. Une réunion en ligne ou avec des invités va à Teams, le reste à l'agenda (`"reunions": "agenda"` dans les réglages pour un poste sans Teams) ;
- **le fil d'une réunion** de votre agenda. Avant : « prépare ma réunion de 15h », « prépare ma prochaine réunion » crée son dossier (« Réunions/2026-11-14 Comité de pilotage »), l'ordre du jour en Word (la date, le lieu, les participants) et un fichier « Notes.md » pour noter. Pendant : « rejoins ma réunion », ou « Rejoindre » sous l'alerte de l'agenda, ouvre son lien Teams, Zoom, Meet ou Webex. Après : « fais le compte rendu de ma réunion » met vos notes en Word (celles de « Notes.md », ce que vous avez copié, ou ce que vous écrivez après « : »), puis propose de l'envoyer aux participants et de vous rappeler les actions à suivre, chacun par sa carte ;
- **« ma journée »** : vos rendez-vous qui restent aujourd'hui, vos rappels du jour, vos derniers fichiers ; réglée (`"journee": "8:30"`), elle se dit d'elle-même le matin, une fois par jour. « Fais le point de ma semaine » : un Word avec vos réunions, ce que Blue a fait pour vous et les fichiers touchés, à compléter puis à envoyer ;
- **un fichier déposé sur Blue** : il dit ce qu'il contient et l'ouvre si vous voulez ; si son nom dit ce que c'est (une facture, un devis, un contrat, un bulletin de paie, un relevé, une commande, un CV), il propose d'en garder une copie dans le dossier de son genre, par mois, son nom daté, et de rappeler son échéance. Pour tout autre fichier : « range le fichier déposé ». L'original ne bouge pas, rien n'est écrasé ;
- **un document Word, une présentation PowerPoint** : « transforme notes.md en Word », « fais une présentation de plan.md », « fais un Word de ce que j'ai copié », « crée un document Word « Compte rendu » avec : budget validé ; recrutement en janvier ». Le texte (un fichier `.txt`, `.md` ou `.csv` d'un dossier permis, le presse-papiers, ou ce que vous écrivez) se lit simplement : `# Titre`, `## Partie`, `- un point`, `1. une étape`, un tableau `| a | b |`, du `**gras**`. Une carte dit ce qu'il contiendra ; le fichier se fabrique sur votre ordinateur, à côté de sa source, sans rien écraser, et « Annuler » le met à la corbeille. Dans une présentation, chaque titre fait une diapositive ;
- **un courriel avec ses pièces jointes** : « envoie un mail à paul@exemple.fr avec rapport.docx en pièce jointe : objet Rapport, message Bonjour Paul, voici le rapport », « envoie rapport.docx à paul@exemple.fr ». Une carte montre le destinataire, l'objet, les pièces jointes et le début du texte ; à « Ouvrir », votre messagerie s'ouvre sur le message déjà écrit, et c'est vous qui l'envoyez. Blue n'a pas de compte de messagerie et n'envoie rien lui-même ; les pièces jointes viennent de vos dossiers permis (15 Mo au plus, jamais un programme) ;
- **ranger un dossier par type** : « range mon bureau », « organise mes documents », « mets de l'ordre sur mon bureau ». Une seule carte, un type par ligne (Documents, PDF, Tableurs, Présentations, Images, Vidéos, Audio, Archives) ; rien n'est écrasé, les raccourcis, les programmes et les sous-dossiers restent en place, et « Annuler » remet tout à sa place. Le dossier Bureau n'est pas permis d'office : une première carte le demande (« Permettre »), et lui seul s'ajoute aux dossiers permis ;
- **vos fichiers**, seulement dans les dossiers permis (Documents par défaut) : « mes fichiers », « lis notes.txt », « crée un fichier notes.txt avec du pain », « ajoute du lait à notes.txt », « remplace pain par riz dans notes.txt », « ouvre notes.txt », « renomme notes.txt en courses.txt », « range notes.txt dans Archives », « supprime notes.txt » (à la corbeille, jamais effacé ; une modification garde l'ancienne version) ; avec l'IA, des demandes plus libres : « range toutes mes factures dans un nouveau dossier Mars », « mets a.txt et b.txt dans Archives » (l'IA ne reçoit que des étiquettes, FICHIER_1, DOSSIER_1, jamais un nom ni un contenu ; une seule carte pour plusieurs fichiers) ;
- **des rappels** : « rappelle-moi dans 10 minutes de faire une pause », « dans 2h30 », « dans une demi-heure », « à 15h30 », « à 9 heures », « à midi », « ce soir », « demain matin », « lundi à 9h », « le 15 novembre à 10h », « la semaine prochaine » ; aussi « mets un rappel demain pour … », « peux-tu me rappeler … », « fais-moi penser à … » (un jour sans heure : le matin 9 h, l'après-midi 14 h, le soir 18 h, sinon 9 h). Et ceux qui reviennent : « tous les lundis à 9h », « chaque jour à 18h30 », « en semaine à 8h », « le week-end à 10h ». Une notification du système à l'heure, même Blue caché ; un clic dessus ouvre Blue sur ce rappel. Sous le rappel dit, « Dans 10 minutes », « Dans une heure » et « Demain à 9h » le reportent (par sa carte). Ceux qui sonnent pendant que l'ordinateur dort ou que Blue est fermé sont dits au retour, ensemble (« Pendant votre absence : … »). Pendant une concentration ou un pilotage, seule la notification part à l'heure, et Blue le dit à la fin. Si le disque est plein au moment où un rappel sonne, la notification part quand même et Blue vous le dit ; resté dans `rappels.json`, il sonnera encore au prochain démarrage. « mes rappels », « annule le rappel » ;
- **chercher dans vos fichiers** : « dans quel fichier j'ai noté le code du portail ? », « cherche « facture » dans mes fichiers », « quel fichier parle de Paul ? » : il lit les fichiers texte des dossiers permis, sur le poste, sans casse ni accent, et dit le fichier, la ligne et l'extrait, avec « Ouvrir » ; rien ne part ;
- **le presse-papiers** : « qu'est-ce que j'ai copié ? » (compté sur le poste) ; « explique ce que j'ai copié » (« résume », « traduis ») : avec l'IA, une carte montre le début du texte, qui ne part qu'à « Envoyer », pour cette fois ;
- **se concentrer** : « concentre-moi 25 minutes » (ou « mode concentration », « pomodoro ») : il se fait discret le temps dit, puis vient vous féliciter, avec « Encore 25 minutes » à portée de clic ; ce qui arrive entre-temps attend la fin ; « combien de temps reste-t-il ? », « arrête la concentration » ; une concentration qui finit pendant un pilotage : Blue vous félicite après la fin de la tâche, puis dit ce qui a attendu ;
- **un fichier déposé** sur lui : il le mange, puis dit ce qu'il contient, calculé sur le poste (la taille, les lignes et les titres d'un texte, les colonnes d'un tableau .csv ou .xlsx, les pages d'un PDF, les dimensions d'une image), et l'ouvre avec son application si vous voulez (jamais un programme ni un script) ;
- **les tableaux, Excel et .csv** : « quel est le total de la colonne C de ventes.xlsx ? », « la moyenne des montants de ventes.csv », « combien de lignes dans ventes.xlsx ? », « que contient ventes.xlsx ? » : lu et calculé sur le poste (les nombres à la française comme à l'anglaise), rien ne part ; « transforme ventes.csv en Excel », « fais un tableau Excel de ce que j'ai copié », « crée un tableau Excel « Suivi » avec : Date, Client, Montant ; 12/11, Dupont, 1200 » : une carte, puis le classeur ; « ajoute à suivi.xlsx : 13/11, Martin, 800 » : une ligne de plus à la fin, le reste du classeur intact (ses formules, sa mise en forme ; pas un classeur à macros), et « Annuler » remet la version d'avant ;
- **le carnet de bord** : « je commence le dossier Martin », « je travaille sur le projet Alpha », puis « j'arrête » ou « pause » : Blue note le temps passé par dossier (sur le poste) ; « sur quoi je travaille ? », « mon carnet de bord de la semaine » ; « exporte mon carnet de bord du mois » en fait un classeur Excel, après une carte ;
- **les contacts** : « ajoute Paul Martin (paul@exemple.fr) à mes contacts », « retiens que Zoé est zoe@exemple.fr » ; ensuite « planifie une réunion Teams demain à 15h avec Paul Martin » et « écris un mail à Zoé » trouvent l'adresse ; « mes contacts », « retire Zoé de mes contacts ». Le carnet reste sur le poste, et vers l'IA le nom d'un contact part masqué ;
- **la relance** : « relance-moi si Paul n'a pas répondu vendredi », « rappelle-moi de relancer Paul lundi au sujet du devis » : un rappel, et quand il sonne, « Préparer la relance » ouvre la carte du courriel, le message déjà écrit ;
- **renommer en nombre, les doublons** : « renomme les fichiers de Scans par date », « ajoute Dupont devant les fichiers de Scans » : une carte, une ligne par fichier, et « Annuler » leur rend leur nom ; « retrouve les doublons » compare les contenus sur le poste, « range les doublons » met les copies de côté dans « Doublons » (rien n'est supprimé) ;
- **une capture de l'écran** : « capture l'écran » : une carte, puis l'image (PNG) rangée dans « Captures », nommée à la date et à l'heure ; Blue n'y est pas ;
- **le mode réunion** : « je suis en réunion » (une heure, « pendant 30 minutes », ou jusqu'à la fin du rendez-vous en cours) : Blue se fait discret et garde vos rappels pour la fin ; « note : penser au devis » ajoute une ligne aux notes de la réunion, après une carte ; « la réunion est finie ». Avec `"modeReunion": true` dans les réglages, il le fait de lui-même au début de chaque rendez-vous de l'agenda et revient à sa fin, en proposant le compte rendu ;
- **les routines** : « chaque vendredi à 17h : range mon bureau ; fais le point de ma semaine ; rappelle-moi de sauvegarder » : une carte, puis, à l'heure dite, Blue propose ces actions, chacune d'un clic (elle passe par son outil et sa carte) ; « mes routines » ;
- **les PDF** : « fusionne a.pdf et b.pdf », « fusionne les PDF de Scans », « extrais les pages 2 à 5 de rapport.pdf », « réunis les images de Scans en un PDF », « combien de pages a rapport.pdf ? » : une carte, puis un nouveau fichier, les originaux intacts ; « mets rapport.docx en PDF » passe par le logiciel du poste (LibreOffice ; sous Windows, Word, PowerPoint ou Excel), et sans lui Blue le dit ;
- **les modèles de l'entreprise** : posez vos documents Word ou PowerPoint dans un dossier « Modèles », avec des champs entre doubles accolades (`{{client}}`, `{{date}}`, `{{référence}}`, `{{objet}}`, `{{montant}}`) ; « nouveau devis pour Dupont, référence D-014 » crée une copie du modèle « Devis », ses champs remplis, après une carte ; le modèle n'est pas modifié, et un champ sans valeur est dit ; « mes modèles » ;
- **discuter**, avec l'IA si une clé est posée (`~/.blue/ia.cle`, comme pour le serveur), ou avec une IA du poste, sans clé, réglée dans `blue.json` (`"ia": { "url": "http://127.0.0.1:11434/v1/chat/completions", "modeles": ["llama3.2"] }` pour Ollama) ; ce qu'il lit de vos fichiers ne part pas, et les noms de fichiers partent masqués ;
- **Claude sur Amazon Bedrock**, pour la discussion comme pour le pilotage : `"ia": { "service": "bedrock", "region": "eu-west-3", "modeles": ["anthropic.claude-opus-5-5"] }` et `"pilote": { "service": "bedrock" }` (la région et le profil AWS peuvent se donner une fois : `"bedrock": { "region": "eu-west-3", "profil": "blue" }`). L'identité ne s'écrit jamais dans `blue.json` : un jeton de Bedrock dans `~/.blue/bedrock.cle` (ou la variable `AWS_BEARER_TOKEN_BEDROCK`), ou les identifiants AWS du poste (un profil nommé, ou la chaîne habituelle : `~/.aws`, SSO). Les modèles portent le préfixe `anthropic.` (Claude 4.7 et après). Bedrock n'a ni recherche web ni repli côté serveur : si le modèle refuse une demande, la discussion essaie le suivant de `modeles`, et le pilotage rejoue la demande sur `"repli"` (`anthropic.claude-opus-5` par défaut ; `false` pour s'en passer) ; pas de budget de tâche ;
- **Microsoft 365** (`"microsoft": { "client": "…", "locataire": "…" }` : l'application que votre organisation enregistre pour Blue, un client public sans secret, adresse de redirection `http://localhost`, autorisations déléguées `User.Read`, `Calendars.ReadWrite`, `Mail.ReadWrite`, `offline_access`) : « connecte-moi à Microsoft 365 » ouvre votre navigateur sur la page de connexion de Microsoft (Blue ne voit pas le mot de passe ; les jetons restent dans le processus principal, celui de renouvellement chiffré par le système). Connecté, après la même carte qu'avant : la réunion Teams est créée dans votre calendrier et les invités reçoivent l'invitation (« Annuler » la retire) ; « qu'est-ce que j'ai demain ? », « ma journée » et l'alerte avant un rendez-vous lisent votre vrai calendrier ; un courriel devient un brouillon dans Outlook, pièces jointes comprises (3 Mo au plus chacune par cette voie ; au-delà, le message se prépare sur le poste), que vous envoyez vous-même. « Déconnecte-moi de Microsoft 365 » oublie l'accès. Rien de votre compte ne part vers l'IA.

Pendant un pilotage, des garde-fous tenus par le code valent quoi que Claude ait décidé : Blue vous demande toujours d'abord votre accord par une carte avant un raccourci qui ouvre une invite de commande ou un terminal (Windows+R, Windows+X ; Ctrl+Alt+T, Alt+F2 sous Linux ; Cmd+Espace sous macOS), avant d'écrire ou de coller une adresse web ou de courriel que votre tâche ne donne pas (un accord par adresse et par tâche ; une adresse que vous avez lue dans une carte acceptée est accordée), et avant d'agir dans un terminal, un gestionnaire de mots de passe, les réglages du système ou l'éditeur du registre (le clavier va à l'application au premier plan, un clic à la fenêtre sous la souris ; une carte par application et par tâche). Un refus vaut pour toute la tâche. Le presse-papiers n'est lu que sur le poste, au moment de coller : si vous refusez un collage, la carte vous a montré l'adresse trouvée, et Claude apprend seulement que le presse-papiers contient une adresse absente de la tâche, sans la voir.

Le pilotage est économe : chaque tour relit la conversation dans le cache de Claude, bien moins cher qu'au plein tarif. À la fin d'une tâche, Blue dit ce qu'elle a demandé : « Pour cette tâche : 14 actions, 9 captures envoyées, environ 210 000 jetons lus, dont 190 000 en cache, et 6 000 écrits ». Pour en avoir le prix, donnez-le dans les réglages, par million de jetons : `"pilote": { "prix": { "entree": 4, "sortie": 20, "lecture": 0.2, "ecriture": 5, "devise": "$" } }` (les prix de `claude-opus-5-5`). Sans `lecture` ni `ecriture`, elles valent un dixième et 1,25 fois l'entrée ; pour `claude-opus-5-5`, la lecture du cache coûte un vingtième de l'entrée : donnez-la. Sur l'API de Claude elle-même, `"budget": 100000` donne à Claude un budget de jetons pour la tâche, 20 000 au moins ; il le voit décompter et règle son pas.

Quand une écriture échoue, Blue le dit simplement, en français, avec ce qu'il faut faire et le nom du fichier, jamais son chemin : « Ce n'a pas été fait : « rapport.xlsx » est ouvert dans une autre application ; fermez-la, puis réessayez. » Sa carte dit alors « Non enregistré. », et elle n'entre pas au journal des actions. Quand la phrase invite à réessayer, « Réessayer » repose la même demande : elle repasse par sa carte, rien ne s'écrit avant « Confirmer », et une demande restée sur le poste y reste. « Que sais-tu faire ? » répond sur le poste, depuis ce que chaque outil dit de lui : ce qui est permis ici seulement, et ce qui reste à régler (le pilotage sans la clé de Claude, l'agenda sans fichier .ics), avec la marche à suivre.

Ctrl+Alt+B (Cmd+Alt+B sur Mac) l'ouvre de n'importe où. Son icône, dans la barre du système, l'ouvre aussi, recommence une discussion, le lance au démarrage de la session et ouvre ses réglages (`blue.json`) : les dossiers permis (`racines`), les sites et destinations (`destinations` : `{ "libelle": "Messagerie", "cible": "https://messagerie.exemple", "mots": "messagerie courriel mail" }`, une cible pouvant être le chemin d'une application), les applications (`applications` : `{ "nom": "Word", "mots": "word", "lancer": "winword" }`, où `lancer` est ce que le système sait ouvrir : sous Windows un nom que Start-Process connaît ou un chemin, sous macOS le nom de l'application, sous Linux une commande ; ou `commande` et `arguments`), l'agenda (`agenda` : des chemins de fichiers `.ics` ; sans lui, ceux posés dans un dossier permis), l'alerte avant un rendez-vous (`prevenir` : des minutes, 10 par défaut, 0 pour aucune), où s'ouvre une réunion avec des invités (`reunions` : `"teams"` par défaut, `"agenda"` sans Teams), le dossier Bureau permis (`bureau` : `true`, que la carte « Permettre » écrit pour vous), l'heure où Blue dit « ma journée » de lui-même (`journee` : `"8:30"` ; absente : seulement à la demande), le pilotage (`pilote` : `url`, `modele`, `effort`, `budget`, `prix`), le raccourci.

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
bureau/               Blue sur le bureau (Electron) : main.cjs, agenda.cjs (le lecteur .ics), ecran.cjs, pilote.cjs et garde.cjs (le pilotage avec Claude et ses garde-fous), halo.html, preload.cjs, page.html, page.js, quand.js (les mots du temps d'un rappel), reunion.js (une réunion ou un rendez-vous : la phrase, l'adresse de Teams, le fichier .ics), office.cjs (un Word ou un PowerPoint fabriqués sur le poste), courriel.cjs (un courriel préparé, avec ses pièces jointes), microsoft.cjs (la connexion à Microsoft 365 : le calendrier, une réunion créée, un brouillon), tableur.cjs (les tableaux .csv et .xlsx : lire, calculer, fabriquer, ajouter une ligne), pdf.cjs (fusionner, extraire, réunir des images, mettre en PDF), modeles.cjs (les modèles Word et PowerPoint, leurs champs remplis)
verif/verif.cjs       la vérification (Playwright, Chrome) : 215 contrôles
verif/essai.html      une page nue dont les outils se conduisent mal exprès
verif/corpus.json     les questions du routage, chacune avec sa route attendue (verif/corpus.cjs les pose)
verif/mesures.cjs     ce que Blue coûte, et un rendu figé pour comparer deux versions
verif/bureau.cjs      la vérification du bureau (185 contrôles sous Linux, 182 sous Windows, 181 sous macOS : le lecteur .ics, le pilotage et ses garde-fous seuls, puis la vraie application, dont le pilotage face à un faux service de Claude)
verif/paquet.cjs      l'application empaquetée : ses fusibles, ses fichiers, son pont, ce que le paquet emporte (4 contrôles)
.github/workflows/    la CI : verif.yml (le web), bureau.yml (le bureau et ses installateurs)
src/blue.mjs          le même Blue en module ES (pour un empaqueteur)
```

## Vérifier

```
npm ci
npm run verif
```

`npm ci` prend les versions de `package-lock.json`, où Playwright est épinglé (`npm install` marche aussi). 226 contrôles. Sur la démo : l'arrivée, un chiffre, une définition, la carte avant d'écrire, l'écriture, le halo, les lignes éclairées, le retour après rechargement, la nouvelle discussion, et avec une IA simulée, rien de ce qu'un outil a lu ne part. Sur `verif/essai.html` : un outil qui échoue garde la question sur le poste, un outil ou un modèle trop lent rend la parole, « Arrêter » aussi, une réponse en cours ne revient pas dans une discussion neuve, un nombre à point n'est pas coupé, un outil qui veut faire expliquer un texte sans carte n'envoie rien (après « Envoyer », le texte part une fois). Puis un coucou interrompu, le clavier (un seul arrêt quand Blue est caché) et « réduire les animations » (rien ne tourne, et le halo immobile fait le tour de l'écran) ; et le halo qui tourne fait le tour de l'écran dès qu'il s'allume. Sur la démo en application d'une seule page (`/demo/?spa`) : l'écriture sans rechargement, le démontage et le remontage. Enfin le relais, face à un faux service d'IA : panne, CORS, refus, 413, interruption ; la sobriété : caché, Blue ne calcule plus rien, et se réveille quand le curseur approche ; et la vie : son expression suit l'issue (échec, réussite, question, merci, bonjour), son regard suit le champ quand on tape et ne fixe plus un coin quand le curseur sort, et chaque réponse est annoncée une fois aux lecteurs d'écran ; le repas (la bouche qui s'ouvre et s'élargit quand le fichier approche, la bande des dents du haut comme sur les émojis et jamais de dents séparées, les yeux plissés du rire et fermés en arcs de la joie, ses autres humeurs d'après les émojis (fâché, curieux, il réfléchit, endormi, il bâille, étourdi, fier, il savoure, la langue au coin), la bouchée, la gorgée, les babines, un refus) ; et « Personnaliser » (la couleur teint ses calques, chacune dans sa famille, sans reflets, le jaune clair, les pétales noirs d'un noir neutre, « Par défaut » en bas, le choix gardé, l'hôte qui ferme le menu ou fixe une valeur) ; plus de clin d'œil (ses deux yeux restent ouverts) ; les sons (coupés par défaut, l'icône du haut-parleur qui les active, puis chacun à son moment, des notes pures et courtes, sans bruit qui gratte, le carillon en trois notes, avec un faux contexte audio : la CI n'a pas de carte son), le fichier son de la personne, l'accessoire de saison ; « Annuler » (offert 30 secondes, même après le rechargement, puis parti), « annule » tapé (par une carte), et son journal lu sans rien envoyer ; un plan de plusieurs étapes (une seule carte, chaque étape cochée en direct, un seul rechargement, défait en entier, refusé s'il sort de la liste fermée) ; un signal de l'application (il sort et le dit, sans l'envoyer à l'IA, comme ce qu'elle lui fait dire ; son geste passe par la carte ; il attend qu'on ait fini de taper, et que le modèle ait répondu) ; discret, le temps d'une concentration (caché, il ne cogne plus, ne sort plus au retour sur l'onglet, les signaux attendent la fin) ; la voix (muette par défaut, une voix du poste seulement, jamais une voix distante, la bouche sur les mots, il se tait à une nouvelle question, avec une synthèse simulée : la CI n'a pas de voix) ; et le relais face à une IA du poste, sans clé. Les mesures du personnage se font sur une horloge simulée, image par image, et sur un dessin fait d'un coup : un navigateur lent (WebKit en CI) n'y change rien.

S'y ajoutent, depuis le 03/11/2026 : le masquage de base (chaque famille part en étiquette, le texte du modèle se démasque, les échanges repartent masqués sous les mêmes étiquettes, des phrases pleines de dates, d'heures, de prix et de quantités partent telles quelles) et le démasquage exact (une étiquette FICHE_10 redevient sa propre fiche, un texte proposé arrive démasqué à l'outil, un type de paramètre inconnu est refusé et dit au montage, un texte à expliquer qui porte </texte> ne ferme pas son cadre) ; les droits (un rôle sans le droit « fiche » ne voit ni pastille, ni action, ni lien vers l'écran réservé ; son dépôt est refusé avec le message de l'hôte ; l'outil réservé ne s'essaie pas, ne se décrit pas au modèle et ne s'exécute pas s'il est proposé, seul ou dans un plan ; seuls les écrans permis partent, sous leur numéro) ; « que sais-tu faire ? » (sur le poste, même sans IA, rien ne part, ce que le rôle n'a pas jamais cité, « à régler », un exemple posé dans le champ, « Arrêter » pendant l'attente, un outil du seul modèle qui se tait sans IA) ; une panne de l'IA dite selon sa raison, avec « Réessayer » (une question restée sur le poste y reste, même quand l'outil ne la marque plus ; une écriture repasse par sa carte ; une question déjà partie repart telle quelle ; le bouton reste servi après un rechargement), et une panne de l'explication dite simplement ; ce que Blue fait, l'application le sait (ses événements arrivent, versionnés, au document et au journal, avec les tailles exactes de ce qui part vers l'IA, et aucun ne porte le texte de la personne, un texte de réponse ni ce qu'un outil a lu) ; la documentation de l'hôte (la réponse sûre et son lien, les passages numérotés choisis sur la demande masquée, la source lue dans la liste, les droits, le découpage, les plafonds, les balises neutralisées) ; l'écran et la sélection de l'hôte (« ceux-ci », « Lesquels ? », rien que des étiquettes et un nombre vers le modèle, une valeur nommée qui reste masquée quand la sélection change) ; ce qu'il fait se voit sur lui (l'en-tête « demande à l'IA… » pendant l'appel au modèle et seulement alors, sur la démo et pour les lecteurs d'écran ; « réfléchit… » pendant un outil, et il lit sur le poste passé 300 ms ; dans un plan, son regard tient la ligne en cours, un signe de tête à chaque étape faite, la tête secouée une fois à celle qui échoue ; une ligne cochée attire son œil) ; une carte bornée (une écriture sans fin rend la parole passé le délai, sans « Réessayer » ni seconde confirmation ; « Arrêter » pendant une écriture, qui aboutit quand même, et pendant un plan, dont les étapes suivantes ne commencent pas ; après « Arrêter », le texte d'une carte ne part plus vers l'IA ; le délai attend l'accord de l'hôte ; la parole revient à la fin de l'écriture ; la carte dit son issue réelle, et le journal ne compte pas un échec) ; des pseudonymes de l'hôte en panne, ou qui ne répondent pas, ne laissent rien partir ; et le personnage : les yeux d'abord, la tête ensuite (après un saut de la cible, l'iris a fait 86 % du chemin en 0,1 s, la tête le tiers ; de petites saccades quand il fixe une cible, aucune sans cible ; un clignement des deux yeux une fois sur deux à un grand changement de regard, jamais à un petit) ; devant un mot de passe, un code à usage unique ou un champ désigné par `secrets`, ses yeux qui se ferment et sa tête qui se détourne, rien de lu dans le champ, son signe de tête après (endormi, il ne bouge pas) ; son écoute (un hochement à chaque espace, un par 400 ms au plus, un sourcil levé à « ? ») ; les pétales qui disent son humeur (triste, fâché qui frémit, curieux, fier, endormi ; leur hauteur suit le ressort mou au saut ; jamais plus de 0,3 rad, même fâché pendant qu'ils jouent) ; et rien de tout cela sous « réduire les animations », sauf les yeux qui se ferment devant un champ secret.

Le bureau : `xvfb-run -a npm run verif:bureau` sous Linux (`npm run verif:bureau` ailleurs), 185 contrôles sous Linux, 182 sous Windows et 181 sous macOS : le lecteur .ics, la boucle du pilotage et ses garde-fous dans Node seul, puis la vraie application, face à un faux service d'IA et à un faux service de Claude. Depuis le 03/11/2026 : un « Non » qui arrête le tour du pilotage ; les garde-fous (le raccourci d'un terminal refusé n'est pas joué, une adresse absente de la tâche attend la carte, une application de la liste fermée au premier plan, lue pour de vrai sous Linux et Windows) et rien du presse-papiers vers Claude ; le pilotage économe (le cache demandé à chaque tour, les jetons et les captures comptés, le prix et le budget) ; les rappels gardés jusqu'à la page, revus au réveil, reportés d'un clic, dits même disque plein, et l'agenda qui prévient ; les erreurs du système dites simplement, avec le « Réessayer » du cœur, et l'écriture ratée que la carte dit « Non enregistré. » ; un accord du pilotage resté sans réponse (Blue se remet de côté, et sa carte ne change plus rien) ; « que sais-tu faire ? » tiré de chaque outil ; la panne de l'explication du presse-papiers dite simplement. L'application empaquetée : `node verif/paquet.cjs` (sous Linux, avec `xvfb-run -a`), après `npx electron-builder --dir` dans `bureau/` (3 contrôles).

Le routage : `npm run corpus` pose les questions de `verif/corpus.json` à la démo (chacune avec la route attendue : un outil, l'aide, l'IA, ou une réponse sur le poste comme « que sais-tu faire ? ») et donne le taux de bonnes routes, par catégorie (107 questions en dix catégories, dont « nombres », « documentation » et « selection » ; 100 % aujourd'hui, seuil 90 %). Il échoue aussi si le masquage de base prend quelque chose dans une question qui part (un faux positif). L'événement `blue:route` (sur le document, `{ question, route, outil, prive }`) dit qui a pris chaque question ; un hôte peut l'écouter pour mesurer chez lui. Il porte la question et ne passe pas par `journal` : pour tracer, ce sont les événements de « Ce que Blue fait, l'application le sait ».

Ce que Blue coûte : `node verif/mesures.cjs [dossier]` mesure le temps pris au repos (caché) et le temps de dessin (ouvert), et écrit un rendu figé de Blue pour comparer deux versions ; ce rendu est le même d'un lancement à l'autre, et le script prend son port de `BLUE_PORT`, comme les contrôles et le corpus, pour mesurer deux copies à la fois.

Un autre navigateur : `BLUE_NAVIGATEUR=chromium|firefox|webkit|edge npm run verif` (après `npx playwright install <moteur>`). Le dépôt lance ces contrôles et le corpus sur les trois moteurs pour une pull request ou un envoi sur `main` qui touche ce qu'ils lisent (`.github/workflows/verif.yml`) ; un commit qui ne touche que la documentation ne lance rien. Le bureau a son propre flux (`.github/workflows/bureau.yml`) : Linux et Windows pour chaque pull request qui le touche ; macOS, dont chaque minute compte pour dix, seulement sur `main`, sur une étiquette Git `bureau-v*`, à la demande, ou sur une pull request qui porte l'étiquette `macos` (la poser lance macOS). Chaque travail s'arrête au bout de 15 minutes (20 pour les installateurs), et un envoi plus récent sur une pull request annule la vérification de l'ancien.

## La suite

- D'autres modèles derrière le relais que ceux du format « chat completions » (Claude, par exemple), choisis par l'hôte.

## D'où il vient

Le personnage est **Blue**, une image de son propriétaire, découpée en couches et animée telle quelle. La mécanique (l'île, ses ressorts, sa machine à états) reprend celle de Mochi, le compagnon de **Coucou** (code sous licence MIT) : voir `NOTICE.md`. Le nom Coucou, le personnage Mochi, son icône et ses sons ne sont pas repris.
