/* La conversation à la voix (03/12/2026, l'idée 7 de la page « Les agents qui manient le bureau » ; le propriétaire :
   « je valide tout … go ») : ce qui écoute, sur le poste, dans le processus principal.

   - La reconnaissance est celle de Windows, hors ligne : System.Speech (le moteur de bureau de SAPI), en français quand
     le poste a cette langue avec sa reconnaissance vocale. La voix ne part pas du poste, et rien n'est écrit sur le
     disque (ni son, ni texte). Un service (plus naturel, mais la voix partirait) reste un choix futur (PLAN.md).
   - Un petit processus d'aide à lui (PowerShell 5.1, son C# compilé en mémoire), à part de celui de l'écran
     (ecran.cjs) : lancé à la demande, chaque commande bornée, arrêté à la fin de la conversation. Il parle par lignes
     JSON en ASCII : ses réponses portent `r`, ses événements `ev` (`entendu`, `phrase`).
   - preparer() : le processus d'aide démarré et la langue cherchée, sans ouvrir le micro ; { pret: true, langue } ou
     { pret: false, raison: 'systeme' | 'langue' | 'aide', message } (une phrase, que la page dit en proposant la dictée
     de Windows).
   - ecouter() : le micro ouvert jusqu'à la première phrase reconnue, puis refermé (Blue ne s'entend pas répondre) ;
     SILENCE_MS sans rien entendre arrête tout (`silence`). pause() le referme ; arreter(raison) arrête le processus
     d'aide (et dit `fin` si une raison est donnée).
   - Les événements (surEvenement) : { type: 'phrase', texte, quoi } (quoi : comprendre(texte)), { type: 'entendu' },
     { type: 'fin', raison, message }.
   - comprendre(texte) : « merci, c'est tout » finit ; « oui, confirme » confirme une carte, et rien d'autre ; « non »,
     « annule » l'annulent ; un « oui » seul ne confirme rien (`oui`) ; le reste est une question.
   - accelDe(texte), lisible(accel) : le raccourci réglable (« toucheVoix » dans blue.json), entre la forme d'Electron
     (« CommandOrControl+Alt+Space ») et celle qui se lit (« Ctrl+Alt+Espace ») ; il tient Ctrl, Alt ou la touche
     Windows, avec une lettre, un chiffre, Espace ou une touche F.
   En essai, `simule` tient lieu de processus d'aide (une commande → sa réponse ; evenement(o) pour ce qu'il entendrait),
   et `commande` en lance un faux (les vérifications, dans Node seul). */
'use strict';
const { spawn } = require('child_process');

/* le silence qui arrête la conversation ; les bornes de chaque commande (la première compile le C# : `pret`) */
const SILENCE_MS = 20000;
const BORNES = { pret: 20000, preparer: 10000, ecouter: 10000, pause: 4000 };
/* une phrase que le moteur reconnaît à moins que cela est laissée (un bruit pris pour des mots) */
const CONFIANCE_MIN = 0.2;
const TOUCHE_VOIX = 'CommandOrControl+Alt+Space';
const MESSAGES = {
  systeme: 'Parler avec moi demande la reconnaissance vocale de Windows, qui n\'existe pas sur ce système.',
  langue: 'La reconnaissance de la voix en français n\'est pas installée sur cet ordinateur (Paramètres de Windows, Heure et langue : le français, avec sa reconnaissance vocale) ; en attendant, la dictée de Windows peut écrire pour vous.',
  aide: 'La reconnaissance de la voix de Windows ne démarre pas sur cet ordinateur ; la dictée de Windows peut écrire pour vous.',
  micro: 'Je ne trouve pas de micro sur cet ordinateur.',
  silence: 'Je n\'entends plus rien : j\'arrête la conversation.'
};

/* ---- comprendre ce qui est dit ---- */
const plat = s => ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const FIN = /^ (?:(?:bon |ok |alors )?merci(?: beaucoup| bien| blue)? )?(?:c est tout|ce sera tout|ca sera tout)(?: merci(?: beaucoup)?)?(?: blue)? $|^ (?:au revoir(?: blue)?|fin de la conversation|arrete la conversation|on arrete la conversation|stop) $/;
const CONFIRMER = /^ (?:oui (?:je )?confirme[rz]?|oui (?:je )?confirme[rz]? (?:s il (?:te|vous) plait|merci)) $/;
const ANNULER = /^ (?:non|non merci|non annule[rz]?|annule[rz]?|surtout pas|laisse tomber|laissez tomber) $/;
const OUI = /^ (?:oui|ouais|ok|okay|d accord|vas y|allez y|c est ca|exact|exactement|parfait|confirme[rz]?|je confirme|valide[rz]?|go) $/;
function comprendre(texte) {
  const t = nettoyer(texte), p = plat(t);
  if (!t) return { quoi: 'rien', texte: '' };
  if (FIN.test(p)) return { quoi: 'fin', texte: t };
  if (CONFIRMER.test(p)) return { quoi: 'confirmer', texte: t };
  if (ANNULER.test(p)) return { quoi: 'annuler', texte: t };
  if (OUI.test(p)) return { quoi: 'oui', texte: t };
  return { quoi: 'question', texte: t };
}
/* la phrase telle qu'elle part : sur une ligne, 500 caractères, une majuscule au début */
function nettoyer(texte) {
  const t = String(texte == null ? '' : texte).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/* ---- le raccourci ---- */
const MODS = { ctrl: 'CommandOrControl', control: 'CommandOrControl', commandorcontrol: 'CommandOrControl', cmdorctrl: 'CommandOrControl', cmd: 'CommandOrControl', command: 'CommandOrControl', alt: 'Alt', option: 'Alt', shift: 'Shift', maj: 'Shift', win: 'Super', windows: 'Super', super: 'Super', meta: 'Super' };
const ORDRE = ['CommandOrControl', 'Alt', 'Shift', 'Super'];
function toucheDe(x) {
  if (/^[a-z0-9]$/i.test(x)) return x.toUpperCase();
  const f = /^f([1-9]|1\d|2[0-4])$/i.exec(x); if (f) return 'F' + f[1];
  return /^(espace|space|barre d'espace)$/i.test(x) ? 'Space' : null;
}
function accelDe(texte) {
  const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean);
  if (l.length < 2 || l.length > 5) return null;
  const mods = new Set(); let touche = null;
  for (const x of l) {
    const m = MODS[x.toLowerCase()];
    if (m) { mods.add(m); continue; }
    if (touche) return null;
    touche = toucheDe(x); if (!touche) return null;
  }
  if (!touche || !(mods.has('CommandOrControl') || mods.has('Alt') || mods.has('Super'))) return null;
  return ORDRE.filter(m => mods.has(m)).concat([touche]).join('+');
}
const lisible = accel => String(accel || '').split('+').filter(Boolean).map(x => x === 'CommandOrControl' ? 'Ctrl' : x === 'Super' ? 'Win' : x === 'Shift' ? 'Maj' : x === 'Space' ? 'Espace' : x).join('+');

/* une promesse bornée : passé `ms`, une erreur `lent` */
const borne = (p, ms) => new Promise((ok, ko) => {
  const t = setTimeout(() => ko(Object.assign(new Error('la reconnaissance de la voix ne répond pas'), { lent: true })), ms);
  Promise.resolve(p).then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); ko(e); });
});

class Voix {
  constructor(op) {
    op = op || {};
    this.plateforme = op.plateforme || process.platform;
    this.simule = typeof op.simule === 'function' ? op.simule : null;
    this.commande = Array.isArray(op.commande) ? op.commande : null; this.env = op.env || null;
    this.silenceMs = op.silence > 0 ? op.silence : SILENCE_MS;
    this.bornes = Object.assign({}, BORNES, op.bornes || {});
    this.surEvenement = typeof op.surEvenement === 'function' ? op.surEvenement : () => {};
    this.aide = null; this.pret = null; this.attente = []; this.tampon = ''; this.ecoute = false; this.silenceT = null;
  }
  disponible() { return !!(this.simule || this.commande || this.plateforme === 'win32'); }
  emettre(ev) { try { this.surEvenement(ev); } catch (e) { } }
  /* ---- le processus d'aide ---- */
  demarrer() {
    if (this.aide) return this.pret;
    const [cmd, args] = this.commande || ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(CHARGEUR_WINDOWS, 'utf16le').toString('base64')]];
    let a;
    try { a = spawn(cmd, args, Object.assign({ stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }, this.env ? { env: Object.assign({}, process.env, this.env) } : {})); }
    catch (e) { return Promise.reject(new Error('le processus d\'aide ne démarre pas')); }
    this.aide = a; this.tampon = '';
    const pret = this.pret = new Promise((ok, ko) => { this.surPret = ok; this.surEchec = ko; }); pret.catch(() => {});
    a.stdin.on('error', () => {});
    /* sous Windows, la ligne de commande ne porte qu'un petit chargeur : le script arrive par l'entrée, en base64 */
    if (!this.commande) a.stdin.write(Buffer.from(AIDE_WINDOWS, 'utf8').toString('base64') + '\n');
    let erreurs = '';
    a.stdout.setEncoding('utf8');
    a.stdout.on('data', d => { if (this.aide !== a) return; this.tampon += d; let i; while ((i = this.tampon.indexOf('\n')) >= 0) { const l = this.tampon.slice(0, i).trim(); this.tampon = this.tampon.slice(i + 1); if (l) this.recevoir(l); } });
    a.stderr.on('data', d => { erreurs = (erreurs + d).slice(-2000); });
    const mort = msg => {
      if (this.aide !== a) return;
      const e = new Error(msg); this.aide = null; this.pret = null;
      if (this.surEchec) this.surEchec(e); this.surPret = this.surEchec = null;
      this.attente.splice(0).forEach(x => x.ko(e));
      /* mort pendant qu'il écoutait : la conversation s'arrête, et le dit */
      if (this.ecoute) { this.ecoute = false; clearTimeout(this.silenceT); this.emettre({ type: 'fin', raison: 'aide', message: MESSAGES.aide }); }
    };
    a.on('error', () => mort('le processus d\'aide ne démarre pas'));
    a.on('exit', () => mort('le processus d\'aide s\'est arrêté' + (erreurs.trim() ? ' : ' + erreurs.trim().split('\n').pop().slice(0, 200) : '')));
    return pret;
  }
  recevoir(l) {
    let o; try { o = JSON.parse(l); } catch (e) { return; }
    if (!o || typeof o !== 'object') return;
    if (o.demarre) { if (this.surPret) this.surPret(); this.surPret = this.surEchec = null; return; }
    if (o.ev) return this.evenement(o);
    if (o.r) { const x = this.attente.shift(); if (x) x.ok(o); }
  }
  /* une commande, bornée ; un processus d'aide qui ne répond pas à temps est arrêté (ses réponses suivraient décalées) */
  async commander(c, ms) {
    if (this.simule) return borne(Promise.resolve().then(() => this.simule(c)), ms).then(r => r || {});
    try { await borne(this.demarrer(), this.bornes.pret); } catch (e) { this.arreter(null); throw e; }
    const a = this.aide; if (!a) throw new Error('le processus d\'aide s\'est arrêté');
    const p = new Promise((ok, ko) => { this.attente.push({ ok: ok, ko: ko }); a.stdin.write(JSON.stringify(c).replace(/[\u007f-￿]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')) + '\n'); });
    try { return await borne(p, ms); } catch (e) { if (e && e.lent && this.aide === a) this.arreter(null); throw e; }
  }
  /* ---- ce qu'il entend ---- */
  evenement(o) {
    if (o.ev === 'entendu') { if (this.ecoute) { this.armer(); this.emettre({ type: 'entendu' }); } return; }
    if (o.ev !== 'phrase' || !this.ecoute) return;
    const t = nettoyer(o.texte), c = Number(o.confiance);
    /* rien, ou un bruit pris pour des mots : il écoute encore */
    if (!t || (o.confiance != null && Number.isFinite(c) && c < CONFIANCE_MIN)) { this.armer(); return; }
    this.ecoute = false; clearTimeout(this.silenceT); this.silenceT = null;
    this.commander({ f: 'pause' }, this.bornes.pause).catch(() => {});
    this.emettre({ type: 'phrase', texte: t, quoi: comprendre(t).quoi });
  }
  armer() {
    clearTimeout(this.silenceT);
    this.silenceT = setTimeout(() => { this.silenceT = null; if (this.ecoute) this.arreter('silence'); }, this.silenceMs);
  }
  /* ---- ce que la page demande ---- */
  async preparer() {
    if (!this.disponible()) return { pret: false, raison: 'systeme', message: MESSAGES.systeme };
    let r;
    try { r = await this.commander({ f: 'preparer' }, this.bornes.preparer); }
    catch (e) { this.arreter(null); return { pret: false, raison: 'aide', message: MESSAGES.aide }; }
    if (!r || r.ok === false) { this.arreter(null); return { pret: false, raison: 'aide', message: MESSAGES.aide }; }
    if (!r.pret) { this.arreter(null); return { pret: false, raison: 'langue', message: MESSAGES.langue, langues: (Array.isArray(r.langues) ? r.langues : []).slice(0, 12).map(String) }; }
    return { pret: true, langue: String(r.langue || 'fr-FR') };
  }
  async ecouter() {
    if (!this.disponible()) throw new Error(MESSAGES.systeme);
    if (this.ecoute) { this.armer(); return true; }
    const r = await this.commander({ f: 'ecouter' }, this.bornes.ecouter);
    if (!r || !r.ok) throw new Error(r && r.erreur === 'micro' ? MESSAGES.micro : r && r.erreur === 'langue' ? MESSAGES.langue : MESSAGES.aide);
    this.ecoute = true; this.armer();
    return true;
  }
  async pause() {
    this.ecoute = false; clearTimeout(this.silenceT); this.silenceT = null;
    if (this.aide || this.simule) await this.commander({ f: 'pause' }, this.bornes.pause).catch(() => {});
    return true;
  }
  arreter(raison) {
    this.ecoute = false; clearTimeout(this.silenceT); this.silenceT = null;
    if (this.simule) { try { this.simule({ f: 'fin' }); } catch (e) { } }
    const a = this.aide; this.aide = null; this.pret = null; this.surPret = this.surEchec = null;
    if (a) { try { a.stdin.end(); } catch (e) { } try { a.kill(); } catch (e) { } }
    this.attente.splice(0).forEach(x => x.ko(new Error('arrêté')));
    if (raison) this.emettre({ type: 'fin', raison: raison, message: MESSAGES[raison] || '' });
  }
  /* le numéro du processus d'aide (les vérifications : arrêté, il n'existe plus) */
  pid() { return this.aide ? this.aide.pid : null; }
}

/* ---- le processus d'aide de Windows ----
   System.Speech : le moteur de reconnaissance installé pour le français (fr-FR d'abord), la dictée libre
   (DictationGrammar), le micro par défaut. `preparer` ne touche pas au micro ; `ecouter` l'ouvre (une reconnaissance
   continue, dont chaque phrase est dite) ; `pause` le referme. Les événements du moteur arrivent sur ses propres fils et
   s'écrivent sous un verrou ; tout ce qui sort est en ASCII (\uXXXX). */
const CHARGEUR_WINDOWS = '$s = [Console]::In.ReadLine(); if ($s) { Invoke-Expression ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s))) }';
const AIDE_WINDOWS = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @'
using System;
using System.Globalization;
using System.Speech.Recognition;
using System.Text;
using System.Threading;
public static class BlueVoix {
  static SpeechRecognitionEngine moteur;
  static volatile bool ecoute, enCours;
  static readonly object verrou = new object();
  public static void Ecrire(string s) { lock (verrou) { Console.Out.Write(s + "\n"); Console.Out.Flush(); } }
  public static string J(string s) {
    var b = new StringBuilder("\"");
    foreach (char c in s ?? "") {
      if (c == '"' || c == '\\') { b.Append('\\'); b.Append(c); }
      else if (c < 32 || c > 126) b.Append("\\u" + ((int)c).ToString("x4"));
      else b.Append(c);
    }
    return b.Append('"').ToString();
  }
  static RecognizerInfo Francais() {
    RecognizerInfo choisi = null;
    foreach (RecognizerInfo r in SpeechRecognitionEngine.InstalledRecognizers()) {
      if (r.Culture == null || r.Culture.TwoLetterISOLanguageName != "fr") continue;
      if (choisi == null || r.Culture.Name == "fr-FR") choisi = r;
    }
    return choisi;
  }
  public static string Preparer() {
    var langues = new StringBuilder("[");
    foreach (RecognizerInfo r in SpeechRecognitionEngine.InstalledRecognizers()) { if (langues.Length > 1) langues.Append(','); langues.Append(J(r.Culture == null ? "" : r.Culture.Name)); }
    langues.Append(']');
    RecognizerInfo f = Francais();
    if (f == null) return "{\"r\":1,\"ok\":true,\"pret\":false,\"langues\":" + langues + "}";
    return "{\"r\":1,\"ok\":true,\"pret\":true,\"langue\":" + J(f.Culture.Name) + ",\"langues\":" + langues + "}";
  }
  public static string Ecouter() {
    if (moteur == null) {
      RecognizerInfo f = Francais();
      if (f == null) return "{\"r\":1,\"ok\":false,\"erreur\":\"langue\"}";
      var m = new SpeechRecognitionEngine(f);
      m.LoadGrammar(new DictationGrammar());
      m.SpeechDetected += delegate (object s, SpeechDetectedEventArgs e) { if (ecoute) Ecrire("{\"ev\":\"entendu\"}"); };
      m.SpeechRecognized += delegate (object s, SpeechRecognizedEventArgs e) {
        if (!ecoute || e.Result == null || string.IsNullOrEmpty(e.Result.Text)) return;
        Ecrire("{\"ev\":\"phrase\",\"texte\":" + J(e.Result.Text) + ",\"confiance\":" + e.Result.Confidence.ToString("0.000", CultureInfo.InvariantCulture) + "}");
      };
      m.RecognizeCompleted += delegate (object s, RecognizeCompletedEventArgs e) { enCours = false; };
      moteur = m;
    }
    if (!enCours) {
      try { moteur.SetInputToDefaultAudioDevice(); } catch (Exception) { return "{\"r\":1,\"ok\":false,\"erreur\":\"micro\"}"; }
      enCours = true;
      try { moteur.RecognizeAsync(RecognizeMode.Multiple); } catch (InvalidOperationException) { }
    }
    ecoute = true;
    return "{\"r\":1,\"ok\":true}";
  }
  public static string Pause() {
    ecoute = false;
    if (moteur != null && enCours) {
      try { moteur.RecognizeAsyncCancel(); } catch (Exception) { }
      int n = 0; while (enCours && n++ < 150) Thread.Sleep(20);
    }
    return "{\"r\":1,\"ok\":true}";
  }
}
'@
[BlueVoix]::Ecrire('{"demarre":1}')
while ($true) {
  $l = [Console]::In.ReadLine()
  if ($null -eq $l) { exit 0 }
  try { $c = ConvertFrom-Json $l } catch { continue }
  $r = '{"r":1,"ok":false,"erreur":"commande"}'
  try {
    switch ([string]$c.f) {
      'preparer' { $r = [BlueVoix]::Preparer() }
      'ecouter' { $r = [BlueVoix]::Ecouter() }
      'pause' { $r = [BlueVoix]::Pause() }
      'fin' { [BlueVoix]::Pause() | Out-Null; exit 0 }
    }
  } catch { $r = '{"r":1,"ok":false,"erreur":' + [BlueVoix]::J([string]$_.Exception.Message) + '}' }
  [BlueVoix]::Ecrire($r)
}
`;

module.exports = { Voix, comprendre, nettoyer, accelDe, lisible, MESSAGES, SILENCE_MS, TOUCHE_VOIX, CONFIANCE_MIN };
