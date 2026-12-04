/* Blue sur le bureau : les tableaux (.csv, .xlsx), lus et fabriqués sur le poste.

   Lire : un .csv (son séparateur deviné : « ; », « , » ou une tabulation ; les
   guillemets doublés) ou un .xlsx (un zip : le classeur, ses feuilles, ses
   textes partagés ; les valeurs, pas les formules ni les mises en forme).
   Calculer : la somme, la moyenne, le plus petit, le plus grand ou le nombre
   d'une colonne, désignée par sa lettre (« C ») ou par son titre (« Montant »),
   les nombres lus à la française (« 1 234,50 € ») comme à l'anglaise.
   Fabriquer : un .xlsx simple (une feuille, la première ligne en gras et figée,
   les nombres en nombres), ou un .csv.

   Rien ne part : tout se calcule ici. Un module pur, sans dépendance (zlib) :
   la vérification du bureau le lit seul dans Node. */
'use strict';
const zlib = require('zlib');
const { zip } = require('./office.cjs');

const PLAFOND = { octets: 8e6, lignes: 50000, colonnes: 200, cellule: 2000 };
const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const deXml = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const plat = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ---- les colonnes : « A », « C », « AB » ---- */
const lettre = i => { let s = ''; for (i = i + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const rang = l => { let n = 0; for (const c of String(l).toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };

/* ---- un .csv ---- */
function lireCsv(texte) {
  texte = String(texte).replace(/^﻿/, '');
  /* le séparateur : celui qui revient le plus dans la première ligne, hors des guillemets */
  const tete = (texte.split(/\r?\n/)[0] || '').replace(/"[^"]*"/g, ''), sep = [';', ',', '\t'].map(c => [c, tete.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = []; let l = [], c = '', dans = false;
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i];
    if (dans) { if (x === '"') { if (texte[i + 1] === '"') { c += '"'; i++; } else dans = false; } else c += x; continue; }
    if (x === '"' && c === '') { dans = true; continue; }
    if (x === sep) { l.push(c); c = ''; continue; }
    if (x === '\n' || x === '\r') { if (x === '\r' && texte[i + 1] === '\n') i++; l.push(c); c = ''; if (l.length > 1 || l[0] !== '') lignes.push(l); l = []; if (lignes.length >= PLAFOND.lignes) break; continue; }
    c += x;
  }
  if (c !== '' || l.length) { l.push(c); if (l.length > 1 || l[0] !== '') lignes.push(l); }
  return { feuilles: [{ nom: '', lignes: lignes.map(x => x.slice(0, PLAFOND.colonnes)) }], separateur: sep };
}
const versCsv = (lignes, sep) => lignes.map(l => l.map(v => { v = v == null ? '' : String(v); return /["\n\r]/.test(v) || v.includes(sep || ';') ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(sep || ';')).join('\r\n') + '\r\n';

/* ---- un .xlsx : un zip ---- */
function dezip(b) {
  const o = {}; let fin = b.length - 22; while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('ce fichier n\'est pas un classeur Excel lisible');
  let p = b.readUInt32LE(fin + 16); const n = b.readUInt16LE(fin + 10); let total = 0;
  for (let i = 0; i < n && p + 46 <= b.length; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) break;
    const methode = b.readUInt16LE(p + 10), taille = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), el = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), local = b.readUInt32LE(p + 42), nom = b.slice(p + 46, p + 46 + nl).toString('utf8');
    p += 46 + nl + el + cl;
    /* seulement ce qu'il faut pour lire les valeurs */
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(nom)) continue;
    const d = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), brut = b.slice(d, d + taille);
    const donnees = methode === 8 ? zlib.inflateRawSync(brut, { maxOutputLength: 64e6 }) : methode === 0 ? brut : null;
    if (!donnees) continue;
    total += donnees.length; if (total > 96e6) throw new Error('ce classeur est trop gros pour être lu ici');
    o[nom] = donnees.toString('utf8');
  }
  return o;
}
function lireXlsx(b) {
  if (!Buffer.isBuffer(b) || b.length > PLAFOND.octets) throw new Error('ce classeur dépasse 8 Mo');
  const z = dezip(b), classeur = z['xl/workbook.xml'] || '', liens = {};
  (z['xl/_rels/workbook.xml.rels'] || '').replace(/<Relationship\b[^>]*>/g, m => { const id = /\bId="([^"]+)"/.exec(m), t = /\bTarget="([^"]+)"/.exec(m); if (id && t) liens[id[1]] = t[1].replace(/^\/?xl\//, '').replace(/^\//, ''); return m; });
  const textes = []; (z['xl/sharedStrings.xml'] || '').replace(/<si\b[^>]*>([\s\S]*?)<\/si>/g, (m, x) => { let t = ''; x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<t\b[^>]*>([\s\S]*?)<\/t>/g, (y, v) => { t += deXml(v); return y; }); textes.push(t); return m; });
  const feuilles = [];
  classeur.replace(/<sheet\b[^>]*>/g, m => {
    const nom = /\bname="([^"]*)"/.exec(m), rid = /\br:id="([^"]+)"/.exec(m), f = rid && liens[rid[1]] ? z['xl/' + liens[rid[1]]] : null;
    if (!f || feuilles.length >= 20) return m;
    const lignes = [];
    f.replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, (y, contenu) => {
      if (lignes.length >= PLAFOND.lignes) return y;
      const l = []; let suivant = 0;
      contenu.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (w, attr, dedans) => {
        const r = /\br="([A-Z]+)\d+"/.exec(attr), t = (/\bt="([^"]+)"/.exec(attr) || [])[1] || 'n', i = r ? rang(r[1]) : suivant; suivant = i + 1;
        if (i >= PLAFOND.colonnes) return w;
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(dedans || ''); let val = '';
        if (t === 's') val = v ? textes[+v[1]] || '' : '';
        else if (t === 'inlineStr') { (dedans || '').replace(/<t\b[^>]*>([\s\S]*?)<\/t>/g, (q, x) => { val += deXml(x); return q; }); }
        else if (t === 'b') val = v && v[1] === '1' ? 'VRAI' : 'FAUX';
        else if (t === 'str' || t === 'e') val = v ? deXml(v[1]) : '';
        else val = v && v[1] !== '' && isFinite(+v[1]) ? +v[1] : v ? deXml(v[1]) : '';
        while (l.length < i) l.push('');
        l[i] = typeof val === 'string' ? val.slice(0, PLAFOND.cellule) : val;
        return w;
      });
      lignes.push(l); return y;
    });
    /* les lignes vides de la fin ne comptent pas */
    while (lignes.length && lignes[lignes.length - 1].every(x => x === '')) lignes.pop();
    feuilles.push({ nom: nom ? deXml(nom[1]) : '', lignes: lignes });
    return m;
  });
  if (!feuilles.length) throw new Error('ce classeur n\'a pas de feuille lisible');
  return { feuilles: feuilles };
}

/* ---- calculer ---- */
/* un nombre écrit : « 1 234,50 € », « 1,234.50 », « 12 % », « -3 » ; null si ce n'en est pas un */
function nombre(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  /* (04/12/2026) un numéro de téléphone n'est pas un nombre : des chiffres groupés autrement que par trois
     (« +228 22 21 00 00 », « 06 12 34 56 78 »), ou un « + » devant un long numéro (« +22890000000 ») */
  const brut = String(v == null ? '' : v).trim();
  if (/\d[\s  ]+\d/.test(brut) && !/^[+-]?\d{1,3}(?:[\s  ]\d{3})+(?:[.,]\d+)?(?:[\s  ]*(?:€|eur|euros?|\$|%|fcfa|cfa|xof))?$/i.test(brut)) return null;
  if (/^\+\d{8,}$/.test(brut)) return null;
  let s = String(v == null ? '' : v).replace(/[\s  ]/g, '').replace(/(?:€|eur|euros?|\$|%|fcfa|cfa|xof)$/i, '').replace(/^(?:€|\$)/, '');
  if (!/^[+-]?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const v1 = s.lastIndexOf(','), p1 = s.lastIndexOf('.');
  if (v1 >= 0 && p1 >= 0) s = v1 > p1 ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (v1 >= 0) s = (s.match(/,/g).length > 1 || /,\d{3}$/.test(s) && !/^[+-]?\d{1,3},\d{3}$/.test(s)) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (p1 >= 0 && s.match(/\./g).length > 1) s = s.replace(/\./g, '');
  const n = +s; return isFinite(n) ? n : null;
}
/* la colonne dite : sa lettre (« C »), ou un titre de la première ligne (sans accent ni casse ; le plus proche) */
function colonne(lignes, dite) {
  const tete = (lignes[0] || []).map(x => plat(x)), d = String(dite || '').trim(), p = plat(d);
  const titre = i => ({ i: i, titre: String(lignes[0][i]), entete: true });
  /* un titre, tel quel */
  if (p && tete.indexOf(p) >= 0) return titre(tete.indexOf(p));
  /* une lettre (« C », « AB ») : la colonne de ce rang, avant tout titre qui commencerait par elle */
  if (/^[A-Za-z]{1,2}$/.test(d)) { const i = rang(d); if (i < Math.max(0, ...lignes.map(l => l.length))) { const t = tete[i] && nombre(lignes[0][i]) === null; return { i: i, titre: t ? String(lignes[0][i]) : '', entete: !!t }; } }
  /* un titre approché (« montants » pour « Montant »), dès trois lettres */
  if (p.length >= 3) { let i = tete.findIndex(x => x && (x.startsWith(p) || p.startsWith(x))); if (i < 0) i = tete.findIndex(x => x && x.includes(p)); if (i >= 0) return titre(i); }
  return null;
}
/* { somme, moyenne, min, max, nombre (de valeurs chiffrées), lignes (de données) } d'une colonne */
function calcul(lignes, col) {
  const l = lignes.slice(col.entete ? 1 : 0), v = l.map(x => nombre(x[col.i])).filter(x => x !== null);
  const somme = v.reduce((a, b) => a + b, 0);
  return { somme: somme, moyenne: v.length ? somme / v.length : null, min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null, nombre: v.length, lignes: l.filter(x => x.some(y => y !== '' && y != null)).length };
}

/* ---- fabriquer un .xlsx : une feuille ; la première ligne en gras et figée si op.entete ---- */
function ecrireXlsx(lignes, op) {
  op = op || {};
  const L = lignes.slice(0, PLAFOND.lignes).map(l => l.slice(0, PLAFOND.colonnes)), nc = Math.max(1, ...L.map(l => l.length));
  const cellule = (v, r, c, gras) => {
    const ref = lettre(c) + (r + 1), n = typeof v === 'number' ? v : op.nombres === false ? null : (typeof v === 'string' && /^\s*[+-]?\d/.test(v) && !/^0\d/.test(v.trim()) ? nombre(v) : null);
    if (v === '' || v == null) return '';
    if (n !== null && !gras) return '<c r="' + ref + '"><v>' + n + '</v></c>';
    return '<c r="' + ref + '" t="inlineStr"' + (gras ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xml(String(v).slice(0, PLAFOND.cellule)) + '</t></is></c>';
  };
  const largeurs = []; for (let c = 0; c < nc; c++) largeurs.push(Math.min(60, Math.max(8, ...L.slice(0, 200).map(l => String(l[c] == null ? '' : l[c]).length + 2))));
  const feuille = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + (op.entete ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '')
    + '<cols>' + largeurs.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>'
    + '<sheetData>' + L.map((l, r) => '<row r="' + (r + 1) + '">' + l.map((v, c) => cellule(v, r, c, !!op.entete && r === 0)).join('') + '</row>').join('') + '</sheetData></worksheet>';
  const nom = xml(String(op.feuille || 'Feuille 1').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Feuille 1');
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + nom + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', feuille]
  ], op.date);
}

/* ---- ajouter une ligne à la première feuille d'un .xlsx, sans toucher au reste ----
   Le classeur est rouvert tel quel (toutes ses pièces, ses styles, ses formules) : seule la feuille gagne une ligne,
   après la dernière qui porte quelque chose. Rend le nouveau fichier et le numéro de la ligne. */
function toutDezipper(b) {
  const l = []; let fin = b.length - 22; while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('ce fichier n\'est pas un classeur Excel lisible');
  let p = b.readUInt32LE(fin + 16); const n = b.readUInt16LE(fin + 10); let total = 0;
  for (let i = 0; i < n && p + 46 <= b.length; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('ce classeur est abîmé');
    const methode = b.readUInt16LE(p + 10), taille = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), el = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), local = b.readUInt32LE(p + 42), nom = b.slice(p + 46, p + 46 + nl).toString('utf8');
    p += 46 + nl + el + cl;
    const d = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), brut = b.slice(d, d + taille);
    if (methode !== 8 && methode !== 0) throw new Error('ce classeur est compressé d\'une façon que je ne sais pas lire');
    const donnees = methode === 8 ? zlib.inflateRawSync(brut, { maxOutputLength: 64e6 }) : Buffer.from(brut);
    total += donnees.length; if (total > 96e6) throw new Error('ce classeur est trop gros pour être modifié ici');
    l.push([nom, donnees]);
  }
  return l;
}
function ajouterLigne(b, cellules) {
  if (!Buffer.isBuffer(b) || b.length > PLAFOND.octets) throw new Error('ce classeur dépasse 8 Mo');
  const pieces = toutDezipper(b), de = n => { const x = pieces.find(y => y[0] === n); return x ? x[1].toString('utf8') : ''; };
  if (pieces.some(x => /vbaProject\.bin$/i.test(x[0]))) throw new Error('ce classeur contient des macros ; je n\'y touche pas');
  const rid = (/<sheet\b[^>]*\br:id="([^"]+)"/.exec(de('xl/workbook.xml')) || [])[1]; let cible = '';
  de('xl/_rels/workbook.xml.rels').replace(/<Relationship\b[^>]*>/g, m => { const id = /\bId="([^"]+)"/.exec(m), t = /\bTarget="([^"]+)"/.exec(m); if (id && t && id[1] === rid) cible = 'xl/' + t[1].replace(/^\/?xl\//, '').replace(/^\//, ''); return m; });
  const piece = pieces.find(x => x[0] === cible); if (!piece) throw new Error('ce classeur n\'a pas de feuille que je sache lire');
  let f = piece[1].toString('utf8'), derniere = 0;
  /* la dernière ligne qui porte une valeur (une ligne vide mais mise en forme ne compte pas) */
  f.replace(/<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g, (m, r, dedans) => { if (/<v\b|<is\b|<f\b/.test(dedans)) derniere = Math.max(derniere, +r); return m; });
  const n = derniere + 1; if (n > 1048576) throw new Error('cette feuille est pleine');
  const ligne = '<row r="' + n + '">' + cellules.slice(0, PLAFOND.colonnes).map((v, c) => {
    if (v === '' || v == null) return '';
    const ref = lettre(c) + n, x = typeof v === 'number' ? v : (/^\s*[+-]?\d/.test(String(v)) && !/^0\d/.test(String(v).trim()) ? nombre(v) : null);
    return x !== null ? '<c r="' + ref + '"><v>' + x + '</v></c>' : '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(String(v).slice(0, PLAFOND.cellule)) + '</t></is></c>';
  }).join('') + '</row>';
  /* une ligne vide du même numéro (mise en forme d'avance) cède sa place ; les suivantes restent après */
  const vide = new RegExp('<row\\b[^>]*\\br="' + n + '"[^>]*(?:/>|>[\\s\\S]*?</row>)');
  if (vide.test(f)) f = f.replace(vide, ligne);
  else if (/<sheetData\s*\/>/.test(f)) f = f.replace(/<sheetData\s*\/>/, '<sheetData>' + ligne + '</sheetData>');
  else {
    /* après la dernière ligne de numéro plus petit */
    let ou = -1; const re = /<row\b[^>]*\br="(\d+)"[^>]*(?:\/>|>[\s\S]*?<\/row>)/g; let m;
    while ((m = re.exec(f))) { if (+m[1] < n) ou = m.index + m[0].length; else break; }
    if (ou < 0) { const i = f.indexOf('<sheetData>'); if (i < 0) throw new Error('cette feuille n\'a pas la forme attendue'); ou = i + 11; }
    f = f.slice(0, ou) + ligne + f.slice(ou);
  }
  /* l'étendue de la feuille, si elle est dite */
  f = f.replace(/<dimension\b[^>]*\bref="([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?"[^>]*\/>/, (m, c1, r1, c2, r2) => { const fin2 = lettre(Math.max(rang(c2 || c1), cellules.length - 1)); return '<dimension ref="' + c1 + r1 + ':' + fin2 + Math.max(+(r2 || r1), n) + '"/>'; });
  piece[1] = Buffer.from(f, 'utf8');
  return { fichier: zip(pieces), ligne: n };
}

/* un nombre dit en français : « 1 234,5 », deux décimales au plus */
const dire = n => { if (n === null || !isFinite(n)) return ''; const a = Math.round(n * 100) / 100, s = Math.abs(a).toFixed(2).replace(/\.?0+$/, ''), parts = s.split('.'); return (a < 0 ? '-' : '') + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (parts[1] ? ',' + parts[1] : ''); };

module.exports = { lireCsv, versCsv, lireXlsx, ecrireXlsx, ajouterLigne, toutDezipper, nombre, colonne, calcul, lettre, rang, dire, PLAFOND };
