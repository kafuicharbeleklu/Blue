/* Ce que la page de Blue peut demander au bureau, et rien d'autre
   (contextIsolation et sandbox : la page n'a ni Node ni Electron). Le
   processus principal (main.cjs) vérifie chaque demande de son côté. */
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const appel = (canal, ...a) => ipcRenderer.invoke(canal, ...a);
const CANAUX = ['curseur', 'raccourci', 'rappel', 'nouvelle'];

contextBridge.exposeInMainWorld('bureau', {
  config: () => appel('config'),
  /* les clics traversent la fenêtre (vrai) ou Blue les prend (faux) */
  traverser: oui => ipcRenderer.send('traverser', !!oui),
  ia: { etat: () => appel('ia:etat'), appeler: (messages, json) => appel('ia:appeler', messages, json) },
  ouvrir: cible => appel('ouvrir', cible),
  fichiers: {
    lister: () => appel('fichiers:lister'),
    chercher: nom => appel('fichiers:chercher', nom),
    lire: id => appel('fichiers:lire', id),
    creer: (racine, nom, contenu) => appel('fichiers:creer', racine, nom, contenu),
    ecrire: (id, contenu) => appel('fichiers:ecrire', id, contenu),
    supprimer: id => appel('fichiers:supprimer', id),
    renommer: (id, nom) => appel('fichiers:renommer', id, nom),
    deplacer: (id, dossier, creer) => appel('fichiers:deplacer', id, dossier, !!creer),
    dossiers: () => appel('fichiers:dossiers'),
    fouiller: texte => appel('fichiers:fouiller', texte),
    ouvrir: id => appel('fichiers:ouvrir', id)
  },
  rappels: { programmer: r => appel('rappels:programmer', r), lister: () => appel('rappels:lister'), annuler: id => appel('rappels:annuler', id) },
  presse: { lire: () => appel('presse:lire') },
  /* un fichier déposé : son chemin, lu ici, puis ouvert avec son application */
  deposer: fichier => appel('depot:ouvrir', webUtils.getPathForFile(fichier)),
  sur: (canal, fn) => { if (CANAUX.includes(canal)) ipcRenderer.on(canal, (e, d) => fn(d)); }
});
