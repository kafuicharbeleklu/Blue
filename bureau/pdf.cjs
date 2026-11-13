/* Blue sur le bureau : les PDF, faits et défaits sur le poste.

   Fusionner plusieurs PDF en un seul, en extraire des pages, réunir des images
   (des scans .jpg, .png) en un PDF, compter les pages : par pdf-lib (une
   bibliothèque en JavaScript, sans service en ligne). Mettre un document
   (Word, PowerPoint, Excel, OpenDocument) en PDF : par le logiciel du poste,
   LibreOffice s'il est là, sinon Word, PowerPoint ou Excel sous Windows ; Blue
   ne le fait pas lui-même et le dit quand rien n'est installé.

   Rien ne part : tout se passe ici. Un module pour le processus principal ;
   la vérification du bureau le lit seul dans Node. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const PLAFOND = { octets: 60e6, fichiers: 40, pages: 2000 };
let lib = null;
const pdfLib = () => lib || (lib = require('pdf-lib'));

/* un PDF ouvert ; un PDF protégé par un mot de passe est dit, pas forcé */
async function ouvrir(b, nom) {
  try { return await pdfLib().PDFDocument.load(b, { updateMetadata: false }); }
  catch (e) { throw new Error(/encrypt/i.test(String(e && e.message)) ? '« ' + nom + ' » est protégé par un mot de passe ; je ne peux pas l\'ouvrir' : '« ' + nom + ' » n\'est pas un PDF que je sache lire'); }
}
const pages = async (b, nom) => (await ouvrir(b, nom)).getPageCount();
/* plusieurs PDF, dans l'ordre donné : [{ nom, donnees }] */
async function fusionner(l) {
  if (!Array.isArray(l) || l.length < 2 || l.length > PLAFOND.fichiers) throw new Error('il faut au moins deux PDF (et ' + PLAFOND.fichiers + ' au plus)');
  const { PDFDocument } = pdfLib(), sortie = await PDFDocument.create(); let n = 0;
  for (const x of l) {
    const d = await ouvrir(x.donnees, x.nom), copie = await sortie.copyPages(d, d.getPageIndices());
    n += copie.length; if (n > PLAFOND.pages) throw new Error('cela ferait plus de ' + PLAFOND.pages + ' pages');
    copie.forEach(p => sortie.addPage(p));
  }
  return { fichier: Buffer.from(await sortie.save()), pages: n };
}
/* les pages dites : « 2 à 5 », « 1, 3 et 7-9 », « la dernière » ; rendues de 1 à n, sans double, dans l'ordre dit */
function pagesDites(texte, total) {
  const l = [], t = String(texte).toLowerCase().replace(/derni[eè]re/g, String(total)).replace(/premi[eè]re/g, '1');
  const re = /(\d+)\s*(?:-|–|à|a|au|jusqu['’]?\s*[àa]\s*(?:la\s*)?)\s*(\d+)|(\d+)/g; let m;
  while ((m = re.exec(t))) {
    const a = +(m[1] || m[3]), b = +(m[2] || m[3]);
    for (let p = Math.min(a, b); p <= Math.max(a, b) && l.length <= PLAFOND.pages; p++) if (p >= 1 && p <= total && !l.includes(p)) l.push(p);
  }
  return l;
}
async function extraire(b, nom, dites) {
  const d = await ouvrir(b, nom), total = d.getPageCount(), l = pagesDites(dites, total);
  if (!l.length) throw new Error('« ' + nom + ' » a ' + total + ' page' + (total > 1 ? 's' : '') + ' ; dites lesquelles garder, par exemple « les pages 2 à 5 »');
  const { PDFDocument } = pdfLib(), sortie = await PDFDocument.create();
  (await sortie.copyPages(d, l.map(p => p - 1))).forEach(p => sortie.addPage(p));
  return { fichier: Buffer.from(await sortie.save()), pages: l, total: total };
}
/* des images (.jpg, .png), une par page : la page prend la taille de l'image, ramenée dans un A4 si elle est plus grande */
async function images(l) {
  if (!Array.isArray(l) || !l.length || l.length > PLAFOND.fichiers * 5) throw new Error('aucune image');
  const { PDFDocument } = pdfLib(), sortie = await PDFDocument.create(), A4 = [595.28, 841.89];
  for (const x of l) {
    let im; try { im = /\.png$/i.test(x.nom) ? await sortie.embedPng(x.donnees) : await sortie.embedJpg(x.donnees); } catch (e) { throw new Error('« ' + x.nom + ' » n\'est pas une image .jpg ou .png que je sache lire'); }
    const paysage = im.width > im.height, max = paysage ? [A4[1], A4[0]] : A4, k = Math.min(1, max[0] / im.width, max[1] / im.height), w = im.width * k, h = im.height * k;
    sortie.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h });
  }
  return { fichier: Buffer.from(await sortie.save()), pages: l.length };
}

/* ---- mettre un document en PDF, par le logiciel du poste ---- */
const CONVERTIBLES = /\.(docx?|odt|rtf|txt|pptx?|odp|xlsx?|ods|csv)$/i;
function libreOffice() {
  const l = process.platform === 'win32' ? [path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'LibreOffice', 'program', 'soffice.exe'), path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'LibreOffice', 'program', 'soffice.exe')]
    : process.platform === 'darwin' ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice'] : ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice', '/snap/bin/libreoffice', '/opt/libreoffice/program/soffice'];
  return l.find(x => { try { return fs.statSync(x).isFile(); } catch (e) { return false; } }) || '';
}
const lancer = (cmd, args, delai) => new Promise((ok, ko) => execFile(cmd, args, { timeout: delai || 90000, windowsHide: true }, (err, so, se) => err ? ko(Object.assign(new Error(String(se || err.message).slice(0, 300)), { code: err.code })) : ok(String(so || ''))));
/* le document `abs` (lu, jamais modifié) devient un PDF dans un dossier temporaire ; rend son chemin et de quoi le
   retirer ; `sans` (les essais) fait comme si aucun logiciel n'était installé */
async function depuisDocument(abs, sans) {
  if (!CONVERTIBLES.test(abs)) throw new Error('je ne sais mettre en PDF que des documents Word, PowerPoint, Excel ou OpenDocument');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blue-pdf-')), sortie = path.join(tmp, path.basename(abs).replace(/\.[^.]+$/, '') + '.pdf'), retirer = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { } };
  const lo = sans ? '' : libreOffice();
  try {
    if (lo) await lancer(lo, ['--headless', '--norestore', '-env:UserInstallation=file://' + path.join(tmp, 'profil').replace(/\\/g, '/').replace(/^([A-Za-z]:)/, '/$1'), '--convert-to', 'pdf', '--outdir', tmp, abs]);
    else if (process.platform === 'win32' && !sans) {
      /* Word, PowerPoint ou Excel du poste, sans fenêtre : le document s'ouvre en lecture seule et s'exporte */
      const q = x => '\'' + String(x).replace(/'/g, '\'\'') + '\'', ext = path.extname(abs).toLowerCase();
      const ps = /^\.(pptx?|odp)$/.test(ext) ? '$a = New-Object -ComObject PowerPoint.Application; $d = $a.Presentations.Open(' + q(abs) + ', $true, $false, $false); $d.SaveAs(' + q(sortie) + ', 32); $d.Close(); $a.Quit()'
        : /^\.(xlsx?|ods|csv)$/.test(ext) ? '$a = New-Object -ComObject Excel.Application; $a.Visible = $false; $a.DisplayAlerts = $false; $d = $a.Workbooks.Open(' + q(abs) + ', 0, $true); $d.ExportAsFixedFormat(0, ' + q(sortie) + '); $d.Close($false); $a.Quit()'
          : '$a = New-Object -ComObject Word.Application; $a.Visible = $false; $d = $a.Documents.Open(' + q(abs) + ', $false, $true); $d.SaveAs2(' + q(sortie) + ', 17); $d.Close($false); $a.Quit()';
      await lancer('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '$ErrorActionPreference = \'Stop\'; ' + ps]);
    } else throw Object.assign(new Error('absent'), { absent: true });
  } catch (e) {
    retirer();
    throw new Error(e && e.absent || (e && (e.code === 'ENOENT' || /ComObject|80040154|CLSID/i.test(e.message))) ? 'il faut LibreOffice' + (process.platform === 'win32' ? ', ou Word, PowerPoint ou Excel,' : '') + ' sur ce poste pour mettre un document en PDF ; je n\'en trouve pas' : 'le logiciel du poste n\'a pas su mettre ce document en PDF');
  }
  if (!fs.existsSync(sortie)) { retirer(); throw new Error('le logiciel du poste n\'a pas rendu de PDF pour ce document'); }
  return { pdf: sortie, retirer: retirer };
}

module.exports = { pages, fusionner, extraire, images, pagesDites, depuisDocument, libreOffice, CONVERTIBLES, PLAFOND };
