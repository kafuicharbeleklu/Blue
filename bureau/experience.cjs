'use strict';
/* La mémoire d'expérience de Blue (04/12/2026 ; le propriétaire : « une mémoire ou expérience user à blue, ça pourra
   servir par exemple qu'il navigue mieux sur les interfaces des applications qu'il a déjà utilisées … si entre temps l'UI
   a été mise à jour, son expérience va alors mettre à jour la mémoire » ; choisi : « Locale seulement d'abord », puis un
   partage qui pourra inclure les portails, anonymisé).

   Ce que l'agent du navigateur a fait sur un site, quand la tâche a abouti, devient une « recette » de ce site : la suite
   des gestes, chacun par l'intitulé de l'élément visé (« clique « Créer un ticket » », « remplit « Sujet » »), jamais une
   valeur tapée ou choisie, jamais le texte d'une page, jamais une adresse avec ses paramètres ni un numéro. La fois
   suivante sur ce site, la recette est donnée à l'IA comme un indice (l'interface a pu changer : elle vérifie sur la
   page). Une réussite remplace la recette de ce but (l'interface mise à jour s'apprend) ; plus d'échecs que de
   réussites après un indice (deux au moins) l'effacent. Tout reste sur ce poste, dans le dossier de Blue.

   Module pur : main lui donne l'objet lu et écrit celui qu'il rend. */

const PLAFOND = { lieux: 200, parLieu: 5, etapes: 30, intitule: 60, but: 90 };
const GESTES = new Set(['aller', 'cliquer', 'remplir', 'choisir', 'cocher', 'touche', 'survoler', 'defiler', 'retour']);
const TOUCHES = new Set(['Enter', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Backspace']);

const plat = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/* le lieu : l'hôte, sans « www. » ; rien pour ce qui n'est pas http(s) */
function lieuDe(url) {
  try { const u = new URL(String(url || '')); return /^https?:$/.test(u.protocol) && u.hostname ? u.hostname.toLowerCase().replace(/^www\./, '') : ''; } catch (e) { return ''; }
}
/* un chemin sans paramètres ni identifiants (« /ticket/12345 » devient « /ticket/… ») */
function cheminDe(url) {
  try { const u = new URL(String(url || '')); return (u.pathname || '/').replace(/\/[^/]*\d{3,}[^/]*/g, '/…').slice(0, PLAFOND.intitule); } catch (e) { return ''; }
}
/* un intitulé d'élément : court, sans chiffres longs (un numéro de dossier, un montant) ni adresse électronique */
function intitule(x) {
  return String(x || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\S+@\S+/g, '…').replace(/\d[\d\s.,:/-]{2,}\d/g, '…').replace(/\s+/g, ' ').trim().slice(0, PLAFOND.intitule);
}
/* le but d'une tâche : sa première ligne, sans ce qui est entre guillemets (les valeurs) ni chiffres */
function butDe(tache) {
  const l = String(tache || '').split('\n')[0].replace(/«[^»]*»/g, '…').replace(/"[^"]*"/g, '…').replace(/\(https?:[^)]*\)|https?:\/\/\S+/g, '').replace(/\d+/g, '…');
  return l.replace(/\s+/g, ' ').trim().slice(0, PLAFOND.but);
}

/* un geste fait, réduit à ce qui se garde ; null s'il ne se garde pas */
function geste(outil, args, cible, url) {
  if (!GESTES.has(outil)) return null;
  const a = args || {};
  if (outil === 'aller') { const l = lieuDe(a.url); return l ? { lieu: l, g: 'aller', c: cheminDe(a.url) } : null; }
  const lieu = lieuDe(url); if (!lieu) return null;
  if (outil === 'touche') return TOUCHES.has(String(a.touche)) ? { lieu: lieu, g: 'touche', c: String(a.touche) } : null;
  if (outil === 'defiler' || outil === 'retour') return { lieu: lieu, g: outil, c: '' };
  const c = intitule(cible); if (!c) return null;
  return { lieu: lieu, g: outil, c: outil === 'cocher' ? c + (a.coche === false ? ' (décoché)' : '') : c };
}

/* la mémoire lue : une forme sûre, quoi que contienne le fichier */
function propre(m) {
  const lieux = m && typeof m === 'object' && m.lieux && typeof m.lieux === 'object' ? m.lieux : {}, r = { version: 1, lieux: {} };
  for (const [lieu, l] of Object.entries(lieux).slice(0, PLAFOND.lieux)) {
    if (!/^[a-z0-9.-]{1,253}$/.test(lieu) || !Array.isArray(l)) continue;
    const ok = l.filter(x => x && typeof x.but === 'string' && Array.isArray(x.etapes)).slice(0, PLAFOND.parLieu).map(x => ({
      but: x.but.slice(0, PLAFOND.but), etapes: x.etapes.filter(e => e && GESTES.has(e.g)).slice(0, PLAFOND.etapes).map(e => ({ g: e.g, c: intitule(e.c) })),
      fait: Math.max(0, x.fait | 0), rate: Math.max(0, x.rate | 0), le: typeof x.le === 'string' ? x.le.slice(0, 10) : '' }));
    if (ok.length) r.lieux[lieu] = ok;
  }
  return r;
}

const DIRE = { aller: 'ouvre la page', cliquer: 'clique', remplir: 'remplit', choisir: 'choisit dans', cocher: 'coche', touche: 'appuie sur', survoler: 'survole', defiler: 'fait défiler la page', retour: 'revient en arrière' };
const direEtape = e => DIRE[e.g] + (e.c ? (e.g === 'touche' ? ' ' + e.c : ' « ' + e.c + ' »') : '');

/* l'indice pour l'IA, pour un lieu : ses recettes qui ont abouti, les plus sûres d'abord ; '' s'il n'y en a pas */
function rappel(m, lieu) {
  const l = (propre(m).lieux[lieuDe('https://' + lieu) || lieu] || []).filter(x => x.fait > 0 && x.etapes.length).sort((a, b) => b.fait - a.fait || (b.le > a.le ? 1 : -1)).slice(0, 3);
  if (!l.length) return '';
  return 'Mémoire de Blue pour ' + lieu + ' (ce qui a marché les fois d\'avant ; l\'interface a pu changer : vérifie chaque élément sur la page, et adapte-toi s\'il n\'y est plus) :\n'
    + l.map(x => '- « ' + x.but + ' » (réussi ' + x.fait + ' fois, le ' + x.le + ') : ' + x.etapes.map((e, i) => (i + 1) + '. ' + direEtape(e)).join(' ; ')).join('\n');
}

/* après une tâche : `etapes` (les gestes gardés, dans l'ordre), `reussi`, `indices` (les lieux dont l'IA a reçu la recette),
   `le` (la date du jour, jj/mm/aaaa) ; rend la mémoire nouvelle */
function apprendre(m, o) {
  const r = propre(m), but = butDe(o.tache), le = String(o.le || '').slice(0, 10);
  const parLieu = new Map();
  for (const e of o.etapes || []) {
    if (!e || !e.lieu || !GESTES.has(e.g)) continue;
    const l = parLieu.get(e.lieu) || []; const d = l[l.length - 1];
    if (d && d.g === e.g && d.c === e.c && e.g !== 'touche') continue;
    if (l.length < PLAFOND.etapes) l.push({ g: e.g, c: intitule(e.c) }); parLieu.set(e.lieu, l);
  }
  if (o.reussi && but) {
    for (const [lieu, etapes] of parLieu) {
      if (!etapes.some(e => e.g !== 'aller')) continue;
      const l = (r.lieux[lieu] || []).filter(x => x.but !== but), avant = (r.lieux[lieu] || []).find(x => x.but === but);
      l.unshift({ but: but, etapes: etapes, fait: (avant ? avant.fait : 0) + 1, rate: 0, le: le });
      r.lieux[lieu] = l.slice(0, PLAFOND.parLieu);
    }
  } else {
    /* l'indice n'a pas mené au but : compté ; plus d'échecs que de réussites (deux au moins), la recette s'efface */
    for (const lieu of o.indices || []) {
      const l = r.lieux[lieu]; if (!l) continue;
      const x = l.find(y => y.but === but) || l[0]; x.rate++;
      if (x.rate >= 2 && x.rate > x.fait) r.lieux[lieu] = l.filter(y => y !== x);
      if (!r.lieux[lieu].length) delete r.lieux[lieu];
    }
  }
  const lieux = Object.keys(r.lieux);
  if (lieux.length > PLAFOND.lieux) for (const k of lieux.slice(PLAFOND.lieux)) delete r.lieux[k];
  return r;
}

/* ce que Blue sait, pour le dire : [{ lieu, buts: [{ but, fait, le, etapes }] }] */
function lister(m) {
  return Object.entries(propre(m).lieux).map(([lieu, l]) => ({ lieu: lieu, buts: l.map(x => ({ but: x.but, fait: x.fait, le: x.le, etapes: x.etapes.length })) }));
}
/* oublier un lieu (un hôte, ou un mot de son nom), ou tout ; rend { memoire, oublies } */
function oublier(m, quoi) {
  const r = propre(m), q = plat(quoi).replace(/^www\./, '').trim();
  const tous = Object.keys(r.lieux), exact = tous.filter(l => l === q);
  const oublies = !q ? tous : exact.length ? exact : tous.filter(l => plat(l).includes(q));
  for (const l of oublies) delete r.lieux[l];
  return { memoire: r, oublies: oublies };
}

module.exports = { lieuDe, cheminDe, intitule, butDe, geste, propre, rappel, apprendre, lister, oublier, direEtape, PLAFOND };
