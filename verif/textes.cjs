/* Le contrôle des textes (08/12/2026, G2 ; le propriétaire : « je valide vas y »).
   Les règles de Blue sur ce que la personne lit existaient sans rien pour les tenir : pas de tiret long (« ça donne trop
   IA »), un ou deux mots par bouton, rien de ce qui a été retiré (« Avec l'IA », l'étincelle). Ce contrôle relit les
   chaînes du produit (pas ses commentaires) et échoue sur un écart.
   - Les boutons de plus de deux mots déjà là sont listés dans CONNUS : chacun attend le mot du propriétaire (PLAN.md,
     G2) ; un nouveau fait échouer, et un bouton raccourci doit quitter la liste (elle ne peut que diminuer).
   - `node verif/textes.cjs` ; `--liste` montre les boutons longs trouvés. Sans dépendance, moins d'une seconde.
   - (09/12/2026, G5 ; le propriétaire : « je valide tout ») le budget de mouvement. L'échelle : 0,1 à 0,15 s pour un
     état, 0,2 à 0,3 s pour un élément, 0,6 s pour l'île, rien au-delà de 0,8 s. Une durée de `blue.css` s'écrit par
     une variable (`--blue-d50` à `--blue-d400`) ; celles écrites en dur ce jour-là (les boucles d'ambiance, la
     météo, quelques transitions) sont comptées dans `textes-durees.json`, qui ne peut que rétrécir : une de plus
     fait échouer, une de moins doit quitter le fichier. `--durees` montre celles trouvées. Les durées du moteur
     (`blue.js` : les ressorts, le génie) ne sont pas relues ici.
   - (09/12/2026, R3 ; le propriétaire : « je valide tout », le plan du 08/12) la phrase d'une carte tient en 25 mots, le
     détail replié dessous (`detail`). Elle est lue là où une carte s'ouvre (`carte({ texte: … })`), ses morceaux fixes
     joints à travers les « + », chaque valeur entre eux comptée pour un mot ; une phrase écrite par une condition ou
     une variable (`texte: x ? … : …`) n'est pas lue. Celles qui dépassaient ce jour-là sont dans
     `textes-cartes.json` (le fichier, et le début de la phrase) : une de plus fait échouer, une raccourcie doit en sortir.
     `--cartes` les montre, avec leur nombre de mots. */
'use strict';
const fs = require('fs'), path = require('path');
const RACINE = path.join(__dirname, '..');
const FICHIERS = ['src/blue.js', 'bureau/page.js', 'bureau/main.cjs', 'bureau/preload.cjs', 'bureau/pilote.cjs', 'bureau/garde.cjs', 'bureau/quand.js', 'bureau/reunion.js', 'bureau/vues.js',
  'bureau/recherche.js', 'bureau/windows.cjs', 'bureau/voix.cjs', 'bureau/courriel.cjs', 'bureau/agenda.cjs', 'navigateur/fond.js', 'relais.cjs', 'demo/demo.js'];

/* Les chaînes d'un fichier JavaScript : '…', "…" et les morceaux fixes de `…` ; les commentaires et les expressions
   régulières sont sautés. Une « / » ouvre une expression régulière quand ce qui précède ne peut pas finir une valeur. */
function chaines(src) {
  const out = []; let i = 0, n = src.length, ligne = 1, dernier = '';
  const avance = k => { for (let j = 0; j < k; j++) { if (src[i + j] === '\n') ligne++; } i += k; };
  const MOTS = /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|else|do|instanceof|yield|await)$/;
  const gabarit = () => {            /* après l'accent grave ouvrant */
    let t = '', l0 = ligne;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { t += src[i + 1] === 'n' ? '\n' : src[i + 1] || ''; avance(2); continue; }
      if (c === '`') { avance(1); break; }
      if (c === '$' && src[i + 1] === '{') { if (t) out.push({ t: t, ligne: l0, g: true }); t = ''; avance(2); code(true); l0 = ligne; continue; }
      t += c; avance(1);
    }
    if (t) out.push({ t: t, ligne: l0, g: true });
  };
  const code = dansGabarit => {
    let prof = 0;
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { const f = src.indexOf('*/', i + 2), j = f < 0 ? n : f + 2; avance(j - i); continue; }
      if (c === '\'' || c === '"') {
        let t = '', l0 = ligne; const debut0 = i; avance(1);
        while (i < n && src[i] !== c) { if (src[i] === '\\') { t += src[i + 1] === 'n' ? '\n' : src[i + 1] || ''; avance(2); } else { if (src[i] === '\n') break; t += src[i]; avance(1); } }
        const debut = debut0; avance(1); out.push({ t: t, ligne: l0, avant: src.slice(Math.max(0, debut - 120), debut), apres: src.slice(i, i + 70) }); dernier = 'v'; continue;
      }
      if (c === '`') { avance(1); gabarit(); dernier = 'v'; continue; }
      if (c === '/') {
        const avant = src.slice(Math.max(0, i - 12), i).replace(/\s+$/, ''), p = avant.slice(-1);
        if (!p || /[(,=:\[!&|?{};+\-*%<>~^]/.test(p) || MOTS.test(avant)) {
          avance(1); let classe = false;
          while (i < n) { const x = src[i]; if (x === '\\') { avance(2); continue; } if (x === '\n') break; if (x === '[') classe = true; else if (x === ']') classe = false; else if (x === '/' && !classe) { avance(1); break; } avance(1); }
          while (i < n && /[a-z]/.test(src[i])) avance(1);
          dernier = 'v'; continue;
        }
      }
      if (dansGabarit) { if (c === '{') prof++; else if (c === '}') { if (!prof) { avance(1); return; } prof--; } }
      avance(1);
    }
  };
  code(false);
  return out;
}

const mots = t => t.trim().split(/\s+/).filter(m => /[A-Za-zÀ-ÿ0-9]/.test(m)).length;
/* ce qui ne doit plus se lire : le tiret long, et ce que le propriétaire a retiré */
/* (09/12/2026, G3b) le lexique : après coup, le mot est « Défaire » (« Défaire · N s », « Se défait pendant 30 s ») */
const INTERDITS = [['—', 'un tiret long'], ['✨', 'une étincelle'], ['Avec l\'IA', '« Avec l\'IA »'], ['Annuler · ', '« Annuler · N s » (après coup, le mot est « Défaire »)'], ['Annulable', '« Annulable » (après coup : « se défait »)']];
/* une table de conversion des pages lues (des entités HTML), pas un texte de Blue */
const HORS = [{ f: 'bureau/main.cjs', re: /mdash|ndash|hellip/ }];
/* les boutons : le « ok » d'une carte, et un libellé suivi de ce qu'il fait (demander, faire) ; un ou deux mots */
const OK = /(?:^|[\s{,(])ok ?: ?$/, LIBELLE = /(?:^|[\s{,(])libelle ?: ?$/, GESTE = /^\s*,\s*(?:icone ?: ?'[^']*'\s*,\s*)?(?:demander|faire|envoyer) ?:/;
const bouton = s => OK.test(s.avant) || (LIBELLE.test(s.avant) && GESTE.test(s.apres || ''));
/* les boutons de plus de deux mots présents le 08/12/2026 : chacun attend le mot du propriétaire (PLAN.md, G2) */
const CONNUS = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'textes-connus.json'), 'utf8')));
/* (R3) la phrase d'une carte : 25 mots au plus ; celles qui dépassaient le 09/12/2026 attendent d'être raccourcies */
const CARTE = /carte\(\{[^;{}()]*?\btexte ?: ?$/, MOTS_CARTE = 25;
const CARTES_CONNUES = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'textes-cartes.json'), 'utf8')));
/* la phrase entière d'une carte, depuis son premier morceau : les morceaux suivants tant que « + » les joint ; une
   valeur entre deux morceaux compte pour un mot */
function phraseCarte(l, k) {
  let t = l[k].t, j = k, trous = 0;
  while (j + 1 < l.length && /^\s*\+/.test(l[j].apres || '')) {
    const nx = l[j + 1]; if (nx.g || nx.avant == null || !/\+\s*$/.test(nx.avant)) break;
    if (!/^\s*\+\s*['"]/.test(l[j].apres)) trous++;
    t += ' ' + nx.t; j++;
  }
  if (/^\s*\+\s*[\w$(]/.test(l[j].apres || '')) trous++;
  return { t: t, n: mots(t) + trous };
}

function relire(fichiers, lireFichier) {
  const ecarts = [], longs = [], vus = new Set(), cartes = [], cartesVues = new Set(); let total = 0;
  for (const f of fichiers) {
    let src; try { src = lireFichier(f); } catch (e) { continue; }
    const l = chaines(src); total += l.length;
    l.forEach((s, k) => {
      if (!s.g && s.avant != null && CARTE.test(s.avant)) { const p = phraseCarte(l, k); if (p.n > MOTS_CARTE) { const cle = f + ' | ' + s.t.slice(0, 60); cartes.push({ cle: cle, mots: p.n }); cartesVues.add(cle); if (!CARTES_CONNUES.has(cle)) ecarts.push(f + ':' + s.ligne + ' : une carte de ' + p.n + ' mots, « ' + p.t.slice(0, 80) + '… » (25 au plus ; le reste dans son détail replié)'); } }
      for (const [x, nom] of INTERDITS) if (s.t.includes(x) && !HORS.some(h => h.f === f && h.re.test(src.split('\n')[s.ligne - 1] || ''))) ecarts.push(f + ':' + s.ligne + ' : ' + nom + ' dans « ' + s.t.slice(0, 60) + ' »');
      if (!s.g && s.avant != null && bouton(s) && mots(s.t) > 2) { const cle = f + ' | ' + s.t; longs.push(cle); vus.add(cle); if (!CONNUS.has(cle)) ecarts.push(f + ':' + s.ligne + ' : un bouton de ' + mots(s.t) + ' mots, « ' + s.t + ' » (un ou deux mots ; le détail dans l\'info-bulle)'); }
    });
  }
  return { ecarts, longs, vus, total, cartes, cartesVues };
}

/* les durées écrites en dur dans une feuille de style : chaque déclaration « transition » ou « animation » qui porte un
   temps hors d'une variable, et combien de fois ; et les variables de durée, avec leur valeur */
function durees(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, ''), re = /(?:^|[;{\s])(transition|transition-duration|animation|animation-duration)\s*:\s*([^;}]+)/g, vus = {}, variables = {}; let m;
  while ((m = re.exec(src))) {
    const mots = m[2].replace(/var\([^()]*\)/g, ' ').split(/[\s,]+/).filter(x => /^(?:\d*\.)?\d+m?s$/.test(x) && parseFloat(x) !== 0); if (!mots.length) continue;
    const k = m[1] + ':' + m[2].trim().replace(/\s+/g, ' '); vus[k] = (vus[k] || 0) + 1;
  }
  const rv = /(--blue-d\d+)\s*:\s*(\d+)ms/g; while ((m = rv.exec(src))) variables[m[1]] = +m[2];
  return { vus, variables };
}

if (require.main === module) {
  let ok = 0, ko = 0; const chk = (c, t, d) => { if (c) { ok++; console.log('  ✔ ' + t); } else { ko++; console.log('  ✘ ' + t + (d ? '  → ' + JSON.stringify(d).slice(0, 1500) : '')); } };
  /* le relecteur lui-même : il voit ce qu'il doit voir, et rien dans un commentaire ou une expression régulière */
  const essai = 'const a = { ok: \'Mettre tout à la corbeille\', non: \'Annuler\' }; // un — de commentaire\n/* « Avec l\'IA » */ const r = /—[\'"]/g, b = "Fait — vraiment", c = `Avec l\'IA ${a.ok + \'✨\'} fin`;\nconst d = x / 2 / y; const e = \'après la division\';';
  const rE = (() => { const l = chaines(essai); return { textes: l.map(s => s.t), n: l.length }; })();
  const eE = relire(['essai.js'], () => essai);
  chk(rE.textes.join(' | ') === 'Mettre tout à la corbeille | Annuler | Fait — vraiment | Avec l\'IA  | ✨ |  fin | après la division'
    && eE.ecarts.length === 4 && /bouton de 5 mots/.test(eE.ecarts.join('\n')) && /tiret long/.test(eE.ecarts.join('\n')) && /étincelle/.test(eE.ecarts.join('\n')) && /Avec l'IA/.test(eE.ecarts.join('\n')),
    'le relecteur lit les chaînes et elles seules (ni les commentaires, ni les expressions régulières, ni le code d\'un gabarit), et voit un tiret long, une étincelle, « Avec l\'IA » et un bouton de cinq mots', { rE, ecarts: eE.ecarts });
  /* (R3) une carte de 30 mots, coupée par deux valeurs, est vue ; une de 12 ne l'est pas ; un « texte » hors d'une carte non plus */
  const essaiC = 'ctx.carte({ texte: \'Je range les \' + n + \' fiches du dossier « \' + d.nom + \' » dans la réserve du fond, puis je vous dis ce qui a bougé et ce qui reste à faire ensuite, pour vous.\', ok: \'Ranger\' });\nctx.carte({ titre: \'Ranger\', sous: s,\n  texte: \'Je supprime « \' + f.nom + \' » ? Il part à la corbeille.\', ok: \'Supprimer\' });\nctx.carte({ titre: t, outil: \'ranger\', texte: \'Je déplace les fiches choisies vers la réserve du fond, puis je vous dis ce qui a bougé, ce qui reste, et ce qui n\\\'a pas pu partir, pour que vous puissiez reprendre.\' });\nconst m = { texte: \'Un message qui n\\\'est pas une carte et qui parle longtemps de beaucoup de choses différentes sans jamais se taire vraiment du tout.\' };';
  const eC = relire(['essai.js'], () => essaiC);
  chk(eC.cartes.length === 2 && eC.cartes[0].mots >= 28 && eC.cartes[0].mots <= 32 && eC.cartes[1].mots > 25 && eC.ecarts.length === 2 && eC.ecarts.every(e => /une carte de \d+ mots/.test(e)),
    'le relecteur des cartes (R3) voit la phrase entière d\'une carte, à travers les « + » et ses valeurs, au-delà de 25 mots, même après son titre ; ni une carte courte, ni un texte hors d\'une carte', { cartes: eC.cartes, ecarts: eC.ecarts });
  const r = relire(FICHIERS, f => fs.readFileSync(path.join(RACINE, f), 'utf8'));
  if (process.argv.includes('--cartes')) { console.log(JSON.stringify(r.cartes.map(c => c.mots + ' · ' + c.cle), null, 1)); process.exit(0); }
  if (process.argv.includes('--liste')) { console.log(JSON.stringify([...new Set(r.longs)].sort(), null, 1)); process.exit(0); }
  chk(r.total > 5000, 'les chaînes du produit sont relues (' + r.total + ' dans ' + FICHIERS.length + ' fichiers)', { total: r.total });
  chk(r.ecarts.length === 0, 'aucun tiret long, aucune étincelle, aucun « Avec l\'IA », aucun « Annuler » dit après coup (le lexique : « Défaire »), aucun nouveau bouton de plus de deux mots, aucune nouvelle carte de plus de 25 mots dans ce que la personne lit', r.ecarts.slice(0, 12));
  const partis = [...CONNUS].filter(c => !r.vus.has(c));
  chk(partis.length === 0, 'la liste des boutons longs connus ne garde que ceux qui existent encore (elle ne peut que diminuer)', partis.slice(0, 8));
  const cartesParties = [...CARTES_CONNUES].filter(c => !r.cartesVues.has(c));
  chk(cartesParties.length === 0, 'la liste des cartes trop longues connues (R3) ne garde que celles qui dépassent encore 25 mots (elle ne peut que rétrécir)', cartesParties.slice(0, 8));
  /* ---- le budget de mouvement (G5) ---- */
  const dE = durees('.a{transition:opacity .2s}/* .z{transition:all 9s} */.b{transition:opacity var(--blue-d200),color var(--blue-d100, .1s)}.c{animation:tourne 1.2s linear infinite;animation-delay:0s}.d{transition:none}:root{--blue-d200:200ms;--blue-d900:900ms}');
  chk(JSON.stringify(dE.vus) === '{"transition:opacity .2s":1,"animation:tourne 1.2s linear infinite":1}' && dE.variables['--blue-d200'] === 200 && dE.variables['--blue-d900'] === 900,
    'le relecteur des durées voit une durée écrite en dur (une transition, une animation) et elle seule : ni une variable, ni son repli, ni un commentaire, ni « none »', dE);
  const D = durees(fs.readFileSync(path.join(RACINE, 'src/blue.css'), 'utf8'));
  if (process.argv.includes('--durees')) { console.log(JSON.stringify(Object.keys(D.vus).sort().reduce((o, k) => { o[k] = D.vus[k]; return o; }, {}), null, 1)); process.exit(0); }
  const DUREES = JSON.parse(fs.readFileSync(path.join(__dirname, 'textes-durees.json'), 'utf8'));
  const neuves = Object.keys(D.vus).filter(k => D.vus[k] > (DUREES[k] || 0)), parties = Object.keys(DUREES).filter(k => (D.vus[k] || 0) < DUREES[k]), longues = Object.keys(D.variables).filter(k => D.variables[k] > 800);
  chk(neuves.length === 0 && Object.keys(D.variables).length >= 6 && longues.length === 0,
    'le budget de mouvement : aucune nouvelle durée écrite en dur dans blue.css (une variable --blue-d…), et aucune variable de durée au-delà de 0,8 s', { neuves: neuves.slice(0, 8), longues, variables: D.variables });
  chk(parties.length === 0, 'la liste des durées en dur connues ne garde que celles qui existent encore (elle ne peut que rétrécir)', parties.slice(0, 8));
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
}
module.exports = { chaines, relire, durees };
