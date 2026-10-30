/* La vérification de Blue sur le bureau (Electron).

   cd bureau && npm install ; cd .. ; node verif/bureau.cjs
   (sous Linux sans écran : xvfb-run -a node verif/bureau.cjs)

   Lance la vraie application avec un dossier de données et un dossier de
   fichiers temporaires (BLUE_BUREAU_DONNEES, BLUE_BUREAU_RACINES) et en mode
   essai (BLUE_BUREAU_ESSAI=1 : rien ne s'ouvre vraiment), puis rejoue : la
   fenêtre (transparente, sans bordure, toujours au premier plan), les clics
   qui la traversent sauf sur Blue, les fichiers (créer, lire, ajouter,
   remplacer, mettre à la corbeille, chacun après sa carte), les chemins qui
   sortent des dossiers permis (refusés), les rappels (programmés, puis la
   notification et Blue qui le dit), ouvrir une destination de la
   configuration (et pas une autre). */
const path = require('path');
const fs = require('fs');
const os = require('os');
let pw;
try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install.'); process.exit(2); } }
let electron;
try { electron = require(path.join(__dirname, '..', 'bureau', 'node_modules', 'electron')); } catch (e) { console.error('Electron est absent : cd bureau && npm install.'); process.exit(2); }

let ok = 0, ko = 0;
const chk = (c, lb, d) => { if (c) { ok++; console.log('  ✔ ' + lb); } else { ko++; console.log('  ✘ ' + lb + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const attendre = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-bureau-')), donnees = path.join(tmp, 'donnees'), docs = path.join(tmp, 'Documents');
  fs.mkdirSync(donnees); fs.mkdirSync(docs);
  fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify({ destinations: [{ libelle: 'Wazuh', cible: 'https://wazuh.exemple', mots: 'wazuh securite' }] }));
  fs.writeFileSync(path.join(tmp, 'secret.txt'), 'hors du dossier permis');
  fs.writeFileSync(path.join(docs, 'existant.txt'), 'une ligne\n');
  const app = await pw._electron.launch({ executablePath: electron, args: ['--no-sandbox', path.join(__dirname, '..', 'bureau')], env: Object.assign({}, process.env, { BLUE_BUREAU_DONNEES: donnees, BLUE_BUREAU_RACINES: docs, BLUE_BUREAU_ESSAI: '1', BLUE_IA_CLE: '' }) });
  const errs = [];
  try {
    const page = await app.firstWindow();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    page.on('dialog', d => d.accept());
    await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 });
    await page.evaluate(() => sessionStorage.setItem('blue.bureau.coucou', '1'));

    console.log('═══ LA FENÊTRE');
    const fen = await app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows()[0], b = w.getBounds(), wa = screen.getPrimaryDisplay().workArea; return { fond: w.getBackgroundColor(), premierPlan: w.isAlwaysOnTop(), haut: b.y === wa.y, centre: Math.abs(b.x + b.width / 2 - (wa.x + wa.width / 2)) <= 1, traverse: global.blueEtat.traverse }; });
    chk(/^#0{6,8}$/.test(fen.fond) && fen.premierPlan && fen.haut && fen.centre, 'une fenêtre transparente, toujours au premier plan, en haut au centre de l\'écran', fen);
    chk(fen.traverse === true, 'au repos, les clics la traversent', fen);
    const W = await page.evaluate(() => innerWidth);
    await app.evaluate(({ BrowserWindow }, p) => BrowserWindow.getAllWindows()[0].webContents.send('curseur', p), { x: W / 2, y: 4 });
    await attendre(500);
    const surBlue = await app.evaluate(() => global.blueEtat.traverse);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('curseur', { x: -1e4, y: -1e4 }));
    await attendre(2200);
    const loin = await app.evaluate(() => global.blueEtat.traverse);
    chk(surBlue === false && loin === true, 'le curseur sur Blue : il prend les clics ; parti : ils traversent de nouveau', { surBlue, loin });

    console.log('═══ LES FICHIERS, APRÈS LEUR CARTE');
    await page.evaluate(() => { window.blue.etats.pinned = true; window.blue.ouvrir(); }); await attendre(600);
    const dire = async q => {
      const n = await page.evaluate(() => document.querySelectorAll('#blueIle .blue-rep').length);
      await page.fill('#blueQ', q); await page.press('#blueQ', 'Enter');
      await page.waitForFunction(n => document.querySelectorAll('#blueIle .blue-rep').length > n && !document.getElementById('blueQ').disabled, n, { timeout: 10000 }).catch(() => {});
      await attendre(700);
      return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
    };
    const confirmer = async () => { await page.click('#blueIle .blue-carte [data-ok]', { timeout: 5000 }).catch(() => {}); await attendre(1500); return page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''); };
    const f = n => path.join(docs, n);
    let r = await dire('Crée un fichier courses.txt avec du pain');
    chk(/Je crée ce fichier/.test(r) && !fs.existsSync(f('courses.txt')), 'créer : une carte d\'abord, rien n\'est écrit', r);
    r = await confirmer();
    chk(fs.existsSync(f('courses.txt')) && fs.readFileSync(f('courses.txt'), 'utf8') === 'du pain\n' && /C'est fait/.test(r), 'après « Confirmer », le fichier est créé avec son contenu', { r, contenu: fs.existsSync(f('courses.txt')) && fs.readFileSync(f('courses.txt'), 'utf8') });
    r = await dire('Lis courses.txt');
    chk(/du pain/.test(r), 'lire : il dit ce que contient le fichier', r);
    r = await dire('Ajoute du lait à courses.txt'); r = await confirmer();
    chk(fs.readFileSync(f('courses.txt'), 'utf8') === 'du pain\ndu lait\n', 'ajouter une ligne, après sa carte', fs.readFileSync(f('courses.txt'), 'utf8'));
    r = await dire('Remplace pain par riz dans courses.txt'); r = await confirmer();
    const versions = fs.readdirSync(path.join(donnees, 'versions'));
    chk(fs.readFileSync(f('courses.txt'), 'utf8') === 'du riz\ndu lait\n' && versions.length === 2, 'remplacer un mot, et chaque ancienne version est gardée', { contenu: fs.readFileSync(f('courses.txt'), 'utf8'), versions });
    r = await dire('Supprime existant.txt');
    const avantConfirmer = fs.existsSync(f('existant.txt'));
    r = await confirmer();
    chk(avantConfirmer && (!fs.existsSync(f('existant.txt')) && /corbeille/.test(r) || /n'a pas été fait/.test(r) && fs.existsSync(f('existant.txt'))), 'supprimer : à la corbeille après la carte (ou un refus net si le système n\'a pas de corbeille), jamais effacé avant', { avantConfirmer, apres: fs.existsSync(f('existant.txt')), r });
    /* sous Windows en plus : l'antislash, un autre lecteur, un partage réseau */
    const win = process.platform === 'win32', secret = path.join(tmp, 'secret.txt');
    const evasions = await page.evaluate(async ({ win, secret }) => {
      const essais = [() => window.bureau.fichiers.lire({ r: 0, p: '../secret.txt' }), () => window.bureau.fichiers.creer(0, '../evade.txt', 'x'), () => window.bureau.fichiers.lire({ r: 3, p: 'courses.txt' }), () => window.bureau.fichiers.ecrire({ r: 0, p: '/etc/hostname' }, 'x'), () => window.bureau.fichiers.lire({ r: 0, p: secret })];
      if (win) essais.push(() => window.bureau.fichiers.lire({ r: 0, p: '..\\secret.txt' }), () => window.bureau.fichiers.lire({ r: 0, p: 'C:\\Windows\\win.ini' }), () => window.bureau.fichiers.lire({ r: 0, p: '\\\\serveur\\partage\\x.txt' }), () => window.bureau.fichiers.creer(0, '..\\evade.txt', 'x'));
      const out = []; for (const e of essais) { try { await e(); out.push('accepté'); } catch (x) { out.push('refusé'); } } return out;
    }, { win, secret });
    chk(evasions.every(x => x === 'refusé') && !fs.existsSync(path.join(tmp, 'evade.txt')), 'un chemin hors du dossier permis est refusé par le processus principal', evasions);

    console.log('═══ LA SÉCURITÉ DU BUREAU');
    /* un programme ou un script ne se lance jamais depuis un fichier (l'ouvrir, c'est l'exécuter, sans carte) */
    fs.writeFileSync(f('outil.bat'), 'echo non'); fs.writeFileSync(f('lancer.sh'), 'echo non'); fs.writeFileSync(f('programme'), 'echo non'); fs.chmodSync(f('programme'), 0o755);
    const programmes = await page.evaluate(async () => { const out = {}; for (const n of ['outil.bat', 'lancer.sh', 'programme', 'courses.txt']) { try { await window.bureau.fichiers.ouvrir({ r: 0, p: n }); out[n] = 'ouvert'; } catch (x) { out[n] = 'refusé'; } } return out; });
    const lances = (await app.evaluate(() => global.blueEtat.ouverts)).map(x => path.basename(x));
    chk(programmes['outil.bat'] === 'refusé' && programmes['lancer.sh'] === 'refusé' && (process.platform === 'win32' || programmes.programme === 'refusé') && programmes['courses.txt'] === 'ouvert' && !lances.includes('outil.bat') && !lances.includes('lancer.sh'), 'un programme ou un script des dossiers permis ne se lance pas ; un document s\'ouvre', { programmes, lances });
    /* les noms réservés de Windows, et un point ou une espace finale, sont refusés partout */
    const noms = await page.evaluate(async () => { const out = []; for (const n of ['CON', 'nul.txt', 'COM1.log', 'nom.', 'nom ']) { try { await window.bureau.fichiers.creer(0, n, 'x'); out.push('créé'); } catch (x) { out.push('refusé'); } } return out; });
    chk(noms.every(x => x === 'refusé'), 'un nom réservé de Windows, ou qui finit par un point ou une espace, est refusé', noms);
    /* la page n'obtient aucune permission du navigateur */
    const permission = await page.evaluate(() => Notification.requestPermission());
    chk(permission === 'denied', 'la page n\'obtient aucune permission du navigateur (notifications, micro, caméra…)', permission);

    console.log('═══ LES RAPPELS');
    r = await dire('Rappelle-moi dans 8 secondes de boire de l\'eau');
    chk(/Je programme ce rappel/.test(r), 'un rappel : une carte d\'abord', r);
    r = await confirmer();
    const programme = JSON.parse(fs.readFileSync(path.join(donnees, 'rappels.json'), 'utf8'));
    chk(programme.length === 1 && programme[0].texte === 'boire de l\'eau' && /C'est noté/.test(r), 'confirmé, il est gardé', { programme, r });
    await page.waitForFunction(() => /Rappel : boire de l'eau/.test(([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || ''), null, { timeout: 14000 }).catch(() => {});
    const sonne = await app.evaluate(() => global.blueEtat.sonnes.map(x => x.texte));
    const dit = await page.evaluate(() => ([...document.querySelectorAll('#blueIle .blue-rep')].pop() || {}).textContent || '');
    chk(sonne.includes('boire de l\'eau') && /Rappel : boire de l'eau/.test(dit) && JSON.parse(fs.readFileSync(path.join(donnees, 'rappels.json'), 'utf8')).length === 0, 'à l\'heure, le système notifie, Blue le dit, et le rappel est retiré', { sonne, dit });

    console.log('═══ OUVRIR');
    r = await dire('Ouvre Wazuh');
    const ouverts = await app.evaluate(() => global.blueEtat.ouverts);
    chk(ouverts.includes('https://wazuh.exemple') && /J'ouvre Wazuh/.test(r), 'ouvrir une destination de la configuration', { ouverts, r });
    const autre = await page.evaluate(async () => { try { await window.bureau.ouvrir('https://ailleurs.exemple'); return 'accepté'; } catch (e) { return 'refusé'; } });
    chk(autre === 'refusé', 'une adresse hors de la configuration est refusée', autre);
    console.log('erreurs :', errs);
    chk(!errs.length, 'aucune erreur de script', errs);
  } finally { await app.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
