/* La vérification de l'application de bureau empaquetée (C1).

   cd bureau && npx electron-builder --dir ; cd .. ; node verif/paquet.cjs [exécutable]
   (sous Linux sans écran : xvfb-run -a node verif/paquet.cjs)

   Le paquet a ses « fusibles » coupés (pas d'inspecteur Node, pas de
   RunAsNode) : Playwright ne peut pas s'y brancher comme sur `electron .`
   (verif/bureau.cjs). On lance donc le vrai exécutable avec le port de
   débogage de Chromium et on se branche sur sa page, pour vérifier ce que
   l'empaquetage peut casser : les fichiers de Blue trouvés hors de l'archive
   (src/, assets/, relais.cjs), le pont et le processus principal, les fusibles. */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
let pw;
try { pw = require('playwright'); } catch (e) { try { pw = require(process.env.BLUE_PLAYWRIGHT || 'playwright-core'); } catch (x) { console.error('Playwright est absent : npm install.'); process.exit(2); } }
let fuses;
try { fuses = require(path.join(__dirname, '..', 'bureau', 'node_modules', '@electron', 'fuses')); } catch (e) { console.error('@electron/fuses est absent : cd bureau && npm install.'); process.exit(2); }

const DIST = path.join(__dirname, '..', 'bureau', 'dist');
function trouver() {
  if (process.argv[2]) return path.resolve(process.argv[2]);
  if (process.platform === 'win32') return path.join(DIST, 'win-unpacked', 'Blue.exe');
  if (process.platform === 'darwin') { const d = fs.readdirSync(DIST).find(x => /^mac/.test(x)); return path.join(DIST, d, 'Blue.app', 'Contents', 'MacOS', 'Blue'); }
  return path.join(DIST, 'linux-unpacked', 'blue');
}

let ok = 0, ko = 0;
const chk = (c, lb, d) => { if (c) { ok++; console.log('  ✔ ' + lb); } else { ko++; console.log('  ✘ ' + lb + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const attendre = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const exe = trouver();
  if (!fs.existsSync(exe)) { console.error('Paquet introuvable : ' + exe); process.exit(2); }
  console.log('paquet : ' + exe);

  console.log('═══ LES FUSIBLES');
  const f = await fuses.getCurrentFuseWire(exe), F = fuses.FuseV1Options;
  /* chaque fusible est un octet : « 1 » allumé, « 0 » coupé */
  const etat = o => f[o] === 49 ? 'oui' : f[o] === 48 ? 'non' : '?';
  const lus = { runAsNode: etat(F.RunAsNode), nodeOptions: etat(F.EnableNodeOptionsEnvironmentVariable), inspecteur: etat(F.EnableNodeCliInspectArguments), seulementAsar: etat(F.OnlyLoadAppFromAsar), integrite: etat(F.EnableEmbeddedAsarIntegrityValidation) };
  chk(lus.runAsNode === 'non' && lus.nodeOptions === 'non' && lus.inspecteur === 'non' && lus.seulementAsar === 'oui', 'pas de RunAsNode, ni de NODE_OPTIONS, ni d\'inspecteur ; l\'application ne se charge que depuis son archive', lus);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-paquet-')), donnees = path.join(tmp, 'donnees'), docs = path.join(tmp, 'Documents');
  fs.mkdirSync(donnees); fs.mkdirSync(docs); fs.writeFileSync(path.join(docs, 'note.txt'), 'une note\n');
  /* le mot d'accueil du premier lancement est déjà passé (la vérification le provoque à la demande) */
  fs.writeFileSync(path.join(donnees, 'accueilli'), 'essai');
  /* un PDF d'une page, pour vérifier que la bibliothèque des PDF se charge depuis l'archive */
  try { const L = require(require.resolve('pdf-lib', { paths: [path.join(__dirname, '..', 'bureau')] })), d = await L.PDFDocument.create(); d.addPage([200, 300]); fs.writeFileSync(path.join(docs, 'essai.pdf'), Buffer.from(await d.save())); } catch (e) { }
  const PORT = 9339;
  const args = ['--remote-debugging-port=' + PORT].concat(process.platform === 'linux' ? ['--no-sandbox'] : []);
  const proc = spawn(exe, args, { env: Object.assign({}, process.env, { BLUE_BUREAU_DONNEES: donnees, BLUE_BUREAU_RACINES: docs, BLUE_BUREAU_ESSAI: '1', BLUE_IA_CLE: '', BLUE_IA_SERVICE: '', BLUE_IA_URL: '', BLUE_IA_MODELES: '', AWS_BEARER_TOKEN_BEDROCK: 'jeton-essai', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '', AWS_SESSION_TOKEN: '', AWS_PROFILE: '' }), stdio: 'ignore' });
  let navigateur = null;
  try {
    for (let n = 0; n < 60 && !navigateur; n++) { await attendre(500); try { navigateur = await pw.chromium.connectOverCDP('http://127.0.0.1:' + PORT); } catch (e) { } }
    if (!navigateur) throw new Error('le paquet ne s\'ouvre pas (port ' + PORT + ')');
    let page = null;
    for (let n = 0; n < 30 && !page; n++) { page = navigateur.contexts().flatMap(c => c.pages()).find(p => /page\.html/.test(p.url())); if (!page) await attendre(500); }
    if (!page) throw new Error('la page de Blue est introuvable');
    page.setDefaultTimeout(10000);
    /* Blue ne se monte pas : dire pourquoi (ce que le pont répond à la page), pas seulement que le temps est passé */
    await page.waitForFunction(() => window.blue && document.getElementById('blueIle'), null, { timeout: 15000 }).catch(async e => {
      const pourquoi = await page.evaluate(() => !window.bureau ? 'pas de pont' : Promise.race([window.bureau.config().then(() => 'le pont répond', x => 'config : ' + String(x && x.message || x)), new Promise(r => setTimeout(() => r('le pont ne répond pas'), 3000))])).catch(x => 'page illisible : ' + String(x && x.message || x));
      throw new Error('Blue ne se monte pas dans le paquet (' + pourquoi + ')');
    });

    console.log('═══ LES FICHIERS DE BLUE, HORS DE L\'ARCHIVE');
    const fichiers = await page.evaluate(async () => {
      const charge = src => new Promise(r => { const im = new Image(); im.onload = () => r(im.naturalWidth > 0); im.onerror = () => r(false); im.src = src; });
      return { version: window.Blue && window.Blue.version, style: getComputedStyle(document.getElementById('blueIle')).position, corps: await charge('../assets/corps-vierge.png'), sourcil: await charge('../assets/sourcil-d.png'),
        /* sa police (Geist, 29/11/2026), livrée à côté de l'archive : chargée par la page, depuis blue://bureau */
        police: await Promise.race([Promise.all([...document.fonts].filter(f => /Geist/.test(f.family) && f.style === 'normal').map(f => f.load())).then(l => l.length >= 2 && l.every(f => f.status === 'loaded'), () => false), new Promise(r => setTimeout(() => r(false), 5000))]) };
    });
    fichiers.page = page.url();
    chk(fichiers.page === 'blue://bureau/page.html' && !!fichiers.version && fichiers.style === 'fixed' && fichiers.corps && fichiers.sourcil && fichiers.police === true, 'la page vient de blue://bureau ; blue.js, blue.css, les images et la police sont trouvés à côté de l\'archive', fichiers);

    console.log('═══ LE PONT ET LE PROCESSUS PRINCIPAL');
    const pont = await page.evaluate(async () => {
      const c = await window.bureau.config(), l = await window.bureau.fichiers.lister(), ia = await window.bureau.ia.etat();
      let evade = 'accepté'; try { await window.bureau.fichiers.lire({ r: 0, p: '../donnees/blue.json' }); } catch (e) { evade = 'refusé'; }
      return { racines: c.racines.length, fichiers: l.map(x => x.nom), ia: ia.ia, evade };
    });
    chk(pont.racines === 1 && pont.fichiers.includes('note.txt') && pont.ia === false && pont.evade === 'refusé', 'le pont répond, le relais commun est chargé, un chemin hors du dossier permis est refusé', pont);

    console.log('═══ CE QUE LE PAQUET EMPORTE : LE SDK POUR BEDROCK, LA CONNEXION MICROSOFT, L\'EXTENSION DU NAVIGATEUR');
    /* blue.json choisit Bedrock : le relais (hors de l'archive) n'est prêt que si le processus principal a su charger
       le SDK depuis l'archive et le lui donner ; le jeton d'essai vient de l'environnement, rien n'est appelé. Le
       module de Microsoft 365 est dans l'archive : réglé, il répond (personne n'est connecté). */
    fs.writeFileSync(path.join(donnees, 'blue.json'), JSON.stringify({ ia: { service: 'bedrock', region: 'eu-west-3' }, pilote: { service: 'bedrock', region: 'eu-west-3' }, microsoft: { client: '11111111-2222-4333-8444-555555555555' } }));
    const emporte = await page.evaluate(async () => {
      const dit = async f => { try { return await f(); } catch (e) { return { erreur: String(e && e.message || e) }; } };
      return { ia: await dit(() => window.bureau.ia.etat()), pilote: await dit(() => window.bureau.pilote.etat()), microsoft: await dit(() => window.bureau.microsoft.etat()), pdf: await dit(() => window.bureau.pdf.pages({ r: 0, p: 'essai.pdf' })), modeles: await dit(() => window.bureau.modeles.lister()), navigateur: await dit(() => window.bureau.navigateur.etat()) };
    });
    chk(emporte.ia.ia === true && emporte.pilote.bedrock === true && emporte.pilote.pret === true && emporte.pilote.service === 'Amazon Bedrock, eu-west-3' && emporte.microsoft.regle === true && emporte.microsoft.connecte === false && emporte.pdf.pages === 1 && Array.isArray(emporte.modeles) && emporte.navigateur.dossier === true && emporte.navigateur.appaire === false,
      'dans le paquet, le SDK pour Amazon Bedrock se charge depuis l\'archive et arrive au relais (l\'IA est prête, sans rien appeler) ; le pilotage se règle sur Bedrock ; la connexion Microsoft 365 répond ; la bibliothèque des PDF se charge (un PDF d\'une page est compté) ; l\'extension du navigateur est à côté de l\'archive, et le lien répond', emporte);
  } catch (e) { ko++; console.log('  ✘ ' + e.message); }
  finally { try { if (navigateur) await navigateur.close(); } catch (e) { } proc.kill(); await attendre(500); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { } }
  console.log('\n' + ok + ' succès · ' + ko + ' échec(s)');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
