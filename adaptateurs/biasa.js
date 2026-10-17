/* Blue dans BIASA : l'adaptateur.

   BIASA est le registre des immobilisations et des amortissements SYSCOHADA de
   la Clinique BIASA (Lomé), une application statique en français, sans
   framework, où Blue est né. Ce fichier dit à Blue ce que BIASA sait et ce
   qu'il peut y faire ; c'est l'exemple complet d'un branchement :

   - ses écrans (destinations), avec le droit qu'il faut, une phrase exacte de ce
     qu'on y fait et les mots qui y mènent ;
   - son aide (questions fréquentes, vocabulaire), lue dans Aide.html ;
   - ses outils : « chiffres » (la VCN du parc, d'un niveau, d'une catégorie,
     d'une fiche nommée par son numéro, lus par l'adaptateur commun du registre,
     à la date d'arrêté) et « lieu ou responsable » (changer le lieu ou le
     responsable de fiches après une carte à cocher : une écriture, une
     opération réversible, une ligne de journal) ;
   - le dépôt d'un classeur Excel, ouvert dans l'import ;
   - le relais d'IA de BIASA (Mistral), avec l'accord tenu et journalisé par
     BIASA ;
   - ses droits, sa navigation (qui garde un formulaire modifié), sa recherche
     universelle, son journal, ses messages après rechargement, ses dialogues.

   Dans BIASA : charger src/blue.css, src/blue.js puis ce fichier, et
   Blue.monter(BlueBiasa.config()). Rien de ce que Blue lit du registre ne part
   chez l'IA (src/blue.js, « les outils de l'hôte »). */
(function (racine) {
  'use strict';
  const document = racine.document;

  /* libellé, écran, droit, ce qu'on y fait, les mots qui y mènent */
  const DESTINATIONS = [
    ['Ce qui bloque l\'arrêté', 'Décisions avant arrêté.html', null, 'La première étape de la clôture, « Lever les décisions », liste ce qui empêche un arrêté définitif ; chaque point s\'y lève ou s\'y planifie. Le tableau de bord en donne le compte dans sa barre de titre.', 'bloqu* decision* clotur* provisoir* lever'],
    ['Fiches sans plan d\'amortissement', 'Registre des immobilisations.html?s=tdo', null, 'Dans le registre, la puce « À compléter » réunit les fiches sans plan : il leur manque une valeur, une durée ou une date de mise en service. Un clic sur l\'une ouvre le formulaire qui la complète.', 'plan incomplet* complet* manqu*'],
    ['Biens entièrement amortis', 'Registre des immobilisations.html?s=amt', null, 'Dans le registre, la puce « Amortis » réunit les biens dont la VCN est nulle. Ils restent au registre tant qu\'ils servent.', 'amorti entierement'],
    ['Importer un classeur', 'Import Excel.html', 'fiche', 'Un classeur Excel (.xlsx) s\'importe en quatre étapes : le fichier, les colonnes, les contrôles, l\'import. Vous pouvez aussi me le déposer dessus. Rien ne s\'écrit avant la dernière étape.', 'import* classeur* excel xlsx'],
    ['Changer la date d\'arrêté', 'Date d\'arrêté.html', 'arrete', 'La date d\'arrêté se change à la dernière étape de la clôture, « Arrêter la date », ou par le bouton « Arrêté du » de la barre de titre du tableau de bord. Elle ne passe aucune écriture : elle déplace le point d\'observation du parc.', 'date arrete'],
    ['Créer une immobilisation', 'Nouvelle immobilisation.html', 'fiche', 'Le bouton « Nouvelle immobilisation » ouvre le formulaire : désignation, catégorie, valeur brute, date de mise en service, durée. Le plan d\'amortissement se calcule seul.', 'cre* nouvel* nouveau ajout*'],
    ['Inventaire physique', 'Inventaire physique.html', null, 'L\'inventaire se mène par campagne : on l\'ouvre, on pointe chaque bien lieu par lieu, on signale un écart (déplacé, introuvable), puis on clôt la campagne.', 'inventair* point* campagn* ecart*'],
    ['Sortir un bien de l\'actif', 'Cessions et sorties.html', 'sortie', 'Sur l\'écran des sorties, on coche un ou plusieurs biens puis « Sortir la sélection » : motif, date, prix éventuel. Le procès-verbal s\'y édite pour la commission, et la sortie se défait depuis le journal.', 'sor* cession* ced* vend* rebut* reform* abim* casse* verbal pv'],
    ['Générer les états', 'États et exports.html', 'etats', 'L\'écran des états propose six documents, chacun en PDF ou en XLSX, à la date d\'arrêté. Deux sortent « provisoires » tant qu\'une décision bloque l\'arrêté.', 'etat* export* imprim* pdf liasse'],
    ['Points de sauvegarde', 'Reprises et sauvegardes.html', null, 'Les sauvegardes se font seules à heures fixes ; l\'écran des sauvegardes permet aussi d\'en créer une et de revenir à un point.', 'sauvegard* restaur* copie*'],
    ['Journal des saisies', 'Journal des saisies.html', null, 'Le journal des saisies garde chaque geste avec son auteur et sa date ; une ligne réversible porte « Défaire ».', 'journal historiqu* defair* trace*'],
    ['Mon compte', 'Compte utilisateur.html', null, 'Votre compte s\'ouvre par le menu en bas du rail : nom, photo, mot de passe, langue, taille du texte, hauteur des lignes.', 'mot passe photo preferen* langue densite'],
    ['Aide et vocabulaire', 'Aide.html', null, 'L\'aide réunit les questions fréquentes et le vocabulaire du registre.', 'aide vocabulair* definition*']
  ].map(d => ({ libelle: d[0], url: d[1], droit: d[2], description: d[3], mots: d[4] }));

  function bloquantes() { try { const v = sessionStorage.getItem('biasa.cloture.bloquantes'); return v === null ? null : +v; } catch (e) { return null; } }
  const surImport = () => /^Import Excel\.html$/i.test(decodeURIComponent(location.pathname.split('/').pop() || ''));

  /* ---- l'aide de BIASA, lue dans Aide.html ---- */
  async function connaissances(B) {
    const d = new DOMParser().parseFromString(await (await fetch('Aide.html', { cache: 'no-store' })).text(), 'text/html');
    const arr = B.arrete ? B.arrete() : null;
    if (arr) d.querySelectorAll('[data-arrete]').forEach(s => { const k = s.getAttribute('data-arrete'); if (k === 'long' && arr.lb) s.textContent = arr.lb; else if (!k && arr.court) s.textContent = arr.court; });
    const faq = [], vocabulaire = [];
    d.querySelectorAll('button.q').forEach(b => {
      const a = b.nextElementSibling; if (!a || !a.classList.contains('a')) return;
      faq.push({ q: b.textContent.replace(/\s+/g, ' ').trim(), r: [...a.querySelectorAll('p')].map(p => p.textContent.replace(/\s+/g, ' ').trim()).join(' '), liens: [...a.querySelectorAll('a[href]')].map(x => [x.textContent.trim(), x.getAttribute('href')]).filter(x => /\.html/.test(x[1])) });
    });
    d.querySelectorAll('.gl').forEach(g => {
      const dt = g.querySelector('dt'), dd = g.querySelector('dd'); if (!dt || !dd) return;
      const terme = ((dt.firstChild && dt.firstChild.textContent) || '').trim(); if (!terme) return;
      const prec = dt.querySelector('span');
      vocabulaire.push({ terme: terme, nom: terme + (prec && prec.textContent.trim() ? ' (' + prec.textContent.trim() + ')' : ''), r: dd.textContent.replace(/\s+/g, ' ').trim(), formes: (g.getAttribute('data-eviter') || '').split('|').filter(Boolean) });
    });
    return { faq: faq, vocabulaire: vocabulaire };
  }

  /* ---- le registre, lu sur le poste ---- */
  const bas = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const echap = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let PARC = null, CODES = null, LIEUX = null, NOMS = null;
  function outilsDe(B) {
    async function parc() {
      if (PARC) return PARC;
      if (B.modules) await B.modules();
      PARC = await racine.BiasaParc.load();
      return PARC;
    }
    /* « R +3 » et « R+3 » se lisent « r3 », « n°2 » se lit « 2 » ; un chiffre seul compte (salle 1, salle 2) */
    const plat2 = (ctx, s) => ctx.aplatir(String(s || '').replace(/\bR\s*\+\s*(\d)/gi, 'R$1').replace(/\bn\s*°\s*(\d)/gi, '$1'));
    const mots = (ctx, s) => plat2(ctx, s).trim().split(' ').filter(m => m && (m.length > 1 || /\d/.test(m)) && !ctx.vides.has(m));
    /* Les numéros d'inventaire nommés dans la phrase, reconnus contre le
       registre et non contre un motif : un numéro peut porter des espaces
       (« 1KN-MA -DA-01 à 05 »). Les plus longs d'abord, chacun retiré de la
       phrase (« § ») ; un numéro trop court ou sans lettre et chiffre mêlés ne
       se cherche pas. */
    async function codes() {
      if (CODES) return CODES;
      const p = await parc(), m = new Map();
      p.rows.forEach(r => {
        const c = String(r.id || '').trim(); if (c.length < 5 || !/[a-z]/i.test(c) || !/\d/.test(c)) return;
        const k = c.toUpperCase().replace(/\s+/g, ''); (m.get(k) || m.set(k, { c: c, rs: [] }).get(k)).rs.push(r);
      });
      CODES = [...m.values()].sort((a, b) => b.c.length - a.c.length).map(x => Object.assign(x, { re: new RegExp('(^|[^a-z0-9])(' + echap(x.c).replace(/\s+/g, '\\s*').replace(/-/g, '\\s*-\\s*') + ')(?![a-z0-9])', 'i') }));
      return CODES;
    }
    async function fichesNommees(t) {
      const L = await codes(), trouves = []; let reste = ' ' + t + ' ';
      for (const x of L) { const m = x.re.exec(reste); if (!m) continue; trouves.push(x); reste = reste.slice(0, m.index + m[1].length) + ' § ' + reste.slice(m.index + m[0].length); }
      return { trouves: trouves, reste: reste.replace(/\s+/g, ' ').trim() };
    }
    async function lieux(ctx) {
      if (LIEUX) return LIEUX;
      const p = await parc(), s = new Set(p.rows.map(r => r.loc).filter(Boolean));
      try { const d = await racine.BiasaStore.read('localisations'); (d.records || []).forEach(x => { if (x && x.n) s.add(x.n); }); } catch (e) { }
      LIEUX = [...s].map(n => ({ n: n, m: new Set(mots(ctx, n)), k: plat2(ctx, n).trim() }));
      return LIEUX;
    }
    /* le lieu visé : le même libellé, sinon le seul qui porte tous les mots
       demandés, sinon le choix entre les plus précis ou les plus proches */
    async function lieuPour(ctx, cible) {
      const L = await lieux(ctx), M = mots(ctx, cible), k = plat2(ctx, cible).trim();
      if (!M.length) return { choix: [] };
      const exact = L.find(x => x.k === k); if (exact) return { lieu: exact.n };
      const pleins = L.filter(x => M.every(m => x.m.has(m))).sort((a, b) => a.m.size - b.m.size);
      if (pleins.length === 1) return { lieu: pleins[0].n };
      if (pleins.length) return { choix: pleins.slice(0, 6).map(x => x.n), plus: pleins.length };
      const proches = L.map(x => ({ n: x.n, s: M.filter(m => x.m.has(m)).length })).filter(x => x.s >= Math.ceil(M.length / 2)).sort((a, b) => b.s - a.s || a.n.length - b.n.length);
      return { choix: proches.slice(0, 6).map(x => x.n), aucun: true };
    }
    async function nomPour(ctx, cible) {
      if (!NOMS) {
        const p = await parc(), s = new Set(p.rows.map(r => r.resp).filter(Boolean));
        try { const d = await racine.BiasaStore.read('responsables'); (d.records || []).forEach(x => { if (x && x.n) s.add(x.n); }); } catch (e) { }
        NOMS = [...s];
      }
      const k = ctx.aplatir(cible).trim(), x = NOMS.find(n => ctx.aplatir(n).trim() === k);
      return x ? { n: x } : { n: cible.replace(/\s+/g, ' ').trim(), nouveau: true };
    }

    /* -- les chiffres -- */
    const MESURES = [
      ['v', /\b(vcn|vnc|valeurs? (comptables? )?nettes?|nette comptable|reste a amortir)\b/],
      ['g', /\b(valeurs? brutes?|brute|valeurs? d.origine)\b/],
      ['k', /\b(cumuls?|amortissements? cumules?|deja amorti)\b/],
      ['d', /\b(dotations?|charges? d.amortissement)\b/],
      ['w', /\b(usure|taux d.usure)\b/],
      ['n', /\b(combien de (fiches|biens|immobilisations|equipements)|nombre de (fiches|biens|immobilisations)|combien (y a|j.ai|avons|en a))\b/]
    ];
    const DEMANDE = /\b(ma|mon|mes|notre|nos|total\w*|combien|quel(le)?s? (est|sont)|donne\w*|montre\w*|affiche\w*|calcul\w*|chiffres?|montants?|situation|bilan|actuel\w*|aujourd\w*|du parc|de la clinique|du registre)\b/;
    const DEFINIR = /(c.est quoi|qu.est[ -]ce|que (veut|veulent) dire|que signifie|definition|definir|veut dire|signifie|explique\w*)/;
    const ETATS = { svc: 'en service', amt: 'entièrement amortie', tdo: 'à compléter', out: 'sortie de l\'actif' };
    const pct = (k, g) => g ? (k / g * 100).toFixed(1).replace('.', ',') : '0';
    const date = () => (B.arrete && B.arrete().court) || '';
    function portee(ctx, t, p) {
      const s = bas(t), P = plat2(ctx, t), m = /\br\s*\+?\s*(\d)\b/.exec(s);
      if (m) { const o = p.parNiveau.find(x => x.n === 'Niveau R+' + m[1]); return o ? { o: o, nom: 'du niveau R+' + m[1], sujet: 'Le niveau R+' + m[1] } : { vide: 'R+' + m[1] }; }
      if (/\b(rdc|rez)/.test(s)) { const o = p.parNiveau.find(x => x.n === 'Rez-de-chaussée'); if (o) return { o: o, nom: 'du rez-de-chaussée', sujet: 'Le rez-de-chaussée' }; }
      for (const o of p.parNiveau) { if (/^Niveau R\+|^Rez/.test(o.n)) continue; const k = plat2(ctx, o.n); if (k.trim() && P.includes(k)) return { o: o, nom: 'de « ' + o.n + ' »', sujet: '« ' + o.n + ' »' }; }
      for (const c of p.cats) { const k = plat2(ctx, c.n); if (k.trim().length > 3 && P.includes(k)) return { c: c, nom: 'de la catégorie « ' + c.n + ' »', sujet: 'La catégorie « ' + c.n + ' »' }; }
      return null;
    }
    function chiffres(mes, x, nom, sujet) {
      const f = B.nf, ex = B.exercice ? B.exercice() : '';
      const P = {
        v: 'la VCN ' + nom + ' est de ' + f(x.v) + ' F CFA, sur ' + f(x.g) + ' F CFA de valeur brute (' + f(x.n) + ' fiche' + (x.n > 1 ? 's' : '') + ')',
        g: 'la valeur brute ' + nom + ' est de ' + f(x.g) + ' F CFA',
        k: 'le cumul d\'amortissement ' + nom + ' est de ' + f(x.k) + ' F CFA',
        d: 'la dotation de l\'exercice ' + ex + ' ' + nom + ' est de ' + f(x.d) + ' F CFA, dont ' + f(x.dc) + ' constatés à cette date',
        w: 'l\'usure ' + nom + ' est de ' + pct(x.k, x.g) + ' % (cumul sur valeur brute)',
        n: sujet.charAt(0).toLowerCase() + sujet.slice(1) + ' compte ' + f(x.n) + ' fiche' + (x.n > 1 ? 's' : '') + ' à l\'actif'
      };
      if (mes.includes('v')) mes = mes.filter(m => m !== 'g' && m !== 'n');
      return 'Au ' + date() + ', date d\'arrêté, ' + mes.map(m => P[m]).join(' ; ') + '.';
    }
    function ficheTexte(r) {
      const f = B.nf;
      return r.id + ' · ' + (r.n || 'sans désignation') + ' : VCN ' + f(r.v) + ' F CFA sur ' + f(r.g) + ' de valeur brute (usure ' + pct(r.k, r.g) + ' %), ' + (ETATS[r.st] || 'en service') + '. Lieu : ' + (r.loc || 'non renseigné') + (r.resp ? '. Responsable : ' + r.resp : '') + '.';
    }
    const OUTIL_CHIFFRES = {
      nom: 'chiffres',
      async essayer(t, ctx) {
        const s = bas(t), mes = MESURES.filter(x => x[1].test(s)).map(x => x[0]);
        const N = await fichesNommees(t), p = await parc();
        let texte = '', gestes = null;
        if (N.trouves.length) {
          const rs = N.trouves.flatMap(g => g.rs), vus = rs.slice(0, 4);
          gestes = rs.length === 1 ? [['Ouvrir la fiche', 'Fiche d\'immobilisation.html?id=' + encodeURIComponent(rs[0].rid)]] : [['Ouvrir le registre', 'Registre des immobilisations.html']];
          texte = 'Au ' + date() + ', date d\'arrêté. ' + vus.map(ficheTexte).join(' ') + (rs.length > vus.length ? ' Et ' + (rs.length - vus.length) + ' autres fiches.' : '');
        } else {
          if (!mes.length) return false;
          const def = DEFINIR.test(s), demande = DEMANDE.test(s), port = portee(ctx, t, p);
          if (def && !port) return false;
          const court = ctx.mots.length <= 3;
          if (!demande && !port && !court) return false;
          if (port && port.vide) { ctx.prive(); return ctx.repondre('Le registre ne compte aucune fiche au niveau ' + port.vide + '.', { prive: true }); }
          const T0 = p.totaux;
          const x = !port ? { g: T0.g, k: T0.k, v: T0.v, d: T0.d, dc: T0.dc, n: T0.n }
            : port.o ? { g: port.o.g, k: port.o.kb, v: port.o.g - port.o.kb, d: port.o.d, dc: port.o.dc, n: port.o.a }
            : { g: port.c.g, k: port.c.k, v: port.c.g - port.c.k, d: port.c.d, dc: port.c.dc, n: port.c.a };
          texte = chiffres(mes, x, port ? port.nom : 'du parc', port ? port.sujet : 'Le parc');
          /* un terme seul (« VCN », « la dotation ? ») : sa définition, puis son chiffre */
          if (court && !demande && !port) { const v = await ctx.definition(); if (v) texte = v.nom + ' : ' + v.r + ' ' + texte; }
          gestes = [['Ouvrir le registre', 'Registre des immobilisations.html']];
          if (!B.can || B.can('arrete')) gestes.push(['Changer la date d\'arrêté', 'Date d\'arrêté.html']);
        }
        ctx.prive();
        return ctx.repondre(texte, { gestes: gestes, attente: 360, prive: true });
      }
    };

    /* -- le lieu et le responsable -- */
    const VERBE = /\b(chang\w*|modifi\w*|deplac\w*|met[st]?|mettre|transfer\w*|affect\w*|rang\w*|attribu\w*|bascul\w*|corrig\w*|remplac\w*)\b/;
    const C_LIEU = /\b(localisations?|lieux?|emplacements?|salles?|bureaux?)\b/, C_RESP = /\bresponsables?\b/, DEPL = /\b(deplac\w*|transfer\w*|rang\w*)\b/;
    const QUESTION = /^(comment|ou |est-ce|est ce|peut-on|peut on|puis-je|puis je|pourquoi|quand)/;
    const PREP = /(?:^|\s)(?:en|vers|à|a|au|aux|dans|sur|pour|par|:|->|→)\s+/gi;
    /* la cible suit la première préposition placée après le dernier numéro (ou
       après le mot du champ) : « … de A, B en R +3/Bloc SAS », « mets A au
       bureau du Dr KOFFI » ; un lieu peut lui-même contenir « de » ou « au » */
    function cibleDe(reste) {
      const ancre = Math.max(reste.lastIndexOf('§') + 1, 0, (() => { const m = /(localisations?|lieux?|emplacements?|responsables?)\b/i.exec(reste); return m && reste.indexOf('§') < 0 ? m.index + m[0].length : 0; })());
      PREP.lastIndex = ancre; const m = PREP.exec(reste); if (!m) return '';
      return reste.slice(m.index + m[0].length).replace(/^(la|le|les|l'|l’)\s*/i, '').replace(/§/g, '').replace(/[\s.!?;,]+$/, '').trim();
    }
    /* la suite d'une modification qui attendait ses fiches ou son lieu : seul un
       message qui n'est ni une question ni une demande de chiffre la continue */
    const suiteDe = a => async (t, ctx) => {
      const s = bas(t).trim();
      if (/\?/.test(t) || DEFINIR.test(s) || MESURES.some(x => x[1].test(s)) || (VERBE.test(s) && (C_LIEU.test(s) || C_RESP.test(s) || DEPL.test(s)))) return false;
      ctx.prive();
      if (a.manque === 'fiches') {
        const N = await fichesNommees(t);
        if (!N.trouves.length) { ctx.attendre(suiteDe(a)); return ctx.repondre('Je ne reconnais aucun numéro d\'inventaire dans votre message. Écrivez-les comme au registre, par exemple 1MA-MO-TB-01, séparés par des virgules ; ou dites « annule ».', { attente: 200, prive: true }); }
        return preparer(ctx, a.champ, N.trouves, a.cible || cibleDe(N.reste));
      }
      return preparer(ctx, a.champ, a.groupes, t.replace(/^\s*(en|vers|à|a|au|aux|dans|sur|pour|par)\s+/i, '').replace(/^(la|le|les|l'|l’)\s*/i, '').replace(/[\s.!;,]+$/, '').trim());
    };
    async function preparer(ctx, champ, groupes, cible) {
      const lib = champ === 'localisation' ? 'le lieu' : 'le responsable';
      const actifs = groupes.map(g => ({ c: g.c, rs: g.rs.filter(r => r.st !== 'out') })).filter(g => g.rs.length);
      if (!actifs.length) { ctx.attendre(suiteDe({ champ: champ, cible: cible, manque: 'fiches' })); return ctx.repondre('De quelles fiches voulez-vous changer ' + lib + ' ? Donnez leurs numéros d\'inventaire, par exemple 1MA-MO-TB-01, séparés par des virgules.', { attente: 260, prive: true }); }
      const nb = actifs.reduce((n, g) => n + g.rs.length, 0);
      if (nb > 40) return ctx.repondre(nb + ' fiches, c\'est beaucoup pour une discussion : cochez-les dans le registre, puis « Changer de lieu » dans la barre de sélection.', { gestes: [['Ouvrir le registre', 'Registre des immobilisations.html']], attente: 260, prive: true });
      if (!cible) { ctx.attendre(suiteDe({ champ: champ, groupes: actifs, manque: 'cible' })); return ctx.repondre(champ === 'localisation' ? 'Vers quel lieu ? Écrivez-le comme au registre, par exemple « R +3/Bloc SAS ».' : 'Quel responsable ?', { attente: 260, prive: true }); }
      if (champ === 'responsable') { const nom = await nomPour(ctx, cible); return carteDe(ctx, champ, actifs, nom.n, nom.nouveau ? '« ' + nom.n + ' » n\'est encore responsable d\'aucune fiche : il sera écrit tel quel.' : ''); }
      const L = await lieuPour(ctx, cible);
      if (L.lieu) return carteDe(ctx, champ, actifs, L.lieu, '');
      if (L.choix && L.choix.length) return ctx.choix({
        texte: L.aucun ? 'Je ne trouve pas « ' + cible + ' » tel quel. Les lieux les plus proches :' : 'Plusieurs lieux répondent à « ' + cible + ' »' + (L.plus > L.choix.length ? ' (' + L.plus + ' ; voici les plus précis)' : '') + '. Lequel ?',
        options: L.choix, choisir: (lieu, i, c2) => carteDe(c2, champ, actifs, lieu, '')
      });
      return ctx.repondre('Je ne trouve aucun lieu qui ressemble à « ' + cible + ' » au registre. Un lieu nouveau se crée dans Configuration, Localisations.', { gestes: [['Localisations', 'Référentiels.html?t=loc']], attente: 260, prive: true });
    }
    /* la carte : les fiches, chacune avec son lieu (ou responsable) actuel, à
       cocher ; un numéro qui désigne plusieurs fiches les laisse décochées */
    function carteDe(ctx, champ, groupes, val, info) {
      const items = [];
      groupes.forEach(g => g.rs.forEach(r => { const avant = champ === 'localisation' ? r.loc : r.resp, dj = (avant || '') === val; items.push({ id: r.rid, titre: g.c, detail: r.n || '', note: dj ? (champ === 'localisation' ? 'déjà à ce lieu' : 'a déjà ce responsable') : (avant || 'non renseigné'), coche: !dj && g.rs.length === 1, desactive: dj }); }));
      const a = items.filter(x => !x.desactive).length, amb = groupes.some(g => g.rs.length > 1);
      return ctx.carte({
        texte: 'Je change ' + (champ === 'localisation' ? 'le lieu' : 'le responsable') + ' de ' + (a > 1 ? 'ces ' + a + ' fiches' : 'cette fiche') + ' en « ' + val + ' » ? ' + (amb ? 'Un même numéro désigne plusieurs fiches : cochez celles qui conviennent. ' : '') + (info ? info + ' ' : '') + 'Rien ne s\'écrit avant « Confirmer », et le changement se défait depuis le journal.',
        items: items, appliquer: (ids, c2) => ecrire(c2, champ, ids, val)
      });
    }
    /* l'écriture : celle de la barre de sélection du registre, mot pour mot */
    async function ecrire(ctx, champ, rids, val) {
      const lib = champ === 'localisation' ? 'Lieu' : 'Responsable';
      ctx.agir('modifie le registre…');
      if (B.modules) await B.modules();
      const patches = {}, before = {};
      for (const id of rids) {
        const rec = await racine.BiasaRepo.byId(id); if (!rec) throw new Error('fiche introuvable : ' + id);
        if (String(rec[champ] || '') === val) continue;
        patches[id] = { [champ]: val }; before[id] = { [champ]: rec[champ] === undefined ? null : rec[champ] };
      }
      const n = Object.keys(patches).length;
      if (!n) { ctx.agir(''); return ctx.repondre('Ces fiches portent déjà ce ' + lib.toLowerCase() + '.', { attente: 200, prive: true }); }
      await racine.BiasaRepo.updateMany(patches);
      if (racine.BiasaReprises) await racine.BiasaReprises.push({ kind: 'immo.lot', ids: Object.keys(patches), champs: [champ], before: before, lb: lib + ' changé' });
      B.log('modif', n + ' fiche' + (n > 1 ? 's' : '') + ' · ' + lib.toLowerCase() + ' → ' + val + ' · demandé à Blue');
      const fait = 'C\'est fait : ' + n + ' fiche' + (n > 1 ? 's ont' : ' a') + ' changé de ' + lib.toLowerCase() + '. La ligne du journal porte « Défaire ».', g = [['Journal des saisies', 'Journal des saisies.html']];
      if (racine.BiasaAdmin && racine.BiasaAdmin.sync) await racine.BiasaAdmin.sync();
      /* l'écran se relit, comme après la barre de sélection ; un formulaire en cours ne se perd pas */
      if (B.formulaireModifie && B.formulaireModifie()) { ctx.agir(''); return ctx.repondre(fait, { gestes: g, attente: 120, prive: true }); }
      ctx.noter(fait, g);
      ctx.recharger({ annonce: lib + ' changé sur ' + n + ' fiche' + (n > 1 ? 's' : '') + ' · journalisé', ids: Object.keys(patches), agit: 'modifie le registre…' });
      return true;
    }
    const OUTIL_LIEU = {
      nom: 'lieu ou responsable',
      async essayer(t, ctx) {
        const s = bas(t).trim();
        if (!(VERBE.test(s) && (C_LIEU.test(s) || C_RESP.test(s) || DEPL.test(s)))) return false;
        const N = await fichesNommees(t);
        ctx.prive();
        if (!N.trouves.length && (QUESTION.test(s) || /\?\s*$/.test(t)))
          return ctx.repondre('Donnez-moi les numéros d\'inventaire et le lieu, par exemple : « change le lieu de 1MA-MO-TB-01, 1MA-MO-TB-02 vers R +3/Maternité/salle accouchement n°2 ». Je vous montre les fiches avant d\'écrire quoi que ce soit. Dans le registre aussi : cochez les fiches, puis « Changer de lieu ».', { attente: 300, prive: true });
        if (B.can && !B.can('fiche')) return ctx.repondre('Votre rôle ne permet pas de modifier une fiche. Un administrateur ou un comptable peut le faire.', { attente: 200, prive: true });
        const champ = C_RESP.test(s) && !C_LIEU.test(s) ? 'responsable' : 'localisation';
        return preparer(ctx, champ, N.trouves, cibleDe(N.reste));
      }
    };
    return [OUTIL_LIEU, OUTIL_CHIFFRES];
  }

  /* ---- un classeur déposé, gardé sur le poste puis ouvert dans l'import ---- */
  const idb = () => new Promise((ok, ko) => { const r = indexedDB.open('biasa-depot', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function deposer(f) {
    const d = await idb(), buf = await f.arrayBuffer();
    await new Promise((ok, ko) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put({ nom: f.name, type: f.type, data: buf, t: Date.now() }, 'classeur'); t.oncomplete = ok; t.onerror = () => ko(t.error); });
  }

  function config() {
    const B = racine.BIASA;
    if (!B) throw new Error('BlueBiasa : window.BIASA est absent (app.js doit être chargé avant).');
    const FINI = /généré|exporté|importé|import terminé|point de sauvegarde|créée?s?\b|journalisé|enregistrée?s?/i;
    return {
      nom: 'Blue',
      assets: 'assets/compagnon/',
      cle: 'biasa.blue',
      application: 'BIASA, le registre des immobilisations et des amortissements SYSCOHADA de la Clinique BIASA',
      destinations: DESTINATIONS,
      raccourcis: [1, 3, 4, 10],
      suggestions: [['Quelle est ma VCN ?', 1], ['La dotation de l\'exercice', 1], ['Changer le lieu de fiches', 0, 'Change le lieu de ']],
      textes: {
        modele: 'Aide de BIASA',
        salut: 'Bonjour ! Je suis Blue. Demandez-moi un chiffre (« quelle est ma VCN ? », « la dotation du R+3 », une fiche par son numéro), ce que veut dire un terme, comment faire un geste ou où trouver une chose. Je change aussi le lieu ou le responsable de fiches : « change le lieu de 1MA-MO-TB-01 vers R +3/Bloc SAS ».',
        pasTrouve: 'Je n\'ai pas trouvé cela dans l\'aide de BIASA. Voulez-vous que je cherche dans toute l\'application ?',
        accordTitre: 'Envoyer votre question à Mistral ?',
        accordCorps: 'Votre question, les derniers échanges de la discussion et la description des écrans de BIASA partent chez Mistral, un service d\'IA hors de la clinique. Aucune donnée du registre ne part. Le modèle répond et propose où vous emmener ; c\'est l\'application qui ouvre l\'écran. L\'accord vaut pour ce poste et se note au journal des saisies.'
      },
      accueil() {
        const n = bloquantes();
        return {
          surtitre: n === null ? '' : 'Avant l\'arrêté',
          titre: n === null ? 'Que voulez-vous faire ?' : n ? n + ' point' + (n > 1 ? 's bloquent' : ' bloque') + ' l\'arrêté' : 'Rien ne bloque l\'arrêté',
          sousTitre: n === null ? 'Déposez un classeur, ou demandez-moi quelque chose.' : n ? 'Ils se lèvent à la clôture.' : 'Les états peuvent sortir.',
          compact: n ? n + ' point' + (n > 1 ? 's bloquent' : ' bloque') + ' l\'arrêté' : 'Blue',
          actions: [{ libelle: 'Ouvrir la clôture', url: 'Décisions avant arrêté.html' }]
        };
      },
      connaissances: () => connaissances(B),
      outils: outilsDe(B),
      depot: {
        accepte: f => /\.xlsx$/i.test(f.name) ? '' : 'Seul un classeur Excel (.xlsx) s\'importe. Enregistrez le fichier dans ce format, puis déposez-le à nouveau.',
        droit: 'fiche', refusDroit: 'Votre rôle ne permet pas d\'importer un classeur.',
        libelle: 'Importer ce classeur', sous: 'Je l\'ouvre dans l\'import : vous vérifiez tout avant que rien ne s\'écrive.',
        recevoir: f => surImport() ? null : deposer(f),
        ouvrir(f) {
          const input = surImport() && document.getElementById('file');
          if (input) { const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; if (input.onchange) input.onchange(); else input.dispatchEvent(new Event('change')); return 'ici'; }
          if (B.aller) B.aller('Import Excel.html?depot=1'); else location.href = 'Import Excel.html?depot=1';
          return 'aller';
        }
      },
      ia: {
        nom: 'Mistral',
        dispo: () => B.iaDispo(),
        appeler: (messages, op) => B.ia(messages, op),
        async accord() {
          if (B.iaAccordLe && B.iaAccordLe()) return true;
          const ok = await B.dialog({ eyebrow: 'Intelligence artificielle', title: 'Envoyer votre question à Mistral ?', body: '<p class="bs-p">Votre question, les derniers échanges de la discussion et la description des écrans de BIASA partent chez Mistral, un service d\'IA hors de la clinique. <b>Aucune donnée du registre ne part.</b> Le modèle répond et propose où vous emmener ; c\'est l\'application qui ouvre l\'écran.</p><p class="bs-p">L\'accord vaut pour ce poste et se note au journal des saisies.</p>', confirm: 'Accepter', cancel: 'Chercher sans IA' });
          return ok ? B.iaAccord(true) : false;
        }
      },
      peut: d => !B.can || B.can(d),
      aller: url => { if (B.aller) B.aller(url); else location.href = url; },
      async chercher(t) { if (!B.palette) return; await B.palette(); const i = document.getElementById('bsPalQ'); if (i) { i.value = t; i.dispatchEvent(new Event('input', { bubbles: true })); } },
      journal: (k, x) => B.log && B.log(k, x),
      annonce: m => B.annonce && B.annonce(m, 'ok'),
      confirmer: o => B.dialog({ eyebrow: o.surtitre, title: o.titre, body: '<p class="bs-p">' + o.corps + '</p>', confirm: o.ok, cancel: o.annuler }),
      modale: '.bs-ov, .bs-pal-ov',
      evenementFini: 'biasa:toast',
      filtreFini: d => d.kind === 'ok' && FINI.test(d.msg || ''),
      /* après une écriture et le rechargement : les lignes du registre touchées, ou les propriétés de la fiche */
      eclairer(ids) {
        const vus = [];
        ids.forEach(id => { const tr = document.querySelector('#tb tr[data-rid="' + CSS.escape(id) + '"]'); if (tr) vus.push(tr); });
        const p = new URLSearchParams(location.search).get('id'), kv = document.getElementById('kvAff');
        if (kv && p && ids.includes(p)) vus.push(kv);
        return vus;
      },
      pret: () => new Promise(ok => { if (!document.documentElement.hasAttribute('data-charge')) return ok(); document.addEventListener('biasa:pret', () => ok(), { once: true }); setTimeout(ok, 6000); })
    };
  }

  racine.BlueBiasa = { config: config, destinations: DESTINATIONS };
})(window);
