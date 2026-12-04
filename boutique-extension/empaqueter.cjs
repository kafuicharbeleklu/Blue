#!/usr/bin/env node
/* Blue pour le navigateur : les paquets des boutiques, faits depuis navigateur/ sans y toucher.

     node boutique-extension/empaqueter.cjs [--id-firefox=nom@domaine]

   Rend, dans boutique-extension/dist/ :
   - blue-chrome-edge-<version>.zip : le Chrome Web Store et Microsoft Edge Add-ons (le même paquet) ;
   - blue-firefox-<version>.zip : Firefox Add-ons (addons.mozilla.org) ;
   - visuels/ : les icônes du paquet, l'icône de la fiche Chrome (128 × 128, dessin de 96 et 16 de marge) et le logo de
     la fiche Edge (300 × 300), pour les voir et les déposer.

   Ce qui change dans le manifeste de chaque paquet (le dossier navigateur/ reste tel quel) :
   - les deux : la description courte (132 caractères au plus : la limite du champ `description` de Chrome, d'où le
     Chrome Web Store et Edge tirent le résumé de la fiche) ; les icônes 16, 32, 48 et 128 (une icône de 128 × 128 est
     exigée dans le paquet du Chrome Web Store) ; sans `key` (la boutique donne son propre identifiant ; un `key` dans
     le paquet d'un nouvel article est refusé d'après des développeurs et l'équipe d'Edge).
   - Chrome et Edge : le service worker seul (sans `background.scripts`), sans `browser_specific_settings`.
   - Firefox : `background.scripts` seul (sans `service_worker`, que Firefox ne prend pas), sans
     `minimum_chrome_version` ; `data_collection_permissions` dit ce que l'extension transmet à Blue (le contenu des
     pages, l'activité de navigation et ce qu'un formulaire peut porter de personnel : Mozilla compte comme
     transmission ce qui sort de l'extension, vers une application du poste comprise), et `strict_min_version` passe à
     140, la première version qui demande ce consentement elle-même à l'installation.

   Les icônes viennent de boutique-extension/icones/icone-16.png, -32, -48 et -128 quand elles y sont (PNG carrés,
   à leur taille) ; sinon elles sont faites ici depuis assets/corps.png, l'image dont l'application du bureau fait déjà
   son icône (le disque recadré, réduit par moyenne de surface, alpha prémultiplié).

   Zéro dépendance : Node (22 ou plus : zlib.crc32) ; l'archive zip est celle de bureau/office.cjs (déflation, noms en
   UTF-8). Chaque archive est relue à la fin (répertoire central, CRC, tailles, contenu comparé à la source) et sa liste
   affichée ; la moindre différence finit en erreur. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { zip } = require('../bureau/office.cjs');

const RACINE = path.join(__dirname, '..'), SOURCE = path.join(RACINE, 'navigateur'), DIST = path.join(__dirname, 'dist');
const IMAGE = path.join(RACINE, 'assets', 'corps.png'), ICONES_DONNEES = path.join(__dirname, 'icones');

/* le résumé des fiches (Chrome, Edge) et la description du paquet : 132 caractères au plus, sans tiret long */
const DESCRIPTION = 'Relie ce navigateur à l\'application Blue de cet ordinateur : il lit la page, la remplit avec votre accord, ouvre un site.';
/* Firefox : ce que l'extension transmet (à Blue, sur le poste), dans les mots de Mozilla */
const COLLECTE_FIREFOX = ['websiteContent', 'browsingActivity', 'personallyIdentifyingInfo'];
const FIREFOX_MIN = '140.0', FIREFOX_ANDROID_MIN = '142.0';
/* taille de l'icône : taille du dessin (le reste est une marge transparente) */
const ICONES = { 16: 16, 32: 30, 48: 44, 128: 96 };
const VISUELS = { 'icone-boutique-128.png': [128, 96], 'logo-edge-300.png': [300, 270] };
/* jamais dans un paquet : un fichier caché, une clé, une archive */
const EXCLU = /^\.|\.(?:pem|cle|key|zip|crx|xpi|map|log)$|^Thumbs\.db$/i;

const arret = m => { console.error('✘ ' + m); process.exit(1); };
const ok = m => console.log('✔ ' + m);

/* ---- PNG : lire (RGBA 8 bits, non entrelacé) et écrire ---- */
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function lirePng(buf, nom) {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error(nom + ' n\'est pas un PNG');
  let p = 8, l = 0, h = 0, prof = 0, couleur = 0, entrelace = 0; const idat = [];
  while (p + 8 <= buf.length) {
    const n = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (type === 'IHDR') { l = d.readUInt32BE(0); h = d.readUInt32BE(4); prof = d[8]; couleur = d[9]; entrelace = d[12]; }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    p += 12 + n;
  }
  if (prof !== 8 || couleur !== 6 || entrelace) throw new Error(nom + ' : il faut un PNG RGBA 8 bits non entrelacé');
  const brut = zlib.inflateSync(Buffer.concat(idat)), ligne = l * 4, px = Buffer.alloc(ligne * h);
  for (let y = 0; y < h; y++) {
    const f = brut[y * (ligne + 1)], s = y * (ligne + 1) + 1, o = y * ligne;
    for (let x = 0; x < ligne; x++) {
      const a = x >= 4 ? px[o + x - 4] : 0, b = y ? px[o - ligne + x] : 0, c = x >= 4 && y ? px[o - ligne + x - 4] : 0;
      let v = brut[s + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error(nom + ' : filtre PNG inconnu');
      px[o + x] = v & 255;
    }
  }
  return { l: l, h: h, px: px };
}
function ecrirePng(l, h, px) {
  const ligne = l * 4, brut = Buffer.alloc((ligne + 1) * h);
  for (let y = 0; y < h; y++) px.copy(brut, y * (ligne + 1) + 1, y * ligne, (y + 1) * ligne);
  const morceau = (type, d) => { const t = Buffer.from(type, 'latin1'), lg = Buffer.alloc(4), crc = Buffer.alloc(4); lg.writeUInt32BE(d.length); crc.writeUInt32BE(zlib.crc32(Buffer.concat([t, d])) >>> 0); return Buffer.concat([lg, t, d, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([SIGNATURE, morceau('IHDR', ihdr), morceau('IDAT', zlib.deflateSync(brut, { level: 9 })), morceau('IEND', Buffer.alloc(0))]);
}
const taillePng = buf => buf.subarray(0, 8).equals(SIGNATURE) ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : null;

/* ---- l'icône : le disque de Blue recadré (alpha d'au moins 16), mis au carré, réduit par moyenne de surface ---- */
function icone(img, taille, dessin) {
  const { l, h, px } = img;
  let x0 = l, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) if (px[(y * l + x) * 4 + 3] >= 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error('l\'image est vide');
  const cote = Math.max(x1 - x0 + 1, y1 - y0 + 1), cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, ax = cx - cote / 2, ay = cy - cote / 2;
  /* pour chaque pixel rendu : les pixels source qu'il couvre et leur part */
  const parts = debut => { const e = cote / dessin, r = []; for (let i = 0; i < dessin; i++) { const a = debut + i * e, b = a + e, w = []; for (let k = Math.floor(a); k < Math.ceil(b); k++) { const p = Math.min(b, k + 1) - Math.max(a, k); if (p > 0) w.push([k, p / e]); } r.push(w); } return r; };
  const px_ = parts(ax), py_ = parts(ay), y0s = Math.floor(ay), y1s = Math.ceil(ay + cote);
  /* en largeur d'abord, alpha prémultiplié (une source hors de l'image est transparente) */
  const lignes = new Map();
  for (let y = y0s; y < y1s; y++) {
    const r = new Float64Array(dessin * 4);
    if (y >= 0 && y < h) for (let i = 0; i < dessin; i++) for (const [k, w] of px_[i]) {
      if (k < 0 || k >= l) continue;
      const o = (y * l + k) * 4, a = px[o + 3] / 255;
      r[i * 4] += px[o] * a * w; r[i * 4 + 1] += px[o + 1] * a * w; r[i * 4 + 2] += px[o + 2] * a * w; r[i * 4 + 3] += px[o + 3] * w;
    }
    lignes.set(y, r);
  }
  const sortie = Buffer.alloc(taille * taille * 4), marge = Math.floor((taille - dessin) / 2);
  for (let j = 0; j < dessin; j++) for (let i = 0; i < dessin; i++) {
    let R = 0, G = 0, B = 0, A = 0;
    for (const [k, w] of py_[j]) { const r = lignes.get(k); if (!r) continue; R += r[i * 4] * w; G += r[i * 4 + 1] * w; B += r[i * 4 + 2] * w; A += r[i * 4 + 3] * w; }
    const o = ((j + marge) * taille + i + marge) * 4, a = A / 255;
    if (A > 0.5) { sortie[o] = Math.min(255, Math.round(R / a)); sortie[o + 1] = Math.min(255, Math.round(G / a)); sortie[o + 2] = Math.min(255, Math.round(B / a)); sortie[o + 3] = Math.min(255, Math.round(A)); }
  }
  return ecrirePng(taille, taille, sortie);
}

/* ---- une archive zip relue : chaque entrée, son CRC et sa taille vérifiés ---- */
function lireZip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('fin de répertoire introuvable');
  const n = buf.readUInt16LE(e + 10), debut = buf.readUInt32LE(e + 16), l = [];
  for (let i = 0, p = debut; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('répertoire central abîmé');
    const methode = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), comp = buf.readUInt32LE(p + 20), brut = buf.readUInt32LE(p + 24);
    const ln = buf.readUInt16LE(p + 28), lx = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42), nom = buf.toString('utf8', p + 46, p + 46 + ln);
    if (buf.readUInt32LE(off) !== 0x04034b50) throw new Error(nom + ' : en-tête local abîmé');
    const d = buf.subarray(off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28)).subarray(0, comp);
    const contenu = methode === 8 ? zlib.inflateRawSync(d) : methode === 0 ? d : null;
    if (!contenu) throw new Error(nom + ' : méthode ' + methode + ' inconnue');
    if (contenu.length !== brut || (zlib.crc32(contenu) >>> 0) !== crc) throw new Error(nom + ' : CRC ou taille faux');
    l.push({ nom: nom, brut: brut, comp: comp, contenu: contenu });
    p += 46 + ln + lx + lc;
  }
  return l;
}

/* ---- les fichiers de l'extension, et les manifestes de chaque boutique ---- */
function fichiers(dossier, prefixe) {
  let l = [];
  for (const nom of fs.readdirSync(dossier).sort()) {
    const plein = path.join(dossier, nom), rel = (prefixe ? prefixe + '/' : '') + nom;
    if (EXCLU.test(nom)) { console.log('  (laissé de côté : navigateur/' + rel + ')'); continue; }
    const st = fs.lstatSync(plein);
    if (st.isSymbolicLink()) arret('navigateur/' + rel + ' est un lien symbolique : il n\'entre pas dans un paquet');
    if (st.isDirectory()) l = l.concat(fichiers(plein, rel)); else l.push({ rel: rel, plein: plein, date: st.mtime });
  }
  return l;
}
const iconesManifeste = () => Object.fromEntries(Object.keys(ICONES).map(t => [t, 'icones/icone-' + t + '.png']));
function manifesteChrome(m) {
  const x = JSON.parse(JSON.stringify(m));
  delete x.key; delete x.browser_specific_settings;
  x.description = DESCRIPTION; x.icons = iconesManifeste();
  x.background = { service_worker: m.background.service_worker };
  x.action = Object.assign({}, x.action, { default_icon: { 16: x.icons[16], 32: x.icons[32] } });
  return x;
}
function manifesteFirefox(m, id) {
  const x = JSON.parse(JSON.stringify(m));
  delete x.key; delete x.minimum_chrome_version;
  x.description = DESCRIPTION; x.icons = iconesManifeste();
  x.background = { scripts: (m.background.scripts && m.background.scripts.length ? m.background.scripts : [m.background.service_worker]).slice() };
  x.action = Object.assign({}, x.action, { default_icon: { 16: x.icons[16], 32: x.icons[32] } });
  const g = Object.assign({}, (m.browser_specific_settings || {}).gecko);
  if (id) g.id = id;
  g.strict_min_version = FIREFOX_MIN;
  g.data_collection_permissions = { required: COLLECTE_FIREFOX.slice() };
  /* Firefox pour Android ne demande ce consentement qu'à partir de la 142 (l'outil de contrôle d'addons.mozilla.org le
     signale sinon) ; l'extension ne vise pas Android : la case reste décochée au dépôt */
  x.browser_specific_settings = { gecko: g, gecko_android: { strict_min_version: FIREFOX_ANDROID_MIN } };
  return x;
}
/* ce que chaque boutique attend du manifeste, vérifié dans l'archive relue */
function verifierManifeste(m, quel, entrees) {
  const faute = [];
  if (m.manifest_version !== 3) faute.push('manifest_version doit valoir 3');
  if (!/^\d+(\.\d+){0,3}$/.test(String(m.version))) faute.push('version mal formée');
  if (typeof m.description !== 'string' || m.description.length > 132) faute.push('description de plus de 132 caractères');
  if (/[\u2013\u2014]/.test(m.name + m.description)) faute.push('un tiret long dans le nom ou la description');
  if (String(m.name).length > 50) faute.push('nom de plus de 50 caractères (la limite d\'addons.mozilla.org)');
  if ('key' in m) faute.push('le champ key est encore là');
  if (!m.icons || !m.icons[128]) faute.push('pas d\'icône 128');
  const refs = [].concat(Object.values(m.icons || {}), Object.values((m.action || {}).default_icon || {}), m.background.service_worker || [], m.background.scripts || [], (m.action || {}).default_popup || []);
  for (const r of refs) if (!entrees.has(r)) faute.push('le manifeste nomme ' + r + ', absent de l\'archive');
  if (quel === 'chrome') {
    if (m.browser_specific_settings) faute.push('browser_specific_settings reste');
    if (!m.background.service_worker || m.background.scripts) faute.push('le fond doit être le service worker seul');
  } else {
    const g = (m.browser_specific_settings || {}).gecko || {};
    if (!g.id || !(/^[a-zA-Z0-9-._]*@[a-zA-Z0-9-._]+$/.test(g.id) || /^\{[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\}$/.test(g.id)) || g.id.length > 80) faute.push('identifiant Firefox (gecko.id) absent ou mal formé');
    if (m.background.service_worker || !(m.background.scripts || []).length) faute.push('le fond doit être background.scripts seul');
    const c = (g.data_collection_permissions || {}).required || [];
    if (!c.length || (c.includes('none') && c.length > 1)) faute.push('data_collection_permissions.required mal rempli');
    if (parseFloat(g.strict_min_version) < 140) faute.push('strict_min_version sous 140');
    if ('minimum_chrome_version' in m) faute.push('minimum_chrome_version reste');
  }
  return faute;
}

/* ---- le travail ---- */
const arg = process.argv.slice(2).find(a => a.startsWith('--id-firefox='));
const idFirefox = arg ? arg.slice('--id-firefox='.length).trim() : '';
const inconnus = process.argv.slice(2).filter(a => !a.startsWith('--id-firefox='));
if (inconnus.length) arret('option inconnue : ' + inconnus.join(' ') + ' (seule --id-firefox=nom@domaine existe)');

if (!fs.existsSync(path.join(SOURCE, 'manifest.json'))) arret('navigateur/manifest.json introuvable');
let source; try { source = JSON.parse(fs.readFileSync(path.join(SOURCE, 'manifest.json'), 'utf8')); } catch (e) { arret('navigateur/manifest.json ne se lit pas : ' + e.message); }
const version = String(source.version || '');
console.log('Blue pour le navigateur ' + version + ', depuis navigateur/');
const tous = fichiers(SOURCE, ''), liste = tous.filter(f => f.rel !== 'manifest.json');
/* la date des entrées : celle du fichier le plus récent (le même dossier rend la même archive) */
const date = new Date(Math.max.apply(null, tous.map(f => +f.date)));

/* les icônes : celles qu'on a posées dans icones/, sinon faites depuis assets/corps.png */
const icones = {}; let img = null;
for (const t of Object.keys(ICONES)) {
  const donnee = path.join(ICONES_DONNEES, 'icone-' + t + '.png');
  if (fs.existsSync(donnee)) {
    const b = fs.readFileSync(donnee), d = taillePng(b);
    if (!d || d[0] !== +t || d[1] !== +t) arret('boutique-extension/icones/icone-' + t + '.png doit être un PNG de ' + t + ' × ' + t);
    icones[t] = b; console.log('  icône ' + t + ' : boutique-extension/icones/icone-' + t + '.png');
  } else {
    if (!img) img = lirePng(fs.readFileSync(IMAGE), 'assets/corps.png');
    icones[t] = icone(img, +t, ICONES[t]); console.log('  icône ' + t + ' : faite depuis assets/corps.png (dessin de ' + ICONES[t] + ')');
  }
}

fs.mkdirSync(path.join(DIST, 'visuels'), { recursive: true });
const sources = new Map(liste.map(f => [f.rel, fs.readFileSync(f.plein)]));
for (const t of Object.keys(ICONES)) sources.set('icones/icone-' + t + '.png', icones[t]);
const paquets = [
  { quel: 'chrome', nom: 'blue-chrome-edge-' + version + '.zip', manifeste: manifesteChrome(source) },
  { quel: 'firefox', nom: 'blue-firefox-' + version + '.zip', manifeste: manifesteFirefox(source, idFirefox) }
];
let fautes = 0;
for (const p of paquets) {
  const texte = JSON.stringify(p.manifeste, null, 2) + '\n';
  const entrees = [['manifest.json', texte]].concat([...sources.entries()]);
  const fichier = path.join(DIST, p.nom);
  fs.writeFileSync(fichier, zip(entrees, date));
  /* relue : tout s'ouvre, tout est là, à l'octet près */
  let lu; try { lu = lireZip(fs.readFileSync(fichier)); } catch (e) { fs.unlinkSync(fichier); arret(p.nom + ' ne se relit pas : ' + e.message); }
  const noms = new Set(lu.map(x => x.nom));
  const faute = verifierManifeste(JSON.parse(lu.find(x => x.nom === 'manifest.json').contenu.toString('utf8')), p.quel, noms);
  for (const [nom, contenu] of sources) { const x = lu.find(y => y.nom === nom); if (!x || !Buffer.from(contenu).equals(x.contenu)) faute.push(nom + ' diffère de sa source'); }
  if (lu.length !== sources.size + 1) faute.push('l\'archive a ' + lu.length + ' entrées au lieu de ' + (sources.size + 1));
  console.log('\n' + p.nom + ' (' + fs.statSync(fichier).size + ' octets) :');
  for (const x of lu) console.log('  ' + x.nom.padEnd(26) + String(x.brut).padStart(7) + ' → ' + String(x.comp).padStart(6) + ' octets');
  /* une archive fautive ne reste pas dans dist/, pour qu'on ne la dépose pas par erreur */
  if (faute.length) { fautes += faute.length; for (const f of faute) console.error('✘ ' + p.nom + ' : ' + f); fs.unlinkSync(fichier); }
  else ok(p.nom + ' : ' + lu.length + ' entrées relues, CRC et contenu justes, manifeste conforme');
}

/* les visuels des fiches, et les icônes pour les voir */
for (const t of Object.keys(ICONES)) fs.writeFileSync(path.join(DIST, 'visuels', 'icone-' + t + '.png'), icones[t]);
for (const [nom, [t, d]] of Object.entries(VISUELS)) {
  const donnee = path.join(ICONES_DONNEES, nom);
  if (fs.existsSync(donnee)) { fs.copyFileSync(donnee, path.join(DIST, 'visuels', nom)); continue; }
  if (!img) img = lirePng(fs.readFileSync(IMAGE), 'assets/corps.png');
  fs.writeFileSync(path.join(DIST, 'visuels', nom), icone(img, t, d));
}
console.log('\nVisuels : boutique-extension/dist/visuels/ (' + fs.readdirSync(path.join(DIST, 'visuels')).join(', ') + ')');
if (fautes) arret(fautes + ' faute' + (fautes > 1 ? 's' : '') + ' : rien n\'est prêt à déposer');
ok('prêt à déposer : boutique-extension/dist/');
