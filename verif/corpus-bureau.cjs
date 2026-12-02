/* Le routage de Blue sur le bureau, mesuré sur un jeu de phrases (verif/corpus-bureau.json).

   node verif/corpus-bureau.cjs [seuil]        (Playwright à la racine, Electron dans bureau/ ; sous Linux, xvfb-run -a)

   La vraie application, en essai (rien ne s'ouvre vraiment), sur des dossiers temporaires : un agenda, quelques
   fichiers, deux applications, une destination, Microsoft 365 réglé (rien ne s'y connecte sans sa carte), et aucune
   IA : rien ne peut partir. Chaque phrase est posée seule (discussion remise à neuf) ; l'événement `blue:route` dit
   qui l'a prise. Le script imprime les phrases mal routées, le taux par catégorie et le taux total, et échoue sous le
   seuil (1 par défaut : chaque phrase du jeu doit aller où elle doit ; le 14/11/2026, « préviens-moi … » partait vers
   l'IA, faute d'une règle qui lise la phrase telle que le cœur la normalise). */
const path = require('path');
const fs = require('fs');
const os = require('os');
let pw;
try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install.'); process.exit(2); } }
let electron;
try { electron = require(path.join(__dirname, '..', 'bureau', 'node_modules', 'electron')); } catch (e) { console.error('Electron est absent : cd bureau && npm install.'); process.exit(2); }
const SEUIL = +process.argv[2] || 1;
const { phrases } = require('./corpus-bureau.json');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-corpus-')), donnees = path.join(tmp, 'donnees'), docs = path.join(tmp, 'Documents');
  fs.mkdirSync(donnees); fs.mkdirSync(docs); fs.mkdirSync(path.join(docs, 'Scans')); fs.mkdirSync(path.join(docs, 'Archives'));
  /* le mot d'accueil du premier lancement est déjà passé (la vérification le provoque à la demande) */
  fs.writeFileSync(path.join(donnees, 'accueilli'), 'essai');
  fs.writeFileSync(path.join(donnees, 'navigateurs-offerts'), 'essai');
  const utc = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), d1 = Date.now() + 3 * 36e5;
  fs.writeFileSync(path.join(docs, 'agenda.ics'), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:c1', 'DTSTART:' + utc(d1), 'DTEND:' + utc(d1 + 36e5), 'SUMMARY:Comité', 'ATTENDEE:mailto:paul@exemple.fr', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
  fs.writeFileSync(path.join(docs, 'notes.md'), '# Notes\n\n- le code du portail est 4521\n- budget à revoir\n');
  fs.writeFileSync(path.join(docs, 'brouillon.txt'), 'brouillon\n');
  fs.writeFileSync(path.join(docs, 'ventes.csv'), 'Date;Client;Montant\n01/11;Martin;120\n02/11;Awa;80\n');
  fs.writeFileSync(path.join(docs, 'Scans', 'scan1.txt'), 'scan\n');
  fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify({
    destinations: [{ libelle: 'Messagerie', cible: 'https://messagerie.exemple', mots: 'messagerie courriel mail' }],
    applications: [{ nom: 'Calculatrice', mots: 'calculatrice calculette', lancer: 'calc' }, { nom: 'Word', mots: 'word', lancer: 'winword' }, { nom: 'Excel', mots: 'excel tableur', lancer: 'excel' }, { nom: 'Bloc-notes', mots: 'bloc-notes blocnotes notepad', lancer: 'notepad' }],
    microsoft: { client: '11111111-2222-4333-8444-555555555555', locataire: 'exemple.onmicrosoft.com' },
    /* un portail de tickets inventé (le 02/12/2026) */
    tickets: { nom: 'Servix24', url: 'https://aide.exemple/wm/', boutons: { Logiciel: 'Ticket Logiciel' }, categories: [{ chemin: 'Informatique > Logiciel > Messagerie', mots: 'outlook mail' }, { chemin: 'Informatique > Matériel > Imprimante', mots: 'imprimante' }, 'Informatique > Réseau > Wifi'] }
  }));
  const vides = {}; Object.keys(process.env).filter(k => /^AWS_|^ANTHROPIC_/.test(k)).forEach(k => { vides[k] = ''; });
  const app = await pw._electron.launch({ executablePath: electron, args: ['--no-sandbox', path.join(__dirname, '..', 'bureau')], env: Object.assign({}, process.env, vides, { HOME: tmp, USERPROFILE: tmp, BLUE_BUREAU_DONNEES: donnees, BLUE_BUREAU_RACINES: docs, BLUE_BUREAU_BUREAU: path.join(tmp, 'Bureau'), BLUE_BUREAU_ESSAI: '1', BLUE_PILOTE_CLE: '', BLUE_IA_CLE: '', BLUE_IA_URL: '' }) });
  const rate = [], parCat = {};
  let code = 0;
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    page.on('dialog', d => d.accept());
    await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 20000 });
    await page.evaluate(() => { sessionStorage.setItem('blue.bureau.coucou', '1'); window.blue.etats.pinned = true; window.blue.ouvrir(); document.addEventListener('blue:route', e => { window.__route = e.detail; }); });
    await page.waitForTimeout(800);
    for (const [cat, q, attendu] of phrases) {
      const obtenu = await page.evaluate(async q => {
        window.blue.nouvelle(); window.__route = null;
        window.blue.demander(q);
        const t0 = performance.now();
        while (performance.now() - t0 < 6000 && !window.__route) await new Promise(r => setTimeout(r, 25));
        const r = window.__route; return r ? (r.route === 'outil' ? 'outil:' + r.outil : r.route) : '(aucune)';
      }, q).catch(e => '(erreur : ' + String(e.message).slice(0, 80) + ')');
      const juste = obtenu === attendu;
      (parCat[cat] = parCat[cat] || [0, 0])[1]++; if (juste) parCat[cat][0]++;
      if (!juste) rate.push([cat, q, attendu, obtenu]);
      /* laisser finir ce qu'il dit, pour que la phrase suivante ne prenne pas sa place */
      await page.waitForFunction(() => !document.getElementById('blueQ').disabled && !window.blue.ile.engine.parle, null, { timeout: 8000, polling: 50 }).catch(() => {});
    }
  } catch (e) { console.error('✘ le corpus du bureau n\'a pas pu aller au bout : ' + String(e && e.message || e).slice(0, 300)); code = 1; }
  finally { await app.close().catch(() => {}); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { } }
  if (rate.length) { console.log('Mal routées :'); rate.forEach(([c, q, a, o]) => console.log('  ✘ [' + c + '] « ' + q + ' »  attendu ' + a + ', obtenu ' + o)); }
  Object.keys(parCat).forEach(c => console.log('  ' + c.padEnd(14) + parCat[c][0] + '/' + parCat[c][1]));
  const ok = phrases.length - rate.length, taux = ok / phrases.length;
  console.log('\nRoutage du bureau : ' + ok + '/' + phrases.length + ' (' + Math.round(taux * 100) + ' %), seuil ' + Math.round(SEUIL * 100) + ' %');
  process.exit(code || (taux >= SEUIL ? 0 : 1));
})();
