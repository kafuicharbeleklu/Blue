/* L'agenda du poste : lire des fichiers .ics (exportés d'Outlook, de Google
   Agenda, de Calendrier…), sur le poste. Le processus principal (main.cjs) lit
   les fichiers ; la page de Blue ne reçoit que les événements d'une période,
   et rien ne part.

   Ce qu'il comprend :
   - un événement à une heure, ou d'un jour entier (VALUE=DATE), sur un ou
     plusieurs jours ; sa fin (DTEND) ou sa durée (DURATION) ;
   - l'heure en UTC (Z), dans un fuseau nommé (TZID : un fuseau IANA, ou un nom
     Windows courant, traduit), ou flottante (l'heure du poste) ; un fuseau
     inconnu se lit à l'heure du poste ;
   - les répétitions courantes (RRULE : DAILY, WEEKLY, MONTHLY, YEARLY, avec
     INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY, BYMONTH), à la même heure
     murale, changement d'heure compris ; les dates retirées (EXDATE) ; une
     occurrence modifiée (RECURRENCE-ID) remplace la sienne ;
   - un événement annulé (STATUS:CANCELLED) n'est pas dit ; ce qui est dans
     une alarme (VALARM) ne compte pas.
   Sans dépendance : il tourne aussi dans Node seul (les vérifications). */
'use strict';

/* les noms de fuseau de Windows (Outlook) les plus courants, en fuseaux IANA */
const WINDOWS = {
  'UTC': 'UTC', 'Coordinated Universal Time': 'UTC', 'Greenwich Standard Time': 'Africa/Abidjan', 'GMT Standard Time': 'Europe/London',
  'Romance Standard Time': 'Europe/Paris', 'W. Europe Standard Time': 'Europe/Berlin', 'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw', 'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev',
  'GTB Standard Time': 'Europe/Bucharest', 'Russian Standard Time': 'Europe/Moscow', 'Turkey Standard Time': 'Europe/Istanbul',
  'Morocco Standard Time': 'Africa/Casablanca', 'W. Central Africa Standard Time': 'Africa/Lagos', 'South Africa Standard Time': 'Africa/Johannesburg',
  'E. Africa Standard Time': 'Africa/Nairobi', 'Egypt Standard Time': 'Africa/Cairo', 'Arabian Standard Time': 'Asia/Dubai',
  'India Standard Time': 'Asia/Kolkata', 'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo',
  'Singapore Standard Time': 'Asia/Singapore', 'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland',
  'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles', 'Atlantic Standard Time': 'America/Halifax', 'SA Pacific Standard Time': 'America/Bogota',
  'E. South America Standard Time': 'America/Sao_Paulo', 'Canada Central Standard Time': 'America/Regina', 'Hawaiian Standard Time': 'Pacific/Honolulu'
};
const JOURS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JOUR = 864e5;
/* au plus : ce que fait un fichier (événements), et une répétition (périodes parcourues) */
const MAX_EVENEMENTS = 20000, MAX_PERIODES = 20000;

/* les lignes repliées (une ligne qui commence par une espace continue la précédente) */
const deplier = t => String(t).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
/* NOM;PARAM=VAL;PARAM="V:AL":VALEUR */
function ligne(l) {
  let i = 0, q = false;
  for (; i < l.length; i++) { const c = l[i]; if (c === '"') q = !q; else if (c === ':' && !q) break; }
  if (i >= l.length) return null;
  const tete = l.slice(0, i).split(';'), params = {};
  for (const m of tete.slice(1)) { const k = m.indexOf('='); if (k > 0) params[m.slice(0, k).toUpperCase()] = m.slice(k + 1).replace(/^"|"$/g, ''); }
  return { nom: tete[0].toUpperCase(), params: params, valeur: l.slice(i + 1) };
}
const texte = v => String(v).replace(/\\([nN,;\\])/g, (m, c) => c === 'n' || c === 'N' ? '\n' : c).trim();
/* le lien d'une réunion en ligne, pour « Rejoindre » : en https seulement, et vers un service de réunion connu (Teams,
   Zoom, Meet, Webex). Une invitation vient souvent d'ailleurs : une autre adresse n'est pas un lien de réunion. */
const HOTES_REUNION = /^(?:teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|(?:[a-z0-9-]+\.)*zoom\.us|(?:[a-z0-9-]+\.)*webex\.com)$/;
function lienReunion(textes) {
  for (const t of textes || []) for (const m of String(t || '').match(/https:\/\/[^\s<>"'\\]+/gi) || []) {
    let u; try { u = new URL(m.replace(/[),.;:!?]+$/, '')); } catch (e) { continue; }
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port && HOTES_REUNION.test(u.hostname.toLowerCase())) return u.href;
  }
  return '';
}
const ADRESSE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/;
/* une personne d'un rendez-vous (ATTENDEE, ORGANIZER) : son adresse, si elle en est une */
function inviter(e, valeur) {
  const a = String(valeur).trim().replace(/^mailto:/i, '');
  if (ADRESSE.test(a) && a.length <= 254 && e.invites.length < 50 && !e.invites.some(x => x.toLowerCase() === a.toLowerCase())) e.invites.push(a);
}

/* le fuseau d'un TZID : IANA tel quel, un nom Windows traduit, un préfixe retiré (« /mozilla.org/…/Europe/Paris ») */
const CONNUS = new Map();
function zoneValide(z) {
  if (CONNUS.has(z)) return CONNUS.get(z);
  let ok = false; try { new Intl.DateTimeFormat('en-US', { timeZone: z }); ok = true; } catch (e) { }
  CONNUS.set(z, ok); return ok;
}
function fuseau(tzid) {
  if (!tzid) return 'local';
  const z = String(tzid).trim();
  if (WINDOWS[z]) return WINDOWS[z];
  if (zoneValide(z)) return z;
  const m = /([A-Za-z]+\/[A-Za-z_\-+]+(?:\/[A-Za-z_\-+]+)?)$/.exec(z);
  return m && zoneValide(m[1]) ? m[1] : 'local';
}
/* une date de l'agenda : { j: le jour civil (jours depuis 1970), h: [heure, minute, seconde] ou null (jour entier), zone } */
const jourCivil = (a, m, d) => Math.round(Date.UTC(a, m - 1, d) / JOUR);
const civil = j => { const d = new Date(j * JOUR); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
const joursDuMois = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
function dateDe(valeur, params) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(valeur).trim());
  if (!m) return null;
  const j = jourCivil(+m[1], +m[2], +m[3]);
  if (!m[4] || (params && params.VALUE === 'DATE')) return { j: j, h: null, zone: 'local' };
  return { j: j, h: [+m[4], +m[5], +(m[6] || 0)], zone: m[7] ? 'utc' : fuseau(params && params.TZID) };
}

/* l'heure murale d'un fuseau en instant : son décalage, lu deux fois (autour d'un changement d'heure) */
const FORMATS = new Map();
function decalage(zone, t) {
  let f = FORMATS.get(zone);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); FORMATS.set(zone, f); }
  const p = {}; for (const x of f.formatToParts(new Date(t))) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(t / 1000) * 1000;
}
function instant(j, h, zone) {
  const [a, m, d] = civil(j), [hh, mi, s] = h || [0, 0, 0];
  if (zone === 'utc') return Date.UTC(a, m - 1, d, hh, mi, s);
  if (zone === 'local') return new Date(a, m - 1, d, hh, mi, s).getTime();
  const mur = Date.UTC(a, m - 1, d, hh, mi, s);
  let t = mur - decalage(zone, mur); const o = decalage(zone, t); if (mur - o !== t) t = mur - o;
  return t;
}
const instantDe = d => instant(d.j, d.h, d.zone);

/* P1W, P2D, PT1H30M, -PT15M : en millisecondes */
function duree(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v).trim());
  if (!m) return null;
  const s = ((+(m[2] || 0)) * 7 * 86400 + (+(m[3] || 0)) * 86400 + (+(m[4] || 0)) * 3600 + (+(m[5] || 0)) * 60 + (+(m[6] || 0))) * 1000;
  return m[1] === '-' ? -s : s;
}
function regle(v) {
  const r = {}; for (const p of String(v).split(';')) { const k = p.indexOf('='); if (k > 0) r[p.slice(0, k).toUpperCase()] = p.slice(k + 1).trim(); }
  const freq = String(r.FREQ || '').toUpperCase(); if (!/^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(freq)) return null;
  const nombres = (x, max) => x ? x.split(',').map(Number).filter(n => n && Math.abs(n) <= max) : null;
  return {
    freq: freq, pas: Math.max(1, parseInt(r.INTERVAL, 10) || 1),
    nombre: r.COUNT ? Math.max(1, parseInt(r.COUNT, 10) || 1) : null,
    jusqua: r.UNTIL ? dateDe(r.UNTIL, null) : null,
    jours: r.BYDAY ? r.BYDAY.split(',').map(x => { const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/i.exec(x.trim()); return m ? { n: m[1] ? +m[1] : 0, j: JOURS.indexOf(m[2].toUpperCase()) } : null; }).filter(Boolean) : null,
    joursMois: nombres(r.BYMONTHDAY, 31), mois: r.BYMONTH ? r.BYMONTH.split(',').map(Number).filter(n => n >= 1 && n <= 12) : null
  };
}

/* lire un fichier .ics : ses événements (les occurrences modifiées à part, rattachées à leur UID) */
function lire(contenu) {
  const evts = []; let e = null, profondeur = 0;
  for (const l of deplier(contenu).split('\n')) {
    if (!l) continue;
    if (/^BEGIN:VEVENT\s*$/i.test(l)) { e = { exdates: [], invites: [], liens: [] }; profondeur = 0; continue; }
    if (!e) continue;
    if (/^END:VEVENT\s*$/i.test(l)) { e.lien = lienReunion(e.liens); delete e.liens; if (e.debut && evts.length < MAX_EVENEMENTS) evts.push(e); e = null; continue; }
    /* une alarme (VALARM) ou un autre composant dans l'événement : ses lignes ne sont pas les siennes */
    if (/^BEGIN:/i.test(l)) { profondeur++; continue; }
    if (/^END:/i.test(l)) { profondeur = Math.max(0, profondeur - 1); continue; }
    if (profondeur) continue;
    const x = ligne(l); if (!x) continue;
    if (x.nom === 'UID') e.uid = x.valeur.trim();
    else if (x.nom === 'SUMMARY') e.titre = texte(x.valeur);
    else if (x.nom === 'LOCATION') { e.lieu = texte(x.valeur); e.liens.push(e.lieu); }
    /* le lien que la messagerie pose elle-même passe avant ceux du texte de l'invitation */
    else if (x.nom === 'X-MICROSOFT-SKYPETEAMSMEETINGURL' || x.nom === 'X-GOOGLE-CONFERENCE' || x.nom === 'URL') e.liens.unshift(texte(x.valeur));
    else if (x.nom === 'DESCRIPTION') e.liens.push(texte(x.valeur).slice(0, 20000));
    else if (x.nom === 'ATTENDEE' || x.nom === 'ORGANIZER') inviter(e, x.valeur);
    else if (x.nom === 'DTSTART') e.debut = dateDe(x.valeur, x.params);
    else if (x.nom === 'DTEND') e.fin = dateDe(x.valeur, x.params);
    else if (x.nom === 'DURATION') e.duree = duree(x.valeur);
    else if (x.nom === 'RRULE') e.regle = regle(x.valeur);
    else if (x.nom === 'EXDATE') { for (const v of x.valeur.split(',')) { const d = dateDe(v, x.params); if (d) e.exdates.push(d); } }
    else if (x.nom === 'RECURRENCE-ID') e.recurrence = dateDe(x.valeur, x.params);
    else if (x.nom === 'STATUS') e.annule = /^CANCELLED$/i.test(x.valeur.trim());
  }
  return evts;
}

/* les jours candidats d'une période (un jour, une semaine, un mois, une année), triés */
function nieme(a, m, n, jour) {
  const premier = jourCivil(a, m, 1), dernier = premier + joursDuMois(a, m) - 1, l = [];
  for (let j = premier; j <= dernier; j++) if (new Date(j * JOUR).getUTCDay() === jour) l.push(j);
  return n === 0 ? l : n > 0 ? (l[n - 1] != null ? [l[n - 1]] : []) : (l[l.length + n] != null ? [l[l.length + n]] : []);
}
function dansLeMois(a, m, r, j0) {
  const n = joursDuMois(a, m);
  if (r.joursMois) return r.joursMois.map(d => d > 0 ? d : n + d + 1).filter(d => d >= 1 && d <= n).map(d => jourCivil(a, m, d));
  if (r.jours) return [].concat(...r.jours.map(x => nieme(a, m, x.n, x.j)));
  const d = civil(j0)[2]; return d <= n ? [jourCivil(a, m, d)] : [];
}
function candidats(r, k, j0) {
  const [a0, m0] = civil(j0);
  if (r.freq === 'DAILY') { const j = j0 + k * r.pas, m = civil(j)[1]; return (!r.jours || r.jours.some(x => x.j === new Date(j * JOUR).getUTCDay())) && (!r.mois || r.mois.includes(m)) ? [j] : []; }
  if (r.freq === 'WEEKLY') {
    const lundi = j0 - ((new Date(j0 * JOUR).getUTCDay() + 6) % 7) + 7 * k * r.pas;
    const jours = r.jours ? r.jours.map(x => (x.j + 6) % 7) : [(new Date(j0 * JOUR).getUTCDay() + 6) % 7];
    return [...new Set(jours)].sort((x, y) => x - y).map(d => lundi + d);
  }
  if (r.freq === 'MONTHLY') { const t = m0 - 1 + k * r.pas, a = a0 + Math.floor(t / 12), m = t % 12 + 1; return dansLeMois(a, m, r, j0).sort((x, y) => x - y); }
  const a = a0 + k * r.pas;
  return [].concat(...(r.mois || [m0]).map(m => dansLeMois(a, m, r, j0))).sort((x, y) => x - y);
}
/* combien de périodes sauter pour approcher `de` (seulement sans COUNT : il faut compter depuis le début) */
function sauter(r, j0, jDe) {
  if (r.nombre || jDe <= j0) return 0;
  const n = r.freq === 'DAILY' ? (jDe - j0) / r.pas : r.freq === 'WEEKLY' ? (jDe - j0) / (7 * r.pas) : r.freq === 'MONTHLY' ? (jDe - j0) / (31 * r.pas) : (jDe - j0) / (366 * r.pas);
  return Math.max(0, Math.floor(n) - 1);
}

/* les occurrences d'un événement qui touchent [de, a[ : { debut, fin, journee, titre, lieu } */
function occurrences(e, de, a, remplaces) {
  const journee = !e.debut.h, t0 = instantDe(e.debut);
  let long = e.fin ? instantDe(e.fin) - t0 : e.duree != null ? e.duree : journee ? JOUR : 0;
  if (!(long >= 0)) long = 0;
  /* un jour entier s'étend en jours civils (un changement d'heure ne le raccourcit pas) */
  const joursLong = journee ? Math.max(1, e.fin ? e.fin.j - e.debut.j : Math.round(long / JOUR)) : 0;
  const pose = j => { const debut = instant(j, e.debut.h, e.debut.zone), fin = journee ? instant(j + joursLong, null, 'local') : debut + long; return { debut: debut, fin: fin, journee: journee, titre: e.titre || '(sans titre)', lieu: e.lieu || '', invites: e.invites || [], lien: e.lien || '' }; };
  const touche = o => o.fin > o.debut ? o.debut < a && o.fin > de : o.debut >= de && o.debut < a;
  const retire = new Set(e.exdates.map(d => d.h ? instantDe(d) : 'j' + d.j).concat(remplaces || []));
  const exclu = (o, j) => retire.has(o.debut) || retire.has('j' + j);
  if (!e.regle) { const o = pose(e.debut.j); return touche(o) && !exclu(o, e.debut.j) ? [o] : []; }
  const r = e.regle, l = [], fin = r.jusqua ? (r.jusqua.h ? instantDe(r.jusqua) : instant(r.jusqua.j + 1, null, 'local') - 1) : Infinity;
  const jDe = Math.floor((de - long) / JOUR) - 2;
  let compte = 0;
  for (let k = sauter(r, e.debut.j, jDe), n = 0; n < MAX_PERIODES; k++, n++) {
    let finie = false;
    for (const j of candidats(r, k, e.debut.j)) {
      if (j < e.debut.j) continue;
      const o = pose(j);
      if (o.debut > fin || (r.nombre && compte >= r.nombre) || o.debut >= a) { finie = true; break; }
      compte++;
      if (touche(o) && !exclu(o, j)) l.push(o);
    }
    if (finie) break;
  }
  return l;
}

/* les événements de [de, a[, triés : un événement modifié remplace son occurrence ; un annulé ne compte pas */
function entre(evts, de, a) {
  const remplaces = new Map();
  for (const e of evts) if (e.recurrence && e.uid) { const k = e.recurrence.h ? instantDe(e.recurrence) : 'j' + e.recurrence.j; if (!remplaces.has(e.uid)) remplaces.set(e.uid, []); remplaces.get(e.uid).push(k); }
  const l = [];
  for (const e of evts) {
    if (e.annule) continue;
    if (e.recurrence) { l.push(...occurrences(Object.assign({}, e, { regle: null }), de, a)); continue; }
    l.push(...occurrences(e, de, a, e.uid ? remplaces.get(e.uid) : null));
  }
  return l.sort((x, y) => x.debut - y.debut || (y.journee - x.journee));
}

module.exports = { lire, entre, fuseau, instant, lienReunion };
