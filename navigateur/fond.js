/* Blue pour le navigateur : le lien entre ce navigateur et Blue, sur le même ordinateur.

   Blue (le bureau) écoute sur 127.0.0.1 ; cette extension s'y relie, se présente par son jeton (reçu une fois, à
   l'appairage, contre le code que Blue montre), puis fait ce que Blue lui demande, dans l'onglet actif : lire la page
   et ses champs (jamais la valeur d'un mot de passe, d'un code ni d'une carte bancaire), remplir des champs, cliquer
   un bouton, faire défiler, ouvrir une adresse, revenir en arrière. Chaque écriture passe d'abord par une carte, dans
   Blue ; ce qu'elle lit va à Blue, sur l'ordinateur, et nulle part ailleurs.

   Chrome, Edge et Firefox (128 et plus) : le même code. Chrome et Edge le font tourner comme service worker, Firefox
   comme page d'événements (« scripts » dans le manifeste) ; tous deux la réveillent par l'alarme ci-dessous. */
const PORT_DEFAUT = 47811, VERSION = chrome.runtime.getManifest().version;
let ws = null, jetonEnvoye = false;

const reglage = async () => { const r = await chrome.storage.local.get(['port', 'jeton']); return { port: +r.port || PORT_DEFAUT, jeton: r.jeton || '' }; };
const envoyer = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

/* se relier, une connexion à la fois ; `premier` : le message qui part à l'ouverture (le jeton, ou un code d'appairage) */
async function relier(premier) {
  if (ws && ws.readyState <= 1) { if (premier && ws.readyState === 1) envoyer(premier); return; }
  const { port, jeton } = await reglage();
  const bonjour = premier || (jeton ? { type: 'bonjour', jeton: jeton, version: VERSION } : null);
  if (!bonjour) return;
  try { ws = new WebSocket('ws://127.0.0.1:' + port + '/navigateur'); } catch (e) { ws = null; return; }
  ws.onopen = () => envoyer(bonjour);
  ws.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch (x) { return; } recevoir(m).catch(() => {}); };
  ws.onclose = () => { ws = null; };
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

async function faire(quoi, a) {
  const t = await onglet();
  if (quoi === 'onglet') return { titre: t.title || '', url: t.url || '' };
  if (quoi === 'aller') {
    const u = String(a.url || ''); if (!/^https?:\/\//i.test(u)) throw new Error('une adresse commence par http:// ou https://');
    if (a.nouvel) { const n = await chrome.tabs.create({ url: u }); return { url: u, onglet: n.id }; }
    await chrome.tabs.update(t.id, { url: u }); return { url: u };
  }
  if (quoi === 'precedent') { await chrome.tabs.goBack(t.id); return { fait: true }; }
  if (quoi === 'suivant') { await chrome.tabs.goForward(t.id); return { fait: true }; }
  if (quoi === 'recharger') { await chrome.tabs.reload(t.id); return { fait: true }; }
  if (['lire', 'remplir', 'cliquer', 'defiler'].includes(quoi)) return dansLOnglet(t, quoi, a);
  throw new Error('je ne sais pas faire « ' + String(quoi).slice(0, 30) + ' » dans le navigateur');
}

/* Ce qui s'exécute dans la page : une seule fonction, entière (le navigateur l'y copie). Les champs et les boutons se
   retrouvent par leur rang dans la même liste, vérifié par leur intitulé : la page a changé, rien n'est touché. */
function dansLaPage(quoi, a) {
  const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  /* un secret : un mot de passe, un code à usage unique, une carte bancaire ; sa valeur ne se lit ni ne s'écrit jamais */
  const secret = el => el.type === 'password' || /(?:^|\s)(?:current-password|new-password|one-time-code|cc-[a-z-]+)(?:\s|$)/.test(el.autocomplete || '') || /mot.?de.?passe|passw|pwd|\bpin\b|cvv|cvc|crypto|code.?secret|num[ée]ro.?de.?carte|card.?number/i.test([el.name, el.id, el.getAttribute('aria-label'), el.placeholder].join(' '));
  const net = s => String(s || '').replace(/\s+/g, ' ').trim();
  const etiquette = el => {
    let t = '';
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.innerText; }
    if (!t && el.closest('label')) t = el.closest('label').innerText;
    if (!t && el.getAttribute('aria-labelledby')) t = el.getAttribute('aria-labelledby').split(/\s+/).map(i => (document.getElementById(i) || {}).innerText || '').join(' ');
    return net(t || el.getAttribute('aria-label') || el.placeholder || el.title || el.name || el.id).replace(/\s*\*$/, '').slice(0, 80);
  };
  const champs = () => [...document.querySelectorAll('input, textarea, select')].filter(el => !['hidden', 'submit', 'button', 'reset', 'image', 'file'].includes(el.type) && !el.disabled && !el.readOnly && visible(el)).slice(0, 80);
  const texteBouton = el => net(el.innerText || el.value || el.getAttribute('aria-label') || el.title).slice(0, 60);
  const boutons = () => [...document.querySelectorAll('button, input[type=submit], input[type=button], a[href], [role=button]')].filter(el => visible(el) && texteBouton(el)).slice(0, 120);
  if (quoi === 'lire') {
    const c = champs(), b = boutons();
    return {
      titre: document.title, url: location.href,
      titres: [...document.querySelectorAll('h1, h2, h3')].filter(visible).map(h => net(h.innerText)).filter(Boolean).slice(0, 20),
      texte: String(document.body ? document.body.innerText : '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').slice(0, Math.min(20000, +a.max || 8000)),
      champs: c.map((el, i) => {
        const s = secret(el), coche = el.type === 'checkbox' || el.type === 'radio';
        return { i: i, etiquette: etiquette(el), type: el.tagName === 'SELECT' ? 'liste' : el.tagName === 'TEXTAREA' ? 'zone' : (el.type || 'text'), nom: String(el.name || el.id || '').slice(0, 60), auto: String(el.autocomplete || '').slice(0, 40), requis: !!el.required, secret: s,
          valeur: s ? '' : coche ? (el.checked ? 'oui' : '') : String(el.value || '').slice(0, 200), options: el.tagName === 'SELECT' ? [...el.options].slice(0, 40).map(o => net(o.text)) : undefined };
      }),
      boutons: b.map((el, i) => ({ i: i, texte: texteBouton(el), envoie: (el.type === 'submit') || (el.tagName === 'BUTTON' && !el.getAttribute('type') && !!el.form), lien: el.tagName === 'A' ? String(el.href).slice(0, 300) : '' })),
      haut: Math.round(scrollY), hauteur: Math.round(document.documentElement.scrollHeight), vue: innerHeight
    };
  }
  if (quoi === 'remplir') {
    const c = champs(), faits = [], refus = [];
    for (const x of (a.champs || []).slice(0, 80)) {
      const el = c[x.i];
      if (!el || etiquette(el) !== x.etiquette) { refus.push({ i: x.i, raison: 'change' }); continue; }
      if (secret(el)) { refus.push({ i: x.i, raison: 'secret' }); continue; }
      const v = String(x.valeur == null ? '' : x.valeur);
      if (el.tagName === 'SELECT') {
        const o = [...el.options].find(o => net(o.text).toLowerCase() === v.toLowerCase()) || [...el.options].find(o => net(o.text).toLowerCase().startsWith(v.toLowerCase()) && v);
        if (!o) { refus.push({ i: x.i, raison: 'option' }); continue; }
        el.value = o.value;
      } else if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v && !/^(non|faux|0|false)$/i.test(v);
      else {
        /* le setter natif : une page faite avec React ou Vue voit la valeur comme si elle était tapée */
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, d = Object.getOwnPropertyDescriptor(proto, 'value');
        el.focus(); if (d && d.set) d.set.call(el, v); else el.value = v;
      }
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
  if (m && m.type === 'etat?') { reglage().then(r => repondre({ relie: !!(ws && ws.readyState === 1 && r.jeton), jeton: !!r.jeton, port: r.port })); return true; }
  if (m && m.type === 'oublier') { chrome.storage.local.remove('jeton').then(() => { if (ws) ws.close(); repondre({ ok: true }); }); return true; }
  return false;
});

/* rester relié : une alarme réveille l'extension toutes les 30 s, et un signe de vie garde la connexion ouverte */
chrome.alarms.create('blue', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => { if (ws && ws.readyState === 1) envoyer({ type: 'vivant' }); else relier(); });
chrome.runtime.onStartup.addListener(() => relier());
chrome.runtime.onInstalled.addListener(() => relier());
relier();
