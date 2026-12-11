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
     (LIMITE_LECTURE) ; en essai, blueEtat la simule.
   - le pilotage en arrière-plan (03/12/2026, Windows seulement) : l'accessibilité de Windows (UI Automation), par le
     même processus d'aide, sans jamais bouger la souris ni toucher au clavier, et sans mettre la fenêtre au premier
     plan : la personne continue de travailler ailleurs. fenetres() : les fenêtres ouvertes (titre, processus, un
     identifiant, en administrateur ou non ; jamais celles de Blue) ; arbre(fenetre) : ses éléments (300 au plus, 25
     niveaux), numérotés dans l'ordre de l'arbre, avec leur nom, leur type, leur identifiant d'automatisation, leur
     place, leur état, leur valeur (200 caractères ; jamais celle d'un champ secret, IsPassword) et leurs motifs
     (invoquer, valeur, bascule, choix, dépli, défilement) ; un élément garde son numéro tant qu'il est là ;
     agirElement(quoi, n, texte) : invoquer, valeur, choisir, cocher, defiler, deplier, sur un élément de la dernière
     lecture, par ses motifs. Chaque commande est bornée (UIA : 2 s pour lire, 5 s pour agir ; la première, qui compile
     et charge l'accessibilité, 20 s) et l'arrêt la coupe ; le processus d'aide borne aussi chacune sur un fil à part,
     si bien qu'une application figée ne le fige pas. Ailleurs que sous Windows : « pas disponible ici ». En essai,
     op.uia simule le processus d'aide (une commande → sa réponse). */
'use strict';
const { desktopCapturer, screen, nativeImage } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const { performance } = require('perf_hooks');

const MAX_L = 1280, MAX_H = 800, QUALITE = 85;
/* l'empreinte de l'écran (l'écran qui se pose, pilote.cjs) : une vignette qui tient dans 64 × 40 */
const EMPREINTE_L = 64, EMPREINTE_H = 40;
/* le temps que le processus d'aide a pour dire l'application au premier plan (System Events peut être lent à démarrer) */
const LIMITE_LECTURE = 3000;
/* voir l'écran par le processus d'aide (04/12/2026, Windows) : une prise a 3 s ; deux échecs de suite, et cette tâche
   revient à la capture d'Electron pour de bon */
const VUE = { borne: 3000, echecs: 2 };
/* (10/12/2026, le lot 5a ; mesuré sur le poste du propriétaire le 09/12 : le processus d'aide met 7,6 à 8,4 s à être prêt,
   à chaque tâche, et sa vue 1,3 s de plus ; le premier geste venait à 42 s à froid, 11 s à chaud) un processus d'aide
   prêt est gardé entre deux tâches, ou préparé dès que la carte du pilotage se pose : la réserve, un seul, arrêtée après
   dix minutes sans servir */
let RESERVE = null;
const RESERVE_MS = 10 * 60000;
function armerReserve(r) { clearTimeout(r.finReserve); r.finReserve = setTimeout(() => { if (RESERVE === r) Ecran.liberer(); }, RESERVE_MS); if (r.finReserve.unref) r.finReserve.unref(); }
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

/* (03/12/2026, l'idée 2) le chemin du curseur qui glisse : `n` pas de `de` à `a`, lents au départ et à l'arrivée (une
   courbe en S), le dernier exactement sur `a` */
const PAS_GLISSE = 9, DUREE_GLISSE = 180;
function chemin(de, a, n) {
  n = Math.max(1, Math.round(n) || 1); const l = [];
  for (let i = 1; i <= n; i++) { const t = i / n, k = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; l.push({ x: Math.round(de.x + (a.x - de.x) * k), y: Math.round(de.y + (a.y - de.y) * k) }); }
  return l;
}

/* (03/12/2026 ; le propriétaire : « au lieu que les saisies apparaissent en one-shot, on peut avoir du streaming quand
   Blue remplit un formulaire ») la frappe d'une personne : 25 ms par caractère ; un texte long, par paquets, pour qu'un
   champ ne prenne jamais plus de 1,5 s. `jusque` : combien de caractères doivent être tapés, au temps écoulé (au moins un
   de plus à chaque pas) ; la même cadence que l'extension du navigateur (fond.js) */
const RYTHME = 25, BORNE_FRAPPE = 1500;
const jusque = (n, t0, i) => Math.min(n, Math.max(i + 1, Math.ceil(n * (Date.now() - t0 + RYTHME) / BORNE_FRAPPE)));

/* ---- le pilotage en arrière-plan (UI Automation) : ses bornes, en millisecondes ---- */
const UIA = { lire: 2000, agir: 5000, pret: 20000 };
const UIA_ACTIONS = new Set(['invoquer', 'valeur', 'choisir', 'cocher', 'defiler', 'deplier']);
const PAS_ICI = 'le pilotage en arrière-plan n\'est pas disponible ici : il demande l\'accessibilité de Windows (UI Automation) ; il faut le mode à l\'écran';
/* une promesse bornée qui garde son erreur (celle du processus d'aide : « l'élément n'est plus là… ») ; passé `ms`, une
   erreur qui dit `lent` ; l'arrêt la coupe */
const borneUia = (p, ms, signal, lent) => new Promise((ok, ko) => {
  if (signal && signal.aborted) return ko(arret());
  const fin = () => { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); };
  const stop = () => { fin(); ko(arret()); };
  const t = setTimeout(() => { fin(); ko(Object.assign(new Error(lent), { lent: true })); }, ms);
  if (signal) signal.addEventListener('abort', stop, { once: true });
  Promise.resolve(p).then(v => { fin(); ok(v); }, e => { fin(); ko(e); });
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

/* ---- le curseur de Windows devient celui de Blue (08/12/2026) ----
   Le propriétaire : « retire le halo stp, établis le curseur de Blue, fais comme Claude le fait », puis son choix parmi
   trois (ses mots du 03/12 : deux curseurs qui se chevauchent, « évite ça ») : « Le curseur devient le sien ». À l'écran, tant
   que Blue tient la souris, le curseur de Windows est sa flèche : un seul curseur, jamais deux ; celui de la personne
   revient à la pause, à une demande d'accord, à l'arrêt et à la fin. Trois filets pour qu'elle le retrouve toujours :
   la remise demandée ; le processus d'aide, qui le rend de lui-même à la fin de son entrée (Blue arrêté d'un coup) ; et
   `marque`, un fichier posé tant que le curseur est le sien, que le processus principal relit à son démarrage. */
const marquer = (f, oui) => { if (!f) return; try { if (oui) fs.writeFileSync(f, String(Date.now())); else fs.unlinkSync(f); } catch (e) { } };
/* sans processus d'aide (il est mort, ou Blue redémarre après un arrêt brutal) : une commande de PowerShell, seule */
const RENDRE_CURSEUR = 'Add-Type -Namespace Blue -Name Rendu -MemberDefinition \'[DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, uint b, IntPtr c, uint d);\'; if ([Blue.Rendu]::SystemParametersInfo(0x57, 0, [IntPtr]::Zero, 0)) { exit 0 } else { exit 1 }';
function rendreCurseur(marque) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise(ok => {
    let a; try { a = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(RENDRE_CURSEUR, 'utf16le').toString('base64')], { stdio: 'ignore', windowsHide: true }); } catch (e) { return ok(false); }
    const t = setTimeout(() => { try { a.kill(); } catch (e) { } }, 15000);
    a.on('error', () => { clearTimeout(t); ok(false); });
    a.on('exit', c => { clearTimeout(t); if (c === 0) marquer(marque, false); ok(c === 0); });
  });
}

class Ecran {
  constructor(op) {
    op = op || {};
    /* le curseur de Windows devenu celui de Blue : `curseurDu`, tant que celui de la personne n'est pas rendu */
    this.marque = op.marque || null; this.curseurPose = false; this.curseurDu = false;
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
    /* le pilotage en arrière-plan : en essai, un processus d'aide simulé (une commande → sa réponse) ; uiaPret, la
       compilation de l'accessibilité, une fois par processus d'aide */
    this.uiaSimule = typeof op.uia === 'function' ? op.uia : null; this.uiaPret = null;
    /* (03/12/2026) essai : l'écran remplacé par une image donnée (une fenêtre d'essai), pour ne jamais capturer celui de la
       personne ; `glisser` : le curseur glisse aussi quand les entrées sont notées (la vérification du chemin) */
    this.sourceEssai = typeof op.source === 'function' ? op.source : null; this.glisseEssai = op.glisser === true; this.frappeEssai = op.frappe === true;
    /* la dernière capture (une image d'Electron ; ou son JPEG en base64, venue du processus d'aide), pour la vignette de
       l'aperçu (l'idée 5) */
    this.derniere = null; this.derniereJpeg = null;
    /* (04/12/2026) voir par le processus d'aide : prêt (compilé), en train de l'être, ses échecs de suite, abandonné ;
       op.vue : false, jamais (les essais) */
    this.vuePrete = false; this.vueChauffe = null; this.vueEchecs = 0; this.vueKo = op.vue === false; this.vues = { aide: 0, electron: 0 };
    /* (08/12/2026, le lot 3 : mesurer) le processus d'aide : le temps jusqu'à ce qu'il soit prêt (PowerShell et son C#), puis
       jusqu'à ce que sa capture le soit, depuis son démarrage ; null tant que ce n'est pas arrivé */
    this.t0 = 0; this.tAide = null; this.tVue = null;
  }
  mesures() { return { aide: this.tAide, vue: this.tVue, repris: !!this.repris, captures: Object.assign({}, this.vues) }; }
  /* un point de l'espace des entrées, dans celui de l'écran d'Electron (pour le comparer au curseur réel) */
  versDip(p) { const g = geometrie(), f = process.platform === 'darwin' ? 1 : g.d.scaleFactor; return { x: p.x / f, y: p.y / f }; }
  /* (11/12/2026) où est vraiment le pointeur, dans l'espace des entrées, lu par le processus d'aide (celui qui le
     déplace) ; null quand les entrées sont notées, quand il ne répond pas dans le temps donné, ou sur une erreur */
  async ouEst(ms) {
    if (this.noter) return null;
    try {
      const r = await Promise.race([this.envoyer({ f: 'position' }), new Promise(ok => setTimeout(ok, ms, null))]);
      const [x, y] = String((r && r.p) || '').split(',').map(Number);
      return r && isFinite(x) && isFinite(y) ? { x: x, y: y } : null;
    } catch (e) { return null; }
  }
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
  /* (04/12/2026 ; le propriétaire : « je veux surtout que … quand Blue pilote ma machine, cela soit plus rapide et plus
     fluide ») Sous Windows, l'écran se prend par le processus d'aide (GDI), qui tourne déjà pour les entrées : mesuré sur
     le poste du propriétaire, 60 ms la prise, quand desktopCapturer en met 550 à 1 200, même pour une empreinte de 64 × 40
     (il rouvre la capture de tout l'écran à chaque appel) ; à chaque tour, l'écran posé puis la capture coûtaient ainsi
     près de 3 s. Les fenêtres que Windows tient hors des captures (celles de Blue, setContentProtection) n'y sont pas non
     plus. `voir(c)` rend le base64 de l'aide, ou null : pas sous Windows, en essai (les entrées notées, ou l'écran
     remplacé), l'aide pas encore prête (elle se prépare alors à côté, et cette prise reste à Electron), une prise qui
     échoue ou dépasse VUE.borne ; null, et c'est la capture d'Electron, comme avant. */
  parAide() { return process.platform === 'win32' && !this.noter && !this.sourceEssai && !this.vueKo; }
  chaufferVue() {
    if (this.vueChauffe || !this.parAide()) return;
    const c = this.vueChauffe = this.prete().then(() => this.envoyer({ f: 'vue' })).then(() => { if (this.vueChauffe === c) { this.vuePrete = true; if (this.tVue === null && this.t0) this.tVue = Math.round(performance.now() - this.t0); } }, () => { if (this.vueChauffe === c) { this.vueChauffe = null; this.vueRatee(); } });
  }
  vueRatee() { if (++this.vueEchecs >= VUE.echecs) this.vueKo = true; }
  async voir(c) {
    if (!this.parAide()) return null;
    if (!this.vuePrete || !this.aide) { this.chaufferVue(); return null; }
    const r = await borne(this.envoyer(c), VUE.borne);
    if (r && typeof r.d === 'string' && r.d) { this.vueEchecs = 0; return r.d; }
    this.vueRatee(); return null;
  }
  async capturer() {
    const g = geometrie(), d = await this.voir({ f: 'capture', x: g.e.x, y: g.e.y, w: g.e.w, h: g.e.h, lc: g.w, hc: g.h, q: QUALITE });
    if (d) { this.vues.aide++; this.vue = { w: g.w, h: g.h }; this.derniere = null; this.derniereJpeg = d; return { media: 'image/jpeg', data: d, w: g.w, h: g.h }; }
    const im = this.sourceEssai ? await this.sourceEssai(g.w, g.h) : await source(g.w, g.h), t = im.getSize();
    this.vues.electron++; this.vue = { w: t.width, h: t.height }; this.derniere = im; this.derniereJpeg = null;
    return { media: 'image/jpeg', data: im.toJPEG(QUALITE).toString('base64'), w: t.width, h: t.height };
  }
  /* (03/12/2026, l'idée 5) la dernière capture en petit (240 px de large au plus), pour l'aperçu de la bande : elle reste
     sur le poste (celle qui est partie vers l'IA, en plus petit) */
  vignette() {
    const im = this.derniere || (this.derniereJpeg ? nativeImage.createFromBuffer(Buffer.from(this.derniereJpeg, 'base64')) : null); if (!im || im.isEmpty()) return null;
    const t = im.getSize(), k = Math.min(1, 240 / Math.max(1, t.width));
    return 'data:image/jpeg;base64,' + im.resize({ width: Math.max(1, Math.round(t.width * k)), height: Math.max(1, Math.round(t.height * k)), quality: 'good' }).toJPEG(72).toString('base64');
  }
  /* une empreinte de l'écran, en tout petit (64 × 40 au plus), en niveaux de gris, sans sa rangée de pixels du bord (où
     tourne le halo du pilotage, quand le système ne le tient pas hors des captures) : pilote.cjs la compare d'une lecture
     à l'autre pour savoir si l'écran s'est posé après une action. Rien ne part. null en essai (les entrées ne sont pas
     jouées : rien ne bouge) ou si la capture échoue */
  async empreinte() {
    if (this.noter) return null;
    /* par le processus d'aide : la même forme (les gris d'une vignette qui tient dans 64 × 40, sans son bord) */
    const ge = geometrie().e, ke = Math.min(EMPREINTE_L / ge.w, EMPREINTE_H / ge.h), L = Math.max(6, Math.round(ge.w * ke)), H = Math.max(6, Math.round(ge.h * ke));
    const d = await this.voir({ f: 'empreinte', x: ge.x, y: ge.y, w: ge.w, h: ge.h, lc: L, hc: H });
    if (d) { const b = Buffer.from(d, 'base64'); if (b.length === (L - 2) * (H - 2)) return b; }
    let im; try { im = await source(EMPREINTE_L, EMPREINTE_H); } catch (e) { return null; }
    const t = im.getSize(), b = im.toBitmap(), l = t.width - 2, h = t.height - 2;
    if (l < 4 || h < 4 || b.length < t.width * t.height * 4) return null;
    const g = Buffer.alloc(l * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { const i = ((y + 1) * t.width + x + 1) * 4; g[y * l + x] = Math.round((b[i] + b[i + 1] + b[i + 2]) / 3); }
    return g;
  }
  /* une zone de la capture, à pleine résolution, agrandie pour tenir dans 1280 × 800 ; les coordonnées restent
     celles de la capture entière */
  async zoom(r) {
    if (!Array.isArray(r) || r.length !== 4) throw new Error('zone invalide');
    const g = geometrie(), a = this.versEcran([r[0], r[1]]), b = this.versEcran([r[2], r[3]]);
    const x0 = Math.min(a.x, b.x) - g.e.x, y0 = Math.min(a.y, b.y) - g.e.y, w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    if (w < 4 || h < 4) throw new Error('zone trop petite');
    /* par le processus d'aide : la zone seule, prise à sa pleine résolution, agrandie de même */
    const qa = Math.min(MAX_L / w, MAX_H / h), da = await this.voir({ f: 'capture', x: g.e.x + x0, y: g.e.y + y0, w: w, h: h, lc: Math.max(1, Math.round(w * qa)), hc: Math.max(1, Math.round(h * qa)), q: QUALITE });
    if (da) { this.vues.aide++; return { media: 'image/jpeg', data: da }; }
    const im = await source(g.e.w, g.e.h), t = im.getSize(), k = t.width / g.e.w;
    const c = im.crop({ x: Math.round(x0 * k), y: Math.round(y0 * k), width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
    const s = c.getSize(), q = Math.min(MAX_L / s.width, MAX_H / s.height), z = c.resize({ width: Math.max(1, Math.round(s.width * q)), height: Math.max(1, Math.round(s.height * q)), quality: 'best' });
    return { media: 'image/jpeg', data: z.toJPEG(QUALITE).toString('base64') };
  }
  /* ---- le processus d'aide ---- */
  demarrer() {
    if (this.aide || this.noter || this.cede) return;
    /* (10/12/2026, le lot 5a) un processus d'aide gardé ou préparé : repris tel quel, prêt ou en train de l'être */
    if (RESERVE && RESERVE !== this && RESERVE.aide) { const r = RESERVE; RESERVE = null; clearTimeout(r.finReserve); this.reprendre(r); return; }
    const p = process.platform;
    /* sous Windows, la ligne de commande ne porte qu'un petit chargeur : le script lui-même arrive par l'entrée du
       processus, en première ligne (en base64). La ligne de commande de Windows tient 32 767 caractères ; le script du
       02/12/2026 en faisait déjà 32 741 une fois encodé, et l'accessibilité (le mode en arrière-plan) le triple */
    const [cmd, args] = p === 'win32' ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(CHARGEUR_WINDOWS, 'utf16le').toString('base64')]]
      : p === 'darwin' ? ['osascript', ['-l', 'JavaScript', '-e', AIDE_MAC]]
      : ['python3', ['-c', AIDE_LINUX]];
    const a = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    if (p === 'win32') a.stdin.write(Buffer.from(AIDE_WINDOWS, 'utf8').toString('base64') + '\n');
    this.aide = a; this.t0 = performance.now(); this.tAide = null; this.tVue = null; this.pret = new Promise((ok, ko) => { this.surPret = ok; this.surEchec = ko; });
    /* son propriétaire : l'Ecran qui s'en sert ; il change quand le processus est gardé, puis repris (`reprendre`) */
    a.blueProprio = this;
    let erreurs = '';
    a.stdout.setEncoding('utf8');
    a.stdout.on('data', d => { const o = a.blueProprio; o.tampon += d; let i; while ((i = o.tampon.indexOf('\n')) >= 0) { const l = o.tampon.slice(0, i).trim(); o.tampon = o.tampon.slice(i + 1); if (l) o.recevoir(l); } });
    a.stderr.on('data', d => { erreurs = (erreurs + d).slice(-2000); });
    const mort = msg => { const o = a.blueProprio; if (RESERVE === o) { RESERVE = null; clearTimeout(o.finReserve); } if (o.aide && o.aide !== a) return; const e = new Error(msg); if (o.aide === a && o.curseurDu) { o.curseurDu = o.curseurPose = false; rendreCurseur(o.marque); } o.aide = null; o.uiaPret = null; o.vuePrete = false; o.vueChauffe = null; if (o.surEchec) o.surEchec(e); o.attente.splice(0).forEach(x => x.ko(e)); };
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
    if (o.pret) { if (this.tAide === null && this.t0) this.tAide = Math.round(performance.now() - this.t0); if (this.surPret) this.surPret(); this.surPret = this.surEchec = null; return; }
    const x = this.attente.shift(); if (!x) return;
    if (o.ok) x.ok(o); else x.ko(Object.assign(new Error(o.erreur || 'action refusée'), o.lent ? { lent: true } : {}));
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
  /* (08/12/2026) le curseur de Windows devient celui de Blue (`oui`, à l'échelle `k` de l'écran), ou redevient celui de la
     personne. Windows seulement ; quand les entrées sont notées (l'essai), rien. Les commandes se suivent dans l'ordre :
     une pause juste après la pose rend bien le curseur. */
  async curseurSysteme(oui, k) {
    if (this.noter || process.platform !== 'win32') return false;
    if (!oui && !this.curseurDu) return false;
    this.curseurPose = !!oui;
    if (oui) { this.curseurDu = true; marquer(this.marque, true); }
    try {
      const r = await this.envoyer({ f: 'curseur', poser: !!oui, k: +k > 0 ? +k : 1 });
      /* rendu, ou refusé par Windows (rien n'a changé) : plus rien n'est dû, sauf si une pose a suivi */
      if (!oui || !(r && r.n > 0)) { if (!this.curseurPose || oui) { this.curseurDu = this.curseurPose = false; marquer(this.marque, false); } }
      return !!oui && !!(r && r.n > 0);
    } catch (e) { return false; }
  }
  /* (10/12/2026, le lot 5a) reprendre le processus d'aide d'un autre Ecran (la réserve) : ses messages viennent désormais
     ici ; ce qui était prêt le reste (la vue compilée, l'accessibilité), et le temps compté pour la tâche part de la
     reprise (0 s s'il était prêt) */
  reprendre(src) {
    const a = src.aide; if (!a) return;
    /* (l'Ecran qui a cédé son processus n'en relance plus : `cede`) */
    this.aide = a; a.blueProprio = this; src.aide = null; src.cede = true;
    this.tampon = src.tampon; this.attente = src.attente; src.attente = [];
    this.pret = src.pret; this.surPret = src.surPret; this.surEchec = src.surEchec; src.surPret = src.surEchec = null;
    this.uiaPret = src.uiaPret; this.vuePrete = src.vuePrete; this.vueEchecs = src.vueEchecs; this.vueKo = this.vueKo || src.vueKo;
    this.repris = true; this.t0 = performance.now();
    this.tAide = src.tAide !== null ? 0 : null; this.tVue = src.vuePrete ? 0 : null;
    const c = src.vueChauffe;
    if (c && !src.vuePrete) { this.vueChauffe = c; c.then(() => { if (this.vueChauffe !== c) return; if (src.vuePrete) { this.vuePrete = true; if (this.tVue === null) this.tVue = Math.round(performance.now() - this.t0); } else { this.vueChauffe = null; this.vueRatee(); } }); }
  }
  /* la tâche finie : son processus d'aide, prêt, sans commande en cours ni le curseur de Blue posé, est gardé (Windows
     seulement, là où il met des secondes à être prêt) ; sinon, arrêté comme avant */
  garder() {
    const a = this.aide;
    if (!a || process.platform !== 'win32' || this.noter || this.curseurDu || this.attente.length || this.tAide === null || (RESERVE && RESERVE.aide)) return false;
    const r = new Ecran({}); r.reprendre(this); r.repris = false; RESERVE = r; armerReserve(r);
    this.uiaPret = null; this.vuePrete = false; this.vueChauffe = null;
    return true;
  }
  /* préparer un processus d'aide d'avance (la carte du pilotage vient de se poser) : démarré, sa vue compilée, gardé
     dans la réserve pour la tâche qui suit ; déjà là, sa minuterie repart. Windows seulement */
  static preparer() {
    if (process.platform !== 'win32') return false;
    if (RESERVE && RESERVE.aide) { armerReserve(RESERVE); return true; }
    const r = new Ecran({}); r.demarrer(); if (!r.aide) return false;
    RESERVE = r; armerReserve(r); r.chaufferVue();
    return true;
  }
  /* la réserve : null, ou son processus (pid), s'il est prêt et si sa vue l'est */
  static reserve() { return RESERVE && RESERVE.aide ? { pid: RESERVE.aide.pid, pret: RESERVE.tAide !== null, vue: !!RESERVE.vuePrete } : null; }
  /* Blue se ferme : la réserve aussi */
  static liberer() {
    const r = RESERVE; RESERVE = null; if (!r) return; clearTimeout(r.finReserve);
    const a = r.aide; r.aide = null; r.vuePrete = false; r.vueChauffe = null; r.uiaPret = null; if (!a) return;
    try { a.stdin.end(); } catch (e) { } try { a.kill(); } catch (e) { }
  }
  arreter() {
    if (this.garder()) return;
    this.uiaPret = null; this.vuePrete = false; this.vueChauffe = null;
    const a = this.aide; if (!a) return; this.aide = null;
    try { a.stdin.end(); } catch (e) { }
    /* son curseur encore posé (ou sa remise en route) : le processus d'aide rend d'abord celui de la personne, à la fin de
       son entrée, puis s'arrête de lui-même ; 3 s au plus, et sinon la remise sans lui */
    if (this.curseurDu) {
      this.curseurDu = this.curseurPose = false; const marque = this.marque;
      const t = setTimeout(() => { try { a.kill(); } catch (e) { } }, 3000); if (t.unref) t.unref();
      a.once('exit', c => { clearTimeout(t); if (c === 0) marquer(marque, false); else rendreCurseur(marque); });
    } else { try { a.kill(); } catch (e) { } }
  }

  /* ---- le pilotage en arrière-plan : l'accessibilité de Windows (UI Automation) ----
     Une commande au processus d'aide, bornée (`ms`) et arrêtable ; la première compile et charge l'accessibilité
     (UIA.pret, qui ne compte pas dans la borne de la commande). Ailleurs que sous Windows : « pas disponible ici ». */
  async uia(c, ms, signal, lent) {
    if (this.uiaSimule) return borneUia(Promise.resolve().then(() => this.uiaSimule(c)).then(r => { if (!r || r.ok === false) throw Object.assign(new Error(r && r.erreur || 'action refusée'), r && r.lent ? { lent: true } : {}); return r; }), ms, signal, lent);
    if (process.platform !== 'win32') throw Object.assign(new Error(PAS_ICI), { indisponible: true });
    if (this.noter) throw Object.assign(new Error('le pilotage en arrière-plan n\'est pas simulé dans cet essai'), { indisponible: true });
    if (!this.uiaPret) this.uiaPret = this.prete().then(() => this.envoyer({ f: 'uia' }));
    const pret = this.uiaPret;
    try { await borneUia(pret, UIA.pret, signal, 'l\'accessibilité de Windows ne démarre pas'); }
    catch (e) { if (this.uiaPret === pret && !e.arret) this.uiaPret = null; throw e; }
    return borneUia(this.envoyer(c), ms, signal, lent);
  }
  /* les fenêtres ouvertes : [{ id, titre, app: { nom, classe, admin }, reduite }], jamais celles de Blue (soi) */
  async fenetres(signal) {
    const r = await this.uia({ f: 'fenetres', soi: this.soi }, UIA.lire, signal, 'la liste des fenêtres ne vient pas à temps');
    return Array.isArray(r.l) ? r.l : [];
  }
  /* l'arbre d'une fenêtre : { id, titre, app, tronque, elements: [{ n, nom, type, prof, id, r, p, inactif, hv, cadre,
     secret, v, ls, c, o, sel }] } ; une lecture trop lente (la première dans une application qui s'éveille) est refaite
     une fois, chacune bornée */
  async arbre(fenetre, signal) {
    const c = { f: 'arbre', fenetre: Math.round(Number(fenetre)) || 0, soi: this.soi }, lent = 'la fenêtre ne se lit pas à temps (elle ne répond pas)';
    let r;
    try { r = await this.uia(c, UIA.lire, signal, lent); }
    catch (e) { if (!e || !e.lent) throw e; r = await this.uia(c, UIA.lire, signal, lent); }
    return r.a || { elements: [] };
  }
  /* une action sur l'élément n de la dernière lecture : { fait, valeur, etat, position, enCours } */
  async agirElement(quoi, n, texte, signal) {
    if (!UIA_ACTIONS.has(quoi)) throw new Error('action inconnue : ' + quoi);
    return this.uia({ f: quoi, n: Math.round(Number(n)) || 0, texte: String(texte == null ? '' : texte).slice(0, 4000) }, UIA.agir, signal, 'l\'application ne répond pas à temps : relis la fenêtre pour voir si l\'action a pris');
  }
  /* (03/12/2026) écrire dans le champ n comme une personne : la valeur posée par préfixes croissants (ValuePattern), au
     rythme de la frappe (1,5 s au plus), puis la valeur entière, relue ; un contrôle qui ne garde pas un préfixe tel quel
     (un format, un masque) la reçoit d'un coup ; l'arrêt de la tâche coupe entre deux préfixes */
  async frapperElement(n, texte, signal) {
    const t = String(texte == null ? '' : texte).slice(0, 4000), N = t.length, t0 = Date.now();
    let i = 0;
    while (N > 1 && i < N) {
      if (signal && signal.aborted) throw arret();
      const j = jusque(N, t0, i); if (j >= N) break;
      const r = await this.agirElement('valeur', n, t.slice(0, j), signal);
      if (String(r && r.valeur) !== t.slice(0, j)) break;
      i = j; await pause(RYTHME, signal);
    }
    return this.agirElement('valeur', n, t, signal);
  }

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

  /* (03/12/2026, l'idée 3) la fenêtre au premier plan, pour la pause en arrière-plan : { id, titre } (l'identifiant de
     fenetres()), null sans fenêtre, undefined si la lecture n'a pas abouti à temps ; en essai, blueEtat.pilote.premierPlan
     la simule ({ fenetre, titre }) */
  async devant(signal) {
    const s = this.simule ? this.simule() : undefined;
    if (s !== undefined) return !s || s.fenetre == null ? null : { id: s.fenetre, titre: String(s.titre || '') };
    if (this.noter || process.platform !== 'win32') return undefined;
    if (!(await borne(this.prete().then(() => true), 20000, signal))) return undefined;
    const r = await borne(this.envoyer({ f: 'devant' }), LIMITE_LECTURE, signal);
    return r ? r.d || null : undefined;
  }
  /* (l'idée 5) « Intervenir » : la fenêtre où Blue travaillait, rendue à la personne (mise devant ; réduite, rouverte) ;
     Windows seulement, et seulement si Windows le permet (Blue vient d'être cliqué) */
  async montrer(fenetre) {
    if (this.noter || process.platform !== 'win32' || !fenetre) return false;
    if (!(await borne(this.prete().then(() => true), 20000))) return false;
    const r = await borne(this.envoyer({ f: 'montrer', fenetre: Math.round(Number(fenetre)) || 0 }), LIMITE_LECTURE);
    return !!(r && r.fait);
  }

  /* ---- les gestes élémentaires ---- */
  /* (03/12/2026, l'idée 2) le vrai curseur glisse vers sa cible au lieu de sauter (chemin : neuf pas en S, 180 ms) ; d'où il
     part : là où Blue l'a laissé, sinon là où il est ; en essai, les entrées notées, un seul pas (rien ne bouge) */
  async bouger(c) {
    const p = this.versEcran(c); this.avant();
    try {
      let de = this.curseur;
      if (!de && !this.noter) { try { const r = await this.envoyer({ f: 'position' }), [x, y] = String(r.p || '').split(',').map(Number); if (isFinite(x) && isFinite(y)) de = { x: x, y: y }; } catch (e) { } }
      const pas = (!this.noter || this.glisseEssai) && de && Math.hypot(p.x - de.x, p.y - de.y) > 24 ? chemin(de, p, PAS_GLISSE) : [p];
      for (let i = 0; i < pas.length; i++) { await this.envoyer({ f: 'bouger', x: pas[i].x, y: pas[i].y }); if (i < pas.length - 1) await pause(Math.round(DUREE_GLISSE / pas.length)); }
      this.curseur = p;
    } finally { this.apres(p); }
  }
  async bouton(b, bas) { this.avant(); try { await this.envoyer(PLATEFORME.bouton(b, bas)); } finally { this.apres(this.curseur); } }
  /* `avecMods` : Ctrl, Alt ou la touche Windows sont tenus (un raccourci) ; sous Windows, un caractère y garde sa seule
     touche virtuelle, comme les raccourcis la lisent, au lieu des modificateurs qui l'écrivent sur ce clavier */
  async touche(nom, bas, avecMods) { await this.avantTouche(nom, bas); await this.envoyer(PLATEFORME.touche(nom, bas, !avecMods)); }
  async modifs(texte, bas) {
    const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean); if (!l.every(m => MODIFS[m.toLowerCase()])) throw new Error('touche de modification inconnue : ' + texte);
    for (const m of bas ? l : l.slice().reverse()) await this.touche(MODIFS[m.toLowerCase()], bas);
  }
  /* « ctrl+shift+s » : les modificateurs enfoncés, la touche, puis relâchés dans l'ordre inverse */
  async combinaison(texte, fois) {
    const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean); if (!l.length) throw new Error('touche vide');
    const touche = l.pop(), mods = l.map(m => { const k = MODIFS[m.toLowerCase()]; if (!k) throw new Error('touche de modification inconnue : ' + m); return k; });
    const autres = mods.some(m => m !== 'shift');
    for (let i = 0; i < Math.max(1, Math.min(100, fois || 1)); i++) {
      for (const m of mods) await this.touche(m, true);
      try { await this.touche(touche, true, autres); await this.touche(touche, false, autres); }
      finally { for (const m of mods.slice().reverse()) await this.touche(m, false); }
    }
  }
  async ecrire(t, signal) {
    /* le texte en morceaux (morceaux) : une tabulation est la touche Tab, un retour à la ligne Maj+Entrée (Entrée seule
       pour le dernier, à la fin du texte) ; le reste part en texte. (03/12/2026) au rythme d'une personne : 25 ms par
       caractère, par paquets au-delà, 1,5 s au plus pour le tout (au-delà de quelques centaines de caractères, le
       processus d'aide ne tape pas plus vite qu'avant : 3 ms par caractère) ; l'arrêt de la tâche coupe entre deux pas.
       En essai, les entrées notées partent d'un coup, sauf `frappe` (la vérification de la cadence) */
    const l = morceaux(t), N = l.reduce((s, m) => s + (m.texte ? m.texte.length : 1), 0), t0 = Date.now(), cadence = !this.noter || this.frappeEssai;
    let fait = 0;
    for (const m of l) {
      if (signal && signal.aborted) throw arret();
      if (m.touche) { await this.combinaison(m.touche); fait++; continue; }
      if (!cadence) { for (let j = 0; j < m.texte.length; j += 200) await this.envoyer({ f: 'texte', t: m.texte.slice(j, j + 200) }); continue; }
      for (let j = 0; j < m.texte.length;) {
        if (signal && signal.aborted) throw arret();
        const k = Math.min(m.texte.length, j + Math.max(1, jusque(N, t0, fait) - fait), j + 200);
        await this.envoyer({ f: 'texte', t: m.texte.slice(j, k) }); fait += k - j; j = k;
        if (fait < N) await pause(RYTHME, signal);
      }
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
      case 'type': if (typeof e.text !== 'string') throw new Error('texte manquant'); await this.ecrire(e.text, signal); return { texte: 'OK' };
      case 'key': await this.combinaison(e.text, e.repeat); return { texte: 'OK' };
      case 'hold_key': {
        const l = String(e.text || '').split('+').map(x => x.trim()).filter(Boolean); if (!l.length) throw new Error('touche vide');
        const autres = l.some(k => { const m = MODIFS[k.toLowerCase()]; return !!m && m !== 'shift'; });
        for (const k of l) await this.touche(MODIFS[k.toLowerCase()] || k, true, autres);
        try { await pause(Math.min(10, Math.max(0, Number(e.duration) || 0)) * 1000, signal); }
        finally { for (const k of l.slice().reverse()) await this.touche(MODIFS[k.toLowerCase()] || k, false, autres); }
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
const NOMS = { return: 'Return', enter: 'Return', kp_enter: 'Return', tab: 'Tab', escape: 'Escape', esc: 'Escape', backspace: 'BackSpace', delete: 'Delete', del: 'Delete', insert: 'Insert', home: 'Home', end: 'End', page_up: 'Page_Up', prior: 'Page_Up', pageup: 'Page_Up', page_down: 'Page_Down', next: 'Page_Down', pagedown: 'Page_Down', left: 'Left', up: 'Up', right: 'Right', down: 'Down', space: 'space', caps_lock: 'Caps_Lock', num_lock: 'Num_Lock', print: 'Print', pause: 'Pause', menu: 'Menu', ctrl: 'ctrl', alt: 'alt', shift: 'shift', super: 'super',
  /* la touche Windows (ou Cmd) seule, sous ses autres noms (02/12/2026 : « Super_L » était inconnue) */
  super_l: 'super', super_r: 'super', win: 'super', windows: 'super', lwin: 'super', rwin: 'super', cmd: 'super', command: 'super', meta: 'super', meta_l: 'super',
  /* le son et la musique (les noms de xdotool, et des noms courants) */
  xf86audioraisevolume: 'XF86AudioRaiseVolume', audioraisevolume: 'XF86AudioRaiseVolume', volume_up: 'XF86AudioRaiseVolume', volumeup: 'XF86AudioRaiseVolume',
  xf86audiolowervolume: 'XF86AudioLowerVolume', audiolowervolume: 'XF86AudioLowerVolume', volume_down: 'XF86AudioLowerVolume', volumedown: 'XF86AudioLowerVolume',
  xf86audiomute: 'XF86AudioMute', audiomute: 'XF86AudioMute', volume_mute: 'XF86AudioMute', mute: 'XF86AudioMute',
  xf86audioplay: 'XF86AudioPlay', xf86audiopause: 'XF86AudioPause', media_play_pause: 'XF86AudioPlay', play_pause: 'XF86AudioPlay', playpause: 'XF86AudioPlay',
  xf86audionext: 'XF86AudioNext', media_next: 'XF86AudioNext', xf86audioprev: 'XF86AudioPrev', media_prev: 'XF86AudioPrev', media_previous: 'XF86AudioPrev', xf86audiostop: 'XF86AudioStop', media_stop: 'XF86AudioStop',
  /* le pavé numérique (ses chiffres restent des caractères) */
  kp_add: 'KP_Add', kp_subtract: 'KP_Subtract', kp_multiply: 'KP_Multiply', kp_divide: 'KP_Divide', kp_decimal: 'KP_Decimal' };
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

/* Un texte à taper, en morceaux : { texte } ou { touche } (une combinaison, comme pour « key »). Une tabulation est la
   touche Tab. Un retour à la ligne au milieu du texte est Maj+Entrée, une nouvelle ligne : Entrée seule enverrait un
   message de Teams ou validerait un formulaire (02/12/2026) ; le dernier, quand le texte finit par lui, reste Entrée
   (le modèle peut vouloir valider). Le même pour les trois systèmes. */
function morceaux(t) {
  const s = String(t == null ? '' : t), l = [], p = s.split(/(\r\n|\r|\n|\t)/), finit = /[\r\n]$/.test(s);
  p.forEach((m, i) => {
    if (!m) return;
    if (i % 2 === 0) l.push({ texte: m });
    else if (m === '\t') l.push({ touche: 'Tab' });
    else l.push({ touche: finit && i === p.length - 2 ? 'Return' : 'shift+Return' });
  });
  return l;
}

/* ---- Windows : les codes de touches virtuelles ---- */
const VK = { Return: 0x0d, Tab: 0x09, Escape: 0x1b, BackSpace: 0x08, Delete: 0x2e, Insert: 0x2d, Home: 0x24, End: 0x23, Page_Up: 0x21, Page_Down: 0x22, Left: 0x25, Up: 0x26, Right: 0x27, Down: 0x28, space: 0x20, Caps_Lock: 0x14, Num_Lock: 0x90, Print: 0x2c, Pause: 0x13, Menu: 0x5d, ctrl: 0x11, alt: 0x12, shift: 0x10, super: 0x5b,
  XF86AudioMute: 0xad, XF86AudioLowerVolume: 0xae, XF86AudioRaiseVolume: 0xaf, XF86AudioNext: 0xb0, XF86AudioPrev: 0xb1, XF86AudioStop: 0xb2, XF86AudioPlay: 0xb3, XF86AudioPause: 0xb3,
  KP_Multiply: 0x6a, KP_Add: 0x6b, KP_Subtract: 0x6d, KP_Decimal: 0x6e, KP_Divide: 0x6f };
for (let i = 1; i <= 24; i++) VK['F' + i] = 0x6f + i;
const ETENDUES = new Set([0x2e, 0x2d, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5b, 0x5d, 0x2c, 0x90, 0x6f, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb2, 0xb3]);
/* ---- macOS : les codes de touches (kVK) des touches spéciales ; un caractère passe par System Events, qui suit la
   disposition du clavier (sur un AZERTY, le code de la lettre A d'un QWERTY est le Q) ---- */
const KVK = { Return: 36, Tab: 48, space: 49, BackSpace: 51, Escape: 53, Delete: 117, Home: 115, End: 119, Page_Up: 116, Page_Down: 121, Left: 123, Right: 124, Down: 125, Up: 126, Caps_Lock: 57, super: 55, shift: 56, alt: 58, ctrl: 59, F1: 122, F2: 120, F3: 99, F4: 118, F5: 96, F6: 97, F7: 98, F8: 100, F9: 101, F10: 109, F11: 103, F12: 111, Insert: 114, Menu: 110,
  XF86AudioRaiseVolume: 72, XF86AudioLowerVolume: 73, XF86AudioMute: 74, KP_Decimal: 65, KP_Multiply: 67, KP_Add: 69, KP_Divide: 75, KP_Subtract: 78 };
/* ---- Linux (X11) : les noms de keysyms ---- */
const KEYSYM = { ctrl: 'Control_L', alt: 'Alt_L', shift: 'Shift_L', super: 'Super_L' };

const PLATEFORME = process.platform === 'win32' ? {
  bouton: (b, bas) => ({ f: 'souris', flags: { gauche: bas ? 0x2 : 0x4, droit: bas ? 0x8 : 0x10, milieu: bas ? 0x20 : 0x40 }[b], data: 0 }),
  molette: (dir, n) => dir === 'up' || dir === 'down' ? { f: 'souris', flags: 0x800, data: (dir === 'up' ? 1 : -1) * 120 * n } : { f: 'souris', flags: 0x1000, data: (dir === 'right' ? 1 : -1) * 120 * n },
  /* un caractère : `seul` sans Ctrl, Alt ni la touche Windows tenus ; le processus d'aide lui ajoute alors les
     modificateurs qui l'écrivent sur le clavier de la fenêtre au premier plan (« 5 » est Maj+« ( » sur un AZERTY) */
  touche: (n, bas, seul) => { const t = nomTouche(n); if (t.nom) { const vk = VK[t.nom]; if (vk == null) throw new Error('touche inconnue : ' + n); return { f: 'vk', vk: vk, haut: !bas, etendue: ETENDUES.has(vk) }; } return { f: 'car', c: t.car, haut: !bas, seul: seul !== false }; }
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
   Windows : un caractère de « key » passe par VkKeyScanExW, avec la disposition du clavier de la fenêtre au premier plan,
   et les modificateurs qu'elle demande (« 5 » sur un AZERTY est Maj+« ( », « @ » AltGr+« à ») ; sans touche sur cette
   disposition, il part en Unicode ; le texte, par KEYEVENTF_UNICODE. L'application lue pour les garde-fous dit aussi si
   son processus tourne en administrateur (« admin ») */
/* le chargeur, seul sur la ligne de commande : il lit le script en première ligne de son entrée, puis le joue (le script
   lit ensuite les commandes, ligne par ligne, sur la même entrée) */
const CHARGEUR_WINDOWS = '$s = [Console]::In.ReadLine(); if ($s) { Invoke-Expression ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s))) }';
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
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern short VkKeyScanExW(char c, IntPtr disposition);
  [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint fil);
  public static void Conscient() { try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {} try { SetProcessDPIAware(); } catch {} }
  static void Envoyer(IN[] l) { if (SendInput((uint)l.Length, l, Marshal.SizeOf(typeof(IN))) != l.Length) throw new Exception("SendInput a refusé l'entrée (" + Marshal.GetLastWin32Error() + ")"); }
  public static void Souris(uint flags, int data) { var i = new IN(); i.type = 0; i.u.mi.flags = flags; i.u.mi.data = unchecked((uint)data); Envoyer(new IN[] { i }); }
  static IN Touche(ushort vk, ushort scan, uint flags) { var i = new IN(); i.type = 1; i.u.ki.vk = vk; i.u.ki.scan = scan; i.u.ki.flags = flags; return i; }
  public static void Vk(int vk, bool haut, bool etendue) { Envoyer(new IN[] { Touche((ushort)vk, 0, (haut ? 2u : 0u) | (etendue ? 1u : 0u)) }); }
  /* la disposition du clavier de la fenêtre au premier plan (celle qui recevra la touche), pas celle de ce processus */
  static IntPtr Disposition() { IntPtr h = GetForegroundWindow(); uint pid = 0; uint fil = h == IntPtr.Zero ? 0u : GetWindowThreadProcessId(h, out pid); return GetKeyboardLayout(fil); }
  /* un caractère : [sa touche virtuelle, ses modificateurs] sur cette disposition (l'octet haut de VkKeyScanExW : 1 Maj,
     2 Ctrl, 4 Alt ; AltGr est Ctrl+Alt), ou [-1, 0] s'il n'y a pas de touche (il part alors en Unicode). Dans un
     raccourci (seul faux : Ctrl, Alt ou la touche Windows tenus), une lettre ou un chiffre garde sa seule touche
     virtuelle, comme les raccourcis de Windows la lisent (« ctrl+1 » sur un AZERTY n'est pas Ctrl+Maj+&) */
  static int[] Code(char c, bool seul) {
    if (!seul && ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9'))) return new int[] { (int)char.ToUpperInvariant(c), 0 };
    short r = VkKeyScanExW(c, Disposition());
    if (r == -1 || (r & 0xff) == 0xff) return new int[] { -1, 0 };
    return new int[] { r & 0xff, (r >> 8) & 7 };
  }
  /* ce qu'un caractère enfoncé a pressé, pour relâcher la même chose */
  static System.Collections.Generic.Dictionary<char, int[]> Tenus = new System.Collections.Generic.Dictionary<char, int[]>();
  static readonly ushort[] Modifs = new ushort[] { 0x10, 0x11, 0x12 };
  public static void Car(char c, bool haut, bool seul) {
    int[] k;
    if (!Tenus.TryGetValue(c, out k)) k = Code(c, seul);
    if (haut) Tenus.Remove(c); else Tenus[c] = k;
    if (k[0] < 0) { if (!haut) Envoyer(new IN[] { Touche(0, c, 4u), Touche(0, c, 6u) }); return; }
    var l = new System.Collections.Generic.List<IN>();
    if (!haut) { for (int i = 0; i < 3; i++) if ((k[1] & (1 << i)) != 0) l.Add(Touche(Modifs[i], 0, 0u)); l.Add(Touche((ushort)k[0], 0, 0u)); }
    else { l.Add(Touche((ushort)k[0], 0, 2u)); for (int i = 2; i >= 0; i--) if ((k[1] & (1 << i)) != 0) l.Add(Touche(Modifs[i], 0, 2u)); }
    Envoyer(l.ToArray());
  }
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
    return "{\"nom\":" + Chaine(nom) + ",\"classe\":" + Chaine(classe) + (Admin(pid) ? ",\"admin\":true" : "") + "}";
  }
  /* une fenêtre d'un processus élevé (en administrateur) : Windows jette sans rien dire les entrées que lui envoie un
     processus qui ne l'est pas (UIPI) ; pilote.cjs ne les joue donc pas, et le dit. Élevé : 1, 0, -1 si on ne sait pas ;
     l'accès refusé à son jeton compte pour élevé (un processus plus haut que ce processus d'aide) */
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint acces, bool herite, uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr processus, uint acces, out IntPtr jeton);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool GetTokenInformation(IntPtr jeton, int classe, out int valeur, int taille, out int lu);
  static int Eleve(IntPtr processus) {
    IntPtr jeton;
    /* TOKEN_QUERY (8) ; ERROR_ACCESS_DENIED (5) */
    if (!OpenProcessToken(processus, 8u, out jeton)) return Marshal.GetLastWin32Error() == 5 ? 1 : -1;
    /* TokenElevation (20) : un entier, non nul si le jeton est élevé */
    try { int v = 0, lu = 0; return GetTokenInformation(jeton, 20, out v, 4, out lu) ? (v != 0 ? 1 : 0) : -1; } finally { CloseHandle(jeton); }
  }
  static int Soi = -2;
  static bool Admin(uint pid) {
    if (pid == 0) return false;
    /* élevé lui-même, ce processus d'aide n'est pas bloqué */
    if (Soi == -2) Soi = Eleve(GetCurrentProcess());
    if (Soi == 1) return false;
    /* PROCESS_QUERY_LIMITED_INFORMATION (0x1000) */
    IntPtr p = OpenProcess(0x1000u, false, pid);
    if (p == IntPtr.Zero) return Marshal.GetLastWin32Error() == 5;
    try { return Eleve(p) == 1; } finally { CloseHandle(p); }
  }
  public static string Premier() { return Appli(GetForegroundWindow()); }
  /* (03/12/2026, l'idée 3) la fenêtre de plus haut niveau au premier plan : son identifiant (celui de la liste des fenêtres
     de l'accessibilité) et son titre ; (l'idée 5) la mettre devant, rouverte si elle était réduite */
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int n);
  public static string Devant() {
    IntPtr h = GetForegroundWindow(); if (h == IntPtr.Zero) return "null";
    IntPtr a = GetAncestor(h, 2); if (a != IntPtr.Zero) h = a;
    var s = new System.Text.StringBuilder(512); GetWindowTextW(h, s, s.Capacity);
    return "{\"id\":" + h.ToInt64() + ",\"titre\":" + Chaine(s.ToString()) + "}";
  }
  public static bool Montrer(long id) { IntPtr h = new IntPtr(id); if (h == IntPtr.Zero) return false; if (IsIconic(h)) ShowWindow(h, 9); return SetForegroundWindow(h); }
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
# le pilotage en arrière-plan : l'accessibilité de Windows (UI Automation), compilée à la première commande « uia »
$UIA = @'
using System; using System.Collections.Generic; using System.Text; using System.Threading; using System.Runtime.InteropServices; using System.Windows.Automation;
public static class BlueUia {
  delegate bool Rappel(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Rappel f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowExW(IntPtr parent, IntPtr apres, string classe, string titre);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint acces, bool herite, uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr p, uint acces, out IntPtr jeton);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool GetTokenInformation(IntPtr jeton, int classe, out int valeur, int taille, out int lu);
  static string Chaine(string s) {
    var b = new StringBuilder("\"");
    foreach (char c in s ?? "") { if (c == '"' || c == '\\') { b.Append('\\'); b.Append(c); } else if (c < ' ' || c > '~') b.Append("\\u" + ((int)c).ToString("x4")); else b.Append(c); }
    return b.Append('"').ToString();
  }
  static string Coupe(string s, int n) { s = (s ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim(); return s.Length > n ? s.Substring(0, n - 1) + "…" : s; }
  static string Err(string m) { return "{\"ok\":false,\"erreur\":" + Chaine(m) + "}"; }
  /* élevé (en administrateur) : 1, 0, -1 si on ne sait pas ; l'accès refusé au jeton compte pour élevé */
  static int Eleve(IntPtr p) {
    IntPtr jeton;
    if (!OpenProcessToken(p, 8u, out jeton)) return Marshal.GetLastWin32Error() == 5 ? 1 : -1;
    try { int v = 0, lu = 0; return GetTokenInformation(jeton, 20, out v, 4, out lu) ? (v != 0 ? 1 : 0) : -1; } finally { CloseHandle(jeton); }
  }
  static int Soi = -2;
  static bool Admin(uint pid) {
    if (pid == 0) return false;
    if (Soi == -2) Soi = Eleve(GetCurrentProcess());
    if (Soi == 1) return false;
    IntPtr p = OpenProcess(0x1000u, false, pid);
    if (p == IntPtr.Zero) return Marshal.GetLastWin32Error() == 5;
    try { return Eleve(p) == 1; } finally { CloseHandle(p); }
  }
  static string Classe(IntPtr h) { var s = new StringBuilder(256); GetClassNameW(h, s, s.Capacity); return s.ToString(); }
  static string Titre(IntPtr h) { var s = new StringBuilder(512); GetWindowTextW(h, s, s.Capacity); return s.ToString(); }
  /* le processus d'une fenêtre ; une application du Store (ApplicationFrameHost) : celui de sa fenêtre CoreWindow */
  static uint Pid(IntPtr h, string classe) {
    uint pid = 0; GetWindowThreadProcessId(h, out pid);
    if (classe == "ApplicationFrameWindow") { IntPtr e = FindWindowExW(h, IntPtr.Zero, "Windows.UI.Core.CoreWindow", null); if (e != IntPtr.Zero) { uint p2 = 0; GetWindowThreadProcessId(e, out p2); if (p2 != 0) pid = p2; } }
    return pid;
  }
  static string Processus(uint pid) { try { return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { return ""; } }
  static string App(IntPtr h, out uint pid, out bool admin) {
    string classe = Classe(h); pid = Pid(h, classe); admin = Admin(pid);
    return "{\"nom\":" + Chaine(Processus(pid)) + ",\"classe\":" + Chaine(classe) + (admin ? ",\"admin\":true" : "") + "}";
  }

  /* chaque commande sur un fil à part, bornée : une application dont l'accessibilité ne répond plus ne fige pas ce
     processus ; une lecture abandonnée ne touche plus aux numéros (Gen) */
  static readonly object Verrou = new object();
  static int Gen = 0;
  static string Borne(Func<int, string> f, int ms, string lent) {
    int g; lock (Verrou) g = ++Gen;
    string r = null; Exception ex = null;
    var t = new Thread(() => { try { r = f(g); } catch (Exception e) { ex = e; } });
    t.IsBackground = true; t.Start();
    if (!t.Join(ms)) { lock (Verrou) { if (Gen == g) Gen++; } return "{\"ok\":false,\"lent\":true,\"erreur\":" + Chaine(lent) + "}"; }
    return ex != null ? Err(Message(ex, 0)) : r;
  }
  static string PlusLa(int n) { return "l'élément [" + n + "] n'est plus là (la fenêtre a changé) : relis la fenêtre (lire_fenetre), puis reprends avec ses nouveaux numéros"; }
  static string Message(Exception e, int n) {
    if (e is ElementNotAvailableException) return n > 0 ? PlusLa(n) : "la fenêtre a changé pendant la lecture : relis-la";
    if (e is ElementNotEnabledException) return "l'élément [" + n + "] est désactivé";
    if (e is InvalidOperationException) return "l'élément [" + n + "] refuse cette action (" + Coupe(e.Message, 160) + ")";
    return Coupe(e.Message, 200);
  }

  /* le premier appel à l'accessibilité charge ce qu'il faut (une seconde ou deux) : fait une fois, au démarrage du mode */
  public static string Prechauffer() { return Borne(g => { var r = AutomationElement.RootElement; r.GetUpdatedCache(Requete()); return "{\"ok\":true}"; }, 15000, "l'accessibilité de Windows ne répond pas"); }

  /* ---- les fenêtres ouvertes : visibles, avec un titre, ni Blue (soi), ni le bureau, ni la barre des tâches, ni une
     fenêtre cachée par le système (cloaked) ; 60 au plus ---- */
  public static string Fenetres(uint soi) { return Borne(g => ListeFenetres(soi), 1800, "la liste des fenêtres ne vient pas à temps"); }
  static string ListeFenetres(uint soi) {
    var l = new List<IntPtr>();
    EnumWindows((h, x) => { l.Add(h); return true; }, IntPtr.Zero);
    var b = new StringBuilder("{\"ok\":true,\"l\":["); int n = 0;
    foreach (IntPtr h in l) {
      if (n >= 60) break;
      if (!IsWindowVisible(h)) continue;
      string titre = Titre(h); if (titre.Trim().Length == 0) continue;
      string classe = Classe(h);
      if (classe == "Progman" || classe == "WorkerW" || classe == "Shell_TrayWnd" || classe == "Shell_SecondaryTrayWnd") continue;
      if ((GetWindowLongW(h, -20) & 0x80) != 0) continue;
      int cachee = 0; try { DwmGetWindowAttribute(h, 14, out cachee, 4); } catch { } if (cachee != 0) continue;
      uint pid; bool admin; string app = App(h, out pid, out admin); if (pid == soi) continue;
      if (n > 0) b.Append(',');
      b.Append("{\"id\":" + h.ToInt64() + ",\"titre\":" + Chaine(Coupe(titre, 120)) + ",\"app\":" + app + (IsIconic(h) ? ",\"reduite\":true" : "") + "}");
      n++;
    }
    return b.Append("]}").ToString();
  }

  /* ---- l'arbre d'une fenêtre : la vue de contrôle (ControlViewWalker), 300 éléments et 25 niveaux au plus, dans
     l'ordre de l'arbre ; ses propriétés lues d'un coup par élément (CacheRequest). Un élément garde son numéro tant
     qu'il est là (son RuntimeId), d'une lecture à l'autre de la même fenêtre ; Par, refait à chaque lecture, garde les
     éléments eux-mêmes, que les actions visent. La valeur d'un champ secret (IsPassword) n'est jamais lue ---- */
  const int MAX_ELEMENTS = 300, MAX_PROF = 25;
  static Dictionary<int, AutomationElement> Par = new Dictionary<int, AutomationElement>();
  static Dictionary<string, int> Nums = new Dictionary<string, int>();
  static long FenNum = 0; static int Prochain = 0;
  class Lu { public AutomationElement e; public int prof; public bool cadre; }
  static CacheRequest Requete() {
    var cr = new CacheRequest();
    cr.TreeFilter = Automation.ControlViewCondition; cr.TreeScope = TreeScope.Element | TreeScope.Children;
    foreach (AutomationProperty p in new AutomationProperty[] { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.AutomationIdProperty,
      AutomationElement.BoundingRectangleProperty, AutomationElement.IsEnabledProperty, AutomationElement.IsPasswordProperty, AutomationElement.IsOffscreenProperty, AutomationElement.RuntimeIdProperty,
      AutomationElement.IsInvokePatternAvailableProperty, AutomationElement.IsValuePatternAvailableProperty, AutomationElement.IsTogglePatternAvailableProperty,
      AutomationElement.IsSelectionItemPatternAvailableProperty, AutomationElement.IsExpandCollapsePatternAvailableProperty, AutomationElement.IsScrollPatternAvailableProperty,
      AutomationElement.IsSelectionPatternAvailableProperty, ValuePattern.IsReadOnlyProperty, TogglePattern.ToggleStateProperty, ExpandCollapsePattern.ExpandCollapseStateProperty,
      SelectionItemPattern.IsSelectedProperty }) cr.Add(p);
    return cr;
  }
  static object Lire(AutomationElement e, AutomationProperty p) { try { object v = e.GetCachedPropertyValue(p, true); return v == AutomationElement.NotSupported ? null : v; } catch { return null; } }
  static bool Vrai(AutomationElement e, AutomationProperty p) { object v = Lire(e, p); return v is bool && (bool)v; }
  static string TypeDe(AutomationElement e) { var t = Lire(e, AutomationElement.ControlTypeProperty) as ControlType; if (t == null) return "Custom"; string s = t.ProgrammaticName; int i = s.LastIndexOf('.'); return i >= 0 ? s.Substring(i + 1) : s; }
  /* ce qui n'a pas d'enfant utile : son nom dit tout (un bouton et son texte), ou ses options se cherchent à part */
  static readonly HashSet<string> FEUILLES = new HashSet<string>(new string[] { "Text", "Edit", "Image", "Button", "CheckBox", "RadioButton", "Hyperlink", "Thumb", "Separator", "ProgressBar", "Slider", "Spinner", "ComboBox", "ScrollBar" });
  /* les enfants d'un élément, lus d'un seul appel avec leurs propriétés (TreeScope.Children), puis chacun à son tour :
     un appel par élément qui en contient d'autres, pas un par élément */
  static void Parcourir(AutomationElement p, CacheRequest cr, int prof, bool cadre, List<Lu> l, System.Diagnostics.Stopwatch m, ref bool tronque) {
    if (prof >= MAX_PROF) return;
    AutomationElementCollection enfants = null;
    try { enfants = p.GetUpdatedCache(cr).CachedChildren; } catch { return; }
    if (enfants == null) return;
    foreach (AutomationElement e in enfants) {
      if (l.Count >= MAX_ELEMENTS || m.ElapsedMilliseconds > 1500) { tronque = true; return; }
      string type = TypeDe(e);
      /* une barre de défilement : ses flèches et son curseur ne servent pas (defiler agit sur ce qui défile) */
      if (type == "ScrollBar") continue;
      bool c = cadre || type == "TitleBar";
      l.Add(new Lu { e = e, prof = prof + 1, cadre = c });
      if (!FEUILLES.Contains(type)) { Parcourir(e, cr, prof + 1, c, l, m, ref tronque); if (tronque) return; }
    }
  }
  static string Cle(AutomationElement e) { var r = Lire(e, AutomationElement.RuntimeIdProperty) as int[]; return r == null ? null : string.Join(".", Array.ConvertAll(r, x => x.ToString())); }
  /* la valeur d'un élément qui n'est pas secret : son ValuePattern, sinon (une liste déroulante) ce qui y est choisi */
  static string Valeur(AutomationElement e, string type) {
    try {
      if (Vrai(e, AutomationElement.IsValuePatternAvailableProperty)) return e.GetCurrentPropertyValue(ValuePattern.ValueProperty) as string;
      if (type == "ComboBox" && Vrai(e, AutomationElement.IsSelectionPatternAvailableProperty)) return Choisis(e);
    } catch { }
    return null;
  }
  static string Choisis(AutomationElement e) {
    object p; if (!e.TryGetCurrentPattern(SelectionPattern.Pattern, out p)) return null;
    var l = ((SelectionPattern)p).Current.GetSelection(); var b = new StringBuilder();
    foreach (AutomationElement x in l) { if (b.Length > 0) b.Append(", "); try { b.Append(x.Current.Name); } catch { } }
    return b.ToString();
  }
  public static string Arbre(long fenetre, uint soi) { return Borne(g => ArbreDe(fenetre, soi, g), 1900, "la fenêtre ne se lit pas à temps (elle ne répond pas)"); }
  static string ArbreDe(long fenetre, uint soi, int g) {
    IntPtr h = new IntPtr(fenetre);
    if (fenetre == 0 || !IsWindow(h)) return Err("cette fenêtre n'existe plus : relis la liste des fenêtres (fenetres)");
    uint pid; bool admin; string app = App(h, out pid, out admin);
    if (pid == soi) return Err("c'est une fenêtre de Blue lui-même");
    var b = new StringBuilder("{\"ok\":true,\"a\":{\"id\":" + fenetre + ",\"titre\":" + Chaine(Coupe(Titre(h), 120)) + ",\"app\":" + app);
    /* en administrateur : Windows ne laisse ni lire ni agir ; pilote.cjs le dit */
    if (admin) return b.Append(",\"elements\":[]}}").ToString();
    var cr = Requete(); var racine = AutomationElement.FromHandle(h);
    var l = new List<Lu>(); var m = System.Diagnostics.Stopwatch.StartNew(); bool tronque = false;
    Parcourir(racine, cr, 0, false, l, m, ref tronque);
    var nums = new int[l.Count];
    lock (Verrou) {
      if (g != Gen) return Err("lecture abandonnée");
      if (FenNum != fenetre || Prochain > 5000) { Nums.Clear(); Prochain = 0; FenNum = fenetre; }
      Par = new Dictionary<int, AutomationElement>();
      var vus = new HashSet<string>();
      for (int i = 0; i < l.Count; i++) {
        string k = Cle(l[i].e); int n;
        if (k == null || vus.Contains(k) || !Nums.TryGetValue(k, out n)) { n = ++Prochain; if (k != null && !vus.Contains(k)) Nums[k] = n; }
        if (k != null) vus.Add(k);
        nums[i] = n; Par[n] = l[i].e;
      }
    }
    b.Append(",\"tronque\":" + (tronque ? "true" : "false") + ",\"elements\":[");
    for (int i = 0; i < l.Count; i++) {
      var e = l[i].e; string type = TypeDe(e); bool secret = Vrai(e, AutomationElement.IsPasswordProperty);
      string p = (Vrai(e, AutomationElement.IsInvokePatternAvailableProperty) ? "i" : "") + (Vrai(e, AutomationElement.IsValuePatternAvailableProperty) ? "v" : "") + (Vrai(e, AutomationElement.IsTogglePatternAvailableProperty) ? "t" : "")
        + (Vrai(e, AutomationElement.IsSelectionItemPatternAvailableProperty) ? "s" : "") + (Vrai(e, AutomationElement.IsExpandCollapsePatternAvailableProperty) ? "e" : "") + (Vrai(e, AutomationElement.IsScrollPatternAvailableProperty) ? "d" : "")
        + (Vrai(e, AutomationElement.IsSelectionPatternAvailableProperty) ? "l" : "");
      if (i > 0) b.Append(',');
      b.Append("{\"n\":" + nums[i] + ",\"nom\":" + Chaine(Coupe(Lire(e, AutomationElement.NameProperty) as string, 200)) + ",\"type\":" + Chaine(type) + ",\"prof\":" + l[i].prof);
      string id = Lire(e, AutomationElement.AutomationIdProperty) as string; if (!string.IsNullOrEmpty(id)) b.Append(",\"id\":" + Chaine(Coupe(id, 80)));
      object r = Lire(e, AutomationElement.BoundingRectangleProperty);
      if (r is System.Windows.Rect && !((System.Windows.Rect)r).IsEmpty) { var x = (System.Windows.Rect)r; b.Append(",\"r\":[" + (int)Math.Round(x.X) + "," + (int)Math.Round(x.Y) + "," + (int)Math.Round(x.Width) + "," + (int)Math.Round(x.Height) + "]"); }
      if (p.Length > 0) b.Append(",\"p\":\"" + p + "\"");
      if (!Vrai(e, AutomationElement.IsEnabledProperty)) b.Append(",\"inactif\":true");
      if (Vrai(e, AutomationElement.IsOffscreenProperty)) b.Append(",\"hv\":true");
      if (l[i].cadre) b.Append(",\"cadre\":true");
      if (secret) b.Append(",\"secret\":true");
      else { string v = Valeur(e, type); if (v != null) b.Append(",\"v\":" + Chaine(Coupe(v, 200))); }
      if (Vrai(e, ValuePattern.IsReadOnlyProperty)) b.Append(",\"ls\":true");
      object ts = Lire(e, TogglePattern.ToggleStateProperty); if (ts is ToggleState) b.Append(",\"c\":\"" + Etat((ToggleState)ts) + "\"");
      object ec = Lire(e, ExpandCollapsePattern.ExpandCollapseStateProperty); if (ec is ExpandCollapseState && (ExpandCollapseState)ec != ExpandCollapseState.LeafNode) b.Append(",\"o\":\"" + ((ExpandCollapseState)ec == ExpandCollapseState.Collapsed ? "ferme" : "ouvert") + "\"");
      if (Vrai(e, SelectionItemPattern.IsSelectedProperty)) b.Append(",\"sel\":true");
      b.Append('}');
    }
    return b.Append("]}}").ToString();
  }
  static string Etat(ToggleState s) { return s == ToggleState.On ? "oui" : s == ToggleState.Off ? "non" : "indetermine"; }

  /* ---- agir sur un élément de la dernière lecture, par son numéro : par ses motifs d'accessibilité (Invoke, Value,
     Toggle, SelectionItem, ExpandCollapse, Scroll), jamais par la souris ni le clavier, et sans mettre la fenêtre au
     premier plan ---- */
  public static string Agir(string quoi, int n, string texte) { return Borne(g => AgirSur(quoi, n, texte ?? ""), 4500, "l'application ne répond pas à temps : relis la fenêtre pour voir si l'action a pris"); }
  static string Ok(string fait, string cle, string v) { return "{\"ok\":true,\"fait\":\"" + fait + "\"" + (cle != null ? ",\"" + cle + "\":" + Chaine(Coupe(v, 200)) : "") + "}"; }
  static string Norme(string s) {
    s = (s ?? "").Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD); var b = new StringBuilder();
    foreach (char c in s) if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark) b.Append(c);
    return System.Text.RegularExpressions.Regex.Replace(b.ToString(), "\\s+", " ");
  }
  static T Motif<T>(AutomationElement e, AutomationPattern p) where T : BasePattern { object x; return e.TryGetCurrentPattern(p, out x) ? (T)x : null; }
  static string AgirSur(string quoi, int n, string texte) {
    AutomationElement e; lock (Verrou) { if (!Par.TryGetValue(n, out e)) return Err("l'élément [" + n + "] n'est pas dans la dernière lecture : relis la fenêtre (lire_fenetre)"); }
    try {
      if (!e.Current.IsEnabled) return Err("l'élément [" + n + "] est désactivé");
      switch (quoi) {
        case "invoquer": {
          var ip = Motif<InvokePattern>(e, InvokePattern.Pattern);
          if (ip != null) {
            /* Invoke attend parfois qu'une boîte de dialogue modale se ferme : l'action est lancée, la réponse revient */
            Exception ex = null; var t = new Thread(() => { try { ip.Invoke(); } catch (Exception x) { ex = x; } }); t.IsBackground = true; t.Start();
            if (!t.Join(2500)) return "{\"ok\":true,\"fait\":\"invoque\",\"enCours\":true}";
            return ex != null ? Err(Message(ex, n)) : Ok("invoque", null, null);
          }
          var tp = Motif<TogglePattern>(e, TogglePattern.Pattern); if (tp != null) { tp.Toggle(); return Ok("bascule", "etat", Etat(tp.Current.ToggleState)); }
          var sp = Motif<SelectionItemPattern>(e, SelectionItemPattern.Pattern); if (sp != null) { sp.Select(); return Ok("selectionne", null, null); }
          var ep = Motif<ExpandCollapsePattern>(e, ExpandCollapsePattern.Pattern);
          if (ep != null) { if (ep.Current.ExpandCollapseState == ExpandCollapseState.Collapsed) { ep.Expand(); return Ok("deplie", null, null); } ep.Collapse(); return Ok("replie", null, null); }
          return Err("l'élément [" + n + "] ne se clique pas par l'accessibilité (il n'offre aucune action) : il faut le mode à l'écran");
        }
        case "valeur": {
          if (e.Current.IsPassword) return Err("l'élément [" + n + "] est un champ secret : Blue ne le remplit jamais");
          var vp = Motif<ValuePattern>(e, ValuePattern.Pattern);
          if (vp == null) return Err("l'élément [" + n + "] ne prend pas de texte par l'accessibilité : il faut le mode à l'écran");
          if (vp.Current.IsReadOnly) return Err("l'élément [" + n + "] est en lecture seule");
          vp.SetValue(texte);
          string lu = ""; try { lu = vp.Current.Value; } catch { }
          return Ok("valeur", "valeur", lu);
        }
        case "choisir": return Choisir(e, n, texte);
        case "cocher": {
          var tp = Motif<TogglePattern>(e, TogglePattern.Pattern);
          if (tp != null) {
            var voulu = texte == "oui" ? ToggleState.On : ToggleState.Off;
            for (int i = 0; i < 3 && tp.Current.ToggleState != voulu; i++) tp.Toggle();
            var s = tp.Current.ToggleState;
            return s == voulu ? Ok("coche", "etat", Etat(s)) : Err("l'élément [" + n + "] n'a pas pris l'état demandé (il est « " + Etat(s) + " »)");
          }
          var sp = Motif<SelectionItemPattern>(e, SelectionItemPattern.Pattern);
          if (sp != null && texte == "oui") { sp.Select(); return Ok("coche", "etat", sp.Current.IsSelected ? "oui" : "non"); }
          if (sp != null) return Err("un bouton radio ne se décoche pas : choisis-en un autre");
          return Err("l'élément [" + n + "] ne se coche pas");
        }
        case "defiler": {
          AutomationElement x = e; ScrollPattern sc = null;
          for (int i = 0; i < 8 && x != null && sc == null; i++) { sc = Motif<ScrollPattern>(x, ScrollPattern.Pattern); if (sc == null) x = TreeWalker.ControlViewWalker.GetParent(x); }
          if (sc == null) return Err("rien ne défile à cet endroit");
          bool vert = texte == "haut" || texte == "bas";
          if (vert ? !sc.Current.VerticallyScrollable : !sc.Current.HorizontallyScrollable) return Err("cette zone ne défile pas " + (vert ? "de haut en bas" : "de gauche à droite"));
          var plus = texte == "bas" || texte == "droite" ? ScrollAmount.LargeIncrement : ScrollAmount.LargeDecrement;
          if (vert) sc.Scroll(ScrollAmount.NoAmount, plus); else sc.Scroll(plus, ScrollAmount.NoAmount);
          double pc = vert ? sc.Current.VerticalScrollPercent : sc.Current.HorizontalScrollPercent;
          return Ok("defile", "position", pc < 0 ? "" : Math.Round(pc) + " %");
        }
        case "deplier": {
          var ep = Motif<ExpandCollapsePattern>(e, ExpandCollapsePattern.Pattern);
          if (ep == null) return Err("l'élément [" + n + "] ne se déplie pas");
          if (ep.Current.ExpandCollapseState == ExpandCollapseState.Expanded) return Ok("deja", null, null);
          ep.Expand(); return Ok("deplie", null, null);
        }
      }
      return Err("action inconnue : " + quoi);
    } catch (Exception x) { return Err(Message(x, n)); }
  }
  /* une liste : l'option qui porte ce nom (exacte d'abord, sinon la plus courte qui le contient), choisie par
     SelectionItem ; dépliée seulement si elle ne se trouve pas sinon (une liste de WPF ne crée ses options qu'ouverte),
     et repliée ensuite ; une liste où l'on peut écrire prend le texte. Ce qu'elle montre ensuite est relu */
  static AutomationElement Option(AutomationElement e, string voulu) {
    var l = e.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.IsSelectionItemPatternAvailableProperty, true));
    AutomationElement exact = null, proche = null; int lp = int.MaxValue;
    foreach (AutomationElement x in l) { string s = ""; try { s = Norme(x.Current.Name); } catch { continue; } if (s == voulu) { exact = x; break; } if (voulu.Length > 0 && s.Contains(voulu) && s.Length < lp) { proche = x; lp = s.Length; } }
    return exact ?? proche;
  }
  static string Options(AutomationElement e) {
    var l = e.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.IsSelectionItemPatternAvailableProperty, true)); var b = new StringBuilder(); int k = 0;
    foreach (AutomationElement x in l) { if (k++ >= 30) break; try { if (b.Length > 0) b.Append(", "); b.Append("« " + Coupe(x.Current.Name, 60) + " »"); } catch { } }
    return b.ToString();
  }
  static string Montre(AutomationElement e) {
    var vp = Motif<ValuePattern>(e, ValuePattern.Pattern); if (vp != null) { try { return vp.Current.Value; } catch { } }
    try { return Choisis(e) ?? ""; } catch { return ""; }
  }
  static string Choisir(AutomationElement e, int n, string texte) {
    string voulu = Norme(texte); if (voulu.Length == 0) return Err("l'option est vide");
    if (e.Current.IsPassword) return Err("l'élément [" + n + "] est un champ secret : Blue ne le remplit jamais");
    var ep = Motif<ExpandCollapsePattern>(e, ExpandCollapsePattern.Pattern); bool deplie = false;
    try {
      var o = Option(e, voulu);
      if (o == null && ep != null && ep.Current.ExpandCollapseState == ExpandCollapseState.Collapsed) { try { ep.Expand(); deplie = true; Thread.Sleep(200); } catch { } o = Option(e, voulu); }
      if (o != null) {
        ((SelectionItemPattern)o.GetCurrentPattern(SelectionItemPattern.Pattern)).Select();
        string vu = Montre(e);
        /* la valeur ne suit pas (une liste déroulante fermée de Win32) : ouverte, choisie, refermée */
        if (!deplie && ep != null && Norme(vu) != Norme(o.Current.Name) && ep.Current.ExpandCollapseState == ExpandCollapseState.Collapsed) {
          try { ep.Expand(); deplie = true; Thread.Sleep(200); var o2 = Option(e, voulu); if (o2 != null) ((SelectionItemPattern)o2.GetCurrentPattern(SelectionItemPattern.Pattern)).Select(); } catch { }
        }
        if (deplie) { try { ep.Collapse(); deplie = false; Thread.Sleep(100); } catch { } }
        return Ok("choisi", "valeur", Montre(e));
      }
      var vp = Motif<ValuePattern>(e, ValuePattern.Pattern);
      if (vp != null && !vp.Current.IsReadOnly) { if (deplie) { try { ep.Collapse(); deplie = false; } catch { } } vp.SetValue(texte); return Ok("choisi", "valeur", Montre(e)); }
      string offre = Options(e);
      return Err("l'option « " + Coupe(texte, 60) + " » n'est pas dans la liste [" + n + "]" + (offre.Length > 0 ? " ; elle propose : " + offre : ""));
    } finally { if (deplie) { try { ep.Collapse(); } catch { } } }
  }
}
'@
# voir l'écran (04/12/2026) : l'écran copié par GDI, ramené à la taille voulue, en JPEG ou en empreinte grise ; compilé à
# la première demande. Une fenêtre que Windows tient hors des captures (celles de Blue) n'y est pas.
$VUE = @'
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices;
public static class BlueVue {
  static ImageCodecInfo jpeg; static Bitmap plein; static Graphics gPlein;
  /* la zone de l'écran (en pixels réels), dans une image gardée d'une prise à l'autre tant que sa taille ne change pas */
  static Bitmap Prendre(int x, int y, int w, int h) {
    if (w < 1 || h < 1 || w > 16384 || h > 16384) throw new Exception("zone invalide");
    if (plein == null || plein.Width != w || plein.Height != h) { if (gPlein != null) gPlein.Dispose(); if (plein != null) plein.Dispose(); plein = new Bitmap(w, h, PixelFormat.Format32bppRgb); gPlein = Graphics.FromImage(plein); }
    gPlein.CopyFromScreen(x, y, 0, 0, new Size(w, h), CopyPixelOperation.SourceCopy);
    return plein;
  }
  static Bitmap Reduire(Bitmap s, int L, int H) {
    if (L < 1 || H < 1 || L > 8192 || H > 8192) throw new Exception("taille invalide");
    Bitmap b = new Bitmap(L, H, PixelFormat.Format24bppRgb);
    using (Graphics g = Graphics.FromImage(b)) using (ImageAttributes a = new ImageAttributes()) {
      g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.CompositingMode = CompositingMode.SourceCopy;
      a.SetWrapMode(WrapMode.TileFlipXY); g.DrawImage(s, new Rectangle(0, 0, L, H), 0, 0, s.Width, s.Height, GraphicsUnit.Pixel, a);
    }
    return b;
  }
  /* la zone ramenée à L x H, en JPEG de qualité q, en base64 */
  public static string Capture(int x, int y, int w, int h, int L, int H, long q) {
    if (jpeg == null) foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders()) if (c.MimeType == "image/jpeg") jpeg = c;
    Bitmap s = Prendre(x, y, w, h), b = (L == w && H == h) ? s : Reduire(s, L, H);
    try { using (MemoryStream m = new MemoryStream()) using (EncoderParameters p = new EncoderParameters(1)) { p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, Math.Max(1L, Math.Min(100L, q))); b.Save(m, jpeg, p); return Convert.ToBase64String(m.GetBuffer(), 0, (int)m.Length); } }
    finally { if (b != s) b.Dispose(); }
  }
  /* l'empreinte : la zone ramenée à L x H, en gris, sans sa rangée de pixels du bord, en base64 */
  public static string Empreinte(int x, int y, int w, int h, int L, int H) {
    if (L < 4 || H < 4) throw new Exception("taille invalide");
    using (Bitmap b = Reduire(Prendre(x, y, w, h), L, H)) {
      BitmapData d = b.LockBits(new Rectangle(0, 0, L, H), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
      try {
        byte[] t = new byte[d.Stride * H]; Marshal.Copy(d.Scan0, t, 0, t.Length); int l = L - 2, hh = H - 2; byte[] g = new byte[l * hh];
        for (int j = 0; j < hh; j++) for (int i = 0; i < l; i++) { int k = (j + 1) * d.Stride + (i + 1) * 3; g[j * l + i] = (byte)Math.Round((t[k] + t[k + 1] + t[k + 2]) / 3.0); }
        return Convert.ToBase64String(g);
      } finally { b.UnlockBits(d); }
    }
  }
}
/* (08/12/2026) le curseur de Windows devient celui de Blue tant qu'il tient la souris : sa flèche (celle de halo.html : 30 px,
   son bleu, bordée de blanc), à l'échelle de l'écran, à la place de la flèche, de la barre de texte, de la main, de la flèche
   au sablier et du sablier. « Rendre » recharge les curseurs de la personne (ceux de son thème, relus par Windows). */
public static class BlueCurseur {
  [StructLayout(LayoutKind.Sequential)] public struct ICONINFO { public bool fIcon; public int xHotspot; public int yHotspot; public IntPtr hbmMask; public IntPtr hbmColor; }
  [DllImport("user32.dll")] static extern bool GetIconInfo(IntPtr h, out ICONINFO i);
  [DllImport("user32.dll")] static extern IntPtr CreateIconIndirect(ref ICONINFO i);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);
  [DllImport("user32.dll")] static extern bool DestroyCursor(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetSystemCursor(IntPtr h, uint id);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, IntPtr c, uint d);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
  static readonly uint[] SORTES = { 32512, 32513, 32649, 32650, 32514 };
  /* une unité du dessin (le tracé tient dans 24 unités), pour une échelle d'écran de 1 à 4 */
  static float Unite(double k) { return (float)(1.25 * Math.Max(1.0, Math.Min(4.0, k))); }
  static Bitmap Dessin(double k) {
    float u = Unite(k); int c = (int)Math.Ceiling(24 * u) + 2;
    Bitmap b = new Bitmap(c, c, PixelFormat.Format32bppArgb);
    using (Graphics g = Graphics.FromImage(b)) using (GraphicsPath p = new GraphicsPath()) {
      g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.Clear(Color.Transparent);
      p.AddPolygon(new PointF[] { new PointF(4 * u, 2 * u), new PointF(19 * u, 11 * u), new PointF(12.5f * u, 12.6f * u), new PointF(9.8f * u, 19 * u) });
      /* une ombre légère sous lui, puis son bleu, puis son bord blanc */
      using (GraphicsPath o = (GraphicsPath)p.Clone()) using (Matrix m = new Matrix()) using (Pen po = new Pen(Color.FromArgb(38, 0, 0, 0), 2.6f * u)) { po.LineJoin = LineJoin.Round; m.Translate(0, 1.0f * u); o.Transform(m); g.DrawPath(po, o); }
      using (SolidBrush fond = new SolidBrush(Color.FromArgb(0x1D, 0x5B, 0xE0))) using (Pen bord = new Pen(Color.White, 1.8f * u)) { bord.LineJoin = LineJoin.Round; g.FillPath(fond, p); g.DrawPath(bord, p); }
    }
    return b;
  }
  /* un curseur de Windows fait de ce dessin, sa pointe au bout de la flèche */
  static IntPtr Fleche(double k) {
    float u = Unite(k);
    using (Bitmap b = Dessin(k)) {
      IntPtr hi = b.GetHicon(); ICONINFO ii;
      try {
        if (!GetIconInfo(hi, out ii)) throw new Exception("le curseur ne se lit pas");
        try { ii.fIcon = false; ii.xHotspot = (int)Math.Round(4 * u); ii.yHotspot = (int)Math.Round(2 * u); IntPtr cur = CreateIconIndirect(ref ii); if (cur == IntPtr.Zero) throw new Exception("le curseur ne se crée pas"); return cur; }
        finally { if (ii.hbmMask != IntPtr.Zero) DeleteObject(ii.hbmMask); if (ii.hbmColor != IntPtr.Zero) DeleteObject(ii.hbmColor); }
      } finally { DestroyIcon(hi); }
    }
  }
  /* posé : combien de curseurs sont devenus le sien (0 : Windows a refusé, rien n'a changé) */
  public static int Poser(double k) {
    int n = 0;
    foreach (uint id in SORTES) { IntPtr cur = Fleche(k); if (SetSystemCursor(cur, id)) n++; else DestroyCursor(cur); }
    return n;
  }
  public static bool Rendre() { return SystemParametersInfo(0x0057, 0, IntPtr.Zero, 0); }
  /* l'essai : le curseur dessiné et créé, jamais posé (rien ne change dans Windows) ; sa taille, sa pointe, un coin (vide)
     et son cœur (son bleu) */
  public static string Essai(double k) {
    float u = Unite(k); int n = 0;
    for (int i = 0; i < SORTES.Length; i++) { IntPtr cur = Fleche(k); if (cur != IntPtr.Zero) { n++; DestroyCursor(cur); } }
    using (Bitmap b = Dessin(k)) {
      Color coin = b.GetPixel(b.Width - 1, b.Height - 1), coeur = b.GetPixel((int)Math.Round(10.5 * u), (int)Math.Round(9.5 * u));
      return "{\"ok\":true,\"n\":" + n + ",\"l\":" + b.Width + ",\"h\":" + b.Height + ",\"x\":" + (int)Math.Round(4 * u) + ",\"y\":" + (int)Math.Round(2 * u) + ",\"coin\":" + coin.A + ",\"coeur\":\"" + coeur.R.ToString("X2") + coeur.G.ToString("X2") + coeur.B.ToString("X2") + "\"}";
    }
  }
}
'@
$uiaPret = $false
$vuePret = $false
$curseurPose = $false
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
      'car' { [BlueEntrees]::Car([char][string]$c.c, [bool]$c.haut, [bool]$c.seul) }
      'texte' { [BlueEntrees]::Texte([string]$c.t) }
      'position' { $r = '{"ok":true,"p":"' + [BlueEntrees]::Position() + '"}' }
      'premier' {
        $s = ''
        if ($c.sous) { if ($null -ne $c.x) { $s = ',"sous":' + [BlueEntrees]::Sous([int]$c.x, [int]$c.y) } else { $s = ',"sous":' + [BlueEntrees]::SousCurseur() } }
        $r = '{"ok":true,"app":' + [BlueEntrees]::Premier() + $s + '}'
      }
      'fenetre' { $r = '{"ok":true,"f":' + [BlueEntrees]::Fenetre([uint32]$c.soi) + '}' }
      'devant' { $r = '{"ok":true,"d":' + [BlueEntrees]::Devant() + '}' }
      'montrer' { $r = '{"ok":true,"fait":' + ([BlueEntrees]::Montrer([int64]$c.fenetre)).ToString().ToLower() + '}' }
      # voir l'écran : « vue » compile seulement (d'avance) ; « capture » rend un JPEG, « empreinte » des gris, en base64 ; la taille
      # voulue : lc, hc (ConvertFrom-Json lit les clés sans la casse : « h » et « H » se confondraient)
      { $_ -in @('vue', 'capture', 'empreinte') } {
        if (-not $vuePret) { Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition $VUE; $vuePret = $true }
        if ($c.f -eq 'capture') { $r = '{"ok":true,"d":"' + [BlueVue]::Capture([int]$c.x, [int]$c.y, [int]$c.w, [int]$c.h, [int]$c.lc, [int]$c.hc, [int]$c.q) + '"}' }
        elseif ($c.f -eq 'empreinte') { $r = '{"ok":true,"d":"' + [BlueVue]::Empreinte([int]$c.x, [int]$c.y, [int]$c.w, [int]$c.h, [int]$c.lc, [int]$c.hc) + '"}' }
      }
      # (08/12/2026) le curseur de Windows devient celui de Blue (poser), ou redevient celui de la personne ; « essai » le
      # dessine et le crée sans rien poser
      'curseur' {
        if (-not $vuePret) { Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition $VUE; $vuePret = $true }
        if ($c.essai) { $r = [BlueCurseur]::Essai([double]$c.k) }
        elseif ($c.poser) { $n = [BlueCurseur]::Poser([double]$c.k); if ($n -gt 0) { $curseurPose = $true }; $r = '{"ok":true,"n":' + $n + '}' }
        else { [void][BlueCurseur]::Rendre(); $curseurPose = $false }
      }
      # le pilotage en arrière-plan : chaque commande répond elle-même, bornée (2 s pour lire, 5 s pour agir)
      'uia' {
        if (-not $uiaPret) { Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase; Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition $UIA; $uiaPret = $true }
        $r = [BlueUia]::Prechauffer()
      }
      'fenetres' { $r = [BlueUia]::Fenetres([uint32]$c.soi) }
      'arbre' { $r = [BlueUia]::Arbre([int64]$c.fenetre, [uint32]$c.soi) }
      { $_ -in @('invoquer', 'valeur', 'choisir', 'cocher', 'defiler', 'deplier') } { $r = [BlueUia]::Agir([string]$c.f, [int]$c.n, [string]$c.texte) }
    }
  } catch { $r = '{"ok":false,"erreur":' + (ConvertTo-Json -Compress ([string]$_.Exception.Message)) + '}' }
  [Console]::Out.WriteLine($r)
}
# la fin de l'entrée (la tâche finie, ou Blue arrêté) : le curseur de la personne, toujours rendu
if ($curseurPose) { try { [void][BlueCurseur]::Rendre() } catch { } }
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

module.exports = { Ecran, rendreCurseur, geometrie, nomTouche, morceaux, VK, KVK, MAX_L, MAX_H, UIA, UIA_ACTIONS, PAS_ICI, chemin, PAS_GLISSE, DUREE_GLISSE, RYTHME, BORNE_FRAPPE };
