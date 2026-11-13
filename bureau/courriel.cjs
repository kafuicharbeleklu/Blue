/* Blue sur le bureau : un courriel préparé sur le poste, avec ses pièces jointes.

   Blue n'envoie rien lui-même et n'a pas de compte de messagerie : après sa
   carte, la messagerie de la personne s'ouvre sur le message déjà écrit, et
   c'est elle qui l'envoie. Sans pièce jointe, une adresse « mailto: » (les
   destinataires, l'objet, le texte), que toute messagerie comprend. Avec des
   pièces jointes, qu'un « mailto: » ne sait pas porter, un fichier .eml : le
   message entier (MIME), marqué « X-Unsent: 1 » pour s'ouvrir comme un
   brouillon à envoyer (Outlook, Thunderbird, Mail d'Apple).

   `valide(o)` (le processus principal) refuse ce qui n'a pas la forme d'un
   message : des adresses, un objet, un texte, des fichiers désignés par leur
   dossier permis et leur chemin. `lien(m)` écrit l'adresse « mailto: »,
   `eml(m, pieces)` le fichier ; `typeDe(nom)` le type d'une pièce jointe.
   Un module pur : la vérification du bureau le lit seul dans Node. */
'use strict';
const ADRESSE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/;
const PLAFOND = { adresses: 20, objet: 200, corps: 20000, pieces: 5, octets: 15e6 };

function valide(o) {
  const refus = () => { throw new Error('courriel refusé'); };
  if (!o || typeof o !== 'object' || !Array.isArray(o.a) || !Array.isArray(o.pieces) || typeof o.objet !== 'string' || typeof o.corps !== 'string') refus();
  if (o.a.length > PLAFOND.adresses || o.pieces.length > PLAFOND.pieces || o.objet.length > PLAFOND.objet || o.corps.length > PLAFOND.corps) refus();
  const vus = new Set(), a = [];
  o.a.forEach(x => { if (typeof x !== 'string' || x.length > 254 || !ADRESSE.test(x)) refus(); const k = x.toLowerCase(); if (!vus.has(k)) { vus.add(k); a.push(x); } });
  const pieces = o.pieces.map(p => { if (!p || typeof p !== 'object' || !Number.isInteger(p.r) || p.r < 0 || typeof p.p !== 'string' || !p.p) refus(); return { r: p.r, p: p.p }; });
  return {
    a: a, pieces: pieces,
    /* l'objet tient sur une ligne ; le texte garde ses lignes, sans autre caractère de commande */
    objet: o.objet.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim(),
    corps: o.corps.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()
  };
}

/* « mailto: » : les adresses séparées par des virgules, l'objet et le texte encodés (les sauts de ligne en %0D%0A) */
function lien(m) {
  const q = [];
  if (m.objet) q.push('subject=' + encodeURIComponent(m.objet));
  if (m.corps) q.push('body=' + encodeURIComponent(m.corps.replace(/\n/g, '\r\n')));
  return 'mailto:' + m.a.map(x => encodeURIComponent(x).replace(/%40/g, '@')).join(',') + (q.length ? '?' + q.join('&') : '');
}

const TYPES = { txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/html', htm: 'text/html', json: 'application/json', xml: 'application/xml', pdf: 'application/pdf', ics: 'text/calendar', zip: 'application/zip',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', mp4: 'video/mp4',
  doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint', rtf: 'application/rtf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation' };
const typeDe = nom => TYPES[(/\.([A-Za-z0-9]+)$/.exec(String(nom)) || [, ''])[1].toLowerCase()] || 'application/octet-stream';

const ASCII = /^[\x20-\x7e]*$/;
/* un mot d'en-tête qui n'est pas en ASCII : des « mots encodés » (RFC 2047) de 45 octets au plus, sans couper un caractère */
function motEncode(s) {
  if (ASCII.test(s)) return s;
  const l = []; let cur = '', n = 0;
  for (const c of s) { const o = Buffer.byteLength(c, 'utf8'); if (n + o > 45) { l.push(cur); cur = ''; n = 0; } cur += c; n += o; }
  if (cur) l.push(cur);
  return l.map(x => '=?UTF-8?B?' + Buffer.from(x, 'utf8').toString('base64') + '?=').join('\r\n ');
}
const cite = s => '"' + String(s).replace(/[\\"]/g, '\\$&') + '"';
const base64 = b => (b.toString('base64').match(/.{1,76}/g) || []).join('\r\n');
/* le message entier ; `pieces` : [{ nom, donnees (Buffer) }] ; op.borne et op.date pour les essais */
function eml(m, pieces, op) {
  op = op || {};
  const borne = '----=_Blue_' + (op.borne || Math.random().toString(36).slice(2) + Date.now().toString(36));
  const tete = ['X-Unsent: 1'];
  if (m.a.length) tete.push('To: ' + m.a.join(',\r\n '));
  tete.push('Subject: ' + motEncode(m.objet || ''), 'Date: ' + (op.date instanceof Date ? op.date : new Date()).toUTCString().replace('GMT', '+0000'), 'MIME-Version: 1.0', 'Content-Type: multipart/mixed;\r\n boundary="' + borne + '"');
  const parts = ['--' + borne + '\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + base64(Buffer.from((m.corps || '').replace(/\n/g, '\r\n') + '\r\n', 'utf8'))];
  for (const p of pieces || []) {
    const nom = String(p.nom).replace(/[\u0000-\u001f\u007f]/g, ' '), simple = ASCII.test(nom);
    parts.push('--' + borne + '\r\nContent-Type: ' + typeDe(nom) + ';\r\n name=' + (simple ? cite(nom) : '"' + motEncode(nom) + '"')
      + '\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment;\r\n filename=' + (simple ? cite(nom) : '"' + motEncode(nom) + '";\r\n filename*=UTF-8\'\'' + encodeURIComponent(nom).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()))
      + '\r\n\r\n' + base64(p.donnees));
  }
  return tete.join('\r\n') + '\r\n\r\n' + parts.join('\r\n') + '\r\n--' + borne + '--\r\n';
}

module.exports = { valide: valide, lien: lien, eml: eml, typeDe: typeDe, PLAFOND: PLAFOND };
