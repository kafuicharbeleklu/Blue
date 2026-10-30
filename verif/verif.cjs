/* La vérification de Blue sur la démo.

   node verif/verif.cjs        (Playwright et Google Chrome installés)
   BLUE_NAVIGATEUR=chromium|firefox|webkit|edge node verif/verif.cjs
                               (un autre moteur : npx playwright install <moteur>)

   Démarre serveur.js sur un port de passage, ouvre la démo dans Chrome sans
   fenêtre et rejoue ce que Blue doit savoir faire : sortir, répondre avec un
   outil (un chiffre) et avec l'aide (une définition), proposer une carte avant
   d'écrire, écrire, se voir agir (le halo, les lignes éclairées), se
   retrouver après un rechargement, recommencer une discussion. Avec une IA
   simulée : rien de ce qu'un outil a lu ne part avec la question suivante.
   Puis, sur verif/essai.html (des outils qui se conduisent mal exprès) : un
   outil qui échoue garde la question sur le poste, rien n'attend sans fin,
   « Arrêter » rend la parole, une réponse en cours ne revient pas dans une
   discussion neuve, un nombre à point n'est pas coupé. Enfin, sur la démo : un
   coucou interrompu ne laisse rien, le clavier ne trouve qu'un arrêt quand
   Blue est caché, et « réduire les animations » arrête tout le halo. Sur la
   démo en application d'une seule page (?spa) : l'écriture se fait sans
   rechargement, Blue se démonte sans rien laisser et se remonte. Le relais,
   enfin, face à un faux service d'IA : un modèle en panne laisse place au
   suivant, les origines permises reçoivent CORS et les autres un refus, une
   demande trop longue reçoit 413, une page qui part interrompt l'appel. */
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');
let pw;
try { pw = require('playwright'); } catch (e) {
  try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install (ou BLUE_PLAYWRIGHT=<chemin de playwright>).'); process.exit(2); }
}
/* le navigateur : Chrome installé par défaut, ou un moteur de Playwright */
const NAV = String(process.env.BLUE_NAVIGATEUR || 'chrome').toLowerCase();
const MOTEUR = { chrome: ['chromium', 'chrome'], edge: ['chromium', 'msedge'], chromium: ['chromium'], firefox: ['firefox'], webkit: ['webkit'] }[NAV];
if (!MOTEUR) { console.error('BLUE_NAVIGATEUR inconnu : ' + NAV + ' (chrome, edge, chromium, firefox, webkit)'); process.exit(2); }
const PORT = 8095, BASE = 'http://127.0.0.1:' + PORT + '/';
const code = u => new Promise(r => http.get(BASE + u, res => { res.resume(); r(res.statusCode); }).on('error', () => r(0)));
let ok = 0, ko = 0;
const chk = (c, lb, d) => { if (c) { ok++; console.log('  ✔ ' + lb); } else { ko++; console.log('  ✘ ' + lb + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); } };

(async () => {
  const srv = spawn(process.execPath, ['serveur.js', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  for (let i = 0; i < 50 && await code('__blue/etat') !== 200; i++) await new Promise(r => setTimeout(r, 200));
  const browser = await pw[MOTEUR[0]].launch(MOTEUR[1] ? { channel: MOTEUR[1], headless: true } : { headless: true });
  console.log('navigateur : ' + NAV + ' ' + browser.version());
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
    r = await dire('Dans quel cas Blue montre la liste avant d\'agir, et est-ce que je peux l\'éviter pour gagner du temps sur mes journées chargées ?');
    const avecAide = (() => { try { return JSON.parse(partis[partis.length - 1]).messages[1].content; } catch (e) { return ''; } })();
    chk(partis.length === 2 && /<aide>[\s\S]*Comment déplacer un matériel/.test(avecAide) && /<demande>[\s\S]*<\/demande>/.test(avecAide), 'le modèle reçoit les extraits de l\'aide qui ressemblent à la question, balisés', avecAide.slice(0, 300));
    chk((avecAide.match(/gagner du temps/g) || []).length === 1, 'la question en cours ne part qu\'une fois (pas aussi dans les échanges)', (avecAide.match(/gagner du temps/g) || []).length);

    console.log('═══ UN OUTIL QUI ÉCHOUE NE FAIT RIEN PARTIR, RIEN N\'ATTEND SANS FIN');
    const essai = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    essai.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    essai.on('dialog', d => d.accept());
    /* un défaut doit donner un ✘, pas une vérification qui attend sans fin */
    essai.setDefaultTimeout(8000);
    const envois = []; let retard = 0, reponseIA = 'Je ne sais pas.';
    await essai.route('**/__blue/etat', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"app":"Blue","ia":true}' }));
    await essai.route('**/__blue/ia', async r => {
      envois.push(r.request().postData() || '');
      if (retard) await new Promise(x => setTimeout(x, retard));
      try { await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: JSON.stringify({ reponse: reponseIA, choix: 0 }) }) }); } catch (e) { /* la page a interrompu l'appel */ }
    });
    await essai.goto(BASE + 'verif/essai.html', { waitUntil: 'load' });
    await essai.evaluate(() => window.blue.ouvrir()); await essai.waitForTimeout(500);
    const poser = async q => {
      const n = await essai.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      try { await essai.fill('#blueQ', q); await essai.press('#blueQ', 'Enter'); } catch (e) { return { rep: '(champ bloqué)', libre: false }; }
      await essai.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 12000 }).catch(() => {});
      await essai.waitForTimeout(400);
      return essai.evaluate(() => ({ rep: ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '', libre: !document.getElementById('blueQ').disabled }));
    };
    let x = await poser('Quel est le salaire de Madame KOFFI ?');
    chk(envois.length === 0 && /rien n'est parti/.test(x.rep) && x.libre, 'un outil qui marque la question privée puis échoue : elle ne part pas, Blue le dit', { envois: envois.length, x });
    x = await poser('Un secret à garder');
    chk(envois.length === 0 && x.libre, 'une question marquée privée par un outil qui laisse la main ne part pas', { envois: envois.length, x });
    x = await poser('Ceci bloque tout');
    chk(envois.length === 0 && /trop de temps/.test(x.rep) && x.libre, 'un outil qui ne répond jamais : passé son délai, Blue rend la parole', x);
    retard = 3000;
    x = await poser('Aidez-moi à organiser la semaine');
    retard = 0;
    chk(envois.length === 1 && /tarde trop/.test(x.rep) && x.libre, 'un modèle trop lent : passé son délai, Blue rend la parole', { envois: envois.length, x });
    await essai.fill('#blueQ', 'Réponds lent').then(() => essai.press('#blueQ', 'Enter')).catch(() => {});
    await essai.waitForSelector('#blueIle .blue-send.arret', { timeout: 3000 }).catch(() => {});
    await essai.click('#blueIle .blue-send.arret').catch(() => {});
    await essai.waitForTimeout(2000);
    x = await essai.evaluate(() => ({ fil: [...document.querySelectorAll('#blueIle .blue-rep')].map(r => r.textContent), libre: !document.getElementById('blueQ').disabled, bouton: document.querySelector('#blueIle .blue-send').getAttribute('aria-label') }));
    chk(/j'arrête/.test(x.fil[x.fil.length - 1] || '') && !x.fil.some(t => /trop tard/.test(t)) && x.libre && x.bouton === 'Envoyer', '« Arrêter » rend la parole, et la réponse tardive de l\'outil ne s\'écrit pas', x);

    reponseIA = Array.from({ length: 40 }, () => 'une réponse longue').join(' ') + '.';
    await essai.fill('#blueQ', 'Expliquez-moi encore autre chose').then(() => essai.press('#blueQ', 'Enter')).catch(() => {});
    await essai.waitForFunction(() => /réponse longue/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    await essai.click('#blueIle [data-r="neuf"]').catch(() => {});
    await essai.waitForTimeout(2500);
    const neuve = await essai.evaluate(() => ({ fil: document.querySelectorAll('#blueIle .blue-log > *').length, garde: (JSON.parse(sessionStorage.getItem('essai.blue.ile') || '{}').log || []).length, libre: !document.getElementById('blueQ').disabled }));
    await essai.reload({ waitUntil: 'load' }); await essai.waitForTimeout(800);
    neuve.apresRechargement = await essai.evaluate(() => document.querySelectorAll('#blueIle .blue-log > *').length);
    chk(neuve.fil === 0 && neuve.garde === 0 && neuve.apresRechargement === 0 && neuve.libre, '« Nouvelle discussion » pendant une réponse : elle ne revient pas, même après rechargement', neuve);
    await essai.evaluate(() => window.blue.ouvrir()); await essai.waitForTimeout(500);
    reponseIA = 'Le parc vaut environ 1.500 euros. Ouvrez l\'aide pour le détail.';
    x = await poser('Que vaut le parc ?');
    chk(x.rep === 'Ouvrez l\'aide pour le détail.', 'un nombre à point (« 1.500 ») retire toute sa phrase, sans en laisser un morceau', x.rep);

    console.log('═══ LE COUCOU, LE CLAVIER, LE MOUVEMENT RÉDUIT');
    const coucou = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    coucou.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    coucou.setDefaultTimeout(8000);
    await coucou.goto(BASE + 'demo/', { waitUntil: 'load' });
    await coucou.waitForTimeout(900 + 3000);
    const pendantCoucou = await coucou.evaluate(() => window.blue.etats.state);
    await coucou.keyboard.press('Escape'); await coucou.waitForTimeout(4000);
    const apresCoucou = await coucou.evaluate(() => { const e = window.blue.ile.engine; return { etat: window.blue.etats.state, badge: e.badge, teinte: e.tintT, oy: +e.oy.toFixed(3) }; });
    chk(pendantCoucou === 'coucou' && apresCoucou.badge === null && apresCoucou.teinte === 0 && Math.abs(apresCoucou.oy) < .05, 'un coucou interrompu ne laisse ni les trois points, ni la teinte, ni Blue décalé', { pendantCoucou, apresCoucou });
    await coucou.evaluate(() => sessionStorage.clear()); await coucou.evaluate(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    await coucou.reload({ waitUntil: 'load' }); await coucou.waitForTimeout(1200);
    const arrets = new Set(); let surBouton = null;
    for (let i = 0; i < 12; i++) {
      await coucou.keyboard.press('Tab');
      const a = await coucou.evaluate(() => { const a = document.activeElement; return a && a.closest('#blueIle') ? (a.dataset.r || a.id || a.className) : null; });
      if (a) arrets.add(a);
      if (a === 'compactO' && !surBouton) surBouton = await coucou.evaluate(() => window.blue.etats.state);
    }
    chk(arrets.size === 1 && arrets.has('compactO') && surBouton === 'petit', 'caché, Blue n\'est qu\'un arrêt de tabulation, qui fait sortir la miniature', { arrets: [...arrets], surBouton });
    for (let i = 0; i < 8 && await coucou.evaluate(() => document.activeElement.dataset.r !== 'compactO'); i++) await coucou.keyboard.press('Tab');
    const depuis = await coucou.evaluate(() => document.activeElement.dataset.r || null);
    await coucou.keyboard.press('Enter'); await coucou.waitForTimeout(600);
    const ouvert = await coucou.evaluate(() => ({ etat: window.blue.etats.state, focus: !!document.activeElement.closest('#blueIle .blue-v.on') }));
    ouvert.depuis = depuis;
    chk(depuis === 'compactO' && ouvert.etat === 'home' && ouvert.focus, 'Entrée sur ce bouton ouvre l\'île et pose le focus sur son premier geste', ouvert);
    const calme = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
    await calme.goto(BASE + 'demo/', { waitUntil: 'load' });
    const halo = await calme.evaluate(async () => { window.blue.agir('essai'); await new Promise(r => setTimeout(r, 100)); const h = document.querySelector('.blue-halo'); const a = [h.classList.contains('on'), getComputedStyle(h, '::before').animationName, getComputedStyle(h, '::after').animationName]; window.blue.agir(''); return a; });
    chk(halo[0] === true && halo[1] === 'none' && halo[2] === 'none', 'sous « réduire les animations », aucune couche du halo allumé ne tourne', halo);

    console.log('═══ LA SOBRIÉTÉ');
    const sobre = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    sobre.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await sobre.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    await sobre.goto(BASE + 'demo/', { waitUntil: 'load' }); await sobre.mouse.move(700, 600); await sobre.waitForTimeout(1500);
    const compter = () => sobre.evaluate(async () => { const e = window.blue.ile.engine, u = e.update.bind(e); let n = 0; e.update = dt => { n++; u(dt); }; await new Promise(r => setTimeout(r, 1000)); e.update = u; return n; });
    const auRepos = await sobre.evaluate(() => { const st = el => [getComputedStyle(el, '::before').animationName, getComputedStyle(el, '::after').animationName]; return { etat: window.blue.etats.state, halo: st(document.querySelector('.blue-halo')), cadre: getComputedStyle(document.querySelector('#blueIle .blue-frame rect')).animationName }; });
    auRepos.images = await compter();
    chk(auRepos.etat === 'hidden' && auRepos.images === 0, 'caché et immobile, Blue ne calcule plus aucune image', auRepos);
    chk(auRepos.halo.every(a => a === 'none') && auRepos.cadre === 'none', 'le halo éteint et le cadre du dépôt caché ne s\'animent pas', auRepos);
    const vw = await sobre.evaluate(() => innerWidth);
    await sobre.mouse.move(vw / 2 + 110, 40, { steps: 4 });
    const reveil = await compter();
    await sobre.mouse.move(vw / 2 + 110, 4, { steps: 3 }); await sobre.waitForTimeout(400);
    chk(reveil > 10 && await sobre.evaluate(() => window.blue.etats.state) === 'petit', 'le curseur qui approche le réveille, et la miniature sort', { reveil, etat: await sobre.evaluate(() => window.blue.etats.state) });

    console.log('═══ L\'IA PROPOSE UN OUTIL, SUR UNE DEMANDE MASQUÉE');
    const prop = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    prop.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    prop.setDefaultTimeout(8000);
    await prop.addInitScript(() => { sessionStorage.setItem('atelier.blue.coucou', '1'); localStorage.setItem('atelier.blue.ia.accord', '1'); });
    const envoisP = []; let reponseP = {};
    await prop.route('**/__blue/etat', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"app":"Blue","ia":true}' }));
    await prop.route('**/__blue/ia', r => { envoisP.push(r.request().postData() || ''); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, texte: JSON.stringify(reponseP) }) }); });
    await prop.goto(BASE + 'demo/', { waitUntil: 'load' });
    await prop.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); document.addEventListener('blue:route', e => { window.__routes = (window.__routes || []).concat(e.detail.route); }); });
    await prop.waitForTimeout(500);
    const proposer = async (q, rep) => {
      reponseP = rep; await prop.evaluate(() => { window.blue.nouvelle(); window.__routes = []; });
      await prop.fill('#blueQ', q); await prop.press('#blueQ', 'Enter');
      await prop.waitForFunction(() => !document.getElementById('blueQ').disabled && document.querySelectorAll('#blueIle .blue-rep').length > 0).catch(() => {});
      await prop.waitForTimeout(900);
      return prop.evaluate(() => ({ carte: [...document.querySelectorAll('#blueIle .blue-carte .blue-coche b')].map(x => x.textContent), texte: ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '', routes: window.__routes }));
    };
    const Q = 'Que faire de PC-02 qui encombre l\'atelier ?', bon = { reponse: 'Je propose de le ranger à la réserve.', choix: 0, outil: { nom: 'deplacer', arguments: { materiels: ['MATERIEL_1'], lieu: 'Réserve' } } };
    let p1 = await proposer(Q, bon);
    const envoye = envoisP[envoisP.length - 1] || '';
    /* l'aide de l'hôte (sa documentation) peut citer un code en exemple ; la demande et les échanges, jamais */
    const partie = (s, b) => ((() => { try { return JSON.parse(s).messages[1].content; } catch (e) { return ''; } })().match(new RegExp('<' + b + '>([\\s\\S]*?)</' + b + '>')) || ['', ''])[1];
    chk(envoisP.length === 1 && /MATERIEL_1/.test(partie(envoye, 'demande')) && !/pc-02/i.test(partie(envoye, 'demande') + partie(envoye, 'echanges')) && /<outils>/.test(envoye), 'la demande part masquée (MATERIEL_1, jamais « PC-02 »), avec la liste des outils', { n: envoisP.length, demande: partie(envoye, 'demande') });
    const ecritAvant = await prop.evaluate(() => (JSON.parse(localStorage.getItem('atelier.materiel') || '[]').find(x => x.id === 'PC-02') || {}).lieu || 'Atelier');
    chk(p1.carte.join() === 'PC-02' && /Réserve/.test(p1.texte) && p1.routes.includes('ia-outil') && ecritAvant === 'Atelier', 'une proposition valide ouvre la carte de l\'outil, avec le vrai code, et rien n\'est écrit', { p1, ecritAvant });
    const refus = [];
    for (const [lb, o] of [['un lieu hors de la liste', { nom: 'deplacer', arguments: { materiels: ['MATERIEL_1'], lieu: 'Grenier' } }], ['une étiquette absente de la demande', { nom: 'deplacer', arguments: { materiels: ['MATERIEL_9'], lieu: 'Bureau' } }], ['un outil inconnu', { nom: 'supprimer', arguments: { materiels: ['MATERIEL_1'] } }], ['un code en clair', { nom: 'deplacer', arguments: { materiels: ['PC-03'], lieu: 'Bureau' } }]]) {
      const x = await proposer(Q, { reponse: 'Voici ce que je propose pour MATERIEL_1.', choix: 0, outil: o });
      refus.push([lb, x.carte.length === 0 && !x.routes.includes('ia-outil'), x.texte]);
    }
    chk(refus.every(x => x[1]), 'une proposition hors de la liste fermée est refusée : lieu, étiquette, outil, code en clair', refus);
    chk(refus.some(x => /PC-02/.test(x[2])), 'dans le texte du modèle, l\'étiquette redevient le vrai code, sur le poste', refus.map(x => x[2]));

    console.log('═══ PLUS VIVANT : L\'EXPRESSION SUIT L\'ISSUE, LE REGARD SUIT L\'ATTENTION');
    const vif = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    vif.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    vif.setDefaultTimeout(8000);
    await vif.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    const expression = async (pg, q, motif) => {
      await pg.fill('#blueQ', q); await pg.press('#blueQ', 'Enter');
      await pg.waitForFunction(m => new RegExp(m).test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '') && !document.getElementById('blueQ').disabled, motif).catch(() => {});
      return pg.evaluate(() => { const e = window.blue.ile.engine, t = e.now(); return { badge: e.badge, secoue: e.tristeUntil > t, content: e.happyUntil > t, etonne: e.curieuxUntil > t, rit: e.rireUntil > t, clin: e.clinUntil > t, annonce: (document.querySelector('#blueIle [data-r="dire"]') || {}).textContent || '' }; });
    };
    await vif.goto(BASE + 'verif/essai.html', { waitUntil: 'load' }); await vif.evaluate(() => window.blue.ouvrir()); await vif.waitForTimeout(500);
    let ex = await expression(vif, 'Quel est le salaire de Madame KOFFI ?', 'rien n\'est parti');
    chk(ex.badge === 'bang' && ex.secoue && !ex.content, 'après un échec, il secoue la tête, triste, et montre « ! », sans sourire', ex);
    /* triste et fâché se lisent (B1) : la paupière coupe l'œil en biais, du bon côté, les sourcils penchent, la bouche tombe ;
       le moteur avance image par image, la mesure ne dépend pas de la vitesse du navigateur */
    const humeurs = await vif.evaluate(() => {
      const e = window.blue.ile.engine, lire = h => { e.tristeUntil = 0; e.facheUntil = 0; e.happyUntil = 0; e.grinUntil = 0; e[h] = e.now() + 30; for (let n = 0; n < 120; n++) e.update(1 / 60);
        const l = e.lid || {}, s = e.sourcil; return { lid: +(l.a || 0).toFixed(2), cote: l.s, sourcil: +s.r.toFixed(2), nez: +(s.x || 0).toFixed(1), bouche: +e.bouche.c.toFixed(2) }; };
      const r = { triste: lire('tristeUntil'), fache: lire('facheUntil') }; e.tristeUntil = 0; e.facheUntil = 0; return r;
    });
    chk(humeurs.triste.lid > .3 && humeurs.triste.cote === 1 && humeurs.triste.sourcil < -.4 && humeurs.triste.bouche < -1 && humeurs.fache.lid > .3 && humeurs.fache.cote === -1 && humeurs.fache.sourcil > .45 && humeurs.fache.nez > 5, 'triste : paupières tombantes vers la tempe, bouche en arc ; fâché : paupières baissées vers le nez, sourcils froncés', humeurs);
    await vif.goto(BASE + 'demo/', { waitUntil: 'load' }); await vif.evaluate(() => window.blue.ouvrir()); await vif.waitForTimeout(500);
    await vif.evaluate(() => { window.__annonces = 0; const z = document.querySelector('#blueIle [data-r="dire"]'); if (z) new MutationObserver(m => { window.__annonces += m.length; }).observe(z, { childList: true, characterData: true, subtree: true }); });
    ex = await expression(vif, 'Quelle est la valeur totale ?', 'matériels, pour');
    const annonces = await vif.evaluate(() => ({ n: window.__annonces, fil: document.querySelector('#blueIle [data-r="log"]').getAttribute('aria-live') }));
    chk(ex.content && !ex.badge, 'après une réponse réussie, il est content', ex);
    chk(annonces.n === 1 && /matériels, pour/.test(ex.annonce) && annonces.fil === null, 'la réponse est annoncée une fois, entière, aux lecteurs d\'écran ; le fil qui s\'écrit ne l\'est pas', { annonces, annonce: ex.annonce });
    ex = await expression(vif, 'Déplace PC-02', 'Vers quel lieu');
    chk(ex.badge === 'q' && ex.etonne, 'quand il pose une question, il est curieux et montre « ? »', ex);
    ex = await expression(vif, 'Merci !', 'Avec plaisir');
    chk(ex.rit, 'un merci le fait rire', ex);
    ex = await expression(vif, 'Bonjour', 'Je suis Blue');
    const clin = await vif.waitForFunction(() => window.blue.ile.engine.clinUntil > window.blue.ile.engine.now(), null, { timeout: 1500 }).then(() => true, () => false);
    chk(ex.content && !clin, 'un bonjour : il sourit, sans clin d\'œil', { ex, clin });
    /* la bouche ne bouge pas pendant qu'il écrit (le propriétaire, 18/10/2026) */
    await vif.evaluate(() => window.blue.dire('Une réponse assez longue pour que je regarde sa bouche pendant qu\'elle s\'écrit mot à mot.'));
    const bouche = await vif.evaluate(async () => { let m = 0; for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 60)); m = Math.max(m, window.blue.ile.engine.bouche.o); } return +m.toFixed(3); });
    chk(bouche < .02, 'pendant qu\'il écrit sa réponse, sa bouche ne bouge pas', bouche);
    await vif.waitForTimeout(1500);
    /* il emmène la personne avec le halo de traitement, sans quitter l'île (le propriétaire, 18/10/2026) */
    await vif.evaluate(() => window.blue.dire('Je vous emmène à l\'aide.', [['Aide', '#aide']])); await vif.waitForTimeout(2200);
    await vif.click('#blueIle .blue-rep:last-child .blue-go').catch(() => {}); await vif.waitForTimeout(150);
    const nav = await vif.evaluate(() => ({ hash: location.hash, halo: document.querySelector('.blue-halo').classList.contains('on'), vol: document.querySelectorAll('.blue-vol').length, visible: document.querySelector('#blueIle canvas') && getComputedStyle(document.querySelector('#blueIle canvas')).opacity }));
    chk(nav.hash === '#aide' && nav.halo && nav.vol === 0 && nav.visible === '1', 'il emmène vers un écran avec le halo de traitement, sans sortir de l\'île', nav);
    await vif.waitForTimeout(1300);
    /* au clic, ni plus grand ni déformé, même à coups répétés */
    const clic = await vif.evaluate(async () => { const e = window.blue.ile.engine, i = window.blue.ile; let d = 0, t = 0; const b0 = i.bs.target; for (let n = 0; n < 4; n++) { i.slap(); for (let k = 0; k < 6; k++) { await new Promise(r => setTimeout(r, 40)); d = Math.max(d, Math.abs(e.sx - 1), Math.abs(e.sy - 1)); t = Math.max(t, Math.abs(i.bs.value - b0)); } } return { deforme: +d.toFixed(3), taille: +t.toFixed(2), sourit: e.grinUntil > e.now() }; });
    chk(clic.deforme < .02 && clic.taille < .5, 'une tape, puis quatre : il sourit, sans grandir ni se déformer', clic);
    await vif.waitForTimeout(3600);
    /* un fichier déposé : il le mange, et mâche pendant qu'il le garde */
    await vif.evaluate(() => window.blue.ile.swallow(new File(['a;b'], 'essai.csv'), 700, 500)); await vif.waitForTimeout(150);
    const miette = await vif.evaluate(() => document.querySelectorAll('.blue-miette').length);
    /* on attend qu'il garde le fichier, puis on fait avancer son moteur image par image (1,5 s à 60 images par seconde) :
       la mesure ne dépend plus de la vitesse du navigateur (WebKit, en CI, en dessine peu) */
    /* « il mange » est relevé quand l'attente le voit : sous WebKit, le traitement pouvait être fini à la mesure suivante */
    const aMange = await vif.waitForFunction(() => window.blue.ile.engine.mange, null, { timeout: 5000 }).then(() => true, () => false);
    const mange = await vif.evaluate(m => {
      const e = window.blue.ile.engine, i = window.blue.ile; let o = 0, j = 0;
      for (let n = 0; n < 90; n++) { e.mange = true; e.update(1 / 60); if (n >= 60) o = Math.max(o, e.bouche.o); if (e.joues) j = Math.max(j, e.joues.g, e.joues.d); }
      return { mange: m, bouche: +o.toFixed(2), joues: +j.toFixed(2), taille: Math.round(i.bs.target) };
    }, aMange);
    chk(miette === 1 && mange.mange && mange.bouche < .15 && mange.joues > .4 && mange.taille >= 80, 'un fichier déposé vole jusque dans sa bouche, puis il mâche la bouche pleine, les joues gonflées, à sa taille', { miette, mange });
    /* écarté pendant qu'il le garde encore, le fichier ne revient pas : la fin du traitement ne ramène pas « choisir » */
    await vif.evaluate(() => { window.blue.ile.discardDrop(); window.blue.ouvrir(); }); await vif.waitForTimeout(2500);
    const ecarte = await vif.evaluate(() => ({ vue: window.blue.ile.view, fichier: !!window.blue.ile.file }));
    chk(ecarte.vue !== 'choose' && !ecarte.fichier, 'un fichier écarté pendant qu\'il le garde ne revient pas quand le traitement finit', ecarte);
    await vif.waitForFunction(() => { const q = document.getElementById('blueQ'); return q && !q.disabled && q.offsetParent && !['upload', 'uploading', 'choose'].includes(window.blue.ile.view); }, null, { timeout: 5000 }).catch(() => {});
    /* le curseur en haut à gauche : s'il le suivait, il regarderait en haut à gauche */
    await vif.click('#blueQ').catch(() => {}); await vif.mouse.move(40, 20, { steps: 3 });
    await vif.keyboard.type('quelle est la valeur', { delay: 60 });
    const tape = await vif.evaluate(() => ({ x: +window.blue.ile.engine.lookX.toFixed(2), y: +window.blue.ile.engine.lookY.toFixed(2), focus: document.activeElement && document.activeElement.id, vue: window.blue.ile.view }));
    chk(tape.x > .2 && tape.y < -.15, 'pendant qu\'on tape, il regarde le champ (en bas à droite), pas le curseur', tape);
    await vif.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent('mouseleave'))); await vif.waitForTimeout(2000);
    const dehors = await vif.evaluate(() => ({ yaw: +window.blue.ile.engine.yaw.toFixed(2), pitch: +window.blue.ile.engine.pitch.toFixed(2) }));
    chk(Math.abs(dehors.yaw) < .3 && Math.abs(dehors.pitch) < .3, 'le curseur sorti de la fenêtre, il regarde devant lui au lieu de fixer un coin', dehors);

    console.log('═══ LE REPAS (D1)');
    const repas = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); repas.setDefaultTimeout(8000);
    repas.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await repas.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    await repas.goto(BASE + 'demo/', { waitUntil: 'load' }); await repas.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await repas.waitForTimeout(800);
    /* l'anticipation : la bouche s'ouvre plus grand quand le fichier traîné approche, et la langue bouge */
    const faim = await repas.evaluate(async () => {
      const i = window.blue.ile, e = i.engine, pause = ms => new Promise(r => setTimeout(r, ms)), m = () => i.bouche();
      i.fileDragEnter(); i.onCursor(m().x + 700, m().y + 600); await pause(900); const loin = e.bouche.o;
      i.onCursor(m().x + 40, m().y + 30); await pause(900); const pres = e.bouche.o, dents = e.bouche.d;
      i.onCursor(m().x - 300, m().y + 60); await pause(700); const penche = e.penche ? e.penche.x : 0;
      i.fileDragLeave(); return { loin: +loin.toFixed(2), pres: +pres.toFixed(2), dents: +(dents || 0).toFixed(2), penche: +penche.toFixed(2) };
    });
    chk(faim.pres > faim.loin + .25 && faim.pres > 1.2 && faim.dents > .5 && faim.penche < -.2, 'quand on traîne un fichier, sa bouche s\'ouvre plus grand à mesure qu\'il approche, les dents de devant paraissent, et il se penche vers lui', faim);
    /* la bouchée et la gorgée : des miettes s'échappent, puis une bosse descend ; un gros fichier, une plus grosse bouchée */
    const bouchee = await repas.evaluate(async () => {
      const i = window.blue.ile, e = i.engine, pause = ms => new Promise(r => setTimeout(r, ms)); i.garder = () => {};
      i.fileDragEnter(); i.swallow(new File(['a;b'], 'petit.csv'), 700, 500); const petite = e.bouchee;
      let miettes = 0, gorgee = false; const t0 = performance.now();
      while (performance.now() - t0 < 1600) { miettes = Math.max(miettes, e.particles.filter(p => p.k === 'miette').length); gorgee = gorgee || e.gorgeeT0 != null; await pause(30); }
      i.discardDrop(); if (e.particles) e.particles.length = 0; i.swallow(new File([new Uint8Array(600000)], 'gros.csv'), 700, 500); const grosse = e.bouchee; i.discardDrop();
      return { miettes, gorgee, petite: +(petite || 0).toFixed(2), grosse: +(grosse || 0).toFixed(2) };
    });
    chk(bouchee.miettes >= 4 && bouchee.gorgee && bouchee.grosse > bouchee.petite + .3, 'la bouche claque sur la page (miettes), une bosse descend quand il avale, et un gros fichier est une plus grosse bouchée', bouchee);
    /* la fin du repas : il se lèche les babines (le moteur avance image par image) */
    const babines = await repas.evaluate(() => {
      /* une horloge simulée (performance.now) : le moteur avance de 1/60 s à chaque image, quelle que soit la vitesse du navigateur */
      const e = window.blue.ile.engine, vrai = performance.now; let h = vrai.call(performance); performance.now = () => h;
      e.lecheT0 = null; e.mangeait = false; e.mange = false; e.machait = true; e.chewUntil = 0;
      let o = 0, lx = 0; try { for (let n = 0; n < 50; n++) { h += 1000 / 60; e.mange = false; e.update(1 / 60); o = Math.max(o, e.bouche.o); lx = Math.max(lx, Math.abs(e.bouche.lx || 0)); } } finally { performance.now = vrai; }
      return { leche: e.lecheT0 != null, o: +o.toFixed(2), langue: +lx.toFixed(1) };
    });
    chk(babines.leche && babines.o > .4 && babines.langue > 5, 'la mastication finie, il se lèche les babines', babines);
    /* un fichier refusé rebondit sur sa bouche fermée, et il secoue la tête */
    const refuse = await repas.evaluate(async () => {
      const i = window.blue.ile, e = i.engine, m = i.bouche(), dt = new DataTransfer(); dt.items.add(new File(['x'], 'note.txt'));
      i.fileDragEnter(); document.getElementById('blueIle').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, clientX: m.x + 20, clientY: m.y + 60, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 120));
      return { rebond: document.querySelectorAll('.blue-miette.recrache').length, refus: (e.refusUntil || 0) > e.now(), bouche: +(e.bouche.o || 0).toFixed(2) };
    });
    chk(refuse.rebond === 1 && refuse.refus, 'un fichier refusé rebondit sur sa bouche fermée, et il secoue la tête', refuse);
    await repas.context().close();

    console.log('═══ PLUS VIVANT (D2)');
    const vit = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 })).newPage(); vit.setDefaultTimeout(8000);
    vit.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await vit.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    await vit.goto(BASE + 'demo/', { waitUntil: 'load' }); await vit.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await vit.waitForTimeout(800);
    /* les yeux fermés sont droits : sur le canevas de Blue endormi, les deux arcs blancs ont leurs bouts à la même hauteur */
    const arcs = await vit.evaluate(async () => {
      const e = window.blue.ile.engine; e.lookX = 0; e.lookY = 0; e.state = 'sleeping'; await new Promise(r => setTimeout(r, 900));
      const c = document.querySelector('#blueIle .blue-bot'), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, blanc = new Uint8Array(W * H);
      for (let y = Math.floor(H * .25); y < H * .75; y++) for (let x = Math.floor(W * .2); x < W * .8; x++) { const o = (y * W + x) * 4; if (d[o] > 242 && d[o + 1] > 242 && d[o + 2] > 242 && d[o + 3] > 200) blanc[y * W + x] = 1; }
      const vus = new Uint8Array(W * H), taches = [];
      for (let i = 0; i < W * H; i++) { if (!blanc[i] || vus[i]) continue; const pile = [i], pts = []; vus[i] = 1; while (pile.length) { const j = pile.pop(), x = j % W, y = (j - x) / W; pts.push([x, y]); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = (y + dy) * W + x + dx; if (q >= 0 && q < W * H && blanc[q] && !vus[q]) { vus[q] = 1; pile.push(q); } } } if (pts.length > 15) taches.push(pts); }
      const arcs = taches.map(pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const bout = x => { const l = pts.filter(p => Math.abs(p[0] - x) <= 1).map(p => p[1]); return l.reduce((a, b) => a + b, 0) / l.length; }; return { l: x1 - x0, h: y1 - y0, cy: (y0 + y1) / 2, pente: Math.abs(bout(x0) - bout(x1)) / Math.max(1, x1 - x0), epais: pts.length / Math.max(1, x1 - x0) / Math.max(1, x1 - x0) }; }).filter(a => a.l > a.h * 1.8).sort((a, b) => a.cy - b.cy).slice(0, 2);
      e.state = 'idle'; return arcs.map(a => ({ pente: +a.pente.toFixed(3), epais: +a.epais.toFixed(3) }));
    });
    chk(arcs.length === 2 && arcs.every(a => a.pente < .1 && a.epais < .1), 'les yeux fermés sont droits, pas penchés, et d\'un trait fin (endormi, ou quand il savoure)', arcs);
    /* le réveil : l'œil gauche s'ouvre d'abord, puis le droit */
    const eveil = await vit.evaluate(() => {
      const e = window.blue.ile.engine; e.state = 'sleeping'; document.dispatchEvent(new MouseEvent('mousemove', { clientX: 300, clientY: 300, bubbles: true }));
      const t0 = e.reveilT0; return { t0: t0 != null, a: t0 != null && e.oeil(0, t0 + .55), b: t0 != null && e.oeil(1, t0 + .55), c: t0 != null && e.oeil(1, t0 + 1) };
    });
    chk(eveil.t0 && eveil.a === 'pill' && eveil.b === 'closed' && eveil.c === 'pill', 'au réveil, il ouvre un œil, puis l\'autre', eveil);
    /* l'idée : quand la réponse arrive, ses pétales se dressent */
    await vit.evaluate(() => window.blue.dire('Voici la réponse.')); await vit.waitForTimeout(500);
    const idee = await vit.evaluate(() => { const e = window.blue.ile.engine; return e.ideeT0 != null && e.now() - e.ideeT0 < 2; });
    chk(idee, 'quand une réponse arrive, ses pétales se dressent (l\'idée)', idee);
    await vit.waitForTimeout(1500);
    /* concentré pendant qu'il agit : sourcils baissés, lèvres serrées ; puis il se détend */
    const concentre = await vit.evaluate(() => {
      const e = window.blue.ile.engine, vrai = performance.now; let h = vrai.call(performance); performance.now = () => h;
      const pas = n => { for (let k = 0; k < n; k++) { h += 1000 / 60; e.update(1 / 60); } };
      try { pas(90); const avant = e.sourcil.y; window.blue.agir('je range…'); pas(90); const pendant = { y: e.sourcil.y, l: e.bouche.l, c: !!e.concentre }; window.blue.agir(''); pas(5); return { avant: +avant.toFixed(1), y: +pendant.y.toFixed(1), l: +pendant.l.toFixed(2), concentre: pendant.c, apres: !!e.concentre }; } finally { performance.now = vrai; }
    });
    chk(concentre.concentre && concentre.y > concentre.avant + 3 && concentre.l < .85 && !concentre.apres, 'pendant qu\'il agit, il est concentré (sourcils baissés, lèvres serrées), puis se détend', concentre);
    /* il lit : ses yeux suivent la fin du texte qui s'écrit, et reviennent au début de la ligne suivante */
    const lit = await vit.evaluate(async () => {
      const i = window.blue.ile, e = i.engine; window.blue.dire('Voici une réponse assez longue pour courir sur plusieurs lignes du fil, afin que l\'on voie ses yeux aller de gauche à droite à mesure que les mots s\'écrivent, puis revenir au début de la ligne suivante, comme quelqu\'un qui lit vraiment ce qu\'il écrit pour la personne.');
      const xs = []; const t0 = performance.now(); while (performance.now() - t0 < 6000) { await new Promise(r => setTimeout(r, 40)); if (e.parle) { const p = i.attention(); if (p) xs.push(p.x); } else if (xs.length > 5) break; }
      let retour = 0; for (let k = 1; k < xs.length; k++) retour = Math.max(retour, xs[k - 1] - xs[k]);
      return { n: xs.length, etendue: Math.round(Math.max(...xs) - Math.min(...xs)), retour: Math.round(retour) };
    });
    chk(lit.n > 5 && lit.etendue > 80 && lit.retour > 60, 'pendant qu\'il écrit, ses yeux suivent les mots et reviennent au début de la ligne (il lit)', lit);
    await vit.context().close();
    /* quand on l'oublie : après 20 s sans geste, il s'occupe (horloge simulée) */
    const oubli = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); oubli.setDefaultTimeout(8000);
    oubli.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await oubli.clock.install(); await oubli.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
    await oubli.goto(BASE + 'demo/', { waitUntil: 'load' }); await oubli.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); });
    /* runFor fait tourner chaque minuterie autant de fois qu'il faut (fastForward ne la déclenche qu'une fois par saut) */
    await oubli.clock.runFor(5000); const tot = await oubli.evaluate(() => (window.blue.ile.engine.occupations || []).length);
    await oubli.clock.runFor(40000); const occupe = await oubli.evaluate(() => (window.blue.ile.engine.occupations || []).slice());
    chk(tot === 0 && occupe.length >= 2, 'quand on l\'oublie, il s\'occupe (pétales, nageoire, regard sur la page, petit saut) ; pas avant 20 s', { tot, occupe });
    await oubli.context().close();

    console.log('═══ LE CONTEXTE : LE SOIR, LE RETOUR (horloge simulée)');
    /* le soir, il s'endort après 45 s sans geste ; l'après-midi, il est encore éveillé */
    const dortA = async heure => {
      const pg = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' })).newPage(); pg.setDefaultTimeout(8000);
      pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
      await pg.clock.install({ time: new Date('2026-10-30T' + heure + ':00Z') });
      await pg.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1'));
      await pg.goto(BASE + 'demo/', { waitUntil: 'load' }); await pg.clock.fastForward(50000);
      const r = await pg.evaluate(() => window.blue.ile.engine.state); return { pg, r };
    };
    const soir = await dortA('22:30'), jour = await dortA('14:00');
    chk(soir.r === 'sleeping' && jour.r !== 'sleeping', 'le soir, il s\'endort au bout de 45 s ; l\'après-midi, pas encore', { soir: soir.r, jour: jour.r });
    await soir.pg.context().close();
    /* le retour sur l'onglet après plus de dix minutes : un sursaut, puis il regarde la personne ; après deux minutes, rien */
    const retour = async (pg, ms) => {
      await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
      await pg.clock.fastForward(ms);
      return pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); const i = window.blue.ile, e = i.engine; return { sursaut: e.dotUntil > e.now(), face: (i.face || 0) > performance.now(), vu: i.mode !== 'hidden' }; });
    };
    const court = await retour(jour.pg, 120000); await jour.pg.clock.fastForward(3000);
    const long = await retour(jour.pg, 660000);
    chk(long.sursaut && long.face && long.vu && !court.face, 'de retour sur l\'onglet après dix minutes, il sursaute et regarde la personne ; après deux, rien', { court, long });
    /* après une écriture (la page rechargée qui reprend ce qu'il a touché), il regarde les lignes éclairées, l'une après l'autre */
    const vu = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); vu.setDefaultTimeout(8000);
    vu.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await vu.addInitScript(() => sessionStorage.setItem('atelier.blue.coucou', '1')); await vu.goto(BASE + 'demo/', { waitUntil: 'load' });
    await vu.evaluate(() => sessionStorage.setItem('atelier.blue.agit', JSON.stringify({ t: Date.now(), quoi: 'Je déplace', ids: ['PC-02', 'PC-03'] })));
    await vu.goto(BASE + 'demo/?recharge#inventaire', { waitUntil: 'load' });
    await vu.waitForFunction(() => document.querySelectorAll('.blue-touche').length === 2, null, { timeout: 5000 }).catch(() => {});
    /* l'attention lue à 0,1 s puis 0,8 s après qu'il a commencé à suivre, sur son propre chronomètre (performance.now) :
       la mesure ne dépend pas de la vitesse du navigateur (WebKit, en CI, chargeait trop lentement pour voir la première) */
    const suite = await vu.evaluate(() => {
      const i = window.blue.ile, vrai = performance.now, rs = [...document.querySelectorAll('tr.blue-touche')], t0 = i.suivisT, out = [];
      for (const dt of [100, 800]) {
        performance.now = () => t0 + dt; const p = i.attention && i.attention(); performance.now = vrai;
        out.push(p ? rs.findIndex(el => { const r = el.getBoundingClientRect(); return p.y >= r.top && p.y <= r.bottom; }) : -2);
      }
      return out;
    });
    chk(suite[0] === 0 && suite[1] === 1, 'après une écriture, il regarde les lignes qu\'il a touchées, l\'une après l\'autre', suite);
    await vu.context().close();
    await jour.pg.context().close();

    console.log('═══ UNE APPLICATION D\'UNE SEULE PAGE : ÉCRIRE SANS RECHARGER, DÉMONTER, REMONTER');
    const spa = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    spa.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    spa.setDefaultTimeout(8000);
    /* les écouteurs posés sur le document et la fenêtre, pour voir ce que le démontage laisse */
    await spa.addInitScript(() => {
      const vifs = window.__ecouteurs = [], ajout = EventTarget.prototype.addEventListener, retrait = EventTarget.prototype.removeEventListener;
      const nom = c => c === window ? 'window' : c === document ? 'document' : c === document.documentElement ? 'html' : null;
      EventTarget.prototype.addEventListener = function (t, f, o) { if (nom(this) && /blue\.js/.test(new Error().stack)) vifs.push([nom(this), t, f]); return ajout.call(this, t, f, o); };
      EventTarget.prototype.removeEventListener = function (t, f, o) { const i = vifs.findIndex(v => v[0] === nom(this) && v[1] === t && v[2] === f); if (i >= 0) vifs.splice(i, 1); return retrait.call(this, t, f, o); };
    });
    await spa.goto(BASE + 'demo/?spa#inventaire', { waitUntil: 'load' });
    await spa.evaluate(() => { window.__memePage = true; window.blue.ouvrir(); });
    await spa.waitForTimeout(600);
    await spa.fill('#blueQ', 'Déplace PC-02 vers la réserve'); await spa.press('#blueQ', 'Enter');
    await spa.waitForSelector('#blueIle .blue-carte [data-ok]').catch(() => {});
    await spa.click('#blueIle .blue-carte [data-ok]').catch(() => {});
    await spa.waitForTimeout(1600);
    const ecrit = await spa.evaluate(() => ({ memePage: !!window.__memePage, lieu: (JSON.parse(localStorage.getItem('atelier.materiel') || '[]').find(x => x.id === 'PC-02') || {}).lieu, touche: [...document.querySelectorAll('.blue-touche')].map(x => x.dataset.id), fil: ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '', carte: (document.querySelector('#blueIle .blue-carte-m') || {}).textContent, cellule: (document.querySelector('#tb tr[data-id="PC-02"] td:nth-child(3)') || {}).textContent }));
    chk(ecrit.memePage && ecrit.lieu === 'Réserve' && ecrit.cellule === 'Réserve', 'avec rafraichir, l\'écriture se fait et la vue se redessine sans rechargement', ecrit);
    chk(ecrit.touche.join() === 'PC-02' && /C'est fait/.test(ecrit.fil) && ecrit.carte === 'Enregistré.', 'puis la ligne touchée s\'éclaire, « C\'est fait » s\'écrit et la carte dit « Enregistré. »', ecrit);
    const ouvertAvantSalut = await spa.evaluate(() => window.blue.etats.state);
    chk(ouvertAvantSalut === 'home', 'une île ouverte avant le salut d\'arrivée n\'est pas reprise par lui', ouvertAvantSalut);
    const demonte = await spa.evaluate(async () => {
      const ancien = window.blue; if (typeof ancien.detruire !== 'function') return { absent: true };
      const e = ancien.ile.engine; let images = 0; const u = e.update.bind(e); e.update = dt => { images++; u(dt); };
      const avant = window.__ecouteurs.length;
      ancien.detruire();
      const i0 = images; await new Promise(r => setTimeout(r, 500));
      return { avant, restent: window.__ecouteurs.map(v => v[0] + ':' + v[1]), dom: document.querySelectorAll('#blueIle, .blue-wake, .blue-halo').length, imagesApres: images - i0 };
    });
    chk(demonte.avant >= 7 && !demonte.restent.length && demonte.dom === 0 && demonte.imagesApres === 0, 'detruire() enlève l\'île, ses écouteurs et arrête sa boucle', demonte);
    const remonte = demonte.absent ? { absent: true } : await spa.evaluate(async () => {
      const b = Blue.monter({ assets: '../assets/', cle: 'remonte', coucou: false });
      b.ouvrir(); await new Promise(r => setTimeout(r, 600));
      return { neuf: b !== window.blue, iles: document.querySelectorAll('#blueIle').length, ouverte: b.etats.state };
    });
    chk(remonte.neuf && remonte.iles === 1 && remonte.ouverte === 'home', 'puis Blue.monter() pose une île neuve, une seule', remonte);

    console.log('═══ LE RELAIS, FACE À UN FAUX SERVICE D\'IA');
    const appels = []; let coupe = false;
    const faux = http.createServer((rq, rs) => {
      const b = []; rq.on('data', c => b.push(c));
      rq.on('end', () => {
        const d = JSON.parse(Buffer.concat(b).toString('utf8')); appels.push({ modele: d.model, cle: rq.headers.authorization, temperature: d.temperature });
        if (d.model === 'panne') { rs.writeHead(503); return rs.end('{}'); }
        if (/lent/.test(JSON.stringify(d.messages))) { rs.on('close', () => { if (!rs.writableEnded) coupe = true; }); return setTimeout(() => { if (!rs.destroyed) rs.end(JSON.stringify({ choices: [{ message: { content: 'trop tard' } }] })); }, 4000); }
        rs.writeHead(200, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify({ choices: [{ message: { content: 'Bonjour.' } }] }));
      });
    });
    await new Promise(r => faux.listen(0, '127.0.0.1', r));
    const PR = PORT + 1, env = Object.assign({}, process.env, { BLUE_IA_CLE: 'cle-essai', BLUE_IA_URL: 'http://127.0.0.1:' + faux.address().port + '/v1/chat/completions', BLUE_IA_MODELES: 'panne,bon', BLUE_ORIGINES: 'https://hote.exemple' });
    const relais = spawn(process.execPath, ['serveur.js', String(PR)], { cwd: path.join(__dirname, '..'), stdio: 'ignore', env });
    const demande = (methode, chemin, entetes, corps) => new Promise(r => { const q = http.request({ host: '127.0.0.1', port: PR, method: methode, path: chemin, headers: entetes }, s => { const b = []; s.on('data', c => b.push(c)); s.on('end', () => r({ code: s.statusCode, entetes: s.headers, corps: Buffer.concat(b).toString('utf8') })); }); q.on('error', e => r({ code: 0, erreur: e.message })); q.end(corps); });
    for (let i = 0; i < 50 && (await demande('GET', '/__blue/etat', {})).code !== 200; i++) await new Promise(r => setTimeout(r, 200));
    try {
      const msg = JSON.stringify({ messages: [{ role: 'user', content: 'Bonjour' }], temperature: 2 });
      let q = await demande('POST', '/__blue/ia', { 'Content-Type': 'application/json', Origin: 'https://hote.exemple' }, msg);
      chk(q.code === 200 && JSON.parse(q.corps).modele === 'bon' && appels.map(a => a.modele).join() === 'panne,bon', 'un modèle en panne (503) laisse place au suivant', { code: q.code, corps: q.corps, appels });
      chk(q.entetes['access-control-allow-origin'] === 'https://hote.exemple' && appels.every(a => a.cle === 'Bearer cle-essai' && a.temperature === 0.1), 'une origine permise reçoit CORS ; la clé et la température restent celles du serveur', { cors: q.entetes['access-control-allow-origin'], appels });
      q = await demande('OPTIONS', '/__blue/ia', { Origin: 'https://hote.exemple', 'Access-Control-Request-Method': 'POST' });
      const q2 = await demande('POST', '/__blue/ia', { 'Content-Type': 'application/json', Origin: 'https://intrus.exemple' }, msg);
      chk(q.code === 204 && q.entetes['access-control-allow-origin'] === 'https://hote.exemple' && q2.code === 403, 'la demande préalable d\'une origine permise passe, une autre origine est refusée', { options: q.code, intrus: q2.code });
      q = await demande('POST', '/__blue/ia', { 'Content-Type': 'application/json' }, JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(60 * 1024) }] }));
      chk(q.code === 413, 'une demande de plus de 48 Ko reçoit 413', q.code);
      await new Promise(r => { const c = http.request({ host: '127.0.0.1', port: PR, method: 'POST', path: '/__blue/ia', headers: { 'Content-Type': 'application/json' } }); c.on('error', () => {}); c.end(JSON.stringify({ messages: [{ role: 'user', content: 'réponds lent' }] })); setTimeout(() => { c.destroy(); r(); }, 600); });
      await new Promise(r => setTimeout(r, 800));
      chk(coupe, 'une page qui part interrompt l\'appel au service', { coupe });
    } finally { relais.kill(); faux.close(); }
    console.log('erreurs :', errs);
    chk(!errs.length, 'aucune erreur de script', errs);
  } finally { await browser.close(); srv.kill(); }
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
