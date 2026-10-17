/* Le serveur de démonstration de Blue, sans dépendance.

   node serveur.js [port]   (8094 par défaut), puis http://localhost:8094/demo/

   Il sert les fichiers du projet et, s'il trouve une clé, relaie les questions
   de Blue vers un service d'IA (Mistral) : la clé reste ici, jamais dans la
   page. Elle se lit dans la variable BLUE_IA_CLE, ou dans le fichier
   ~/.blue/ia.cle (hors du dépôt : ne jamais mettre une clé dans ce dossier).
   Sans clé, /__blue/etat dit « ia: false » et Blue répond sans IA.

   Les protections sont celles du relais de BIASA, où Blue est né : origine
   locale seulement, 48 Ko au plus, messages « system » et « user » seulement,
   modèles, température et longueur fixés ici et non par la page ; un modèle
   que la clé n'ouvre pas (quota à 0) est écarté et le suivant essayé. */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const RACINE = __dirname;
const port = +process.argv[2] || 8094;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };

function cleIA() {
  const e = String(process.env.BLUE_IA_CLE || '').trim();
  if (e) return e;
  try { return fs.readFileSync(path.join(os.homedir(), '.blue', 'ia.cle'), 'utf8').trim(); } catch (x) { return ''; }
}
const MODELES = ['mistral-small-latest', 'ministral-14b-latest', 'ministral-8b-latest'];
const fermes = new Set();

const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
const origineLocale = req => { const o = req.headers.origin; return !o || o === 'http://localhost:' + port || o === 'http://127.0.0.1:' + port; };
function lireCorps(req, fini) { const b = []; let n = 0; req.on('data', c => { n += c.length; if (n > 48 * 1024) { req.destroy(); fini(null); } else b.push(c); }); req.on('end', () => fini(Buffer.concat(b).toString('utf8'))); }

function relais(texte, fini) {
  let rendu = false; const rendre = (c, o) => { if (!rendu) { rendu = true; fini(c, o); } };
  if (texte === null) return rendre(400, { erreur: 'demande trop longue' });
  let d; try { d = JSON.parse(texte); } catch (e) { return rendre(400, { erreur: 'json invalide' }); }
  const cle = cleIA(); if (!cle) return rendre(503, { erreur: 'aucune clé' });
  const msgs = (Array.isArray(d && d.messages) ? d.messages : []).filter(m => m && (m.role === 'system' || m.role === 'user') && typeof m.content === 'string').slice(0, 6).map(m => ({ role: m.role, content: m.content }));
  if (!msgs.length) return rendre(400, { erreur: 'aucun message' });
  if (fermes.size >= MODELES.length) fermes.clear();
  const liste = MODELES.filter(m => !fermes.has(m));
  const essayer = i => {
    const modele = liste[i], demande = { model: modele, temperature: 0.1, max_tokens: 900, messages: msgs };
    if (d.json) demande.response_format = { type: 'json_object' };
    const corps = JSON.stringify(demande);
    const rq = https.request({ hostname: 'api.mistral.ai', path: '/v1/chat/completions', method: 'POST', timeout: 30000, headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cle, 'Content-Length': Buffer.byteLength(corps) } }, rp => {
      const b = []; rp.on('data', c => b.push(c));
      rp.on('end', () => {
        let o = null; try { o = JSON.parse(Buffer.concat(b).toString('utf8')); } catch (e) { }
        const s = rp.statusCode;
        if (s === 200 && o && o.choices && o.choices[0] && o.choices[0].message) return rendre(200, { ok: true, texte: String(o.choices[0].message.content || ''), modele: modele });
        if (s === 401 || s === 403) return rendre(401, { erreur: 'clé refusée' });
        if (s === 429) { if (String(rp.headers['x-ratelimit-limit-req-minute']) === '0') fermes.add(modele); return i + 1 < liste.length ? essayer(i + 1) : rendre(429, { erreur: 'quota atteint' }); }
        rendre(502, { erreur: 'réponse illisible (' + s + ')' });
      });
    });
    rq.on('timeout', () => rq.destroy(new Error('délai dépassé')));
    rq.on('error', e => rendre(502, { erreur: 'service injoignable : ' + (e.code || e.message) }));
    rq.end(corps);
  };
  essayer(0);
}

http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch (e) { return json(res, 400, { erreur: 'adresse illisible' }); }
  if (p === '/__blue/etat') return json(res, 200, { app: 'Blue', ia: !!cleIA() });
  if (p === '/__blue/ia') {
    if (req.method !== 'POST') return json(res, 405, { erreur: 'méthode refusée' });
    if (!origineLocale(req)) return json(res, 403, { erreur: 'origine refusée' });
    return lireCorps(req, t => relais(t, (c, o) => json(res, c, o)));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { erreur: 'méthode refusée' });
  if (p === '/') { res.writeHead(302, { Location: '/demo/' }); return res.end(); }
  let f = path.join(RACINE, path.normalize(p));
  if (!f.startsWith(RACINE) || /[\\/]\./.test(path.relative(RACINE, f))) return json(res, 403, { erreur: 'chemin refusé' });
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  fs.readFile(f, (err, buf) => {
    if (err) return json(res, 404, { erreur: 'introuvable : ' + p });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}).listen(port, '127.0.0.1', () => console.log('Blue · http://localhost:' + port + '/demo/' + (cleIA() ? ' · IA : clé trouvée' : ' · IA : aucune clé')));
