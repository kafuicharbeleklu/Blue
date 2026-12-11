/* Le lien entre Blue (le bureau) et son extension « Blue pour le navigateur » (dossier navigateur/), sur ce poste.

   Un module pur, sans Electron ni dépendance, que main.cjs utilise et que la vérification essaie seul.

   - Blue écoute sur 127.0.0.1 seulement (un port, 47811 par défaut), un WebSocket au chemin /navigateur. Seule une
     extension s'y relie : son origine est celle d'une extension (chrome-extension://…, extension://…), qu'une page web
     ne peut pas imiter, et l'hôte demandé est 127.0.0.1 ou localhost.
   - L'appairage, une fois, après le « Relier » que la personne valide dans Blue (`appairer`, 5 minutes) : l'extension de
     Blue s'y présente seule (« decouverte ») et elle seule est reliée, reconnue à son origine (`o.auto` : son
     identifiant, fixé par la clé publique de son manifeste ; le navigateur donne lui-même l'origine, qu'une page ni une
     autre extension ne peuvent prendre). Une extension dont l'identifiant n'est pas connu d'avance (Firefox en donne un
     au hasard à chaque installation) entre le code de 6 chiffres que Blue montre (5 essais). Blue rend un jeton
     (32 octets au hasard) dont il ne garde que l'empreinte (SHA-256), avec l'origine de l'extension (`garder`).
     Ensuite l'extension se présente par ce jeton, depuis la même origine ; une seule extension à la fois.
   - Blue lui demande des commandes d'une liste fermée, chacune validée ici (`valider`) : lire la page de l'onglet
     actif, remplir des champs, cliquer un bouton, faire défiler, ouvrir une adresse, revenir, avancer, recharger,
     et retrouver un site par son nom parmi les onglets et l'historique (`chercher`).
     Une réponse attend 10 s au plus (40 s pour un remplissage, qui ouvre les listes d'un portail une à une). Ce que l'extension lit vient ici, sur le poste, et nulle part ailleurs. */
'use strict';
const http = require('http');
const crypto = require('crypto');

const PORT_DEFAUT = 47811, MAX_TRAME = 4 * 1024 * 1024, DUREE_CODE = 5 * 60 * 1000, ESSAIS_CODE = 5, DELAI = 10000, DELAI_LONG = 40000, VIVANT = 20000;
const ORIGINE = /^(?:chrome-extension|extension|moz-extension):\/\/[a-z0-9-]{8,64}\/?$/i;
const empreinte = j => crypto.createHash('sha256').update(String(j)).digest('hex');
const egal = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/* les commandes permises, et la forme de leurs arguments */
const SENS = new Set(['bas', 'haut', 'debut', 'fin']);
const GESTES = new Set(['cliquer', 'remplir', 'choisir', 'cocher', 'touche', 'survoler']), TOUCHES = new Set(['Enter', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp', 'Backspace', ' ']);
function valider(quoi, a) {
  a = a && typeof a === 'object' ? a : {};
  const txt = (v, n) => typeof v === 'string' && v.length <= n;
  switch (quoi) {
    case 'onglet': case 'precedent': case 'suivant': case 'recharger': return {};
    case 'lire': return { max: Number.isInteger(a.max) ? Math.max(500, Math.min(20000, a.max)) : 8000, diag: a.diag === true };
    /* un site cherché par son nom, parmi les onglets et l'historique (l'extension ne rend que ce qui porte ce nom) */
    case 'chercher': { const q = typeof a.q === 'string' ? a.q.replace(/\s+/g, ' ').trim() : ''; if (q.length < 3 || q.length > 60) throw new Error('un nom de 3 à 60 caractères'); return { q: q }; }
    case 'defiler': if (!SENS.has(a.sens)) throw new Error('un sens : bas, haut, début ou fin'); return { sens: a.sens };
    case 'aller': {
      const u = String(a.url || ''); let x = null; try { x = new URL(u); } catch (e) { }
      if (!x || !/^https?:$/.test(x.protocol) || u.length > 2000 || x.username || x.password) throw new Error('une adresse http:// ou https://, sans identifiant');
      return { url: x.href, nouvel: a.nouvel === true, reprendre: a.reprendre === true, memeSite: a.memeSite === true };
    }
    /* l'agent (extension 0.4.0) : la page vue pour l'IA, puis un geste sur l'élément n */
    case 'voir': return {};
    /* (extension 0.4.1) l'arrêt de la tâche : la frappe en cours s'arrête au caractère suivant */
    case 'arreter': return {};
    case 'agir': {
      if (!Number.isInteger(a.ref) || a.ref < 1 || a.ref > 400 || !GESTES.has(a.faire)) throw new Error('quel geste, sur quel élément ?');
      if (a.valeur != null && (typeof a.valeur !== 'string' || a.valeur.length > 4000)) throw new Error('une valeur de 4 000 caractères au plus');
      if (a.faire === 'touche' && !TOUCHES.has(a.touche)) throw new Error('une touche : Enter, Tab, Escape, ArrowDown, ArrowUp, Backspace ou espace');
      return { ref: a.ref, faire: a.faire, valeur: typeof a.valeur === 'string' ? a.valeur : '', coche: a.coche === true, touche: a.faire === 'touche' ? a.touche : '', accorde: a.accorde === true };
    }
    case 'cliquer': if (!Number.isInteger(a.i) || a.i < 0 || a.i > 500 || !txt(a.texte, 80)) throw new Error('quel bouton ?'); return { i: a.i, texte: a.texte };
    case 'remplir': {
      if (!Array.isArray(a.champs) || !a.champs.length || a.champs.length > 80) throw new Error('quels champs ?');
      return { champs: a.champs.map(c => { if (!c || !Number.isInteger(c.i) || c.i < 0 || c.i > 500 || !txt(c.etiquette, 80) || typeof c.valeur !== 'string' || c.valeur.length > 4000) throw new Error('un champ mal formé'); return { i: c.i, etiquette: c.etiquette, valeur: c.valeur }; }) };
    }
  }
  throw new Error('commande inconnue');
}

/* les trames WebSocket (RFC 6455) : du client, masquées ; vers lui, non masquées ; les fragments rassemblés */
function trame(op, donnees) {
  const d = Buffer.isBuffer(donnees) ? donnees : Buffer.from(String(donnees), 'utf8'), n = d.length; let h;
  if (n < 126) h = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([h, d]);
}
function lireTrame(b) {
  if (b.length < 2) return null;
  const fin = !!(b[0] & 0x80), op = b[0] & 0x0f, masque = !!(b[1] & 0x80); let n = b[1] & 0x7f, p = 2;
  if (n === 126) { if (b.length < 4) return null; n = b.readUInt16BE(2); p = 4; }
  else if (n === 127) { if (b.length < 10) return null; const g = b.readBigUInt64BE(2); if (g > BigInt(MAX_TRAME)) return { mauvaise: true }; n = Number(g); p = 10; }
  if (!masque || n > MAX_TRAME) return { mauvaise: true };
  if (b.length < p + 4 + n) return null;
  const m = b.subarray(p, p + 4), d = Buffer.alloc(n);
  for (let i = 0; i < n; i++) d[i] = b[p + 4 + i] ^ m[i & 3];
  return { fin: fin, op: op, donnees: d, taille: p + 4 + n };
}

/* `lire()` rend ce qui est gardé ({ origine, empreinte } ou null) ; `garder(o)` l'écrit (null : l'oublie) */
function lien(o) {
  o = o || {};
  const port = Number.isInteger(o.port) && o.port > 1023 && o.port < 65536 ? o.port : PORT_DEFAUT;
  let serveur = null, ecoute = null, client = null, code = null, auto = 0, n = 0, propose = 0, battement = null;
  /* (11/12/2026) un signe de vie vers l'extension reliée, toutes les 20 s (`o.vivant`, en ms) : son navigateur l'endort après
     30 s sans rien, et ferme sa connexion ; un message reçu la tient éveillée, quelle que soit sa version (elle l'ignore) */
  const periode = Number.isInteger(o.vivant) && o.vivant > 0 ? o.vivant : VIVANT;
  const AUTO = new Set((Array.isArray(o.auto) ? o.auto : []).map(x => String(x).replace(/\/$/, '')));
  const attentes = new Map(), recus = [];
  const garde = () => { try { const g = o.lire ? o.lire() : null; return g && typeof g.empreinte === 'string' && typeof g.origine === 'string' ? g : null; } catch (e) { return null; } };
  const envoyer = (c, obj) => { try { c.socket.write(trame(1, JSON.stringify(obj))); } catch (e) { } };
  const fermer = (c, raison) => { if (raison) envoyer(c, { type: 'refus', raison: raison }); try { c.socket.write(trame(8, Buffer.alloc(0))); c.socket.end(); } catch (e) { } setTimeout(() => { try { c.socket.destroy(); } catch (e) { } }, 300); };
  const lacher = raison => { for (const [id, a] of attentes) { clearTimeout(a.t); a.ko(new Error(raison)); attentes.delete(id); } };

  /* relié : un jeton neuf, son empreinte gardée avec l'origine ; la connexion d'avant cède sa place */
  function appaire(c) {
    code = null; auto = 0;
    const jeton = crypto.randomBytes(32).toString('hex');
    if (o.garder) o.garder({ origine: c.origine, empreinte: empreinte(jeton), depuis: Date.now() });
    c.ok = true; if (client && client !== c) fermer(client); client = c;
    envoyer(c, { type: 'appaire', jeton: jeton });
    if (o.relie) { try { o.relie(); } catch (e) { } }
  }
  function message(c, m) {
    if (o.essai) { recus.push(JSON.stringify(m).slice(0, 40000)); if (recus.length > 80) recus.shift(); }
    if (!m || typeof m !== 'object') return;
    /* (04/12/2026) la version qu'elle dit en se présentant : une extension d'avant l'agent (0.4.0) ne sait pas lire la page */
    if (typeof m.version === 'string' && /^\d+(\.\d+){0,3}$/.test(m.version)) c.version = m.version;
    if (m.type === 'appairer') {
      const ok = code && Date.now() < code.fin && typeof m.code === 'string' && egal(m.code, code.valeur);
      if (!ok) { if (code && ++code.essais >= ESSAIS_CODE) code = null; return fermer(c, code ? 'Ce code ne va pas : vérifiez les 6 chiffres que Blue montre.' : 'Demandez un nouveau code à Blue : « relie mon navigateur ».'); }
      return appaire(c);
    }
    /* l'extension de Blue, pas encore reliée, se présente seule : reliée seulement pendant les minutes qui suivent le
       « Relier » validé dans Blue, et seulement si son origine est la sienne ; sinon, fermée sans bruit (elle réessaiera),
       et une autre extension apprend qu'il lui faut le code */
    if (m.type === 'decouverte') {
      /* (11/12/2026) déjà reliée, elle se présente une seconde fois (deux essais partis ensemble) : rien à faire, et surtout pas la fermer */
      if (c.ok) return;
      if (!AUTO.has(c.origine)) return fermer(c, 'Entrez dans cette fenêtre le code que Blue montre (« relie mon navigateur »).');
      /* hors de ces minutes : fermée, et Blue propose de la relier (une fois par dix minutes au plus, `o.decouverte`) */
      if (!auto || Date.now() > auto) { if (o.decouverte && Date.now() - propose > 10 * 60000) { propose = Date.now(); try { o.decouverte(); } catch (e) { } } return fermer(c); }
      return appaire(c);
    }
    if (m.type === 'bonjour') {
      const g = garde();
      if (!g || typeof m.jeton !== 'string' || g.origine !== c.origine || !egal(empreinte(m.jeton), g.empreinte)) return fermer(c, 'Ce navigateur n\'est plus relié à Blue : demandez-lui un nouveau code (« relie mon navigateur »).');
      c.ok = true; if (client && client !== c) fermer(client); client = c;
      envoyer(c, { type: 'bienvenue' });
      return;
    }
    if (!c.ok) return fermer(c, 'non relié');
    if (m.type === 'reponse' && typeof m.id === 'string' && attentes.has(m.id)) {
      const a = attentes.get(m.id); attentes.delete(m.id); clearTimeout(a.t);
      if (m.ok) a.ok(m.resultat); else a.ko(new Error(String(m.erreur || 'le navigateur n\'a pas pu le faire').slice(0, 300)));
    }
  }

  function brancher(req, socket) {
    const origine = String(req.headers.origin || ''), hote = String(req.headers.host || ''), cle = req.headers['sec-websocket-key'];
    if (req.url !== '/navigateur' || !ORIGINE.test(origine) || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(hote) || !cle || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
    const accepte = crypto.createHash('sha1').update(cle + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accepte + '\r\n\r\n');
    const c = { origine: origine.replace(/\/$/, ''), socket: socket, ok: false };
    let tampon = Buffer.alloc(0), morceaux = null;
    /* présenté dans les 10 s, ou fermé */
    const presente = setTimeout(() => { if (!c.ok) fermer(c); }, 10000);
    socket.on('data', d => {
      tampon = Buffer.concat([tampon, d]);
      if (tampon.length > MAX_TRAME + 16) { socket.destroy(); return; }
      for (;;) {
        const t = lireTrame(tampon); if (!t) break;
        if (t.mauvaise) { socket.destroy(); return; }
        tampon = tampon.subarray(t.taille);
        if (t.op === 8) { fermer(c); return; }
        if (t.op === 9) { try { socket.write(trame(10, t.donnees)); } catch (e) { } continue; }
        if (t.op === 10) continue;
        if (t.op === 1 || t.op === 0) {
          morceaux = t.op === 1 ? [t.donnees] : morceaux ? morceaux.concat([t.donnees]) : null;
          if (!morceaux) { socket.destroy(); return; }
          if (!t.fin) continue;
          const texte = Buffer.concat(morceaux).toString('utf8'); morceaux = null;
          let m = null; try { m = JSON.parse(texte); } catch (e) { continue; }
          message(c, m);
        }
      }
    });
    socket.on('close', () => { clearTimeout(presente); if (client === c) { client = null; lacher('le navigateur s\'est déconnecté'); } });
    socket.on('error', () => { });
  }

  return {
    port: port,
    /* écouter (une fois) ; rend une promesse, rejetée si le port est pris */
    demarrer() {
      if (ecoute) return ecoute;
      serveur = http.createServer((req, res) => { res.writeHead(404); res.end(); });
      serveur.on('upgrade', brancher);
      battement = setInterval(() => { if (client && client.ok) envoyer(client, { type: 'vivant' }); }, periode); if (battement.unref) battement.unref();
      ecoute = new Promise((ok, ko) => { serveur.once('error', e => { ecoute = null; ko(new Error(e && e.code === 'EADDRINUSE' ? 'le port ' + port + ' est déjà pris sur cet ordinateur' : String(e && e.message || e))); }); serveur.listen(port, '127.0.0.1', () => ok(port)); });
      return ecoute;
    },
    arreter() { lacher('Blue s\'arrête'); clearInterval(battement); battement = null; if (client) fermer(client); client = null; if (serveur) serveur.close(); serveur = null; ecoute = null; },
    etat() { return { relie: !!(client && client.ok), appaire: !!garde(), ecoute: !!ecoute, port: port, attente: !!(auto && Date.now() < auto), version: client && client.ok ? client.version || '' : '' }; },
    /* le « Relier » validé dans Blue : 5 minutes pendant lesquelles l'extension de Blue se relie seule ; et un code pour une autre */
    appairer(ms) { const fin = Date.now() + (Number.isInteger(ms) && ms > 0 && ms <= 30 * 60000 ? ms : DUREE_CODE); auto = fin; code = { valeur: String(crypto.randomInt(0, 1000000)).padStart(6, '0'), fin: fin, essais: 0 }; return { code: code.valeur, fin: fin }; },
    oublier() { if (o.garder) o.garder(null); code = null; auto = 0; if (client) fermer(client, 'Blue a oublié ce navigateur.'); client = null; lacher('le navigateur a été oublié'); },
    commande(quoi, args, ms) {
      let a; try { a = valider(quoi, args); } catch (e) { return Promise.reject(e); }
      if (!client || !client.ok) return Promise.reject(new Error(garde() ? 'le navigateur n\'est pas relié en ce moment : ouvrez-le (l\'extension « Blue pour le navigateur » se relie seule)' : 'aucun navigateur n\'est relié : installez l\'extension « Blue pour le navigateur », puis dites « relie mon navigateur »'));
      const id = 'c' + (++n), c = client;
      return new Promise((ok, ko) => {
        /* remplir peut ouvrir des listes une à une, et chercher lit l'historique : plus de temps */
        const t = setTimeout(() => { attentes.delete(id); ko(new Error('le navigateur n\'a pas répondu à temps')); }, ms || (quoi === 'remplir' ? DELAI_LONG : DELAI));
        attentes.set(id, { ok: ok, ko: ko, t: t });
        envoyer(c, { type: 'commande', id: id, quoi: quoi, args: a });
      });
    },
    recus: recus
  };
}

/* l'identifiant que Chrome et Edge donnent à une extension dont le manifeste porte une clé publique : les 32 premiers
   chiffres hexadécimaux de son SHA-256, écrits de a à p ; et les origines qu'elle a */
function idDeCle(cle) { if (typeof cle !== 'string' || !cle) return ''; return [...crypto.createHash('sha256').update(Buffer.from(cle, 'base64')).digest('hex').slice(0, 32)].map(x => String.fromCharCode(97 + parseInt(x, 16))).join(''); }
const originesDe = id => id ? ['chrome-extension://' + id, 'extension://' + id] : [];
module.exports = { idDeCle: idDeCle, originesDe: originesDe, lien: lien, valider: valider, trame: trame, lireTrame: lireTrame, PORT_DEFAUT: PORT_DEFAUT, empreinte: empreinte };
