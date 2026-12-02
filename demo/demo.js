/* L'hôte de démonstration : un inventaire de matériel inventé, gardé dans le
   navigateur, et Blue branché dessus. C'est le modèle d'un branchement : des
   destinations, une aide et sa documentation, deux outils (un chiffre, un
   geste avec carte), ce que la personne a sous les yeux (l'écran, les lignes
   cochées de l'inventaire), un dépôt de fichier, le relais d'IA du serveur
   s'il a une clé. */
(function () {
  'use strict';
  const CLE = 'atelier.materiel', JOURNAL = 'atelier.journal';
  const DEPART = [
    ['PC-01', 'Ordinateur portable', 'Bureau', 1200], ['PC-02', 'Ordinateur portable', 'Atelier', 1150], ['PC-03', 'Ordinateur fixe', 'Atelier', 900],
    ['IM-01', 'Imprimante laser', 'Bureau', 450], ['IM-02', 'Imprimante 3D', 'Atelier', 2300], ['EC-01', 'Écran 27 pouces', 'Bureau', 320],
    ['EC-02', 'Écran 24 pouces', 'Réserve', 210], ['PR-01', 'Vidéoprojecteur', 'Salle de réunion', 780], ['TB-01', 'Tableau blanc', 'Salle de réunion', 150],
    ['OS-01', 'Oscilloscope', 'Atelier', 1600], ['PE-01', 'Perceuse à colonne', 'Atelier', 540], ['CH-01', 'Chariot d\'outillage', 'Réserve', 260]
  ].map(x => ({ id: x[0], nom: x[1], lieu: x[2], valeur: x[3] }));
  const LIEUX = ['Atelier', 'Bureau', 'Réserve', 'Salle de réunion'];
  /* la documentation de l'atelier, inventée comme le reste : des pages (un titre, leur adresse, leur texte, des sections
     « # … ») que Blue découpe en passages et cherche sur le poste ; l'écran Aide les montre */
  const DOCUMENTATION = [
    {
      titre: 'Guide de l\'inventaire', url: '#aide',
      texte: '# Les codes des matériels\n\nChaque matériel porte un code de deux lettres et deux chiffres, inscrit sur son étiquette. Les deux lettres désignent le type de matériel : PC pour un ordinateur, IM pour une imprimante, EC pour un écran, PR pour un vidéoprojecteur, TB pour un tableau blanc, OS pour un oscilloscope, PE pour une perceuse et CH pour un chariot. Les deux chiffres suivent l\'ordre d\'arrivée : PC-03 est le troisième ordinateur reçu.\n\n'
        + '# Les étiquettes\n\nL\'étiquette se colle sur le côté du matériel, jamais dessous, pour qu\'on la lise sans le déplacer. Un nouveau matériel reçoit son étiquette le jour de son arrivée. Une étiquette abîmée se remplace au bureau : on en imprime une nouvelle avec le même code, puis on retire l\'ancienne.\n\n'
        + '# L\'inventaire annuel\n\nChaque année, en janvier, on vérifie que chaque matériel est bien à son lieu. On passe pièce par pièce : l\'atelier, le bureau, la réserve, puis la salle de réunion. Un matériel absent de son lieu se signale au responsable du parc, qui le marque manquant ; le tableau de bord en tient le compte.'
    },
    {
      titre: 'Règles de prêt', url: '#aide',
      texte: '# Emprunter un matériel\n\nLa durée d\'un prêt est d\'une semaine au plus. Avant de sortir un matériel, notez dans le cahier de prêt son code, votre nom et la date de retour prévue. Les vidéoprojecteurs et l\'oscilloscope se réservent la veille, auprès du bureau.\n\n'
        + '# Rendre un matériel\n\nAu retour, remettez le matériel à son lieu d\'origine et barrez sa ligne dans le cahier de prêt. Un retard de plus de deux jours se signale au responsable du parc.\n\n'
        + '# Un matériel en panne\n\nUn matériel en panne ne se prête plus. Posez-lui une étiquette rouge, rangez-le à la réserve et prévenez le responsable du parc, qui décide de le faire réparer ou de le retirer de l\'inventaire.'
    },
    {
      titre: 'Entretien du matériel', url: '#aide',
      texte: '# L\'imprimante 3D\n\nAprès chaque impression, laissez refroidir le plateau dix minutes avant de retirer la pièce avec la spatule. Le plateau se nettoie à l\'alcool une fois par semaine.\n\n'
        + '# La perceuse à colonne\n\nPortez des lunettes de protection et attachez les cheveux longs. Après usage, retirez les copeaux avec la brosse, jamais à la main.\n\n'
        + '# Les ordinateurs portables\n\nRechargez la batterie avant qu\'elle soit vide, et rangez l\'ordinateur fermé, sans rien sur le clavier.'
    }
  ];
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) || DEPART; } catch (e) { return DEPART; } };
  /* les lignes cochées de l'inventaire, gardées le temps de la session (elles survivent au rechargement qui suit une écriture) */
  const COCHES = new Set((() => { try { return JSON.parse(sessionStorage.getItem('atelier.coches')) || []; } catch (e) { return []; } })());
  const garderCoches = () => { try { sessionStorage.setItem('atelier.coches', JSON.stringify([...COCHES])); } catch (e) { } };
  const ecrire = l => localStorage.setItem(CLE, JSON.stringify(l));
  const journal = () => { try { return JSON.parse(localStorage.getItem(JOURNAL)) || []; } catch (e) { return []; } };
  const noter = t => localStorage.setItem(JOURNAL, JSON.stringify([new Date().toLocaleString('fr-FR') + ' · ' + t].concat(journal()).slice(0, 20)));
  /* ce que Blue fait (ses événements blue:…, un objet versionné) en une ligne du journal : ses champs, sauf la version et
     l'heure (le journal a la sienne), et sauf ce qui est vide ; le reste du journal de Blue est un texte */
  const valeurDe = x => Array.isArray(x) ? x.join(', ') : x && typeof x === 'object' ? Object.keys(x).map(k => k + ' ' + x[k]).join(', ') : String(x);
  const evenement = d => Object.keys(d).filter(k => k !== 'v' && k !== 't' && d[k] !== null && d[k] !== false && valeurDe(d[k]) !== '').map(k => k + ' ' + valeurDe(d[k])).join(' · ');
  const euros = n => n.toLocaleString('fr-FR') + ' €';
  const E = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---- l'application ---- */
  function dessiner() {
    const l = lire(), v = (location.hash || '#accueil').slice(1);
    document.querySelectorAll('.vue').forEach(s => s.classList.toggle('on', s.id === v));
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    document.getElementById('kN').textContent = l.length;
    document.getElementById('kV').textContent = euros(l.reduce((s, x) => s + x.valeur, 0));
    document.getElementById('kL').textContent = new Set(l.map(x => x.lieu)).size;
    document.getElementById('tb').innerHTML = l.map(x => '<tr data-id="' + E(x.id) + '"><td class="c"><input type="checkbox" data-coche="' + E(x.id) + '" aria-label="Cocher ' + E(x.id) + '"></td><td><code>' + E(x.id) + '</code></td><td>' + E(x.nom) + '</td><td>' + E(x.lieu) + '</td><td class="n">' + euros(x.valeur) + '</td></tr>').join('');
    document.getElementById('journal').innerHTML = '<b>Journal</b><br>' + (journal().map(E).join('<br>') || 'aucun geste');
    majCoches();
  }
  /* les cases suivent COCHES, la case d'en-tête dit tout, rien ou une partie, et l'astuce compte les lignes cochées */
  function majCoches() {
    const l = lire(), n = l.filter(x => COCHES.has(x.id)).length, tout = document.getElementById('tout');
    document.querySelectorAll('#tb tr[data-id]').forEach(tr => { const c = COCHES.has(tr.dataset.id); tr.classList.toggle('coche', c); tr.querySelector('input').checked = c; });
    tout.checked = n > 0 && n === l.length; tout.indeterminate = n > 0 && n < l.length;
    document.getElementById('astuce').textContent = n ? n + ' ligne' + (n > 1 ? 's cochées' : ' cochée') + ' : demandez à Blue « déplace ceux-ci vers la réserve ».' : 'Cochez des lignes, puis demandez à Blue « déplace ceux-ci vers la réserve ».';
  }
  document.getElementById('tb').addEventListener('change', e => { const c = e.target.closest('[data-coche]'); if (!c) return; if (c.checked) COCHES.add(c.dataset.coche); else COCHES.delete(c.dataset.coche); garderCoches(); majCoches(); });
  document.getElementById('tout').addEventListener('change', e => { COCHES.clear(); if (e.target.checked) lire().forEach(x => COCHES.add(x.id)); garderCoches(); majCoches(); });
  addEventListener('hashchange', dessiner);
  dessiner();
  /* l'écran Aide montre la documentation : chaque page, ses sections et leurs paragraphes */
  document.getElementById('documentation').innerHTML = DOCUMENTATION.map(d => '<article class="doc"><h2>' + E(d.titre) + '</h2>' + d.texte.split(/\n\s*\n/).map(b => /^# /.test(b) ? '<h3>' + E(b.slice(2)) + '</h3>' : '<p>' + E(b) + '</p>').join('') + '</article>').join('');
  /* avec ?spa dans l'adresse, la démo se conduit en application d'une seule
     page : après une écriture, elle redessine sa vue (rafraichir) au lieu de
     se recharger, et ses messages s'affichent tout de suite */
  const SPA = new URLSearchParams(location.search).has('spa');
  const montrerAnnonce = a => { const d = document.createElement('div'); d.className = 'annonce'; d.textContent = a; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); };
  try { const a = sessionStorage.getItem('atelier.annonce'); if (a) { sessionStorage.removeItem('atelier.annonce'); montrerAnnonce(a); } } catch (e) { }

  /* ---- les outils de Blue ---- */
  const codesDans = t => { const l = lire(); return [...new Set((t.toUpperCase().match(/\b[A-Z]{2}-\d{2}\b/g) || []))].map(c => l.find(x => x.id === c)).filter(Boolean); };
  const lieuDans = (ctx, t) => { const P = ctx.aplatir(t); return LIEUX.find(l => P.includes(ctx.aplatir(l))); };
  /* les noms qui, après « ce », « ces », « cette », désignent aussi les lignes cochées (« ces matériels », I1) */
  const NOMS = ['matériel', 'équipement'];

  /* un chiffre : la valeur, le nombre de matériels, du parc ou d'un lieu */
  const chiffres = {
    nom: 'chiffres',
    /* ce que Blue dit de lui à « que sais-tu faire ? » : ce qu'il fait, et des exemples qui se posent dans le champ */
    aide: { titre: 'donner la valeur ou le nombre des matériels', exemples: ['Quelle est la valeur totale ?', 'Combien de matériels à l\'atelier ?'] },
    async essayer(t, ctx) {
      const P = ctx.plat;
      if (!/ (valeur|combien|nombre|total)/.test(P) || / (c est quoi|que veut dire|definition)/.test(P)) return false;
      /* des matériels nommés par leur code, ou désignés à l'écran (« combien valent ceux-ci ? » : les lignes cochées,
         I1 ; rien de coché, Blue demande « Lesquels ? », et l'outil a pris la question) ; sinon un lieu, ou tout le parc */
      const lieu = lieuDans(ctx, t), codes = codesDans(t), d = lieu || codes.length ? null : ctx.designe({ noms: NOMS });
      if (d && !d.length) return true;
      const choisis = codes.length ? codes : d ? lire().filter(x => d.includes(x.id)) : null;
      const l = choisis || lire().filter(x => !lieu || x.lieu === lieu), v = l.reduce((s, x) => s + x.valeur, 0);
      ctx.prive();
      const gestes = [['Ouvrir l\'inventaire', '#inventaire']];
      if (choisis) return ctx.repondre(!l.length ? 'Ces matériels ne sont plus dans l\'inventaire.' : l.length > 1 ? 'Ces ' + l.length + ' matériels valent ' + euros(v) + ' en tout.' : l[0].id + ' (' + l[0].nom + ') vaut ' + euros(v) + '.', { gestes: gestes, prive: true });
      return ctx.repondre((lieu ? 'À l\'endroit « ' + lieu + ' », ' : 'Dans tout l\'inventaire, ') + l.length + ' matériel' + (l.length > 1 ? 's' : '') + ', pour ' + euros(v) + '.', { gestes: gestes, prive: true });
    }
  };
  /* un geste : déplacer des matériels, après une carte à cocher */
  const deplacer = {
    nom: 'déplacer',
    aide: { titre: 'déplacer des matériels d\'un lieu à un autre', exemples: ['Déplace PC-02 vers le bureau', 'Range EC-02 à l\'atelier'] },
    async essayer(t, ctx) {
      const P = ctx.plat;
      /* il prend la demande quand elle nomme des matériels avec un verbe de
         déplacement (« PC-02 doit aller en réserve »), ou quand elle commence par un
         verbe de déplacement (« déplace des matériels ») ; pas une question sur
         la façon de faire (« comment mettre à jour le lieu ? » va à l'aide), ni
         une phrase où le verbe parle d'autre chose (« la meilleure façon de
         ranger un atelier ») */
      const VERBE = '(deplace\\w*|met|mets|mettre|range|ranger|transfere\\w*|change|changer|bouge\\w*|envoie\\w*|envoyer|aller|va|passe\\w*)';
      let items = codesDans(t);
      const lieu = lieuDans(ctx, t.replace(/.*\b(vers|dans|au|à|en)\b/i, '')), verbe = new RegExp(' ' + VERBE + ' ').test(P);
      if (/^ (comment|ou|pourquoi|quand|est ce|c est quoi|que veut dire) /.test(P)) return false;
      /* sans code écrit, « déplace ceux-ci », « mets la sélection », « ces matériels doivent aller… » : les lignes cochées
         de l'inventaire (I1) ; rien de coché, Blue demande « Lesquels ? », et la réponse complète la demande */
      const d = !items.length && verbe ? ctx.designe({ noms: NOMS }) : null;
      if (d && !d.length) return true;
      if (d) items = lire().filter(x => d.includes(x.id));
      if (!(items.length && verbe || new RegExp('^ (je voudrai\\w* |peu\\w* tu |pourrai\\w* tu )?' + VERBE + ' ').test(P))) return false;
      ctx.prive();
      if (!items.length) return ctx.repondre('Quels matériels ? Cochez-les dans l\'inventaire, ou donnez leurs codes, par exemple PC-02, IM-01.', { prive: true });
      if (!lieu) return ctx.choix({ texte: 'Vers quel lieu ?', options: LIEUX, choisir: (l, i, c2) => carte(c2, items, l) });
      return carte(ctx, items, lieu);
    },
    /* décrit au modèle : quand les mots de la demande échappent aux règles
       (« que faire de PC-02 qui encombre l'atelier ? »), le modèle peut
       proposer ce déplacement ; il ne voit que MATERIEL_1, jamais le code */
    modele: {
      description: 'déplacer des matériels vers un autre lieu',
      parametres: { materiels: { type: 'codes', description: 'les matériels à déplacer' }, lieu: { type: 'liste', valeurs: LIEUX, description: 'le lieu d\'arrivée' } },
      executer: (a, ctx) => { const l = lire(), items = a.materiels.map(c => l.find(x => x.id === c)).filter(Boolean); if (!items.length) return false; ctx.prive(); return carte(ctx, items, a.lieu); }
    },
    /* défaire un déplacement (« Annuler », dans les 30 s qui le suivent) : chaque matériel retourne à son lieu d'avant */
    async defaire(d, ctx) {
      const avant = (d && d.avant) || {}, ids = Object.keys(avant); if (!ids.length) return false;
      ctx.agir('remet le matériel en place…');
      await new Promise(r => setTimeout(r, 500));
      ecrire(lire().map(x => avant[x.id] ? Object.assign({}, x, { lieu: avant[x.id] }) : x));
      noter(ids.join(', ') + ' : retour au lieu d\'avant (annulé avec Blue)');
      ctx.noter('Annulé : ' + (ids.length > 1 ? 'les ' + ids.length + ' matériels sont revenus à leur lieu' : 'le matériel est revenu à son lieu') + ' d\'avant.', [['Ouvrir l\'inventaire', '#inventaire']]);
      ctx.recharger({ annonce: 'Déplacement annulé', ids: ids, agit: 'remet du matériel en place…' });
      return true;
    }
  };
  /* ce qui part vers l'IA est masqué : les codes de matériel de l'inventaire deviennent MATERIEL_1, MATERIEL_2… */
  const pseudonymes = t => { const l = lire(); return (t.match(/\b[A-Za-z]{2}-\d{2}\b/g) || []).filter(c => l.some(x => x.id === c.toUpperCase())).map(c => ({ valeur: c, vrai: c.toUpperCase(), type: 'materiel' })); };
  function carte(ctx, items, lieu) {
    return ctx.carte({
      texte: 'Je déplace ' + (items.length > 1 ? 'ces ' + items.length + ' matériels' : 'ce matériel') + ' vers « ' + lieu + ' » ? Rien ne change avant « Confirmer ».',
      /* la carte en trois temps : son titre, son compte (il suit ce qu'on coche), et « Annulable pendant 30 s » */
      titre: 'Déplacer du matériel', sous: n => n + (n > 1 ? ' matériels' : ' matériel') + ', vers ' + lieu, annulable: true,
      items: items.map(x => ({ id: x.id, titre: x.id, detail: x.nom, note: x.lieu === lieu ? 'déjà là' : x.lieu, desactive: x.lieu === lieu })),
      appliquer: async (ids, c2) => {
        c2.agir('déplace du matériel…');
        await new Promise(r => setTimeout(r, 700));
        const avant = {}; lire().forEach(x => { if (ids.includes(x.id)) avant[x.id] = x.lieu; });
        ecrire(lire().map(x => ids.includes(x.id) ? Object.assign({}, x, { lieu: lieu }) : x));
        noter(ids.join(', ') + ' → ' + lieu + ' (demandé à Blue)');
        /* « Annuler » reste offert 30 s : Blue garde les lieux d'avant pour defaire() (D5) */
        c2.annulable({ avant: avant }, ids.join(', ') + ' → ' + lieu);
        c2.noter('C\'est fait : ' + ids.length + ' matériel' + (ids.length > 1 ? 's ont' : ' a') + ' changé de lieu.', [['Ouvrir l\'inventaire', '#inventaire']]);
        c2.recharger({ annonce: 'Lieu changé sur ' + ids.length + ' matériel' + (ids.length > 1 ? 's' : ''), ids: ids, agit: 'déplace du matériel…' });
      }
    });
  }

  /* une alerte de l'application (D7) : Blue vient la dire ; ses gestes ne font rien sans la personne */
  document.getElementById('alerte').addEventListener('click', e => {
    e.preventDefault();
    blue.signaler({ texte: 'PC-01 n\'a pas quitté le bureau depuis trois mois. Voulez-vous le ranger à la réserve ?', gestes: [{ libelle: 'Le ranger à la réserve', demander: 'déplace PC-01 vers la réserve' }, { libelle: 'Ouvrir l\'inventaire', url: '#inventaire' }] });
  });

  /* ---- Blue ---- */
  if (/[?&]encoche\b/.test(location.search)) document.body.insertAdjacentHTML('beforeend', '<div aria-hidden="true" style="position:fixed;top:0;left:calc(var(--blue-decalage) + (100vw - var(--blue-decalage)) / 2);transform:translateX(-50%);width:180px;height:30px;border-radius:0 0 10px 10px;background:#000;z-index:60"></div>');
  const blue = Blue.monter({
    nom: 'Blue',
    assets: '../assets/',
    cle: 'atelier.blue',
    application: 'Atelier, une application de démonstration d\'inventaire de matériel',
    destinations: [
      { libelle: 'Tableau de bord', url: '#accueil', description: 'Le tableau de bord donne le nombre de matériels, leur valeur totale et le nombre de lieux.', mots: 'tableau bord accueil resume' },
      { libelle: 'Inventaire', url: '#inventaire', description: 'L\'inventaire liste chaque matériel avec son code, son lieu et sa valeur. Demandez-moi de déplacer des matériels : je vous montre la liste avant de rien changer.', mots: 'inventaire liste materiel* equipement*' },
      { libelle: 'Aide', url: '#aide', description: 'L\'aide explique les mots de l\'application.', mots: 'aide vocabulaire definition*' }
    ],
    /* pas de pastilles de raccourcis sous l'accueil (le propriétaire, 27/11/2026 : « les boutons Inventaire et Aide sont inutiles pour moi ») */
    textes: { modele: 'Aide de l\'Atelier', salut: 'Bonjour ! Je suis Blue. Demandez-moi la valeur de l\'inventaire, ce que veut dire un mot, ou de déplacer des matériels : « déplace PC-02 vers le bureau ».' },
    accueil: () => ({ titre: lire().length + ' matériels', sousTitre: 'Demandez-moi un chiffre ou un déplacement.', actions: [{ libelle: 'Ouvrir l\'inventaire', url: '#inventaire' }] }),
    connaissances: async () => ({
      faq: [{ q: 'Comment déplacer un matériel ?', r: 'Demandez-le à Blue en donnant les codes et le lieu, par exemple « déplace PC-02 vers le bureau ». Il montre la liste avant de rien changer.', liens: [['Inventaire', '#inventaire']] }],
      vocabulaire: [{ terme: 'Valeur', r: 'le prix d\'achat d\'un matériel, en euros.', formes: ['prix'] }, { terme: 'Lieu', r: 'la pièce où se trouve le matériel.', formes: ['emplacement', 'localisation'] }],
      /* la documentation : Blue y cherche sur le poste, répond d'un passage avec « Lire la suite », ou en envoie les
         meilleurs au modèle, qui peut citer sa source */
      documents: DOCUMENTATION
    }),
    outils: [deplacer, chiffres],
    pseudonymes: pseudonymes,
    /* ce que la personne a sous les yeux (I1) : l'écran, et les lignes cochées quand l'inventaire est montré ; vers le
       modèle, Blue n'en dit que des étiquettes (MATERIEL_1) et leur nombre */
    selection: () => { const v = location.hash || '#accueil'; return { ecran: v, items: v === '#inventaire' ? lire().filter(x => COCHES.has(x.id)).map(x => ({ valeur: x.id, vrai: x.id, type: 'materiel' })) : [] }; },
    depot: {
      aide: 'recevoir un fichier .csv ou .xlsx que vous déposez sur moi',
      accepte: f => /\.(csv|xlsx)$/i.test(f.name) ? '' : 'Seul un fichier .csv ou .xlsx se dépose ici.',
      libelle: 'L\'ouvrir', sous: 'Dans une vraie application, l\'import le lirait ici.',
      recevoir: () => new Promise(r => setTimeout(r, 400)),
      ouvrir: f => { noter('fichier déposé : ' + f.name); blue.terminer('Fichier reçu : ' + f.name); return 'ici'; }
    },
    /* sans nom : le relais du serveur passe par le service que BLUE_IA_URL désigne (Mistral par défaut, ou un autre),
       et l'en-tête dit « demande à l'IA… » pendant l'appel */
    ia: Blue.relais('/__blue/ia', '/__blue/etat'),
    /* l'IA d'abord (demo/?dabord) : chaque question part d'abord vers l'IA, masquée, puis passe par les outils */
    iaDabord: /[?&]dabord\b/.test(location.search),
    /* la bulle flottante (29/11/2026) : demo/?flottant la montre ; Blue se tire vers le bas depuis l'île du haut, ou se pose par le bouton de l'en-tête */
    flottant: /[?&]flottant\b/.test(location.search),
    /* demo/?encoche : l'île épouse une encoche d'écran de Mac (dessinée ici, en noir, au milieu de la zone de travail) */
    encoche: /[?&]encoche\b/.test(location.search) ? { largeur: 180, hauteur: 30 } : null,
    /* au repos (01/12/2026) : ce que la démo peut laisser dans la toute petite île fermée, si la personne le choisit dans
       Personnaliser (« Au repos ») : le nombre de matériels de l'inventaire */
    repos: { nom: 'Matériels', texte: () => { const n = lire().length; return n + (n > 1 ? ' matériels' : ' matériel'); } },
    /* demo/?garder : les discussions se gardent d'un jour à l'autre, trente jours, dans ce navigateur (l'idée 15, 30/11/2026) */
    historique: /[?&]garder\b/.test(location.search) ? { jours: 30 } : true,
    /* demo/?nouveautes : « Quoi de neuf » (l'idée 28, 02/12/2026) ; la démo fait comme si une version d'avant avait déjà été
       vue sur ce poste (une fois : ensuite, celle qu'il a montrée), pour qu'il se montre 3 s après le chargement ; avec
       &premier, elle n'en fait rien (la toute première fois sur un poste) */
    nouveautes: /[?&]nouveautes\b/.test(location.search) ? (() => { try { if (!/[?&]premier\b/.test(location.search) && !localStorage.getItem('atelier.blue.version')) localStorage.setItem('atelier.blue.version', '1'); } catch (e) { } return { version: '2', lignes: /[?&]longues\b/.test(location.search)
      /* demo/?nouveautes&longues : huit longues lignes, pour voir que la liste défile et que « Compris » reste en bas */
      ? Array.from({ length: 8 }, (_, i) => 'Nouveauté ' + (i + 1) + ' : une ligne longue, comme en écrit une vraie mise à jour, qui prend deux ou trois lignes dans l\'île une fois coupée à sa largeur.')
      : ['La discussion tient en 300 pixels de haut.', 'Survolez un choix de Personnaliser : il se montre sur moi.', 'Une loupe cherche parmi les réglages.', 'La bande repliée peut dire l\'heure à la place de mon nom.'] }; })() : null,
    aller: url => { location.hash = url; },
    annonce: m => SPA ? montrerAnnonce(m) : sessionStorage.setItem('atelier.annonce', m),
    rafraichir: SPA ? dessiner : undefined,
    /* qui a confirmé quoi et quand, ce qui est parti vers l'IA : les événements de Blue arrivent aussi ici (I8) */
    journal: (k, x) => noter(k + ' · ' + (x && typeof x === 'object' ? evenement(x) : x)),
    eclairer: ids => ids.map(id => document.querySelector('#tb tr[data-id="' + CSS.escape(id) + '"]')).filter(Boolean)
  });
  window.blue = blue;
})();
