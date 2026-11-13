/* Blue sur le bureau : un document Word (.docx) ou une présentation PowerPoint
   (.pptx), fabriqués sur le poste, sans dépendance.

   Le texte donné (ce que la personne écrit, un fichier .txt ou .md, ce qu'elle
   a copié) se lit comme un Markdown simple : « # Titre », « ## Partie »,
   « - un point », « 1. une étape », un tableau « | a | b | », du **gras** et
   de l'*italique* ; le reste fait des paragraphes. `plan(texte)` le range en
   blocs ; `docx(blocs, op)` et `pptx(blocs, op)` rendent le fichier (un
   Buffer) : une archive zip de pièces XML, celles qu'Office attend, écrites
   ici. `resume(blocs, type)` dit ce qu'il contiendra (pour la carte).

   Un Word : le premier titre fait le titre du document, les autres ses
   parties (les styles de titre de Word, pour le volet de navigation et une
   table des matières), des listes à puces et numérotées, des tableaux. Un
   PowerPoint : une diapositive de titre, puis une par titre, ses points en
   liste ; une diapositive trop pleine se poursuit sur la suivante.

   Un module pur (zlib de Node seulement) : le processus principal l'appelle
   après la carte, la vérification du bureau le lit seul dans Node. Rien ne
   part : tout se fait sur le poste. */
'use strict';
const zlib = require('zlib');

const X = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/* ---- le texte, rangé en blocs ----
   { t: 'h', n (1 à 3), x } un titre ; { t: 'p', x } un paragraphe ; { t: 'puce', n (0 ou 1), x } ;
   { t: 'num', x } ; { t: 'table', lignes: [[cellule…]…] } (la première ligne est l'en-tête) */
const PLAFOND = { texte: 200000, blocs: 5000, lignes: 200, colonnes: 12 };
function plan(texte) {
  const L = String(texte == null ? '' : texte).slice(0, PLAFOND.texte).replace(/\r\n?/g, '\n').split('\n'), B = []; let para = [];
  const vider = () => { if (para.length) { B.push({ t: 'p', x: para.join(' ') }); para = []; } };
  const tableau = s => /^\|.*\|$/.test(s);
  for (let i = 0; i < L.length && B.length < PLAFOND.blocs; i++) {
    const l = L[i], s = l.trim(); let m;
    if (!s) { vider(); continue; }
    if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(s)) && m[2]) { vider(); B.push({ t: 'h', n: Math.min(3, m[1].length), x: m[2] }); continue; }
    /* un titre souligné (« === » ou « --- » sur la ligne d'après) */
    if (!para.length && i + 1 < L.length && /^(?:={3,}|-{3,})$/.test(L[i + 1].trim()) && !/^(?:[-*•–]\s|\d{1,3}[.)]\s|\|)/.test(s)) { B.push({ t: 'h', n: L[i + 1].trim()[0] === '=' ? 1 : 2, x: s }); i++; continue; }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(s)) { vider(); continue; }
    if ((m = /^(\s*)[-*•–]\s+(.+)$/.exec(l))) { vider(); B.push({ t: 'puce', n: m[1].replace(/\t/g, '  ').length >= 2 ? 1 : 0, x: m[2].trim() }); continue; }
    if ((m = /^\s*\d{1,3}[.)]\s+(.+)$/.exec(l))) { vider(); B.push({ t: 'num', x: m[1].trim() }); continue; }
    if (tableau(s)) {
      vider(); const lignes = [];
      while (i < L.length && tableau(L[i].trim())) { const c = L[i].trim().slice(1, -1).split('|').map(x => x.trim()).slice(0, PLAFOND.colonnes); if (!c.every(x => /^:?-{2,}:?$/.test(x)) && lignes.length < PLAFOND.lignes) lignes.push(c); i++; }
      i--; if (lignes.length) { const n = Math.max(...lignes.map(c => c.length)); B.push({ t: 'table', lignes: lignes.map(c => c.concat(new Array(n - c.length).fill(''))) }); }
      continue;
    }
    para.push(s);
  }
  vider(); return B;
}
/* le gras et l'italique d'une ligne : [{ x, g, i }] ; un lien « [texte](adresse) » garde son texte et son adresse */
function morceaux(x) {
  const t = String(x == null ? '' : x).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)').replace(/`([^`]+)`/g, '$1'), l = [];
  const re = /\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|(?:^|(?<=\s))_([^_\s][^_]*)_(?=$|[\s.,;:!?)])/g; let d = 0, m;
  while ((m = re.exec(t))) { if (m.index > d) l.push({ x: t.slice(d, m.index) }); l.push(m[1] || m[2] ? { x: m[1] || m[2], g: true } : { x: m[3] || m[4], i: true }); d = m.index + m[0].length; }
  if (d < t.length) l.push({ x: t.slice(d) });
  return l.length ? l : [{ x: '' }];
}
const brut = x => morceaux(x).map(m => m.x).join('');
/* le titre du document : celui qu'on donne, sinon son premier titre */
const titreDe = (blocs, op) => String(op && op.titre || (blocs.find(b => b.t === 'h') || {}).x || '').trim();

/* ---- une archive zip (déflation, noms en UTF-8) ---- */
function zip(entrees, date) {
  const d = date instanceof Date ? date : new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), jour = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const locaux = [], centraux = []; let p = 0;
  for (const [nom, contenu] of entrees) {
    const donnees = Buffer.isBuffer(contenu) ? contenu : Buffer.from(String(contenu), 'utf8'), comp = zlib.deflateRawSync(donnees, { level: 9 }), n = Buffer.from(nom, 'utf8'), crc = zlib.crc32(donnees);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(8, 8); l.writeUInt16LE(heure, 10); l.writeUInt16LE(jour, 12); l.writeUInt32LE(crc, 14); l.writeUInt32LE(comp.length, 18); l.writeUInt32LE(donnees.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(heure, 12); c.writeUInt16LE(jour, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(donnees.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(p, 42);
    locaux.push(l, n, comp); centraux.push(c, n); p += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(centraux), fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entrees.length, 8); fin.writeUInt16LE(entrees.length, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(p, 16);
  return Buffer.concat(locaux.concat([cd, fin]));
}
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships', DOC_RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = l => TETE + '<Relationships xmlns="' + RELS + '">' + l.map(([id, type, cible]) => '<Relationship Id="' + id + '" Type="' + type + '" Target="' + cible + '"/>').join('') + '</Relationships>';
const types = l => TETE + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
  + l.map(([piece, type]) => '<Override PartName="' + piece + '" ContentType="' + type + '"/>').join('') + '</Types>';
const proprietes = (titre, date) => { const d = (date instanceof Date ? date : new Date()).toISOString().replace(/\.\d+Z$/, 'Z'); return TETE + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + X(titre) + '</dc:title><dc:creator>Blue</dc:creator><cp:lastModifiedBy>Blue</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">' + d + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + d + '</dcterms:modified></cp:coreProperties>'; };
const T_PROPRIETES = 'application/vnd.openxmlformats-package.core-properties+xml', R_PROPRIETES = RELS + '/metadata/core-properties';
/* la couleur des titres : le bleu de Blue, sobre ; op.couleur (six chiffres hexadécimaux) la change */
const couleurDe = op => /^[0-9a-f]{6}$/i.test(op && op.couleur || '') ? op.couleur.toUpperCase() : '1742C4';

/* ---- Word ---- */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', W_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const lettres = (x, gras) => morceaux(x).map(m => '<w:r>' + (m.g || m.i || gras ? '<w:rPr>' + (m.g || gras ? '<w:b/><w:bCs/>' : '') + (m.i ? '<w:i/><w:iCs/>' : '') + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + X(m.x) + '</w:t></w:r>').join('');
const para = (x, style, plus, gras) => '<w:p>' + (style || plus ? '<w:pPr>' + (style ? '<w:pStyle w:val="' + style + '"/>' : '') + (plus || '') + '</w:pPr>' : '') + lettres(x, gras) + '</w:p>';
function docx(blocs, op) {
  op = op || {};
  const couleur = couleurDe(op), corps = [], listes = []; let titrePose = false, liste = 0, avant = '';
  if (op.titre) { corps.push(para(op.titre, 'Title')); titrePose = true; }
  for (const b of blocs) {
    if (b.t === 'h') {
      /* le premier « # » fait le titre du document ; les suivants, ses parties */
      if (b.n === 1 && !titrePose && !corps.length) { corps.push(para(b.x, 'Title')); titrePose = true; }
      else corps.push(para(b.x, 'Heading' + b.n));
    } else if (b.t === 'p') corps.push(para(b.x));
    else if (b.t === 'puce') corps.push(para(b.x, 'ListParagraph', '<w:numPr><w:ilvl w:val="' + (b.n ? 1 : 0) + '"/><w:numId w:val="1"/></w:numPr>'));
    else if (b.t === 'num') {
      /* chaque liste numérotée repart de 1 : la sienne */
      if (avant !== 'num') { liste = 2 + listes.length; listes.push(liste); }
      corps.push(para(b.x, 'ListParagraph', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="' + liste + '"/></w:numPr>'));
    } else if (b.t === 'table') {
      const n = b.lignes[0].length, large = Math.floor(9070 / n);
      corps.push('<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>' + '<w:gridCol w:w="' + large + '"/>'.repeat(n) + '</w:tblGrid>'
        + b.lignes.map((l, i) => '<w:tr>' + (i ? '' : '<w:trPr><w:tblHeader/></w:trPr>') + l.map(c => '<w:tc><w:tcPr><w:tcW w:w="' + large + '" w:type="dxa"/>' + (i ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="E8EDFB"/>') + '</w:tcPr>' + para(c, null, '<w:spacing w:before="40" w:after="40"/>', !i) + '</w:tc>').join('') + '</w:tr>').join('') + '</w:tbl>' + para(''));
    }
    avant = b.t;
  }
  if (!corps.length) corps.push(para(''));
  const document = TETE + '<w:document xmlns:w="' + W + '" xmlns:r="' + DOC_RELS + '"><w:body>' + corps.join('')
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
  const police = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>';
  const titre = (id, nom, niveau, taille, avantP, apres) => '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + nom + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="' + (niveau < 0 ? 10 : 9) + '"/><w:qFormat/><w:pPr>' + (niveau < 0 ? '' : '<w:keepNext/><w:keepLines/>') + '<w:spacing w:before="' + avantP + '" w:after="' + apres + '"/>' + (niveau < 0 ? '<w:contextualSpacing/>' : '<w:outlineLvl w:val="' + niveau + '"/>') + '</w:pPr><w:rPr>' + (niveau < 0 ? '' : '<w:b/><w:bCs/>') + '<w:color w:val="' + couleur + '"/><w:sz w:val="' + taille + '"/><w:szCs w:val="' + taille + '"/></w:rPr></w:style>';
  const bord = n => '<w:' + n + ' w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>';
  const styles = TETE + '<w:styles xmlns:w="' + W + '"><w:docDefaults><w:rPrDefault><w:rPr>' + police + '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR" w:eastAsia="fr-FR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + titre('Title', 'Title', -1, 52, 0, 280) + titre('Heading1', 'heading 1', 0, 32, 360, 120) + titre('Heading2', 'heading 2', 1, 26, 280, 100) + titre('Heading3', 'heading 3', 2, 24, 240, 80)
    + '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style>'
    + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
    + '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/><w:tblPr><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(bord).join('') + '</w:tblBorders></w:tblPr></w:style></w:styles>';
  const niveau = (i, format, texte, gauche) => '<w:lvl w:ilvl="' + i + '"><w:start w:val="1"/><w:numFmt w:val="' + format + '"/><w:lvlText w:val="' + texte + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' + gauche + '" w:hanging="360"/></w:pPr></w:lvl>';
  const numerotation = TETE + '<w:numbering xmlns:w="' + W + '"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' + niveau(0, 'bullet', '•', 720) + niveau(1, 'bullet', '–', 1440) + '</w:abstractNum>'
    + '<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>' + niveau(0, 'decimal', '%1.', 720) + '</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>'
    + listes.map(n => '<w:num w:numId="' + n + '"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>').join('') + '</w:numbering>';
  return zip([
    ['[Content_Types].xml', types([['/word/document.xml', W_TYPE + 'document.main+xml'], ['/word/styles.xml', W_TYPE + 'styles+xml'], ['/word/numbering.xml', W_TYPE + 'numbering+xml'], ['/docProps/core.xml', T_PROPRIETES]])],
    ['_rels/.rels', rels([['rId1', DOC_RELS + '/officeDocument', 'word/document.xml'], ['rId2', R_PROPRIETES, 'docProps/core.xml']])],
    ['word/document.xml', document], ['word/_rels/document.xml.rels', rels([['rId1', DOC_RELS + '/styles', 'styles.xml'], ['rId2', DOC_RELS + '/numbering', 'numbering.xml']])],
    ['word/styles.xml', styles], ['word/numbering.xml', numerotation], ['docProps/core.xml', proprietes(titreDe(blocs, op), op.date)]
  ], op.date);
}

/* ---- PowerPoint ----
   Les diapositives : celle du titre (le titre du document, puis sa première phrase ou la date), puis une par titre
   « # » ou « ## » ; un « ### », un paragraphe, un point, une étape ou une ligne de tableau font une ligne ; au-delà
   de ce qui tient (le compte des lignes, mesurées à 62 caractères), la diapositive se poursuit sur la suivante. */
const LIGNES = 9, LARGEUR = 62;
function diapositives(blocs, op) {
  op = op || {};
  const titre = titreDe(blocs, op) || 'Présentation', l = []; let d = null, sous = '', vu = !!op.titre, n = 0;
  const ouvrir = t => { d = { titre: t, lignes: [], poids: 0 }; l.push(d); };
  const ligne = (x, niveau, style) => {
    const p = Math.max(1, Math.ceil(brut(x).length / (LARGEUR - (niveau ? 6 : 0))));
    if (!d) ouvrir(titre);
    else if (d.poids && d.poids + p > LIGNES) ouvrir(d.titre.replace(/ \(suite\)$/, '') + ' (suite)');
    d.lignes.push({ x: x, n: niveau || 0, s: style || 'puce' }); d.poids += p;
  };
  for (const b of blocs) {
    if (b.t === 'h' && b.n === 1 && !vu && !l.length) { vu = true; continue; }
    if (b.t === 'h' && b.n <= 2) { ouvrir(b.x); n = 0; continue; }
    /* la phrase qui suit le titre du document, avant toute partie : son sous-titre */
    if (b.t === 'p' && !d && !sous && brut(b.x).length <= 140) { sous = b.x; continue; }
    if (b.t === 'h') ligne(b.x, 0, 'gras');
    else if (b.t === 'p') ligne(b.x, 0, 'texte');
    else if (b.t === 'puce') ligne(b.x, b.n, 'puce');
    else if (b.t === 'num') ligne((++n) + '. ' + b.x, 0, 'texte');
    else if (b.t === 'table') b.lignes.forEach((c, i) => ligne(c.filter(Boolean).join('  ·  '), 0, i ? 'texte' : 'gras'));
    if (b.t !== 'num') n = 0;
  }
  return { titre: titre, sous: sous, pages: l.slice(0, 200) };
}
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main', P = 'http://schemas.openxmlformats.org/presentationml/2006/main', P_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.';
const NS = ' xmlns:a="' + A + '" xmlns:r="' + DOC_RELS + '" xmlns:p="' + P + '"';
const GROUPE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const cadre = (x, y, l, h) => '<p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + l + '" cy="' + h + '"/></a:xfrm></p:spPr>';
/* une zone réservée (le titre, le texte) : son numéro, son nom, son genre, sa place si elle en change, ses paragraphes */
const zone = (id, nom, genre, place, paragraphes) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nom + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph' + genre + '/></p:nvPr></p:nvSpPr>' + (place || '<p:spPr/>') + '<p:txBody><a:bodyPr/><a:lstStyle/>' + paragraphes + '</p:txBody></p:sp>';
const bande = (id, x, y, l, h) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Bande"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + l + '" cy="' + h + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent1"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="fr-FR"/></a:p></p:txBody></p:sp>';
const traits = (x, gras) => morceaux(x).map(m => '<a:r><a:rPr lang="fr-FR"' + (m.g || gras ? ' b="1"' : '') + (m.i ? ' i="1"' : '') + ' dirty="0"/><a:t>' + X(m.x) + '</a:t></a:r>').join('');
const ligneP = o => '<a:p>' + (o.s === 'puce' ? (o.n ? '<a:pPr lvl="1"/>' : '') : '<a:pPr marL="0" indent="0"><a:buNone/></a:pPr>') + traits(o.x, o.s === 'gras') + '</a:p>';
const modele = d => '<a:p><a:r><a:rPr lang="fr-FR"/><a:t>' + d + '</a:t></a:r></a:p>';
function pptx(blocs, op) {
  op = op || {};
  const couleur = couleurDe(op), D = diapositives(blocs, op), date = op.date instanceof Date ? op.date : new Date();
  const sous = D.sous || date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const pages = [TETE + '<p:sld' + NS + '><p:cSld><p:spTree>' + GROUPE + zone(2, 'Titre 1', ' type="ctrTitle"', '', '<a:p>' + traits(D.titre) + '</a:p>') + zone(3, 'Sous-titre 2', ' type="subTitle" idx="1"', '', '<a:p>' + traits(sous) + '</a:p>') + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>']
    .concat(D.pages.map(d => TETE + '<p:sld' + NS + '><p:cSld><p:spTree>' + GROUPE + zone(2, 'Titre 1', ' type="title"', '', '<a:p>' + traits(d.titre) + '</a:p>') + zone(3, 'Texte 2', ' idx="1"', '', d.lignes.length ? d.lignes.map(ligneP).join('') : '<a:p><a:endParaRPr lang="fr-FR" dirty="0"/></a:p>') + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'));
  const srgb = (n, v) => '<a:' + n + '><a:srgbClr val="' + v + '"/></a:' + n + '>';
  const theme = TETE + '<a:theme xmlns:a="' + A + '" name="Blue"><a:themeElements><a:clrScheme name="Blue"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>'
    + srgb('dk2', '1B2A4A') + srgb('lt2', 'EEF2FB') + srgb('accent1', couleur) + srgb('accent2', '238BFF') + srgb('accent3', '2FB67C') + srgb('accent4', 'B9A1FF') + srgb('accent5', 'FFB52F') + srgb('accent6', 'E5484D') + srgb('hlink', couleur) + srgb('folHlink', '6B4FBB') + '</a:clrScheme>'
    + '<a:fontScheme name="Blue"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>'
    + '<a:fmtScheme name="Blue"><a:fillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3) + '</a:fillStyleLst><a:lnStyleLst>' + [6350, 12700, 19050].map(w => '<a:ln w="' + w + '" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>').join('') + '</a:lnStyleLst>'
    + '<a:effectStyleLst>' + '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3) + '</a:effectStyleLst><a:bgFillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3) + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
  const texteDe = (taille, coul, grasse, police) => '<a:defRPr sz="' + taille + '"' + (grasse ? ' b="1"' : '') + ' kern="1200"><a:solidFill><a:schemeClr val="' + coul + '"/></a:solidFill><a:latin typeface="+' + police + '-lt"/><a:ea typeface="+' + police + '-ea"/><a:cs typeface="+' + police + '-cs"/></a:defRPr>';
  const corpsDe = (n, marge, taille) => '<a:lvl' + n + 'pPr marL="' + marge + '" indent="-285750" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="' + (n === 1 ? 1000 : 500) + '"/></a:spcBef><a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="' + (n === 1 ? '•' : '–') + '"/>' + texteDe(taille, 'tx1', false, 'mn') + '</a:lvl' + n + 'pPr>';
  const maitre = TETE + '<p:sldMaster' + NS + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + GROUPE + bande(4, 0, 0, 12192000, 137160)
    + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="762000" y="457200"/><a:ext cx="10668000" cy="1143000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + modele('Le titre') + '</p:txBody></p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Texte"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="762000" y="1752600"/><a:ext cx="10668000" cy="4419600"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + modele('Le texte') + '</p:txBody></p:sp>'
    + '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
    + '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/></p:sldLayoutIdLst>'
    + '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/>' + texteDe(3600, 'tx2', true, 'mj') + '</a:lvl1pPr></p:titleStyle>'
    + '<p:bodyStyle>' + corpsDe(1, 285750, 2400) + corpsDe(2, 742950, 2000) + '</p:bodyStyle><p:otherStyle><a:defPPr><a:defRPr lang="fr-FR"/></a:defPPr></p:otherStyle></p:txStyles></p:sldMaster>';
  const disposition = (genre, nom, zones) => TETE + '<p:sldLayout' + NS + ' type="' + genre + '" preserve="1"><p:cSld name="' + nom + '"><p:spTree>' + GROUPE + zones + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  const dispoTitre = disposition('title', 'Diapositive de titre', bande(4, 762000, 3886200, 1371600, 68580)
    + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="ctrTitle"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="762000" y="1600200"/><a:ext cx="10668000" cy="2133600"/></a:xfrm></p:spPr><p:txBody><a:bodyPr anchor="b"><a:normAutofit/></a:bodyPr><a:lstStyle><a:lvl1pPr algn="l"><a:defRPr sz="5400" b="1"/></a:lvl1pPr></a:lstStyle>' + modele('Le titre') + '</p:txBody></p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Sous-titre 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="subTitle" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="762000" y="4114800"/><a:ext cx="10668000" cy="1219200"/></a:xfrm></p:spPr><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="l"><a:buNone/><a:defRPr sz="2400"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle>' + modele('Le sous-titre') + '</p:txBody></p:sp>');
  const dispoTexte = disposition('obj', 'Titre et texte', zone(2, 'Titre 1', ' type="title"', '', modele('Le titre')) + zone(3, 'Texte 2', ' idx="1"', '', modele('Le texte')));
  const presentation = TETE + '<p:presentation' + NS + ' saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + pages.map((x, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (3 + i) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  const pieces = [
    ['[Content_Types].xml', types([['/ppt/presentation.xml', P_TYPE + 'presentation.main+xml'], ['/ppt/slideMasters/slideMaster1.xml', P_TYPE + 'slideMaster+xml'], ['/ppt/slideLayouts/slideLayout1.xml', P_TYPE + 'slideLayout+xml'], ['/ppt/slideLayouts/slideLayout2.xml', P_TYPE + 'slideLayout+xml'], ['/ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml']]
      .concat(pages.map((x, i) => ['/ppt/slides/slide' + (i + 1) + '.xml', P_TYPE + 'slide+xml'])).concat([['/docProps/core.xml', T_PROPRIETES]]))],
    ['_rels/.rels', rels([['rId1', DOC_RELS + '/officeDocument', 'ppt/presentation.xml'], ['rId2', R_PROPRIETES, 'docProps/core.xml']])],
    ['ppt/presentation.xml', presentation],
    ['ppt/_rels/presentation.xml.rels', rels([['rId1', DOC_RELS + '/slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', DOC_RELS + '/theme', 'theme/theme1.xml']].concat(pages.map((x, i) => ['rId' + (3 + i), DOC_RELS + '/slide', 'slides/slide' + (i + 1) + '.xml'])))],
    ['ppt/slideMasters/slideMaster1.xml', maitre],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', DOC_RELS + '/slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', DOC_RELS + '/slideLayout', '../slideLayouts/slideLayout2.xml'], ['rId3', DOC_RELS + '/theme', '../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', dispoTitre], ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', DOC_RELS + '/slideMaster', '../slideMasters/slideMaster1.xml']])],
    ['ppt/slideLayouts/slideLayout2.xml', dispoTexte], ['ppt/slideLayouts/_rels/slideLayout2.xml.rels', rels([['rId1', DOC_RELS + '/slideMaster', '../slideMasters/slideMaster1.xml']])],
    ['ppt/theme/theme1.xml', theme]
  ];
  pages.forEach((x, i) => pieces.push(['ppt/slides/slide' + (i + 1) + '.xml', x], ['ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', rels([['rId1', DOC_RELS + '/slideLayout', '../slideLayouts/slideLayout' + (i ? 2 : 1) + '.xml']])]));
  pieces.push(['docProps/core.xml', proprietes(D.titre, op.date)]);
  return zip(pieces, op.date);
}

/* ce que le fichier contiendra, dit sur la carte */
function resume(blocs, type, op) {
  const n = (k, s, p) => k + ' ' + (k > 1 ? p : s), c = t => blocs.filter(b => b.t === t).length;
  if (type === 'pptx') { const D = diapositives(blocs, op); return n(D.pages.length + 1, 'diapositive', 'diapositives') + ' : « ' + D.titre + ' »' + (D.pages.length ? ', puis ' + D.pages.slice(0, 3).map(d => '« ' + d.titre + ' »').join(', ') + (D.pages.length > 3 ? '…' : '') : ''); }
  const l = [[c('h'), 'titre', 'titres'], [c('p'), 'paragraphe', 'paragraphes'], [c('puce') + c('num'), 'point de liste', 'points de liste'], [c('table'), 'tableau', 'tableaux']].filter(x => x[0]).map(x => n(x[0], x[1], x[2]));
  return l.length ? l.join(', ') : 'vide';
}

module.exports = { plan: plan, morceaux: morceaux, docx: docx, pptx: pptx, diapositives: diapositives, resume: resume, zip: zip, titreDe: titreDe };
