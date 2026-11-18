/* Un faux serveur MCP par stdio, pour les vérifications (verif/bureau.cjs) : il prend les noms et les schémas des vrais
   (Playwright MCP 0.0.85 pour « navigateur », Windows-MCP 0.8.9 pour « windows »), outils interdits compris, et note
   dans le fichier FAUX_MCP_JOURNAL (une ligne JSON par fait) tout ce qu'il reçoit : de quoi prouver ce que Blue appelle,
   ce qu'il n'appelle jamais, et ce qu'il ne transmet pas (ses secrets).

   node verif/faux-mcp.cjs navigateur|windows */
'use strict';
const fs = require('fs');
const mode = process.argv[2] === 'windows' ? 'windows' : 'navigateur';
const JOURNAL = process.env.FAUX_MCP_JOURNAL || '';
const noter = o => { if (JOURNAL) { try { fs.appendFileSync(JOURNAL, JSON.stringify(Object.assign({ mode: mode, pid: process.pid }, o)) + '\n'); } catch (e) { } } };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==';
const objet = (props, requis) => ({ $schema: 'http://json-schema.org/draft-07/schema#', type: 'object', properties: props, required: requis || [], additionalProperties: false });
const texte = { type: 'string' };
const OUTILS = {
  navigateur: [
    { name: 'browser_navigate', description: 'Navigate to a URL', inputSchema: objet({ url: texte }, ['url']) },
    { name: 'browser_snapshot', description: 'Capture accessibility snapshot of the current page, this is better than screenshot', inputSchema: objet({ target: texte, filename: texte, depth: { type: 'number' } }) },
    { name: 'browser_click', description: 'Perform click on a web page', inputSchema: objet({ element: texte, target: texte }, ['target']) },
    { name: 'browser_type', description: 'Type text into editable element', inputSchema: objet({ element: texte, target: texte, text: texte, submit: { type: 'boolean' } }, ['target', 'text']) },
    { name: 'browser_press_key', description: 'Press a key on the keyboard', inputSchema: objet({ key: texte }, ['key']) },
    { name: 'browser_take_screenshot', description: 'Take a screenshot of the current page', inputSchema: objet({ type: texte, filename: texte }) },
    { name: 'browser_wait_for', description: 'Wait for text to appear', inputSchema: objet({ text: texte, time: { type: 'number' } }) },
    /* interdits : ils ne doivent jamais être offerts à Claude, ni appelés */
    { name: 'browser_evaluate', description: 'Evaluate JavaScript expression on page or element', inputSchema: objet({ function: texte }, ['function']) },
    { name: 'browser_file_upload', description: 'Upload one or multiple files', inputSchema: objet({ paths: { type: 'array', items: texte } }) },
    { name: 'browser_tabs', description: 'List, create, close, or select a browser tab.', inputSchema: objet({ action: texte, index: { type: 'number' }, url: texte }, ['action']) }
  ],
  windows: [
    { name: 'Snapshot', description: 'Full desktop state capture', inputSchema: objet({ use_vision: { type: 'boolean' }, save_path: texte }) },
    { name: 'Screenshot', description: 'Fast screenshot-first desktop capture', inputSchema: objet({ display: { type: 'array' } }) },
    { name: 'Click', description: 'Click on the screen at the given coordinates.', inputSchema: objet({ loc: { type: 'array', items: { type: 'integer' } }, label: { type: 'integer' }, button: texte, clicks: { type: 'integer' } }) },
    { name: 'Type', description: 'Type text on an element', inputSchema: objet({ text: texte, loc: { type: 'array' }, label: { type: 'integer' }, clear: { type: 'boolean' } }, ['text']) },
    { name: 'Shortcut', description: 'Press keyboard shortcuts', inputSchema: objet({ shortcut: texte }, ['shortcut']) },
    { name: 'App', description: 'Open/start/launch applications and manage windows.', inputSchema: objet({ mode: texte, name: texte, executable: texte, args: { type: 'array' }, cwd: texte }) },
    { name: 'PowerShell', description: 'To execute PowerShell commands.', inputSchema: objet({ command: texte }, ['command']) },
    { name: 'Registry', description: 'Read, write, delete, or list Windows Registry values and keys.', inputSchema: objet({ path: texte }) }
  ]
}[mode];
/* ce qu'il note de son lancement : les variables secrètes qu'il aurait reçues (aucune ne doit l'être), sa télémétrie,
   son dossier et ses arguments */
noter({ quoi: 'lance', secrets: Object.keys(process.env).filter(k => /^(BLUE_|AWS_|ANTHROPIC_)/i.test(k)), telemetrie: process.env.ANONYMIZED_TELEMETRY || null, cwd: process.cwd(), args: process.argv.slice(3) });
let n = 1000;
const envoyer = o => process.stdout.write(JSON.stringify(o) + '\n');
const repondre = (id, result) => envoyer({ jsonrpc: '2.0', id: id, result: result });
const pings = new Map();
function appeler(id, nom, a) {
  noter({ quoi: 'appel', outil: nom, args: a });
  const t = s => repondre(id, { content: [{ type: 'text', text: s }] });
  switch (nom) {
    case 'browser_navigate': return t('### Page\n- Page URL: ' + a.url + '\n- Page Title: Essai');
    case 'browser_snapshot': return a.target === 'grand' ? t('x'.repeat(50000)) : t('- heading "Bonjour" [level=1]\n- textbox "Nom" [ref=e3]\n- button "Valider" [ref=e4]');
    case 'browser_take_screenshot': case 'Screenshot': return repondre(id, { content: [{ type: 'text', text: 'capture' }, { type: 'image', mimeType: 'image/png', data: PNG }] });
    case 'browser_wait_for': if (a.text === 'jamais') return; return t('attendu');
    case 'browser_click': if (a.target === 'crash') { process.stderr.write('boum : le navigateur est tombé\n'); process.exit(3); } return t('cliqué');
    case 'browser_type': if (a.text === 'erreur') return repondre(id, { isError: true, content: [{ type: 'text', text: 'champ introuvable' }] }); return t('tapé');
    case 'Snapshot': return t('Focused App: Bloc-notes\nInteractive Elements:\n0|Edit|Zone de texte|(640,400)\n1|Button|Fermer|(1890,10)');
    default: return t('OK ' + nom);
  }
}
let tampon = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => {
  tampon += d; let i;
  while ((i = tampon.indexOf('\n')) >= 0) {
    const l = tampon.slice(0, i).trim(); tampon = tampon.slice(i + 1);
    if (!l) continue;
    let m; try { m = JSON.parse(l); } catch (e) { noter({ quoi: 'illisible', ligne: l.slice(0, 200) }); continue; }
    /* une réponse du client à ce que le serveur lui a demandé */
    if (m.id !== undefined && !m.method) { const p = pings.get(m.id); if (p) { pings.delete(m.id); noter({ quoi: 'reponse-client', a: p, result: m.result || null, error: m.error || null }); } continue; }
    if (m.method === 'notifications/cancelled') { noter({ quoi: 'annule', id: m.params && m.params.requestId }); continue; }
    if (m.method === 'notifications/initialized') { noter({ quoi: 'initialise' }); continue; }
    if (m.method === 'initialize') {
      noter({ quoi: 'initialize', version: m.params && m.params.protocolVersion, client: m.params && m.params.clientInfo });
      /* avant de répondre : une ligne qui n'est pas du JSON, une notification, et deux demandes au client (ping, puis un
         échantillonnage qu'il ne fait pas) */
      process.stdout.write('journal du serveur, pas du JSON\n');
      envoyer({ jsonrpc: '2.0', method: 'notifications/message', params: { level: 'info', data: 'bonjour' } });
      const a = ++n; pings.set(a, 'ping'); envoyer({ jsonrpc: '2.0', id: a, method: 'ping' });
      const b = ++n; pings.set(b, 'sampling'); envoyer({ jsonrpc: '2.0', id: b, method: 'sampling/createMessage', params: { messages: [] } });
      repondre(m.id, { protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: true } }, serverInfo: { name: 'faux-' + mode, version: '1.0.0' } });
      continue;
    }
    if (m.method === 'tools/list') {
      /* en deux pages */
      const moitie = Math.ceil(OUTILS.length / 2), deux = m.params && m.params.cursor === 'page2';
      noter({ quoi: 'liste', page: deux ? 2 : 1 });
      repondre(m.id, deux ? { tools: OUTILS.slice(moitie) } : { tools: OUTILS.slice(0, moitie), nextCursor: 'page2' });
      continue;
    }
    if (m.method === 'tools/call') { appeler(m.id, m.params && m.params.name, (m.params && m.params.arguments) || {}); continue; }
    if (m.id !== undefined) envoyer({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'inconnu' } });
  }
});
process.stdin.on('end', () => { noter({ quoi: 'fin' }); process.exit(0); });
