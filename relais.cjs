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
/* Gemma 4 est retiré par NVIDIA (410, 02/12/2026) : Nemotron Lightning prend sa place */
const NVIDIA = { url: 'https://integrate.api.nvidia.com/v1/chat/completions', modeles: ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'mistralai/mistral-large-4-1t-a52b'], delai: 60000 };
/* Gemini de Google : son adresse compatible OpenAI, ses modèles par défaut, son attente ; une clé de Google se reconnaît
   à sa forme (« AQ.… », ou l'ancienne « AIza… ») */
/* Flash-Lite avant Pro : Pro est le premier à manquer de quota sur une clé gratuite (429), et Flash-Lite répond en moins
   d'une seconde quand Flash est saturé (503) */
const GEMINI = { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', modeles: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'], delai: 60000 };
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
  RESERVE = null;
  if (service === 'bedrock') return reglerBedrock(o);
  /* plusieurs fournisseurs, ni service ni adresse donnés : la réserve (plus haut) */
  if (!service && !o.url && !process.env.BLUE_IA_URL) { const r = reglerReserve(); if (r) return r; }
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

/* les clés de l'IA : BLUE_IA_CLE, sinon ~/.blue/ia.cle ; plusieurs, une par ligne (ou séparées par des virgules), se
   relaient : une clé refusée (401, 403) ou à bout de quota (429) laisse la place à la suivante, pour le même modèle.
   Une ligne « NOM=valeur » donne sa valeur ; « # » commence un commentaire */
function brutCles() {
  let brut = String(process.env.BLUE_IA_CLE || '').trim();
  if (!brut) { try { brut = fs.readFileSync(path.join(os.homedir(), '.blue', 'ia.cle'), 'utf8'); } catch (x) { brut = ''; } }
  return brut;
}
function clesIA() {
  const brut = brutCles();
  const vues = new Set(), mots = [];
  for (const l of brut.split(/\r?\n/)) {
    const sans = l.replace(/^\s*#.*$/, '').replace(/^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=\s*/, '').trim(); if (!sans) continue;
    for (const m of sans.split(/[\s,;]+/)) if (m) mots.push(m);
  }
  /* une clé seule est prise telle quelle (une clé courte d'un service du poste, ou des essais) ; parmi plusieurs mots, ceux
     de 16 caractères au moins (les mots d'une note ne sont pas des clés) */
  if (mots.length === 1) return mots;
  for (const m of mots) if (m.length >= 16 && !vues.has(m)) vues.add(m);
  return [...vues].slice(0, 40);
}
const cleIA = () => clesIA()[0] || '';
/* la dernière clé qui a répondu : la suivante demande commence par elle */
let CLE_BONNE = 0;
/* (03/12/2026, le panneau des réglages du bureau) le dernier modèle qui a répondu, et en combien : son nom, jamais une clé */
let DERNIER = null;

/* ---- la réserve de fournisseurs (03/12/2026, le propriétaire : « on a des clés Gemini et d'autres, fais juste
   l'intégration de tous ; pour le moment utilise toutes les ressources API, pas besoin de dissocier un truc pour
   Claude ou NVIDIA ou Google ») ----
   Quand les clés viennent de deux fournisseurs ou plus (et qu'aucun service ni adresse n'est donné), Blue les essaie
   tous, dans l'ordre de la réserve (le plus rapide d'abord, mesuré ce jour-là : Gemini Flash-Lite et Groq répondent en
   moins d'une seconde, DeepSeek et Gemini 3 Flash en deux, NVIDIA en six ; Groq passe en tête, plus régulier) ; chaque fournisseur relaie ses clés, puis
   passe la main au suivant sur un refus, un quota, une panne, un crédit épuisé (402) ou un modèle retiré. Tous parlent le
   format de chat-completions d'OpenAI. Une ligne « NOM=valeur » du fichier de clés dit son fournisseur par son nom
   (GEMINI_API_KEY, GROQ_API_KEY, DEEPSEEK_API_KEY…), une clé seule par sa forme (« AIza », « gsk_ », « nvapi- »…) ;
   les autres lignes (un stockage, une base) sont ignorées. En production, les clés achetées prennent leur place. */
const FOURNISSEURS = {
  google: { nom: 'Gemini', url: GEMINI.url, forme: /^(AQ\.|AIza)/, etiquette: /GEMINI|GOOGLE/, modeles: ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3-flash-preview'], google: true },
  groq: { nom: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions', forme: /^gsk_/, etiquette: /GROQ/, modeles: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] },
  deepseek: { nom: 'DeepSeek', url: 'https://api.deepseek.com/chat/completions', etiquette: /DEEPSEEK/, modeles: ['deepseek-flash'] },
  mistral: { nom: 'Mistral', url: DEFAUT, etiquette: /MISTRAL/, modeles: ['mistral-small-latest', 'mistral-medium-latest'] },
  nvidia: { nom: 'NVIDIA', url: NVIDIA.url, forme: /^nvapi-/, etiquette: /NVIDIA/, modeles: ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3.5-lightning-30b-a3b'] },
  openrouter: { nom: 'OpenRouter', url: 'https://openrouter.ai/api/v1/chat/completions', forme: /^sk-or-/, etiquette: /OPENROUTER/, modeles: ['qwen/qwen4-max'] },
  openai: { nom: 'OpenAI', url: 'https://api.openai.com/v1/chat/completions', forme: /^sk-proj-/, etiquette: /OPENAI/, modeles: ['gpt-4.1-mini'] },
  sambanova: { nom: 'SambaNova', url: 'https://api.sambanova.ai/v1/chat/completions', etiquette: /SAMBANOVA/, modeles: ['gpt-oss-120b'] }
};
/* l'ordre mesuré le 03/12/2026 sur trois appels : Groq 0,7 à 1,1 s, DeepSeek 1,6 à 1,9 s, Gemini Flash-Lite 3,7 à 8,7 s ce jour-là */
const ORDRE_RESERVE = ['groq', 'deepseek', 'google', 'mistral', 'nvidia', 'openrouter', 'openai', 'sambanova'];
function clesParFournisseur() {
  const r = {};
  for (const l of brutCles().split(/\r?\n/)) {
    const t = l.trim(); if (!t || t.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(t), nom = m ? m[1].toUpperCase() : '';
    for (const v of (m ? m[2] : t).split(/[\s,;]+/)) {
      if (v.length < 16) continue;
      const f = (nom && ORDRE_RESERVE.find(k => FOURNISSEURS[k].etiquette.test(nom))) || ORDRE_RESERVE.find(k => FOURNISSEURS[k].forme && FOURNISSEURS[k].forme.test(v));
      if (!f) continue;
      r[f] = r[f] || []; if (!r[f].includes(v) && r[f].length < 40) r[f].push(v);
    }
  }
  return r;
}
/* la réserve en cours : des paires { id « fournisseur:modèle », f, modele } dans l'ordre ; la dernière bonne clé de chacun */
let RESERVE = null; const BONNES = {};
function reglerReserve() {
  const c = clesParFournisseur(), presents = ORDRE_RESERVE.filter(f => (c[f] || []).length);
  if (presents.length < 2) return null;
  RESERVE = presents.flatMap(f => FOURNISSEURS[f].modeles.map(m => ({ id: f + ':' + m, f: f, modele: m })));
  BEDROCK = null; SERVICE = new URL(FOURNISSEURS[presents[0]].url); LOCAL = false; MODELES = RESERVE.map(p => p.id); fermes.clear(); GOOGLE = false; NOM = ''; DELAI = 60000;
  return etat();
}
/* ---- le chat mesuré comme le pilotage (S11, 09/12/2026 ; le propriétaire : « je valide tout ») ----
   Chaque tentative d'un modèle laisse sa durée et son issue, rien d'autre (ni la demande, ni la réponse, ni une clé, ni
   une adresse) : les 20 dernières par modèle, en mémoire ; sur le bureau, dans ia-mesures.json (le dossier de données de
   Blue), que garderMesures(fichier) relit au lancement. La réserve s'essaie alors dans l'ordre mesuré, le plus rapide
   d'abord : chaque fournisseur vaut la médiane (p50) de son premier modèle dès trois réponses, et jusque-là sa place
   d'origine (ORDRE_RESERVE), comptée une seconde par rang ; ses modèles gardent leur ordre entre eux. Un modèle qui
   vient d'échouer passe derrière les autres pendant dix minutes, puis retrouve sa place. Une mesure compte un jour : un
   fournisseur lent un jour est réessayé le lendemain. Le modèle choisi dans la page reste essayé seul, et la liste
   offerte au choix garde son ordre. Une demande arrêtée par la personne, ou refusée pour son contenu (400), ne compte pas. */
const MESURES = new Map(), MES_GARDEES = 20, MES_JOUR = 86400000, MES_RETRAIT = 600000;
let F_MESURES = '', ORDRE_DIT = '';
/* le centile au rang le plus proche, comme le pilotage : p50 la médiane, p95 ce que 95 mesures sur 100 ne dépassent pas */
const centile = (t, q) => t.length ? t[Math.max(0, Math.ceil(q * t.length) - 1)] : null;
function mesure(id, t) {
  const l = (MESURES.get(id) || []).filter(x => Math.abs(t - x.t) < MES_JOUR), d = l.filter(x => x.ok).map(x => x.ms).sort((a, b) => a - b), der = l[l.length - 1];
  return { id: id, n: d.length, echecs: l.length - d.length, p50: centile(d, 0.5), p95: centile(d, 0.95), retrait: !!der && !der.ok && Math.abs(t - der.t) < MES_RETRAIT };
}
/* ce qui est mesuré, par modèle : des nombres seulement */
const mesures = () => { const t = Date.now(); return [...MESURES.keys()].map(id => mesure(id, t)).filter(m => m.n + m.echecs > 0); };
function noter(id, ms, ok) {
  const l = MESURES.get(id) || []; l.push({ t: Date.now(), ms: Math.max(0, Math.round(ms)), ok: !!ok }); if (l.length > MES_GARDEES) l.splice(0, l.length - MES_GARDEES);
  MESURES.set(id, l);
  if (F_MESURES) { try { const p = {}; for (const [k, v] of MESURES) p[k] = v.map(x => [x.t, x.ms, x.ok ? 1 : 0]); fs.writeFileSync(F_MESURES, JSON.stringify({ v: 1, paires: p })); } catch (e) { } }
}
/* où les garder (le bureau : son dossier de données) ; sans fichier, la mémoire seule. Ce qui se relit est vérifié : un
   identifiant de modèle, des triplets de nombres, rien d'autre */
function garderMesures(fichier) {
  F_MESURES = typeof fichier === 'string' ? fichier : ''; MESURES.clear(); ORDRE_DIT = '';
  if (!F_MESURES) return;
  try {
    const o = JSON.parse(fs.readFileSync(F_MESURES, 'utf8'));
    for (const [id, l] of Object.entries((o && o.paires) || {})) {
      if (!/^[\w.:\/@-]{1,120}$/.test(id) || !Array.isArray(l)) continue;
      const bons = l.filter(x => Array.isArray(x) && x.length === 3 && x.every(n => typeof n === 'number' && isFinite(n) && n >= 0)).slice(-MES_GARDEES).map(x => ({ t: x[0], ms: Math.round(x[1]), ok: x[2] === 1 }));
      if (bons.length) MESURES.set(id, bons);
    }
  } catch (e) { }
}
/* l'ordre d'essai de la réserve, pour une demande : les modèles qui ne viennent pas d'échouer d'abord, les fournisseurs
   du plus rapide au plus lent, à égalité l'ordre d'origine */
function ordonner(ids) {
  if (!RESERVE || ids.length < 2) return ids;
  const t = Date.now(), m = new Map(ids.map(id => [id, mesure(id, t)])), fDe = new Map(RESERVE.map(p => [p.id, p.f])), rang = new Map(ids.map((id, i) => [id, i])), attendu = {};
  for (const id of ids) {
    const f = fDe.get(id); if (attendu[f] !== undefined) continue;
    const x = m.get(ids.find(y => fDe.get(y) === f && !m.get(y).retrait) || id);
    attendu[f] = x.n >= 3 ? x.p50 : (ORDRE_RESERVE.indexOf(f) + 1) * 1000;
  }
  const o = ids.slice().sort((a, b) => (m.get(a).retrait - m.get(b).retrait) || (attendu[fDe.get(a)] - attendu[fDe.get(b)]) || (rang.get(a) - rang.get(b)));
  const dit = [...new Set(o.map(id => FOURNISSEURS[fDe.get(id)].nom))].join(', ');
  if (dit !== ORDRE_DIT) { if (ORDRE_DIT) console.log('[Blue] relais, la réserve dans l\'ordre mesuré : ' + dit); ORDRE_DIT = dit; }
  return o;
}
/* prêt : une clé, ou un service du poste avec ses modèles */
const pret = () => BEDROCK ? !!BEDROCK.sdk && MODELES.length > 0 && identiteAWS(BEDROCK.profil) : MODELES.length > 0 && (LOCAL || !!cleIA());
/* les noms lisibles des modèles connus, pour le bouton du choix ; un autre garde son identifiant, sans son chemin
   (« llama3.2 », « qwen2.5:7b ») ; Claude se lit de son identifiant (« anthropic.claude-opus-5-5 » : Claude Opus 5.5) */
const NOMS_MODELES = {
  'nvidia/nemotron-3.5-super-vl-120b-a12b': ['Nemotron 3.5 Super', 'NVIDIA · lit aussi les images'],
  'mistralai/mistral-large-4-1t-a52b': ['Mistral Large 4', 'Mistral AI'],
  'nvidia/nemotron-3.5-lightning-30b-a3b': ['Nemotron 3.5 Lightning', 'NVIDIA · plus rapide'],
  'google/gemma-4-31b-it': ['Gemma 4', 'Google'],
  'openai/gpt-oss-120b': ['GPT-OSS 120B', 'OpenAI, modèle ouvert'], 'openai/gpt-oss-20b': ['GPT-OSS 20B', 'OpenAI, modèle ouvert'], 'gpt-oss-120b': ['GPT-OSS 120B', 'OpenAI, modèle ouvert'],
  'deepseek-flash': ['DeepSeek Flash', 'DeepSeek'], 'mistral-medium-latest': ['Mistral Medium', 'Mistral AI'], 'qwen/qwen4-max': ['Qwen 4 Max', 'Alibaba'], 'gpt-4.1-mini': ['GPT-4.1 mini', 'OpenAI'],
  'gemini-3-flash-preview': ['Gemini 3 Flash', 'Google'],
  'mistral-small-latest': ['Mistral Small', 'Mistral AI'], 'ministral-14b-latest': ['Ministral 14B', 'Mistral AI'], 'ministral-8b-latest': ['Ministral 8B', 'Mistral AI'],
  'gemini-flash-latest': ['Gemini Flash', 'Google · la dernière version'], 'gemini-pro-latest': ['Gemini Pro', 'Google · la dernière version'], 'gemini-flash-lite-latest': ['Gemini Flash-Lite', 'Google · la dernière version, plus légère']
};
function nomModele(id) {
  /* une paire de la réserve : le nom du modèle, son fournisseur pour description */
  const p = /^([a-z]+):(.+)$/.exec(id);
  if (p && FOURNISSEURS[p[1]]) { const n = nomModele(p[2]); return { id: id, nom: n.nom, description: FOURNISSEURS[p[1]].nom }; }
  if (NOMS_MODELES[id]) return { id: id, nom: NOMS_MODELES[id][0], description: NOMS_MODELES[id][1] };
  const c = /^(?:anthropic\.)?claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d+))?$/.exec(id);
  if (c) return { id: id, nom: 'Claude ' + c[1][0].toUpperCase() + c[1].slice(1) + ' ' + c[2] + (c[3] ? '.' + c[3] : ''), description: 'Anthropic' };
  /* « gemini-2.5-flash », « gemini-3-pro-preview » : Gemini 2.5 Flash, Gemini 3 Pro */
  const g = /^gemini-(\d+(?:\.\d+)?)-(pro|flash-lite|flash)\b/.exec(id);
  if (g) return { id: id, nom: 'Gemini ' + g[1] + ' ' + (g[2] === 'pro' ? 'Pro' : g[2] === 'flash' ? 'Flash' : 'Flash-Lite'), description: 'Google' };
  return { id: id, nom: id.replace(/^.*\//, '').slice(0, 60) || id, description: '' };
}
const etat = () => Object.assign({ service: SERVICE.host, local: LOCAL, modeles: MODELES.slice(), choix: MODELES.map(nomModele), pret: pret(), delai: DELAI,
  /* (03/12/2026) combien de clés se relaient, et qui a répondu en dernier (le panneau des réglages du bureau) */
  cles: BEDROCK ? 0 : clesIA().length, reserve: RESERVE ? [...new Set(RESERVE.map(p => p.f))].map(f => FOURNISSEURS[f].nom) : null,
  dernier: DERNIER ? Object.assign({ ms: DERNIER.ms, t: DERNIER.t }, (() => { const n = nomModele(DERNIER.modele); return { nom: n.nom, fournisseur: n.description || NOM || '' }; })()) : null }, NOM ? { nom: NOM } : {}, BEDROCK ? { bedrock: true, region: BEDROCK.region, module: !!BEDROCK.sdk } : {});
regler();

/* `op.long` : une réponse longue (une vue, sur le bureau) ; seul le processus principal du bureau le demande, jamais une
   page par son corps : le serveur n'en passe pas */
function relais(texte, fini, abandon, op) {
  const long = !!(op && op.long), t0 = Date.now();
  let rendu = false, appel = null; const rendre = (c, o) => { if (!rendu) { rendu = true; fini(c, o); } };
  abandon(() => { rendu = true; if (appel) appel.destroy(); });
  if (texte === null) return rendre(413, { erreur: 'demande trop longue' });
  let d; try { d = JSON.parse(texte); } catch (e) { return rendre(400, { erreur: 'json invalide' }); }
  if (BEDROCK && !BEDROCK.sdk) return rendre(503, { erreur: 'module introuvable : @anthropic-ai/bedrock-sdk' });
  /* plusieurs clés de services différents dans le même fichier : celles qui ont la forme de ce service d'abord */
  const toutes = BEDROCK ? [] : clesIA(), forme = GOOGLE ? cleGoogle : SERVICE && /(^|\.)nvidia\.com$/.test(SERVICE.hostname) ? (c => /^nvapi-/.test(c)) : null;
  const cles = forme && toutes.some(forme) ? toutes.filter(forme) : toutes;
  if (!pret()) return rendre(503, { erreur: LOCAL ? 'aucun modèle' : 'aucune clé' });
  const depart = CLE_BONNE < cles.length ? CLE_BONNE : 0;
  const msgs = (Array.isArray(d && d.messages) ? d.messages : []).filter(m => m && (m.role === 'system' || m.role === 'user') && typeof m.content === 'string').slice(0, 6).map(m => ({ role: m.role, content: m.content }));
  if (!msgs.length) return rendre(400, { erreur: 'aucun message' });
  if (fermes.size >= MODELES.length) fermes.clear();
  /* le modèle choisi dans la page, s'il est de la liste : lui seul ; sinon la liste, dans son ordre */
  const voulu = d && typeof d.modele === 'string' && MODELES.includes(d.modele) ? d.modele : '';
  /* (S11) la réserve dans l'ordre mesuré, le plus rapide d'abord */
  const essais = voulu ? [voulu] : ordonner(MODELES.filter(m => !fermes.has(m)));
  if (BEDROCK) return versBedrock(msgs, essais, rendre, a => { appel = a; }, () => rendu, long);
  /* la réserve : les clés de chaque fournisseur, lues une fois pour cette demande */
  const parF = RESERVE ? clesParFournisseur() : null;
  /* `k` : combien de clés ce modèle a déjà essayées (la première est la dernière qui a répondu) ; `ta` : le début de la
     tentative de ce modèle, toutes ses clés comprises (S11 : sa durée et son issue sont mesurées) */
  const essayer = (i, k = 0, ta = Date.now()) => {
    if (rendu) return;
    const paire = RESERVE ? RESERVE.find(p => p.id === essais[i]) : null, F = paire ? FOURNISSEURS[paire.f] : null;
    const sesCles = paire ? (parF[paire.f] || []) : cles, dep = paire ? ((BONNES[paire.f] || 0) < sesCles.length ? (BONNES[paire.f] || 0) : 0) : depart;
    const n = (dep + k) % Math.max(1, sesCles.length), cle = sesCles[n] || '', autreCle = () => k + 1 < sesCles.length ? (essayer(i, k + 1, ta), true) : false;
    const id = essais[i], modele = paire ? paire.modele : id, google = paire ? !!F.google : GOOGLE, cible = paire ? new URL(F.url) : SERVICE;
    const demande = { model: modele, temperature: 0.1, max_tokens: long ? 8000 : 3000, messages: msgs };
    /* Gemini : une réflexion courte ; son JSON se lit dans la réponse (Blue l'extrait), sans response_format */
    if (google) demande.reasoning_effort = 'low';
    else if (d.json) demande.response_format = { type: 'json_object' };
    const corps = JSON.stringify(demande), suivant = (c, o) => { if (!rendu) noter(id, Date.now() - ta, false); return i + 1 < essais.length ? essayer(i + 1) : rendre(c, o); };
    /* la clé ne part que si elle existe : un service du poste n'en demande pas */
    const entetes = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corps) }; if (cle) entetes.Authorization = 'Bearer ' + cle;
    /* une réponse longue (une vue, un rapport) ne dit rien avant d'avoir fini : son silence peut durer deux minutes */
    appel = (cible.protocol === 'https:' ? https : http).request(cible, { method: 'POST', timeout: long ? Math.max(DELAI, 120000) : DELAI, headers: entetes }, rp => {
      const b = []; rp.on('data', c => b.push(c));
      rp.on('end', () => {
        let o = null; try { o = JSON.parse(Buffer.concat(b).toString('utf8')); } catch (e) { }
        const s = rp.statusCode;
        /* un modèle qui réfléchit sans rien écrire (sa réflexion seule, coupée) laisse la place au suivant */
        if (s === 200 && o && o.choices && o.choices[0] && o.choices[0].message) { if (cle) { if (paire) BONNES[paire.f] = n; else CLE_BONNE = n; } if (!String(o.choices[0].message.content || '').trim()) return suivant(502, { erreur: 'réponse vide' }); DERNIER = { modele: id, ms: Date.now() - t0, t: Date.now() }; if (!rendu) noter(id, Date.now() - ta, true); return rendre(200, { ok: true, texte: String(o.choices[0].message.content), modele: id }); }
        /* une clé refusée ou à bout de quota : la suivante, pour le même modèle ; toutes : comme avant (dans la réserve, le
           fournisseur suivant) ; un crédit épuisé (402) : le suivant */
        if (s === 401 || s === 403) return autreCle() || (paire ? suivant(401, { erreur: 'clé refusée' }) : (rendu || noter(id, Date.now() - ta, false), rendre(401, { erreur: 'clé refusée' })));
        if (s === 402) return autreCle() || suivant(429, { erreur: 'crédit épuisé' });
        if (s === 429) { if (autreCle()) return; if (String(rp.headers['x-ratelimit-limit-req-minute']) === '0') fermes.add(id); return suivant(429, { erreur: 'quota atteint' }); }
        if (s >= 500) return suivant(502, { erreur: 'service en panne (' + s + ')' });
        /* un modèle que le service ne connaît pas (retiré, ou mal écrit ; 410 : en fin de vie) laisse la place au suivant */
        if (s === 404 || s === 410) return suivant(502, { erreur: 'modèle introuvable' });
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
  const A = BEDROCK.sdk.Anthropic, effort = BEDROCK.effort, t0 = Date.now();
  const systeme = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n\n'), demandes = msgs.filter(m => m.role === 'user').map(m => ({ role: 'user', content: m.content }));
  if (!demandes.length) return rendre(400, { erreur: 'aucun message' });
  let client; try { client = clientBedrock(); } catch (e) { return rendre(503, { erreur: 'aucune clé' }); }
  const ctrl = new AbortController(); poser({ destroy: () => ctrl.abort() });
  const essayer = async i => {
    if (rendu()) return;
    const modele = essais[i], ta = Date.now(), suivant = (c, o) => { if (!rendu()) noter(modele, Date.now() - ta, false); return i + 1 < essais.length ? essayer(i + 1) : rendre(c, o); };
    try {
      const r = await client.messages.create(Object.assign({ model: modele, max_tokens: long ? 8192 : 4096, output_config: { effort: effort }, messages: demandes },
        systeme ? { system: [{ type: 'text', text: systeme, cache_control: { type: 'ephemeral' } }] } : {}), { signal: ctrl.signal });
      if (r.stop_reason === 'refusal') return suivant(502, { erreur: 'demande refusée par le modèle' });
      const texte = r.content.filter(b => b.type === 'text').map(b => b.text).join('');
      if (!texte) return suivant(502, { erreur: 'réponse illisible (' + (r.stop_reason || 'vide') + ')' });
      DERNIER = { modele: modele, ms: Date.now() - t0, t: Date.now() }; if (!rendu()) noter(modele, Date.now() - ta, true);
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

module.exports = { relais, cleIA, pret, etat, regler, jetonBedrock, modeleBedrock, identiteAWS, NVIDIA, GEMINI, cleGoogle, nomModele, FOURNISSEURS, ORDRE_RESERVE, clesParFournisseur, mesures, garderMesures };
