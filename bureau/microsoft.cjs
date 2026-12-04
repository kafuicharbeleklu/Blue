/* Blue sur le bureau : la connexion à Microsoft 365 (Microsoft Graph).

   Sans elle, Blue prépare et la personne valide dans son application (Teams,
   l'agenda, la messagerie). Avec elle, après la même carte, il fait lui-même :
   il lit le vrai calendrier, crée la réunion Teams (les invités reçoivent
   l'invitation), pose un brouillon de courriel dans la boîte. Il n'envoie
   jamais un courriel à la place de la personne.

   L'organisation enregistre une application pour Blue (un client public, sans
   secret : « Applications mobiles et de bureau », adresse de retour
   http://localhost), et son identifiant va dans blue.json :
   « microsoft »: { « client »: « … », « locataire »: « … » }.

   La connexion se fait dans le navigateur de la personne, sur la page de
   Microsoft (code d'autorisation avec PKCE) : Blue ne voit jamais le mot de
   passe. Le retour arrive sur le poste (http://localhost:<port>, écouté le
   temps de la connexion, cinq minutes au plus, et vérifié par un « state »).
   Les jetons restent dans le processus principal : celui d'accès en mémoire,
   celui de renouvellement chiffré par le système (`garder`, `lire` : donnés
   par main.cjs, safeStorage), jamais dans blue.json ni dans la page.

   Un module pour le processus principal, sans dépendance : la vérification du
   bureau le lit seul dans Node, contre un faux service. */
'use strict';
const http = require('http');
const https = require('https');
const crypto = require('crypto');

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ADRESSE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/;
const BASES = { login: 'https://login.microsoftonline.com', graph: 'https://graph.microsoft.com' };
/* ce que Blue demande : le profil, le calendrier (lire, créer une réunion, les disponibilités des invités), les
   brouillons de courriel, les tâches de To Do ; rien d'autre (jamais Mail.Send) */
/* (04/12/2026) Contacts.ReadWrite : une fiche trouvée en ligne, enregistrée dans Outlook */
const DROITS = ['offline_access', 'User.Read', 'Calendars.ReadWrite', 'Mail.ReadWrite', 'Tasks.ReadWrite', 'Contacts.ReadWrite'];
const ATTENTE_CONNEXION = 5 * 60000;

/* le réglage de blue.json : l'identifiant de l'application (un GUID), le locataire (un GUID, un domaine, ou
   « organizations » par défaut : tout compte professionnel) ; rendu { client, locataire, droits }, ou null */
function reglage(o) {
  if (!o || typeof o !== 'object') return null;
  const client = String(o.client || '').trim().toLowerCase(), loc = String(o.locataire || 'organizations').trim().toLowerCase();
  if (!GUID.test(client)) return null;
  if (!(GUID.test(loc) || /^(organizations|common|consumers)$/.test(loc) || /^[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63}){1,5}$/.test(loc))) return null;
  return { client: client, locataire: loc, droits: DROITS.slice() };
}

const b64url = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/* PKCE : un secret d'un seul usage, et son empreinte, que la page de connexion reçoit */
function pkce() { const verifier = b64url(crypto.randomBytes(48)); return { verifier: verifier, challenge: b64url(crypto.createHash('sha256').update(verifier).digest()) }; }
function adresseConnexion(r, o) {
  const q = new URLSearchParams({ client_id: r.client, response_type: 'code', redirect_uri: o.retour, response_mode: 'query', scope: r.droits.join(' '), state: o.state, code_challenge: o.challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  return (o.login || BASES.login) + '/' + r.locataire + '/oauth2/v2.0/authorize?' + q.toString();
}

/* une demande HTTP, bornée (15 s, 6 Mo) ; rend { statut, json, texte } */
function requete(url, o) {
  o = o || {};
  return new Promise((ok, ko) => {
    let u; try { u = new URL(url); } catch (e) { return ko(new Error('adresse illisible')); }
    const corps = o.corps == null ? null : Buffer.isBuffer(o.corps) ? o.corps : Buffer.from(String(o.corps), 'utf8');
    const entetes = Object.assign({}, o.entetes || {}); if (corps) entetes['Content-Length'] = corps.length;
    const rq = (u.protocol === 'https:' ? https : http).request(u, { method: o.methode || 'GET', headers: entetes, timeout: o.delai || 15000 }, rp => {
      const b = []; let n = 0;
      rp.on('data', c => { n += c.length; if (n <= 6e6) b.push(c); });
      rp.on('end', () => { const texte = Buffer.concat(b).toString('utf8'); let json = null; try { json = texte ? JSON.parse(texte) : null; } catch (e) { } ok({ statut: rp.statusCode, json: json, texte: texte }); });
    });
    rq.on('timeout', () => rq.destroy(Object.assign(new Error('délai dépassé'), { code: 'ETIMEDOUT' })));
    rq.on('error', e => ko(Object.assign(new Error('Microsoft est injoignable ; vérifiez votre connexion, puis réessayez'), { reseau: true, detail: e && (e.code || e.message) })));
    if (o.signal) { if (o.signal.aborted) rq.destroy(new Error('arrêté')); else o.signal.addEventListener('abort', () => rq.destroy(new Error('arrêté')), { once: true }); }
    rq.end(corps || undefined);
  });
}

/* une erreur de Graph, dite simplement ; le détail va à la console du processus principal */
function erreurGraph(statut, json) {
  const code = json && json.error && (json.error.code || json.error) || '';
  if (statut === 401) return Object.assign(new Error('votre connexion à Microsoft a expiré ; reconnectez-vous (« connecte-moi à Microsoft 365 »)'), { statut: statut, expire: true });
  if (statut === 403) return Object.assign(new Error('Microsoft refuse cette action : l\'application de Blue n\'en a pas le droit dans votre organisation'), { statut: statut, code: code });
  if (statut === 404) return Object.assign(new Error('Microsoft ne trouve plus cet élément ; il a peut-être été supprimé'), { statut: statut, code: code });
  if (statut === 429) return Object.assign(new Error('Microsoft reçoit trop de demandes ; réessayez dans un moment'), { statut: statut });
  if (statut >= 500) return Object.assign(new Error('le service de Microsoft est en panne ; réessayez dans un moment'), { statut: statut });
  return Object.assign(new Error('Microsoft a refusé la demande (' + statut + (code ? ', ' + String(code).slice(0, 60) : '') + ')'), { statut: statut, code: code });
}

/* la page que le navigateur montre au retour de la connexion */
const page = (titre, texte) => '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blue</title>'
  + '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0d1433;color:#fff;font:17px/1.5 system-ui,sans-serif"><div style="max-width:28rem;padding:2rem;text-align:center"><h1 style="font-size:1.4rem;margin:0 0 .6rem">'
  + titre + '</h1><p style="margin:0;opacity:.85">' + texte + '</p></div></body></html>';

/* Un compte : op = { reglage, bases (essais), ouvrir(url) → Promise, garder(texte | null), lire() → texte | null,
   attente (ms, essais), journal(texte) }. Rend { etat, connecter, annuler, deconnecter, appel, fermer }. */
function compte(op) {
  const R = op.reglage, B = Object.assign({}, BASES, op.bases || {}), journal = op.journal || (() => {});
  const jetons = `${B.login}/${R.locataire}/oauth2/v2.0/token`;
  let acces = '', expire = 0, rafraichir = '', qui = null, enCours = null, renouvellement = null;
  /* ce que le poste a gardé (chiffré) : le jeton de renouvellement de ce client et de ce locataire, et le nom du compte */
  try { const g = JSON.parse(op.lire && op.lire() || 'null'); if (g && g.client === R.client && g.locataire === R.locataire && typeof g.rafraichir === 'string' && g.rafraichir) { rafraichir = g.rafraichir; qui = g.compte && typeof g.compte === 'object' ? { nom: String(g.compte.nom || ''), adresse: String(g.compte.adresse || '') } : null; } } catch (e) { }
  const sauver = () => { try { if (op.garder) op.garder(rafraichir ? JSON.stringify({ client: R.client, locataire: R.locataire, rafraichir: rafraichir, compte: qui }) : null); } catch (e) { journal('garder : ' + (e && e.message || e)); } };
  const poser = j => { acces = String(j.access_token || ''); expire = Date.now() + Math.max(30, +j.expires_in || 3600) * 1000; if (j.refresh_token) rafraichir = String(j.refresh_token); };
  const formulaire = o => new URLSearchParams(o).toString();
  async function echanger(o) {
    const r = await requete(jetons, { methode: 'POST', entetes: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, corps: formulaire(Object.assign({ client_id: R.client, scope: R.droits.join(' ') }, o)) });
    if (r.statut !== 200 || !r.json || !r.json.access_token) {
      const code = r.json && r.json.error || '';
      journal('jeton refusé : ' + r.statut + ' ' + code + ' ' + String(r.json && r.json.error_description || '').slice(0, 200));
      throw Object.assign(new Error(code === 'invalid_grant' ? 'votre connexion à Microsoft a expiré ; reconnectez-vous (« connecte-moi à Microsoft 365 »)' : code === 'invalid_client' || code === 'unauthorized_client' ? 'Microsoft refuse l\'application de Blue : vérifiez son identifiant et qu\'elle est bien un client public (« microsoft », dans les réglages)' : 'Microsoft a refusé la connexion (' + (code || r.statut) + ')'), { expire: code === 'invalid_grant', code: code });
    }
    poser(r.json); return r.json;
  }
  /* un jeton d'accès valable : renouvelé une minute avant sa fin, une seule demande à la fois */
  async function jeton(force) {
    if (!force && acces && Date.now() < expire - 60000) return acces;
    if (!rafraichir) throw Object.assign(new Error('vous n\'êtes pas connecté à Microsoft 365 ; dites « connecte-moi à Microsoft 365 »'), { expire: true });
    if (!renouvellement) renouvellement = echanger({ grant_type: 'refresh_token', refresh_token: rafraichir }).then(() => { sauver(); }, e => { if (e.expire) { acces = ''; rafraichir = ''; qui = null; sauver(); } throw e; }).finally(() => { renouvellement = null; });
    await renouvellement; return acces;
  }
  /* un appel à Graph (JSON) ; un 401 renouvelle le jeton une fois ; `corps` : un objet, ou rien */
  async function appel(methode, chemin, corps, o) {
    o = o || {};
    for (let essai = 0; ; essai++) {
      const j = await jeton(essai > 0);
      const r = await requete(B.graph + '/v1.0' + chemin, { methode: methode, signal: o.signal, delai: o.delai, entetes: Object.assign({ Authorization: 'Bearer ' + j, Accept: 'application/json' }, corps == null ? {} : { 'Content-Type': 'application/json' }, o.entetes || {}), corps: corps == null ? null : JSON.stringify(corps) });
      if (r.statut === 401 && essai === 0) continue;
      if (r.statut >= 200 && r.statut < 300) return r.json;
      journal('Graph ' + methode + ' ' + chemin.split('?')[0] + ' : ' + r.statut + ' ' + String(r.texte || '').slice(0, 300));
      const e = erreurGraph(r.statut, r.json); if (e.expire) { acces = ''; } throw e;
    }
  }
  function annuler(pourquoi) { if (enCours) enCours.fin(new Error(pourquoi || 'la connexion a été abandonnée')); }
  /* la connexion : le navigateur s'ouvre sur la page de Microsoft ; le retour arrive ici, sur le poste */
  function connecter() {
    annuler('une nouvelle connexion a commencé');
    const p = pkce(), state = b64url(crypto.randomBytes(24)), serveurs = [];
    let fini = false, minuterie = null, retour = '';
    const promesse = new Promise((ok, ko) => {
      const fin = (e, v) => { if (fini) return; fini = true; clearTimeout(minuterie); serveurs.forEach(s => { try { s.close(); } catch (x) { } }); enCours = null; if (e) ko(e); else ok(v); };
      enCours = { fin: fin };
      const repondre = (rs, code, titre, texte) => { rs.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' }); rs.end(page(titre, texte)); };
      const recevoir = async (rq, rs) => {
        let u; try { u = new URL(rq.url, 'http://localhost'); } catch (e) { return repondre(rs, 400, 'Adresse illisible', ''); }
        if (rq.method !== 'GET' || u.pathname !== '/') return repondre(rs, 404, 'Rien ici', '');
        /* seul le retour de cette connexion compte : son « state », à l'identique */
        const s = u.searchParams.get('state') || '';
        if (s.length !== state.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(state))) return repondre(rs, 400, 'Cette page ne vient pas de la connexion en cours', 'Revenez à Blue et recommencez : « connecte-moi à Microsoft 365 ».');
        if (fini) return repondre(rs, 400, 'Cette connexion est déjà terminée', 'Vous pouvez fermer cet onglet.');
        const refus = u.searchParams.get('error');
        if (refus) { repondre(rs, 200, 'La connexion n\'a pas abouti', 'Vous pouvez fermer cet onglet et revenir à Blue.'); journal('connexion refusée : ' + refus + ' ' + String(u.searchParams.get('error_description') || '').slice(0, 200)); return fin(new Error(refus === 'access_denied' ? 'vous avez refusé la connexion, ou votre organisation ne permet pas cette application' : 'Microsoft a refusé la connexion (' + refus.slice(0, 40) + ')')); }
        const code = u.searchParams.get('code'); if (!code) return repondre(rs, 400, 'Il manque le code de connexion', 'Revenez à Blue et recommencez.');
        try {
          await echanger({ grant_type: 'authorization_code', code: code, redirect_uri: retour, code_verifier: p.verifier });
          let moi = null; try { moi = await appel('GET', '/me?$select=displayName,mail,userPrincipalName'); } catch (e) { }
          qui = { nom: String(moi && moi.displayName || '').slice(0, 120), adresse: String(moi && (moi.mail || moi.userPrincipalName) || '').slice(0, 254) };
          sauver();
          repondre(rs, 200, 'C\'est fait', 'Vous êtes connecté. Vous pouvez fermer cet onglet et revenir à Blue.'); fin(null, Object.assign({}, qui));
        } catch (e) { repondre(rs, 200, 'La connexion n\'a pas abouti', 'Vous pouvez fermer cet onglet et revenir à Blue.'); fin(e); }
      };
      /* écouté sur le poste seulement, le temps de la connexion ; « localhost » y mène en IPv4 ou en IPv6 selon le système */
      const s4 = http.createServer(recevoir); serveurs.push(s4);
      s4.once('error', e => fin(new Error('le poste n\'a pas pu écouter le retour de la connexion (' + (e.code || e.message) + ')')));
      s4.listen(0, '127.0.0.1', () => {
        const port = s4.address().port; retour = 'http://localhost:' + port;
        const s6 = http.createServer(recevoir); s6.once('error', () => { }); try { s6.listen(port, '::1'); serveurs.push(s6); } catch (e) { }
        const attente = typeof op.attente === 'function' ? op.attente() : op.attente;
        minuterie = setTimeout(() => fin(new Error('la connexion n\'a pas été terminée à temps ; recommencez quand vous voulez')), attente > 0 ? attente : ATTENTE_CONNEXION);
        const url = adresseConnexion(R, { retour: retour, state: state, challenge: p.challenge, login: B.login });
        Promise.resolve().then(() => op.ouvrir(url)).catch(e => fin(e instanceof Error ? e : new Error(String(e))));
      });
    });
    return { fin: promesse, adresse: () => retour };
  }
  function deconnecter() { annuler('déconnecté'); acces = ''; expire = 0; rafraichir = ''; qui = null; sauver(); return true; }
  return {
    etat: () => ({ connecte: !!rafraichir, compte: rafraichir && qui ? Object.assign({}, qui) : null, enCours: !!enCours }),
    connecter: connecter, annuler: annuler, deconnecter: deconnecter, appel: appel, fermer: () => annuler('les réglages ont changé')
  };
}

/* ---- ce que Graph rend, et ce qu'on lui envoie ---- */
const instantUTC = x => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?/.exec(x && x.dateTime || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : NaN; };
/* un événement du calendrier (demandé en UTC), dans la forme de l'agenda de Blue : { debut, fin, journee, titre, lieu,
   invites, lien } ; `lienReunion` (agenda.cjs) ne garde qu'un lien https vers un service de réunion connu. Un jour
   entier est une date, pas un instant : minuit sur le poste, quel que soit le fuseau où il a été créé. */
function evenementDe(g, lienReunion) {
  if (!g || typeof g !== 'object' || g.isCancelled) return null;
  let debut = instantUTC(g.start), fin = instantUTC(g.end); if (!isFinite(debut)) return null;
  const journee = !!g.isAllDay;
  if (journee) {
    const jour = t => { const d = new Date(t + 12 * 36e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); };
    debut = jour(debut); fin = isFinite(fin) ? Math.max(jour(fin), debut + 864e5 - 36e5) : debut + 864e5;
  } else if (!isFinite(fin) || fin < debut) fin = debut;
  const invites = [], ajouter = a => { a = String(a && a.emailAddress && a.emailAddress.address || '').trim(); if (ADRESSE.test(a) && a.length <= 254 && invites.length < 50 && !invites.some(x => x.toLowerCase() === a.toLowerCase())) invites.push(a); };
  ajouter(g.organizer); (Array.isArray(g.attendees) ? g.attendees : []).forEach(ajouter);
  const lieu = String(g.location && g.location.displayName || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { debut: debut, fin: fin, journee: journee, titre: String(g.subject || '').replace(/\s+/g, ' ').trim().slice(0, 200) || '(sans titre)', lieu: lieu,
    invites: invites, lien: lienReunion ? lienReunion([g.onlineMeeting && g.onlineMeeting.joinUrl, g.onlineMeetingUrl]) : '' };
}
const isoUTC = ms => new Date(ms).toISOString().slice(0, 19);
/* la période du calendrier : ses événements, répétitions dépliées, en UTC */
const cheminCalendrier = (de, a) => '/me/calendarView?startDateTime=' + encodeURIComponent(isoUTC(de) + 'Z') + '&endDateTime=' + encodeURIComponent(isoUTC(a) + 'Z')
  + '&$select=subject,start,end,isAllDay,isCancelled,location,organizer,attendees,onlineMeeting,onlineMeetingUrl&$orderby=start/dateTime&$top=250';
/* une réunion à créer, depuis ce que reunion.js a validé ({ quoi, sujet, debut, fin, invites }) : en UTC ; une réunion
   Teams est une réunion en ligne du calendrier (les invités reçoivent l'invitation, avec son lien) */
function corpsReunion(r) {
  const o = { subject: r.sujet || 'Réunion', start: { dateTime: isoUTC(r.debut), timeZone: 'UTC' }, end: { dateTime: isoUTC(r.fin), timeZone: 'UTC' },
    attendees: (r.invites || []).map(a => ({ emailAddress: { address: a }, type: 'required' })) };
  if (r.quoi === 'teams') { o.isOnlineMeeting = true; o.onlineMeetingProvider = 'teamsForBusiness'; }
  return o;
}
/* un brouillon de courriel, depuis ce que courriel.cjs a validé ({ a, objet, corps }) ; une pièce jointe (3 Mo au plus par cette voie) */
const corpsBrouillon = m => ({ subject: m.objet || '', body: { contentType: 'text', content: m.corps || '' }, toRecipients: (m.a || []).map(a => ({ emailAddress: { address: a } })) });
const corpsPiece = (nom, type, donnees) => ({ '@odata.type': '#microsoft.graph.fileAttachment', name: nom, contentType: type || 'application/octet-stream', contentBytes: donnees.toString('base64') });
const PIECE_MAX = 3e6;
/* une pièce jointe de plus de 3 Mo : une session de téléversement (Graph la crée sur le brouillon), puis le fichier par
   morceaux de 3 200 Kio (un multiple de 320 Kio, sous les 4 Mo par envoi). L'adresse de la session porte son propre
   droit : Blue n'y envoie jamais son jeton, et seulement si `permise(url)` l'accepte (Outlook, chez Microsoft) */
const MORCEAU = 320 * 1024 * 10;
const corpsSession = (nom, taille) => ({ AttachmentItem: { attachmentType: 'file', name: nom, size: taille } });
const HOTES_SESSION = /^(?:outlook\.office\.com|outlook\.office365\.com|graph\.microsoft\.com)$/;
const sessionPermise = u => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && !x.username && !x.password && HOTES_SESSION.test(x.hostname.toLowerCase()); } catch (e) { return false; } };
async function televerser(url, donnees, o) {
  o = o || {};
  if (!(o.permise || sessionPermise)(url)) throw new Error('Microsoft a donné une adresse de téléversement inattendue ; rien n\'est envoyé');
  for (let debut = 0; debut < donnees.length; debut += MORCEAU) {
    const fin = Math.min(donnees.length, debut + MORCEAU) - 1;
    const r = await requete(url, { methode: 'PUT', delai: o.delai || 120000, signal: o.signal, corps: donnees.subarray(debut, fin + 1), entetes: { 'Content-Type': 'application/octet-stream', 'Content-Range': 'bytes ' + debut + '-' + fin + '/' + donnees.length } });
    if (r.statut === 201 || (fin + 1 === donnees.length && r.statut >= 200 && r.statut < 300)) return true;
    if (!(r.statut >= 200 && r.statut < 300)) throw erreurGraph(r.statut, r.json);
  }
  return true;
}

/* ---- To Do : les tâches ---- */
const deux = n => String(n).padStart(2, '0');
/* une échéance est un jour : son jour local, écrit comme Graph l'attend */
const jourTache = ms => { const d = new Date(ms); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()) + 'T00:00:00'; };
function corpsTache(t) {
  const o = { title: String(t.titre).slice(0, 255) };
  if (isFinite(t.echeance) && t.echeance) o.dueDateTime = { dateTime: jourTache(t.echeance), timeZone: 'UTC' };
  if (isFinite(t.rappel) && t.rappel) { o.isReminderOn = true; o.reminderDateTime = { dateTime: isoUTC(t.rappel), timeZone: 'UTC' }; }
  return o;
}
/* une tâche de Graph, pour la page : son titre, son échéance (le jour local), son importance ; ni son corps ni ses pièces */
function tacheDe(g, liste) {
  if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !g.id || g.status === 'completed') return null;
  const m = g.dueDateTime && /^(\d{4})-(\d\d)-(\d\d)/.exec(String(g.dueDateTime.dateTime || ''));
  return { id: g.id.slice(0, 300), titre: String(g.title || '').replace(/\s+/g, ' ').trim().slice(0, 255) || '(sans titre)', echeance: m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null,
    importante: g.importance === 'high', liste: String(liste && liste.displayName || '').slice(0, 120) };
}

/* ---- les disponibilités des invités (getSchedule) ---- */
const corpsDisponibilites = (adresses, de, a) => ({ schedules: adresses, startTime: { dateTime: isoUTC(de), timeZone: 'UTC' }, endTime: { dateTime: isoUTC(a), timeZone: 'UTC' }, availabilityViewInterval: 30 });
/* les créneaux où tous sont libres : en semaine, aux heures de bureau (9 h à 18 h, l'heure du poste), par pas de 30
   minutes, d'au moins `duree` ; occupé, provisoire ou absent compte pour pris ; deux par jour, six en tout au plus */
function creneaux(rep, o) {
  o = o || {};
  const pris = [], erreurs = [], duree = o.duree || 36e5, debutJour = o.debutJour == null ? 9 : o.debutJour, finJour = o.finJour == null ? 18 : o.finJour;
  for (const s of (rep && Array.isArray(rep.value) ? rep.value : [])) {
    if (!s || s.error) { erreurs.push(String(s && s.scheduleId || '')); continue; }
    for (const x of (Array.isArray(s.scheduleItems) ? s.scheduleItems : [])) {
      if (!/^(busy|tentative|oof)$/i.test(String(x && x.status || ''))) continue;
      const d = instantUTC(x.start), f = instantUTC(x.end); if (isFinite(d) && isFinite(f) && f > d) pris.push([d, f]);
    }
  }
  const pas = 30 * 6e4, l = [], parJour = new Map();
  let t = Math.ceil(Math.max(o.de, (o.maintenant || Date.now()) + 15 * 6e4) / pas) * pas;
  for (; t + duree <= o.a && l.length < (o.max || 6); t += pas) {
    const d = new Date(t), j = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    if (t < j + debutJour * 36e5 || t + duree > j + finJour * 36e5) continue;
    if ((parJour.get(j) || 0) >= 2) continue;
    if (pris.some(([a, b]) => a < t + duree && b > t)) continue;
    l.push({ debut: t, fin: t + duree }); parJour.set(j, (parJour.get(j) || 0) + 1);
    t += duree - pas;
  }
  return { creneaux: l, erreurs: erreurs.filter(Boolean) };
}
/* une adresse que Blue ouvre pour montrer un élément créé : https, chez Microsoft seulement */
const HOTES_MICROSOFT = /^(?:outlook\.office\.com|outlook\.office365\.com|outlook\.live\.com|outlook\.cloud\.microsoft|teams\.microsoft\.com|teams\.live\.com|teams\.cloud\.microsoft)$/;
function lienMicrosoft(u) { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && !x.username && !x.password && !x.port && HOTES_MICROSOFT.test(x.hostname.toLowerCase()) ? x.href : ''; } catch (e) { return ''; } }

module.exports = { reglage, pkce, adresseConnexion, compte, evenementDe, cheminCalendrier, corpsReunion, corpsBrouillon, corpsPiece, corpsSession, televerser, sessionPermise, corpsTache, tacheDe, corpsDisponibilites, creneaux, lienMicrosoft, requete, DROITS, PIECE_MAX, MORCEAU, ADRESSE, BASES };
