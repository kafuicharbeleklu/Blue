'use strict';
/* L'écran où Blue vit, et ce qui passe devant lui (02/12/2026, les idées 25, 24 et 31 de l'étude de Mochi et d'Oleo ; le
   propriétaire : « fais les idées 24 à 32 »). Un module pur, sans Electron, vérifié seul dans Node (verif/bureau.cjs) ;
   main.cjs lui donne les écrans du système, le curseur et la fenêtre au premier plan que lit le processus d'aide
   (ecran.cjs). */

const plat = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

/* le réglage « ecran » de blue.json : « principal » (sans réglage), « curseur » (l'écran où est la souris, relu toutes les
   demi-secondes, comme Coucou), ou un écran nommé : son nom tel que le système le dit (« DELL U2723QE »), une partie de ce
   nom, ou son rang de gauche à droite (« 2 ») */
function reglageEcran(v) {
  if (v == null || v === '' || v === false) return 'principal';
  const s = String(v).trim().slice(0, 60), p = plat(s);
  if (!p || p === 'principal' || p === 'ecran principal') return 'principal';
  if (p === 'curseur' || p === 'souris' || p === 'la souris' || p === 'le curseur') return 'curseur';
  return s;
}

/* les écrans du système, rangés de gauche à droite (puis de haut en bas) et nommés : le nom que le système donne, sinon
   « Écran n » ; `principal` marque celui du système */
function ecransDe(liste, principalId) {
  return (Array.isArray(liste) ? liste : []).filter(d => d && d.bounds).slice()
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
    .map((d, i) => ({ id: d.id, rang: i + 1, nom: String(d.label || '').trim() || 'Écran ' + (i + 1), principal: d.id === principalId, bounds: d.bounds, workArea: d.workArea || d.bounds, scaleFactor: d.scaleFactor || 1 }));
}

const dans = (b, p) => !!p && p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
const distance = (b, p) => Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.width)), Math.max(b.y - p.y, 0, p.y - (b.y + b.height)));

/* l'écran choisi (une entrée de `ecransDe`) ; un écran nommé absent (débranché) laisse l'écran principal, et le dit
   (`absent`) */
function choisirEcran(ecrans, reglage, curseur) {
  const l = Array.isArray(ecrans) ? ecrans : []; if (!l.length) return null;
  const principal = l.find(e => e.principal) || l[0], r = reglageEcran(reglage);
  if (r === 'principal') return principal;
  if (r === 'curseur') {
    if (!curseur) return principal;
    return l.find(e => dans(e.bounds, curseur)) || l.slice().sort((a, b) => distance(a.bounds, curseur) - distance(b.bounds, curseur))[0];
  }
  const p = plat(r), n = /^(?:ecran )?(\d{1,2})$/.exec(p);
  if (n) return l[+n[1] - 1] || Object.assign({}, principal, { absent: true });
  return l.find(e => plat(e.nom) === p) || l.find(e => p.length >= 2 && plat(e.nom).includes(p)) || l.find(e => String(e.id) === r) || Object.assign({}, principal, { absent: true });
}

/* la zone du haut où sortent la bande et la petite île au repos : 280 × 40 au milieu du bord haut de la fenêtre de Blue
   (posée en haut) */
const ZONE_L = 280, ZONE_H = 40;
const zoneBande = b => ({ x: Math.round(b.x + b.width / 2 - ZONE_L / 2), y: b.y, width: ZONE_L, height: ZONE_H });

/* une fenêtre recouvre-t-elle cette zone (sa barre est dessous) ? f : { x, y, w, h } ; z : { x, y, width, height } */
const recouvre = (f, z) => !!f && f.w > 0 && f.h > 0 && f.x < z.x + z.width && f.x + f.w > z.x && f.y < z.y + z.height && f.y + f.h > z.y;

/* ce que la page doit savoir : { plein, couvert } ; `lu` est la fenêtre au premier plan (null : aucune, { soi } : Blue
   lui-même, undefined : pas lue) ; `zone` en pixels de l'écran, comme `lu` ; `c` les réglages (pleinEcran et sousFenetre,
   vrais sans réglage) ; posé ailleurs qu'en haut (`bulle`), rien ne le recouvre */
function veilleDe(lu, zone, c, bulle) {
  c = c || {};
  if (!lu || lu.soi) return { plein: false, couvert: false };
  const plein = c.pleinEcran !== false && !!lu.plein;
  return { plein: plein, couvert: !plein && !bulle && c.sousFenetre !== false && !!zone && recouvre(lu, zone) };
}

module.exports = { reglageEcran, ecransDe, choisirEcran, zoneBande, recouvre, veilleDe, ZONE_L, ZONE_H };
