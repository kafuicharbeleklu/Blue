/* Le relais d'IA de Blue, partagé par le serveur (serveur.js) et le bureau
   (bureau/main.cjs) : la clé reste de ce côté, jamais dans la page.

   Il se règle par l'environnement : BLUE_IA_URL (le service, au format
   « chat completions », Mistral par défaut ; https, ou http sur le poste),
   BLUE_IA_MODELES (les modèles à essayer dans l'ordre), BLUE_IA_CLE (la clé,
   sinon le fichier ~/.blue/ia.cle, hors du dépôt) ; ou par regler({ url,
   modeles }) (le bureau lit blue.json). Un service sur le poste (Ollama :
   http://127.0.0.1:11434/v1/chat/completions) n'a pas besoin de clé, mais de
   ses modèles (BLUE_IA_MODELES) ; rien ne quitte alors la machine.

   Claude sur Amazon Bedrock (BLUE_IA_SERVICE=bedrock, ou regler({ service:
   'bedrock', region, modeles, effort, profil, url })) : l'API Messages de
   Bedrock (« bedrock-mantle »), par le SDK officiel (@anthropic-ai/bedrock-sdk,
   à installer à côté du serveur ; le bureau l'apporte). La région :
   BLUE_IA_REGION, sinon AWS_REGION. Les modèles portent le préfixe
   « anthropic. » (anthropic.claude-opus-5-5 par défaut ; Claude 4.7 et après).
   L'identité : un jeton de Bedrock (AWS_BEARER_TOKEN_BEDROCK, sinon le fichier
   ~/.blue/bedrock.cle), ou les identifiants AWS du poste (un profil nommé :
   BLUE_IA_PROFIL ; sinon la chaîne habituelle d'AWS : variables, ~/.aws, SSO).
   Bedrock n'a ni recherche web ni repli côté serveur : un modèle qui refuse
   une demande laisse la place au suivant de la liste.

   Le catalogue d'NVIDIA (BLUE_IA_SERVICE=nvidia, ou regler({ service: 'nvidia' }) ; le propriétaire, 19/11/2026 : « tout
   doit fonctionner avec nvidia pour qu'on puisse faire la démo ») : le même format « chat completions », à l'adresse
   d'NVIDIA (https://integrate.api.nvidia.com/v1/chat/completions), ses modèles par défaut (NVIDIA.modeles : ceux qui
   répondaient vite en français, en JSON, le 19/11) et une attente plus longue (NVIDIA.delai : ses modèles gratuits
   répondent en 2 à 30 s). La clé (« nvapi-… ») est celle de l'IA : BLUE_IA_CLE, sinon ~/.blue/ia.cle. Un modèle qui
   réfléchit et ne rend aucun texte laisse la place au suivant.

   Gemini de Google (BLUE_IA_SERVICE=gemini, ou regler({ service: 'gemini' }) ; le propriétaire, 29/11/2026, avec une clé
   de Google) : le même format, à l'adresse compatible OpenAI de l'API Gemini
   (https://generativelanguage.googleapis.com/v1beta/openai/chat/completions), ses modèles par défaut (GEMINI.modeles :
   les alias « -latest », qui suivent les dernières versions de Google) et une attente de 60 s. La clé est celle de l'IA
   (BLUE_IA_CLE, sinon ~/.blue/ia.cle) ; posée seule, une clé de Google (« AQ.… », ou l'ancienne forme « AIza… ») suffit.
   Ni « response_format » (Blue lit le JSON de la réponse lui-même), mais une réflexion courte (reasoning_effort « low »).
   Un modèle introuvable (404), comme un modèle en panne, laisse la place au suivant.

   relais(texte, fini, abandon) : `texte` est le corps JSON reçu de la page
   ({ messages, json, modele }), ou null s'il dépassait 48 Ko ; `fini(code, objet)`
   rend la réponse ; `abandon(stop)` donne de quoi interrompre l'appel quand
   la page part (ou, sur le bureau, à « Arrêter » ; `fini` n'est alors plus
   appelé). Seuls les messages « system » et « user » passent (6 au plus) ;
   modèles, température et longueur sont fixés ici. Un modèle que la clé
   n'ouvre pas (quota à 0), saturé ou en panne est écarté et le suivant essayé.

   Le choix du modèle (le propriétaire, 27/11/2026 : « un bouton comme dans claude web pour changer le modèle ») : la
   page peut nommer l'un des modèles de la liste (`modele`), jamais un autre ; celui-là seul est alors essayé, sans
   relève, pour que la réponse vienne du modèle choisi. Un nom hors de la liste ne compte pas : la liste s'essaie
   dans son ordre, comme sans choix (« Automatique »). `etat().choix` donne la liste avec des noms lisibles. */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const liste = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(Boolean);
const DEFAUT = 'https://api.mistral.ai/v1/chat/completions', MODELES_DEFAUT = ['mistral-small-latest', 'ministral-14b-latest', 'ministral-8b-latest'];
/* le catalogue d'NVIDIA : son adresse, ses modèles par défaut, son attente (en millisecondes) */
const NVIDIA = { url: 'https://integrate.api.nvidia.com/v1/chat/completions', modeles: ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'mistralai/mistral-large-4-1t-a52b', 'google/gemma-4-31b-it'], delai: 60000 };
/* Gemini de Google : son adresse compatible OpenAI, ses modèles par défaut, son attente ; une clé de Google se reconnaît
   à sa forme (« AQ.… », ou l'ancienne « AIza… ») */
const GEMINI = { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', modeles: ['gemini-flash-latest', 'gemini-pro-latest', 'gemini-flash-lite-latest'], delai: 60000 };
const cleGoogle = c => /^(AQ\.|AIza)[\w.-]{20,}$/.test(String(c || ''));
const hoteGoogle = h => /(^|\.)generativelanguage\.googleapis\.com$/.test(h);
/* l'attente d'une réponse, en millisecondes : 30 s par défaut, 60 s pour NVIDIA ; `delai` (en secondes, de 10 à 180)
   la règle */
const DELAI_DEFAUT = 30000;
const delaiDe = (v, d) => { const n = +v; return isFinite(n) && n >= 10 && n <= 180 ? Math.round(n * 1000) : d; };
const fermes = new Set();
let SERVICE = null, MODELES = [], LOCAL = false, BEDROCK = null, NOM = '', DELAI = DELAI_DEFAUT, GOOGLE = false;
const surLePoste = h => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h);
/* le service et ses modèles : https, ou http sur le poste lui-même ; un service du poste n'a pas de modèles par défaut */
function regler(o) {
  o = o || {};
  const service = String(o.service || process.env.BLUE_IA_SERVICE || '').trim().toLowerCase();
  if (service === 'bedrock') return reglerBedrock(o);
  /* une clé d'NVIDIA (« nvapi-… ») posée seule, sans service ni adresse : c'est NVIDIA (le propriétaire, 23/11/2026 : « fais
     simple ») ; une adresse donnée garde son service */
  const seule = !service && !o.url && !process.env.BLUE_IA_URL, nv = service === 'nvidia' || (seule && /^nvapi-/.test(cleIA()));
  /* une clé de Google posée seule, ou « service »: « gemini » : Gemini (le propriétaire, 29/11/2026) */
  const ge = !nv && (service === 'gemini' || service === 'google' || (seule && cleGoogle(cleIA())));
  /* NVIDIA, Gemini : leur adresse sauf celle donnée (une passerelle de l'entreprise, ou les essais) ; jamais BLUE_IA_URL d'un autre service */
  const url = new URL(o.url || ((nv || ge) && o.service ? '' : process.env.BLUE_IA_URL) || (nv ? NVIDIA.url : ge ? GEMINI.url : DEFAUT)), local = surLePoste(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('BLUE_IA_URL : https obligatoire hors du poste (' + url.href + ')');
  const m = liste(o.modeles || process.env.BLUE_IA_MODELES);
  /* un service nommé (NVIDIA, Gemini) garde son catalogue, même derrière une passerelle du poste ; un autre service du poste n'en a pas */
  BEDROCK = null; SERVICE = url; LOCAL = local; MODELES = m.length ? m : nv ? NVIDIA.modeles.slice() : ge ? GEMINI.modeles.slice() : local ? [] : MODELES_DEFAUT.slice(); fermes.clear();
  GOOGLE = ge || hoteGoogle(url.hostname);
  NOM = nv || /(^|\.)nvidia\.com$/.test(url.hostname) ? 'NVIDIA' : GOOGLE ? 'Gemini' : '';
  DELAI = delaiDe(o.delai != null ? o.delai : process.env.BLUE_IA_DELAI, nv ? NVIDIA.delai : ge ? GEMINI.delai : DELAI_DEFAUT);
  return etat();
}

/* ---- Claude sur Amazon Bedrock ----
   L'adresse est celle de la région (https://bedrock-mantle.<région>.api.aws/anthropic) ; `url` ne sert qu'à une
   passerelle de l'entreprise ou aux essais (https, ou http sur le poste). Le SDK est celui du bureau (o.sdk), ou
   celui installé à côté du serveur ; sans lui, le relais n'est pas prêt et le dit. */
const BEDROCK_DEFAUT = ['anthropic.claude-opus-5-5'], EFFORTS = /^(low|medium|high|xhigh|max)$/;
/* un identifiant de modèle de Bedrock : « claude-opus-5-5 » s'écrit « anthropic.claude-opus-5-5 » */
const modeleBedrock = m => /^claude-/.test(m) ? 'anthropic.' + m : m;
function reglerBedrock(o) {
  const region = String(o.region || process.env.BLUE_IA_REGION || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || '').trim().toLowerCase();
  if (region && !/^[a-z]{2}(-[a-z]+)+-\d{1,2}$/.test(region)) throw new Error('Bedrock : région illisible (' + region + ')');
  let url = null; const adresse = o.url || (o.service ? '' : process.env.BLUE_IA_URL) || '';
  if (adresse) { url = new URL(adresse); if (url.protocol !== 'https:' && !(surLePoste(url.hostname) && url.protocol === 'http:')) throw new Error('Bedrock : https obligatoire hors du poste (' + url.href + ')'); }
  if (!region && !url) throw new Error('Bedrock : aucune région (BLUE_IA_REGION, ou « region » dans les réglages)');
  let sdk = o.sdk || null;
  if (!sdk) { try { sdk = { AnthropicBedrockMantle: require('@anthropic-ai/bedrock-sdk').AnthropicBedrockMantle, Anthropic: require('@anthropic-ai/sdk') }; } catch (e) { sdk = null; } }
  const m = liste(o.modeles || process.env.BLUE_IA_MODELES).map(modeleBedrock), effort = String(o.effort || process.env.BLUE_IA_EFFORT || 'low').trim().toLowerCase();
  const profil = String(o.profil || process.env.BLUE_IA_PROFIL || '').trim();
  if (profil && !/^[\w.@+-]{1,64}$/.test(profil)) throw new Error('Bedrock : nom de profil illisible');
  BEDROCK = { region: region, url: url ? url.href.replace(/\/+$/, '') : '', sdk: sdk, effort: EFFORTS.test(effort) ? effort : 'low', profil: profil, client: null, pour: '' };
  SERVICE = url || new URL('https://bedrock-mantle.' + region + '.api.aws/anthropic'); LOCAL = false; MODELES = m.length ? m : BEDROCK_DEFAUT.slice(); fermes.clear(); GOOGLE = false;
  NOM = 'Amazon Bedrock'; DELAI = delaiDe(o.delai != null ? o.delai : process.env.BLUE_IA_DELAI, DELAI_DEFAUT);
  return etat();
}
/* le jeton de Bedrock, s'il y en a un : la variable d'AWS, sinon ~/.blue/bedrock.cle (hors du dépôt) */
function jetonBedrock() {
  const e = String(process.env.AWS_BEARER_TOKEN_BEDROCK || '').trim();
  if (e) return e;
  try { return fs.readFileSync(path.join(os.homedir(), '.blue', 'bedrock.cle'), 'utf8').trim(); } catch (x) { return ''; }
}
/* de quoi s'identifier auprès d'AWS, sans rien résoudre ici : un profil nommé, un jeton, des clés dans
   l'environnement, ou le dossier ~/.aws (ses profils, son SSO) ; le SDK fait le reste à l'appel */
function identiteAWS(profil) {
  if (profil) return true;
  if (jetonBedrock() || (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) || process.env.AWS_PROFILE || process.env.AWS_WEB_IDENTITY_TOKEN_FILE || process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI || process.env.AWS_CONTAINER_CREDENTIALS_FULL_URI) return true;
  try { return fs.readdirSync(path.join(os.homedir(), '.aws')).some(f => f === 'credentials' || f === 'config'); } catch (e) { return false; }
}
/* le client du SDK, gardé tant que l'identité ne change pas (un jeton de Bedrock dure douze heures au plus) */
function clientBedrock() {
  const B = BEDROCK, jeton = B.profil ? '' : jetonBedrock(), pour = B.profil + '\n' + jeton;
  if (!B.client || B.pour !== pour) {
    B.client = new B.sdk.AnthropicBedrockMantle(Object.assign({ maxRetries: 1, timeout: 30000 }, B.region ? { awsRegion: B.region } : {}, B.url ? { baseURL: B.url } : {},
      B.profil ? { awsProfile: B.profil, apiKey: null } : jeton ? { apiKey: jeton } : {}));
    B.pour = pour;
  }
  return B.client;
}

function cleIA() {
  const e = String(process.env.BLUE_IA_CLE || '').trim();
  if (e) return e;
  try { return fs.readFileSync(path.join(os.homedir(), '.blue', 'ia.cle'), 'utf8').trim(); } catch (x) { return ''; }
}
/* prêt : une clé, ou un service du poste avec ses modèles */
const pret = () => BEDROCK ? !!BEDROCK.sdk && MODELES.length > 0 && identiteAWS(BEDROCK.profil) : MODELES.length > 0 && (LOCAL || !!cleIA());
/* les noms lisibles des modèles connus, pour le bouton du choix ; un autre garde son identifiant, sans son chemin
   (« llama3.2 », « qwen2.5:7b ») ; Claude se lit de son identifiant (« anthropic.claude-opus-5-5 » : Claude Opus 5.5) */
const NOMS_MODELES = {
  'nvidia/nemotron-3.5-super-vl-120b-a12b': ['Nemotron 3.5 Super', 'NVIDIA · lit aussi les images'],
  'mistralai/mistral-large-4-1t-a52b': ['Mistral Large 4', 'Mistral AI'],
  'google/gemma-4-31b-it': ['Gemma 4', 'Google'],
  'mistral-small-latest': ['Mistral Small', 'Mistral AI'], 'ministral-14b-latest': ['Ministral 14B', 'Mistral AI'], 'ministral-8b-latest': ['Ministral 8B', 'Mistral AI'],
  'gemini-flash-latest': ['Gemini Flash', 'Google · la dernière version'], 'gemini-pro-latest': ['Gemini Pro', 'Google · la dernière version'], 'gemini-flash-lite-latest': ['Gemini Flash-Lite', 'Google · la dernière version, plus légère']
};
function nomModele(id) {
  if (NOMS_MODELES[id]) return { id: id, nom: NOMS_MODELES[id][0], description: NOMS_MODELES[id][1] };
  const c = /^(?:anthropic\.)?claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d+))?$/.exec(id);
  if (c) return { id: id, nom: 'Claude ' + c[1][0].toUpperCase() + c[1].slice(1) + ' ' + c[2] + (c[3] ? '.' + c[3] : ''), description: 'Anthropic' };
  /* « gemini-2.5-flash », « gemini-3-pro-preview » : Gemini 2.5 Flash, Gemini 3 Pro */
  const g = /^gemini-(\d+(?:\.\d+)?)-(pro|flash-lite|flash)\b/.exec(id);
  if (g) return { id: id, nom: 'Gemini ' + g[1] + ' ' + (g[2] === 'pro' ? 'Pro' : g[2] === 'flash' ? 'Flash' : 'Flash-Lite'), description: 'Google' };
  return { id: id, nom: id.replace(/^.*\//, '').slice(0, 60) || id, description: '' };
}
const etat = () => Object.assign({ service: SERVICE.host, local: LOCAL, modeles: MODELES.slice(), choix: MODELES.map(nomModele), pret: pret(), delai: DELAI }, NOM ? { nom: NOM } : {}, BEDROCK ? { bedrock: true, region: BEDROCK.region, module: !!BEDROCK.sdk } : {});
regler();

/* `op.long` : une réponse longue (une vue, sur le bureau) ; seul le processus principal du bureau le demande, jamais une
   page par son corps : le serveur n'en passe pas */
function relais(texte, fini, abandon, op) {
  const long = !!(op && op.long);
  let rendu = false, appel = null; const rendre = (c, o) => { if (!rendu) { rendu = true; fini(c, o); } };
  abandon(() => { rendu = true; if (appel) appel.destroy(); });
  if (texte === null) return rendre(413, { erreur: 'demande trop longue' });
  let d; try { d = JSON.parse(texte); } catch (e) { return rendre(400, { erreur: 'json invalide' }); }
  if (BEDROCK && !BEDROCK.sdk) return rendre(503, { erreur: 'module introuvable : @anthropic-ai/bedrock-sdk' });
  const cle = BEDROCK ? '' : cleIA(); if (!pret()) return rendre(503, { erreur: LOCAL ? 'aucun modèle' : 'aucune clé' });
  const msgs = (Array.isArray(d && d.messages) ? d.messages : []).filter(m => m && (m.role === 'system' || m.role === 'user') && typeof m.content === 'string').slice(0, 6).map(m => ({ role: m.role, content: m.content }));
  if (!msgs.length) return rendre(400, { erreur: 'aucun message' });
  if (fermes.size >= MODELES.length) fermes.clear();
  /* le modèle choisi dans la page, s'il est de la liste : lui seul ; sinon la liste, dans son ordre */
  const voulu = d && typeof d.modele === 'string' && MODELES.includes(d.modele) ? d.modele : '';
  const essais = voulu ? [voulu] : MODELES.filter(m => !fermes.has(m));
  if (BEDROCK) return versBedrock(msgs, essais, rendre, a => { appel = a; }, () => rendu, long);
  const essayer = i => {
    if (rendu) return;
    const modele = essais[i], demande = { model: modele, temperature: 0.1, max_tokens: long ? 8000 : 3000, messages: msgs };
    /* Gemini : une réflexion courte ; son JSON se lit dans la réponse (Blue l'extrait), sans response_format */
    if (GOOGLE) demande.reasoning_effort = 'low';
    else if (d.json) demande.response_format = { type: 'json_object' };
    const corps = JSON.stringify(demande), suivant = (c, o) => i + 1 < essais.length ? essayer(i + 1) : rendre(c, o);
    /* la clé ne part que si elle existe : un service du poste n'en demande pas */
    const entetes = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corps) }; if (cle) entetes.Authorization = 'Bearer ' + cle;
    appel = (SERVICE.protocol === 'https:' ? https : http).request(SERVICE, { method: 'POST', timeout: DELAI, headers: entetes }, rp => {
      const b = []; rp.on('data', c => b.push(c));
      rp.on('end', () => {
        let o = null; try { o = JSON.parse(Buffer.concat(b).toString('utf8')); } catch (e) { }
        const s = rp.statusCode;
        /* un modèle qui réfléchit sans rien écrire (sa réflexion seule, coupée) laisse la place au suivant */
        if (s === 200 && o && o.choices && o.choices[0] && o.choices[0].message) return String(o.choices[0].message.content || '').trim() ? rendre(200, { ok: true, texte: String(o.choices[0].message.content), modele: modele }) : suivant(502, { erreur: 'réponse vide' });
        if (s === 401 || s === 403) return rendre(401, { erreur: 'clé refusée' });
        if (s === 429) { if (String(rp.headers['x-ratelimit-limit-req-minute']) === '0') fermes.add(modele); return suivant(429, { erreur: 'quota atteint' }); }
        if (s >= 500) return suivant(502, { erreur: 'service en panne (' + s + ')' });
        /* un modèle que le service ne connaît pas (retiré, ou mal écrit) laisse la place au suivant */
        if (s === 404) return suivant(502, { erreur: 'modèle introuvable' });
        rendre(502, { erreur: 'réponse illisible (' + s + ')' });
      });
    });
    appel.on('timeout', () => appel.destroy(new Error('délai dépassé')));
    appel.on('error', e => { if (!rendu) suivant(502, { erreur: 'service injoignable : ' + (e.code || e.message) }); });
    appel.end(corps);
  };
  essayer(0);
}

/* Vers Bedrock : l'API Messages, par le SDK. Les messages « system » font le prompt système (avec son point de cache),
   les « user » la demande ; ni température (ces modèles n'en veulent plus), ni longueur libre : la réflexion se règle
   par l'effort (« low » par défaut : une réponse courte, vite). Un modèle qui refuse la demande, que l'identité n'ouvre
   pas, saturé ou en panne laisse la place au suivant ; les erreurs sont lues par leur classe, jamais par leur texte. */
function versBedrock(msgs, essais, rendre, poser, rendu, long) {
  const A = BEDROCK.sdk.Anthropic, effort = BEDROCK.effort;
  const systeme = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n\n'), demandes = msgs.filter(m => m.role === 'user').map(m => ({ role: 'user', content: m.content }));
  if (!demandes.length) return rendre(400, { erreur: 'aucun message' });
  let client; try { client = clientBedrock(); } catch (e) { return rendre(503, { erreur: 'aucune clé' }); }
  const ctrl = new AbortController(); poser({ destroy: () => ctrl.abort() });
  const essayer = async i => {
    if (rendu()) return;
    const modele = essais[i], suivant = (c, o) => i + 1 < essais.length ? essayer(i + 1) : rendre(c, o);
    try {
      const r = await client.messages.create(Object.assign({ model: modele, max_tokens: long ? 8192 : 4096, output_config: { effort: effort }, messages: demandes },
        systeme ? { system: [{ type: 'text', text: systeme, cache_control: { type: 'ephemeral' } }] } : {}), { signal: ctrl.signal });
      if (r.stop_reason === 'refusal') return suivant(502, { erreur: 'demande refusée par le modèle' });
      const texte = r.content.filter(b => b.type === 'text').map(b => b.text).join('');
      if (!texte) return suivant(502, { erreur: 'réponse illisible (' + (r.stop_reason || 'vide') + ')' });
      rendre(200, { ok: true, texte: texte, modele: modele });
    } catch (e) {
      if (rendu() || e instanceof A.APIUserAbortError) return;
      if (e instanceof A.AuthenticationError) return rendre(401, { erreur: 'clé refusée' });
      if (e instanceof A.PermissionDeniedError) return suivant(401, { erreur: 'clé refusée' });
      if (e instanceof A.NotFoundError) return suivant(502, { erreur: 'modèle introuvable' });
      if (e instanceof A.RateLimitError) return suivant(429, { erreur: 'quota atteint' });
      if (e instanceof A.APIConnectionTimeoutError) return suivant(502, { erreur: 'délai dépassé' });
      if (e instanceof A.APIConnectionError) return suivant(502, { erreur: 'service injoignable : ' + ((e.cause && (e.cause.code || e.cause.message)) || 'réseau') });
      if (e instanceof A.APIError) return e.status >= 500 ? suivant(502, { erreur: 'service en panne (' + e.status + ')' }) : rendre(502, { erreur: 'réponse illisible (' + (e.status || '?') + ')' });
      /* ni réponse ni erreur du service : le SDK n'a trouvé aucune identité AWS (ni jeton, ni profil, ni clés) */
      console.warn('[Blue] relais, Bedrock : ' + (e && e.message || e));
      rendre(503, { erreur: 'aucune clé' });
    }
  };
  essayer(0);
}

module.exports = { relais, cleIA, pret, etat, regler, jetonBedrock, modeleBedrock, identiteAWS, NVIDIA, GEMINI, cleGoogle, nomModele };
