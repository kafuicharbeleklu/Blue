/* L'annuaire des liens (10/12/2026, lot 13 ; le propriétaire : « récupérer les favoris du navigateur […] pour avoir les
   liens utiles dans un annuaire » ; son choix : les favoris seulement pour commencer, lus dans les fichiers du navigateur
   sur le poste, rien à installer, aucune permission de plus ; l'historique viendra seulement s'il le demande).

   Ce module trouve et lit les favoris de Chrome, d'Edge et de Brave (le fichier `Bookmarks` de chaque profil, du JSON) et
   de Firefox (`places.sqlite`, lu sur une copie, par le `node:sqlite` de Node : rien à installer), puis en fait un annuaire :
   les adresses web seulement (http et https), sans doublon, rangées par le dossier où la personne les a mises (son thème),
   cherchables par leurs mots. Ce que la personne a renommé, rangé ou oublié tient quand ses favoris sont relus. Rien ne
   part : le processus principal lit, après une carte, et garde l'annuaire dans le dossier de Blue (`annuaire.json`).
   Module pur (le disque seulement pour lire les favoris), vérifié seul dans Node. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');

const PLAFOND = 5000, TAILLE = 20 * 1024 * 1024, TITRE = 120, ADRESSE = 2048;
const SANS_DOSSIER = 'Sans dossier', NAVIGATEURS_CONNUS = new Set(['chrome', 'edge', 'brave', 'firefox']);

/* où chaque navigateur garde ses profils, selon le système */
function navigateurs(o) {
  o = o || {}; const sys = o.sys || process.platform, env = o.env || process.env, home = o.home || os.homedir();
  const j = (...p) => path.join(...p);
  if (sys === 'win32') {
    const L = env.LOCALAPPDATA || j(home, 'AppData', 'Local'), A = env.APPDATA || j(home, 'AppData', 'Roaming');
    return [{ id: 'chrome', nom: 'Chrome', sorte: 'chromium', dossier: j(L, 'Google', 'Chrome', 'User Data') },
      { id: 'edge', nom: 'Edge', sorte: 'chromium', dossier: j(L, 'Microsoft', 'Edge', 'User Data') },
      { id: 'brave', nom: 'Brave', sorte: 'chromium', dossier: j(L, 'BraveSoftware', 'Brave-Browser', 'User Data') },
      { id: 'firefox', nom: 'Firefox', sorte: 'firefox', dossier: j(A, 'Mozilla', 'Firefox', 'Profiles') }];
  }
  if (sys === 'darwin') {
    const S = j(home, 'Library', 'Application Support');
    return [{ id: 'chrome', nom: 'Chrome', sorte: 'chromium', dossier: j(S, 'Google', 'Chrome') },
      { id: 'edge', nom: 'Edge', sorte: 'chromium', dossier: j(S, 'Microsoft Edge') },
      { id: 'brave', nom: 'Brave', sorte: 'chromium', dossier: j(S, 'BraveSoftware', 'Brave-Browser') },
      { id: 'firefox', nom: 'Firefox', sorte: 'firefox', dossier: j(S, 'Firefox', 'Profiles') }];
  }
  const C = env.XDG_CONFIG_HOME || j(home, '.config');
  return [{ id: 'chrome', nom: 'Chrome', sorte: 'chromium', dossier: j(C, 'google-chrome') },
    { id: 'edge', nom: 'Edge', sorte: 'chromium', dossier: j(C, 'microsoft-edge') },
    { id: 'brave', nom: 'Brave', sorte: 'chromium', dossier: j(C, 'BraveSoftware', 'Brave-Browser') },
    { id: 'firefox', nom: 'Firefox', sorte: 'firefox', dossier: j(home, '.mozilla', 'firefox') }];
}

/* les fichiers de favoris présents, sans les lire : un par profil (« Default », « Profile 2 » ; un profil de Firefox est
   un dossier qui a son places.sqlite) */
function trouver(o) {
  const out = [];
  for (const n of navigateurs(o)) {
    let noms = []; try { noms = fs.readdirSync(n.dossier, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); } catch (e) { continue; }
    for (const p of noms) {
      if (n.sorte === 'chromium' && !/^(?:Default|Profile \d+)$/.test(p)) continue;
      const f = path.join(n.dossier, p, n.sorte === 'chromium' ? 'Bookmarks' : 'places.sqlite');
      try { const s = fs.statSync(f); if (s.isFile() && s.size > 0 && s.size <= TAILLE) out.push({ id: n.id, nom: n.nom, sorte: n.sorte, profil: p, fichier: f }); } catch (e) { }
    }
  }
  return out;
}

/* le fichier `Bookmarks` de Chrome, d'Edge ou de Brave : ses trois racines, et le chemin des dossiers sous chacune */
function lireChromium(texte) {
  let o; try { o = JSON.parse(texte); } catch (e) { return []; }
  const racines = (o && o.roots) || {}, out = [];
  const marcher = (n, chemin, prof) => {
    if (!n || typeof n !== 'object' || prof > 40 || out.length >= PLAFOND) return;
    if (n.type === 'url') return void out.push({ titre: String(n.name || ''), url: String(n.url || ''), dossiers: chemin });
    if (Array.isArray(n.children)) for (const c of n.children) marcher(c, c && c.type === 'folder' ? chemin.concat(String(c.name || '')) : chemin, prof + 1);
  };
  for (const k of ['bookmark_bar', 'other', 'synced']) marcher(racines[k], [], 0);
  return out;
}

/* `places.sqlite` de Firefox, lu sur une copie (Firefox tient le sien ouvert, avec son journal -wal) ; les étiquettes
   (`tags`) ne sont pas des favoris */
function lireFirefox(fichier, tmp) {
  let sqlite; try { sqlite = require('node:sqlite'); } catch (e) { throw new Error('firefox-illisible'); }
  const dir = fs.mkdtempSync(path.join(tmp || os.tmpdir(), 'blue-favoris-')), copie = path.join(dir, 'places.sqlite');
  try {
    fs.copyFileSync(fichier, copie);
    for (const x of ['-wal', '-shm']) { try { fs.copyFileSync(fichier + x, copie + x); } catch (e) { } }
    const db = new sqlite.DatabaseSync(copie);
    let lignes;
    try { lignes = db.prepare('SELECT b.id AS id, b.parent AS parent, b.type AS type, b.guid AS guid, b.title AS titre, p.url AS url FROM moz_bookmarks b LEFT JOIN moz_places p ON p.id = b.fk').all(); }
    finally { db.close(); }
    const par = new Map(lignes.map(l => [l.id, l])), out = [];
    for (const l of lignes) {
      if (l.type !== 1 || !l.url || out.length >= PLAFOND) continue;
      const chemin = []; let p = par.get(l.parent), k = 0, etiquette = false;
      while (p && k++ < 40) {
        if (p.guid === 'tags________') { etiquette = true; break; }
        if (/^(?:root|menu|toolbar|unfiled|mobile)_+$/.test(p.guid || '')) break;
        chemin.unshift(String(p.titre || '')); p = par.get(p.parent);
      }
      if (!etiquette) out.push({ titre: String(l.titre || ''), url: String(l.url), dossiers: chemin });
    }
    return out;
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
}

/* la clé d'une adresse : sans son fragment, ni la barre finale, l'hôte en minuscules (deux favoris de la même page n'en
   font qu'un) */
function cle(u) {
  try { const x = new URL(u); x.hash = ''; x.hostname = x.hostname.toLowerCase(); return x.toString().replace(/\/$/, ''); } catch (e) { return ''; }
}
const idDe = u => crypto.createHash('sha1').update(cle(u)).digest('hex').slice(0, 10);
const net = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
const hote = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

/* des favoris lus aux liens de l'annuaire : les adresses web seulement, sans doublon (le premier gagne, les navigateurs
   s'ajoutent), le thème étant le dossier le plus proche (sans dossier : « Sans dossier ») */
function liensDe(lus) {
  const vus = new Map();
  for (const { de, liens } of lus) for (const l of liens || []) {
    const url = String(l.url || '');
    if (!/^https?:\/\//i.test(url) || url.length > ADRESSE) continue;
    const k = cle(url); if (!k) continue;
    const deja = vus.get(k);
    if (deja) { if (de && !deja.de.includes(de)) deja.de.push(de); continue; }
    if (vus.size >= PLAFOND) continue;
    const ds = (l.dossiers || []).map(d => net(d, 60)).filter(Boolean);
    vus.set(k, { id: idDe(url), titre: net(l.titre, TITRE) || hote(url) || url.slice(0, TITRE), url: url, theme: ds[ds.length - 1] || SANS_DOSSIER, de: de ? [de] : [] });
  }
  return [...vus.values()];
}

/* l'annuaire relu : ce que la personne a renommé ou rangé tient, ce qu'elle a oublié ne revient pas */
function fusionner(ancien, nouveaux, le) {
  const a = valide(ancien), garde = new Map(a.liens.map(l => [cle(l.url), l])), oublies = new Set(a.oublies);
  const liens = nouveaux.filter(l => !oublies.has(cle(l.url))).map(l => {
    const v = garde.get(cle(l.url)); if (!v) return l;
    return Object.assign({}, l, v.renomme ? { titre: v.titre, renomme: true } : {}, v.range ? { theme: v.theme, range: true } : {});
  });
  return { version: 1, le: le || new Date().toISOString(), liens: liens, oublies: [...oublies].slice(-PLAFOND), navigateurs: a.navigateurs };
}

/* un annuaire lu du disque : un fichier abîmé ou étranger se lit comme un annuaire vide */
function valide(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.liens)) return { version: 1, le: '', liens: [], oublies: [], navigateurs: [] };
  const liens = o.liens.filter(l => l && typeof l.url === 'string' && /^https?:\/\//i.test(l.url) && typeof l.titre === 'string').slice(0, PLAFOND)
    .map(l => ({ id: typeof l.id === 'string' ? l.id : idDe(l.url), titre: net(l.titre, TITRE), url: l.url, theme: net(l.theme, 60) || SANS_DOSSIER, de: Array.isArray(l.de) ? l.de.filter(x => typeof x === 'string').slice(0, 4) : [], renomme: l.renomme === true || undefined, range: l.range === true || undefined }));
  /* (11/12/2026, lot 13b) les navigateurs que la personne a cochés sur la carte : ceux que « relis mes favoris » relit */
  return { version: 1, le: typeof o.le === 'string' ? o.le : '', liens: liens, oublies: Array.isArray(o.oublies) ? o.oublies.filter(x => typeof x === 'string').slice(-PLAFOND) : [], navigateurs: Array.isArray(o.navigateurs) ? [...new Set(o.navigateurs.filter(x => NAVIGATEURS_CONNUS.has(x)))] : [] };
}

/* les gestes de la personne, chacun après une carte de la page */
function renommer(a, id, titre) { a = valide(a); const l = a.liens.find(x => x.id === id); if (!l || !net(titre, TITRE)) return null; l.titre = net(titre, TITRE); l.renomme = true; return a; }
function ranger(a, id, theme) { a = valide(a); const l = a.liens.find(x => x.id === id); if (!l || !net(theme, 60)) return null; l.theme = net(theme, 60); l.range = true; return a; }
function oublier(a, id) { a = valide(a); const i = a.liens.findIndex(x => x.id === id); if (i < 0) return null; a.oublies.push(cle(a.liens[i].url)); a.liens.splice(i, 1); return a; }

/* par thème, dans l'ordre des noms, « Sans dossier » à la fin */
function themes(a) {
  const m = new Map(); for (const l of valide(a).liens) { if (!m.has(l.theme)) m.set(l.theme, []); m.get(l.theme).push(l); }
  return [...m.entries()].sort((x, y) => (x[0] === SANS_DOSSIER) - (y[0] === SANS_DOSSIER) || x[0].localeCompare(y[0], 'fr')).map(([theme, liens]) => ({ theme, liens }));
}

/* chercher « le portail des congés » : chaque mot de la demande (sans les petits mots, les accents, la casse ni le « s »
   final des mots de plus de trois lettres) doit se trouver dans le titre, le thème ou l'hôte ; le titre compte double */
const mots = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(m => m.length > 3 ? m.replace(/s$/, '') : m);
const VIDES = new Set(['le', 'la', 'les', 'l', 'de', 'du', 'des', 'd', 'un', 'une', 'mon', 'ma', 'me', 'mes', 'notre', 'nos', 'au', 'aux', 'a', 'en', 'sur', 'et', 'pour', 'site', 'lien', 'page', 'favori', 'ouvre', 'ouvrir', 'ouvrez', 'va', 'aller', 'allez', 'montre', 'affiche', 'lance', 'stp', 'merci', 'moi']);
function chercher(a, demande, n) {
  const q = mots(demande).filter(m => !VIDES.has(m)); if (!q.length) return [];
  const out = [];
  for (const l of valide(a).liens) {
    const t = new Set(mots(l.titre)), autour = new Set(mots(l.theme).concat(mots(hote(l.url).replace(/\./g, ' '))));
    let s = 0, tous = true;
    for (const m of q) { if (t.has(m)) s += 2; else if (autour.has(m)) s += 1; else { tous = false; break; } }
    if (tous) out.push({ lien: l, score: s });
  }
  return out.sort((x, y) => y.score - x.score || x.lien.titre.length - y.lien.titre.length).slice(0, n || 5).map(x => x.lien);
}

module.exports = { navigateurs, trouver, lireChromium, lireFirefox, liensDe, fusionner, valide, renommer, ranger, oublier, themes, chercher, cle, SANS_DOSSIER, PLAFOND };
