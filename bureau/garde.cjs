/* Les garde-fous du pilotage : ce que le code tient, quoi que le modèle se
   laisse dire par ce que montre l'écran.

   Avant chaque action que Claude demande, pilote.cjs consulte la garde de la
   tâche. Elle dit s'il faut d'abord l'accord de la personne, par la même carte
   que demander_accord :
   - un raccourci qui ouvre une invite ou un terminal, d'une liste fermée par
     système : Windows+R (Exécuter) et Windows+X (le menu qui mène au
     terminal) sous Windows ; Ctrl+Alt+T (un terminal) et Alt+F2 (lancer une
     commande) sous Linux ; Cmd+Espace (Spotlight) sous macOS. L'accord vaut
     pour cette fois : le même raccourci, plus tard, le redemande ;
   - une adresse web ou de courriel absente de la tâche (la phrase de la
     personne), dans un texte à taper, ou à coller (le presse-papiers que le
     processus principal lit, sur le poste, au moment de coller). Un accord
     par adresse et par tâche : un site pour une adresse web (sans « www. »),
     l'adresse entière pour un courriel. Une adresse que la personne a lue
     dans une carte d'accord acceptée (demander_accord) compte comme accordée.
   Un refus vaut pour toute la tâche : le même geste, plus tard, est refusé
   sans redemander (pas d'usure à force de cartes).

   La garde lit chaque action comme ecran.cjs la joue (les mêmes noms de
   touches et de modificateurs). Elle suit aussi le champ en cours : ce que
   Blue y a écrit depuis le dernier clic ou la dernière touche qui n'écrit
   pas ; une adresse écrite en morceaux y est vue entière.

   Un module pur : ni entrée, ni sortie, ni Electron ; il tourne aussi dans
   Node seul (les vérifications). */
'use strict';

/* ---- les raccourcis ----
   `mods` doivent tous être enfoncés (d'autres aussi, au besoin), avec `touche` ; `quoi` complète « Je peux … ? » */
const RACCOURCIS = {
  win32: [
    { mods: ['super'], touche: 'r', nom: 'Windows+R', quoi: 'ouvrir la fenêtre Exécuter de Windows (Windows+R), qui lance des commandes' },
    { mods: ['super'], touche: 'x', nom: 'Windows+X', quoi: 'ouvrir le menu Windows+X, qui mène au terminal' }
  ],
  linux: [
    { mods: ['ctrl', 'alt'], touche: 't', nom: 'Ctrl+Alt+T', quoi: 'ouvrir un terminal (Ctrl+Alt+T)' },
    { mods: ['alt'], touche: 'f2', nom: 'Alt+F2', quoi: 'ouvrir la fenêtre qui lance une commande (Alt+F2)' }
  ],
  darwin: [
    { mods: ['super'], touche: 'space', nom: 'Cmd+Espace', quoi: 'ouvrir Spotlight (Cmd+Espace), qui lance les applications, le Terminal compris' }
  ]
};
/* coller : ce qui entre alors dans le champ est le presse-papiers */
const COLLER = {
  win32: [{ mods: ['ctrl'], touche: 'v' }, { mods: ['shift'], touche: 'insert' }],
  linux: [{ mods: ['ctrl'], touche: 'v' }, { mods: ['shift'], touche: 'insert' }],
  darwin: [{ mods: ['super'], touche: 'v' }]
};
/* les modificateurs, par les noms qu'ecran.cjs comprend (ceux de xdotool et ceux que Claude emploie) */
const MODIFS = { ctrl: 'ctrl', control: 'ctrl', control_l: 'ctrl', control_r: 'ctrl', alt: 'alt', alt_l: 'alt', alt_r: 'alt', option: 'alt', shift: 'shift', shift_l: 'shift', shift_r: 'shift', super: 'super', super_l: 'super', super_r: 'super', win: 'super', windows: 'super', cmd: 'super', command: 'super', meta: 'super' };
/* les signes que xdotool nomme, et ce qu'ils écrivent (comme ecran.cjs) */
const SIGNES = { plus: '+', minus: '-', equal: '=', comma: ',', period: '.', slash: '/', backslash: '\\', semicolon: ';', colon: ':', apostrophe: '\'', quotedbl: '"', bracketleft: '[', bracketright: ']', braceleft: '{', braceright: '}', grave: '`', asterisk: '*', underscore: '_', question: '?', exclam: '!', at: '@', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', parenleft: '(', parenright: ')', less: '<', greater: '>', bar: '|', asciitilde: '~', asciicircum: '^', space: ' ' };

/* une touche ou une combinaison, lue comme ecran.cjs la joue : des noms séparés par « + » ; pour « key », la dernière
   est la touche et les autres des modificateurs ; pour « hold_key », chacune est tenue */
function lireCombinaison(texte, tenues) {
  const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean);
  const mods = new Set(), touches = [];
  l.forEach((x, i) => { const m = MODIFS[x.toLowerCase()]; if (m && (tenues || i < l.length - 1)) mods.add(m); else touches.push(x); });
  return { mods: mods, touches: touches };
}
const pareil = (c, r) => r.mods.every(m => c.mods.has(m)) && c.touches.some(t => t.toLowerCase() === r.touche);
/* le raccourci de la liste fermée que fait cette combinaison, sur ce système, ou null */
function raccourci(texte, plateforme, tenues) {
  const c = lireCombinaison(texte, tenues);
  return (RACCOURCIS[plateforme] || []).find(r => pareil(c, r)) || null;
}
/* ce qu'une touche écrit dans le champ (sans Ctrl, Alt ni Cmd) : un caractère, ou null */
function ecrit(nom) {
  const s = String(nom || '');
  if (s.length === 1) return s;
  const l = s.toLowerCase();
  if (SIGNES[l] !== undefined) return SIGNES[l];
  const kp = /^kp_(\d)$/.exec(l); return kp ? kp[1] : null;
}

/* ---- les adresses ----
   Une adresse web : avec son protocole (https://…), ou commençant par « www. », ou un nom de domaine nu
   (exemple.com) dont le domaine de premier niveau est d'une liste courante ; un nom nu suivi d'un chemin ou d'un port
   compte quel que soit son domaine, de même une adresse IP suivie d'un chemin ou d'un port. Un courriel : nom@domaine.
   Ni un nom de fichier (rapport.pdf), ni un nombre (3.14), ni une abréviation (M. Dupont, p.ex.). Huit domaines de
   pays qui sont aussi des extensions de fichier courantes (.md, .py, .sh, .pl, .rs, .ps, .cc, .so) ne comptent nus
   qu'avec un chemin, un port, un protocole ou « www. ». */
const TLD = new Set(('com net org info biz edu gov mil int app dev xyz online site top shop store tech cloud blog live news pro name mobi asia tel travel museum coop aero jobs cat paris bzh alsace corsica quebec africa art club design digital email link page space website world zone fun icu vip work today life network group agency studio media company bank finance immo '
  + 'ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo br bs bt bw by bz ca cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg er es et eu fi fj fk fm fo fr ga gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc me mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pm pn pr pt pw qa re ro ru rw sa sb sc sd se sg si sk sl sm sn sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw').split(' '));
const ETIQ = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]{0,61}[\\p{L}\\p{N}])?';
const SUITE = '(?::\\d{1,5})?(?:[/?#][^\\s<>"\'«»]*)?';
const AVANT = '(?<![\\p{L}\\p{N}._%+@/\\\\-])';
const RE_PROTOCOLE = /(?<![\p{L}\p{N}+.-])[a-z][a-z0-9+.-]{0,30}:\/\/[^\s<>"'«»]+/giu;
const RE_COURRIEL = new RegExp('(?<![\\p{L}\\p{N}._%+-])([\\p{L}\\p{N}._%+-]{1,64})@((?:' + ETIQ + '\\.)+\\p{L}{2,24})(?![\\p{L}\\p{N}-])', 'gu');
const RE_WWW = new RegExp(AVANT + 'www\\.((?:' + ETIQ + '\\.)+\\p{L}{2,24})(?![\\p{L}\\p{N}-])(' + SUITE + ')', 'giu');
const RE_IP = new RegExp(AVANT + '((?:(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d))(?!\\p{N}|\\.\\p{N})(' + SUITE + ')', 'gu');
const RE_NOM = new RegExp(AVANT + '((?:' + ETIQ + '\\.)+)(\\p{L}{2,24})(?![\\p{L}\\p{N}-])(' + SUITE + ')', 'gu');
/* la ponctuation qui finit une phrase n'est pas de l'adresse */
const finPropre = s => s.replace(/[.,;:!?)\]}'"»]+$/u, '');
/* un nom d'hôte, en minuscules et en ASCII (un nom accentué devient xn--…), sans point final */
function hote(h) { let x; try { x = new URL('http://' + h).hostname; } catch (e) { x = String(h).toLowerCase(); } return x.replace(/\.$/, ''); }
const cleSite = h => 'site:' + hote(h).replace(/^www\./, '');
const court = s => s.length > 60 ? s.slice(0, 59) + '…' : s;

/* les adresses d'un texte, dans son ordre : { cle, vu, genre: 'site' | 'courriel' } ; une trouvée est effacée du
   texte avant de chercher les autres (le domaine d'un courriel n'est pas un site de plus) */
function adresses(texte) {
  let t = String(texte || '');
  const l = [], vues = new Set();
  const garder = (cle, vu, genre, i) => { if (!vues.has(cle)) { vues.add(cle); l.push({ cle: cle, vu: court(vu), genre: genre, i: i }); } };
  const effacer = (m, propre) => ' '.repeat(propre.length) + m.slice(propre.length);
  t = t.replace(RE_PROTOCOLE, (m, i) => {
    const p = finPropre(m); let u = null; try { u = new URL(p); } catch (e) { }
    const h = u && u.hostname ? u.hostname.replace(/\.$/, '') : '';
    if (h) garder('site:' + h.replace(/^www\./, ''), p, 'site', i);
    return effacer(m, p);
  });
  t = t.replace(RE_COURRIEL, (m, nom, domaine, i) => { garder('courriel:' + nom.toLowerCase() + '@' + hote(domaine), m, 'courriel', i); return ' '.repeat(m.length); });
  t = t.replace(RE_WWW, (m, h, suite, i) => { const p = finPropre(m); garder(cleSite(h), p, 'site', i); return effacer(m, p); });
  t = t.replace(RE_IP, (m, ip, suite, i) => { const p = finPropre(m); if (finPropre(suite) === '') return m; garder('site:' + ip, p, 'site', i); return effacer(m, p); });
  t.replace(RE_NOM, (m, noms, tld, suite, i) => {
    const p = finPropre(m), s = finPropre(suite);
    if (/\p{L}/u.test(noms) && (s !== '' || TLD.has(tld.toLowerCase()))) garder(cleSite(noms + tld), p, 'site', i);
    return m;
  });
  /* dans l'ordre du texte */
  return l.sort((a, b) => a.i - b.i).map(x => ({ cle: x.cle, vu: x.vu, genre: x.genre }));
}

/* « « a », « b » et 2 autres » */
function liste(l) {
  const v = l.slice(0, 3).map(x => '« ' + x + ' »'), reste = l.length - v.length;
  if (reste > 0) return v.join(', ') + ' et ' + reste + (reste > 1 ? ' autres' : ' autre');
  return v.length > 1 ? v.slice(0, -1).join(', ') + ' et ' + v[v.length - 1] : v[0];
}
function lesAdresses(l) {
  return l.length > 1 ? 'les adresses ' + liste(l.map(x => x.vu)) : (l[0].genre === 'courriel' ? 'l\'adresse de courriel ' : 'l\'adresse ') + liste([l[0].vu]);
}

/* La garde d'une tâche : op = { tache, plateforme } ; examiner() avant chaque action, repondre() après la carte,
   jouee() une fois l'action jouée (null si elle a échoué), apprendre() après un « Oui » à demander_accord */
function nouvelleGarde(op) {
  op = op || {};
  const plateforme = op.plateforme || process.platform;
  const connues = new Set(adresses(op.tache).map(x => x.cle)), accordees = new Set(), refusees = new Set();
  let champ = '';
  /* ce qu'un texte écrit dans le champ demande : rien, un refus (une adresse déjà refusée), ou une carte */
  function texte(plein, verbe, suite) {
    const l = adresses(plein), deja = l.find(x => refusees.has(x.cle));
    if (deja) return { champ: suite, refus: 'Non jouée : la personne a déjà refusé ' + lesAdresses([deja]) + ' dans cette tâche. Continue sans, ou termine en le disant.' };
    const nouvelles = l.filter(x => !connues.has(x.cle) && !accordees.has(x.cle));
    if (!nouvelles.length) return { champ: suite };
    const une = nouvelles.length === 1;
    return { champ: suite, demande: {
      cles: nouvelles.map(x => x.cle), garder: true,
      action: verbe + ' ' + lesAdresses(nouvelles) + (une ? ', qui n\'est pas dans votre tâche' : ', qui ne sont pas dans votre tâche'),
      erreur: 'Non jouée : la personne refuse que tu ' + (verbe === 'coller' ? 'colles ' : 'tapes ') + lesAdresses(nouvelles) + (une ? ', absente' : ', absentes') + ' de sa tâche. N\'écris pas ' + (une ? 'cette adresse' : 'ces adresses') + ' dans cette tâche : continue sans, ou termine en le disant.'
    } };
  }
  /* le champ après un texte écrit : ce qui suit la dernière Entrée ou tabulation, ses 1 000 derniers caractères */
  const apres = plein => plein.split(/\r?\n|\t/).pop().slice(-1000);
  function examiner(nom, e, o) {
    e = e || {}; o = o || {};
    if (nom === 'type') { const plein = champ + String(e.text == null ? '' : e.text); return texte(plein, 'taper', apres(plein)); }
    if (nom === 'key' || nom === 'hold_key') {
      const tenue = nom === 'hold_key', r = raccourci(e.text, plateforme, tenue);
      if (r) {
        const cle = 'raccourci:' + r.nom;
        if (refusees.has(cle)) return { champ: '', refus: 'Non jouée : la personne a déjà refusé ce raccourci (' + r.nom + ') dans cette tâche. Continue autrement, ou termine en le disant.' };
        return { champ: '', demande: { cles: [cle], garder: false, action: r.quoi,
          erreur: 'Non jouée : la personne refuse ce raccourci (' + r.nom + '), qui ouvre une invite ou un terminal. Ne le refais pas dans cette tâche : continue autrement, ou termine en le disant.' } };
      }
      if (tenue) return { champ: '' };
      const c = lireCombinaison(e.text), fois = Math.max(1, Math.min(100, Math.round(Number(e.repeat)) || 1));
      if ((COLLER[plateforme] || []).some(x => pareil(c, x))) {
        let colle = null; try { colle = typeof o.presse === 'function' ? o.presse() : null; } catch (x) { colle = null; }
        if (typeof colle !== 'string') return { champ: '' };
        const plein = champ + colle.repeat(fois); return texte(plein, 'coller', apres(plein));
      }
      const t = c.touches.length === 1 && !c.mods.has('ctrl') && !c.mods.has('alt') && !c.mods.has('super') ? c.touches[0] : null;
      if (t && t.toLowerCase() === 'backspace') { const reste = champ.slice(0, Math.max(0, champ.length - fois)); return texte(reste, 'taper', reste); }
      const car = t ? ecrit(t) : null;
      if (car !== null) { const plein = champ + (c.mods.has('shift') ? car.toUpperCase() : car).repeat(fois); return texte(plein, 'taper', apres(plein)); }
      return { champ: '' };
    }
    /* regarder, attendre, bouger ou faire défiler ne changent pas de champ ; un clic, si */
    if (/^(screenshot|zoom|wait|cursor_position|mouse_move|scroll)$/.test(nom)) return { champ: champ };
    return { champ: '' };
  }
  return {
    examiner: examiner,
    /* la réponse de la personne : un « Oui » à une adresse vaut pour la tâche ; à un raccourci, pour cette fois ; un
       « Non », pour la tâche */
    repondre(v, oui) { if (!v || !v.demande) return; for (const k of v.demande.cles) { if (!oui) refusees.add(k); else if (v.demande.garder) accordees.add(k); } },
    jouee(v) { champ = v ? v.champ : ''; },
    apprendre(t) { for (const x of adresses(t)) accordees.add(x.cle); }
  };
}

module.exports = { nouvelleGarde, adresses, raccourci, RACCOURCIS };
