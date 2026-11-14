/* Blue sur le bureau : les mots du temps d'un rappel, lus sur le poste.

   « dans 10 minutes », « dans 2h30 », « dans une demi-heure », « dans un quart
   d'heure », « dans 3 jours » ; « à 15h », « 15 h 30 », « à 9 heures », « à
   9:30 », « à 8h du soir », « à midi », « à minuit », « midi et demi » ;
   « aujourd'hui », « ce soir », « demain matin », « après-demain », « lundi »,
   « vendredi prochain », « le 15 », « le 15 novembre », « le 15/11 », « la
   semaine prochaine ». Un jour sans heure prend celle de son moment (le matin
   9 h, midi, l'après-midi 14 h, le soir 18 h, la nuit 21 h), sinon 9 h.

   `lire(texte, maintenant)` rend { quand (ms, ou null), h, m (l'heure dite ou
   prise du moment, ou null), passe (l'heure dite d'un jour donné est déjà
   passée), reste (le texte sans les mots du temps) }. Un module pur, sans
   dépendance : la page le charge comme script (window.BlueQuand), la
   vérification du bureau le lit seul dans Node (verif/bureau.cjs). Rien ne
   part : c'est le poste qui lit l'heure. */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.BlueQuand = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const L = 'A-Za-zÀ-ÖØ-öø-ÿ';
  /* un nombre dit en chiffres ou en lettres (jusqu'à soixante) */
  const UNITES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };
  const NOMBRE = '(\\d+|(?:vingt|trente|quarante|cinquante)(?:[- ]et[- ]une?|[- ](?:deux|trois|quatre|cinq|six|sept|huit|neuf))?|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|soixante)';
  function nombre(x) {
    if (/^\d+$/.test(x)) return +x;
    const p = x.toLowerCase().split(/[- ]/).filter(w => w && w !== 'et');
    return p.reduce((s, w) => s + (UNITES[w] || 0), 0) || null;
  }
  const APOS = '[\'’]';
  const FIN = '(?![' + L + '\\d])';
  /* « dans … » : une durée */
  const DANS = new RegExp('(?:^|\\s)(?:dans|d' + APOS + 'ici)\\s+(?:'
    + '(une\\s+demi[- ]heure)|(un\\s+quart\\s+d' + APOS + 'heure)|(trois\\s+quarts?\\s+d' + APOS + 'heure)|'
    + NOMBRE + '\\s*(?:(h|heures?)(?:\\s*(?:et\\s+(demie?|quart)|(\\d{1,2})(?:\\s*(?:minutes?|min|mn))?))?|(secondes?|sec|s|minutes?|min|mn|jours?|j|semaines?|mois))'
    + ')' + FIN, 'i');
  /* « 10 minutes avant », « une heure avant », « un quart d'heure avant » : une avance sur l'instant dit ensuite (« préviens-moi
     10 minutes avant ma réunion de 15h » : 14 h 50 ; le propriétaire, 14/11/2026 : le rappel sonnait à 15 h) */
  const AVANT = new RegExp('(?:^|\\s)(?:(une\\s+demi[- ]heure)|(un\\s+quart\\s+d' + APOS + 'heure)|' + NOMBRE + '\\s*(h|heures?|minutes?|min|mn))\\s+(?:avant|plus\\s+t[oô]t)' + FIN, 'i');
  /* les moments de la journée, et l'heure qu'ils donnent quand aucune n'est dite */
  const MOMENTS = [['matin', 9], ['midi', 12], ['apres-midi', 14], ['soir', 18], ['nuit', 21]];
  const MOMENT = '(matin(?:ée)?|midi|apr[eè]s[- ]midi|aprem|soir(?:ée)?|nuit)';
  const momentDe = w => { const x = w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, '-'); return x === 'aprem' ? 14 : x.startsWith('matin') ? 9 : x.startsWith('soir') ? 18 : (MOMENTS.find(m => m[0] === x) || [0, null])[1]; };
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
  const MOIS_RE = '(janvier|f[eé]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[eé]cembre)';
  const sansAccent = x => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  /* un jour : relatif, un jour de la semaine, une date */
  const JOUR_REL = new RegExp('(?:^|\\s)(?:(aujourd' + APOS + 'hui)|(apr[eè]s[- ]demain)|(demain)|(ce|cet|cette)\\s+' + MOMENT + ')(?:\\s+' + MOMENT + ')?' + FIN, 'i');
  const JOUR_SEM = new RegExp('(?:^|\\s)(?:(?:ce|le)\\s+)?(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)(\\s+prochain)?(?:\\s+' + MOMENT + ')?' + FIN, 'i');
  const DATE_MOIS = new RegExp('(?:^|\\s)(?:le\\s+)?(?:(?:dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)\\s+)?(\\d{1,2}|1er|premier)(?:\\s+' + MOIS_RE + '(?:\\s+(\\d{4}))?)' + FIN, 'i');
  const DATE_NUM = new RegExp('(?:^|\\s)(?:le\\s+)?(\\d{1,2})[/.](\\d{1,2})(?:[/.](\\d{2,4}))?' + FIN, 'i');
  const DATE_LE = new RegExp('(?:^|\\s)le\\s+(\\d{1,2}|1er|premier)' + FIN + '(?!\\s*(?:h|heures?|:|minutes?|min|mn|jours?|fois|%|€))', 'i');
  const SEMAINE = new RegExp('(?:^|\\s)la\\s+semaine\\s+prochaine' + FIN, 'i');
  /* une heure : « à 15h30 », « 9 heures », « 9:30 », « 8h du soir », « midi », « minuit et demi » */
  const HEURE = new RegExp('(?:^|\\s)(?:(?:à|a|vers|pour|aux\\s+alentours\\s+de|sur\\s+les)\\s+)?(\\d{1,2})\\s*(?:h|heures?|:)\\s*(\\d{2})?(?:\\s*(?:et\\s+(demie?|quart)|moins\\s+le\\s+(quart)))?(?:\\s+(du\\s+matin|de\\s+l' + APOS + 'apr[eè]s[- ]midi|de\\s+l' + APOS + 'aprem|du\\s+soir))?' + FIN, 'i');
  /* la même, introduite par « à », « vers », « pour » : elle passe avant une heure qui appartient au texte (« le bus de 8h15 … à 7h ») */
  const HEURE_A = new RegExp(HEURE.source.replace('(?:(?:à|a|vers|pour|aux\\s+alentours\\s+de|sur\\s+les)\\s+)?', '(?:à|a|vers|pour|aux\\s+alentours\\s+de|sur\\s+les)\\s+'), 'i');
  const MIDI = new RegExp('(?:^|\\s)(?:(?:à|a|vers|pour)\\s+)?(midi|minuit)(?:\\s+et\\s+(demie?|quart))?' + FIN, 'i');

  function lire(texte, maintenant) {
    const now = maintenant ? new Date(+maintenant) : new Date(), t = String(texte || '');
    const pris = [];
    const prendre = re => { const m = re.exec(t.split('').map((c, i) => pris.some(p => i >= p[0] && i < p[1]) ? '\u0001' : c).join('')); if (m) pris.push([m.index, m.index + m[0].length]); return m; };
    const res = { quand: null, h: null, m: null, passe: false, reste: t };
    /* une avance (« 10 minutes avant ») : ôtée de l'instant trouvé ; ce qui reste du texte perd la préposition laissée seule
       devant l'heure prise (« ma réunion de ») */
    let avance = 0;
    const fin = () => {
      pris.sort((a, b) => b[0] - a[0]); let r = t; pris.forEach(p => { r = r.slice(0, p[0]) + ' ' + r.slice(p[1]); }); res.reste = r.replace(/\s+/g, ' ').trim();
      if (avance) {
        res.reste = res.reste.replace(/\s+(?:de|du|d['’]|à|a|pour|vers)$/i, '');
        if (res.quand != null) { const x = res.quand - avance * 6e4; if (x <= now.getTime()) { res.quand = null; res.h = null; res.m = null; res.passe = true; } else { res.quand = x; const y = new Date(x); res.h = y.getHours(); res.m = y.getMinutes(); } }
      }
      return res;
    };
    const av = prendre(AVANT);
    if (av) { avance = av[1] ? 30 : av[2] ? 15 : (nombre(av[3]) || 0) * (/^h/i.test(av[4]) ? 60 : 1); if (!(avance > 0 && avance <= 24 * 60)) avance = 0; }
    /* une durée */
    const d = prendre(DANS);
    if (d) {
      let min = 0, jours = 0, mois = 0;
      if (d[1]) min = 30; else if (d[2]) min = 15; else if (d[3]) min = 45;
      else {
        const n = nombre(d[4]); if (n == null) return fin();
        if (d[5]) min = n * 60 + (d[6] ? (/^q/i.test(d[6]) ? 15 : 30) : d[7] ? +d[7] : 0);
        else { const u = sansAccent(d[8]); if (/^s(ec|$)|^seconde/.test(u)) min = n / 60; else if (/^(min|mn)/.test(u)) min = n; else if (/^j/.test(u)) jours = n; else if (/^semaine/.test(u)) jours = 7 * n; else if (u === 'mois') mois = n; }
      }
      if (!jours && !mois) { res.quand = now.getTime() + Math.round(min * 6e4); return fin(); }
      const x = new Date(now); x.setDate(x.getDate() + jours); if (mois) x.setMonth(x.getMonth() + mois);
      const h = prendre(HEURE_A) || prendre(HEURE); if (h) { const hm = heureDe(h); if (hm) x.setHours(hm[0], hm[1], 0, 0); }
      res.quand = x.getTime(); res.h = x.getHours(); res.m = x.getMinutes(); return fin();
    }
    /* un jour */
    let jour = null, moment = null;
    const debut = j => { const x = new Date(now); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + j); return x; };
    let m;
    if ((m = prendre(SEMAINE))) { const x = debut(1); while (x.getDay() !== 1) x.setDate(x.getDate() + 1); jour = x; }
    else if ((m = prendre(DATE_MOIS))) {
      const j = /^\d/.test(m[1]) ? +m[1] : 1, mo = MOIS.indexOf(sansAccent(m[2])), an = m[3] ? +m[3] : null;
      const x = new Date(an || now.getFullYear(), mo, j); if (!an && x < debut(0)) x.setFullYear(x.getFullYear() + 1);
      if (x.getDate() === j) jour = x;
    } else if ((m = prendre(DATE_NUM))) {
      const j = +m[1], mo = +m[2] - 1; let an = m[3] ? +m[3] : null; if (an != null && an < 100) an += 2000;
      if (mo >= 0 && mo < 12) { const x = new Date(an || now.getFullYear(), mo, j); if (!an && x < debut(0)) x.setFullYear(x.getFullYear() + 1); if (x.getDate() === j) jour = x; }
    } else if ((m = prendre(JOUR_REL))) {
      jour = debut(m[2] ? 2 : m[3] ? 1 : 0);
      const mo = m[5] || m[6]; if (mo) moment = momentDe(mo);
    } else if ((m = prendre(JOUR_SEM))) {
      const cible = JOURS.indexOf(m[1].toLowerCase()), x = debut(1);
      while (x.getDay() !== cible) x.setDate(x.getDate() + 1);
      jour = x; if (m[3]) moment = momentDe(m[3]);
    } else if ((m = prendre(DATE_LE))) {
      const j = /^\d/.test(m[1]) ? +m[1] : 1; let x = new Date(now.getFullYear(), now.getMonth(), j);
      if (x < debut(0)) x = new Date(now.getFullYear(), now.getMonth() + 1, j);
      if (x.getDate() === j) jour = x;
    }
    /* un moment seul, après le jour (« demain à 8h du soir » le prend de l'heure) */
    if (jour && moment == null) { const mm = prendre(new RegExp('(?:^|\\s)(?:le|dans\\s+la|en)?\\s*' + MOMENT + FIN, 'i')); if (mm) moment = momentDe(mm[1]); }
    /* une heure */
    let hm = null;
    const h = prendre(HEURE_A) || prendre(HEURE);
    if (h) hm = heureDe(h, moment);
    else { const mi = prendre(MIDI); if (mi) hm = [/^midi/i.test(mi[1]) ? 12 : 0, mi[2] ? (/^q/i.test(mi[2]) ? 15 : 30) : 0, /^minuit/i.test(mi[1])]; }
    if (!jour && !hm) return fin();
    if (hm && (hm[0] > 23 || hm[1] > 59)) return fin();
    const x = jour ? new Date(jour) : debut(0);
    if (hm) { x.setHours(hm[0], hm[1], 0, 0); if (hm[2] && !jour) x.setDate(x.getDate() + 1); }
    else x.setHours(moment != null ? moment : 9, 0, 0, 0);
    if (x.getTime() <= now.getTime()) {
      /* une heure seule déjà passée : demain ; un jour dit dont l'heure est passée : on ne devine pas */
      if (!jour) x.setDate(x.getDate() + 1);
      else if (!hm && moment == null && x.toDateString() === now.toDateString()) { /* « aujourd'hui » sans heure : dans une heure */ x.setTime(now.getTime() + 36e5); }
      else { res.passe = true; return fin(); }
    }
    res.quand = x.getTime(); res.h = x.getHours(); res.m = x.getMinutes();
    return fin();
  }
  /* [heures, minutes] d'une heure dite ; « du soir », « de l'après-midi », ou le moment du jour (« demain soir à 8h »),
     passent une heure du matin à l'après-midi */
  function heureDe(h, moment) {
    let H = +h[1], M = h[2] ? +h[2] : 0;
    if (h[3]) M = /^q/i.test(h[3]) ? 15 : 30;
    if (h[4]) { H -= 1; M = 45; }
    const apres = h[5] ? !/matin/i.test(h[5]) : moment != null && moment >= 14;
    if (apres && H < 12) H += 12;
    return H < 0 ? null : [H, M];
  }
  /* l'heure seule d'un texte (un rappel qui revient : « tous les lundis à 9h », « tous les soirs ») */
  function heure(texte) {
    const t = String(texte || ''), h = HEURE_A.exec(t) || HEURE.exec(t);
    const mo = new RegExp('(?:^|\\s)' + MOMENT + 's?' + FIN, 'i').exec(t), moment = mo ? momentDe(mo[1]) : null;
    if (h) return heureDe(h, moment);
    const mi = MIDI.exec(t); if (mi) return [/^midi/i.test(mi[1]) ? 12 : 0, mi[2] ? (/^q/i.test(mi[2]) ? 15 : 30) : 0];
    return moment != null ? [moment, 0] : null;
  }
  return { lire: lire, heure: heure };
});
