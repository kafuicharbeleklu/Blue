/* Ce qu'il garde de ce qui a été copié (03/12/2026, l'idée 6 ; le propriétaire : « je valide toutes tes suggestions »).

   Le processus principal regarde le texte du presse-papiers chaque seconde, tant que Blue tourne (jamais une image), et
   en garde les dix derniers, en mémoire seulement : jamais sur le disque, jamais vers une IA. Ce que le masquage de base
   du cœur masquerait comme un secret ne se garde pas : une clé (d'API, un jeton, une clé privée), un numéro de carte, un
   IBAN ; ni une ligne qui ressemble à un mot de passe (sans espace, de 8 à 64 caractères, mêlant lettres, chiffres et
   symboles ; une adresse web, de courriel ou un chemin n'en sont pas). Module pur, vérifié seul dans Node. */
'use strict';

const PLAFOND = 10, LONGUEUR = 4000;
/* une clé : les préfixes connus (comme DETECTEURS dans src/blue.js), un JWT, une clé privée, 32 chiffres hexadécimaux
   ou plus, ou 32 caractères ou plus qui ont l'air tirés au hasard (pas un nom collé comme RapportAnnuel2026VersionFinale) */
const PREFIXES = /(?:^|[^A-Za-z0-9])(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abposr]-[\w-]{10,}|nvapi-[\w-]{20,}|AQ\.[\w.-]{20,}|glpat-[\w-]{20,}|eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,})/;
const CLE_PRIVEE = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const HEX = /(?:^|[^0-9A-Fa-f])[0-9a-fA-F]{32,}(?![0-9A-Fa-f])/;
function auHasard(t) {
  const m = String(t).match(/[A-Za-z0-9+/_=-]{32,}/g) || [];
  return m.some(x => {
    if (!/[0-9]/.test(x) || !/[a-z]/.test(x) || !/[A-Z]/.test(x)) return false;
    /* un mot collé change rarement de sorte de caractère ; une clé, sans cesse */
    let k = 0; const sorte = c => /[a-z]/.test(c) ? 1 : /[A-Z]/.test(c) ? 2 : /[0-9]/.test(c) ? 3 : 4;
    for (let i = 1; i < x.length; i++) if (sorte(x[i]) !== sorte(x[i - 1])) k++;
    return k / x.length > 0.3;
  });
}
const estCle = t => PREFIXES.test(t) || CLE_PRIVEE.test(t) || HEX.test(t) || auHasard(t);
/* un numéro de carte : 13 à 19 chiffres (des espaces ou des tirets entre eux), Luhn, et les premiers chiffres d'un réseau
   pour cette longueur (un SIRET n'en est pas un) */
function luhn(d) { let s = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; }
function reseau(d) {
  const n = d.length, p2 = +d.slice(0, 2), p4 = +d.slice(0, 4), p3 = +d.slice(0, 3);
  if (d[0] === '4') return n === 13 || n === 16 || n === 19;
  if ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720)) return n === 16;
  if (p2 === 34 || p2 === 37) return n === 15;
  if (p4 === 6011 || p2 === 65 || (p3 >= 644 && p3 <= 649)) return n >= 16 && n <= 19;
  if (p2 === 35 || p2 === 62) return n >= 16 && n <= 19;
  if (p2 === 36 || p2 === 38 || (p3 >= 300 && p3 <= 305)) return n === 14;
  return false;
}
function estCarte(t) {
  const re = /(?:^|[^\d])(\d(?:[ -]?\d){12,18})(?!\d)/g; let m;
  while ((m = re.exec(t))) { const d = m[1].replace(/[ -]/g, ''); if (d.length >= 13 && d.length <= 19 && luhn(d) && reseau(d)) return true; }
  return false;
}
/* un IBAN : deux lettres, deux chiffres, puis 11 à 30 lettres ou chiffres (des espaces permis), modulo 97 */
function estIban(t) {
  const re = /(?:^|[^A-Za-z0-9])([A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30})(?![A-Za-z0-9])/g; let m;
  while ((m = re.exec(String(t).toUpperCase()))) {
    const c = m[1].replace(/ /g, ''), r = (c.slice(4) + c.slice(0, 4)).replace(/[A-Z]/g, x => String(x.charCodeAt(0) - 55));
    let reste = 0; for (const ch of r) reste = (reste * 10 + +ch) % 97;
    if (reste === 1) return true;
  }
  return false;
}
/* une ligne qui ressemble à un mot de passe : une seule ligne, sans espace, de 8 à 64 caractères, avec une lettre, un
   chiffre et un symbole ; une adresse web ou de courriel, un chemin ne le sont pas */
function estMotDePasse(t) {
  const x = String(t).trim();
  if (x.length < 8 || x.length > 64 || /\s/.test(x)) return false;
  if (/^(?:https?:\/\/|www\.)/i.test(x) || /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(x) || /^(?:[A-Za-z]:\\|\\\\|\/|~\/)/.test(x)) return false;
  return /\p{L}/u.test(x) && /\d/.test(x) && /[^\p{L}\p{N}]/u.test(x);
}
/* gardable : ni vide, ni secret ; la raison sinon (pour les vérifications) */
function refus(texte) {
  const t = String(texte == null ? '' : texte);
  if (!t.trim()) return 'vide';
  if (estCle(t)) return 'cle';
  if (estCarte(t)) return 'carte';
  if (estIban(t)) return 'iban';
  if (estMotDePasse(t)) return 'mot de passe';
  return '';
}
/* la liste, la plus récente d'abord : un texte déjà gardé remonte (il garde son numéro) ; dix au plus */
function nouvelles() {
  const l = []; let n = 0;
  return {
    voir(texte, quand) {
      const t = String(texte == null ? '' : texte); if (refus(t)) return false;
      const court = t.slice(0, LONGUEUR), i = l.findIndex(x => x.texte === court);
      const x = i >= 0 ? l.splice(i, 1)[0] : { n: ++n, texte: court, coupe: t.length > LONGUEUR };
      x.t = quand || Date.now(); l.unshift(x); if (l.length > PLAFOND) l.length = PLAFOND;
      return true;
    },
    liste: () => l.map(x => Object.assign({}, x)),
    trouver: num => l.find(x => x.n === num) || null,
    vider() { l.length = 0; }
  };
}

module.exports = { refus, estCle, estCarte, estIban, estMotDePasse, nouvelles, PLAFOND };
