/* Blue sur le bureau : une réunion ou un rendez-vous, préparés sur le poste.

   « planifie une réunion Teams demain à 15h avec paul@exemple.fr sur le
   budget », « ajoute à mon agenda : dentiste vendredi à 14h », « bloque-moi un
   créneau jeudi de 14h à 16h pour le rapport » : la phrase est lue ici (le jour
   et l'heure par quand.js), et rien n'en part. Blue ne crée rien lui-même :
   après sa carte, le processus principal ouvre Teams sur sa fenêtre de
   nouvelle réunion, déjà remplie (un lien que Teams documente), ou
   l'application d'agenda sur un fichier .ics ; la personne y vérifie, puis
   envoie ou enregistre.

   `lire(texte, Q, maintenant, op)` rend null (ce n'est pas une telle demande)
   ou { quoi ('teams' ou 'agenda'), sujet, debut, fin (ms), journee, invites
   (des adresses), manque ('quand', 'heure', 'passe' ou null) } ; `depuis(a, Q,
   maintenant, op)` le fait des arguments que le modèle propose ({ type, sujet,
   quand, avec }) ; `op.agenda` : pas de Teams sur ce poste, tout va à l'agenda.
   `valide(o, maintenant)` (le processus principal) refuse ce qui n'en a pas la
   forme ; `lienTeams(o)` et `ics(o, op)` écrivent l'adresse et le fichier.
   Un module pur, sans dépendance : la page le charge comme script
   (window.BlueReunion), le processus principal et la vérification du bureau
   par require. */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.BlueReunion = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const L = 'A-Za-zÀ-ÖØ-öø-ÿ', APOS = '[\'’]', FIN = '(?![' + L + '\\d])';
  const COURRIEL = '[A-Za-z0-9._%+\\-]+@[A-Za-z0-9\\-]+(?:\\.[A-Za-z0-9\\-]+)*\\.[A-Za-z]{2,}';
  const plat = s => ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const majuscule = x => x.charAt(0).toUpperCase() + x.slice(1);
  const deux = n => String(n).padStart(2, '0');

  /* ---- est-ce une telle demande ? (sur la phrase sans accents ni ponctuation) ---- */
  const VERBES = 'planifie|planifier|planifiez|organise|organiser|organisez|programme|programmer|programmez|cree|creer|creez|prepare|preparer|preparez|cale|caler|calez|fixe|fixer|fixez|ajoute|ajouter|ajoutez|mets|mettre|mettez|met|note|noter|notez|inscris|inscrire|inscrivez|bloque|bloquer|bloquez|reserve|reserver|reservez|prevois|prevoir|prevoyez|propose|proposer|proposez';
  const POLI = '(?:(?:est ce que )?(?:tu peux|peux tu|pourrais tu|pouvez vous|pourriez vous|tu pourrais|vous pouvez|merci de|il faut|je veux|je voudrais|j aimerais) )?';
  const FORTS = 'reunion|visio|visioconference|rendez vous|rdv', FAIBLES = 'point|appel|entretien|evenement|creneau', CARNETS = 'agenda|calendrier|planning';
  const TETE = '^ ' + POLI + '(?:me |nous |m )?(?:' + VERBES + ')(?: moi| nous)? ';
  const DEMANDE = new RegExp(TETE);
  /* le verbe, puis ce qu'on crée (« une réunion », « un point ») ou où on le note (« à mon agenda ») */
  const DIRECT = new RegExp(TETE + '(?:(?:a|dans|sur|en) )?(?:mon |ma |mes |notre |l |le |la |un |une |ce |cette )?(?:nouveau |nouvelle |prochain |prochaine |petit |petite )?(' + FORTS + '|' + FAIBLES + '|' + CARNETS + ') ');
  const DANS_CARNET = new RegExp(' (?:a|dans|sur) (?:mon|l|le|notre) (?:' + CARNETS + ') ');
  /* l'affaire d'un autre outil : un rappel, un fichier, un dossier */
  const AUTRE = / (rappel|rappels|alerte|alarme|fichier|fichiers|dossier|dossiers|document|documents|ligne) /;
  const FICHIER = /[\p{L}\p{N}_\-]+\.[A-Za-z][A-Za-z0-9]{0,5}(?![\p{L}\p{N}])/u;
  const EN_LIGNE = / (teams|visio|visioconference|en ligne|a distance) /;
  const LIBELLES = { reunion: 'Réunion', visio: 'Visio', visioconference: 'Visio', 'rendez vous': 'Rendez-vous', rdv: 'Rendez-vous', point: 'Point', appel: 'Appel', entretien: 'Entretien', evenement: 'Événement', creneau: 'Créneau réservé' };

  const adresses = t => { const vus = new Set(), l = []; (String(t || '').match(new RegExp(COURRIEL, 'g')) || []).forEach(a => { const k = a.toLowerCase(); if (!vus.has(k)) { vus.add(k); l.push(a); } }); return l.slice(0, 30); };
  const sansAdresses = t => String(t || '').replace(new RegExp('(?:\\s*(?:,|;|\\bet\\b)\\s*)?' + COURRIEL, 'g'), ' ');

  /* ---- le moment : un jour, une heure, une plage (« de 14h à 15h30 ») ou une durée (« pendant 45 minutes ») ---- */
  const UNITES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
  const NOMBRE = '(\\d+|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)';
  const nombre = x => /^\d+$/.test(x) ? +x : UNITES[x.toLowerCase()] || null;
  const PLAGE = new RegExp('(?:^|\\s)(?:de\\s+)?(\\d{1,2})\\s*(?:h|heures?|:)\\s*(\\d{2})?\\s*(?:à|a|-|–|jusqu' + APOS + '(?:à|a))\\s*(\\d{1,2})\\s*(?:h|heures?|:)\\s*(\\d{2})?' + FIN, 'i');
  /* 1 : ce qui l'annonce ; 2 : demi-heure ; 3 : quart d'heure ; 4 : trois quarts d'heure ; 5 : le nombre ; 6 : des heures ;
     7 : « et demie », « et quart » ; 8 : les minutes après l'heure ; 9 : des minutes */
  const DUREE = new RegExp('(?:^|\\s)(pendant|durant|pour\\s+une\\s+dur[ée]e\\s+de|d' + APOS + 'une\\s+dur[ée]e\\s+de|de|d' + APOS + ')\\s*(?:(une\\s+demi[- ]heure)|(un\\s+quart\\s+d' + APOS + 'heure)|(trois\\s+quarts?\\s+d' + APOS + 'heure)|'
    + NOMBRE + '\\s*(?:(h|heures?)(?:\\s*(?:et\\s+(demie?|quart)|(\\d{1,2})))?|(minutes?|min|mn)))' + FIN, 'i');
  /* « dans 10 minutes », « dans 2 heures » : un instant, pas un jour entier */
  const BIENTOT = new RegExp('(?:^|\\s)(?:dans|d' + APOS + 'ici)\\s+(?:une\\s+demi|un\\s+quart|trois\\s+quarts?|(?:\\d+|[' + L + ']+)\\s*(?:h|heures?|min|mn|minutes?|sec|secondes?)(?![' + L + ']))', 'i');
  function minutesDe(d) {
    if (d[2]) return 30; if (d[3]) return 15; if (d[4]) return 45;
    const n = nombre(d[5]); if (n == null) return null;
    if (d[9]) return n;
    /* « de 14h » est une heure, « de 2h » ou « d'une heure » une durée ; « pendant 14h » dit ce qu'il dit */
    if (/^d/i.test(d[1]) && !/dur/i.test(d[1]) && /^\d+$/.test(d[5]) && n > 3) return null;
    return n * 60 + (d[7] ? (/^q/i.test(d[7]) ? 15 : 30) : d[8] ? +d[8] : 0);
  }
  function temps(texte, Q, maintenant) {
    let s = ' ' + String(texte || '') + ' ', duree = null, plage = null;
    const p = PLAGE.exec(s);
    if (p && +p[1] < 24 && +p[3] <= 24 && +(p[2] || 0) < 60 && +(p[4] || 0) < 60) {
      plage = [+p[1] * 60 + +(p[2] || 0), +p[3] * 60 + +(p[4] || 0)];
      s = s.slice(0, p.index) + ' à ' + p[1] + 'h' + (p[2] || '') + ' ' + s.slice(p.index + p[0].length);
    }
    const d = DUREE.exec(s), min = d ? minutesDe(d) : null;
    if (min && min >= 5 && min <= 1440) { duree = min; s = s.slice(0, d.index) + ' ' + s.slice(d.index + d[0].length); }
    const r = Q.lire(s, maintenant);
    if (!r.quand) return { manque: r.passe ? 'passe' : 'quand', reste: r.reste };
    /* un jour sans heure : la journée entière (quand.js lui donne 9 h, pour un rappel) */
    if (!Q.heure(s) && !BIENTOT.test(s)) {
      const x = new Date(r.quand); x.setHours(0, 0, 0, 0); const y = new Date(x); y.setDate(y.getDate() + 1);
      return { debut: x.getTime(), fin: y.getTime(), journee: true, reste: r.reste, manque: null };
    }
    const dure = plage && plage[1] > plage[0] ? plage[1] - plage[0] : duree || 60;
    return { debut: r.quand, fin: r.quand + dure * 6e4, journee: false, reste: r.reste, manque: null };
  }

  /* ---- le sujet : ce qui reste de la phrase, sans la demande, le moment ni les adresses ---- */
  const DEBUT = new RegExp('^\\s*(?:(?:est[- ]ce que\\s+)?(?:tu peux|peux[- ]tu|pourrais[- ]tu|pouvez[- ]vous|pourriez[- ]vous|tu pourrais|vous pouvez|merci de|il faut|je veux|je voudrais|j' + APOS + 'aimerais)\\s+)?(?:me\\s+|nous\\s+|m' + APOS + ')?'
    + '(?:planifi(?:e[rz]?)|organis(?:e[rz]?)|programm(?:e[rz]?)|cr[ée]e[rz]?|pr[ée]par(?:e[rz]?)|cal(?:e[rz]?)|fix(?:e[rz]?)|ajout(?:e[rz]?)|mets|mettre|mettez|met|not(?:e[rz]?)|inscri(?:s|re|vez)|bloqu(?:e[rz]?)|r[ée]serv(?:e[rz]?)|pr[ée]vo(?:is|ir|yez)|propos(?:e[rz]?))(?:[- ](?:moi|nous))?\\s+', 'i');
  const OBJET = new RegExp('^(?:(?:à|a|dans|sur|en)\\s+)?(?:mon\\s+|ma\\s+|mes\\s+|notre\\s+|l' + APOS + '\\s*|le\\s+|la\\s+|un\\s+|une\\s+|ce\\s+|cette\\s+)?(?:(?:nouveau|nouvelle|prochain|prochaine|petit|petite)\\s+)?'
    + '(agenda|calendrier|planning|r[ée]union|visio(?:conf[ée]rence)?|rendez[- ]vous|rdv|point|appel|entretien|[ée]v[éeè]nement|cr[ée]neau)' + FIN + '\\s*', 'i');
  const CARNET_DIT = new RegExp('(?:^|\\s)(?:à|a|dans|sur)\\s+(?:mon\\s+|notre\\s+|le\\s+|l' + APOS + '\\s*)(?:agenda|calendrier|planning)' + FIN, 'gi');
  const TEAMS_DIT = new RegExp('(?:^|\\s)(?:(?:(?:sur|via|par|dans|en|avec)\\s+)?(?:microsoft\\s+)?teams|en\\s+visio(?:conf[ée]rence)?|en\\s+ligne|à\\s+distance)' + FIN, 'gi');
  const AVEC_SEUL = new RegExp('(?:^|\\s)avec\\s*(?=$|[,;:.]|(?:sur|pour|au\\s+sujet|à\\s+propos|a\\s+propos|concernant)' + FIN + ')', 'gi');
  const AU_SUJET = new RegExp('^(?:(?:au\\s+sujet|à\\s+propos|a\\s+propos)\\s+(?:(du|des)\\s+|de\\s+|d' + APOS + '\\s*)?|(?:sur|pour|concernant|intitul[ée]e?|nomm[ée]e?|appel[ée]e?)\\s+)', 'i');
  function sujet(reste, quoi) {
    let s = String(reste || '').replace(/\s+/g, ' ').trim().replace(DEBUT, ''), libelle = quoi === 'teams' ? 'Réunion' : 'Rendez-vous';
    const o = OBJET.exec(s);
    if (o) {
      const k = plat(o[1]).trim(); s = s.slice(o[0].length);
      if (LIBELLES[k]) libelle = LIBELLES[k];
      /* « à mon agenda un rendez-vous chez le dentiste » : l'article s'en va, le reste est le sujet */
      else s = s.replace(/^[\s:,;.\-–]+/, '').replace(new RegExp('^(?:un|une|le|la)\\s+|^l' + APOS + '\\s*', 'i'), '');
    }
    const bords = x => x.replace(/\s+/g, ' ').replace(/^[\s:,;.\-–]+|[\s:,;.!?\-–]+$/g, '');
    s = bords(bords(s.replace(CARNET_DIT, ' ').replace(TEAMS_DIT, ' ')).replace(AVEC_SEUL, ' '));
    const m = AU_SUJET.exec(s); if (m) s = bords((m[1] ? (/^des$/i.test(m[1]) ? 'les ' : 'le ') : '') + s.slice(m[0].length));
    if (!s) return libelle;
    /* « chez le coiffeur », « avec l'équipe » : il faut dire ce que c'est */
    if (/^(?:avec|chez|à|a|au|aux|en|dans|devant)\s/i.test(s)) return (libelle + ' ' + s).slice(0, 120);
    return majuscule(s).slice(0, 120);
  }

  function lire(texte, Q, maintenant, op) {
    const P = plat(texte);
    if (!DEMANDE.test(P) || AUTRE.test(P)) return null;
    const d = DIRECT.exec(P); if (!d && !DANS_CARNET.test(P)) return null;
    const corps = sansAdresses(texte); if (FICHIER.test(corps)) return null;
    const invites = adresses(texte), enLigne = EN_LIGNE.test(P), t = temps(corps, Q, maintenant);
    /* « mets le point sur la table » : un mot faible (point, appel…) ne suffit pas sans moment, invité ni Teams */
    const fort = DANS_CARNET.test(P) || (d && new RegExp('^(?:' + FORTS + '|' + CARNETS + ')$').test(d[1]));
    if (!fort && t.manque && !enLigne && !invites.length) return null;
    const quoi = (enLigne || invites.length) && !(op && op.agenda) ? 'teams' : 'agenda';
    const r = { quoi: quoi, sujet: sujet(t.reste, quoi), debut: t.debut || null, fin: t.fin || null, journee: !!t.journee, invites: invites, manque: t.manque || null };
    if (!r.manque && quoi === 'teams' && r.journee) r.manque = 'heure';
    return r;
  }
  function depuis(a, Q, maintenant, op) {
    a = a || {};
    const invites = adresses(a.avec), type = plat(a.type), t = temps(String(a.quand || ''), Q, maintenant);
    const quoi = (/ (teams|reunion|visio) /.test(type) || invites.length) && !(op && op.agenda) ? 'teams' : 'agenda';
    const dit = sansAdresses(a.sujet).replace(/\s+/g, ' ').trim().replace(/^[\s:,;.\-–]+|[\s:,;.!?\-–]+$/g, '');
    const r = { quoi: quoi, sujet: dit ? majuscule(dit).slice(0, 120) : quoi === 'teams' ? 'Réunion' : 'Rendez-vous', debut: t.debut || null, fin: t.fin || null, journee: !!t.journee, invites: invites, manque: t.manque || null };
    if (!r.manque && quoi === 'teams' && r.journee) r.manque = 'heure';
    return r;
  }

  /* ---- le processus principal : rien que ce qui a la forme d'un rendez-vous ---- */
  function valide(o, maintenant) {
    const refus = () => { throw new Error('rendez-vous refusé'); };
    if (!o || typeof o !== 'object' || typeof o.sujet !== 'string' || (o.quoi !== 'teams' && o.quoi !== 'agenda')) refus();
    const now = maintenant == null ? Date.now() : +maintenant;
    const dit = o.sujet.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!dit || dit.length > 200) refus();
    if (typeof o.debut !== 'number' || typeof o.fin !== 'number' || !Number.isFinite(o.debut) || !Number.isFinite(o.fin)) refus();
    /* une fin après son début, 31 jours au plus ; ni hier, ni dans plus de trois ans */
    if (o.fin <= o.debut || o.fin - o.debut > 31 * 864e5 || o.debut < now - 864e5 || o.debut > now + 1100 * 864e5) refus();
    const l = Array.isArray(o.invites) ? o.invites : refus(), seule = new RegExp('^' + COURRIEL + '$'), vus = new Set(), invites = [];
    if (l.length > 30) refus();
    l.forEach(a => { if (typeof a !== 'string' || a.length > 254 || !seule.test(a)) refus(); const k = a.toLowerCase(); if (!vus.has(k)) { vus.add(k); invites.push(a); } });
    return { quoi: o.quoi, sujet: dit, debut: Math.round(o.debut), fin: Math.round(o.fin), journee: o.journee === true, invites: invites };
  }

  /* ---- Teams : sa fenêtre de nouvelle réunion, déjà remplie ----
     https://teams.microsoft.com/l/meeting/new?subject=…&startTime=…&endTime=…&attendees=a,b : les heures en ISO 8601
     avec le décalage du poste, les espaces en %20 (jamais « + ») */
  function iso(ms) {
    const d = new Date(ms), z = -d.getTimezoneOffset(), a = Math.abs(z);
    return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()) + 'T' + deux(d.getHours()) + ':' + deux(d.getMinutes()) + ':00' + (z < 0 ? '-' : '+') + deux(Math.floor(a / 60)) + ':' + deux(a % 60);
  }
  function lienTeams(o) {
    const q = ['subject=' + encodeURIComponent(o.sujet), 'startTime=' + encodeURIComponent(iso(o.debut)), 'endTime=' + encodeURIComponent(iso(o.fin))];
    if (o.invites && o.invites.length) q.push('attendees=' + o.invites.map(encodeURIComponent).join(','));
    return 'https://teams.microsoft.com/l/meeting/new?' + q.join('&');
  }

  /* ---- l'agenda : un fichier .ics d'un seul événement, que l'application d'agenda ouvre ---- */
  const utc = ms => { const d = new Date(ms); return d.getUTCFullYear() + deux(d.getUTCMonth() + 1) + deux(d.getUTCDate()) + 'T' + deux(d.getUTCHours()) + deux(d.getUTCMinutes()) + deux(d.getUTCSeconds()) + 'Z'; };
  const jour = ms => { const d = new Date(ms); return d.getFullYear() + deux(d.getMonth() + 1) + deux(d.getDate()); };
  const texteIcs = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  /* 75 octets au plus par ligne ; la suite commence par une espace */
  function plier(ligne) {
    const l = []; let cur = '', n = 0;
    for (const c of ligne) { const k = c.codePointAt(0), o = k < 0x80 ? 1 : k < 0x800 ? 2 : k < 0x10000 ? 3 : 4; if (n + o > (l.length ? 74 : 75)) { l.push(cur); cur = ''; n = 0; } cur += c; n += o; }
    l.push(cur); return l.join('\r\n ');
  }
  function ics(o, op) {
    op = op || {};
    const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Blue//Bureau//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      'UID:' + (op.uid || 'blue-' + o.debut + '-' + Math.random().toString(36).slice(2)) + '@blue',
      'DTSTAMP:' + utc(op.maintenant == null ? Date.now() : op.maintenant)];
    if (o.journee) l.push('DTSTART;VALUE=DATE:' + jour(o.debut), 'DTEND;VALUE=DATE:' + jour(o.fin));
    else l.push('DTSTART:' + utc(o.debut), 'DTEND:' + utc(o.fin));
    l.push('SUMMARY:' + texteIcs(o.sujet));
    if (o.invites && o.invites.length) l.push('DESCRIPTION:' + texteIcs('Avec ' + o.invites.join(', ')));
    l.push('END:VEVENT', 'END:VCALENDAR');
    return l.map(plier).join('\r\n') + '\r\n';
  }

  return { lire: lire, depuis: depuis, valide: valide, lienTeams: lienTeams, ics: ics };
});
