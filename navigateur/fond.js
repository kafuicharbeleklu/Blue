/* Blue pour le navigateur : le lien entre ce navigateur et Blue, sur le même ordinateur.

   Blue (le bureau) écoute sur 127.0.0.1 ; cette extension s'y relie, se présente par son jeton (reçu une fois, à
   l'appairage, contre le code que Blue montre), puis fait ce que Blue lui demande, dans l'onglet actif : lire la page
   et ses champs (jamais la valeur d'un mot de passe, d'un code ni d'une carte bancaire), remplir des champs, cliquer
   un bouton, faire défiler, ouvrir une adresse, revenir en arrière. Chaque écriture passe d'abord par une carte, dans
   Blue ; ce qu'elle lit va à Blue, sur l'ordinateur, et nulle part ailleurs.

   Depuis la 0.4.2 : le lien tient. Deux essais au même instant (l'alarme, le nouvel essai, la fenêtre d'appairage)
   n'ouvrent qu'une connexion ; une ancienne connexion qui se ferme n'efface plus la nouvelle ; reliée, un signe de vie
   part toutes les 20 s, avant les 30 s d'inactivité après lesquelles le navigateur endort l'extension.

   Depuis la 0.4.1 : Blue tape comme une personne (caractère par caractère, 1,5 s au plus par champ), et l'arrêt de la
   tâche coupe la frappe (« arreter »).

   Depuis la 0.4.0 : l'agent (`pourAgent`) : la page vue pour l'IA, ses éléments numérotés, à travers les composants
   (shadow DOM) et les cadres de la même origine, puis un geste sur l'un d'eux ; un bouton qui engage attend l'accord.

   Depuis la 0.3.0 : retrouver un site par son nom parmi les onglets ouverts et l'historique (« ouvre … » d'un site que
   Blue ne connaît pas encore : seules les pages qui portent ce nom lui sont dites, leur titre et leur adresse sans ses
   paramètres) ; les champs d'un portail (un intitulé posé à côté du champ, une liste déroulante faite maison, une zone
   de texte enrichi) ; ce qui se clique sans être un bouton.

   Chrome, Edge et Firefox (128 et plus) : le même code. Chrome et Edge le font tourner comme service worker, Firefox
   comme page d'événements (« scripts » dans le manifeste) ; tous deux la réveillent par l'alarme ci-dessous. */
const PORT_DEFAUT = 47811, VERSION = chrome.runtime.getManifest().version;
let ws = null, jetonEnvoye = false, reessai = 0, ONGLET_FRAPPE = null, file = Promise.resolve(), vivant = 0;

const reglage = async () => { const r = await chrome.storage.local.get(['port', 'jeton']); return { port: +r.port || PORT_DEFAUT, jeton: r.jeton || '' }; };
const envoyer = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

/* se relier, une connexion à la fois ; `premier` : le message qui part à l'ouverture (le jeton, ou un code d'appairage).
   Pas encore relié (0.3.0, le 02/12/2026 : « pourquoi Blue ne propose pas qu'on valide cela, pour faire simple ? ») :
   l'extension se présente seule (« decouverte ») ; Blue ne la relie que pendant les minutes qui suivent le « Relier »
   que la personne a validé dans Blue, et seulement elle (son identifiant, fixé par la clé du manifeste, que le
   navigateur donne comme origine) ; elle réessaie toutes les 4 s tant qu'elle est éveillée, et l'alarme la réveille */
/* (0.4.2, 11/12/2026) Les essais passent l'un après l'autre (`file`) : l'alarme, le nouvel essai et la fenêtre
   d'appairage, au même instant, ouvraient chacun leur connexion (chacun attendait le réglage avant de voir celle de
   l'autre), et Blue fermait la bonne. Chaque connexion ne parle que pour elle-même (`s`) : une ancienne qui se ferme
   n'efface plus la nouvelle, dont les réponses ne partaient plus (« le navigateur n'a pas répondu à temps »). Reliée, un
   signe de vie part toutes les 20 s : le navigateur endort l'extension après 30 s sans rien, et ferme sa connexion.
   Une connexion que Blue avait accueillie et qui tombe est reprise une fois, une seconde après (jamais en boucle : un
   refus n'est pas repris) ; sinon l'alarme s'en charge. */
function relier(premier) { file = file.then(() => relier1(premier)).catch(() => {}); return file; }
async function relier1(premier) {
  /* un code d'appairage part sur une connexion neuve, dont il est le premier message */
  if (premier && ws) { const v = ws; ws = null; try { v.close(); } catch (e) { } }
  if (ws && ws.readyState <= 1) return;
  const { port, jeton } = await reglage();
  const bonjour = premier || (jeton ? { type: 'bonjour', jeton: jeton, version: VERSION } : { type: 'decouverte', version: VERSION });
  let s = null, accueillie = false;
  try { s = new WebSocket('ws://127.0.0.1:' + port + '/navigateur'); } catch (e) { ws = null; return; }
  ws = s;
  s.onopen = () => { if (ws !== s) return; s.send(JSON.stringify(bonjour)); clearInterval(vivant); vivant = setInterval(() => envoyer({ type: 'vivant' }), 20000); };
  s.onmessage = e => { if (ws !== s) return; let m = null; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && (m.type === 'bienvenue' || m.type === 'appaire')) accueillie = true; recevoir(m).catch(() => {}); };
  s.onclose = () => {
    if (ws !== s) return; ws = null; clearInterval(vivant);
    reglage().then(r => { if (!r.jeton || accueillie) { clearTimeout(reessai); reessai = setTimeout(() => relier(), r.jeton ? 1000 : 4000); } });
  };
  s.onerror = () => {};
}

async function recevoir(m) {
  if (m.type === 'appaire' && typeof m.jeton === 'string') { await chrome.storage.local.set({ jeton: m.jeton }); chrome.runtime.sendMessage({ type: 'etat', relie: true }).catch(() => {}); return; }
  if (m.type === 'refus') { chrome.runtime.sendMessage({ type: 'etat', relie: false, raison: m.raison || '' }).catch(() => {}); return; }
  if (m.type === 'bienvenue') { chrome.runtime.sendMessage({ type: 'etat', relie: true }).catch(() => {}); return; }
  if (m.type !== 'commande' || typeof m.id !== 'string') return;
  try { envoyer({ type: 'reponse', id: m.id, ok: true, resultat: await faire(m.quoi, m.args || {}) }); }
  catch (e) { envoyer({ type: 'reponse', id: m.id, ok: false, erreur: String(e && e.message || e).slice(0, 300) }); }
}

/* l'onglet actif de la dernière fenêtre du navigateur */
async function onglet() {
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!t) throw new Error('aucun onglet n\'est ouvert');
  return t;
}
async function dansLOnglet(t, quoi, args, fn) {
  if (!/^(https?|file):/.test(t.url || '')) throw new Error('cette page ne se lit pas (une page du navigateur lui-même)');
  /* Firefox peut avoir installé l'extension sans l'accès aux pages : la personne l'accorde dans sa fenêtre */
  if (chrome.permissions && chrome.permissions.contains && !(await chrome.permissions.contains({ origins: ['<all_urls>'] }).catch(() => true))) throw new Error('ce navigateur n\'a pas encore permis à l\'extension de lire les pages : ouvrez sa fenêtre (l\'icône de Blue) et cliquez « Permettre l\'accès aux pages »');
  /* l'onglet où il tape, pour que l'arrêt de la tâche y coupe la frappe (0.4.1) */
  if (quoi === 'remplir' || quoi === 'agir') ONGLET_FRAPPE = t.id;
  let r; try { r = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: fn || dansLaPage, args: [quoi, args] }); }
  catch (e) { throw new Error('cette page ne se lit pas (' + String(e && e.message || e).slice(0, 80) + ')'); }
  const x = r && r[0] ? r[0].result : null;
  if (x && x.erreur) throw new Error(x.erreur);
  return x;
}

/* Un site retrouvé par son nom (« ouvre … » d'un site que Blue ne connaît pas) : parmi les onglets ouverts, puis
   l'historique des six derniers mois. Tout se compare ici, dans l'extension : seules les pages qui portent ce nom
   partent vers Blue (cinq au plus, une par site), leur titre et leur adresse sans paramètres ni ancre (ils peuvent
   porter un jeton de session). Le nom se lit sans accents ni majuscules, collé ou non ; un mot d'au moins cinq
   lettres se reconnaît à ses cinq premières (« servis » dicté pour « servix »). */
async function chercher(q) {
  const norme = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mots = norme(q).split(/[^a-z0-9]+/).filter(Boolean), colle = mots.join('');
  if (colle.length < 3) return { pages: [] };
  const note = (titre, url) => {
    let x = null; try { x = new URL(url); } catch (e) { return 0; }
    if (!/^https?:$/.test(x.protocol) || x.username || x.password) return 0;
    const plein = norme(titre + ' ' + x.hostname + ' ' + x.pathname).replace(/[^a-z0-9]+/g, ' '), serre = plein.replace(/ /g, '');
    if (serre.includes(colle)) return 3;
    if (mots.every(m => serre.includes(m))) return 2;
    return mots.every(m => /^\d+$/.test(m) ? serre.includes(m) : m.length >= 5 ? plein.split(' ').some(w => w.startsWith(m.slice(0, 5))) : plein.split(' ').includes(m)) ? 1 : 0;
  };
  const propre = url => { const x = new URL(url); return x.origin + x.pathname; };
  const sites = new Map();
  const voir = (titre, url, ouvert, visites) => {
    const n = note(titre, url); if (!n) return;
    const cle = new URL(url).origin, poids = n * 1e6 + (ouvert ? 5e5 : 0) + Math.min(4e5, visites || 0), d = sites.get(cle);
    if (!d || poids > d.poids) sites.set(cle, { titre: String(titre || '').replace(/\s+/g, ' ').trim().slice(0, 80), url: propre(url).slice(0, 300), ouvert: !!ouvert || !!(d && d.ouvert), poids: poids });
    else if (ouvert) d.ouvert = true;
  };
  for (const o of await chrome.tabs.query({})) voir(o.title, o.url, true, 0);
  let sansHistorique = false;
  try { for (const h of await chrome.history.search({ text: '', startTime: Date.now() - 180 * 864e5, maxResults: 3000 })) voir(h.title, h.url, false, (h.typedCount || 0) * 3 + (h.visitCount || 0)); }
  catch (e) { sansHistorique = true; }
  return { pages: [...sites.values()].sort((x, y) => y.poids - x.poids).slice(0, 5).map(x => ({ titre: x.titre, url: x.url, ouvert: x.ouvert })), sansHistorique: sansHistorique };
}

async function faire(quoi, a) {
  /* chercher un site ne demande pas d'onglet actif */
  if (quoi === 'chercher') return chercher(String(a.q || ''));
  const t = await onglet();
  if (quoi === 'onglet') return { titre: t.title || '', url: t.url || '' };
  if (quoi === 'aller') {
    const u = String(a.url || ''); if (!/^https?:\/\//i.test(u)) throw new Error('une adresse commence par http:// ou https://');
    /* la fenêtre du navigateur vient devant (si le système le permet) : la personne a demandé à voir cette page */
    const devant = id => chrome.windows.update(id, { focused: true }).catch(() => {});
    /* `reprendre` : un onglet déjà ouvert sur cette adresse (son ancre à part) revient devant, au lieu d'un deuxième */
    if (a.reprendre) {
      const sansAncre = x => String(x || '').split('#')[0], l = await chrome.tabs.query({});
      const deja = l.find(o => sansAncre(o.url) === sansAncre(u)) || l.find(o => sansAncre(o.url).startsWith(sansAncre(u)) && /\/$/.test(sansAncre(u)));
      if (deja) { await chrome.tabs.update(deja.id, { active: true }); await devant(deja.windowId); return { url: deja.url, onglet: deja.id, deja: true }; }
    }
    /* `memeSite` : une recherche sur un site déjà ouvert se fait dans son onglet (l'onglet actif s'il est de ce site, sinon
       le premier qui l'est), jamais à la place d'une autre page ; sans onglet de ce site, un nouveau */
    if (a.memeSite) {
      const origine = x => { try { return new URL(x).origin; } catch (e) { return ''; } }, o = origine(u), l = await chrome.tabs.query({});
      const deja = (origine(t.url) === o ? t : null) || l.find(x => origine(x.url) === o);
      if (deja) { await chrome.tabs.update(deja.id, { url: u, active: true }); await devant(deja.windowId); return { url: u, onglet: deja.id, deja: true }; }
    }
    if (a.nouvel || a.reprendre || a.memeSite) { const n = await chrome.tabs.create({ url: u }); await devant(n.windowId); return { url: u, onglet: n.id }; }
    await chrome.tabs.update(t.id, { url: u }); await devant(t.windowId); return { url: u };
  }
  if (quoi === 'precedent') { await chrome.tabs.goBack(t.id); return { fait: true }; }
  if (quoi === 'suivant') { await chrome.tabs.goForward(t.id); return { fait: true }; }
  if (quoi === 'recharger') { await chrome.tabs.reload(t.id); return { fait: true }; }
  /* (0.4.1) l'arrêt de la tâche : la frappe en cours dans l'onglet où elle tape s'arrête au caractère suivant */
  if (quoi === 'arreter') {
    const id = ONGLET_FRAPPE || t.id;
    await chrome.scripting.executeScript({ target: { tabId: id }, func: () => { globalThis.__blueArret = Date.now(); } }).catch(() => {});
    return { fait: true };
  }
  if (['lire', 'remplir', 'cliquer', 'defiler'].includes(quoi)) return dansLOnglet(t, quoi, a);
  /* l'agent (0.4.0) : la page vue pour l'IA, puis un geste sur un de ses éléments, par son numéro */
  if (quoi === 'voir' || quoi === 'agir') return Object.assign(await dansLOnglet(t, quoi, a, pourAgent) || {}, { onglet: t.id });
  throw new Error('je ne sais pas faire « ' + String(quoi).slice(0, 30) + ' » dans le navigateur');
}

/* Ce qui s'exécute dans la page : une seule fonction, entière (le navigateur l'y copie). Les champs et les boutons se
   retrouvent par leur rang dans la même liste, vérifié par leur intitulé : la page a changé, rien n'est touché.

   Un portail (0.3.0) : l'intitulé d'un champ est souvent posé à côté de lui, sans lien (`voisin`) ; une liste
   déroulante y est souvent faite maison (un rôle « combobox », ou un champ dans un cadre « select », « combo »,
   « picker »… : `choisir` l'ouvre, y tape la valeur au besoin, puis clique l'option qui porte ce texte) ; une
   description, une zone de texte enrichi (« contenteditable », ou l'éditeur d'un cadre de la même page) ; et ce qui
   se clique n'est pas toujours un bouton (un rôle, un « ng-click », un curseur en forme de main). */
async function dansLaPage(quoi, a) {
  const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  /* un secret : un mot de passe, un code à usage unique, une carte bancaire ; sa valeur ne se lit ni ne s'écrit jamais */
  const secret = el => el.type === 'password' || /(?:^|\s)(?:current-password|new-password|one-time-code|cc-[a-z-]+)(?:\s|$)/.test(el.autocomplete || '') || /mot.?de.?passe|passw|pwd|\bpin\b|cvv|cvc|crypto|code.?secret|num[ée]ro.?de.?carte|card.?number/i.test([el.name, el.id, el.getAttribute('aria-label'), el.placeholder].join(' '));
  const net = s => String(s || '').replace(/\s+/g, ' ').trim();
  const norme = s => net(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  /* l'éditeur d'un cadre de la même page (son corps se modifie) */
  const corpsRiche = el => { if (el.tagName !== 'IFRAME') return null; try { const d = el.contentDocument; return d && d.body && (d.designMode === 'on' || d.body.isContentEditable) ? d.body : null; } catch (e) { return null; } };
  const riche = el => el.tagName === 'IFRAME' ? !!corpsRiche(el) : el.isContentEditable && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  const CADRE = '[role=combobox], [class*="combo" i], [class*="select" i], [class*="dropdown" i], [class*="picker" i], [class*="lookup" i], [class*="autocomplete" i]';
  const cadre = el => { const w = el.parentElement && el.parentElement.closest(CADRE); if (!w) return null; let n = 0, p = el; while (p && p !== w) { p = p.parentElement; n++; } return n <= 3 ? w : null; };
  /* une liste faite maison : 2 quand son rôle le dit, 1 quand seul son cadre le laisse penser, 0 sinon */
  const liste = el => {
    if (/^(?:SELECT|TEXTAREA|IFRAME)$/.test(el.tagName) || riche(el)) return 0;
    const r = el.getAttribute('role');
    if (r === 'combobox' || r === 'listbox' || el.getAttribute('aria-haspopup') === 'listbox' || el.getAttribute('aria-autocomplete')) return 2;
    return el.tagName === 'INPUT' && !['checkbox', 'radio', 'date', 'time', 'number', 'email', 'tel', 'password'].includes(el.type) && cadre(el) ? 1 : 0;
  };
  /* les champs, dans l'ordre de la page ; d'un cadre et de son champ, le champ seul */
  const champs = () => {
    const l = [...document.querySelectorAll('input, textarea, select, [role=combobox], [role=listbox], [contenteditable], iframe')].filter(el => {
      if (!visible(el)) return false;
      if (el.tagName === 'IFRAME') return !!corpsRiche(el);
      if (/^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return !['hidden', 'submit', 'button', 'reset', 'image', 'file'].includes(el.type) && !el.disabled && (!el.readOnly || liste(el) > 0);
      if (el.hasAttribute('contenteditable')) return el.isContentEditable && !(el.parentElement && el.parentElement.isContentEditable);
      /* un rôle de liste sur un cadre : seulement celui qui prend le clavier (une liste d'options déjà ouverte n'est pas un champ) */
      return el.getAttribute('role') === 'combobox' || (el.tabIndex >= 0 && el.hasAttribute('tabindex') && el.getAttribute('aria-disabled') !== 'true');
    });
    return l.filter(el => !l.some(x => x !== el && el.contains(x))).slice(0, 80);
  };
  /* l'intitulé posé à côté, sans lien avec le champ : le texte court qui le précède de plus près, dans un des quatre
     cadres qui l'entourent (un frère d'avant qui ne porte lui-même aucun champ) ; sinon, plus loin, un élément
     « d'intitulé » (label, légende, une classe qui le dit) qu'aucun autre champ ne sépare de lui */
  const voisin = (el, tous) => {
    for (let p = el.parentElement, enfant = el, n = 0; p && n < 4 && p !== document.body; n++, enfant = p, p = p.parentElement) {
      for (let f = enfant.previousSibling; f; f = f.previousSibling) {
        if (f.nodeType === 3) { const t = net(f.nodeValue); if (t) return t.length <= 60 ? t : ''; continue; }
        if (f.nodeType !== 1 || /^(?:SCRIPT|STYLE|BR|HR)$/.test(f.tagName)) continue;
        if (f.matches('input, select, textarea, button, [contenteditable], [role=combobox], [role=listbox]') || f.querySelector('input, select, textarea, button, [contenteditable], [role=combobox], [role=listbox]')) return autre(el, tous);
        if (!visible(f)) continue;
        const t = net(f.innerText); if (t) return t.length <= 60 ? t : autre(el, tous);
      }
    }
    return autre(el, tous);
  };
  const autre = (el, tous) => {
    let p = el.parentElement;
    for (let n = 0; p && n < 5 && p !== document.body; n++, p = p.parentElement) {
      const c = [...p.querySelectorAll('label, legend, dt, th, [class*="label" i], [class*="caption" i], [class*="libel" i], [class*="intitul" i]')].filter(x => !x.contains(el) && !el.contains(x) && (x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) && visible(x) && net(x.innerText).length > 0 && net(x.innerText).length <= 60);
      for (let i = c.length - 1; i >= 0; i--) {
        const x = c[i];
        if (!tous.some(f => f !== el && !x.contains(f) && (x.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) && (f.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))) return net(x.innerText);
      }
      if (c.length) return '';
    }
    return '';
  };
  const etiquette = (el, tous) => {
    let t = '';
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.innerText; }
    if (!t && el.closest('label')) t = el.closest('label').innerText;
    if (!t && el.getAttribute('aria-labelledby')) t = el.getAttribute('aria-labelledby').split(/\s+/).map(i => (document.getElementById(i) || {}).innerText || '').join(' ');
    if (!net(t)) t = el.getAttribute('aria-label') || voisin(el, tous || champs());
    return net(t || el.placeholder || el.title || el.name || el.id).replace(/\s*[*:]+$/, '').slice(0, 80);
  };
  /* sans les mots d'une police d'icônes (« change_history Créer un ticket », le 03/12/2026) */
  const texteBouton = el => { let t = net(el.innerText || el.value || el.getAttribute('aria-label') || el.title); for (const i of el.querySelectorAll('mat-icon, [class*="material-icons" i], [class*="material-symbols" i], i[class*="icon" i]')) { const x = net(i.textContent); if (x && x.length <= 40) t = net(t.replace(x, ' ')); } return t.replace(/^(?:[a-z]+(?:_[a-z]+)+\s+)+/, '').trim().slice(0, 60); };
  /* ce qui se clique : les boutons et les liens, ce qu'un rôle ou un attribut dit cliquable, puis un texte court sous
     un curseur en forme de main ; d'un cadre cliquable et de ce qu'il contient, le plus petit */
  const boutons = () => {
    const l = [...document.querySelectorAll('button, input[type=submit], input[type=button], a[href], [role=button], [role=link], [role=menuitem], [role=tab], [onclick], [ng-click], [data-ng-click]')].filter(el => visible(el) && texteBouton(el));
    const pris = new Set(l);
    const dedans = el => { for (let p = el.parentElement, n = 0; p && n < 8; p = p.parentElement, n++) if (pris.has(p)) return true; return false; };
    let n = 0;
    for (const el of document.querySelectorAll('div, span, li, td, p, h2, h3, h4')) {
      if (++n > 4000) break;
      if (pris.has(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.nodeValue.trim())) continue;
      const t = net(el.innerText); if (!t || t.length > 60 || !visible(el) || getComputedStyle(el).cursor !== 'pointer' || dedans(el)) continue;
      l.push(el); pris.add(el);
    }
    l.sort((x, y) => x === y ? 0 : (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
    return l.filter(el => !l.some(x => x !== el && el.contains(x) && texteBouton(x) === texteBouton(el))).slice(0, 150);
  };
  const type = el => el.tagName === 'SELECT' ? 'liste' : el.tagName === 'TEXTAREA' ? 'zone' : riche(el) ? 'riche' : liste(el) ? 'choix' : (el.type || 'text');
  /* la valeur d'une liste faite maison : le texte de ce qu'elle montre, sans sa flèche */
  const valeur = el => riche(el) ? net((corpsRiche(el) || el).innerText) : el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ? String(el.value || '') : net((el.querySelector('[class*="input" i], [class*="value" i], [class*="selected" i]') || el).innerText).replace(/[\s▾▼▿⌄˅↓]+$/, '');
  if (quoi === 'lire') {
    const c = champs(), b = boutons();
    /* le diagnostic : la forme des champs et de ce qui se clique (balises, rôles, classes), sans aucune valeur */
    if (a.diag) {
      const forme = el => el.tagName.toLowerCase() + (el.type && el.tagName === 'INPUT' ? '[' + el.type + ']' : '') + (el.getAttribute('role') ? ' role=' + el.getAttribute('role') : '') + (el.readOnly ? ' lecture-seule' : '') + (String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className || '').trim() ? ' .' + String(el.className.baseVal != null ? el.className.baseVal : el.className).trim().split(/\s+/).slice(0, 4).join('.') : '');
      return { diag: ['Champs (' + c.length + ') :'].concat(c.map((el, i) => (i + 1) + '. « ' + etiquette(el, c) + ' » : ' + type(el) + ' ; ' + forme(el) + (cadre(el) ? ' ; dans ' + forme(cadre(el)) : el.parentElement ? ' ; dans ' + forme(el.parentElement) : '')), ['Ce qui se clique (' + b.length + ') :'], b.slice(0, 60).map((el, i) => (i + 1) + '. « ' + texteBouton(el) + ' » : ' + forme(el))).join('\n').slice(0, 12000) };
    }
    return {
      titre: document.title, url: location.href,
      titres: [...document.querySelectorAll('h1, h2, h3')].filter(visible).map(h => net(h.innerText)).filter(Boolean).slice(0, 20),
      texte: String(document.body ? document.body.innerText : '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').slice(0, Math.min(20000, +a.max || 8000)),
      champs: c.map((el, i) => {
        const s = secret(el), coche = el.type === 'checkbox' || el.type === 'radio';
        return { i: i, etiquette: etiquette(el, c), type: type(el), nom: String(el.name || el.id || '').slice(0, 60), auto: String(el.autocomplete || '').slice(0, 40), requis: !!el.required || el.getAttribute('aria-required') === 'true', secret: s,
          valeur: s ? '' : coche ? (el.checked ? 'oui' : '') : valeur(el).slice(0, 200), options: el.tagName === 'SELECT' ? [...el.options].slice(0, 40).map(o => net(o.text)) : undefined };
      }),
      boutons: b.map((el, i) => ({ i: i, texte: texteBouton(el), envoie: (el.type === 'submit') || (el.tagName === 'BUTTON' && !el.getAttribute('type') && !!el.form), lien: el.tagName === 'A' ? String(el.href).slice(0, 300) : '' })),
      haut: Math.round(scrollY), hauteur: Math.round(document.documentElement.scrollHeight), vue: innerHeight
    };
  }
  /* taper dans un champ : le setter natif (une page faite avec React, Vue ou Angular voit la valeur comme si elle était tapée) */
  const taper = (el, v) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, d = Object.getOwnPropertyDescriptor(proto, 'value');
    el.focus(); if (d && d.set) d.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  /* (0.4.1, le 03/12/2026 ; le propriétaire : « au lieu que les saisies apparaissent en one-shot, on peut avoir du
     streaming quand Blue remplit un formulaire ») : taper comme une personne. Caractère par caractère par le setter
     natif, keydown, input et keyup à chaque pas (change à la fin, par l'appelant) ; environ 25 ms par caractère ; un
     texte long tape par paquets, pour qu'un champ ne prenne jamais plus de `borne` (1,5 s) ; la valeur finale exacte ;
     un arrêt de la tâche (`globalThis.__blueArret`, posé par l'extension) coupe la frappe. Un champ riche : par
     insertText, paquet par paquet ; s'il refuse ou ne montre pas le texte voulu, d'un coup, comme avant. */
  const RYTHME = 25, BORNE = 1500, debutFrappe = Date.now(), coupee = () => (globalThis.__blueArret || 0) > debutFrappe;
  const jusque = (n, t0, b) => Math.ceil(n * (Date.now() - t0 + RYTHME) / b);
  const frappe = async (x, v, borne) => {
    const w = x.ownerDocument.defaultView || window, proto = x.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype, d = Object.getOwnPropertyDescriptor(proto, 'value');
    const poser = s => { if (d && d.set) d.set.call(x, s); else x.value = s; };
    const touche = (t, k) => x.dispatchEvent(new w.KeyboardEvent(t, { key: k, bubbles: true, cancelable: true, composed: true }));
    const entree = (m, sorte) => x.dispatchEvent(new w.InputEvent('input', { bubbles: true, composed: true, inputType: sorte || 'insertText', data: m }));
    x.focus();
    const n = v.length, b = Math.max(RYTHME, borne || BORNE), t0 = Date.now(); let i = 0, pas = 0;
    if (String(x.value) !== '') { poser(''); entree(null, 'deleteContentBackward'); }
    while (i < n) {
      if (coupee()) return { coupe: true, pas: pas };
      const j = Math.min(n, Math.max(i + 1, jusque(n, t0, b))), k = v[j - 1];
      touche('keydown', k); poser(v.slice(0, j)); entree(v.slice(i, j)); touche('keyup', k); pas++; i = j;
      if (i < n) await pause(RYTHME);
    }
    if (String(x.value) !== v) { poser(v); entree(v); }
    return { coupe: false, pas: pas };
  };
  const frappeRiche = async (z, v, borne) => {
    const d = z.ownerDocument, s = d.getSelection(); z.focus();
    const rg = d.createRange(); rg.selectNodeContents(z); s.removeAllRanges(); s.addRange(rg);
    const n = v.length, b = Math.max(RYTHME, borne || BORNE), t0 = Date.now(); let i = 0, pas = 0, ok = n > 0;
    while (ok && i < n) {
      if (coupee()) return { coupe: true, pas: pas };
      const j = Math.min(n, Math.max(i + 1, jusque(n, t0, b)));
      try { ok = d.execCommand('insertText', false, v.slice(i, j)); } catch (e) { ok = false; }
      if (!ok) break;
      pas++; i = j; if (i < n) await pause(RYTHME);
    }
    if (!ok || norme(z.innerText) !== norme(v)) { z.innerText = v; z.dispatchEvent(new Event('input', { bubbles: true })); return { coupe: false, pas: pas, dunCoup: true }; }
    return { coupe: false, pas: pas };
  };
  const clic = el => { for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); el.click(); };
  /* une option d'une liste faite maison : ce qui porte ce texte, visible, et n'y était pas avant d'ouvrir ; exactement
     ce texte d'abord, sinon (une recherche qui rend « Logiciel > Messagerie ») le plus court qui le contient */
  const SORTES = '[role=option], [role=menuitem], [role=row], li, [class*="option" i], [class*="item" i], td';
  const optionsDe = (el, garde) => [...document.querySelectorAll(SORTES)].filter(o => o !== el && !o.contains(el) && visible(o) && garde(norme(o.innerText)));
  async function choisir(el, v, sur) {
    const cible = norme(v); if (!cible) return false;
    if (norme(valeur(el)) === cible) return true;
    const exact = t => t === cible, proche = t => t.includes(cible) && t.length <= cible.length + 60;
    const avant = new Set(optionsDe(el, proche)), w = cadre(el) || el;
    const petit = l => l.sort((x, y) => norme(x.innerText).length - norme(y.innerText).length).find(o => !l.some(x => x !== o && o.contains(x))) || l[0];
    const trouve = async (ms, large) => {
      for (const fin = Date.now() + ms; ;) {
        const l = optionsDe(el, exact).filter(o => !avant.has(o)); if (l.length) return petit(l);
        if (Date.now() >= fin) { const p = large ? optionsDe(el, proche).filter(o => !avant.has(o)) : []; return p.length ? petit(p) : null; }
        await pause(80);
      }
    };
    el.scrollIntoView({ block: 'center' }); if (el.focus) el.focus(); clic(el);
    let o = await trouve(sur ? 500 : 350);
    if (!o) { const b = w !== el && w.querySelector('[class*="arrow" i], [class*="caret" i], [class*="toggle" i], [class*="k-select" i], [role=button], button'); if (b && visible(b)) { clic(b); o = await trouve(sur ? 700 : 350); } }
    if (!o && el.tagName === 'INPUT' && !el.readOnly) {
      /* (0.4.1) tapé comme une personne : une recherche qui suit la frappe propose ses options */
      if ((await frappe(el, v, 1000)).coupe) return false;
      o = await trouve(sur ? 2500 : 900, true);
    }
    if (!o) return false;
    o.scrollIntoView({ block: 'nearest' }); clic(o); await pause(120);
    return true;
  }
  if (quoi === 'remplir') {
    const c = champs(), faits = [], refus = [], l0 = (a.champs || []).slice(0, 80);
    /* (0.4.1) la frappe de tous les champs tient dans 20 s (la réponse en attend 40) : 1,5 s par champ au plus */
    const borne = Math.max(200, Math.min(BORNE, Math.floor(20000 / Math.max(1, l0.length))));
    for (const x of l0) {
      if (coupee()) return { faits: faits, refus: refus, coupe: true };
      const el = c[x.i];
      if (!el || etiquette(el, c) !== x.etiquette) { refus.push({ i: x.i, raison: 'change' }); continue; }
      if (secret(el)) { refus.push({ i: x.i, raison: 'secret' }); continue; }
      const v = String(x.valeur == null ? '' : x.valeur), l = liste(el);
      if (el.tagName === 'SELECT') {
        const o = [...el.options].find(o => norme(o.text) === norme(v)) || [...el.options].find(o => norme(o.text).startsWith(norme(v)) && v);
        if (!o) { refus.push({ i: x.i, raison: 'option' }); continue; }
        el.value = o.value;
      } else if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v && !/^(non|faux|0|false)$/i.test(v);
      else if (riche(el)) { const z = corpsRiche(el) || el; if ((await frappeRiche(z, v, borne)).coupe) return { faits: faits, refus: refus, coupe: true }; for (const t of ['keyup', 'change', 'blur']) z.dispatchEvent(new Event(t, { bubbles: true })); faits.push(x.i); continue; }
      else if (l) {
        /* une liste : l'option qui porte ce texte ; un champ dont seul le cadre laissait penser à une liste garde le texte tapé */
        const avant = valeur(el), ok = await choisir(el, v, l === 2);
        if (coupee()) return { faits: faits, refus: refus, coupe: true };
        if (!ok && l === 2) { if (el.tagName === 'INPUT' && !el.readOnly && valeur(el) !== avant) taper(el, avant); el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })); refus.push({ i: x.i, raison: 'option' }); continue; }
        if (!ok && valeur(el) !== v && (await frappe(el, v, borne)).coupe) return { faits: faits, refus: refus, coupe: true };
        if (ok) { faits.push(x.i); continue; }
      } else if ((await frappe(el, v, borne)).coupe) return { faits: faits, refus: refus, coupe: true };
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      faits.push(x.i);
    }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    return { faits: faits, refus: refus };
  }
  if (quoi === 'cliquer') {
    const el = boutons()[a.i];
    if (!el || texteBouton(el) !== a.texte) return { erreur: 'la page a changé : le bouton « ' + String(a.texte || '').slice(0, 40) + ' » n\'est plus là' };
    el.scrollIntoView({ block: 'center' }); el.click(); return { fait: true };
  }
  if (quoi === 'defiler') {
    const h = innerHeight * .8, s = a.sens;
    if (s === 'bas') scrollBy({ top: h, behavior: 'smooth' }); else if (s === 'haut') scrollBy({ top: -h, behavior: 'smooth' });
    else if (s === 'debut') scrollTo({ top: 0, behavior: 'smooth' }); else if (s === 'fin') scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    else return { erreur: 'un sens : bas, haut, début ou fin' };
    const vise = s === 'bas' ? scrollY + h : s === 'haut' ? scrollY - h : s === 'debut' ? 0 : document.documentElement.scrollHeight;
    const max = document.documentElement.scrollHeight - innerHeight;
    return { haut: Math.round(Math.max(0, Math.min(max, vise))), fin: vise >= max - 2, debut: vise <= 2 };
  }
  return { erreur: 'inconnu' };
}

/* L'agent du navigateur (0.4.0, le 03/12/2026 ; le propriétaire : « je n'ai pas encore le fonctionnement agentique que je
   veux … il n'arrive pas à remplir le formulaire de ticket ») : l'IA lit la page et décide elle-même quoi remplir et quoi
   cliquer, au lieu des règles de Blue. Une seule fonction, entière (le navigateur l'y copie) :
   - `voir` : la page telle que l'IA la lira, un texte court : son titre, son adresse sans paramètres, ses titres, ses
     messages d'erreur, et ses éléments utiles numérotés (champs, listes, cases, boutons, liens, ce qui se clique), avec
     leur intitulé et leur valeur, jamais celle d'un mot de passe, d'un code ni d'une carte ; une fenêtre ouverte par-dessus
     la page (un dialogue) d'abord, seule. Elle traverse les composants (les ombres ouvertes, « shadow DOM », où un portail
     range souvent ses champs) et les cadres de la même origine (un éditeur de texte enrichi). Les éléments vus restent
     ici, dans le monde de l'extension, pas dans la page : rien n'est écrit dans le document.
   - `agir` : un geste sur l'élément n (cliquer, remplir, choisir dans une liste, cocher, une touche, survoler) ; un
     élément qui n'est plus là, et c'est dit (l'IA relit la page). */
async function pourAgent(quoi, a) {
  const net = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const norme = s => net(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  /* les numéros restent ceux d'avant tant que l'élément est là (plusieurs gestes d'un même tour visent juste) ; au-delà
     de 380, tout est renuméroté */
  const G = globalThis.__blueAgent || (globalThis.__blueAgent = { num: new WeakMap(), par: new Map(), prochain: 0 });
  const visible = el => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false;
    if (el.checkVisibility) return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0;
  };
  /* les mots d'une police d'icônes (Material : « change_history Créer un ticket », le portail du propriétaire,
     03/12/2026) : ni dans le nom d'un bouton, ni dans le texte visible */
  const ICONES = 'mat-icon, .material-icons, .material-icons-outlined, .material-icons-round, .material-symbols-outlined, .material-symbols-rounded, [class*="material-icons" i], [class*="material-symbols" i], [class*="mdi-" i], i[class*="icon" i], span[class*="icon" i][aria-hidden="true"]';
  /* les racines : le document, chaque ombre ouverte et chaque cadre de la même origine, parcourus dans l'ordre où ils
     s'affichent (une ombre à la place de son hôte) ; l'ordre de chaque élément, et le texte visible (1 500 caractères) */
  const R = [], ordre = new Map(), vusTexte = new Map(); let k = 0, texteVu = '';
  const marcher = r => {
    if (R.includes(r)) return; R.push(r);
    const d = r.nodeType === 9 ? r : r.ownerDocument, w = d.createTreeWalker(r, 5);
    for (let e = w.nextNode(); e && k < 80000; e = w.nextNode()) {
      if (e.nodeType === 3) {
        if (texteVu.length >= 1500 || !e.nodeValue.trim()) continue;
        const p = e.parentElement; if (!p || /^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) || p.matches(ICONES)) continue;
        if (!vusTexte.has(p)) vusTexte.set(p, visible(p)); if (vusTexte.get(p)) texteVu += ' ' + e.nodeValue;
        continue;
      }
      ordre.set(e, k++);
      if (e.shadowRoot) marcher(e.shadowRoot);
      if (e.tagName === 'IFRAME' || e.tagName === 'FRAME') { try { const x = e.contentDocument; if (x && x.documentElement) marcher(x); } catch (z) { } }
    }
  };
  marcher(document);
  const tous = sel => R.flatMap(r => { try { return [...r.querySelectorAll(sel)]; } catch (e) { return []; } });
  /* le parent, à travers une ombre (son hôte) */
  const parent = el => el.parentElement || (el.parentNode && el.parentNode.host) || null;
  const contient = (x, y) => { for (let p = y; p; p = parent(p)) if (p === x) return true; return false; };
  const secret = el => el.type === 'password' || /(?:^|\s)(?:current-password|new-password|one-time-code|cc-[a-z-]+)(?:\s|$)/.test(el.autocomplete || '') || /mot.?de.?passe|passw|pwd|\bpin\b|cvv|cvc|crypto|code.?secret|num[ée]ro.?de.?carte|card.?number/i.test([el.name, el.id, el.getAttribute && el.getAttribute('aria-label'), el.placeholder].join(' '));
  const champ = el => /^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || /^(?:textbox|searchbox|combobox|listbox|spinbutton)$/.test(el.getAttribute('role') || '');
  const riche = el => el.isContentEditable && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  const liste = el => !/^(?:SELECT|TEXTAREA)$/.test(el.tagName) && !riche(el) && (/^(?:combobox|listbox)$/.test(el.getAttribute('role') || '') || el.getAttribute('aria-haspopup') === 'listbox' || !!el.getAttribute('aria-autocomplete'));
  /* l'intitulé : ce qui le nomme (aria, un label, l'hôte d'une ombre), sinon le texte court posé juste avant lui */
  const parId = (r, id) => { try { return (r.getElementById ? r.getElementById(id) : r.querySelector('#' + CSS.escape(id))) || document.getElementById(id); } catch (e) { return null; } };
  const voisin = el => {
    for (let p = parent(el), enfant = el, n = 0; p && n < 5 && p !== document.body; n++, enfant = p, p = parent(p)) {
      for (let f = enfant.previousSibling; f; f = f.previousSibling) {
        if (f.nodeType === 3) { const t = net(f.nodeValue); if (t) return t.length <= 60 ? t : ''; continue; }
        if (f.nodeType !== 1 || /^(?:SCRIPT|STYLE|BR|HR)$/.test(f.tagName)) continue;
        if (champ(f) || (f.querySelector && f.querySelector('input, select, textarea, button, [contenteditable], [role=combobox], [role=textbox]'))) return '';
        if (!visible(f)) continue;
        const t = net(f.innerText || f.textContent); if (t) return t.length <= 60 ? t : '';
      }
    }
    return '';
  };
  const intitule = el => {
    const r = el.getRootNode(); let t = '';
    if (el.getAttribute('aria-labelledby')) t = el.getAttribute('aria-labelledby').split(/\s+/).map(i => { const x = parId(r, i); return x ? x.innerText || x.textContent : ''; }).join(' ');
    if (!net(t)) t = el.getAttribute('aria-label') || '';
    if (!net(t) && el.id) { try { const l = r.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.innerText || l.textContent; } catch (e) { } }
    if (!net(t) && el.closest && el.closest('label')) t = el.closest('label').innerText;
    /* le texte posé juste avant (il traverse les ombres) ; puis ce que porte l'hôte d'une ombre (un composant de champ) */
    if (!net(t) && champ(el)) t = voisin(el);
    if (!net(t) && r.host) { const h = r.host; t = h.getAttribute('aria-label') || h.getAttribute('label') || h.getAttribute('placeholder') || ''; if (!net(t) && h.id) { try { const l = h.getRootNode().querySelector('label[for="' + CSS.escape(h.id) + '"]'); if (l) t = l.innerText; } catch (e) { } } }
    return net(t || el.placeholder || el.title || el.getAttribute('name') || '').replace(/\s*[*:]+$/, '').slice(0, 80);
  };
  const sansIcones = (el, t) => { t = net(t); if (el.querySelectorAll) for (const i of el.querySelectorAll(ICONES)) { const x = net(i.textContent); if (x && x.length <= 40) t = net(t.replace(x, ' ')); } return t.replace(/^(?:[a-z]+(?:_[a-z]+)+\s+)+/, '').trim(); };
  const texteDe = el => sansIcones(el, el.innerText || el.value || el.getAttribute('aria-label') || el.title || (el.querySelector && el.querySelector('img[alt]') ? el.querySelector('img[alt]').alt : '')).slice(0, 80);
  const valeur = el => {
    if (secret(el)) return '';
    if (el.tagName === 'SELECT') return net(el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].text : '');
    if (el.type === 'checkbox' || el.type === 'radio') return el.checked ? 'oui' : 'non';
    if (el.getAttribute('role') === 'checkbox' || el.getAttribute('role') === 'switch' || el.getAttribute('role') === 'radio') return el.getAttribute('aria-checked') === 'true' ? 'oui' : 'non';
    if (/^(?:INPUT|TEXTAREA)$/.test(el.tagName)) return String(el.value || '');
    if (riche(el)) return net(el.innerText);
    return net((el.querySelector && el.querySelector('[class*="value" i], [class*="selected" i], input') || el).innerText || '');
  };
  /* un bouton qui engage (l'IA ne le clique pas sans l'accord de la personne) : envoyer, enregistrer, valider, supprimer,
     payer… toujours ; « Créer », « Ajouter », « Terminer », « OK » seulement au pied d'un formulaire déjà rempli (sur
     l'accueil d'un portail, « Créer un incident » ouvre seulement le formulaire) ; un bouton d'envoi d'un formulaire,
     sauf une recherche */
  const FORT = /^(?:enregistr|sauvegard|envoy|soumet|soumission|valid|confirm|publi|supprim|effac|pay|achet|command|save|submit|send|delete|remove|buy|order|publish)/;
  const SI_REMPLI = /^(?:cr[ée]er|ajout|termin|accept|fini|ok$|create|add|finish|apply|post|sign|done)/;
  const region = x => { const f = x.closest && x.closest('form, [role=dialog], dialog'); if (f) return f; for (let p = parent(x), n = 0; p && n < 6; n++, p = parent(p)) if (p.querySelectorAll && p.querySelectorAll('input, textarea, select, [contenteditable]').length >= 2) return p; return null; };
  const rempli = r => !!r && [...r.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]), textarea, [contenteditable]')].some(f => net(/^(?:INPUT|TEXTAREA)$/.test(f.tagName) ? f.value : f.innerText));
  const engage = el => { const t = norme(texteDe(el)); return (el.type === 'submit' && !/^(?:recherch|cherch|search|filtr|filter|trouv|find|go$)/.test(t)) || FORT.test(t) || (SI_REMPLI.test(t) && rempli(region(el))); };
  const sorte = el => {
    const t = el.tagName, ro = el.getAttribute('role') || '', ty = (el.type || '').toLowerCase();
    if (t === 'INPUT') return ty === 'checkbox' ? 'case' : ty === 'radio' ? 'bouton radio' : ty === 'file' ? 'fichier' : /^(?:submit|button|reset|image)$/.test(ty) ? 'bouton' : liste(el) ? 'liste' : 'champ' + (ty && ty !== 'text' ? ' ' + ty : '');
    if (t === 'TEXTAREA' || riche(el) || ro === 'textbox' || ro === 'searchbox') return 'zone de texte';
    if (t === 'SELECT' || liste(el)) return 'liste';
    if (ro === 'checkbox' || ro === 'switch') return 'case'; if (ro === 'radio') return 'bouton radio';
    if (t === 'A' || ro === 'link') return 'lien'; if (t === 'BUTTON' || ro === 'button') return 'bouton';
    if (ro === 'tab') return 'onglet'; if (/^(?:option|menuitem|menuitemcheckbox|menuitemradio|treeitem)$/.test(ro)) return 'option';
    return 'cliquable';
  };
  const SEL = 'input, textarea, select, button, a[href], summary, [role=button], [role=link], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=tab], [role=option], [role=checkbox], [role=radio], [role=switch], [role=combobox], [role=listbox], [role=textbox], [role=searchbox], [role=spinbutton], [role=treeitem], [contenteditable], [onclick], [ng-click], [data-ng-click], [tabindex]';
  const elements = () => {
    let l = tous(SEL).filter(el => {
      if (el.tagName === 'INPUT' && el.type === 'hidden') return false;
      if (el.hasAttribute('contenteditable') && (!el.isContentEditable || (parent(el) && parent(el).isContentEditable))) return false;
      if (el.hasAttribute('tabindex') && el.tabIndex < 0 && !el.matches('input, textarea, select, button, a[href], [role]')) return false;
      if (el.matches('[tabindex]') && !el.matches('input, textarea, select, button, a[href], [role], [contenteditable], [onclick], [ng-click], [data-ng-click]') && !net(el.innerText)) return false;
      return visible(el);
    });
    /* ce qui se clique sans le dire : un texte court sous un curseur en forme de main */
    const pris = new Set(l); let n = 0;
    for (const el of tous('div, span, li, td, p, h2, h3, h4, label')) {
      if (++n > 5000) break;
      if (pris.has(el) || ![...el.childNodes].some(x => x.nodeType === 3 && x.nodeValue.trim())) continue;
      const t = net(el.innerText); if (!t || t.length > 60 || !visible(el) || getComputedStyle(el).cursor !== 'pointer') continue;
      let dedans = false; for (let p = parent(el), k = 0; p && k < 8; p = parent(p), k++) if (pris.has(p)) { dedans = true; break; }
      if (!dedans) { l.push(el); pris.add(el); }
    }
    /* d'un cadre et de son champ, le champ seul ; d'un bouton et de ce qu'il contient, le bouton */
    l = l.filter(x => !(!champ(x) && l.some(y => y !== x && champ(y) && contient(x, y))));
    l = l.filter(y => !(!champ(y) && l.some(x => x !== y && !champ(x) && contient(x, y) && (texteDe(x) === texteDe(y) || !texteDe(y)))));
    return l.sort((x, y) => (ordre.get(x) || 0) - (ordre.get(y) || 0));
  };
  /* une fenêtre ouverte par-dessus la page : seuls ses éléments */
  const fenetre = () => { const d = tous('[role=dialog], [role=alertdialog], [aria-modal=true], dialog[open]').filter(visible); return d.length ? d[d.length - 1] : null; };
  if (quoi === 'voir') {
    const f = fenetre(); let l = elements(); if (f) l = l.filter(el => contient(f, el));
    const total = l.length; l = l.slice(0, 220);
    if (G.prochain + l.filter(el => !G.num.has(el)).length > 380) { G.num = new WeakMap(); G.prochain = 0; }
    G.par = new Map();
    for (const el of l) { if (!G.num.has(el)) G.num.set(el, ++G.prochain); G.par.set(G.num.get(el), el); }
    /* les messages de la page (« Le champ doit être renseigné », « Merci de bien préciser la catégorie ») : ceux d'un
       champ s'écrivent sur sa ligne, les autres en tête */
    const MESSAGES = '[role=alert], [aria-live=assertive], [aria-live=polite], .error, .invalid-feedback, mat-error, [class*="error" i], [class*="invalid" i], [class*="validation" i], [class*="warning" i], [class*="toast" i], [class*="snack" i], [class*="notification" i]';
    const surChamp = new Map(), erreurs = [];
    for (const e of tous(MESSAGES)) {
      if (erreurs.length >= 8 || !visible(e) || champ(e) || e.matches('button, a, [role=button], [role=link], [role=menuitem], [role=tab]') || (e.querySelector && e.querySelector('input, textarea, select, button, [contenteditable]'))) continue;
      const t = net(e.innerText); if (!t || t.length < 3 || t.length > 200 || !/\p{L}{3,}/u.test(t) || t.split(' ').length < 2 || erreurs.includes(t) || [...surChamp.values()].includes(t)) continue;
      let f = null; for (let p = parent(e), n = 0; p && n < 3 && !f; p = parent(p), n++) { const d = l.filter(x => champ(x) && contient(p, x)); if (d.length === 1) f = d[0]; else if (d.length > 1) break; }
      if (f && !surChamp.has(f)) surChamp.set(f, t); else erreurs.push(t);
    }
    const lignes = l.map(el => {
      const s = sorte(el), lab = champ(el) || /^(?:case|bouton radio|fichier)$/.test(s) ? intitule(el) : '', txt = champ(el) ? '' : texteDe(el), sec = (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && secret(el);
      let x = '[' + G.num.get(el) + '] ' + s + ' « ' + (lab || txt || '(sans nom)') + ' »';
      if (lab && txt && txt !== lab && s !== 'zone de texte') x += ' ' + JSON.stringify(txt.slice(0, 40));
      if (sec) x += ' (secret : ne le remplis jamais)';
      else if (champ(el) || /^(?:case|bouton radio)$/.test(s)) { const v = valeur(el); x += ' = ' + JSON.stringify(v.slice(0, 120)); }
      if (el.tagName === 'SELECT') x += ' options : ' + [...el.options].slice(0, 30).map(o => JSON.stringify(net(o.text))).join(', ');
      if (el.required || el.getAttribute('aria-required') === 'true') x += ' (obligatoire)';
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') x += ' (désactivé)';
      if (el.getAttribute('aria-invalid') === 'true') x += ' (invalide)';
      if (surChamp.has(el)) x += ' (message : ' + JSON.stringify(surChamp.get(el).slice(0, 120)) + ')';
      if (el.getAttribute('aria-expanded') === 'true') x += ' (ouvert)';
      if (/^(?:bouton|cliquable|lien)$/.test(s) && engage(el)) x += ' (engage)';
      return x;
    });
    const titres = tous('h1, h2, h3, [role=heading]').filter(visible).map(h => net(h.innerText)).filter(Boolean).slice(0, 12);
    let u = ''; try { const x = new URL(location.href); u = x.origin + x.pathname + (x.hash && x.hash.length < 80 ? x.hash.replace(/[?&].*$/, '') : ''); } catch (e) { }
    const texte = net(texteVu).slice(0, 1500);
    return { pret: document.readyState, n: total, texte: ['Page : ' + net(document.title).slice(0, 120) + ' · ' + u]
      .concat(f ? ['Une fenêtre est ouverte par-dessus la page' + (intitule(f) || texteDe(f) ? ' : « ' + (intitule(f) || net(f.innerText).slice(0, 60)) + ' »' : '') + ' ; seuls ses éléments sont listés.'] : [])
      .concat(titres.length ? ['Titres : ' + titres.join(' | ')] : [], erreurs.length ? ['Messages : ' + erreurs.join(' | ')] : [])
      .concat(['Éléments (' + l.length + (total > l.length ? ' sur ' + total : '') + ') :'], lignes.length ? lignes : ['(aucun)'], ['Texte visible (début) : ' + texte]).join('\n').slice(0, 16000) };
  }
  if (quoi !== 'agir') return { erreur: 'inconnu' };
  const el = G.par.get(a.ref | 0);
  if (!el || !el.isConnected) return { erreur: 'l\'élément [' + a.ref + '] n\'est plus sur la page : relis-la (lire), puis reprends avec ses nouveaux numéros' };
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { erreur: 'l\'élément [' + a.ref + '] est désactivé' };
  const clic = x => { x.scrollIntoView({ block: 'center' }); const v = x.ownerDocument.defaultView || window; for (const t of ['pointerover', 'mouseover', 'pointerdown', 'mousedown']) x.dispatchEvent(new (t.startsWith('pointer') && v.PointerEvent ? v.PointerEvent : v.MouseEvent)(t, { bubbles: true, cancelable: true, composed: true, view: v })); if (x.focus) x.focus(); for (const t of ['pointerup', 'mouseup']) x.dispatchEvent(new (t.startsWith('pointer') && v.PointerEvent ? v.PointerEvent : v.MouseEvent)(t, { bubbles: true, cancelable: true, composed: true, view: v })); x.click(); };
  const evenements = (x, l) => { for (const t of l) x.dispatchEvent(new Event(t, { bubbles: true, composed: true })); };
  const taper = (x, v) => {
    const w = x.ownerDocument.defaultView || window, proto = x.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype, d = Object.getOwnPropertyDescriptor(proto, 'value');
    x.focus(); if (d && d.set) d.set.call(x, v); else x.value = v;
    evenements(x, ['input']);
  };
  /* (0.4.1, le 03/12/2026 ; le propriétaire : « au lieu que les saisies apparaissent en one-shot, on peut avoir du
     streaming quand Blue remplit un formulaire pendant la navigation ») : taper comme une personne, la même frappe que
     celle des règles (dansLaPage) : caractère par caractère par le setter natif, keydown, input et keyup à chaque pas,
     change à la fin ; 25 ms par caractère, par paquets au-delà, 1,5 s au plus par champ ; la valeur finale exacte ; un
     arrêt de la tâche (`globalThis.__blueArret`) coupe. Un champ riche : insertText paquet par paquet, sinon d'un coup. */
  const RYTHME = 25, BORNE = 1500, debutFrappe = Date.now(), coupee = () => (globalThis.__blueArret || 0) > debutFrappe;
  const jusque = (n, t0, b) => Math.ceil(n * (Date.now() - t0 + RYTHME) / b);
  const frappe = async (x, v, borne) => {
    const w = x.ownerDocument.defaultView || window, proto = x.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype, d = Object.getOwnPropertyDescriptor(proto, 'value');
    const poser = s => { if (d && d.set) d.set.call(x, s); else x.value = s; };
    const touche = (t, k) => x.dispatchEvent(new w.KeyboardEvent(t, { key: k, bubbles: true, cancelable: true, composed: true }));
    const entree = (m, sorte) => x.dispatchEvent(new w.InputEvent('input', { bubbles: true, composed: true, inputType: sorte || 'insertText', data: m }));
    x.focus();
    const n = v.length, b = Math.max(RYTHME, borne || BORNE), t0 = Date.now(); let i = 0, pas = 0;
    if (String(x.value) !== '') { poser(''); entree(null, 'deleteContentBackward'); }
    while (i < n) {
      if (coupee()) return { coupe: true, pas: pas };
      const j = Math.min(n, Math.max(i + 1, jusque(n, t0, b))), k = v[j - 1];
      touche('keydown', k); poser(v.slice(0, j)); entree(v.slice(i, j)); touche('keyup', k); pas++; i = j;
      if (i < n) await pause(RYTHME);
    }
    if (String(x.value) !== v) { poser(v); entree(v); }
    return { coupe: false, pas: pas };
  };
  const frappeRiche = async (z, v, borne) => {
    const d = z.ownerDocument, s = d.getSelection(); z.focus();
    const rg = d.createRange(); rg.selectNodeContents(z); s.removeAllRanges(); s.addRange(rg);
    const n = v.length, b = Math.max(RYTHME, borne || BORNE), t0 = Date.now(); let i = 0, pas = 0, ok = n > 0;
    while (ok && i < n) {
      if (coupee()) return { coupe: true, pas: pas };
      const j = Math.min(n, Math.max(i + 1, jusque(n, t0, b)));
      try { ok = d.execCommand('insertText', false, v.slice(i, j)); } catch (e) { ok = false; }
      if (!ok) break;
      pas++; i = j; if (i < n) await pause(RYTHME);
    }
    if (!ok || norme(z.innerText) !== norme(v)) { z.innerText = v; evenements(z, ['input']); return { coupe: false, pas: pas, dunCoup: true }; }
    return { coupe: false, pas: pas };
  };
  const COUPEE = { erreur: 'la tâche a été arrêtée pendant la frappe', coupe: true };
  /* une option d'une liste ouverte : visible, qui porte ce texte (exactement d'abord, sinon le plus court qui le contient) */
  const OPTIONS = '[role=option], [role=menuitem], [role=treeitem], [role=gridcell], mat-option, li, [class*="option" i], [class*="item" i], td';
  const option = (v, avant) => {
    const c = norme(v), l = tous(OPTIONS).filter(o => o !== el && !contient(o, el) && !(avant && avant.has(o)) && visible(o));
    const ex = l.filter(o => norme(o.innerText) === c), pr = ex.length ? ex : l.filter(o => norme(o.innerText).includes(c) && norme(o.innerText).length <= c.length + 60);
    return pr.sort((x, y) => norme(x.innerText).length - norme(y.innerText).length).find(o => !pr.some(x => x !== o && contient(o, x))) || null;
  };
  const choisirDans = async v => {
    if (el.tagName === 'SELECT') {
      const o = [...el.options].find(o => norme(o.text) === norme(v)) || [...el.options].find(o => norme(o.text).startsWith(norme(v))) || [...el.options].find(o => norme(o.text).includes(norme(v)));
      if (!o) return { erreur: 'pas d\'option « ' + v + ' » dans cette liste ; ses options : ' + [...el.options].slice(0, 30).map(o => net(o.text)).join(', ') };
      el.value = o.value; evenements(el, ['input', 'change']); return { fait: true, valeur: net(o.text) };
    }
    const avant = new Set(tous(OPTIONS).filter(visible));
    clic(el); await pause(300);
    let o = null;
    for (const fin = Date.now() + 1200; !o && Date.now() < fin; await pause(100)) o = option(v, avant) || option(v, null);
    if (!o && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && !el.readOnly) {
      /* (0.4.1) tapé comme une personne : la recherche d'un champ de choix suit la frappe */
      if ((await frappe(el, v, 1000)).coupe) return COUPEE;
      for (const fin = Date.now() + 2500; !o && Date.now() < fin; await pause(120)) o = option(v, null);
    }
    if (!o) { const ouvertes = tous(OPTIONS).filter(x => visible(x) && !avant.has(x)).map(x => net(x.innerText)).filter(t => t && t.length <= 80).slice(0, 25); return { erreur: 'je ne trouve pas l\'option « ' + v + ' »' + (ouvertes.length ? ' ; la liste ouverte propose : ' + ouvertes.join(' | ') : ' ; la liste ne s\'est pas ouverte (essaie de la cliquer, puis lis la page)') }; }
    clic(o); await pause(200);
    return { fait: true, valeur: net(o.innerText).slice(0, 80) };
  };
  const v = a.valeur == null ? '' : String(a.valeur);
  /* un bouton qui engage : rien n'est cliqué ; Blue demande d'abord l'accord de la personne, puis redonne le geste */
  if (a.faire === 'cliquer') { if (!a.accorde && /^(?:bouton|cliquable|lien)$/.test(sorte(el)) && engage(el)) return { engage: true, texte: texteDe(el) }; clic(el); return { fait: true }; }
  if (a.faire === 'survoler') { const w = el.ownerDocument.defaultView || window; for (const t of ['pointerover', 'mouseover', 'mouseenter']) el.dispatchEvent(new w.MouseEvent(t, { bubbles: t !== 'mouseenter', composed: true, view: w })); return { fait: true }; }
  if (a.faire === 'cocher') {
    const coche = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.getAttribute('aria-checked') === 'true';
    if (coche !== !!a.coche) clic(el);
    return { fait: true };
  }
  if (a.faire === 'touche') {
    const k = String(a.touche || ''), w = el.ownerDocument.defaultView || window, code = { Enter: 13, Tab: 9, Escape: 27, ArrowDown: 40, ArrowUp: 38, Backspace: 8, ' ': 32 }[k] || 0;
    if (el.focus) el.focus();
    for (const t of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new w.KeyboardEvent(t, { key: k, code: k === ' ' ? 'Space' : k, keyCode: code, which: code, bubbles: true, cancelable: true, composed: true }));
    return { fait: true };
  }
  if (a.faire === 'remplir' || a.faire === 'choisir') {
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && secret(el)) return { erreur: 'c\'est un champ secret (mot de passe, code, carte) : la personne le remplit elle-même' };
    if (el.tagName === 'SELECT' || liste(el) || a.faire === 'choisir') return choisirDans(v);
    if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked !== !/^(non|faux|0|false|)$/i.test(v)) clic(el); return { fait: true }; }
    if (riche(el)) {
      const f = await frappeRiche(el, v); if (f.coupe) return COUPEE;
      evenements(el, ['change', 'blur']);
      return { fait: true, pas: f.pas };
    }
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { const f = await frappe(el, v); if (f.coupe) return Object.assign({ valeur: String(el.value).slice(0, 120) }, COUPEE); evenements(el, ['change']); el.dispatchEvent(new FocusEvent('blur', { composed: true })); evenements(el, ['focusout']); return { fait: true, valeur: String(el.value).slice(0, 120), pas: f.pas }; }
    return { erreur: 'l\'élément [' + a.ref + '] ne se remplit pas : clique-le, ou choisis une option' };
  }
  return { erreur: 'un geste : cliquer, remplir, choisir, cocher, touche ou survoler' };
}

/* la fenêtre de l'extension (appairage.html) : relier avec le code que Blue montre, ou dire l'état */
chrome.runtime.onMessage.addListener((m, envoyeur, repondre) => {
  if (m && m.type === 'appairer' && /^\d{6}$/.test(String(m.code || ''))) {
    chrome.storage.local.set({ port: +m.port || PORT_DEFAUT }).then(() => relier({ type: 'appairer', code: String(m.code), version: VERSION }));
    repondre({ ok: true }); return false;
  }
  /* la fenêtre ouverte : non relié, il se présente tout de suite à Blue (sans attendre son prochain essai) */
  if (m && m.type === 'etat?') { reglage().then(r => { if (!ws) relier(); repondre({ relie: !!(ws && ws.readyState === 1 && r.jeton), jeton: !!r.jeton, port: r.port }); }); return true; }
  if (m && m.type === 'oublier') { chrome.storage.local.remove('jeton').then(() => { if (ws) ws.close(); repondre({ ok: true }); }); return true; }
  return false;
});

/* rester relié : une alarme réveille l'extension toutes les 30 s (endormie, elle se relie), et le signe de vie des 20 s
   garde la connexion ouverte */
chrome.alarms.create('blue', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => { if (ws && ws.readyState === 1) envoyer({ type: 'vivant' }); else relier(); });
chrome.runtime.onStartup.addListener(() => relier());
chrome.runtime.onInstalled.addListener(() => relier());
relier();
