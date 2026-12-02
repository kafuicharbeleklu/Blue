/* Blue pour le navigateur : le lien entre ce navigateur et Blue, sur le même ordinateur.

   Blue (le bureau) écoute sur 127.0.0.1 ; cette extension s'y relie, se présente par son jeton (reçu une fois, à
   l'appairage, contre le code que Blue montre), puis fait ce que Blue lui demande, dans l'onglet actif : lire la page
   et ses champs (jamais la valeur d'un mot de passe, d'un code ni d'une carte bancaire), remplir des champs, cliquer
   un bouton, faire défiler, ouvrir une adresse, revenir en arrière. Chaque écriture passe d'abord par une carte, dans
   Blue ; ce qu'elle lit va à Blue, sur l'ordinateur, et nulle part ailleurs.

   Depuis la 0.3.0 : retrouver un site par son nom parmi les onglets ouverts et l'historique (« ouvre … » d'un site que
   Blue ne connaît pas encore : seules les pages qui portent ce nom lui sont dites, leur titre et leur adresse sans ses
   paramètres) ; les champs d'un portail (un intitulé posé à côté du champ, une liste déroulante faite maison, une zone
   de texte enrichi) ; ce qui se clique sans être un bouton.

   Chrome, Edge et Firefox (128 et plus) : le même code. Chrome et Edge le font tourner comme service worker, Firefox
   comme page d'événements (« scripts » dans le manifeste) ; tous deux la réveillent par l'alarme ci-dessous. */
const PORT_DEFAUT = 47811, VERSION = chrome.runtime.getManifest().version;
let ws = null, jetonEnvoye = false, reessai = 0;

const reglage = async () => { const r = await chrome.storage.local.get(['port', 'jeton']); return { port: +r.port || PORT_DEFAUT, jeton: r.jeton || '' }; };
const envoyer = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

/* se relier, une connexion à la fois ; `premier` : le message qui part à l'ouverture (le jeton, ou un code d'appairage).
   Pas encore relié (0.3.0, le 02/12/2026 : « pourquoi Blue ne propose pas qu'on valide cela, pour faire simple ? ») :
   l'extension se présente seule (« decouverte ») ; Blue ne la relie que pendant les minutes qui suivent le « Relier »
   que la personne a validé dans Blue, et seulement elle (son identifiant, fixé par la clé du manifeste, que le
   navigateur donne comme origine) ; elle réessaie toutes les 4 s tant qu'elle est éveillée, et l'alarme la réveille */
async function relier(premier) {
  if (ws && ws.readyState <= 1) { if (premier && ws.readyState === 1) envoyer(premier); return; }
  const { port, jeton } = await reglage();
  const bonjour = premier || (jeton ? { type: 'bonjour', jeton: jeton, version: VERSION } : { type: 'decouverte', version: VERSION });
  try { ws = new WebSocket('ws://127.0.0.1:' + port + '/navigateur'); } catch (e) { ws = null; return; }
  ws.onopen = () => envoyer(bonjour);
  ws.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch (x) { return; } recevoir(m).catch(() => {}); };
  ws.onclose = () => { ws = null; reglage().then(r => { if (!r.jeton) { clearTimeout(reessai); reessai = setTimeout(() => relier(), 4000); } }); };
  ws.onerror = () => {};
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
async function dansLOnglet(t, quoi, args) {
  if (!/^(https?|file):/.test(t.url || '')) throw new Error('cette page ne se lit pas (une page du navigateur lui-même)');
  /* Firefox peut avoir installé l'extension sans l'accès aux pages : la personne l'accorde dans sa fenêtre */
  if (chrome.permissions && chrome.permissions.contains && !(await chrome.permissions.contains({ origins: ['<all_urls>'] }).catch(() => true))) throw new Error('ce navigateur n\'a pas encore permis à l\'extension de lire les pages : ouvrez sa fenêtre (l\'icône de Blue) et cliquez « Permettre l\'accès aux pages »');
  let r; try { r = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: dansLaPage, args: [quoi, args] }); }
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
  if (['lire', 'remplir', 'cliquer', 'defiler'].includes(quoi)) return dansLOnglet(t, quoi, a);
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
  const texteBouton = el => net(el.innerText || el.value || el.getAttribute('aria-label') || el.title).slice(0, 60);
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
      taper(el, v);
      for (const t of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { bubbles: true, key: v.slice(-1) }));
      o = await trouve(sur ? 2500 : 900, true);
    }
    if (!o) return false;
    o.scrollIntoView({ block: 'nearest' }); clic(o); await pause(120);
    return true;
  }
  if (quoi === 'remplir') {
    const c = champs(), faits = [], refus = [];
    for (const x of (a.champs || []).slice(0, 80)) {
      const el = c[x.i];
      if (!el || etiquette(el, c) !== x.etiquette) { refus.push({ i: x.i, raison: 'change' }); continue; }
      if (secret(el)) { refus.push({ i: x.i, raison: 'secret' }); continue; }
      const v = String(x.valeur == null ? '' : x.valeur), l = liste(el);
      if (el.tagName === 'SELECT') {
        const o = [...el.options].find(o => norme(o.text) === norme(v)) || [...el.options].find(o => norme(o.text).startsWith(norme(v)) && v);
        if (!o) { refus.push({ i: x.i, raison: 'option' }); continue; }
        el.value = o.value;
      } else if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v && !/^(non|faux|0|false)$/i.test(v);
      else if (riche(el)) { const z = corpsRiche(el) || el; z.focus(); z.innerText = v; for (const t of ['input', 'keyup', 'change', 'blur']) z.dispatchEvent(new Event(t, { bubbles: true })); faits.push(x.i); continue; }
      else if (l) {
        /* une liste : l'option qui porte ce texte ; un champ dont seul le cadre laissait penser à une liste garde le texte tapé */
        const avant = valeur(el), ok = await choisir(el, v, l === 2);
        if (!ok && l === 2) { if (el.tagName === 'INPUT' && !el.readOnly && valeur(el) !== avant) taper(el, avant); el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })); refus.push({ i: x.i, raison: 'option' }); continue; }
        if (!ok && valeur(el) !== v) taper(el, v);
        if (ok) { faits.push(x.i); continue; }
      } else taper(el, v);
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

/* la fenêtre de l'extension (appairage.html) : relier avec le code que Blue montre, ou dire l'état */
chrome.runtime.onMessage.addListener((m, envoyeur, repondre) => {
  if (m && m.type === 'appairer' && /^\d{6}$/.test(String(m.code || ''))) {
    chrome.storage.local.set({ port: +m.port || PORT_DEFAUT }).then(() => { if (ws) { try { ws.close(); } catch (e) { } ws = null; } relier({ type: 'appairer', code: String(m.code), version: VERSION }); });
    repondre({ ok: true }); return false;
  }
  /* la fenêtre ouverte : non relié, il se présente tout de suite à Blue (sans attendre son prochain essai) */
  if (m && m.type === 'etat?') { reglage().then(r => { if (!ws) relier(); repondre({ relie: !!(ws && ws.readyState === 1 && r.jeton), jeton: !!r.jeton, port: r.port }); }); return true; }
  if (m && m.type === 'oublier') { chrome.storage.local.remove('jeton').then(() => { if (ws) ws.close(); repondre({ ok: true }); }); return true; }
  return false;
});

/* rester relié : une alarme réveille l'extension toutes les 30 s, et un signe de vie garde la connexion ouverte */
chrome.alarms.create('blue', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => { if (ws && ws.readyState === 1) envoyer({ type: 'vivant' }); else relier(); });
chrome.runtime.onStartup.addListener(() => relier());
chrome.runtime.onInstalled.addListener(() => relier());
relier();
