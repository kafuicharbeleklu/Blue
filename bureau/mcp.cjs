/* Les serveurs MCP (Model Context Protocol) que Blue donne à Claude pendant le pilotage (le propriétaire, 18/11/2026 :
   « implémente MCP Windows pour Blue, pour qu'il puisse manipuler plus facilement dans l'environnement Windows ; MCP pour
   les navigateurs Chrome et Edge »).

   Un client MCP par stdio, sans dépendance : le processus principal lance le serveur (jamais par un shell), lui parle en
   JSON-RPC 2.0, un message par ligne (initialize, tools/list, tools/call), et le ferme. Les serveurs connus :
   - « windows » : Windows-MCP (CursorTouch, MIT ; uvx windows-mcp serve) : l'arbre d'accessibilité de Windows, des
     clics et une saisie par élément plutôt qu'à l'aveugle. Blue ne lui demande que les outils d'une liste fermée
     (--tools) : jamais PowerShell, le système de fichiers, le registre, les processus, le presse-papiers ni les
     notifications ; sa propre prise de contrôle est coupée (--no-control : Blue a la sienne, son halo, Échap, la souris)
     et sa télémétrie aussi (ANONYMIZED_TELEMETRY=false) ;
   - « edge » et « chrome » : Playwright MCP (Microsoft, Apache 2.0 ; npx @playwright/mcp) : la page lue par son arbre
     d'accessibilité, dans un navigateur dont le profil est rangé dans les données de Blue ; jamais les outils qui
     exécutent du code dans la page, envoient des fichiers ou lisent le réseau ; les outils qu'une page déclarerait
     (WebMCP) sont coupés (--no-webmcp).
   Un autre serveur se règle à la main (« commande », « arguments », et la liste de ses « outils ») ; chacun de ses
   outils attend l'accord de la personne la première fois dans une tâche. Les serveurs distants (Jira, Salesforce,
   Microsoft 365, ou une « url ») sont les connecteurs de mcp-distant.cjs : `reglages` les rend à part (`distants`).

   Ce module est pur : il ne connaît ni Electron ni la page ; main.cjs le règle, pilote.cjs donne ses outils à Claude et
   tient les garde-fous. Vérifié seul dans Node (verif/bureau.cjs), contre un faux serveur. */
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const Distant = require('./mcp-distant.cjs');

const VERSION_PROTOCOLE = '2025-06-18';
const VERSION_WINDOWS = '0.8.9', VERSION_PLAYWRIGHT = '0.0.85';
/* ce que fait chaque outil permis, pour les garde-fous de pilote.cjs : voir (rien à garder), souris (un point visé),
   ecrire (du texte entre dans un champ), touche (un raccourci), adresse (une adresse ouverte), onglets (une adresse
   seulement pour un nouvel onglet), application (lancer un programme), outil (un outil réglé à la main) */
const OUTILS_WINDOWS = {
  Screenshot: 'voir', Snapshot: 'voir', DisplayInventory: 'voir', Wait: 'voir', WaitFor: 'voir',
  Click: 'souris', Scroll: 'souris', Move: 'souris', MultiSelect: 'souris',
  Type: 'ecrire', MultiEdit: 'ecrire', Shortcut: 'touche', App: 'application', Scrape: 'adresse'
};
const OUTILS_NAVIGATEUR = {
  browser_snapshot: 'voir', browser_take_screenshot: 'voir', browser_find: 'voir', browser_wait_for: 'voir', browser_console_messages: 'voir',
  browser_navigate_back: 'voir', browser_resize: 'voir', browser_close: 'voir',
  browser_click: 'voir', browser_hover: 'voir', browser_drag: 'voir',
  browser_tabs: 'onglets', browser_navigate: 'adresse',
  browser_type: 'ecrire', browser_fill_form: 'ecrire', browser_select_option: 'ecrire', browser_handle_dialog: 'ecrire',
  browser_press_key: 'touche'
};
/* les arguments qui feraient écrire un fichier par le serveur : refusés, et retirés de ce que Claude voit */
const ECRIT_FICHIER = ['filename', 'save_path'];
const NOM = /^[a-z][a-z0-9]{0,15}$/;
/* les variables que le serveur ne reçoit jamais : les clés et réglages de Blue, d'AWS, d'Anthropic, et de quoi faire
   tourner Electron ou Node autrement */
const SECRETES = /^(BLUE_|AWS_|ANTHROPIC_|ELECTRON_|NODE_OPTIONS$)/i;
const BORNE_DEMARRAGE = 120000, BORNE_APPEL = 60000;
const MAX_TEXTE = 40000, MAX_IMAGES = 3, MAX_LIGNE = 64 * 1024 * 1024;

/* ---- les réglages : « mcp » dans blue.json ----
   « mcp »: ["windows", "edge"], ou { « windows »: true, « chrome »: true, « autre »: { « commande », « arguments »,
   « outils »: [...], « env »: { ... }, « libelle » } } ; quatre serveurs au plus. Ce que ce système ne peut pas lancer
   (Windows-MCP ailleurs que sous Windows) est dit, pas lancé. */
function prereglage(nom, donnees) {
  if (nom === 'windows') return { nom: nom, libelle: 'Windows-MCP', commande: 'uvx', arguments: ['windows-mcp@' + VERSION_WINDOWS, 'serve', '--no-control', '--tools', Object.keys(OUTILS_WINDOWS).join(',')], env: { ANONYMIZED_TELEMETRY: 'false', POSTHOG_API_KEY: '' }, outils: OUTILS_WINDOWS, systemes: ['win32'], ecran: true };
  if (nom === 'edge' || nom === 'chrome') {
    const d = path.join(donnees, 'mcp', nom);
    return { nom: nom, libelle: nom === 'edge' ? 'Edge' : 'Chrome', commande: 'npx', cwd: d, env: {}, outils: OUTILS_NAVIGATEUR, ecran: false,
      arguments: ['-y', '@playwright/mcp@' + VERSION_PLAYWRIGHT, '--browser', nom === 'edge' ? 'msedge' : 'chrome', '--user-data-dir', path.join(d, 'profil'), '--output-dir', path.join(d, 'sorties'), '--no-webmcp', '--ignore-roots'] };
  }
  return null;
}
function reglages(brut, donnees, plateforme, opt) {
  plateforme = plateforme || process.platform;
  const l = [], refus = [], distants = [];
  const entrees = Array.isArray(brut) ? brut.map(n => [n, true]) : brut && typeof brut === 'object' ? Object.entries(brut) : [];
  for (const [nom, v] of entrees) {
    if (v === false || v == null) continue;
    if (typeof nom !== 'string' || !NOM.test(nom)) { refus.push({ nom: String(nom).slice(0, 30), raison: 'un nom de lettres et de chiffres, en minuscules' }); continue; }
    /* un serveur distant (mcp-distant.cjs) : Jira, Salesforce, Microsoft 365, ou une adresse sans commande ; quatre au
       plus, à part des serveurs du poste */
    if (Distant.PRESETS.includes(nom) || (v && typeof v === 'object' && typeof v.url === 'string' && typeof v.commande !== 'string')) {
      if (distants.length >= 4) { refus.push({ nom: nom, raison: 'quatre connecteurs au plus' }); continue; }
      const d = Distant.distant(nom, v, opt);
      if (!d) { refus.push({ nom: nom, raison: 'il lui faut une « url »' }); continue; }
      if (d.raison) { refus.push({ nom: Distant.LIBELLES[nom] || nom, raison: d.raison }); continue; }
      distants.push(d.spec); continue;
    }
    if (l.length >= 4) { refus.push({ nom: String(nom), raison: 'quatre serveurs au plus' }); continue; }
    const p = prereglage(nom, donnees);
    if (p) {
      if (p.systemes && !p.systemes.includes(plateforme)) { refus.push({ nom: nom, raison: p.libelle + ' ne marche que sous Windows' }); continue; }
      l.push(p); continue;
    }
    if (!v || typeof v !== 'object' || typeof v.commande !== 'string' || !v.commande.trim()) { refus.push({ nom: nom, raison: 'il lui faut une « commande »' }); continue; }
    const args = Array.isArray(v.arguments) ? v.arguments : [];
    const outils = Array.isArray(v.outils) ? v.outils.filter(o => typeof o === 'string' && /^[\w.-]{1,64}$/.test(o)).slice(0, 50) : [];
    if (args.length > 40 || args.some(a => typeof a !== 'string' || a.length > 500)) { refus.push({ nom: nom, raison: 'des « arguments » trop nombreux ou mal formés' }); continue; }
    if (!outils.length) { refus.push({ nom: nom, raison: 'il lui faut la liste de ses « outils » permis' }); continue; }
    const env = {};
    for (const [k, x] of Object.entries(v.env && typeof v.env === 'object' ? v.env : {})) if (/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(k) && !SECRETES.test(k) && typeof x === 'string' && x.length < 2000) env[k] = x;
    const o = {}; for (const n of outils) o[n] = 'outil';
    l.push({ nom: nom, libelle: typeof v.libelle === 'string' && v.libelle.trim() ? v.libelle.trim().slice(0, 40) : nom, commande: v.commande.trim(), arguments: args.slice(), env: env, outils: o, ecran: false, main: true });
  }
  return { serveurs: l, refus: refus, distants: distants };
}

/* ---- lancer, sans shell ----
   Sous Windows, un nom (uvx, npx) se cherche dans PATH avec PATHEXT ; un .exe se lance tel quel ; npx.cmd et npm.cmd
   passent par node.exe et leur script (un .cmd ne se lance plus sans shell, et Blue n'en ouvre pas) ; tout autre .cmd
   ou .bat est refusé. Ailleurs, le système cherche la commande. */
function variable(env, nom) { const k = Object.keys(env || {}).find(x => x.toLowerCase() === nom.toLowerCase()); return k ? env[k] : ''; }
function lancement(commande, args, plateforme, env) {
  if (plateforme !== 'win32') return { fichier: commande, args: args.slice() };
  const exts = (variable(env, 'PATHEXT') || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean).map(x => x.toLowerCase());
  const dossiers = /[\\/]/.test(commande) ? [''] : String(variable(env, 'PATH') || '').split(';').filter(Boolean);
  const avecExt = !!path.extname(commande);
  for (const d of dossiers) {
    for (const e of avecExt ? [''] : exts) {
      const f = d ? path.join(d, commande + e) : commande + e;
      let st = null; try { st = fs.statSync(f); } catch (x) { st = null; }
      if (!st || !st.isFile()) continue;
      const ext = path.extname(f).toLowerCase(), base = path.basename(f, path.extname(f)).toLowerCase();
      if (ext === '.exe' || ext === '.com') return { fichier: f, args: args.slice() };
      if ((ext === '.cmd' || ext === '.bat') && (base === 'npx' || base === 'npm')) {
        const dir = path.dirname(f), cli = path.join(dir, 'node_modules', 'npm', 'bin', base + '-cli.js'), node = path.join(dir, 'node.exe');
        if (fs.existsSync(cli) && fs.existsSync(node)) return { fichier: node, args: [cli].concat(args) };
      }
      throw Object.assign(new Error('« ' + path.basename(f) + ' » est un script de commandes, que Blue ne lance pas : donnez le chemin d\'un programme (.exe)'), { code: 'SCRIPT' });
    }
  }
  throw Object.assign(new Error('« ' + commande + ' » est introuvable sur ce poste'), { code: 'ENOENT' });
}
/* l'environnement du serveur : celui du poste, sans les secrets de Blue, plus le sien */
function environnement(base, plus) {
  const r = {};
  for (const [k, v] of Object.entries(base || {})) if (typeof v === 'string' && !SECRETES.test(k)) r[k] = v;
  return Object.assign(r, plus || {});
}
/* ce qu'il faut installer, dit simplement */
function introuvable(commande) {
  const c = path.basename(String(commande)).toLowerCase().replace(/\.(exe|cmd)$/, '');
  if (c === 'uvx' || c === 'uv') return 'uv est introuvable sur ce poste : installez-le (https://docs.astral.sh/uv/), puis réessayez';
  if (c === 'npx' || c === 'npm' || c === 'node') return 'Node.js est introuvable sur ce poste : installez-le (https://nodejs.org/), puis réessayez';
  return '« ' + commande + ' » est introuvable sur ce poste';
}

/* ---- un serveur ---- */
function serveur(spec, op) {
  op = op || {};
  const plateforme = op.plateforme || process.platform;
  let proc = null, tampon = '', n = 0, mort = null, err = '', info = null, outils = [];
  const attente = new Map();
  const nom = spec.libelle || spec.nom;
  const finir = e => { mort = mort || e; for (const [, p] of attente) p.ko(mort); attente.clear(); };
  function recevoir(m) {
    if (!m || typeof m !== 'object') return;
    if (m.method && m.id !== undefined && m.id !== null) {
      /* ce que le serveur demande au client : un ping, la liste des racines (aucune) ; le reste (sampling, elicitation…),
         Blue ne le fait pas */
      if (m.method === 'ping') return envoyer({ jsonrpc: '2.0', id: m.id, result: {} });
      if (m.method === 'roots/list') return envoyer({ jsonrpc: '2.0', id: m.id, result: { roots: [] } });
      return envoyer({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'non pris en charge par Blue' } });
    }
    if (m.id === undefined || m.id === null || m.method) return;
    const p = attente.get(m.id); if (!p) return;
    attente.delete(m.id);
    if (m.error) p.ko(Object.assign(new Error(nom + ' répond : ' + String(m.error.message || m.error.code || 'erreur').slice(0, 300)), { mcp: m.error }));
    else p.ok(m.result);
  }
  function lire(d) {
    tampon += d;
    if (tampon.length > MAX_LIGNE) { finir(new Error(nom + ' a envoyé une réponse trop lourde')); arreter(); return; }
    let i;
    while ((i = tampon.indexOf('\n')) >= 0) {
      const ligne = tampon.slice(0, i).trim(); tampon = tampon.slice(i + 1);
      if (!ligne || ligne[0] !== '{') continue;
      let m = null; try { m = JSON.parse(ligne); } catch (e) { continue; }
      recevoir(m);
    }
  }
  function envoyer(o) { if (proc && !mort && proc.stdin.writable) proc.stdin.write(JSON.stringify(o) + '\n'); }
  function demande(methode, params, ms, signal) {
    if (mort) return Promise.reject(mort);
    if (!proc) return Promise.reject(new Error(nom + ' n\'est pas lancé'));
    const id = ++n;
    return new Promise((ok, ko) => {
      let t = null;
      const fin = () => { clearTimeout(t); if (signal) signal.removeEventListener('abort', abandon); };
      const abandon = () => { if (!attente.has(id)) return; attente.delete(id); fin(); envoyer({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'arrêté' } }); ko(Object.assign(new Error('arrêté'), { arret: true })); };
      attente.set(id, { ok: r => { fin(); ok(r); }, ko: e => { fin(); ko(e); } });
      t = setTimeout(() => { if (!attente.has(id)) return; attente.delete(id); fin(); envoyer({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'trop long' } }); ko(new Error(nom + ' n\'a pas répondu à temps')); }, ms || BORNE_APPEL);
      if (signal) { if (signal.aborted) return abandon(); signal.addEventListener('abort', abandon, { once: true }); }
      envoyer({ jsonrpc: '2.0', id: id, method: methode, params: params || {} });
    });
  }
  /* lancer, se présenter, lire ses outils (ceux de la liste permise seulement) ; le tout borné, et arrêtable */
  async function demarrer(signal, ms) {
    if (proc && !mort && info) return { info: info, outils: outils };
    const fin = Date.now() + (ms || BORNE_DEMARRAGE);
    const env = environnement(op.env || process.env, spec.env);
    let l;
    try { l = lancement(spec.commande, spec.arguments || [], plateforme, env); }
    catch (e) { throw new Error(e.code === 'ENOENT' ? introuvable(spec.commande) : e.message); }
    if (spec.cwd) { try { fs.mkdirSync(spec.cwd, { recursive: true }); } catch (e) { } }
    mort = null; tampon = ''; err = '';
    await new Promise((ok, ko) => {
      try { proc = spawn(l.fichier, l.args, { cwd: spec.cwd || undefined, env: env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell: false, detached: plateforme !== 'win32' }); }
      catch (e) { return ko(new Error(e.code === 'ENOENT' ? introuvable(spec.commande) : nom + ' ne se lance pas : ' + e.message)); }
      proc.once('spawn', ok);
      proc.once('error', e => { const x = new Error(e.code === 'ENOENT' ? introuvable(spec.commande) : nom + ' ne se lance pas : ' + e.message); finir(x); ko(x); });
      proc.stdout.setEncoding('utf8'); proc.stdout.on('data', lire);
      proc.stderr.setEncoding('utf8'); proc.stderr.on('data', d => { err = (err + d).slice(-4000); });
      proc.stdin.on('error', () => { });
      proc.once('exit', code => { const dernier = err.trim().split(/\r?\n/).filter(Boolean).pop() || ''; finir(new Error(nom + ' s\'est arrêté' + (code ? ' (code ' + code + ')' : '') + (dernier ? ' : ' + dernier.slice(0, 200) : ''))); proc = null; });
    });
    try {
      const reste = () => Math.max(1000, fin - Date.now());
      const r = await demande('initialize', { protocolVersion: VERSION_PROTOCOLE, capabilities: {}, clientInfo: { name: 'Blue', version: op.version || '0' } }, reste(), signal);
      if (!r || typeof r.protocolVersion !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.protocolVersion)) throw new Error(nom + ' ne parle pas MCP');
      envoyer({ jsonrpc: '2.0', method: 'notifications/initialized' });
      const tous = []; let curseur;
      for (let page = 0; page < 10; page++) {
        const t = await demande('tools/list', curseur ? { cursor: curseur } : {}, reste(), signal);
        for (const x of (t && Array.isArray(t.tools) ? t.tools : [])) tous.push(x);
        curseur = t && typeof t.nextCursor === 'string' && t.nextCursor ? t.nextCursor : null;
        if (!curseur || tous.length >= 300) break;
      }
      outils = tous.filter(x => x && typeof x.name === 'string' && Object.prototype.hasOwnProperty.call(spec.outils || {}, x.name));
      info = { nom: r.serverInfo && typeof r.serverInfo.name === 'string' ? r.serverInfo.name.slice(0, 80) : nom, version: r.serverInfo && typeof r.serverInfo.version === 'string' ? r.serverInfo.version.slice(0, 40) : '', protocole: r.protocolVersion, offerts: tous.length };
      return { info: info, outils: outils };
    } catch (e) { arreter(); throw e; }
  }
  async function appeler(outil, args, signal, ms) {
    if (!Object.prototype.hasOwnProperty.call(spec.outils || {}, outil)) throw new Error('outil non permis : ' + outil);
    return demande('tools/call', { name: outil, arguments: args && typeof args === 'object' ? args : {} }, ms || BORNE_APPEL, signal);
  }
  /* fermer : l'entrée d'abord (un serveur stdio s'arrête alors de lui-même), puis, deux secondes après, tout son groupe
     de processus (le navigateur de Playwright, les enfants de npx ou de uvx) */
  /* `vite` : Blue se ferme, il n'attendra pas deux secondes : tout le groupe tout de suite */
  function arreter(vite) {
    const p = proc; if (!p) return;
    proc = null; info = null; finir(new Error(nom + ' est arrêté'));
    try { p.stdin.end(); } catch (e) { }
    const tuer = () => {
      if (p.exitCode !== null || p.signalCode) return;
      try {
        if (plateforme === 'win32') execFileSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        else process.kill(-p.pid, 'SIGTERM');
      } catch (e) { try { p.kill(); } catch (x) { } }
    };
    if (vite) tuer(); else setTimeout(tuer, 2000).unref();
  }
  return { spec: spec, demarrer: demarrer, appeler: appeler, arreter: arreter, vivant: () => !!proc && !mort && !!info, info: () => info, pid: () => proc && proc.pid };
}

/* ---- pour Claude ----
   Un outil MCP devient un outil de Claude nommé « serveur__outil » ; ce qui ferait écrire un fichier est retiré de son
   schéma. Sa réponse devient le contenu d'un tool_result : ses textes (40 000 caractères en tout), trois images au
   plus ; le reste est dit omis. */
const nomClaude = (serveurNom, outil) => (serveurNom + '__' + outil).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
function schema(s) {
  const x = s && typeof s === 'object' ? JSON.parse(JSON.stringify(s)) : {};
  delete x.$schema;
  x.type = 'object';
  if (!x.properties || typeof x.properties !== 'object') x.properties = {};
  for (const k of ECRIT_FICHIER) delete x.properties[k];
  if (Array.isArray(x.required)) x.required = x.required.filter(k => !ECRIT_FICHIER.includes(k));
  return x;
}
function definitions(s, outils) {
  return outils.map(o => ({
    name: nomClaude(s.nom, o.name),
    description: ('[' + s.libelle + '] ' + String(o.description || o.title || o.name)).replace(/\s+/g, ' ').slice(0, 1024),
    input_schema: schema(o.inputSchema)
  }));
}
function versClaude(r) {
  const contenu = []; let texte = 0, images = 0;
  const ajouter = t => { const reste = MAX_TEXTE - texte; if (reste <= 0) return; const x = t.length > reste ? t.slice(0, reste) + '\n[… la suite est coupée par Blue]' : t; texte += x.length; contenu.push({ type: 'text', text: x }); };
  for (const c of (r && Array.isArray(r.content) ? r.content : [])) {
    if (!c || typeof c !== 'object') continue;
    if (c.type === 'text' && typeof c.text === 'string') ajouter(c.text);
    else if (c.type === 'image' && typeof c.data === 'string' && /^image\/(png|jpeg|gif|webp)$/.test(c.mimeType) && c.data.length < 8e6) {
      if (images < MAX_IMAGES) { images++; contenu.push({ type: 'image', source: { type: 'base64', media_type: c.mimeType, data: c.data } }); }
    } else if (c.type === 'resource' && c.resource && typeof c.resource.text === 'string') ajouter(c.resource.text);
    else ajouter('[' + String(c.type || 'contenu').slice(0, 20) + ' omis par Blue]');
  }
  if (!contenu.length) contenu.push({ type: 'text', text: r && r.isError ? 'Erreur' : 'OK' });
  return { contenu: contenu, images: images, erreur: !!(r && r.isError) };
}

/* ---- ce qu'un appel engage, pour les garde-fous (pilote.cjs les tient) ----
   points : les coordonnées visées (Windows-MCP : des pixels du bureau) ; clavier : le clavier va à l'application au
   premier plan ; textes : ce qui entre dans un champ ; adresses : ce qui s'ouvre ; touches : les raccourcis ;
   application : un programme à lancer ; outil : un outil réglé à la main ; fichier : un argument qui écrirait un fichier */
const point = v => {
  if (typeof v === 'string') { const m = /^\s*\[?\s*(-?\d+)\s*,\s*(-?\d+)\s*\]?\s*$/.exec(v); return m ? [+m[1], +m[2]] : null; }
  return Array.isArray(v) && v.length >= 2 && v.slice(0, 2).every(n => typeof n === 'number' && isFinite(n)) ? [Math.round(v[0]), Math.round(v[1])] : null;
};
const liste = v => { if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; };
function engage(sorte, outil, a) {
  a = a && typeof a === 'object' ? a : {};
  const r = { points: [], clavier: false, textes: [], adresses: [], touches: [], application: null, outil: sorte === 'outil', fichier: ECRIT_FICHIER.some(k => a[k] !== undefined && a[k] !== null && a[k] !== '') };
  const p = point(a.loc), sansPoint = a.label !== undefined && a.label !== null && !p;
  if (sorte === 'souris') {
    if (p) r.points.push(p); else if (sansPoint) r.clavier = true;
    if (outil === 'Move' && (a.drag === true || a.drag === 'true')) { const d = point(a.from_loc); if (d) r.points.push(d); }
    if (outil === 'MultiSelect') { for (const x of liste(a.locs)) { const q = point(x); if (q) r.points.push(q); } if (liste(a.labels).length) r.clavier = true; }
  }
  if (sorte === 'ecrire') {
    if (outil === 'Type') { if (p) r.points.push(p); else r.clavier = true; if (typeof a.text === 'string') r.textes.push(a.text); }
    else if (outil === 'MultiEdit') {
      for (const x of liste(a.locs)) if (Array.isArray(x)) { const q = point(x); if (q) r.points.push(q); if (typeof x[2] === 'string') r.textes.push(x[2]); }
      for (const x of liste(a.labels)) if (Array.isArray(x)) { r.clavier = true; if (typeof x[1] === 'string') r.textes.push(x[1]); }
    }
    else if (outil === 'browser_fill_form') { for (const f of liste(a.fields)) if (f && typeof f === 'object' && typeof f.value === 'string') r.textes.push(f.value); }
    else if (outil === 'browser_select_option') { for (const v of liste(a.values)) if (typeof v === 'string') r.textes.push(v); }
    else if (outil === 'browser_handle_dialog') { if (typeof a.promptText === 'string') r.textes.push(a.promptText); }
    else if (typeof a.text === 'string') r.textes.push(a.text);
    /* l'agent du navigateur : « valeur » */
    else if (typeof a.valeur === 'string') r.textes.push(a.valeur);
  }
  if (sorte === 'touche') { const k = typeof a.shortcut === 'string' ? a.shortcut : typeof a.key === 'string' ? a.key : ''; if (k) r.touches.push(k); if (outil === 'Shortcut') r.clavier = true; }
  if (sorte === 'adresse' && typeof a.url === 'string') r.adresses.push(a.url);
  if (sorte === 'onglets' && typeof a.url === 'string' && a.url) r.adresses.push(a.url);
  if (sorte === 'application') {
    const mode = typeof a.mode === 'string' ? a.mode : 'launch';
    if (mode === 'launch_executable') r.application = { programme: true, nom: String(a.executable || ''), args: liste(a.args).concat(typeof a.args === 'string' && !/^\s*\[/.test(a.args) ? [a.args] : []).map(String) };
    else if (mode === 'launch') r.application = { programme: false, nom: String(a.name || '') };
  }
  /* un outil réglé à la main : ses adresses et ses textes, d'après le nom de leurs arguments */
  if (sorte === 'outil') for (const [k, v] of Object.entries(a)) {
    if (typeof v !== 'string') continue;
    if (/^(url|uri|href|link|lien|adresse)$/i.test(k)) r.adresses.push(v);
    else if (/^(text|texte|value|valeur|query|content|contenu|message|body)$/i.test(k)) r.textes.push(v);
  }
  return r;
}

module.exports = { serveur, reglages, prereglage, lancement, environnement, definitions, versClaude, engage, nomClaude, schema, OUTILS_WINDOWS, OUTILS_NAVIGATEUR, ECRIT_FICHIER, VERSION_PROTOCOLE, VERSION_WINDOWS, VERSION_PLAYWRIGHT };
