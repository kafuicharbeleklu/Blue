/* Les serveurs MCP distants (le propriétaire, 18/11/2026 : « Salesforce, Microsoft 365 (Outlook, Teams, SharePoint,
   OneDrive, Word, Dataverse), Jira ») : le transport HTTP de MCP (« Streamable HTTP ») et sa connexion OAuth, sans
   dépendance. Même interface que les serveurs locaux de mcp.cjs (demarrer, appeler, arreter, vivant, info).

   La connexion, comme la spécification d'autorisation de MCP la décrit : le serveur répond 401 et désigne ses
   métadonnées de ressource protégée (RFC 9728) ; elles nomment le serveur d'autorisation, dont Blue lit les métadonnées
   (RFC 8414, ou OpenID) ; un client enregistré à la main (« client » dans blue.json : Salesforce, Microsoft) ou, s'il
   l'offre, enregistré par Blue lui-même (RFC 7591, sans secret) ; puis la connexion de la personne dans son navigateur,
   un code avec PKCE (S256) reçu sur le poste (127.0.0.1, cinq minutes au plus, `state` comparé), échangé contre les
   jetons, avec la ressource visée (RFC 8707). Le jeton d'accès reste en mémoire ; seul le jeton de renouvellement (et
   le client) est rendu à garder, que le processus principal chiffre (safeStorage) ou garde le temps de la session.
   Un 401 renouvelle une fois ; un renouvellement refusé oublie la connexion et le dit.

   Le transport : chaque message part en POST (JSON), la réponse revient en JSON ou en flux (text/event-stream), où le
   serveur peut glisser ses propres demandes (un ping) avant la réponse attendue ; l'identifiant de session
   (Mcp-Session-Id) et la version du protocole accompagnent les messages suivants ; l'arrêt ferme la session (DELETE).
   Chaque demande est bornée (60 s) et arrêtable ; une réponse fait 64 Mo au plus. Seulement https, sauf sur le poste
   lui-même (127.0.0.1, localhost) quand l'hôte le permet (les essais). */
'use strict';
const http = require('http');
const https = require('https');
const crypto = require('crypto');

const VERSION_PROTOCOLE = '2025-06-18';
const MAX = 64 * 1024 * 1024;
const b64url = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const local = h => /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(h);
function permise(u, essai) { let x; try { x = new URL(u); } catch (e) { return false; } return !x.username && !x.password && (x.protocol === 'https:' || (x.protocol === 'http:' && !!essai && local(x.hostname))); }

/* une demande HTTP bornée ; `flux(evenement)` reçoit les messages d'un flux text/event-stream au fil de l'eau */
function demande(url, o) {
  o = o || {};
  return new Promise((ok, ko) => {
    let u; try { u = new URL(url); } catch (e) { return ko(new Error('adresse illisible')); }
    const corps = o.corps == null ? null : Buffer.from(typeof o.corps === 'string' ? o.corps : JSON.stringify(o.corps), 'utf8');
    const entetes = Object.assign({}, o.entetes || {}); if (corps) entetes['Content-Length'] = corps.length;
    let fini = false; const finir = (e, v) => { if (fini) return; fini = true; clearTimeout(t); if (e) ko(e); else ok(v); };
    const rq = (u.protocol === 'https:' ? https : http).request(u, { method: o.methode || 'GET', headers: entetes }, rp => {
      const type = String(rp.headers['content-type'] || '');
      if (o.flux && /text\/event-stream/i.test(type)) {
        /* un flux : des événements séparés par une ligne vide ; chaque « data: » est un message JSON */
        let tampon = '', n = 0; rp.setEncoding('utf8');
        rp.on('data', d => {
          n += d.length; if (n > MAX) { rq.destroy(); return finir(new Error('réponse trop lourde')); }
          tampon += d.replace(/\r\n/g, '\n'); let i;
          while ((i = tampon.indexOf('\n\n')) >= 0) {
            const ev = tampon.slice(0, i); tampon = tampon.slice(i + 2);
            const data = ev.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
            if (data) { let m = null; try { m = JSON.parse(data); } catch (e) { } if (m && o.flux(m) === 'fin') { rq.destroy(); return finir(null, { statut: rp.statusCode, entetes: rp.headers, flux: true }); } }
          }
        });
        rp.on('end', () => finir(null, { statut: rp.statusCode, entetes: rp.headers, flux: true }));
        return;
      }
      const b = []; let n = 0;
      rp.on('data', c => { n += c.length; if (n > MAX) { rq.destroy(); return finir(new Error('réponse trop lourde')); } b.push(c); });
      rp.on('end', () => { const texte = Buffer.concat(b).toString('utf8'); let json = null; try { json = texte ? JSON.parse(texte) : null; } catch (e) { } finir(null, { statut: rp.statusCode, entetes: rp.headers, json: json, texte: texte }); });
    });
    const t = setTimeout(() => { rq.destroy(); finir(new Error(o.qui ? o.qui + ' n\'a pas répondu à temps' : 'délai dépassé')); }, o.delai || 60000);
    rq.on('error', e => finir(Object.assign(new Error((o.qui || u.hostname) + ' est injoignable ; vérifiez votre connexion, puis réessayez'), { detail: e && (e.code || e.message) })));
    if (o.signal) { const a = () => { rq.destroy(); finir(Object.assign(new Error('arrêté'), { arret: true })); }; if (o.signal.aborted) a(); else o.signal.addEventListener('abort', a, { once: true }); }
    rq.end(corps || undefined);
  });
}
/* « Bearer resource_metadata="…" » : l'adresse des métadonnées de la ressource */
function metaDe(www) { const m = /resource_metadata\s*=\s*"([^"]+)"/i.exec(String(www || '')); return m ? m[1] : ''; }
const page = (titre, texte) => '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blue</title>'
  + '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0d1433;color:#fff;font:17px/1.5 system-ui,sans-serif"><div style="max-width:28rem;padding:2rem;text-align:center"><h1 style="font-size:22px;margin:0 0 .5rem">'
  + titre + '</h1><p style="margin:0;opacity:.85">' + texte + '</p></div></body></html>';

/* Un serveur distant : spec = { nom, libelle, url, client, portees, autorisation (un serveur d'autorisation, s'il n'est
   pas annoncé), outils (une liste permise, facultative) } ; op = { essai (http sur le poste permis), ouvrir(url)
   (le navigateur), lire() → texte gardé | null, garder(texte | null), journal(texte), version, attente (ms, la connexion) } */
function serveurDistant(spec, op) {
  op = op || {};
  const nom = spec.libelle || spec.nom, journal = op.journal || (() => {});
  let acces = '', expire = 0, rafraichir = '', client = spec.client || '', retourGarde = '', meta = null, session = '', version = VERSION_PROTOCOLE, info = null, outils = [], n = 0;
  const sorte = {};
  try { const g = JSON.parse(op.lire && op.lire() || 'null'); if (g && g.url === spec.url && typeof g.rafraichir === 'string') { rafraichir = g.rafraichir; if (!spec.client && g.client) client = g.client; retourGarde = g.retour || ''; } } catch (e) { }
  const sauver = () => { try { if (op.garder) op.garder(rafraichir ? JSON.stringify({ url: spec.url, client: client, retour: retourGarde, rafraichir: rafraichir }) : null); } catch (e) { journal('garder : ' + (e && e.message || e)); } };
  const verifier = (u, quoi) => { if (!permise(u, op.essai)) throw new Error(nom + ' : ' + quoi + ' refusée (https seulement)'); return u; };

  /* ---- la découverte : ressource protégée, puis serveur d'autorisation ---- */
  async function decouvrir(www, signal) {
    if (meta) return meta;
    const r = new URL(spec.url), essais = [metaDe(www), r.origin + '/.well-known/oauth-protected-resource' + (r.pathname === '/' ? '' : r.pathname), r.origin + '/.well-known/oauth-protected-resource'].filter(Boolean);
    let prm = null;
    for (const a of essais) { if (!permise(a, op.essai)) continue; const x = await demande(a, { signal: signal, delai: 15000, qui: nom, entetes: { Accept: 'application/json' } }).catch(() => null); if (x && x.statut === 200 && x.json) { prm = x.json; break; } }
    /* la ressource annoncée doit être ce serveur : sinon, un jeton demandé pour lui servirait ailleurs */
    if (prm && typeof prm.resource === 'string' && (() => { try { return new URL(prm.resource).origin !== r.origin; } catch (e) { return true; } })()) throw new Error(nom + ' annonce une autre ressource que lui-même ; je ne m\'y connecte pas');
    const as = spec.autorisation || (prm && Array.isArray(prm.authorization_servers) && prm.authorization_servers[0]) || '';
    if (!as) throw new Error(nom + ' ne dit pas où se connecter (aucun serveur d\'autorisation annoncé)');
    verifier(as, 'l\'adresse de connexion');
    const i = new URL(as), chemin = i.pathname === '/' ? '' : i.pathname.replace(/\/$/, '');
    let asm = null;
    for (const a of [i.origin + '/.well-known/oauth-authorization-server' + chemin, i.origin + chemin + '/.well-known/openid-configuration', i.origin + '/.well-known/openid-configuration' + chemin]) {
      const x = await demande(a, { signal: signal, delai: 15000, qui: nom, entetes: { Accept: 'application/json' } }).catch(() => null);
      if (x && x.statut === 200 && x.json && x.json.authorization_endpoint && x.json.token_endpoint) { asm = x.json; break; }
    }
    if (!asm) throw new Error(nom + ' : je ne trouve pas comment m\'y connecter (les métadonnées de son serveur d\'autorisation)');
    verifier(asm.authorization_endpoint, 'l\'adresse de connexion'); verifier(asm.token_endpoint, 'l\'adresse des jetons');
    if (asm.registration_endpoint) verifier(asm.registration_endpoint, 'l\'adresse d\'enregistrement');
    const methodes = asm.code_challenge_methods_supported;
    if (Array.isArray(methodes) && !methodes.includes('S256')) throw new Error(nom + ' n\'offre pas une connexion PKCE sûre (S256)');
    const portees = (Array.isArray(spec.portees) && spec.portees.length ? spec.portees : prm && Array.isArray(prm.scopes_supported) ? prm.scopes_supported.filter(x => typeof x === 'string').slice(0, 30) : []).concat(spec.plus || []);
    meta = { as: asm, portees: portees.filter((x, i, l) => l.indexOf(x) === i), ressource: spec.ressource === false ? '' : prm && typeof prm.resource === 'string' ? prm.resource : spec.url };
    return meta;
  }
  const formulaire = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString();
  async function jetons(corps, signal) {
    const x = await demande(meta.as.token_endpoint, { methode: 'POST', signal: signal, delai: 20000, qui: nom, entetes: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, corps: formulaire(Object.assign({ client_id: client, resource: meta.ressource }, corps)) });
    if (x.statut !== 200 || !x.json || !x.json.access_token) {
      const code = x.json && x.json.error || '';
      journal(nom + ' : jeton refusé : ' + x.statut + ' ' + code);
      throw Object.assign(new Error(code === 'invalid_grant' ? 'votre connexion à ' + nom + ' a expiré ; reconnectez-vous' : code === 'invalid_client' || code === 'unauthorized_client' ? nom + ' refuse ce client (« client » dans les réglages, ou son adresse de retour)' : nom + ' refuse la connexion (' + (code || x.statut) + ')'), { expire: code === 'invalid_grant' });
    }
    acces = String(x.json.access_token); expire = Date.now() + Math.max(30, +x.json.expires_in || 3600) * 1000;
    if (x.json.refresh_token) rafraichir = String(x.json.refresh_token);
    sauver();
  }
  /* ---- la connexion de la personne, dans son navigateur ---- */
  async function connecter(signal) {
    await decouvrir('', signal);
    const verifieur = b64url(crypto.randomBytes(48)), defi = b64url(crypto.createHash('sha256').update(verifieur).digest()), etat = b64url(crypto.randomBytes(24));
    const srv = http.createServer(), srvs = [srv];
    /* le port de retour : celui des réglages (un client enregistré à la main, dont l'adresse de retour est fixe), celui
       qu'un client enregistré par Blue connaît déjà, sinon un port libre ; « localhost » (Microsoft) mène au poste en
       IPv4 ou en IPv6 selon le système : les deux sont écoutés */
    const voulu = spec.port || (!spec.client && retourGarde ? +new URL(retourGarde).port : 0);
    const port = await new Promise((ok, ko) => { const essayer = p => { srv.once('error', e => p && !spec.port ? essayer(0) : ko(new Error('le port ' + p + ' du poste est déjà pris ; fermez ce qui l\'utilise, puis réessayez'))); srv.listen(p, '127.0.0.1', () => ok(srv.address().port)); }; essayer(voulu); });
    if (spec.hote === 'localhost') { const s6 = http.createServer(); s6.once('error', () => { }); try { s6.listen(port, '::1'); srvs.push(s6); } catch (e) { } }
    const retour = 'http://' + (spec.hote === 'localhost' ? 'localhost' : '127.0.0.1') + ':' + port + '/';
    try {
      if (!client || (!spec.client && retourGarde !== retour)) {
        if (!meta.as.registration_endpoint) throw new Error(nom + ' demande un client enregistré à la main : donnez son identifiant (« client ») dans les réglages');
        const x = await demande(meta.as.registration_endpoint, { methode: 'POST', signal: signal, delai: 20000, qui: nom, entetes: { 'Content-Type': 'application/json', Accept: 'application/json' },
          corps: { client_name: 'Blue', redirect_uris: [retour], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' } });
        if (!(x.statut >= 200 && x.statut < 300) || !x.json || !x.json.client_id) throw new Error(nom + ' refuse d\'enregistrer Blue (' + x.statut + ')');
        client = String(x.json.client_id); retourGarde = retour;
      }
      const q = { response_type: 'code', client_id: client, redirect_uri: retour, code_challenge: defi, code_challenge_method: 'S256', state: etat, resource: meta.ressource };
      if (meta.portees.length) q.scope = meta.portees.join(' ');
      const adresse = meta.as.authorization_endpoint + (meta.as.authorization_endpoint.includes('?') ? '&' : '?') + formulaire(q);
      const code = await new Promise((ok, ko) => {
        const minuterie = setTimeout(() => ko(new Error('la connexion à ' + nom + ' n\'a pas abouti en cinq minutes')), op.attente || 300000);
        const fin = (e, v) => { clearTimeout(minuterie); if (e) ko(e); else ok(v); };
        if (signal) signal.addEventListener('abort', () => fin(Object.assign(new Error('arrêté'), { arret: true })), { once: true });
        const recevoir = (rq, rs) => {
          const r = (st, titre, texte) => { rs.writeHead(st, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); rs.end(page(titre, texte)); };
          let u; try { u = new URL(rq.url, 'http://127.0.0.1'); } catch (e) { return r(400, 'Adresse illisible', ''); }
          if (rq.method !== 'GET' || u.pathname !== '/') return r(404, 'Rien ici', '');
          const s = u.searchParams.get('state') || '';
          if (s.length !== etat.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(etat))) return r(400, 'Connexion refusée', 'Ce retour ne correspond pas à la connexion que Blue attend.');
          if (u.searchParams.get('error')) { r(200, 'Connexion abandonnée', 'Vous pouvez fermer cette page.'); return fin(new Error('la connexion à ' + nom + ' a été refusée ou abandonnée')); }
          const c = u.searchParams.get('code'); if (!c) return r(400, 'Connexion incomplète', '');
          r(200, 'Blue est connecté à ' + nom.replace(/[<>&"]/g, ''), 'Vous pouvez fermer cette page et revenir à Blue.'); fin(null, c);
        };
        for (const x of srvs) x.on('request', recevoir);
        Promise.resolve(op.ouvrir ? op.ouvrir(adresse, nom) : null).catch(e => fin(e));
      });
      await jetons({ grant_type: 'authorization_code', code: code, redirect_uri: retour, code_verifier: verifieur }, signal);
    } finally { for (const x of srvs) { try { x.close(); } catch (e) { } } }
  }
  async function jeton(signal, force) {
    if (!force && acces && Date.now() < expire - 60000) return acces;
    if (rafraichir) {
      try { await decouvrir('', signal); await jetons({ grant_type: 'refresh_token', refresh_token: rafraichir }, signal); return acces; }
      catch (e) { if (e && e.arret) throw e; if (e && e.expire) { rafraichir = ''; acces = ''; sauver(); } else throw e; }
    }
    await connecter(signal); return acces;
  }
  /* ---- un message, et sa réponse (JSON, ou dans un flux) ---- */
  async function envoyer(message, signal, ms) {
    for (let essai = 0; essai < 2; essai++) {
      const entetes = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
      if (acces) entetes.Authorization = 'Bearer ' + acces;
      if (session) entetes['Mcp-Session-Id'] = session;
      if (info) entetes['MCP-Protocol-Version'] = version;
      let reponse = null;
      const x = await demande(spec.url, { methode: 'POST', corps: message, entetes: entetes, signal: signal, delai: ms || 60000, qui: nom,
        flux: m => {
          if (m && m.method && m.id !== undefined && m.id !== null) { repondreServeur(m, signal); return; }
          if (m && message.id !== undefined && m.id === message.id && !m.method) { reponse = m; return 'fin'; }
        } });
      if (x.statut === 401 && essai === 0) { await decouvrir(x.entetes && x.entetes['www-authenticate'], signal); await jeton(signal, !!acces); continue; }
      if (x.statut === 404 && session) { session = ''; info = null; throw new Error(nom + ' a fermé la session ; recommencez'); }
      if (x.statut === 202) return null;
      if (!(x.statut >= 200 && x.statut < 300)) { journal(nom + ' : ' + x.statut + ' ' + String(x.texte || '').slice(0, 300)); throw new Error(nom + ' répond ' + x.statut + (x.statut === 403 ? ' : votre compte n\'a pas ce droit' : '')); }
      const sid = x.entetes && x.entetes['mcp-session-id']; if (sid && !session) session = String(sid).slice(0, 200);
      const r = x.flux ? reponse : x.json;
      if (message.id === undefined) return null;
      if (!r) throw new Error(nom + ' n\'a pas répondu');
      if (r.error) throw Object.assign(new Error(nom + ' répond : ' + String(r.error.message || r.error.code || 'erreur').slice(0, 300)), { mcp: r.error });
      return r.result;
    }
    throw new Error('la connexion à ' + nom + ' est refusée');
  }
  /* ce que le serveur demande au client dans un flux : un ping ; le reste, Blue ne le fait pas */
  function repondreServeur(m, signal) {
    const r = m.method === 'ping' ? { jsonrpc: '2.0', id: m.id, result: {} } : m.method === 'roots/list' ? { jsonrpc: '2.0', id: m.id, result: { roots: [] } } : { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'non pris en charge par Blue' } };
    envoyer(r, signal, 15000).catch(() => {});
  }
  async function demarrer(signal) {
    if (info) return { info: info, outils: outils };
    verifier(spec.url, 'l\'adresse du serveur');
    const r = await envoyer({ jsonrpc: '2.0', id: ++n, method: 'initialize', params: { protocolVersion: VERSION_PROTOCOLE, capabilities: {}, clientInfo: { name: 'Blue', version: op.version || '0' } } }, signal);
    if (!r || typeof r.protocolVersion !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.protocolVersion)) throw new Error(nom + ' ne parle pas MCP');
    version = r.protocolVersion;
    info = { nom: r.serverInfo && typeof r.serverInfo.name === 'string' ? r.serverInfo.name.slice(0, 80) : nom, version: r.serverInfo && typeof r.serverInfo.version === 'string' ? r.serverInfo.version.slice(0, 40) : '', protocole: version, offerts: 0 };
    await envoyer({ jsonrpc: '2.0', method: 'notifications/initialized' }, signal, 15000);
    const tous = []; let curseur;
    for (let p = 0; p < 10; p++) {
      const t = await envoyer({ jsonrpc: '2.0', id: ++n, method: 'tools/list', params: curseur ? { cursor: curseur } : {} }, signal);
      for (const x of (t && Array.isArray(t.tools) ? t.tools : [])) tous.push(x);
      curseur = t && typeof t.nextCursor === 'string' && t.nextCursor ? t.nextCursor : null;
      if (!curseur || tous.length >= 300) break;
    }
    info.offerts = tous.length;
    /* ce que fait chaque outil, d'après ce qu'il dit de lui : seulement lire (readOnlyHint), sinon il écrit, et chaque
       appel attend l'accord de la personne ; une liste permise dans les réglages les restreint */
    const permis = Array.isArray(spec.outils) && spec.outils.length ? new Set(spec.outils) : null;
    outils = tous.filter(x => x && typeof x.name === 'string' && /^[\w.-]{1,64}$/.test(x.name) && (!permis || permis.has(x.name)));
    for (const k of Object.keys(sorte)) delete sorte[k];
    for (const x of outils) sorte[x.name] = x.annotations && x.annotations.readOnlyHint === true ? 'voir' : 'ecrit';
    return { info: info, outils: outils };
  }
  async function appeler(outil, args, signal, ms) {
    if (!Object.prototype.hasOwnProperty.call(sorte, outil)) throw new Error('outil non permis : ' + outil);
    return envoyer({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name: outil, arguments: args && typeof args === 'object' ? args : {} } }, signal, ms);
  }
  function arreter() {
    const s = session; session = ''; info = null;
    if (s) { const e = { 'Mcp-Session-Id': s }; if (acces) e.Authorization = 'Bearer ' + acces; demande(spec.url, { methode: 'DELETE', entetes: e, delai: 5000, qui: nom }).catch(() => {}); }
  }
  function oublier() { arreter(); acces = ''; rafraichir = ''; sauver(); }
  return { spec: spec, sorte: sorte, demarrer: demarrer, appeler: appeler, arreter: arreter, oublier: oublier, vivant: () => !!info, info: () => info, pid: () => null, connecte: () => !!rafraichir || !!acces };
}

/* ---- les réglages des serveurs distants ----
   « jira »: true (le serveur d'Atlassian) ; « salesforce »: { « serveur », « client », « sandbox », « url » } (un
   serveur hébergé de l'organisation et l'application cliente externe créée pour Blue) ; « m365 »: { « url », « client »,
   « portees » } (les serveurs Microsoft 365 de l'organisation ; le client par défaut est celui de « microsoft ») ; un
   autre : { « url », « client », « portees », « outils » }. Rend une spec, ou une raison de refus. */
const ATLASSIAN = 'https://mcp.atlassian.com/v2/mcp';
const PRESETS = ['jira', 'salesforce', 'm365'];
const LIBELLES = { jira: 'Jira', salesforce: 'Salesforce', m365: 'Microsoft 365' };
function distant(nom, v, o) {
  o = o || {};
  const chaine = x => typeof x === 'string' ? x.trim() : '';
  const portees = Array.isArray(v && v.portees) ? v.portees.filter(x => typeof x === 'string' && /^[\w.:/-]{1,200}$/.test(x)).slice(0, 30) : null;
  const outils = Array.isArray(v && v.outils) ? v.outils.filter(x => typeof x === 'string' && /^[\w.-]{1,64}$/.test(x)).slice(0, 100) : null;
  const port = v && Number.isInteger(v.port) && v.port >= 1024 && v.port <= 65535 ? v.port : 0;
  const base = (libelle, url, x) => {
    if (!permise(url, o.essai)) return { raison: 'son adresse doit être en https' };
    return { spec: Object.assign({ nom: nom, libelle: libelle, url: url, client: chaine(v && v.client), portees: portees, outils: outils, port: port, distant: true, ecran: false }, x || {}) };
  };
  if (nom === 'jira') return base('Jira', chaine(v && v.url) || ATLASSIAN);
  if (nom === 'salesforce') {
    if (!chaine(v && v.client)) return { raison: 'il lui faut la clé de l\'application cliente externe créée pour Blue dans Salesforce (« client »)' };
    const s = chaine(v && v.serveur);
    if (!chaine(v && v.url) && !/^[\w./-]{1,120}$/.test(s)) return { raison: 'il lui faut le nom de son serveur MCP (« serveur », dans Setup, API Catalog, MCP Servers) ou son adresse (« url »)' };
    return base('Salesforce', chaine(v && v.url) || 'https://api.salesforce.com/platform/mcp/v1/' + (v && v.sandbox === true ? 'sandbox/' : '') + s, { portees: portees || ['api', 'sfap_api', 'refresh_token'] });
  }
  if (nom === 'm365') {
    if (!chaine(v && v.url)) return { raison: 'il lui faut l\'adresse de votre serveur MCP Microsoft 365 (« url »), que votre administrateur donne' };
    const m = o.microsoft || {};
    /* Entra ID (v2.0) refuse le paramètre « resource » : les portées nomment déjà la ressource */
    const r = base('Microsoft 365', chaine(v.url), { client: chaine(v.client) || chaine(m.client), plus: ['offline_access'], ressource: false, hote: 'localhost' });
    if (r.spec && !r.spec.client) return { raison: 'il lui faut le client de l\'application de votre organisation (« client », ou celui de « microsoft »)' };
    if (r.spec && m.locataire && !(v && v.autorisation)) r.spec.autorisation = 'https://login.microsoftonline.com/' + encodeURIComponent(m.locataire) + '/v2.0';
    if (r.spec && v && typeof v.autorisation === 'string') r.spec.autorisation = v.autorisation;
    return r;
  }
  if (v && typeof v === 'object' && chaine(v.url)) return base(chaine(v.libelle).slice(0, 40) || nom, chaine(v.url), typeof v.autorisation === 'string' ? { autorisation: v.autorisation } : {});
  return null;
}

module.exports = { serveurDistant, distant, permise, metaDe, VERSION_PROTOCOLE, ATLASSIAN, PRESETS, LIBELLES };
