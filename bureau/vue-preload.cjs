/* Le seul geste d'une vue vers Blue (10/12/2026, la règle 2 de la revue des vues, choisie par le propriétaire :
   « Envoyer à Blue ») : blue.envoyer(texte) pose un texte court dans le champ de Blue, que la personne relit puis envoie
   elle-même. Rien d'autre n'est donné à la page (ni ipcRenderer, ni require) ; le processus principal vérifie que
   l'appel vient d'une fenêtre de vue, borne le texte et le nettoie. La vue reste sans réseau. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('blue', Object.freeze({
  envoyer: texte => { ipcRenderer.send('vue:envoyer', String(texte == null ? '' : texte).slice(0, 4000)); }
}));
