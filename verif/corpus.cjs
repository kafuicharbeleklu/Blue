/* Le routage de Blue, mesuré sur un jeu de questions (verif/corpus.json).

   node verif/corpus.cjs [seuil]        (Playwright ; BLUE_NAVIGATEUR comme verif.cjs)

   Chaque question est posée à la démo, discussion remise à neuf, IA simulée et
   accord donné ; l'événement `blue:route` dit qui l'a prise (un outil, l'aide,
   le modèle, une réponse locale). Le script imprime les questions mal routées,
   le taux par catégorie et le taux total, et échoue sous le seuil (0,9 par
   défaut). Il lit aussi ce qui part vers le modèle : le masquage de base
   (courriel, téléphone, IBAN, carte, IP, clé) ne doit rien prendre dans une
   question du corpus, qui n'en porte aucun ; une étiquette de ces familles
   est un faux positif, et le script échoue. Animations réduites : les
   réponses s'écrivent presque aussitôt. */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const http = require('http');
let pw;
try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install.'); process.exit(2); } }
const NAV = String(process.env.BLUE_NAVIGATEUR || 'chrome').toLowerCase();
const MOTEUR = { chrome: ['chromium', 'chrome'], edge: ['chromium', 'msedge'], chromium: ['chromium'], firefox: ['firefox'], webkit: ['webkit'] }[NAV];
const PORT = (+process.env.BLUE_PORT || 8095) + 5, BASE = 'http://127.0.0.1:' + PORT + '/', SEUIL = +process.argv[2] || .9;
const { questions } = require('./corpus.json');
const code = u => new Promise(r => http.get(BASE + u, res => { res.resume(); r(res.statusCode); }).on('error', () => r(0)));

(async () => {
  /* le serveur des essais ne lit jamais les clés du poste (~/.blue) : un dossier personnel vide, ni BLUE_IA_CLE */
  const sansCles = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-sans-cles-'));
  const srv = spawn(process.execPath, ['serveur.js', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore', env: Object.assign({}, process.env, { HOME: sansCles, USERPROFILE: sansCles, BLUE_IA_CLE: '', BLUE_IA_URL: '', BLUE_IA_SERVICE: '', BLUE_IA_MODELES: '' }) });
  for (let i = 0; i < 50 && await code('__blue/etat') !== 200; i++) await new Promise(r => setTimeout(r, 200));
  const browser = await pw[MOTEUR[0]].launch(MOTEUR[1] ? { channel: MOTEUR[1] } : {});
  const rate = [], parCat = {}, faux = [], envois = [];
  let partis = 0;
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
    await page.addInitScript(() => { sessionStorage.setItem('atelier.blue.coucou', '1'); localStorage.setItem('atelier.blue.ia.accord', '1'); });
    await page.route('**/__blue/etat', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"app":"Blue","ia":true}' }));
    await page.route('**/__blue/ia', r => { envois.push(r.request().postData() || ''); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: '{"reponse":"Réponse simulée.","choix":0}' }) }); });
    await page.goto(BASE + 'demo/', { waitUntil: 'load' });
    await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); document.addEventListener('blue:route', e => { window.__route = e.detail; }); });
    await page.waitForTimeout(500);
    for (const [cat, q, attendu] of questions) {
      const n = envois.length;
      const obtenu = await page.evaluate(async q => {
        window.blue.nouvelle(); window.__route = null;
        window.blue.demander(q);
        const t0 = performance.now();
        while (performance.now() - t0 < 4000 && (!window.__route || document.getElementById('blueQ').disabled)) await new Promise(r => setTimeout(r, 20));
        const r = window.__route; return r ? (r.route === 'outil' ? 'outil:' + r.outil : r.route) : '(aucune)';
      }, q);
      const juste = obtenu === attendu;
      (parCat[cat] = parCat[cat] || [0, 0])[1]++; if (juste) parCat[cat][0]++;
      if (!juste) rate.push([cat, q, attendu, obtenu]);
      /* ce qui est parti pour elle : la demande, où seuls les codes de la démo (MATERIEL_n) sont masqués */
      if (envois.length > n) {
        partis++;
        let demande = ''; try { demande = (JSON.parse(envois[envois.length - 1]).messages[1].content.match(/<demande>([\s\S]*?)<\/demande>/) || ['', ''])[1]; } catch (e) { }
        if (/\b(?:COURRIEL|TELEPHONE|IBAN|CARTE|IP|CLE)_\d+\b/.test(demande)) faux.push([cat, q, demande]);
      }
    }
  } finally { await browser.close(); srv.kill(); }
  const ok = questions.length - rate.length, taux = ok / questions.length;
  if (rate.length) { console.log('Mal routées :'); rate.forEach(([c, q, a, o]) => console.log('  ✘ [' + c + '] « ' + q + ' »  attendu ' + a + ', obtenu ' + o)); }
  console.log('\nPar catégorie :'); Object.entries(parCat).forEach(([c, [b, n]]) => console.log('  ' + c.padEnd(14) + b + '/' + n));
  console.log('\nRoutage : ' + ok + '/' + questions.length + ' (' + Math.round(taux * 100) + ' %), seuil ' + Math.round(SEUIL * 100) + ' %');
  faux.forEach(([c, q, d]) => console.log('  ✘ [' + c + '] « ' + q + ' »  parti : « ' + d + ' »'));
  console.log('Masquage de base : ' + faux.length + ' faux positif(s) sur ' + partis + ' question(s) parties vers le modèle');
  process.exit(taux >= SEUIL && !faux.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
