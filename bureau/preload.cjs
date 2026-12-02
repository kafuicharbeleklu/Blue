/* Ce que la page de Blue peut demander au bureau, et rien d'autre
   (contextIsolation et sandbox : la page n'a ni Node ni Electron). Le
   processus principal (main.cjs) vérifie chaque demande de son côté. */
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const appel = (canal, ...a) => ipcRenderer.invoke(canal, ...a);
const CANAUX = ['curseur', 'raccourci', 'replier', 'rappel', 'rappel:montrer', 'nouvelle', 'pilote', 'microsoft', 'flottant', 'vue', 'veille', 'navigateur'];

contextBridge.exposeInMainWorld('bureau', {
  config: () => appel('config'),
  /* ce que la page gardait quand elle venait de file:// (une fois ; null ensuite) */
  reprise: () => appel('stockage:reprise'),
  /* les clics traversent la fenêtre (vrai) ou Blue les prend (faux) */
  traverser: oui => ipcRenderer.send('traverser', !!oui),
  /* l'île ouverte ou non : la fenêtre ne change d'écran que fermée (l'idée 25) */
  ile: ouverte => ipcRenderer.send('ile', !!ouverte),
  /* devant un plein écran, sous une fenêtre (les idées 24 et 31) : { plein, couvert } ; les écrans, pour « mes écrans » */
  veille: () => appel('veille:etat'),
  ecrans: () => appel('ecrans:lister'),
  /* le fil lumineux quand il agit, au bord de tout l'écran (une fenêtre à part, que les clics traversent) */
  halo: oui => appel('halo', !!oui),
  /* l'IA : chaque appel porte le numéro que la page lui donne, par lequel « Arrêter » l'interrompt dans le processus principal */
  /* la bulle flottante : la fenêtre couvre l'écran de travail (« bulle »), ou reprend sa place en haut (« haut ») */
  fenetre: { mode: m => appel('fenetre:mode', m === 'bulle' ? 'bulle' : 'haut') },
  ia: { etat: () => appel('ia:etat'), appeler: (messages, json, id, long, modele) => appel('ia:appeler', messages, json, id, long === true, typeof modele === 'string' ? modele : ''), arreter: id => appel('ia:arreter', id) },
  /* une vue (une page à regarder) : dans sa propre fenêtre, sans réseau ; une vue de données y reçoit les lignes du tableau, lues par le processus principal */
  vue: { ouvrir: v => appel('vue:ouvrir', v), derniere: () => appel('vue:derniere'), enregistrer: (id, format) => appel('vue:enregistrer', id, format) },
  ouvrir: cible => appel('ouvrir', cible),
  /* une application de la configuration : son numéro et son nom, rien d'autre */
  applications: { lancer: (i, nom) => appel('applications:lancer', i, nom) },
  /* les événements de l'agenda du poste entre deux instants (62 jours au plus) */
  /* `rejoindre` : le titre et l'instant d'un rendez-vous ; le processus principal ouvre le lien qu'il y a lui-même trouvé */
  agenda: { lire: (de, a) => appel('agenda:lire', de, a), rejoindre: (titre, debut) => appel('agenda:rejoindre', titre, debut) },
  /* une réunion ou un rendez-vous à préparer : { quoi, sujet, debut, fin, journee, invites } ; le processus principal
     écrit lui-même l'adresse de Teams ou le fichier .ics, puis l'ouvre */
  /* connectée à Microsoft 365 : `creer` la pose dans son calendrier (une réunion Teams : les invités reçoivent
     l'invitation), `retirer` défait ce que Blue vient de créer */
  reunion: { preparer: o => appel('reunion:preparer', o), creer: o => appel('reunion:creer', o), retirer: id => appel('reunion:retirer', id) },
  /* Microsoft 365 : l'état (réglé, connecté, le compte), la connexion (le navigateur s'ouvre sur la page de Microsoft ;
     la suite arrive par le canal « microsoft »), la déconnexion, et ouvrir ce que Blue vient d'y créer ; aucun jeton
     ne vient jusqu'ici */
  microsoft: { etat: () => appel('microsoft:etat'), connecter: () => appel('microsoft:connecter'), deconnecter: () => appel('microsoft:deconnecter'), ouvrir: (id, quoi) => appel('microsoft:ouvrir', id, quoi) },
  /* un tableau (.csv, .xlsx) d'un dossier permis : ce qu'il contient en bref, un calcul sur une colonne (fait dans le
     processus principal : le tableau ne vient pas jusqu'ici), un classeur fabriqué, une ligne ajoutée (et remise) */
  tableur: { resume: id => appel('tableur:resume', id), colonnes: id => appel('tableur:colonnes', id), calculer: (id, colonne, feuille) => appel('tableur:calculer', id, colonne, feuille), creer: o => appel('tableur:creer', o), ajouter: (id, cellules) => appel('tableur:ajouter', id, cellules), remettre: (id, garde) => appel('tableur:remettre', id, garde) },
  /* les PDF : compter les pages, fusionner, extraire des pages, réunir des images, mettre un document en PDF (par le
     logiciel du poste) ; toujours un nouveau fichier */
  pdf: { pages: id => appel('pdf:pages', id), fusionner: o => appel('pdf:fusionner', o), extraire: o => appel('pdf:extraire', o), images: o => appel('pdf:images', o), depuis: o => appel('pdf:depuis', o) },
  /* les modèles de l'entreprise (les .docx et .pptx des dossiers « Modèles ») : leurs champs, une copie remplie */
  modeles: { lister: () => appel('modeles:lister'), remplir: o => appel('modeles:remplir', o) },
  /* une capture de l'écran principal, rangée dans « Captures » (après la carte de la page) */
  capture: { prendre: () => appel('capture:prendre'), fenetres: () => appel('capture:fenetres'), fenetre: (id, nom) => appel('capture:fenetre', id, nom) },
  /* les contacts : un nom, une adresse, sur le poste */
  contacts: { lister: () => appel('contacts:lister'), ajouter: o => appel('contacts:ajouter', o), retirer: nom => appel('contacts:retirer', nom) },
  /* le carnet de bord : le temps par dossier, noté sur le poste */
  /* Microsoft 365 : les tâches de To Do (seulement celles montrées ou créées ici), les disponibilités des invités */
  taches: { lister: () => appel('taches:lister'), ajouter: o => appel('taches:ajouter', o), retirer: id => appel('taches:retirer', id), terminer: (id, faite) => appel('taches:terminer', id, faite !== false) },
  disponibilites: { lire: o => appel('disponibilites:lire', o) },
  carnet: { etat: depuis => appel('carnet:etat', depuis), commencer: dossier => appel('carnet:commencer', dossier), arreter: () => appel('carnet:arreter'), exporter: o => appel('carnet:exporter', o) },
  /* un Word ou un PowerPoint fabriqués sur le poste : { type ('docx' ou 'pptx'), texte, titre, nom, dossier { r, p }, libre } */
  documents: { resume: o => appel('documents:resume', o), creer: o => appel('documents:creer', o) },
  /* un courriel à préparer : { a (des adresses), objet, corps, pieces (des fichiers : { r, p }) } ; la messagerie s'ouvre dessus */
  /* `brouillon` : connectée à Microsoft 365, le message se pose dans ses brouillons (Outlook) et s'ouvre ; elle l'envoie elle-même */
  courriel: { preparer: o => appel('courriel:preparer', o), brouillon: o => appel('courriel:brouillon', o) },
  /* le dossier Bureau de la personne, ajouté aux dossiers permis (après sa carte) : celui-là, et aucun autre */
  dossierBureau: { permettre: () => appel('bureau:permettre') },
  /* ses réglages changés depuis Blue (après sa carte) : une liste fermée, que le processus principal valide */
  reglages: { lire: () => appel('reglages:lire'), changer: (cle, valeur) => appel('reglages:changer', cle, valeur) },
  /* le navigateur relié par l'extension « Blue pour le navigateur » : l'état, l'appairage (un code), une commande d'une
     liste fermée (le processus principal la valide), une adresse ; et ses coordonnées, pour remplir un formulaire */
  navigateur: { etat: () => appel('navigateur:etat'), appairer: () => appel('navigateur:appairer'), oublier: () => appel('navigateur:oublier'), commande: (quoi, args) => appel('navigateur:commande', quoi, args), dossier: () => appel('navigateur:dossier'), installer: quel => appel('navigateur:installer', quel), ouvrir: (url, nouvel, reprendre, memeSite) => appel('navigateur:ouvrir', url, !!nouvel, !!reprendre, !!memeSite) },
  tickets: { reglage: () => appel('tickets:reglage'), regler: o => appel('tickets:regler', o) },
  sites: { lister: () => appel('sites:lister'), retenir: (libelle, url) => appel('sites:retenir', libelle, url), oublier: libelle => appel('sites:oublier', libelle) },
  profil: { lire: () => appel('profil:lire'), ecrire: o => appel('profil:ecrire', o) },
  /* un dossier permis choisi par la personne dans la fenêtre du système, ou retiré (après la carte de la page) */
  racines: { ajouter: () => appel('racines:ajouter'), retirer: chemin => appel('racines:retirer', chemin) },
  /* le premier lancement (vrai une seule fois) */
  accueil: { premier: () => appel('accueil:premier') },
  /* des pages web données par la personne, lues par le processus principal (pour un rapport, après la carte) */
  pages: { lire: urls => appel('pages:lire', urls) },
  /* le pilotage (Claude voit l'écran et agit) : la page lance une tâche après sa carte, l'arrête, répond à un accord ;
     la clé et les captures restent dans le processus principal */
  pilote: { etat: () => appel('pilote:etat'), lancer: (tache, reprendre) => appel('pilote:lancer', tache, reprendre === true), reprise: () => appel('pilote:reprise'), arreter: () => appel('pilote:arreter'), accorder: (id, oui) => appel('pilote:accorder', id, !!oui) },
  /* les connecteurs (des serveurs MCP distants : Jira, Salesforce, Microsoft 365) : une demande sans écran ; la connexion
     se fait dans le navigateur, et ses jetons restent dans le processus principal */
  /* l'agent du navigateur : une tâche que l'IA fait dans le navigateur relié, en lisant ses pages (après une carte) */
  agent: { lancer: (texte, o) => appel('agent:lancer', texte, o) },
  connecteurs: { etat: () => appel('connecteurs:etat'), lancer: (texte, noms) => appel('connecteurs:lancer', texte, noms), connecter: nom => appel('connecteurs:connecter', nom), oublier: nom => appel('connecteurs:oublier', nom) },
  fichiers: {
    lister: () => appel('fichiers:lister'),
    /* les fichiers posés dans un dossier permis ; les fichiers de même contenu (comparés dans le processus principal) */
    dans: dossier => appel('fichiers:dans', dossier),
    doublons: () => appel('fichiers:doublons'),
    chercher: nom => appel('fichiers:chercher', nom),
    lire: id => appel('fichiers:lire', id),
    creer: (racine, nom, contenu, dossier) => appel('fichiers:creer', racine, nom, contenu, dossier),
    ecrire: (id, contenu) => appel('fichiers:ecrire', id, contenu),
    supprimer: id => appel('fichiers:supprimer', id),
    renommer: (id, nom) => appel('fichiers:renommer', id, nom),
    deplacer: (id, dossier, creer) => appel('fichiers:deplacer', id, dossier, !!creer),
    dossiers: () => appel('fichiers:dossiers'),
    /* un dossier : { r, p }, son numéro de dossier permis et son chemin dedans */
    creerDossier: d => appel('fichiers:creerDossier', d),
    retirerDossier: d => appel('fichiers:retirerDossier', d),
    fouiller: texte => appel('fichiers:fouiller', texte),
    ouvrir: id => appel('fichiers:ouvrir', id)
  },
  /* `ecoute` : la page est prête à recevoir ce qui sonne (après Blue.monter) ; avant, le processus principal le garde */
  rappels: { programmer: r => appel('rappels:programmer', r), lister: () => appel('rappels:lister'), annuler: id => appel('rappels:annuler', id), ecoute: () => appel('rappels:ecoute') },
  presse: { lire: () => appel('presse:lire'), ecrire: t => appel('presse:ecrire', t) },
  /* un fichier déposé : son chemin, lu ici, puis ouvert avec son application */
  deposer: fichier => appel('depot:ouvrir', webUtils.getPathForFile(fichier)),
  /* en garder une copie dans un dossier permis : par son chemin, ou par son contenu s'il n'en a pas (une pièce jointe glissée) */
  garder: async (fichier, dossier, nom) => { const p = webUtils.getPathForFile(fichier); return appel('depot:garder', p, p ? null : new Uint8Array(await fichier.arrayBuffer()), dossier, nom); },
  sur: (canal, fn) => { if (CANAUX.includes(canal)) ipcRenderer.on(canal, (e, d) => fn(d)); }
});
