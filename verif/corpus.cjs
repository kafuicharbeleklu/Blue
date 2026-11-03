/* Le routage de Blue, mesuré sur un jeu de questions (verif/corpus.json).

   node verif/corpus.cjs [seuil]        (Playwright ; BLUE_NAVIGATEUR comme verif.cjs)

   Chaque question est posée à la démo, discussion remise à neuf, IA simulée et
   accord donné ; l'événement `blue:route` dit qui l'a prise (un outil, l'aide,
   le modèle, une réponse locale). Le script imprime les questions mal routées,
   le taux par catégorie et le taux total, et échoue sous le seuil (0,9 par
   défaut). Animations réduites : les réponses s'écrivent presque aussitôt. */
const path = require('path');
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
  const srv = spawn(process.execPath, ['serveur.js', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  for (let i = 0; i < 50 && await code('__blue/etat') !== 200; i++) await new Promise(r => setTimeout(r, 200));
  const browser = await pw[MOTEUR[0]].launch(MOTEUR[1] ? { channel: MOTEUR[1] } : {});
  const rate = [], parCat = {};
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
    await page.addInitScript(() => { sessionStorage.setItem('atelier.blue.coucou', '1'); localStorage.setItem('atelier.blue.ia.accord', '1'); });
    await page.route('**/__blue/etat', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"app":"Blue","ia":true}' }));
    await page.route('**/__blue/ia', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: '{"reponse":"Réponse simulée.","choix":0}' }) }));
    await page.goto(BASE + 'demo/', { waitUntil: 'load' });
    await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); document.addEventListener('blue:route', e => { window.__route = e.detail; }); });
    await page.waitForTimeout(500);
    for (const [cat, q, attendu] of questions) {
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
    }
  } finally { await browser.close(); srv.kill(); }
  const ok = questions.length - rate.length, taux = ok / questions.length;
  if (rate.length) { console.log('Mal routées :'); rate.forEach(([c, q, a, o]) => console.log('  ✘ [' + c + '] « ' + q + ' »  attendu ' + a + ', obtenu ' + o)); }
  console.log('\nPar catégorie :'); Object.entries(parCat).forEach(([c, [b, n]]) => console.log('  ' + c.padEnd(11) + b + '/' + n));
  console.log('\nRoutage : ' + ok + '/' + questions.length + ' (' + Math.round(taux * 100) + ' %), seuil ' + Math.round(SEUIL * 100) + ' %');
  process.exit(taux >= SEUIL ? 0 : 1);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
