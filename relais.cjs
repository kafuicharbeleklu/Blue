/* Le relais d'IA de Blue, partagé par le serveur (serveur.js) et le bureau
   (bureau/main.cjs) : la clé reste de ce côté, jamais dans la page.

   Il se règle par l'environnement : BLUE_IA_URL (le service, au format
   « chat completions », Mistral par défaut ; https, ou http sur le poste),
   BLUE_IA_MODELES (les modèles à essayer dans l'ordre), BLUE_IA_CLE (la clé,
   sinon le fichier ~/.blue/ia.cle, hors du dépôt) ; ou par regler({ url,
   modeles }) (le bureau lit blue.json). Un service sur le poste (Ollama :
   http://127.0.0.1:11434/v1/chat/completions) n'a pas besoin de clé, mais de
   ses modèles (BLUE_IA_MODELES) ; rien ne quitte alors la machine.

   relais(texte, fini, abandon) : `texte` est le corps JSON reçu de la page
   ({ messages, json }), ou null s'il dépassait 48 Ko ; `fini(code, objet)`
   rend la réponse ; `abandon(stop)` donne de quoi interrompre l'appel quand
   la page part. Seuls les messages « system » et « user » passent (6 au plus) ;
   modèles, température et longueur sont fixés ici. Un modèle que la clé
   n'ouvre pas (quota à 0), saturé ou en panne est écarté et le suivant essayé. */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const liste = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(Boolean);
const DEFAUT = 'https://api.mistral.ai/v1/chat/completions', MODELES_DEFAUT = ['mistral-small-latest', 'ministral-14b-latest', 'ministral-8b-latest'];
const fermes = new Set();
let SERVICE = null, MODELES = [], LOCAL = false;
/* le service et ses modèles : https, ou http sur le poste lui-même ; un service du poste n'a pas de modèles par défaut */
function regler(o) {
  o = o || {};
  const url = new URL(o.url || process.env.BLUE_IA_URL || DEFAUT), local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('BLUE_IA_URL : https obligatoire hors du poste (' + url.href + ')');
  const m = liste(o.modeles || process.env.BLUE_IA_MODELES);
  SERVICE = url; LOCAL = local; MODELES = m.length ? m : local ? [] : MODELES_DEFAUT.slice(); fermes.clear();
  return etat();
}

function cleIA() {
  const e = String(process.env.BLUE_IA_CLE || '').trim();
  if (e) return e;
  try { return fs.readFileSync(path.join(os.homedir(), '.blue', 'ia.cle'), 'utf8').trim(); } catch (x) { return ''; }
}
/* prêt : une clé, ou un service du poste avec ses modèles */
const pret = () => MODELES.length > 0 && (LOCAL || !!cleIA());
const etat = () => ({ service: SERVICE.host, local: LOCAL, modeles: MODELES.slice(), pret: pret() });
regler();

function relais(texte, fini, abandon) {
  let rendu = false, appel = null; const rendre = (c, o) => { if (!rendu) { rendu = true; fini(c, o); } };
  abandon(() => { rendu = true; if (appel) appel.destroy(); });
  if (texte === null) return rendre(413, { erreur: 'demande trop longue' });
  let d; try { d = JSON.parse(texte); } catch (e) { return rendre(400, { erreur: 'json invalide' }); }
  const cle = cleIA(); if (!pret()) return rendre(503, { erreur: LOCAL ? 'aucun modèle' : 'aucune clé' });
  const msgs = (Array.isArray(d && d.messages) ? d.messages : []).filter(m => m && (m.role === 'system' || m.role === 'user') && typeof m.content === 'string').slice(0, 6).map(m => ({ role: m.role, content: m.content }));
  if (!msgs.length) return rendre(400, { erreur: 'aucun message' });
  if (fermes.size >= MODELES.length) fermes.clear();
  const essais = MODELES.filter(m => !fermes.has(m));
  const essayer = i => {
    if (rendu) return;
    const modele = essais[i], demande = { model: modele, temperature: 0.1, max_tokens: 900, messages: msgs };
    if (d.json) demande.response_format = { type: 'json_object' };
    const corps = JSON.stringify(demande), suivant = (c, o) => i + 1 < essais.length ? essayer(i + 1) : rendre(c, o);
    /* la clé ne part que si elle existe : un service du poste n'en demande pas */
    const entetes = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corps) }; if (cle) entetes.Authorization = 'Bearer ' + cle;
    appel = (SERVICE.protocol === 'https:' ? https : http).request(SERVICE, { method: 'POST', timeout: 30000, headers: entetes }, rp => {
      const b = []; rp.on('data', c => b.push(c));
      rp.on('end', () => {
        let o = null; try { o = JSON.parse(Buffer.concat(b).toString('utf8')); } catch (e) { }
        const s = rp.statusCode;
        if (s === 200 && o && o.choices && o.choices[0] && o.choices[0].message) return rendre(200, { ok: true, texte: String(o.choices[0].message.content || ''), modele: modele });
        if (s === 401 || s === 403) return rendre(401, { erreur: 'clé refusée' });
        if (s === 429) { if (String(rp.headers['x-ratelimit-limit-req-minute']) === '0') fermes.add(modele); return suivant(429, { erreur: 'quota atteint' }); }
        if (s >= 500) return suivant(502, { erreur: 'service en panne (' + s + ')' });
        rendre(502, { erreur: 'réponse illisible (' + s + ')' });
      });
    });
    appel.on('timeout', () => appel.destroy(new Error('délai dépassé')));
    appel.on('error', e => { if (!rendu) suivant(502, { erreur: 'service injoignable : ' + (e.code || e.message) }); });
    appel.end(corps);
  };
  essayer(0);
}

module.exports = { relais, cleIA, pret, etat, regler };
