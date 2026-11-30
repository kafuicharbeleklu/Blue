/* Le serveur de Blue, sans dépendance : la démonstration et le relais d'IA.

   node serveur.js [port]   (8094 par défaut), puis http://localhost:8094/demo/

   Il sert les fichiers du projet et, s'il trouve une clé, relaie les questions
   de Blue vers un service d'IA : la clé reste ici, jamais dans la page. Elle
   se lit dans la variable BLUE_IA_CLE, ou dans le fichier ~/.blue/ia.cle (hors
   du dépôt : ne jamais mettre une clé dans ce dossier). Un service sur le poste
   (Ollama : BLUE_IA_URL=http://127.0.0.1:11434/v1/chat/completions et
   BLUE_IA_MODELES=llama3.2) n'a pas besoin de clé. Sans clé ni service du
   poste, /__blue/etat dit « ia: false » et Blue répond sans IA.

   Posé à côté de n'importe quelle application, il se règle par l'environnement :
   - BLUE_HOTE : l'adresse d'écoute (127.0.0.1 par défaut, le poste seul) ;
   - BLUE_ORIGINES : les origines des applications qui ont droit au relais,
     séparées par des virgules (« https://caisse.exemple,https://outil.exemple ») ;
     elles reçoivent les en-têtes CORS ; l'origine locale du serveur l'a toujours ;
   - BLUE_IA_URL : le service, au format « chat completions » (Mistral par
     défaut ; tout service compatible, en https, ou en http sur le poste) ;
   - BLUE_IA_MODELES : les modèles à essayer dans l'ordre, séparés par des virgules ;
   - BLUE_IA_SERVICE=nvidia : le catalogue d'NVIDIA (son adresse, ses modèles, 60 s
     d'attente, que /__blue/etat annonce à la page : « delai ») ; la clé « nvapi-… »
     dans BLUE_IA_CLE ou ~/.blue/ia.cle ; BLUE_IA_DELAI (en secondes) pour une autre attente ;
   - BLUE_IA_SERVICE=bedrock : Claude sur Amazon Bedrock (relais.cjs le détaille : la
     région, BLUE_IA_REGION ; l'identité, un jeton de Bedrock ou les identifiants AWS ;
     le module @anthropic-ai/bedrock-sdk, à installer à côté du serveur).

   Les protections : seules les origines permises (une demande sans origine,
   celle d'un programme et non d'une page, seulement depuis le poste), 48 Ko
   au plus, messages « system » et « user » seulement, modèles, température et
   longueur fixés ici et non par la page (elle peut choisir l'un de ces modèles,
   jamais un autre : le bouton sous le champ). Un modèle que la clé n'ouvre pas
   (quota à 0), saturé ou en panne est écarté et le suivant essayé ; une page
   qui part (« Arrêter », « Nouvelle discussion ») interrompt l'appel. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const RACINE = __dirname;
const port = +process.argv[2] || 8094;
const HOTE = process.env.BLUE_HOTE || '127.0.0.1';
const liste = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
const ORIGINES = new Set(['http://localhost:' + port, 'http://127.0.0.1:' + port].concat(liste(process.env.BLUE_ORIGINES).map(o => o.replace(/\/+$/, ''))));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };
const { relais, pret, etat } = require('./relais.cjs');

/* les en-têtes CORS, pour une origine permise qui n'est pas celle du serveur */
const cors = req => { const o = req.headers.origin; return o && ORIGINES.has(o) ? { 'Access-Control-Allow-Origin': o, 'Vary': 'Origin' } : {}; };
const json = (req, res, code, o) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, cors(req))); res.end(JSON.stringify(o)); };
const local = req => /^(127\.|::1$|::ffff:127\.)/.test(req.socket.remoteAddress || '');
const permise = req => { const o = req.headers.origin; return o ? ORIGINES.has(o) : local(req); };
/* au-delà de 48 Ko, le reste est lu sans être gardé, puis la demande est refusée (413) */
function lireCorps(req, fini) { const b = []; let n = 0; req.on('data', c => { n += c.length; if (n <= 48 * 1024) b.push(c); }); req.on('end', () => fini(n > 48 * 1024 ? null : Buffer.concat(b).toString('utf8'))); }

http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch (e) { return json(req, res, 400, { erreur: 'adresse illisible' }); }
  if (p.startsWith('/__blue/')) {
    /* l'état dit si l'IA est prête (une clé, ou un service du poste) : il répond à tous ; aux origines permises, il dit
       aussi le nom du service et ses modèles (le bouton du choix) ; le relais ne répond qu'à elles */
    if (p === '/__blue/etat' && req.method === 'GET') { const e = etat(); return json(req, res, 200, Object.assign({ app: 'Blue', ia: pret(), delai: e.delai }, permise(req) && e.pret ? { modeles: e.choix, nom: e.nom || '' } : {})); }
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
}).listen(port, HOTE, () => console.log('Blue · http://localhost:' + port + '/demo/' + (() => { const e = etat(); return e.bedrock ? ' · IA : Claude sur Amazon Bedrock (' + (e.region || e.service) + ', ' + e.modeles.join(', ') + ')' + (e.pret ? '' : e.module ? ', sans identité AWS (un jeton, un profil)' : ', sans son module (npm install @anthropic-ai/bedrock-sdk)')
  : e.pret ? ' · IA : ' + (e.local ? 'sur le poste (' + e.service + ', ' + e.modeles.join(', ') + ')' : 'clé trouvée (' + e.service + ')') : e.local ? ' · IA : service du poste sans modèle (BLUE_IA_MODELES)' : ' · IA : aucune clé'; })() + (ORIGINES.size > 2 ? ' · origines : ' + [...ORIGINES].slice(2).join(', ') : '')));
