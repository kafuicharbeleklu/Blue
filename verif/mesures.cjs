/* Ce que Blue coûte, mesuré sur la démo.

   node verif/mesures.cjs [dossier]        (Playwright ; BLUE_NAVIGATEUR et BLUE_PORT comme verif.cjs, Chromium seulement)

   - caché, au repos : le temps pris au fil principal et les recalculs de style
     sur 5 s (métriques du protocole de Chrome) ;
   - ouvert, immobile : le temps de dessin de Blue par image, moyen et 95e centile ;
   - un rendu figé (même instant, même pose) de Blue ouvert, écrit en PNG dans
     [dossier] s'il est donné, pour comparer deux versions à l'œil ou au pixel.
   Les chiffres viennent d'un navigateur sans fenêtre et sans carte graphique :
   ils comptent pour comparer deux versions sur la même machine, pas en absolu. */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');
let pw;
try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install.'); process.exit(2); } }
const NAV = String(process.env.BLUE_NAVIGATEUR || 'chrome').toLowerCase();
/* le port suit BLUE_PORT, comme verif.cjs (ce port et les quatre suivants) et le corpus (le cinquième) : 8099, fixe,
   était aussi celui d'un relais de verif.cjs, et deux mesures lancées à la fois mesuraient le même serveur */
const PORT = (+process.env.BLUE_PORT || 8095) + 6, BASE = 'http://127.0.0.1:' + PORT + '/';
const code = u => new Promise(r => http.get(BASE + u, res => { res.resume(); r(res.statusCode); }).on('error', () => r(0)));
const DOSSIER = process.argv[2];

(async () => {
  const srv = spawn(process.execPath, ['serveur.js', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  for (let i = 0; i < 50 && await code('__blue/etat') !== 200; i++) await new Promise(r => setTimeout(r, 200));
  const browser = await pw.chromium.launch(NAV === 'chrome' ? { channel: 'chrome' } : NAV === 'edge' ? { channel: 'msedge' } : {});
  const out = {};
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await page.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    await page.goto(BASE + 'demo/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
    const metriques = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    const m0 = await metriques(); await page.waitForTimeout(5000); const m1 = await metriques();
    out.cache = { etat: await page.evaluate(() => window.blue.etats.state), filPrincipal_ms_par_5s: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000), recalculsStyle_par_5s: m1.RecalcStyleCount - m0.RecalcStyleCount };
    await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await page.waitForTimeout(1500);
    out.ouvert = await page.evaluate(async () => {
      const e = window.blue.ile.engine, d = e.draw.bind(e), td = [];
      e.draw = function () { const t = performance.now(); d(); td.push(performance.now() - t); };
      await new Promise(r => setTimeout(r, 3000)); e.draw = d;
      const s = [...td].sort((x, y) => x - y);
      return { images: td.length, dessin_ms_moyen: +(td.reduce((x, y) => x + y, 0) / td.length).toFixed(2), dessin_ms_p95: +s[Math.floor(s.length * .95)].toFixed(2) };
    });
    /* le rendu figé : la boucle arrêtée, l'horloge du moteur et sa pose fixées ; les yeux aussi (I11 : l'iris a son propre
       regard, posé sur celui de la tête comme quand il fixe, et sans petite saccade), et les pétales au repos (I15 : leur
       pose d'humeur). La phase de l'onde du voile et du balancement des pétales, et les sourcils (lissés, ils gardaient la
       trace de ses coups d'œil), sont posés aussi : deux rendus du même code différaient sur 0,7 % des pixels */
    const png = await page.evaluate(() => {
      const i = window.blue.ile, e = i.engine; i.frame = () => {};
      e.now = () => 3.2; e.tw = {}; e.particles = []; e.lookX = .3; e.lookY = .1; e.yaw = .2; e.pitch = .05; e.iris = { x: .2, y: .05 }; e.micro = { x: 0, y: 0 }; e.soft = { x: .2, y: -.1, vx: 0, vy: 0 }; e.petale = { a: 0, y: 0, f: 0 };
      e.phaseV = 1.7; e.entrain = 1; e.sourcil = { y: -.15, r: 0, a: 0, x: 0 }; e.paupiere = 1; e.lid = { a: 0, s: 1 };
      e.nageoires = { d: .1, g: -.1, vd: 0, vg: 0 }; e.ox = e.oy = e.tilt = e.tiltW = e.physX = e.physY = 0; e.sx = e.sy = e.es = e.open = 1; e.blush = e.tint = e.morph = e.slot = 0; e.badge = null; e.flotte = e.respire = 0; e.size = 100;
      e.c.style.width = '148px'; e.c.style.height = '140px'; e.draw();
      return e.c.toDataURL('image/png');
    });
    if (DOSSIER) { fs.mkdirSync(DOSSIER, { recursive: true }); fs.writeFileSync(path.join(DOSSIER, 'rendu.png'), Buffer.from(png.split(',')[1], 'base64')); out.rendu = path.join(DOSSIER, 'rendu.png'); }
  } finally { await browser.close(); srv.kill(); }
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
