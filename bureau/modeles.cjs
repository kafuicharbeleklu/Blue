/* Blue sur le bureau : les modèles de l'entreprise (Word, PowerPoint), remplis sur le poste.

   Un modèle est un document .docx ou .pptx ordinaire, posé dans un dossier
   « Modèles », où des champs s'écrivent entre doubles accolades :
   {{client}}, {{date}}, {{référence}}, {{objet}}… « nouveau devis pour Dupont »
   en fait une copie, ses champs remplis ; le modèle n'est jamais modifié, et
   tout le reste du document (sa mise en page, son en-tête, son logo) est
   gardé tel quel.

   Word coupe parfois un champ en plusieurs morceaux (une faute soulignée, un
   style) : le paragraphe est alors relu d'un trait, et son texte tient dans
   son premier morceau. Un module pur (zlib) : la vérification du bureau le lit
   seul dans Node. */
'use strict';
const { zip } = require('./office.cjs');
const { toutDezipper } = require('./tableur.cjs');

const cle = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const deXml = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&');
const CHAMP = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g;
/* les pièces qui portent du texte : le corps, les en-têtes et pieds de page d'un Word ; les diapositives d'un PowerPoint */
const PIECE = /^(?:word\/(?:document|header\d*|footer\d*)\.xml|ppt\/slides\/slide\d+\.xml)$/;

/* un paragraphe (<w:p> ou <a:p>) : `fn(texte)` rend son nouveau texte ; s'il ne change rien, le paragraphe reste tel quel */
function parParagraphe(piece, fn) {
  return piece.replace(/<(w|a):p\b[^>]*>[\s\S]*?<\/\1:p>/g, p => {
    const noeuds = []; p.replace(/<(?:w|a):t\b[^>]*>([\s\S]*?)<\/(?:w|a):t>/g, (m, t) => { noeuds.push(deXml(t)); return m; });
    const texte = noeuds.join(''); if (!texte.includes('{{')) return p;
    /* chaque morceau d'abord : un champ entier dans un seul morceau garde la mise en forme du paragraphe */
    if (noeuds.every(t => (t.match(/\{\{/g) || []).length === (t.match(CHAMP) || []).length)) { let i = 0; return p.replace(/(<(?:w|a):t\b[^>]*>)([\s\S]*?)(<\/(?:w|a):t>)/g, (m, a, t, z) => a + xml(fn(noeuds[i++])) + z); }
    /* un champ coupé entre deux morceaux : tout le texte dans le premier, les autres vidés */
    const neuf = fn(texte); let premier = true;
    return p.replace(/<((?:w|a):t)\b[^>]*>[\s\S]*?<\/(?:w|a):t>/g, (m, balise) => { if (!premier) return '<' + balise + '></' + balise + '>'; premier = false; return '<' + balise + (balise === 'w:t' ? ' xml:space="preserve"' : '') + '>' + xml(neuf) + '</' + balise + '>'; });
  });
}
/* les champs d'un modèle, tels qu'écrits, une fois chacun */
function champs(b) {
  const l = [];
  for (const [nom, donnees] of toutDezipper(b)) if (PIECE.test(nom)) parParagraphe(donnees.toString('utf8'), t => { let m; const re = new RegExp(CHAMP.source, 'g'); while ((m = re.exec(t))) if (!l.some(x => cle(x) === cle(m[1]))) l.push(m[1].trim()); return t; });
  return l;
}
/* une copie du modèle, ses champs remplis : `valeurs` = { champ: texte } (les noms comparés sans accent ni casse) ;
   rend le fichier, les champs remplis et ceux restés tels quels */
function remplir(b, valeurs) {
  const v = new Map(Object.keys(valeurs || {}).map(k => [cle(k), String(valeurs[k]).slice(0, 2000)])), remplis = [], restants = [];
  const pieces = toutDezipper(b).map(([nom, donnees]) => PIECE.test(nom) ? [nom, Buffer.from(parParagraphe(donnees.toString('utf8'), t => t.replace(new RegExp(CHAMP.source, 'g'), (m, c) => {
    const k = cle(c); if (v.has(k)) { if (!remplis.includes(k)) remplis.push(k); return v.get(k); } if (!restants.some(x => cle(x) === k)) restants.push(c.trim()); return m;
  })), 'utf8')] : [nom, donnees]);
  return { fichier: zip(pieces), remplis: remplis, restants: restants };
}

module.exports = { champs, remplir, cle };
