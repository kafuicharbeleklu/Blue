/* Les vues que Blue construit lui-même, sur le poste (le propriétaire, 18/11/2026 : « des vues de l'agenda, du carnet
   de bord ou du point de la semaine, et enregistrer une vue en fichier »). Rien ne part vers l'IA : la page lit
   l'agenda, le carnet de bord, le journal des actions et les fichiers touchés, et ce module en fait une page à
   regarder (HTML statique, sans script, chaque valeur échappée), que la fenêtre des vues montre sans réseau.

   Un module pur, comme quand.js : window.BlueVues pour la page, require pour les vérifications.
   - agenda(evenements, { de, a, maintenant }) : un jour, une semaine (sept colonnes) ou un mois (une grille) ;
   - carnet(entrees, { de, a, courant, maintenant }) : le temps par dossier (des barres), puis par jour, puis chaque
     période ;
   - semaine({ de, a, reunions, actions, fichiers, carnet, maintenant }) : des chiffres clés, puis le détail.
   Chacune rend { titre, html }. */
(function (racine) {
  'use strict';
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const JOUR = 864e5;
  const E = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]);
  const deux = n => String(n).padStart(2, '0');
  const hhmm = ms => { const d = new Date(ms); return deux(d.getHours()) + ':' + deux(d.getMinutes()); };
  const minuit = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const plus = (ms, n) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
  const jourLong = ms => { const d = new Date(ms); return JOURS[d.getDay()] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS[d.getMonth()]; };
  const jourCourt = ms => { const d = new Date(ms); return (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS[d.getMonth()]; };
  const maj = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  const duree = ms => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + deux(m % 60) : '') : m + ' min'; };
  const nb = (n, s, p) => n + ' ' + (n > 1 ? p : s);
  const periodeDite = (de, a) => {
    const jours = Math.round((a - de) / JOUR);
    if (jours <= 1) return maj(jourLong(de));
    const fin = plus(a, -1), d1 = new Date(de), d2 = new Date(fin);
    if (d1.getDate() === 1 && plus(fin, 1) === new Date(d2.getFullYear(), d2.getMonth() + 1, 1).getTime() && d1.getMonth() === d2.getMonth()) return maj(MOIS[d1.getMonth()]) + ' ' + d1.getFullYear();
    return 'Du ' + jourLong(de) + ' au ' + jourLong(fin) + (d1.getFullYear() !== d2.getFullYear() ? ' ' + d2.getFullYear() : '');
  };
  /* la feuille de style, commune : sobre, lisible, et propre à l'impression (une vue s'enregistre en PDF) */
  const STYLE = '<style>'
    + '.bv{--bv-accent:#1742C4;--bv-ciel:#E8F6FD;--bv-trait:#DDE3EA;--bv-doux:#5B6577;--bv-fond:#F6F8FB;max-width:1100px;margin:0 auto}'
    + '.bv h1{font-size:22px;line-height:1.25;margin:0 0 2px;color:#121A2B}.bv .bv-sous{color:var(--bv-doux);margin:0 0 18px}'
    + '.bv h2{font-size:15px;margin:22px 0 8px;color:#121A2B}'
    + '.bv-cles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 6px}'
    + '.bv-cle{background:var(--bv-fond);border:1px solid var(--bv-trait);border-radius:10px;padding:10px 12px}.bv-cle b{display:block;font-size:22px;color:var(--bv-accent);line-height:1.2}.bv-cle span{color:var(--bv-doux);font-size:12px}'
    + '.bv-semaine{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}'
    + '.bv-jour{background:var(--bv-fond);border:1px solid var(--bv-trait);border-radius:10px;padding:8px;min-height:120px;break-inside:avoid}'
    + '.bv-jour.bv-auj{border-color:var(--bv-accent);box-shadow:inset 0 3px 0 var(--bv-accent)}.bv-jour.bv-hors{opacity:.55}'
    + '.bv-jour h3{font-size:12px;margin:0 0 6px;color:var(--bv-doux);font-weight:600}'
    + '.bv-evt{background:#fff;border:1px solid var(--bv-trait);border-left:3px solid var(--bv-accent);border-radius:6px;padding:5px 7px;margin:0 0 6px;font-size:12px;line-height:1.35;overflow-wrap:anywhere}'
    + '.bv-evt.bv-entier{border-left-color:#D9A400;background:#FFFBEA}.bv-evt .bv-h{color:var(--bv-doux);display:block;font-variant-numeric:tabular-nums}'
    + '.bv-evt .bv-l{color:var(--bv-doux);display:block}.bv-ligne{display:inline-block;margin-left:4px;padding:0 5px;border-radius:4px;background:var(--bv-ciel);color:var(--bv-accent);font-size:11px}'
    + '.bv-mois{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.bv-mois .bv-jour{min-height:84px;padding:5px}.bv-mois .bv-evt{padding:3px 5px;font-size:11px;margin-bottom:3px}'
    + '.bv-tete{font-size:11px;color:var(--bv-doux);text-align:center;text-transform:uppercase;letter-spacing:.04em}'
    + '.bv-vide{color:var(--bv-doux);font-style:italic}'
    + '.bv-barres{display:grid;grid-template-columns:minmax(120px,auto) 1fr auto;gap:6px 10px;align-items:center}'
    + '.bv-barre{height:14px;border-radius:7px;background:var(--bv-ciel);overflow:hidden}.bv-barre i{display:block;height:100%;background:var(--bv-accent);border-radius:7px}'
    + '.bv-barres .bv-n{font-variant-numeric:tabular-nums;color:var(--bv-doux)}'
    + '.bv table{width:100%;border-collapse:collapse;font-size:13px}.bv th{text-align:left;color:var(--bv-doux);font-weight:600;border-bottom:1px solid var(--bv-trait);padding:6px 8px}.bv td{border:0;border-bottom:1px solid #EEF1F5;padding:6px 8px}'
    + '.bv ul{margin:0;padding-left:18px}.bv li{margin:2px 0}.bv .bv-pied{margin-top:24px;color:var(--bv-doux);font-size:11px}'
    + '@media (max-width:760px){.bv-semaine{grid-template-columns:1fr}.bv-mois{grid-template-columns:repeat(7,minmax(0,1fr))}}'
    + '@media print{.bv-jour,.bv-cle,tr{break-inside:avoid}}'
    + '</style>';
  const page = (titre, sous, corps) => STYLE + '<div class="bv"><h1>' + E(titre) + '</h1>' + (sous ? '<p class="bv-sous">' + E(sous) + '</p>' : '') + corps
    + '<p class="bv-pied">Faite par Blue sur cet ordinateur. Rien n\'est parti.</p></div>';
  const cles = l => '<div class="bv-cles">' + l.map(([v, t]) => '<div class="bv-cle"><b>' + E(v) + '</b><span>' + E(t) + '</span></div>').join('') + '</div>';

  /* ---- l'agenda ---- */
  const evtsDu = (l, j) => l.filter(o => o.debut < plus(j, 1) && o.fin > j).sort((x, y) => (y.journee ? 1 : 0) - (x.journee ? 1 : 0) || x.debut - y.debut);
  function carteEvt(o, j, court) {
    const h = o.journee ? 'toute la journée' : (o.debut < j ? 'depuis la veille' : hhmm(o.debut)) + (court ? '' : ' à ' + (o.fin > plus(j, 1) ? 'demain' : hhmm(o.fin)));
    return '<div class="bv-evt' + (o.journee ? ' bv-entier' : '') + '"><span class="bv-h">' + E(h) + (o.lien ? '<span class="bv-ligne">en ligne</span>' : '') + '</span>' + E(o.titre || 'Sans titre')
      + (o.lieu && !court ? '<span class="bv-l">' + E(o.lieu) + '</span>' : '') + '</div>';
  }
  function agenda(evenements, o) {
    o = o || {};
    const l = (Array.isArray(evenements) ? evenements : []).filter(x => x && isFinite(x.debut) && isFinite(x.fin)).slice(0, 1000);
    const de = minuit(o.de), a = minuit(o.a) > de ? minuit(o.a) : plus(de, 1), auj = minuit(o.maintenant || Date.now()), jours = Math.round((a - de) / JOUR);
    const dansPeriode = l.filter(x => x.debut < a && x.fin > de), sous = periodeDite(de, a);
    const heures = dansPeriode.filter(x => !x.journee).reduce((n, x) => n + Math.max(0, Math.min(x.fin, a) - Math.max(x.debut, de)), 0);
    const resume = cles([[String(dansPeriode.length), dansPeriode.length > 1 ? 'rendez-vous' : 'rendez-vous'], [duree(heures), 'en réunion ou en rendez-vous'], [String(dansPeriode.filter(x => x.lien).length), 'en ligne']]);
    let corps;
    if (jours <= 1) {
      const e = evtsDu(dansPeriode, de);
      corps = '<h2>' + E(maj(jourLong(de))) + '</h2>' + (e.length ? e.map(x => carteEvt(x, de, false)).join('') : '<p class="bv-vide">Rien de prévu.</p>');
    } else if (jours <= 10) {
      corps = '<div class="bv-semaine">';
      for (let j = de; j < a; j = plus(j, 1)) {
        const e = evtsDu(dansPeriode, j), d = new Date(j);
        corps += '<section class="bv-jour' + (j === auj ? ' bv-auj' : '') + '"><h3>' + E(maj(COURTS[d.getDay()]) + ' ' + jourCourt(j)) + '</h3>' + (e.length ? e.map(x => carteEvt(x, j, false)).join('') : '<p class="bv-vide">Libre</p>') + '</section>';
      }
      corps += '</div>';
    } else {
      /* un mois : des semaines de lundi à dimanche ; les jours hors du mois, pâles */
      const debut = plus(de, -((new Date(de).getDay() + 6) % 7));
      corps = '<div class="bv-mois">' + ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map(x => '<div class="bv-tete">' + x + '</div>').join('');
      for (let j = debut; j < a || (new Date(j).getDay() !== 1); j = plus(j, 1)) {
        const e = evtsDu(dansPeriode, j), d = new Date(j), hors = j < de || j >= a;
        corps += '<section class="bv-jour' + (j === auj ? ' bv-auj' : '') + (hors ? ' bv-hors' : '') + '"><h3>' + d.getDate() + '</h3>' + e.slice(0, 4).map(x => carteEvt(x, j, true)).join('') + (e.length > 4 ? '<p class="bv-vide">et ' + (e.length - 4) + ' autres</p>' : '') + '</section>';
        if (j > a + 7 * JOUR) break;
      }
      corps += '</div>';
    }
    return { titre: 'Agenda : ' + sous, html: page('Agenda', sous, resume + corps) };
  }

  /* ---- le carnet de bord ---- */
  function totaux(entrees) { const m = new Map(); for (const x of entrees) m.set(x.dossier, (m.get(x.dossier) || 0) + Math.max(0, x.fin - x.debut)); return [...m].sort((a, b) => b[1] - a[1]); }
  function barres(l) {
    const max = Math.max(1, ...l.map(x => x[1]));
    return '<div class="bv-barres">' + l.map(([d, ms]) => '<span>' + E(d) + '</span><div class="bv-barre"><i style="width:' + Math.max(2, Math.round(ms / max * 100)) + '%"></i></div><span class="bv-n">' + E(duree(ms)) + '</span>').join('') + '</div>';
  }
  function carnet(entrees, o) {
    o = o || {};
    const de = +o.de, a = +o.a, now = o.maintenant || Date.now();
    const l = (Array.isArray(entrees) ? entrees : []).filter(x => x && typeof x.dossier === 'string' && x.fin > de && x.debut < a)
      .map(x => ({ dossier: x.dossier, debut: Math.max(x.debut, de), fin: Math.min(x.fin, a) }))
      .concat(o.courant && o.courant.debut < a ? [{ dossier: o.courant.dossier, debut: Math.max(o.courant.debut, de), fin: Math.min(now, a), enCours: true }] : [])
      .sort((x, y) => x.debut - y.debut).slice(-1000);
    const sous = periodeDite(minuit(de), minuit(a) > minuit(de) ? minuit(a) : plus(minuit(de), 1));
    if (!l.length) return { titre: 'Carnet de bord : ' + sous, html: page('Carnet de bord', sous, '<p class="bv-vide">Votre carnet de bord est vide sur cette période.</p>') };
    const t = totaux(l), total = t.reduce((n, x) => n + x[1], 0);
    const parJour = new Map(); for (const x of l) { const j = minuit(x.debut); parJour.set(j, (parJour.get(j) || 0) + (x.fin - x.debut)); }
    const corps = cles([[duree(total), 'en tout'], [String(t.length), t.length > 1 ? 'dossiers' : 'dossier'], [String(parJour.size), parJour.size > 1 ? 'jours travaillés' : 'jour travaillé']])
      + '<h2>Par dossier</h2>' + barres(t)
      + '<h2>Par jour</h2>' + barres([...parJour].sort((x, y) => x[0] - y[0]).map(([j, ms]) => [maj(jourLong(j)), ms]))
      + '<h2>Les périodes</h2><table><thead><tr><th>Jour</th><th>De</th><th>À</th><th>Dossier</th><th>Durée</th></tr></thead><tbody>'
      + l.map(x => '<tr><td>' + E(maj(jourLong(x.debut))) + '</td><td>' + E(hhmm(x.debut)) + '</td><td>' + E(x.enCours ? 'en cours' : hhmm(x.fin)) + '</td><td>' + E(x.dossier) + '</td><td>' + E(duree(x.fin - x.debut)) + '</td></tr>').join('')
      + '</tbody></table>';
    return { titre: 'Carnet de bord : ' + sous, html: page('Carnet de bord', sous, corps) };
  }

  /* ---- le point de la semaine ---- */
  function semaine(d) {
    d = d || {};
    const de = minuit(d.de), a = minuit(d.a) > de ? minuit(d.a) : plus(de, 7), sous = periodeDite(de, a);
    const reunions = (Array.isArray(d.reunions) ? d.reunions : []).filter(x => x && isFinite(x.debut)).sort((x, y) => x.debut - y.debut).slice(0, 200);
    const actions = (Array.isArray(d.actions) ? d.actions : []).filter(x => x && x.libelle).slice(-200);
    const fichiers = (Array.isArray(d.fichiers) ? d.fichiers : []).filter(x => x && x.nom).slice(0, 200);
    const t = totaux((Array.isArray(d.carnet) ? d.carnet : []).filter(x => x && typeof x.dossier === 'string'));
    const heures = reunions.filter(x => !x.journee).reduce((n, x) => n + Math.max(0, x.fin - x.debut), 0);
    let corps = cles([[String(reunions.length), reunions.length > 1 ? 'réunions et rendez-vous' : 'réunion ou rendez-vous'], [duree(heures), 'en réunion'], [String(actions.length), actions.length > 1 ? 'actions de Blue' : 'action de Blue'], [String(fichiers.length), fichiers.length > 1 ? 'fichiers touchés' : 'fichier touché']].concat(t.length ? [[duree(t.reduce((n, x) => n + x[1], 0)), 'au carnet de bord']] : []));
    corps += '<h2>Réunions et rendez-vous</h2>' + (reunions.length ? '<table><thead><tr><th>Jour</th><th>Heure</th><th>Quoi</th></tr></thead><tbody>' + reunions.map(x => '<tr><td>' + E(maj(jourLong(x.debut))) + '</td><td>' + E(x.journee ? 'la journée' : hhmm(x.debut) + ' à ' + hhmm(x.fin)) + '</td><td>' + E(x.titre || 'Sans titre') + '</td></tr>').join('') + '</tbody></table>' : '<p class="bv-vide">Aucune cette semaine.</p>');
    if (t.length) corps += '<h2>Le temps par dossier</h2>' + barres(t);
    corps += '<h2>Ce que Blue a fait pour vous</h2>' + (actions.length ? '<ul>' + actions.map(x => '<li>' + E(maj(jourLong(x.t))) + ' : ' + E(x.libelle) + '</li>').join('') + '</ul>' : '<p class="bv-vide">Rien cette semaine.</p>');
    corps += '<h2>Les fichiers touchés</h2>' + (fichiers.length ? '<ul>' + fichiers.map(x => '<li>' + E(x.nom) + (isFinite(x.modifie) ? ' <span class="bv-vide">(' + E(jourLong(x.modifie)) + ')</span>' : '') + '</li>').join('') + '</ul>' : '<p class="bv-vide">Aucun.</p>');
    return { titre: 'Point de la semaine : ' + sous, html: page('Point de la semaine', sous, corps) };
  }

  const api = { agenda: agenda, carnet: carnet, semaine: semaine, periodeDite: periodeDite, echapper: E };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.BlueVues = api;
})(typeof window !== 'undefined' ? window : globalThis);
