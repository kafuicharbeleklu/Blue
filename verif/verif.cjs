/* La vérification de Blue sur la démo.

   node verif/verif.cjs        (Playwright et Google Chrome installés)

   Démarre serveur.js sur un port de passage, ouvre la démo dans Chrome sans
   fenêtre et rejoue ce que Blue doit savoir faire : sortir, répondre avec un
   outil (un chiffre) et avec l'aide (une définition), proposer une carte avant
   d'écrire, écrire, se voir agir (le halo, les lignes éclairées), se
   retrouver après un rechargement, recommencer une discussion. Avec une IA
   simulée : rien de ce qu'un outil a lu ne part avec la question suivante. */
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  try { ({ chromium } = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core')); } catch (x) { console.error('Playwright est absent : npm install (ou BLUE_PLAYWRIGHT=<chemin de playwright>).'); process.exit(2); }
}
const PORT = 8095, BASE = 'http://127.0.0.1:' + PORT + '/';
const code = u => new Promise(r => http.get(BASE + u, res => { res.resume(); r(res.statusCode); }).on('error', () => r(0)));
let ok = 0, ko = 0;
const chk = (c, lb, d) => { if (c) { ok++; console.log('  ✔ ' + lb); } else { ko++; console.log('  ✘ ' + lb + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); } };

(async () => {
  const srv = spawn(process.execPath, ['serveur.js', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  for (let i = 0; i < 50 && await code('__blue/etat') !== 200; i++) await new Promise(r => setTimeout(r, 200));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    page.on('dialog', d => d.accept());
    /* l'IA simulée : on lit ce qui part */
    const partis = [];
    await page.route('**/__blue/etat', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"app":"Blue","ia":true}' }));
    await page.route('**/__blue/ia', r => { partis.push(r.request().postData() || ''); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: '{"reponse":"Je peux vous aider à organiser cela depuis l\'inventaire.","choix":2}' }) }); });
    const dire = async q => {
      const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await page.fill('#blueQ', q); await page.press('#blueQ', 'Enter');
      await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(700);
      return page.evaluate(() => { const x = [...document.querySelectorAll('#blueIle .blue-rep')].pop(); return x ? x.innerText.replace(/\s+/g, ' ') : ''; });
    };

    console.log('═══ L\'ARRIVÉE');
    await page.goto(BASE + 'demo/', { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(BASE + 'demo/', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const arr = await page.evaluate(() => ({ ile: !!document.getElementById('blueIle'), api: typeof window.Blue.monter, version: window.Blue.version, halo: !!document.querySelector('.blue-halo') }));
    chk(arr.ile && arr.api === 'function' && arr.halo, 'Blue est monté (île, halo, Blue.monter)', arr);
    /* le coucou dure 4,6 s après 0,9 s d'attente, puis se replie 0,6 s plus tard */
    await page.waitForFunction(() => window.blue.etats.state !== 'coucou' && window.blue.etats.state !== 'hidden' || window.blue.etats.state === 'hidden' && performance.now() > 9000, null, { timeout: 12000 }).catch(() => {});
    const etat = await page.evaluate(() => window.blue.etats.state);
    chk(/petit|hidden/.test(etat), 'le coucou d\'arrivée se joue puis l\'île se replie', etat);

    console.log('═══ LA DISCUSSION');
    await page.evaluate(() => window.blue.ouvrir()); await page.waitForTimeout(600);
    const amorces = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-chips button')].map(b => b.textContent));
    chk(amorces.length === 3, 'un fil vide propose ses amorces', amorces);
    let r = await dire('Quelle est la valeur totale ?');
    chk(/12 matériels, pour 9[\s  ]?860 €/.test(r), 'un outil répond avec un chiffre lu chez l\'hôte', r);
    r = await dire('c\'est quoi la valeur ?');
    chk(/prix d'achat/.test(r), 'l\'aide de l\'hôte répond à une définition', r);
    r = await dire('Bonjour');
    chk(/Je suis Blue/.test(r), 'il salue', r);

    console.log('═══ UN GESTE, APRÈS CONFIRMATION');
    r = await dire('Déplace PC-02 et PC-03 vers le bureau');
    await page.waitForSelector('#blueIle .blue-carte [data-ok]', { timeout: 8000 }).catch(() => {});
    const carte = await page.evaluate(() => [...document.querySelectorAll('#blueIle .blue-carte input')].map(c => c.checked));
    chk(carte.length === 2 && carte.every(Boolean), 'une carte montre les deux matériels, cochés, avant d\'écrire', { r, carte });
    const avant = await page.evaluate(() => JSON.parse(localStorage.getItem('atelier.materiel') || 'null'));
    chk(!avant || avant.find(x => x.id === 'PC-02').lieu === 'Atelier', 'rien n\'est écrit avant « Confirmer »');
    /* il écrit, puis l'écran se relit : on attend le vrai rechargement */
    const rechargement = page.waitForNavigation({ waitUntil: 'load', timeout: 15000 });
    await page.click('#blueIle .blue-carte [data-ok]');
    await page.waitForTimeout(300);
    const pendant = await page.evaluate(() => ({ halo: document.querySelector('.blue-halo').classList.contains('on'), etat: document.querySelector('#blueIle .blue-etat').textContent }));
    chk(pendant.halo && /déplace/.test(pendant.etat), 'pendant qu\'il écrit, le halo tourne et l\'île dit ce qu\'il fait', pendant);
    await rechargement; await page.waitForTimeout(700);
    const apres = await page.evaluate(() => ({ l: JSON.parse(localStorage.getItem('atelier.materiel')).filter(x => /PC-0[23]/.test(x.id)).map(x => x.lieu), touche: document.querySelectorAll('.blue-touche').length, fil: [...document.querySelectorAll('#blueIle .blue-rep')].map(x => x.textContent).pop() || '' }));
    chk(apres.l.every(x => x === 'Bureau'), 'les deux matériels sont au bureau', apres.l);
    chk(apres.touche === 2, 'après le rechargement, les deux lignes touchées s\'éclairent', apres.touche);
    chk(/C'est fait/.test(apres.fil), 'l\'île revient avec « C\'est fait »', apres.fil);

    console.log('═══ RECOMMENCER');
    await page.evaluate(() => window.blue.ouvrir()); await page.waitForTimeout(500);
    const neuf = await page.evaluate(() => { const b = document.querySelector('#blueIle [data-r="neuf"]'); const vis = !b.hidden; b.click(); return { vis, reste: document.querySelectorAll('#blueIle .blue-log > *').length }; });
    chk(neuf.vis && neuf.reste === 0, '« Nouvelle discussion » efface le fil', neuf);

    console.log('═══ L\'IA NE REÇOIT RIEN DE CE QU\'UN OUTIL A LU');
    r = await dire('Combien de matériels à l\'atelier ?');
    const chiffre = (/pour ([\d\s ]+) €/.exec(r) || [])[1] || '';
    chk(partis.length === 0 && chiffre.replace(/\D/g, '').length >= 3, 'un chiffre de l\'hôte se donne sans rien envoyer', { partis: partis.length, r });
    r = await dire('aidez-moi à organiser mon travail de la semaine');
    const parti = partis[partis.length - 1] || '';
    chk(partis.length === 1 && /Destinations/.test(parti) && parti.includes('organiser'), 'une question ouverte part, avec la liste des destinations', parti.slice(0, 120));
    chk(chiffre && !parti.includes(chiffre.trim()) && !/atelier \?/i.test(parti), 'ni le chiffre ni la question qui l\'a demandé ne partent avec elle', { chiffre });
    chk(/organiser cela/.test(r), 'la réponse du modèle s\'affiche', r);
    console.log('erreurs :', errs);
    chk(!errs.length, 'aucune erreur de script', errs);
  } finally { await browser.close(); srv.kill(); }
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
