/* Un faux serveur MCP distant, pour les vérifications (verif/bureau.cjs) : le transport HTTP de MCP (« Streamable
   HTTP »), protégé comme la spécification d'autorisation le décrit, et son faux serveur d'autorisation OAuth, sur le
   poste. Il prend la forme d'un serveur de tickets (« Jira ») et garde tout ce qu'il reçoit, de quoi prouver ce que Blue
   envoie, à qui, et avec quel jeton :
   - /.well-known/oauth-protected-resource/mcp : la ressource, son serveur d'autorisation et ses portées (RFC 9728) ;
   - /.well-known/oauth-authorization-server/as : les adresses de connexion, des jetons, d'enregistrement (RFC 8414) ;
   - POST /as/register : un client public, enregistré par Blue (RFC 7591) ;
   - GET /as/authorize : la « connexion » de la personne, jouée d'office : un renvoi vers l'adresse de retour avec un code
     (ou un refus, si `refuser`) ; l'essai tient le rôle du navigateur ;
   - POST /as/token : le code échangé (PKCE S256 vérifié pour de vrai, la ressource aussi), puis le renouvellement ;
   - POST /mcp : MCP, avec un jeton valide seulement (sinon 401 et l'adresse des métadonnées) ; la liste des outils
     arrive dans un flux (text/event-stream) où le serveur glisse d'abord un ping, auquel le client doit répondre ;
   - DELETE /mcp : la fin de la session. */
'use strict';
const http = require('http');
const crypto = require('crypto');

const OUTILS = [
  { name: 'searchIssues', description: 'Search Jira issues with JQL', inputSchema: { type: 'object', properties: { jql: { type: 'string' } }, required: ['jql'] }, annotations: { title: 'Rechercher des tickets', readOnlyHint: true } },
  { name: 'getIssue', description: 'Get a Jira issue', inputSchema: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] }, annotations: { readOnlyHint: true } },
  { name: 'createIssue', description: 'Create a Jira issue', inputSchema: { type: 'object', properties: { project: { type: 'string' }, summary: { type: 'string' } }, required: ['project', 'summary'] }, annotations: { title: 'Créer un ticket', readOnlyHint: false } },
  { name: 'addComment', description: 'Comment on a Jira issue', inputSchema: { type: 'object', properties: { key: { type: 'string' }, body: { type: 'string' } }, required: ['key', 'body'] } }
];

function creer(o) {
  o = o || {};
  const e = { demandes: [], appels: [], enregistres: [], autorisations: [], jetons: [], pings: [], fins: [], refuser: false, n: 0, codes: new Map(), acces: new Set(), renouv: new Set(), sessions: new Set(), clients: new Map(), sansEnregistrement: !!o.sansEnregistrement };
  let origine = '';
  const json = (rs, code, x, entetes) => { rs.writeHead(code, Object.assign({ 'Content-Type': 'application/json' }, entetes || {})); rs.end(JSON.stringify(x)); };
  const srv = http.createServer((rq, rs) => {
    const b = []; rq.on('data', c => b.push(c)); rq.on('end', () => {
      const corps = Buffer.concat(b).toString('utf8'), u = new URL(rq.url, origine);
      const jeton = String(rq.headers.authorization || '').replace(/^Bearer /, '');
      e.demandes.push({ methode: rq.method, chemin: u.pathname, jeton: jeton, session: rq.headers['mcp-session-id'] || '', version: rq.headers['mcp-protocol-version'] || '', corps: corps.slice(0, 4000) });
      if (rq.method === 'GET' && u.pathname === '/.well-known/oauth-protected-resource/mcp') return json(rs, 200, { resource: origine + '/mcp', authorization_servers: [origine + '/as'], scopes_supported: ['read:jira-work', 'write:jira-work'], bearer_methods_supported: ['header'] });
      if (rq.method === 'GET' && u.pathname === '/.well-known/oauth-authorization-server/as') return json(rs, 200, Object.assign({ issuer: origine + '/as', authorization_endpoint: origine + '/as/authorize', token_endpoint: origine + '/as/token', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'] }, e.sansEnregistrement ? {} : { registration_endpoint: origine + '/as/register' }));
      if (rq.method === 'POST' && u.pathname === '/as/register') {
        let x = {}; try { x = JSON.parse(corps); } catch (z) { }
        const id = 'client-' + (e.clients.size + 1); e.clients.set(id, x.redirect_uris || []); e.enregistres.push(x);
        return json(rs, 201, { client_id: id, redirect_uris: x.redirect_uris, token_endpoint_auth_method: 'none' });
      }
      if (rq.method === 'GET' && u.pathname === '/as/authorize') {
        const q = Object.fromEntries(u.searchParams); e.autorisations.push(q);
        const retours = e.clients.get(q.client_id) || (o.client && q.client_id === o.client ? [q.redirect_uri] : null);
        if (!retours || !retours.includes(q.redirect_uri) || q.response_type !== 'code' || q.code_challenge_method !== 'S256' || !q.code_challenge) return json(rs, 400, { error: 'invalid_request' });
        const r = new URL(q.redirect_uri);
        if (e.refuser) r.searchParams.set('error', 'access_denied');
        else { const code = 'code-' + (++e.n); e.codes.set(code, q); r.searchParams.set('code', code); }
        r.searchParams.set('state', q.state || '');
        rs.writeHead(302, { Location: r.toString() }); return rs.end();
      }
      if (rq.method === 'POST' && u.pathname === '/as/token') {
        const x = Object.fromEntries(new URLSearchParams(corps)); e.jetons.push(x);
        if (x.grant_type === 'authorization_code') {
          const q = e.codes.get(x.code); e.codes.delete(x.code);
          const defi = crypto.createHash('sha256').update(x.code_verifier || '').digest('base64url');
          if (!q || q.client_id !== x.client_id || q.redirect_uri !== x.redirect_uri || q.code_challenge !== defi || (o.ressource !== false && x.resource !== origine + '/mcp')) return json(rs, 400, { error: 'invalid_grant' });
        } else if (x.grant_type === 'refresh_token') {
          if (!e.renouv.has(x.refresh_token)) return json(rs, 400, { error: 'invalid_grant' });
          e.renouv.delete(x.refresh_token);
        } else return json(rs, 400, { error: 'unsupported_grant_type' });
        const k = ++e.n, acces = 'acces-' + k, renouv = 'renouv-' + k; e.acces.add(acces); e.renouv.add(renouv);
        return json(rs, 200, { token_type: 'Bearer', access_token: acces, refresh_token: renouv, expires_in: 3600 });
      }
      if (u.pathname === '/mcp') {
        if (!e.acces.has(jeton)) return json(rs, 401, { error: 'invalid_token' }, { 'WWW-Authenticate': 'Bearer resource_metadata="' + origine + '/.well-known/oauth-protected-resource/mcp"' });
        if (rq.method === 'DELETE') { e.fins.push(rq.headers['mcp-session-id'] || ''); e.sessions.delete(rq.headers['mcp-session-id']); rs.writeHead(204); return rs.end(); }
        if (rq.method !== 'POST') { rs.writeHead(405); return rs.end(); }
        let m = null; try { m = JSON.parse(corps); } catch (z) { return json(rs, 400, { error: 'illisible' }); }
        if (m.method === 'initialize') {
          const id = 'sess-' + crypto.randomBytes(6).toString('hex'); e.sessions.add(id);
          return json(rs, 200, { jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'faux-jira', version: '2.0.0' } } }, { 'Mcp-Session-Id': id });
        }
        /* après l'initialisation : la session et la version du protocole, toujours */
        if (!e.sessions.has(rq.headers['mcp-session-id'])) return json(rs, 404, { error: 'session inconnue' });
        if (rq.headers['mcp-protocol-version'] !== '2025-06-18') return json(rs, 400, { error: 'version' });
        /* une réponse du client (au ping glissé dans le flux), ou une notification : acceptées */
        if (m.id !== undefined && !m.method) { e.pings.push(m); rs.writeHead(202); return rs.end(); }
        if (m.method && m.id === undefined) { rs.writeHead(202); return rs.end(); }
        if (m.method === 'tools/list') {
          rs.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
          rs.write(': un commentaire\n\n');
          rs.write('event: message\ndata: ' + JSON.stringify({ jsonrpc: '2.0', id: 's1', method: 'ping' }) + '\n\n');
          rs.write('data: ' + JSON.stringify({ jsonrpc: '2.0', method: 'notifications/message', params: { level: 'info', data: 'liste' } }) + '\n\n');
          setTimeout(() => { rs.write('id: 3\ndata: ' + JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: OUTILS } }) + '\n\n'); rs.end(); }, 30);
          return;
        }
        if (m.method === 'tools/call') {
          const p = m.params || {}; e.appels.push({ outil: p.name, args: p.arguments || {}, jeton: jeton });
          const t = x => json(rs, 200, { jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: x }] } });
          if (p.name === 'searchIssues') return t('BLUE-12 Bug de connexion (ouvert)\nBLUE-15 Export PDF (ouvert)');
          if (p.name === 'getIssue') return t('BLUE-12 : la connexion échoue après la mise à jour.');
          if (p.name === 'createIssue') return t('Ticket créé : BLUE-16');
          if (p.name === 'addComment') return t('Commentaire ajouté');
          return json(rs, 200, { jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'outil inconnu' } });
        }
        return json(rs, 200, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'inconnu' } });
      }
      json(rs, 404, { error: 'introuvable' });
    });
  });
  return {
    srv: srv, etat: e,
    ecouter: () => new Promise(r => srv.listen(0, '127.0.0.1', () => { origine = 'http://127.0.0.1:' + srv.address().port; r(origine); })),
    url: () => origine + '/mcp',
    /* le jeton d'accès retiré : le prochain appel reçoit 401, et le client doit renouveler */
    revoquer: () => e.acces.clear(),
    /* la connexion oubliée côté serveur : le renouvellement est refusé */
    oublier: () => { e.acces.clear(); e.renouv.clear(); },
    fermer: () => new Promise(r => srv.close(() => r()))
  };
}
module.exports = { creer, OUTILS };
