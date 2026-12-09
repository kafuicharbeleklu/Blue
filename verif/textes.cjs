/* Le contrôle des textes (08/12/2026, G2 ; le propriétaire : « je valide vas y »).
   Les règles de Blue sur ce que la personne lit existaient sans rien pour les tenir : pas de tiret long (« ça donne trop
   IA »), un ou deux mots par bouton, rien de ce qui a été retiré (« Avec l'IA », l'étincelle). Ce contrôle relit les
   chaînes du produit (pas ses commentaires) et échoue sur un écart.
   - Les boutons de plus de deux mots déjà là sont listés dans CONNUS : chacun attend le mot du propriétaire (PLAN.md,
     G2) ; un nouveau fait échouer, et un bouton raccourci doit quitter la liste (elle ne peut que diminuer).
   - `node verif/textes.cjs` ; `--liste` montre les boutons longs trouvés. Sans dépendance, moins d'une seconde. */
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
        const debut = debut0; avance(1); out.push({ t: t, ligne: l0, avant: src.slice(Math.max(0, debut - 40), debut), apres: src.slice(i, i + 70) }); dernier = 'v'; continue;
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

function relire(fichiers, lireFichier) {
  const ecarts = [], longs = [], vus = new Set(); let total = 0;
  for (const f of fichiers) {
    let src; try { src = lireFichier(f); } catch (e) { continue; }
    const l = chaines(src); total += l.length;
    for (const s of l) {
      for (const [x, nom] of INTERDITS) if (s.t.includes(x) && !HORS.some(h => h.f === f && h.re.test(src.split('\n')[s.ligne - 1] || ''))) ecarts.push(f + ':' + s.ligne + ' : ' + nom + ' dans « ' + s.t.slice(0, 60) + ' »');
      if (!s.g && s.avant != null && bouton(s) && mots(s.t) > 2) { const cle = f + ' | ' + s.t; longs.push(cle); vus.add(cle); if (!CONNUS.has(cle)) ecarts.push(f + ':' + s.ligne + ' : un bouton de ' + mots(s.t) + ' mots, « ' + s.t + ' » (un ou deux mots ; le détail dans l\'info-bulle)'); }
    }
  }
  return { ecarts, longs, vus, total };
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
  const r = relire(FICHIERS, f => fs.readFileSync(path.join(RACINE, f), 'utf8'));
  if (process.argv.includes('--liste')) { console.log(JSON.stringify([...new Set(r.longs)].sort(), null, 1)); process.exit(0); }
  chk(r.total > 5000, 'les chaînes du produit sont relues (' + r.total + ' dans ' + FICHIERS.length + ' fichiers)', { total: r.total });
  chk(r.ecarts.length === 0, 'aucun tiret long, aucune étincelle, aucun « Avec l\'IA », aucun « Annuler » dit après coup (le lexique : « Défaire »), aucun nouveau bouton de plus de deux mots dans ce que la personne lit', r.ecarts.slice(0, 12));
  const partis = [...CONNUS].filter(c => !r.vus.has(c));
  chk(partis.length === 0, 'la liste des boutons longs connus ne garde que ceux qui existent encore (elle ne peut que diminuer)', partis.slice(0, 8));
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
}
module.exports = { chaines, relire };
