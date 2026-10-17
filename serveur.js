/* Le serveur de Blue, sans dépendance : la démonstration et le relais d'IA.

   node serveur.js [port]   (8094 par défaut), puis http://localhost:8094/demo/

   Il sert les fichiers du projet et, s'il trouve une clé, relaie les questions
   de Blue vers un service d'IA : la clé reste ici, jamais dans la page. Elle
   se lit dans la variable BLUE_IA_CLE, ou dans le fichier ~/.blue/ia.cle (hors
   du dépôt : ne jamais mettre une clé dans ce dossier). Sans clé,
   /__blue/etat dit « ia: false » et Blue répond sans IA.

   Posé à côté de n'importe quelle application, il se règle par l'environnement :
   - BLUE_HOTE : l'adresse d'écoute (127.0.0.1 par défaut, le poste seul) ;
   - BLUE_ORIGINES : les origines des applications qui ont droit au relais,
     séparées par des virgules (« https://wazuh.exemple,https://outil.exemple ») ;
     elles reçoivent les en-têtes CORS ; l'origine locale du serveur l'a toujours ;
   - BLUE_IA_URL : le service, au format « chat completions » (Mistral par
     défaut ; tout service compatible, en https, ou en http sur le poste) ;
   - BLUE_IA_MODELES : les modèles à essayer dans l'ordre, séparés par des virgules.

   Les protections : seules les origines permises (une demande sans origine,
   celle d'un programme et non d'une page, seulement depuis le poste), 48 Ko
   au plus, messages « system » et « user » seulement, modèles, température et
   longueur fixés ici et non par la page. Un modèle que la clé n'ouvre pas
   (quota à 0), saturé ou en panne est écarté et le suivant essayé ; une page
   qui part (« Arrêter », « Nouvelle discussion ») interrompt l'appel. */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const RACINE = __dirname;
const port = +process.argv[2] || 8094;
const HOTE = process.env.BLUE_HOTE || '127.0.0.1';
const liste = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
const ORIGINES = new Set(['http://localhost:' + port, 'http://127.0.0.1:' + port].concat(liste(process.env.BLUE_ORIGINES).map(o => o.replace(/\/+$/, ''))));
const SERVICE = new URL(process.env.BLUE_IA_URL || 'https://api.mistral.ai/v1/chat/completions');
const MODELES = liste(process.env.BLUE_IA_MODELES).length ? liste(process.env.BLUE_IA_MODELES) : ['mistral-small-latest', 'ministral-14b-latest', 'ministral-8b-latest'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };
if (SERVICE.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(SERVICE.hostname)) throw new Error('BLUE_IA_URL : https obligatoire hors du poste (' + SERVICE.href + ')');

function cleIA() {
  const e = String(process.env.BLUE_IA_CLE || '').trim();
  if (e) return e;
  try { return fs.readFileSync(path.join(os.homedir(), '.blue', 'ia.cle'), 'utf8').trim(); } catch (x) { return ''; }
}
const fermes = new Set();

/* les en-têtes CORS, pour une origine permise qui n'est pas celle du serveur */
const cors = req => { const o = req.headers.origin; return o && ORIGINES.has(o) ? { 'Access-Control-Allow-Origin': o, 'Vary': 'Origin' } : {}; };
const json = (req, res, code, o) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, cors(req))); res.end(JSON.stringify(o)); };
const local = req => /^(127\.|::1$|::ffff:127\.)/.test(req.socket.remoteAddress || '');
const permise = req => { const o = req.headers.origin; return o ? ORIGINES.has(o) : local(req); };
/* au-delà de 48 Ko, le reste est lu sans être gardé, puis la demande est refusée (413) */
function lireCorps(req, fini) { const b = []; let n = 0; req.on('data', c => { n += c.length; if (n <= 48 * 1024) b.push(c); }); req.on('end', () => fini(n > 48 * 1024 ? null : Buffer.concat(b).toString('utf8'))); }

function relais(texte, fini, abandon) {
  let rendu = false, appel = null; const rendre = (c, o) => { if (!rendu) { rendu = true; fini(c, o); } };
  abandon(() => { rendu = true; if (appel) appel.destroy(); });
  if (texte === null) return rendre(413, { erreur: 'demande trop longue' });
  let d; try { d = JSON.parse(texte); } catch (e) { return rendre(400, { erreur: 'json invalide' }); }
  const cle = cleIA(); if (!cle) return rendre(503, { erreur: 'aucune clé' });
  const msgs = (Array.isArray(d && d.messages) ? d.messages : []).filter(m => m && (m.role === 'system' || m.role === 'user') && typeof m.content === 'string').slice(0, 6).map(m => ({ role: m.role, content: m.content }));
  if (!msgs.length) return rendre(400, { erreur: 'aucun message' });
  if (fermes.size >= MODELES.length) fermes.clear();
  const essais = MODELES.filter(m => !fermes.has(m));
  const essayer = i => {
    if (rendu) return;
    const modele = essais[i], demande = { model: modele, temperature: 0.1, max_tokens: 900, messages: msgs };
    if (d.json) demande.response_format = { type: 'json_object' };
    const corps = JSON.stringify(demande), suivant = (c, o) => i + 1 < essais.length ? essayer(i + 1) : rendre(c, o);
    appel = (SERVICE.protocol === 'https:' ? https : http).request(SERVICE, { method: 'POST', timeout: 30000, headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cle, 'Content-Length': Buffer.byteLength(corps) } }, rp => {
      const b = []; rp.on('data', c => b.push(c));
      rp.on('end', () => {
        let o = null; try { o = JSON.parse(Buffer.concat(b).toString('utf8')); } catch (e) { }
        const s = rp.statusCode;
        if (s === 200 && o && o.choices && o.choices[0] && o.choices[0].message) return rendre(200, { ok: true, texte: String(o.choices[0].message.content || ''), modele: modele });
        if (s === 401 || s === 403) return rendre(401, { erreur: 'clé refusée' });
        if (s === 429) { if (String(rp.headers['x-ratelimit-limit-req-minute']) === '0') fermes.add(modele); return suivant(429, { erreur: 'quota atteint' }); }
        if (s >= 500) return suivant(502, { erreur: 'service en panne (' + s + ')' });
        rendre(502, { erreur: 'réponse illisible (' + s + ')' });
      });
    });
    appel.on('timeout', () => appel.destroy(new Error('délai dépassé')));
    appel.on('error', e => { if (!rendu) suivant(502, { erreur: 'service injoignable : ' + (e.code || e.message) }); });
    appel.end(corps);
  };
  essayer(0);
}

http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch (e) { return json(req, res, 400, { erreur: 'adresse illisible' }); }
  if (p.startsWith('/__blue/')) {
    /* l'état ne dit que la présence d'une clé : il répond à tous ; le relais, aux origines permises */
    if (p === '/__blue/etat' && req.method === 'GET') return json(req, res, 200, { app: 'Blue', ia: !!cleIA() });
    if (!permise(req)) return json(req, res, 403, { erreur: 'origine refusée' });
    if (req.method === 'OPTIONS') { res.writeHead(204, Object.assign({ 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' }, cors(req))); return res.end(); }
    if (p === '/__blue/ia') {
      if (req.method !== 'POST') return json(req, res, 405, { erreur: 'méthode refusée' });
      return lireCorps(req, t => relais(t, (c, o) => json(req, res, c, o), stop => res.on('close', () => { if (!res.writableEnded) stop(); })));
    }
    return json(req, res, 404, { erreur: 'introuvable : ' + p });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(req, res, 405, { erreur: 'méthode refusée' });
  if (p === '/') { res.writeHead(302, { Location: '/demo/' }); return res.end(); }
  let f = path.join(RACINE, path.normalize(p));
  if (!f.startsWith(RACINE) || /[\\/]\./.test(path.relative(RACINE, f))) return json(req, res, 403, { erreur: 'chemin refusé' });
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  fs.readFile(f, (err, buf) => {
    if (err) return json(req, res, 404, { erreur: 'introuvable : ' + p });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}).listen(port, HOTE, () => console.log('Blue · http://localhost:' + port + '/demo/' + (cleIA() ? ' · IA : clé trouvée (' + SERVICE.host + ')' : ' · IA : aucune clé') + (ORIGINES.size > 2 ? ' · origines : ' + [...ORIGINES].slice(2).join(', ') : '')));
