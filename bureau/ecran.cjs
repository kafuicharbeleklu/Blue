/* Voir l'écran et agir dessus : le pilotage (Claude), dans le processus principal.

   - capturer() : l'écran principal, réduit pour tenir dans 1280 × 800 (ce que
     Claude lit le mieux), en JPEG. Claude donne ses coordonnées dans l'espace
     de cette capture ; elles sont ramenées à l'écran avant d'agir.
   - agir(nom, entree) : une action du « computer toolset » de Claude (clics,
     glisser, défiler, taper, touches, attendre, position du curseur, capture,
     zoom), par un petit processus d'aide propre au système, lancé une fois par
     tâche, sans rien installer :
       Windows : PowerShell et SendInput, conscient de la mise à l'échelle
                 (des pixels réels) ; le texte passe en Unicode, quelle que
                 soit la disposition du clavier (AZERTY compris) ;
       Linux   : Python et XTest (X11) ; sous Wayland, le système refuse les
                 entrées simulées ;
       macOS   : JavaScript for Automation (CoreGraphics, System Events) ; il
                 faut autoriser Blue dans Réglages, Confidentialité :
                 Accessibilité et Enregistrement de l'écran.
   Les noms de touches sont ceux de xdotool (« Return », « ctrl+s »), comme
   Claude les donne.
   - destinataires(cibles) : avant une action d'entrée, l'application qui la
     recevrait, pour les garde-fous (garde.cjs) : celle du premier plan pour
     le clavier, celle de la fenêtre sous le point visé pour la souris. Le même
     processus d'aide la lit : sous Windows, GetForegroundWindow et
     WindowFromPoint, le nom du processus et la classe de la fenêtre ; sous
     Linux, _NET_ACTIVE_WINDOW (ou le focus, sans gestionnaire de fenêtres) et
     la pile des fenêtres, leur WM_CLASS, sans celles que les clics traversent
     (leur forme d'entrée) ; sous macOS, le processus au premier plan par
     System Events, et les fenêtres de CoreGraphics. La lecture est bornée
     (LIMITE_LECTURE) ; en essai, blueEtat la simule. */
'use strict';
const { desktopCapturer, screen } = require('electron');
const { spawn } = require('child_process');

const MAX_L = 1280, MAX_H = 800, QUALITE = 85;
/* le temps que le processus d'aide a pour dire l'application au premier plan (System Events peut être lent à démarrer) */
const LIMITE_LECTURE = 3000;
const pause = (ms, signal) => new Promise((ok, ko) => {
  if (signal && signal.aborted) return ko(arret());
  const t = setTimeout(() => { if (signal) signal.removeEventListener('abort', fin); ok(); }, ms);
  const fin = () => { clearTimeout(t); ko(arret()); };
  if (signal) signal.addEventListener('abort', fin, { once: true });
});
const arret = () => Object.assign(new Error('arrêté'), { arret: true });
/* une promesse, ou null passé `ms` (ou si elle échoue) ; l'arrêt (signal) la coupe */
const borne = (p, ms, signal) => new Promise((ok, ko) => {
  if (signal && signal.aborted) return ko(arret());
  const fin = () => { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); };
  const stop = () => { fin(); ko(arret()); };
  const t = setTimeout(() => { fin(); ok(null); }, ms);
  if (signal) signal.addEventListener('abort', stop, { once: true });
  p.then(v => { fin(); ok(v); }, () => { fin(); ok(null); });
});

/* l'écran principal : sa place et sa taille dans l'espace des entrées (des pixels réels sous Windows et Linux, des
   points sous macOS), et la taille de la capture qui en tient dans 1280 × 800 */
function geometrie() {
  const d = screen.getPrimaryDisplay(), f = process.platform === 'darwin' ? 1 : d.scaleFactor;
  const e = { x: Math.round(d.bounds.x * f), y: Math.round(d.bounds.y * f), w: Math.round(d.size.width * f), h: Math.round(d.size.height * f) };
  const k = Math.min(1, MAX_L / e.w, MAX_H / e.h);
  return { d: d, e: e, w: Math.max(1, Math.round(e.w * k)), h: Math.max(1, Math.round(e.h * k)) };
}
async function source(w, h) {
  const g = geometrie(), l = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w, height: h } });
  const s = l.find(x => String(x.display_id) === String(g.d.id)) || l[0];
  if (!s || !s.thumbnail || s.thumbnail.isEmpty()) throw new Error('la capture de l\'écran a échoué (autorisation refusée, ou écran verrouillé)');
  return s.thumbnail;
}

class Ecran {
  constructor(op) {
    op = op || {};
    /* essai : les entrées ne partent pas, elles sont notées (BLUE_BUREAU_ESSAI sans affichage utilisable) */
    this.noter = op.noter || null; this.aide = null; this.attente = []; this.tampon = '';
    this.vue = null; /* la dernière capture : sa taille, pour ramener les coordonnées */
    this.curseur = null; /* là où Blue a laissé le curseur, dans l'espace des entrées */
    /* autour de chaque geste de la souris, et de chaque touche : le processus principal y laisse passer les clics à
       travers Blue, note où le curseur doit être, et lâche Échap le temps que Blue s'en serve lui-même */
    this.avant = op.avant || (() => {}); this.apres = op.apres || (() => {}); this.avantTouche = op.avantTouche || (() => {});
    /* essai : l'application au premier plan simulée, { app, sous } (undefined : la vraie lecture) ; ce processus, dont
       les fenêtres (Blue, le halo) ne comptent pas sous le point sous macOS */
    this.simule = op.premier || null; this.soi = op.soi || process.pid;
  }
  /* un point de l'espace des entrées, dans celui de l'écran d'Electron (pour le comparer au curseur réel) */
  versDip(p) { const g = geometrie(), f = process.platform === 'darwin' ? 1 : g.d.scaleFactor; return { x: p.x / f, y: p.y / f }; }
  /* ---- les coordonnées ---- */
  versEcran(c) {
    const g = geometrie(), v = this.vue || { w: g.w, h: g.h };
    if (!Array.isArray(c) || c.length !== 2 || !c.every(n => typeof n === 'number' && isFinite(n))) throw new Error('coordonnées invalides');
    const x = Math.min(v.w - 1, Math.max(0, c[0])), y = Math.min(v.h - 1, Math.max(0, c[1]));
    return { x: g.e.x + Math.round(x * g.e.w / v.w), y: g.e.y + Math.round(y * g.e.h / v.h) };
  }
  versCapture(p) {
    const g = geometrie(), v = this.vue || { w: g.w, h: g.h };
    return [Math.round((p.x - g.e.x) * v.w / g.e.w), Math.round((p.y - g.e.y) * v.h / g.e.h)];
  }
  /* ---- voir ---- */
  async capturer() {
    const g = geometrie(), im = await source(g.w, g.h), t = im.getSize();
    this.vue = { w: t.width, h: t.height };
    return { media: 'image/jpeg', data: im.toJPEG(QUALITE).toString('base64'), w: t.width, h: t.height };
  }
  /* une zone de la capture, à pleine résolution, agrandie pour tenir dans 1280 × 800 ; les coordonnées restent
     celles de la capture entière */
  async zoom(r) {
    if (!Array.isArray(r) || r.length !== 4) throw new Error('zone invalide');
    const g = geometrie(), a = this.versEcran([r[0], r[1]]), b = this.versEcran([r[2], r[3]]);
    const x0 = Math.min(a.x, b.x) - g.e.x, y0 = Math.min(a.y, b.y) - g.e.y, w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    if (w < 4 || h < 4) throw new Error('zone trop petite');
    const im = await source(g.e.w, g.e.h), t = im.getSize(), k = t.width / g.e.w;
    const c = im.crop({ x: Math.round(x0 * k), y: Math.round(y0 * k), width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
    const s = c.getSize(), q = Math.min(MAX_L / s.width, MAX_H / s.height), z = c.resize({ width: Math.max(1, Math.round(s.width * q)), height: Math.max(1, Math.round(s.height * q)), quality: 'best' });
    return { media: 'image/jpeg', data: z.toJPEG(QUALITE).toString('base64') };
  }
  /* ---- le processus d'aide ---- */
  demarrer() {
    if (this.aide || this.noter) return;
    const p = process.platform;
    const [cmd, args] = p === 'win32' ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(AIDE_WINDOWS, 'utf16le').toString('base64')]]
      : p === 'darwin' ? ['osascript', ['-l', 'JavaScript', '-e', AIDE_MAC]]
      : ['python3', ['-c', AIDE_LINUX]];
    const a = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.aide = a; this.pret = new Promise((ok, ko) => { this.surPret = ok; this.surEchec = ko; });
    let erreurs = '';
    a.stdout.setEncoding('utf8');
    a.stdout.on('data', d => { this.tampon += d; let i; while ((i = this.tampon.indexOf('\n')) >= 0) { const l = this.tampon.slice(0, i).trim(); this.tampon = this.tampon.slice(i + 1); if (l) this.recevoir(l); } });
    a.stderr.on('data', d => { erreurs = (erreurs + d).slice(-2000); });
    const mort = msg => { const e = new Error(msg); this.aide = null; if (this.surEchec) this.surEchec(e); this.attente.splice(0).forEach(x => x.ko(e)); };
    a.on('error', () => mort(p === 'linux' ? 'il faut python3 sur ce poste' : 'le processus d\'aide ne démarre pas'));
    a.on('exit', () => mort('le processus d\'aide s\'est arrêté' + (erreurs.trim() ? ' : ' + erreurs.trim().split('\n').pop() : '')));
  }
  /* le processus d'aide démarré et prêt (PowerShell compile d'abord son C#) */
  async prete() {
    this.demarrer();
    await Promise.race([this.pret, pause(20000).then(() => { throw new Error('le processus d\'aide ne répond pas'); })]);
    if (!this.aide) throw new Error('le processus d\'aide s\'est arrêté');
  }
  recevoir(l) {
    let o; try { o = JSON.parse(l); } catch (e) { return; }
    if (o.pret) { if (this.surPret) this.surPret(); this.surPret = this.surEchec = null; return; }
    const x = this.attente.shift(); if (!x) return;
    if (o.ok) x.ok(o); else x.ko(new Error(o.erreur || 'action refusée'));
  }
  /* une commande au processus d'aide ; le JSON part en ASCII (\uXXXX), quel que soit l'encodage de la console */
  async envoyer(c) {
    if (this.noter) { this.noter(c); return c.f === 'position' ? { ok: true, p: this.curseur ? this.curseur.x + ',' + this.curseur.y : '0,0' } : { ok: true }; }
    await this.prete();
    return new Promise((ok, ko) => {
      this.attente.push({ ok: ok, ko: ko });
      this.aide.stdin.write(JSON.stringify(c).replace(/[\u007f-￿]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')) + '\n');
    });
  }
  arreter() { if (this.aide) { try { this.aide.stdin.end(); this.aide.kill(); } catch (e) { } this.aide = null; } }

  /* ---- l'application qui recevrait une action (les garde-fous) ----
     `cibles` vient de garde.cjs : { clavier: true } pour le clavier, { point } pour la souris (des coordonnées de la
     capture, ou null : là où est le curseur), ou { physique } (des pixels du bureau, ceux de Windows-MCP). Pour chacune : { nom, classe } d'une application, null s'il n'y en a pas,
     undefined si la lecture n'a pas abouti à temps (processus d'aide arrêté ou lent, Wayland). Une réponse qui arrive
     après la borne est lue et laissée : les réponses suivent l'ordre des commandes. */
  async destinataires(cibles, signal) {
    const l = [];
    for (const c of cibles || []) l.push(await this.destinataire(c || {}, signal));
    return l;
  }
  async destinataire(c, signal) {
    const s = this.simule ? this.simule() : undefined;
    if (s !== undefined) return !s ? null : c.clavier || !('sous' in s) ? s.app : s.sous;
    if (this.noter) return undefined;
    const cmd = { f: 'premier', soi: this.soi };
    if (!c.clavier) {
      let p = null;
      /* `physique` : des pixels du bureau déjà (ceux des outils de Windows-MCP), dans l'espace des entrées sous Windows */
      try { p = c.physique ? { x: Math.round(c.physique[0]), y: Math.round(c.physique[1]) } : c.point ? this.versEcran(c.point) : this.curseur; } catch (e) { return undefined; }
      cmd.sous = true; if (p) { cmd.x = p.x; cmd.y = p.y; }
    }
    /* le démarrage du processus d'aide (la première action d'une tâche) ne compte pas dans la borne de la lecture */
    if (!(await borne(this.prete().then(() => true), 20000, signal))) return undefined;
    const r = await borne(this.envoyer(cmd), LIMITE_LECTURE, signal);
    if (!r) return undefined;
    /* sous le point ; à défaut (une lecture que ce système n'a pas faite), l'application au premier plan */
    return c.clavier ? r.app : r.sous !== undefined ? r.sous : r.app;
  }

  /* la fenêtre au premier plan, pour la discrétion de Blue (les idées 24 et 31) : { x, y, w, h, plein, ecran } en pixels
     de l'écran (en points sous macOS), { soi: true } quand c'est Blue, null sans fenêtre ; undefined si la lecture n'a
     pas abouti à temps (le processus d'aide lent ou arrêté, Wayland) */
  async fenetre() {
    if (this.noter) return undefined;
    if (!(await borne(this.prete().then(() => true), 20000))) return undefined;
    const r = await borne(this.envoyer({ f: 'fenetre', soi: this.soi }), LIMITE_LECTURE);
    return r ? r.f : undefined;
  }

  /* ---- les gestes élémentaires ---- */
  async bouger(c) { const p = this.versEcran(c); this.avant(); try { await this.envoyer({ f: 'bouger', x: p.x, y: p.y }); this.curseur = p; } finally { this.apres(p); } }
  async bouton(b, bas) { this.avant(); try { await this.envoyer(PLATEFORME.bouton(b, bas)); } finally { this.apres(this.curseur); } }
  async touche(nom, bas) { await this.avantTouche(nom, bas); await this.envoyer(PLATEFORME.touche(nom, bas, this)); }
  async modifs(texte, bas) {
    const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean); if (!l.every(m => MODIFS[m.toLowerCase()])) throw new Error('touche de modification inconnue : ' + texte);
    for (const m of bas ? l : l.slice().reverse()) await this.touche(MODIFS[m.toLowerCase()], bas);
  }
  /* « ctrl+shift+s » : les modificateurs enfoncés, la touche, puis relâchés dans l'ordre inverse */
  async combinaison(texte, fois) {
    const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean); if (!l.length) throw new Error('touche vide');
    const touche = l.pop(), mods = l.map(m => { const k = MODIFS[m.toLowerCase()]; if (!k) throw new Error('touche de modification inconnue : ' + m); return k; });
    for (let i = 0; i < Math.max(1, Math.min(100, fois || 1)); i++) {
      for (const m of mods) await this.touche(m, true);
      try { await this.touche(touche, true); await this.touche(touche, false); }
      finally { for (const m of mods.slice().reverse()) await this.touche(m, false); }
    }
  }
  async ecrire(t) {
    /* un retour à la ligne est la touche Entrée, une tabulation la touche Tab ; le reste part en texte */
    for (const [i, morceau] of String(t).split(/(\r?\n|\t)/).entries()) {
      if (!morceau) continue;
      if (i % 2) { await this.combinaison(morceau === '\t' ? 'Tab' : 'Return'); continue; }
      for (let j = 0; j < morceau.length; j += 200) await this.envoyer({ f: 'texte', t: morceau.slice(j, j + 200) });
    }
  }
  async cliquer(nom, e) {
    if (e.coordinate) await this.bouger(e.coordinate);
    const b = nom === 'right_click' ? 'droit' : nom === 'middle_click' ? 'milieu' : 'gauche', n = nom === 'double_click' ? 2 : nom === 'triple_click' ? 3 : 1;
    if (e.text) await this.modifs(e.text, true);
    try { for (let i = 0; i < n; i++) { await this.bouton(b, true); await this.bouton(b, false); if (i < n - 1) await pause(60); } }
    finally { if (e.text) await this.modifs(e.text, false); }
  }

  /* ---- une action du toolset : son résultat (un texte, ou une image pour la capture et le zoom) ---- */
  async agir(nom, e, signal) {
    e = e || {};
    if (signal && signal.aborted) throw arret();
    switch (nom) {
      case 'screenshot': await pause(250, signal); return { image: await this.capturer() };
      case 'zoom': return { image: await this.zoom(e.region) };
      case 'left_click': case 'right_click': case 'middle_click': case 'double_click': case 'triple_click': await this.cliquer(nom, e); return { texte: 'OK' };
      case 'mouse_move': await this.bouger(e.coordinate); return { texte: 'OK' };
      case 'left_mouse_down': await this.bouton('gauche', true); return { texte: 'OK' };
      case 'left_mouse_up': await this.bouton('gauche', false); return { texte: 'OK' };
      case 'left_click_drag': {
        const a = this.versEcran(e.start_coordinate), b = this.versEcran(e.coordinate);
        if (e.text) await this.modifs(e.text, true);
        try {
          await this.bouger(e.start_coordinate); await this.bouton('gauche', true);
          /* un glissé en quelques pas, pour que l'application le voie bouger */
          for (let i = 1; i <= 8; i++) { await this.envoyer({ f: 'bouger', x: Math.round(a.x + (b.x - a.x) * i / 8), y: Math.round(a.y + (b.y - a.y) * i / 8) }); await pause(15, signal); }
          this.curseur = b; await this.bouton('gauche', false);
        } finally { if (e.text) await this.modifs(e.text, false); }
        return { texte: 'OK' };
      }
      case 'scroll': {
        const n = Math.max(1, Math.min(30, Math.round(e.scroll_amount || 3))), dir = String(e.scroll_direction || 'down');
        if (!/^(up|down|left|right)$/.test(dir)) throw new Error('sens de défilement inconnu');
        if (e.coordinate) await this.bouger(e.coordinate);
        if (e.text) await this.modifs(e.text, true);
        try { await this.envoyer(PLATEFORME.molette(dir, n)); } finally { if (e.text) await this.modifs(e.text, false); }
        return { texte: 'OK' };
      }
      case 'type': if (typeof e.text !== 'string') throw new Error('texte manquant'); await this.ecrire(e.text); return { texte: 'OK' };
      case 'key': await this.combinaison(e.text, e.repeat); return { texte: 'OK' };
      case 'hold_key': {
        const l = String(e.text || '').split('+').map(x => x.trim()).filter(Boolean); if (!l.length) throw new Error('touche vide');
        for (const k of l) await this.touche(MODIFS[k.toLowerCase()] || k, true);
        try { await pause(Math.min(10, Math.max(0, Number(e.duration) || 0)) * 1000, signal); }
        finally { for (const k of l.slice().reverse()) await this.touche(MODIFS[k.toLowerCase()] || k, false); }
        return { texte: 'OK' };
      }
      case 'wait': await pause(Math.min(15, Math.max(0, Number(e.duration) || 1)) * 1000, signal); return { texte: 'OK' };
      case 'cursor_position': {
        const r = await this.envoyer({ f: 'position' }), [x, y] = String(r.p || '0,0').split(',').map(Number);
        const c = this.versCapture({ x: x, y: y }); return { texte: 'X=' + c[0] + ',Y=' + c[1] };
      }
      default: throw new Error('action inconnue : ' + nom);
    }
  }
}

/* les modificateurs, par leurs noms xdotool et ceux que Claude emploie */
const MODIFS = { ctrl: 'ctrl', control: 'ctrl', control_l: 'ctrl', control_r: 'ctrl', alt: 'alt', alt_l: 'alt', alt_r: 'alt', option: 'alt', shift: 'shift', shift_l: 'shift', shift_r: 'shift', super: 'super', super_l: 'super', super_r: 'super', win: 'super', windows: 'super', cmd: 'super', command: 'super', meta: 'super' };
/* les noms des touches spéciales (xdotool), ramenés à un nom commun */
const NOMS = { return: 'Return', enter: 'Return', kp_enter: 'Return', tab: 'Tab', escape: 'Escape', esc: 'Escape', backspace: 'BackSpace', delete: 'Delete', del: 'Delete', insert: 'Insert', home: 'Home', end: 'End', page_up: 'Page_Up', prior: 'Page_Up', pageup: 'Page_Up', page_down: 'Page_Down', next: 'Page_Down', pagedown: 'Page_Down', left: 'Left', up: 'Up', right: 'Right', down: 'Down', space: 'space', caps_lock: 'Caps_Lock', num_lock: 'Num_Lock', print: 'Print', pause: 'Pause', menu: 'Menu', ctrl: 'ctrl', alt: 'alt', shift: 'shift', super: 'super' };
for (let i = 1; i <= 24; i++) NOMS['f' + i] = 'F' + i;
/* les signes que xdotool nomme : « plus », « comma »… */
const SIGNES = { plus: '+', minus: '-', equal: '=', comma: ',', period: '.', slash: '/', backslash: '\\', semicolon: ';', colon: ':', apostrophe: '\'', quotedbl: '"', bracketleft: '[', bracketright: ']', braceleft: '{', braceright: '}', grave: '`', asterisk: '*', underscore: '_', question: '?', exclam: '!', at: '@', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', parenleft: '(', parenright: ')', less: '<', greater: '>', bar: '|', asciitilde: '~', asciicircum: '^' };
function nomTouche(n) {
  const s = String(n || ''); if (!s) throw new Error('touche vide');
  if (s.length === 1) return { car: s };
  const l = s.toLowerCase();
  if (NOMS[l]) return { nom: NOMS[l] };
  if (SIGNES[l]) return { car: SIGNES[l] };
  const kp = /^kp_(\d)$/i.exec(s); if (kp) return { car: kp[1] };
  throw new Error('touche inconnue : ' + s);
}

/* ---- Windows : les codes de touches virtuelles ---- */
const VK = { Return: 0x0d, Tab: 0x09, Escape: 0x1b, BackSpace: 0x08, Delete: 0x2e, Insert: 0x2d, Home: 0x24, End: 0x23, Page_Up: 0x21, Page_Down: 0x22, Left: 0x25, Up: 0x26, Right: 0x27, Down: 0x28, space: 0x20, Caps_Lock: 0x14, Num_Lock: 0x90, Print: 0x2c, Pause: 0x13, Menu: 0x5d, ctrl: 0x11, alt: 0x12, shift: 0x10, super: 0x5b };
for (let i = 1; i <= 24; i++) VK['F' + i] = 0x6f + i;
const ETENDUES = new Set([0x2e, 0x2d, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5b, 0x5d, 0x2c, 0x90]);
/* ---- macOS : les codes de touches (kVK) des touches spéciales ; un caractère passe par System Events, qui suit la
   disposition du clavier (sur un AZERTY, le code de la lettre A d'un QWERTY est le Q) ---- */
const KVK = { Return: 36, Tab: 48, space: 49, BackSpace: 51, Escape: 53, Delete: 117, Home: 115, End: 119, Page_Up: 116, Page_Down: 121, Left: 123, Right: 124, Down: 125, Up: 126, Caps_Lock: 57, super: 55, shift: 56, alt: 58, ctrl: 59, F1: 122, F2: 120, F3: 99, F4: 118, F5: 96, F6: 97, F7: 98, F8: 100, F9: 101, F10: 109, F11: 103, F12: 111, Insert: 114, Menu: 110 };
/* ---- Linux (X11) : les noms de keysyms ---- */
const KEYSYM = { ctrl: 'Control_L', alt: 'Alt_L', shift: 'Shift_L', super: 'Super_L' };

const PLATEFORME = process.platform === 'win32' ? {
  bouton: (b, bas) => ({ f: 'souris', flags: { gauche: bas ? 0x2 : 0x4, droit: bas ? 0x8 : 0x10, milieu: bas ? 0x20 : 0x40 }[b], data: 0 }),
  molette: (dir, n) => dir === 'up' || dir === 'down' ? { f: 'souris', flags: 0x800, data: (dir === 'up' ? 1 : -1) * 120 * n } : { f: 'souris', flags: 0x1000, data: (dir === 'right' ? 1 : -1) * 120 * n },
  touche: (n, bas) => { const t = nomTouche(n); if (t.nom) { const vk = VK[t.nom]; if (vk == null) throw new Error('touche inconnue : ' + n); return { f: 'vk', vk: vk, haut: !bas, etendue: ETENDUES.has(vk) }; } return { f: 'car', c: t.car, haut: !bas }; }
} : process.platform === 'darwin' ? {
  bouton: (b, bas) => ({ f: 'bouton', b: b, bas: bas }),
  molette: (dir, n) => ({ f: 'molette', dx: dir === 'left' ? n : dir === 'right' ? -n : 0, dy: dir === 'up' ? n : dir === 'down' ? -n : 0 }),
  touche: (n, bas) => { const t = nomTouche(n); if (t.nom) { const k = KVK[t.nom]; if (k == null) throw new Error('touche inconnue : ' + n); return { f: 'code', k: k, bas: bas }; } return { f: 'car', c: t.car, bas: bas }; }
} : {
  bouton: (b, bas) => ({ f: 'bouton', b: { gauche: 1, milieu: 2, droit: 3 }[b], bas: bas }),
  molette: (dir, n) => ({ f: 'molette', b: { up: 4, down: 5, left: 6, right: 7 }[dir], n: n }),
  touche: (n, bas) => { const t = nomTouche(n); return t.nom ? { f: 'touche', k: KEYSYM[t.nom] || t.nom, bas: bas } : { f: 'touche', c: t.car, bas: bas }; }
};

/* ---- les processus d'aide ----
   Windows : un caractère dans une combinaison (« ctrl+s ») passe par VkKeyScanW (la disposition du clavier) ; le
   texte, par KEYEVENTF_UNICODE */
const AIDE_WINDOWS = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class BlueEntrees {
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KI { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct U { [FieldOffset(0)] public MI mi; [FieldOffset(0)] public KI ki; }
  [StructLayout(LayoutKind.Sequential)] public struct IN { public uint type; public U u; }
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int x, y; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, IN[] i, int size);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern short VkKeyScanW(char c);
  public static void Conscient() { try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {} try { SetProcessDPIAware(); } catch {} }
  static void Envoyer(IN[] l) { if (SendInput((uint)l.Length, l, Marshal.SizeOf(typeof(IN))) != l.Length) throw new Exception("SendInput a refusé l'entrée (" + Marshal.GetLastWin32Error() + ")"); }
  public static void Souris(uint flags, int data) { var i = new IN(); i.type = 0; i.u.mi.flags = flags; i.u.mi.data = unchecked((uint)data); Envoyer(new IN[] { i }); }
  static IN Touche(ushort vk, ushort scan, uint flags) { var i = new IN(); i.type = 1; i.u.ki.vk = vk; i.u.ki.scan = scan; i.u.ki.flags = flags; return i; }
  public static void Vk(int vk, bool haut, bool etendue) { Envoyer(new IN[] { Touche((ushort)vk, 0, (haut ? 2u : 0u) | (etendue ? 1u : 0u)) }); }
  public static void Car(char c, bool haut) { short r = VkKeyScanW(c); if (r == -1) throw new Exception("touche introuvable sur ce clavier : " + c); Vk(r & 0xff, haut, false); }
  public static void Texte(string t) { foreach (char c in t) { Envoyer(new IN[] { Touche(0, c, 4u), Touche(0, c, 6u) }); System.Threading.Thread.Sleep(3); } }
  public static string Position() { PT p; GetCursorPos(out p); return p.x + "," + p.y; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint quoi);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowExW(IntPtr parent, IntPtr apres, string classe, string titre);
  static string Chaine(string s) {
    var b = new System.Text.StringBuilder("\"");
    foreach (char c in s ?? "") { if (c == '"' || c == '\\') { b.Append('\\'); b.Append(c); } else if (c < ' ' || c > '~') b.Append("\\u" + ((int)c).ToString("x4")); else b.Append(c); }
    return b.Append('"').ToString();
  }
  /* l'application d'une fenêtre : le nom de son processus et la classe de sa fenêtre principale ; une application du
     Store (les Paramètres) est tenue par ApplicationFrameHost : la sienne est dans la fenêtre enfant CoreWindow */
  static string Appli(IntPtr h) {
    if (h == IntPtr.Zero) return "null";
    IntPtr r = GetAncestor(h, 2); if (r != IntPtr.Zero) h = r;
    var s = new System.Text.StringBuilder(256); GetClassNameW(h, s, s.Capacity); string classe = s.ToString();
    uint pid = 0; GetWindowThreadProcessId(h, out pid);
    if (classe == "ApplicationFrameWindow") {
      IntPtr e = FindWindowExW(h, IntPtr.Zero, "Windows.UI.Core.CoreWindow", null);
      if (e != IntPtr.Zero) { uint p2 = 0; GetWindowThreadProcessId(e, out p2); if (p2 != 0) pid = p2; }
    }
    string nom = "";
    try { nom = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { }
    return "{\"nom\":" + Chaine(nom) + ",\"classe\":" + Chaine(classe) + "}";
  }
  public static string Premier() { return Appli(GetForegroundWindow()); }
  /* la fenêtre au premier plan, pour la discrétion de Blue (02/12/2026, les idées 24 et 31) : sa place et celle de son
     écran (en pixels), et si elle le couvre en entier sans être agrandie (un plein écran : une vidéo, un jeu, une
     présentation ; ou ce que Windows dit lui-même, D3D en plein écran ou le mode présentation) ; ni le bureau ni la barre
     des tâches ; Blue lui-même (soi) se dit à part */
  [StructLayout(LayoutKind.Sequential)] public struct RC { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct MON { public int taille; public RC ecran, travail; public uint drapeaux; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RC r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfoW(IntPtr m, ref MON i);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
  public static string Fenetre(uint soi) {
    IntPtr h = GetForegroundWindow(); if (h == IntPtr.Zero) return "null";
    IntPtr a = GetAncestor(h, 2); if (a != IntPtr.Zero) h = a;
    if (!IsWindowVisible(h) || IsIconic(h)) return "null";
    var s = new System.Text.StringBuilder(256); GetClassNameW(h, s, s.Capacity); string classe = s.ToString();
    if (classe == "Progman" || classe == "WorkerW" || classe == "Shell_TrayWnd" || classe == "Shell_SecondaryTrayWnd") return "null";
    uint pid = 0; GetWindowThreadProcessId(h, out pid); if (pid == soi) return "{\"soi\":true}";
    int cachee = 0; try { DwmGetWindowAttribute(h, 14, out cachee, 4); } catch { } if (cachee != 0) return "null";
    RC f; if (!GetWindowRect(h, out f)) return "null";
    var m = new MON(); m.taille = Marshal.SizeOf(typeof(MON)); GetMonitorInfoW(MonitorFromWindow(h, 2), ref m);
    int etat = 0; try { SHQueryUserNotificationState(out etat); } catch { }
    bool plein = (f.l <= m.ecran.l && f.t <= m.ecran.t && f.r >= m.ecran.r && f.b >= m.ecran.b && !IsZoomed(h)) || etat == 3 || etat == 4;
    return "{\"x\":" + f.l + ",\"y\":" + f.t + ",\"w\":" + (f.r - f.l) + ",\"h\":" + (f.b - f.t) + ",\"plein\":" + (plein ? "true" : "false") + ",\"ecran\":{\"x\":" + m.ecran.l + ",\"y\":" + m.ecran.t + ",\"w\":" + (m.ecran.r - m.ecran.l) + ",\"h\":" + (m.ecran.b - m.ecran.t) + "}}";
  }
  public static string Sous(int x, int y) { PT p; p.x = x; p.y = y; return Appli(WindowFromPoint(p)); }
  public static string SousCurseur() { PT p; GetCursorPos(out p); return Appli(WindowFromPoint(p)); }
}
'@
[BlueEntrees]::Conscient()
[Console]::Out.WriteLine('{"pret":true}')
while ($null -ne ($l = [Console]::In.ReadLine())) {
  $r = '{"ok":true}'
  try {
    $c = $l | ConvertFrom-Json
    switch ($c.f) {
      'bouger' { [void][BlueEntrees]::SetCursorPos([int]$c.x, [int]$c.y) }
      'souris' { [BlueEntrees]::Souris([uint32]$c.flags, [int]$c.data) }
      'vk' { [BlueEntrees]::Vk([int]$c.vk, [bool]$c.haut, [bool]$c.etendue) }
      'car' { [BlueEntrees]::Car([char][string]$c.c, [bool]$c.haut) }
      'texte' { [BlueEntrees]::Texte([string]$c.t) }
      'position' { $r = '{"ok":true,"p":"' + [BlueEntrees]::Position() + '"}' }
      'premier' {
        $s = ''
        if ($c.sous) { if ($null -ne $c.x) { $s = ',"sous":' + [BlueEntrees]::Sous([int]$c.x, [int]$c.y) } else { $s = ',"sous":' + [BlueEntrees]::SousCurseur() } }
        $r = '{"ok":true,"app":' + [BlueEntrees]::Premier() + $s + '}'
      }
      'fenetre' { $r = '{"ok":true,"f":' + [BlueEntrees]::Fenetre([uint32]$c.soi) + '}' }
    }
  } catch { $r = '{"ok":false,"erreur":' + (ConvertTo-Json -Compress ([string]$_.Exception.Message)) + '}' }
  [Console]::Out.WriteLine($r)
}
`;
/* Linux (X11) : XTest par ctypes ; un caractère sans touche sur ce clavier (un « é » sur un clavier anglais) est posé
   sur une touche libre, et il y reste jusqu'à la fin de la tâche (rendre) : les caractères d'un texte sont posés d'un
   coup, puis une attente laisse la fenêtre lire le nouveau clavier avant la première frappe. Poser et reprendre la touche
   à chaque caractère, comme xdotool, perdait un accent sur vingt, ou en tapait un autre, quand une lettre du clavier
   venait juste avant ; sous charge, même avec des attentes */
const AIDE_LINUX = String.raw`
import ctypes, json, signal, sys, time
try:
    x11 = ctypes.cdll.LoadLibrary('libX11.so.6'); xt = ctypes.cdll.LoadLibrary('libXtst.so.6')
except OSError:
    print(json.dumps({'pret': True}), flush=True)
    for l in sys.stdin: print(json.dumps({'ok': False, 'erreur': 'il faut libX11 et libXtst (X11) ; sous Wayland, les entrées simulées sont refusées'}), flush=True)
    sys.exit(0)
V = ctypes.c_void_p; UL = ctypes.c_ulong
x11.XOpenDisplay.restype = V; x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
x11.XFlush.argtypes = [V]; x11.XSync.argtypes = [V, ctypes.c_int]
x11.XKeysymToKeycode.argtypes = [V, UL]; x11.XKeysymToKeycode.restype = ctypes.c_ubyte
x11.XStringToKeysym.argtypes = [ctypes.c_char_p]; x11.XStringToKeysym.restype = UL
x11.XkbKeycodeToKeysym.argtypes = [V, ctypes.c_ubyte, ctypes.c_int, ctypes.c_int]; x11.XkbKeycodeToKeysym.restype = UL
x11.XDisplayKeycodes.argtypes = [V, ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int)]
x11.XGetKeyboardMapping.argtypes = [V, ctypes.c_ubyte, ctypes.c_int, ctypes.POINTER(ctypes.c_int)]; x11.XGetKeyboardMapping.restype = ctypes.POINTER(UL)
x11.XChangeKeyboardMapping.argtypes = [V, ctypes.c_int, ctypes.c_int, ctypes.POINTER(UL), ctypes.c_int]
x11.XFree.argtypes = [V]; x11.XDefaultRootWindow.argtypes = [V]; x11.XDefaultRootWindow.restype = UL
x11.XQueryPointer.argtypes = [V, UL, ctypes.POINTER(UL), ctypes.POINTER(UL), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_uint)]
xt.XTestFakeMotionEvent.argtypes = [V, ctypes.c_int, ctypes.c_int, ctypes.c_int, UL]
xt.XTestFakeButtonEvent.argtypes = [V, ctypes.c_uint, ctypes.c_int, UL]
xt.XTestFakeKeyEvent.argtypes = [V, ctypes.c_uint, ctypes.c_int, UL]
# l'application au premier plan et celle sous un point (les garde-fous) : la classe des fenêtres (WM_CLASS), leur pile,
# leur forme d'entrée (libXext, que libXtst demande déjà)
class CLASSE(ctypes.Structure): _fields_ = [('res_name', V), ('res_class', V)]
class ATTRIBUTS(ctypes.Structure): _fields_ = [('x', ctypes.c_int), ('y', ctypes.c_int), ('width', ctypes.c_int), ('height', ctypes.c_int), ('border_width', ctypes.c_int), ('depth', ctypes.c_int), ('visual', V), ('root', UL), ('c_class', ctypes.c_int), ('bit_gravity', ctypes.c_int), ('win_gravity', ctypes.c_int), ('backing_store', ctypes.c_int), ('backing_planes', UL), ('backing_pixel', UL), ('save_under', ctypes.c_int), ('colormap', UL), ('map_installed', ctypes.c_int), ('map_state', ctypes.c_int), ('all_event_masks', ctypes.c_long), ('your_event_mask', ctypes.c_long), ('do_not_propagate_mask', ctypes.c_long), ('override_redirect', ctypes.c_int), ('screen', V)]
class RECT(ctypes.Structure): _fields_ = [('x', ctypes.c_short), ('y', ctypes.c_short), ('width', ctypes.c_ushort), ('height', ctypes.c_ushort)]
x11.XInternAtom.argtypes = [V, ctypes.c_char_p, ctypes.c_int]; x11.XInternAtom.restype = UL
x11.XGetWindowProperty.argtypes = [V, UL, UL, ctypes.c_long, ctypes.c_long, ctypes.c_int, UL, ctypes.POINTER(UL), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(UL), ctypes.POINTER(UL), ctypes.POINTER(V)]
x11.XGetClassHint.argtypes = [V, UL, ctypes.POINTER(CLASSE)]
x11.XQueryTree.argtypes = [V, UL, ctypes.POINTER(UL), ctypes.POINTER(UL), ctypes.POINTER(ctypes.POINTER(UL)), ctypes.POINTER(ctypes.c_uint)]
x11.XGetInputFocus.argtypes = [V, ctypes.POINTER(UL), ctypes.POINTER(ctypes.c_int)]
x11.XTranslateCoordinates.argtypes = [V, UL, UL, ctypes.c_int, ctypes.c_int, ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(UL)]
x11.XGetWindowAttributes.argtypes = [V, UL, ctypes.POINTER(ATTRIBUTS)]
x11.XSetErrorHandler.argtypes = [V]; x11.XSetErrorHandler.restype = V
# une fenêtre peut disparaître pendant qu'on la lit : ses erreurs sont ignorées le temps de la lecture (sinon Xlib
# arrêterait ce processus)
IGNORER = ctypes.CFUNCTYPE(ctypes.c_int, V, V)(lambda a, b: 0); IGNORER_P = ctypes.cast(IGNORER, V)
try:
    xe = ctypes.cdll.LoadLibrary('libXext.so.6')
    xe.XShapeGetRectangles.argtypes = [V, UL, ctypes.c_int, ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int)]; xe.XShapeGetRectangles.restype = ctypes.POINTER(RECT)
except OSError: xe = None
d = x11.XOpenDisplay(None)
print(json.dumps({'pret': True}), flush=True)
def propriete(w, nom, n):
    a = x11.XInternAtom(d, nom, 1)
    if not a: return None
    t, f, k, r, p = UL(), ctypes.c_int(), UL(), UL(), V()
    if x11.XGetWindowProperty(d, w, a, 0, n, 0, 0, ctypes.byref(t), ctypes.byref(f), ctypes.byref(k), ctypes.byref(r), ctypes.byref(p)) != 0: return None
    try: return [ctypes.cast(p, ctypes.POINTER(UL))[i] for i in range(k.value)] if p.value and f.value == 32 else None
    finally:
        if p.value: x11.XFree(p)
def classe(w):
    h = CLASSE()
    if not x11.XGetClassHint(d, w, ctypes.byref(h)): return None
    lire = lambda v: ctypes.string_at(v).decode('utf-8', 'replace') if v else ''
    try: n, c = lire(h.res_name), lire(h.res_class)
    finally:
        for v in (h.res_name, h.res_class):
            if v: x11.XFree(v)
    return {'nom': n, 'classe': c} if n or c else None
def arbre(w):
    r, p, e, n = UL(), UL(), ctypes.POINTER(UL)(), ctypes.c_uint()
    if not x11.XQueryTree(d, w, ctypes.byref(r), ctypes.byref(p), ctypes.byref(e), ctypes.byref(n)): return 0, []
    try: return p.value, [e[i] for i in range(n.value)]
    finally:
        if e: x11.XFree(e)
# la fenêtre qui porte une classe : elle-même, ou dans son cadre (le gestionnaire de fenêtres l'y a mise)
def dedans(w, prof=3):
    c = classe(w)
    if c: return w, c
    if prof:
        for e in reversed(arbre(w)[1]):
            r = dedans(e, prof - 1)
            if r: return r
    return None
def vers_haut(w):
    racine = x11.XDefaultRootWindow(d)
    for i in range(40):
        if w in (0, racine): return None
        c = classe(w)
        if c: return c
        w = arbre(w)[0]
    return None
# une fenêtre que les clics traversent en ce point (Blue, le halo : Electron leur laisse un seul pixel en haut à gauche)
def traversee(w, x, y):
    if not xe: return False
    n, o = ctypes.c_int(), ctypes.c_int()
    l = xe.XShapeGetRectangles(d, w, 2, ctypes.byref(n), ctypes.byref(o))
    if not l: return True
    try:
        r = [(l[i].x, l[i].y, l[i].width, l[i].height) for i in range(n.value)]
        return r == [(0, 0, 1, 1)] or not any(a <= x < a + c and b <= y < b + e for a, b, c, e in r)
    finally: x11.XFree(l)
def pointeur():
    w = UL(); x, y, a, b = ctypes.c_int(), ctypes.c_int(), ctypes.c_int(), ctypes.c_int(); m = ctypes.c_uint()
    x11.XQueryPointer(d, x11.XDefaultRootWindow(d), ctypes.byref(w), ctypes.byref(w), ctypes.byref(x), ctypes.byref(y), ctypes.byref(a), ctypes.byref(b), ctypes.byref(m))
    return x.value, y.value
# la fenêtre la plus haute qui prend les clics en ce point, et sa classe ; None s'il n'y en a pas
def sous(x, y):
    racine = x11.XDefaultRootWindow(d)
    for w in reversed(arbre(racine)[1]):
        a = ATTRIBUTS()
        if not x11.XGetWindowAttributes(d, w, ctypes.byref(a)) or a.map_state != 2: continue
        if not (a.x <= x < a.x + a.width + 2 * a.border_width and a.y <= y < a.y + a.height + 2 * a.border_width): continue
        r = dedans(w)
        if not r: continue
        ox, oy, e = ctypes.c_int(), ctypes.c_int(), UL()
        if not x11.XTranslateCoordinates(d, r[0], racine, 0, 0, ctypes.byref(ox), ctypes.byref(oy), ctypes.byref(e)): continue
        if traversee(r[0], x - ox.value, y - oy.value): continue
        return r[1]
    return None
# le premier plan : la fenêtre active du gestionnaire de fenêtres (_NET_ACTIVE_WINDOW) ; sans lui, celle du focus, ou
# celle sous le pointeur quand le focus suit le pointeur (la racine, PointerRoot)
def premier():
    racine = x11.XDefaultRootWindow(d)
    actif = propriete(racine, b'_NET_ACTIVE_WINDOW', 1)
    if actif is not None:
        r = dedans(actif[0]) if actif and actif[0] else None
        return r[1] if r else None
    f, m = UL(), ctypes.c_int(); x11.XGetInputFocus(d, ctypes.byref(f), ctypes.byref(m))
    if f.value in (1, racine): return sous(*pointeur())
    if not f.value: return None
    c = vers_haut(f.value)
    if c: return c
    r = dedans(f.value)
    return r[1] if r else None
# la fenêtre au premier plan, pour la discrétion de Blue (les idées 24 et 31) : sa place (avec son cadre), celle de
# l'écran, et si elle est en plein écran (_NET_WM_STATE_FULLSCREEN, ou l'écran entier couvert) ; ni le bureau ni un
# panneau (leur type) ; Blue lui-même (son _NET_WM_PID, soi) se dit à part
def fenetre(soi):
    racine = x11.XDefaultRootWindow(d)
    actif = propriete(racine, b'_NET_ACTIVE_WINDOW', 1)
    if actif is not None: w = actif[0] if actif else 0
    else:
        f, m = UL(), ctypes.c_int(); x11.XGetInputFocus(d, ctypes.byref(f), ctypes.byref(m)); w = f.value
        if w in (1, racine): return None
    if not w or w == racine: return None
    haut = w
    for i in range(40):
        p = arbre(haut)[0]
        if p in (0, racine): break
        haut = p
    r = dedans(haut); client = r[0] if r else w
    pid = propriete(client, b'_NET_WM_PID', 1)
    if pid and pid[0] == soi: return {'soi': True}
    types = propriete(client, b'_NET_WM_WINDOW_TYPE', 8) or []
    exclus = [x11.XInternAtom(d, n, 1) for n in (b'_NET_WM_WINDOW_TYPE_DESKTOP', b'_NET_WM_WINDOW_TYPE_DOCK')]
    if any(t and t in exclus for t in types): return None
    a = ATTRIBUTS()
    if not x11.XGetWindowAttributes(d, haut, ctypes.byref(a)) or a.map_state != 2: return None
    ox, oy, e = ctypes.c_int(), ctypes.c_int(), UL()
    x11.XTranslateCoordinates(d, haut, racine, 0, 0, ctypes.byref(ox), ctypes.byref(oy), ctypes.byref(e))
    R = ATTRIBUTS(); x11.XGetWindowAttributes(d, racine, ctypes.byref(R))
    etats = propriete(client, b'_NET_WM_STATE', 16) or []
    plein_a = x11.XInternAtom(d, b'_NET_WM_STATE_FULLSCREEN', 1)
    x, y, l, h = ox.value, oy.value, a.width + 2 * a.border_width, a.height + 2 * a.border_width
    plein = bool(plein_a and plein_a in etats) or (x <= 0 and y <= 0 and x + l >= R.width and y + h >= R.height)
    return {'x': x, 'y': y, 'w': l, 'h': h, 'plein': plein, 'ecran': {'x': 0, 'y': 0, 'w': R.width, 'h': R.height}}
def libre():
    a, b = ctypes.c_int(), ctypes.c_int(); x11.XDisplayKeycodes(d, ctypes.byref(a), ctypes.byref(b))
    n = ctypes.c_int(); m = x11.XGetKeyboardMapping(d, a.value, b.value - a.value + 1, ctypes.byref(n))
    try:
        for k in range(b.value - a.value, -1, -1):
            if all(m[k * n.value + j] == 0 for j in range(n.value)): return a.value + k
    finally: x11.XFree(m)
    return 0
def keysym(c):
    o = ord(c)
    if c == '\n': return 0xff0d
    if c == '\t': return 0xff09
    return o if 0x20 <= o <= 0x7e or 0xa0 <= o <= 0xff else 0x01000000 | o
def appuyer(kc, bas): xt.XTestFakeKeyEvent(d, kc, 1 if bas else 0, 0)
SHIFT = None
POSES = {}; ORDRE = []
def sur_clavier(ks):
    kc = x11.XKeysymToKeycode(d, ks)
    if kc and x11.XkbKeycodeToKeysym(d, kc, 0, 0) == ks: return kc, False
    if kc and x11.XkbKeycodeToKeysym(d, kc, 0, 1) == ks: return kc, True
    return 0, False
def poser(l):
    nouveaux = [ks for ks in dict.fromkeys(l) if ks not in POSES and not sur_clavier(ks)[0]]
    for ks in nouveaux:
        kc = libre()
        if not kc:
            if not ORDRE: raise Exception('aucune touche libre pour ce caractère')
            kc = ORDRE.pop(0); del POSES[next(k for k, v in POSES.items() if v == kc)]; time.sleep(0.15)
        t = (UL * 2)(ks, ks); x11.XChangeKeyboardMapping(d, kc, 2, t, 1); POSES[ks] = kc; ORDRE.append(kc)
    if nouveaux: x11.XSync(d, 0); time.sleep(0.15)
def rendre():
    for kc in ORDRE: t = (UL * 2)(0, 0); x11.XChangeKeyboardMapping(d, kc, 2, t, 1)
    if ORDRE: x11.XSync(d, 0)
    ORDRE.clear(); POSES.clear()
def frapper(ks, bas=None):
    global SHIFT
    if SHIFT is None: SHIFT = x11.XKeysymToKeycode(d, x11.XStringToKeysym(b'Shift_L'))
    if ks in POSES: kc, maj = POSES[ks], False
    else:
        kc, maj = sur_clavier(ks)
        if not kc: poser([ks]); kc = POSES[ks]
    if bas is None or bas:
        if maj: appuyer(SHIFT, True)
        appuyer(kc, True)
    if bas is None or not bas:
        appuyer(kc, False)
        if maj: appuyer(SHIFT, False)
    x11.XSync(d, 0)
signal.signal(signal.SIGTERM, lambda *a: (rendre() if d else None, sys.exit(0)))
for l in sys.stdin:
    r = {'ok': True}
    try:
        if not d: raise Exception('pas d’affichage X11 (sous Wayland, les entrées simulées sont refusées)')
        c = json.loads(l); f = c['f']
        if f == 'bouger': xt.XTestFakeMotionEvent(d, -1, int(c['x']), int(c['y']), 0)
        elif f == 'bouton': xt.XTestFakeButtonEvent(d, int(c['b']), 1 if c['bas'] else 0, 0)
        elif f == 'molette':
            for i in range(int(c['n'])): xt.XTestFakeButtonEvent(d, int(c['b']), 1, 0); xt.XTestFakeButtonEvent(d, int(c['b']), 0, 0)
        elif f == 'touche':
            if 'k' in c:
                ks = x11.XStringToKeysym(c['k'].encode())
                if not ks: raise Exception('touche inconnue : ' + c['k'])
            else: ks = keysym(c['c'])
            if 'k' in c:
                kc = x11.XKeysymToKeycode(d, ks)
                if not kc: raise Exception('touche absente de ce clavier : ' + c['k'])
                appuyer(kc, c['bas'])
            else: frapper(ks, c['bas'])
        elif f == 'texte':
            l = [keysym(ch) for ch in c['t']]; poser(l)
            for ks in l: frapper(ks); time.sleep(0.004)
        elif f == 'position':
            w = UL(); x, y, a, b = ctypes.c_int(), ctypes.c_int(), ctypes.c_int(), ctypes.c_int(); m = ctypes.c_uint()
            x11.XQueryPointer(d, x11.XDefaultRootWindow(d), ctypes.byref(w), ctypes.byref(w), ctypes.byref(x), ctypes.byref(y), ctypes.byref(a), ctypes.byref(b), ctypes.byref(m))
            r['p'] = '%d,%d' % (x.value, y.value)
        elif f == 'premier':
            x11.XSync(d, 0); avant = x11.XSetErrorHandler(IGNORER_P)
            try:
                r['app'] = premier()
                if c.get('sous'): r['sous'] = sous(int(c['x']), int(c['y'])) if 'x' in c else sous(*pointeur())
            finally: x11.XSync(d, 0); x11.XSetErrorHandler(avant)
        elif f == 'fenetre':
            x11.XSync(d, 0); avant = x11.XSetErrorHandler(IGNORER_P)
            try: r['f'] = fenetre(int(c.get('soi', 0)))
            finally: x11.XSync(d, 0); x11.XSetErrorHandler(avant)
        x11.XFlush(d)
    except Exception as e: r = {'ok': False, 'erreur': str(e)}
    print(json.dumps(r), flush=True)
if d: rendre()
`;
/* macOS : la souris par CoreGraphics (des points), les touches spéciales par leur code, un caractère et le texte par
   System Events (qui suit la disposition du clavier) */
const AIDE_MAC = String.raw`
ObjC.import('Cocoa'); ObjC.import('CoreGraphics');
const SE = Application('System Events');
const entree = $.NSFileHandle.fileHandleWithStandardInput, sortie = $.NSFileHandle.fileHandleWithStandardOutput;
const ecrire = o => sortie.writeData($(JSON.stringify(o) + '\n').dataUsingEncoding($.NSUTF8StringEncoding));
let pos = { x: 0, y: 0 }, enfonce = false; const mods = new Set();
const FLAGS = { 55: 0x100000, 56: 0x20000, 58: 0x80000, 59: 0x40000 };
const drapeaux = () => [...mods].reduce((a, k) => a | (FLAGS[k] || 0), 0);
const souris = (type, bouton, n) => { const e = $.CGEventCreateMouseEvent($(), type, $.CGPointMake(pos.x, pos.y), bouton); if (n) $.CGEventSetIntegerValueField(e, 1, n); $.CGEventSetFlags(e, drapeaux()); $.CGEventPost(0, e); };
const nomsMods = () => [...mods].map(k => ({ 55: 'command down', 56: 'shift down', 58: 'option down', 59: 'control down' })[k]).filter(Boolean);
let clics = 0, dernier = 0;
/* les garde-fous : l'application au premier plan (System Events ; à défaut, celle de la fenêtre la plus en avant), et
   celle de la fenêtre sous un point (CoreGraphics : les fenêtres à l'écran, de la plus en avant à la plus en arrière,
   sans le bureau ; 17 = kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements), sans celles de Blue
   (soi) ; une application : son nom et son identifiant (bundle) */
const fenetres = () => { try { return ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(17, 0))) || []; } catch (e) { return []; } };
const ident = pid => { try { const a = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid); return a && !a.isNil() ? String(ObjC.unwrap(a.bundleIdentifier) || '') : ''; } catch (e) { return ''; } };
const deFenetre = w => ({ nom: String(w.kCGWindowOwnerName || ''), classe: ident(w.kCGWindowOwnerPID) });
function devant(soi) {
  try {
    const l = SE.processes.whose({ frontmost: true })();
    if (!l.length) return null;
    let id = ''; try { id = String(l[0].bundleIdentifier() || ''); } catch (e) { }
    return { nom: String(l[0].name() || ''), classe: id };
  } catch (e) {
    const w = fenetres().find(f => f.kCGWindowLayer === 0 && f.kCGWindowOwnerPID !== soi);
    return w ? deFenetre(w) : undefined;
  }
}
function dessous(x, y, soi) {
  const l = fenetres(); if (!l.length) return undefined;
  const w = l.find(f => { const b = f.kCGWindowBounds || {}; return f.kCGWindowOwnerPID !== soi && f.kCGWindowLayer >= 0 && f.kCGWindowLayer < 1000 && f.kCGWindowAlpha !== 0 && x >= b.X && x < b.X + b.Width && y >= b.Y && y < b.Y + b.Height; });
  return w ? deFenetre(w) : null;
}
ecrire({ pret: true });
let tampon = '';
for (;;) {
  const d = entree.availableData; if (!d || d.length === 0) break;
  tampon += $.NSString.alloc.initWithDataEncoding(d, $.NSUTF8StringEncoding).js;
  let i;
  while ((i = tampon.indexOf('\n')) >= 0) {
    const l = tampon.slice(0, i); tampon = tampon.slice(i + 1); if (!l.trim()) continue;
    let r = { ok: true };
    try {
      const c = JSON.parse(l);
      if (c.f === 'bouger') { pos = { x: c.x, y: c.y }; souris(enfonce ? 6 : 5, 0); }
      else if (c.f === 'bouton') {
        const b = { gauche: [1, 2, 0], droit: [3, 4, 1], milieu: [25, 26, 2] }[c.b];
        if (c.bas) { const t = Date.now(); clics = t - dernier < 400 ? clics + 1 : 1; dernier = t; }
        if (c.b === 'gauche') enfonce = c.bas;
        souris(c.bas ? b[0] : b[1], b[2], clics);
      }
      else if (c.f === 'molette') { const e = $.CGEventCreateScrollWheelEvent2($(), 1, 2, c.dy, c.dx, 0); $.CGEventPost(0, e); }
      else if (c.f === 'code') {
        if (FLAGS[c.k]) { if (c.bas) mods.add(c.k); else mods.delete(c.k); }
        const e = $.CGEventCreateKeyboardEvent($(), c.k, c.bas); $.CGEventSetFlags(e, drapeaux()); $.CGEventPost(0, e);
      }
      else if (c.f === 'car') { if (c.bas) SE.keystroke(c.c, { using: nomsMods() }); }
      else if (c.f === 'texte') SE.keystroke(c.t);
      else if (c.f === 'position') { const p = $.CGEventGetLocation($.CGEventCreate($())); r.p = Math.round(p.x) + ',' + Math.round(p.y); }
      /* la fenêtre la plus en avant (calque 0), hors Blue : sa place en points, et si elle couvre l'écran principal */
      else if (c.f === 'fenetre') {
        const w = fenetres().find(f => f.kCGWindowLayer === 0 && f.kCGWindowAlpha !== 0);
        if (!w) r.f = null; else if (w.kCGWindowOwnerPID === c.soi) r.f = { soi: true };
        else { const b = w.kCGWindowBounds || {}, e = $.NSScreen.mainScreen.frame; r.f = { x: b.X, y: b.Y, w: b.Width, h: b.Height, plein: b.X <= 0 && b.Y <= 0 && b.Width >= e.size.width && b.Height >= e.size.height, ecran: { x: 0, y: 0, w: e.size.width, h: e.size.height } }; }
      }
      else if (c.f === 'premier') {
        const a = devant(c.soi); if (a !== undefined) r.app = a;
        if (c.sous) { const p = typeof c.x === 'number' ? c : $.CGEventGetLocation($.CGEventCreate($())); const s = dessous(p.x, p.y, c.soi); if (s !== undefined) r.sous = s; }
      }
    } catch (e) { r = { ok: false, erreur: String(e && e.message || e) }; }
    ecrire(r);
  }
}
`;

module.exports = { Ecran, geometrie, nomTouche, MAX_L, MAX_H };
