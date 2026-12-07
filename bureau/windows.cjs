/* Les actions natives de Windows (02/12/2026, la revue sur le poste : « vide la corbeille », « combien d'espace libre ? »,
   « mets le mode sombre », « monte le son », « installe VLC » finissaient en « je n'ai pas accès », ou dans la prise de main
   par l'écran, qui a mis 4 minutes pour annoncer un mode sombre qu'elle n'avait pas changé). Ici, ce qui se fait en une
   commande de Windows se fait en une commande, après une carte, et son résultat se relit quand il peut l'être.

   Module pur, sans dépendance : il dit quelles commandes lancer (jamais par un shell : un exécutable et ses arguments),
   valide ce que la page envoie, et lit ce que Windows et winget répondent. Le processus principal (main.cjs) les lance ;
   les vérifications le lisent seul dans Node. Rien de ce qu'il lit ne part vers une IA. */
'use strict';

const PS = ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command'];
/* PowerShell 5.1 écrit dans la page de code de la console : sans cela, « Paramètres » arrive « ParamŠtres » */
const UTF8 = '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ';
const ps = script => ({ cmd: PS[0], args: PS.slice(1).concat([UTF8 + script]) });
const PERSO = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize';

/* les pages des Paramètres de Windows (ms-settings:), par leurs mots ; une page s'ouvre, rien ne s'y change seul */
const PARAMETRES = [
  { cle: 'wifi', nom: 'Wi-Fi', uri: 'ms-settings:network-wifi', mots: ['wifi', 'wi fi', 'reseau sans fil', 'sans fil'] },
  { cle: 'bluetooth', nom: 'Bluetooth et appareils', uri: 'ms-settings:bluetooth', mots: ['bluetooth', 'casque', 'ecouteur', 'appareil', 'appareils', 'peripherique', 'peripheriques'] },
  { cle: 'reseau', nom: 'Réseau et Internet', uri: 'ms-settings:network-status', mots: ['reseau', 'internet', 'connexion', 'ethernet'] },
  { cle: 'vpn', nom: 'VPN', uri: 'ms-settings:network-vpn', mots: ['vpn'] },
  { cle: 'mode-avion', nom: 'Mode Avion', uri: 'ms-settings:network-airplanemode', mots: ['mode avion', 'avion'] },
  { cle: 'affichage', nom: 'Affichage', uri: 'ms-settings:display', mots: ['affichage', 'ecran', 'resolution', 'luminosite', 'mise a l echelle', 'echelle', 'double ecran', 'second ecran'] },
  { cle: 'son', nom: 'Son', uri: 'ms-settings:sound', mots: ['son', 'audio', 'haut parleur', 'micro', 'microphone', 'volume'] },
  { cle: 'notifications', nom: 'Notifications', uri: 'ms-settings:notifications', mots: ['notification', 'notifications', 'ne pas deranger'] },
  { cle: 'alimentation', nom: 'Alimentation et batterie', uri: 'ms-settings:powersleep', mots: ['alimentation', 'batterie', 'veille', 'mise en veille', 'economie d energie'] },
  { cle: 'stockage', nom: 'Stockage', uri: 'ms-settings:storagesense', mots: ['stockage', 'espace disque', 'disque'] },
  { cle: 'imprimantes', nom: 'Imprimantes et scanners', uri: 'ms-settings:printers', mots: ['imprimante', 'imprimantes', 'scanner', 'scanners'] },
  { cle: 'souris', nom: 'Souris', uri: 'ms-settings:mousetouchpad', mots: ['souris', 'pave tactile', 'touchpad'] },
  { cle: 'clavier', nom: 'Clavier et saisie', uri: 'ms-settings:typing', mots: ['clavier', 'saisie', 'disposition'] },
  { cle: 'langue', nom: 'Langue et région', uri: 'ms-settings:regionlanguage', mots: ['langue', 'langues', 'region'] },
  { cle: 'date', nom: 'Date et heure', uri: 'ms-settings:dateandtime', mots: ['date', 'heure', 'fuseau', 'fuseau horaire'] },
  { cle: 'couleurs', nom: 'Couleurs (mode sombre ou clair)', uri: 'ms-settings:colors', mots: ['couleur', 'couleurs', 'theme', 'mode sombre', 'mode clair'] },
  { cle: 'fond', nom: 'Arrière-plan', uri: 'ms-settings:personalization-background', mots: ['fond d ecran', 'arriere plan', 'fond', 'wallpaper'] },
  { cle: 'verrouillage', nom: 'Écran de verrouillage', uri: 'ms-settings:lockscreen', mots: ['ecran de verrouillage', 'verrouillage'] },
  { cle: 'applications', nom: 'Applications installées', uri: 'ms-settings:appsfeatures', mots: ['application', 'applications', 'programme', 'programmes', 'logiciel', 'logiciels', 'desinstaller'] },
  { cle: 'demarrage', nom: 'Applications au démarrage', uri: 'ms-settings:startupapps', mots: ['demarrage', 'au demarrage'] },
  { cle: 'mises-a-jour', nom: 'Windows Update', uri: 'ms-settings:windowsupdate', mots: ['mise a jour', 'mises a jour', 'update', 'windows update'] },
  { cle: 'comptes', nom: 'Comptes', uri: 'ms-settings:yourinfo', mots: ['compte', 'comptes', 'mot de passe windows', 'connexion windows'] },
  { cle: 'confidentialite', nom: 'Confidentialité et sécurité', uri: 'ms-settings:privacy', mots: ['confidentialite', 'vie privee', 'securite', 'camera', 'localisation'] },
  { cle: 'accessibilite', nom: 'Accessibilité', uri: 'ms-settings:easeofaccess', mots: ['accessibilite', 'loupe', 'narrateur', 'contraste'] },
  { cle: 'concentration', nom: 'Focus', uri: 'ms-settings:focus', mots: ['focus', 'assistant de concentration'] },
  { cle: 'systeme', nom: 'Système', uri: 'ms-settings:about', mots: ['systeme', 'informations systeme', 'a propos', 'nom du pc', 'nom de l ordinateur'] }
];
/* la page dont un mot est dans la demande (déjà mise à plat : minuscules, sans accents, entourée d'espaces), le plus long
   d'abord (« mode avion » avant « avion », « espace disque » avant « disque ») */
function parametreDit(P) {
  let r = null, lg = 0;
  for (const p of PARAMETRES) for (const m of p.mots) if (P.includes(' ' + m + ' ') && m.length > lg) { r = p; lg = m.length; }
  return r;
}
const parametre = cle => PARAMETRES.find(p => p.cle === cle) || null;

/* ce qui ne se lance pas par Blue depuis le menu Démarrer : ce qui exécute des commandes ou touche au registre (la
   personne l'ouvre elle-même ; la prise de main a ses gardes pour eux) */
const SENSIBLES = /(^|\W)(power ?shell|terminal|invite de commandes?|command prompt|cmd|regedit|editeur du registre|registry editor|wsl|ubuntu|bash|git bash|services|gestionnaire des taches|task manager|mmc|stratégie de groupe|strategie de groupe|gpedit)(\W|$)/i;
const plat = s => ' ' + String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+]+/g, ' ').trim() + ' ';

/* les applications du menu Démarrer : ce que « Get-StartApps | ConvertTo-Json » rend ; une seule devient un objet */
function appsDe(json) {
  let l; try { l = JSON.parse(String(json || '').replace(/^﻿/, '').trim() || '[]'); } catch (e) { return []; }
  if (!Array.isArray(l)) l = [l];
  const vus = new Set(), r = [];
  for (const x of l) {
    const nom = x && String(x.Name || '').trim(), id = x && String(x.AppID || x.AppId || '').trim();
    if (!nom || !id || nom.length > 120 || id.length > 300 || /[\r\n"<>|]/.test(id) || SENSIBLES.test(nom) || /desinstall|uninstall|readme|lisez moi|aide de |help/i.test(plat(nom))) continue;
    const k = plat(nom); if (vus.has(k)) continue; vus.add(k); r.push({ nom: nom, id: id });
  }
  return r.slice(0, 600);
}
/* Les Internet Shortcuts sont limités à http(s) ; les .lnk peuvent avoir une cible vide (Store/UWP). */
function urlRaccourciValide(valeur) {
  const s = String(valeur || '').trim(); if (!s || s.length > 2048 || /[\r\n<>|]/.test(s) || SENSIBLES.test(s)) return false;
  try { const u = new URL(s); return ['http:', 'https:'].includes(u.protocol) && !!u.hostname && !u.username && !u.password; } catch (e) { return false; }
}
/* raccourcis directs du Bureau ou du Bureau public ; on lit leur nom, chemin, cible et arguments, jamais leur contenu */
function raccourcisDe(json) {
  let l; try { l = JSON.parse(String(json || '').replace(/^\uFEFF/, '').trim() || '[]'); } catch (e) { return []; }
  if (!Array.isArray(l)) l = [l];
  const vus = new Set(), r = [];
  for (const x of l) {
    const nom = x && String(x.Name || '').trim(), chemin = x && String(x.Path || '').trim(), cible = x && String(x.Target || x.Url || '').trim(), argumentsLnk = x && String(x.Arguments || '').trim();
    if (!nom || !chemin || nom.length > 120 || chemin.length > 1024 || !/\.lnk$|\.url$/i.test(chemin) || /[\r\n"<>|]/.test(chemin) || SENSIBLES.test(nom)) continue;
    const url = /\.url$/i.test(chemin);
    if (url ? !urlRaccourciValide(cible) : (cible.length > 2048 || /[\r\n<>|]/.test(cible) || SENSIBLES.test(cible)
      || argumentsLnk.length > 2048 || /[\r\n<>|]/.test(argumentsLnk) || SENSIBLES.test(argumentsLnk))) continue;
    /* deux raccourcis homonymes restent distincts : leur identité dépend du chemin, pas du nom ni de leur rang */
    const k = chemin.replace(/\//g, '\\').toLowerCase(); if (vus.has(k)) continue; vus.add(k); r.push({ nom, chemin, cible, arguments: argumentsLnk });
  }
  return r.slice(0, 300);
}
/* L'application citée en premier dans la cible gagne. Les compléments de but (« pour… », « afin de… ») ne sont pas
   une partie de la cible. Les qualificatifs génériques d'un nom (« Client SAP ») ne masquent pas son sigle distinctif. */
const VIDES = new Set(['microsoft', 'windows', 'app', 'application', 'the', 'de', 'du', 'des', 'la', 'le', 'les', 'pour', 'and', 'et', 'for', 'office', 'desktop', 'preview']);
const GENERIQUES_APP = new Set(['client', 'portail', 'portal', 'logiciel', 'logiciels', 'application', 'applications', 'appli', 'outil', 'outils', 'module', 'programme', 'programmes', 'mon', 'ma', 'mes']);
function appTrouvee(apps, mots) {
  let normalises = plat(mots).trim().split(/\s+/).filter(Boolean); if (!normalises.length) return null;
  const marqueurBut = (l, i) => l[i] === 'pour'
    || (l[i] === 'afin' && ['de', 'd'].includes(l[i + 1]))
    || (l[i] === 'dans' && l[i + 1] === 'le' && l[i + 2] === 'but' && ['de', 'd'].includes(l[i + 3]))
    || (l[i] === 'histoire' && ['de', 'd'].includes(l[i + 1]));
  let finBut = normalises.findIndex((_, i) => marqueurBut(normalises, i));
  /* « Pour prendre une note, ouvre OBS » commence par un but, mais la proposition après la virgule porte la cible. */
  if (finBut === 0) {
    const brut = String(mots || ''), suite = /[,;:]\s*(?:(?:s['’]il (?:te|vous) plait|stp|svp)\s*,?\s*)?(?:ouvre|ouvrir|lance|lancer|demarre|démarre|demarrer|démarrer)\b[\s\S]*/i.exec(brut);
    if (!suite) return null;
    const action = suite[0].search(/\b(?:ouvre|ouvrir|lance|lancer|demarre|démarre|demarrer|démarrer)\b/i);
    normalises = plat(suite[0].slice(action)).trim().split(/\s+/).filter(Boolean);
    finBut = normalises.findIndex((_, i) => marqueurBut(normalises, i));
  }
  const cible = normalises.slice(0, finBut < 0 ? normalises.length : finBut); if (!cible.length) return null;
  const contientSuite = (texte, suite) => suite.length > 0 && texte.some((_, i) => suite.every((x, j) => texte[i + j] === x));
  let meilleur = null, meilleurScore = null, ambigu = false;
  for (const a of apps) {
    const nom = plat(a.nom).trim().split(/\s+/).filter(x => x && !VIDES.has(x)); if (!nom.length) continue;
    const distinctifs = nom.length > 1 ? nom.filter(x => !GENERIQUES_APP.has(x)) : nom;
    const termes = distinctifs.length ? distinctifs : nom;
    const positions = termes.map(x => cible.indexOf(x)).filter(x => x >= 0); if (!positions.length) continue;
    const position = Math.min(...positions), couverts = termes.filter(x => cible.includes(x)).length;
    /* Comparaison lexicographique : première cible citée, nom complet explicite, puis couverture. Aucun malus de
       position ne peut annuler un score, et la longueur d'un sigle ne donne aucun bonus artificiel. */
    const score = [position, contientSuite(cible, nom) ? -1 : 0, nom.every(x => cible.includes(x)) ? -1 : 0, -couverts, termes.length, nom.length];
    const compare = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
    const c = meilleurScore ? compare(score, meilleurScore) : -1;
    if (c < 0) { meilleurScore = score; meilleur = a; ambigu = false; }
    else if (c === 0 && meilleur && a.id !== meilleur.id) ambigu = true;
  }
  return ambigu ? null : meilleur;
}

/* winget search : un tableau dont l'en-tête est traduit (« Nom ID Version », « Name Id Version ») et souligné de tirets ;
   les colonnes se lisent à la place de leurs titres. Rend [{ nom, id, version }], cinq au plus */
function paquetsDe(texte) {
  /* winget réécrit sa ligne de progression par des retours chariot : seule la fin de chaque ligne compte */
  const lignes = String(texte || '').split('\n').map(l => l.split('\r').filter(x => x.trim()).pop() || '').filter(l => l.trim());
  const t = lignes.findIndex(l => /^-{10,}\s*$/.test(l.trim()));
  if (t < 1) return [];
  const tete = lignes[t - 1], idx = /(?:^|\s)(ID|Id)(?=\s)/.exec(tete), ver = /(?:^|\s)(Version)(?=\s|$)/.exec(tete);
  if (!idx || !ver) return [];
  const cId = idx.index + (idx[0].length - idx[1].length), cVer = ver.index + (ver[0].length - ver[1].length);
  const r = [];
  for (const l of lignes.slice(t + 1)) {
    if (l.length <= cId) continue;
    const nom = l.slice(0, cId).trim(), id = l.slice(cId, cVer).trim().split(/\s+/)[0], version = l.slice(cVer).trim().split(/\s+/)[0] || '';
    if (nom && idValide(id)) r.push({ nom: nom.replace(/…$/, '').slice(0, 80), id: id, version: version.slice(0, 30) });
    if (r.length >= 5) break;
  }
  return r;
}
const idValide = id => /^[A-Za-z0-9][\w.+-]{1,99}$/.test(String(id || ''));

/* les commandes d'une action, validées ; une action inconnue ou une valeur hors de ses bornes lève */
function commandes(action, v) {
  switch (action) {
    case 'theme': {
      if (v !== 'sombre' && v !== 'clair') throw new Error('thème inconnu');
      const d = v === 'sombre' ? '0' : '1';
      return ['AppsUseLightTheme', 'SystemUsesLightTheme'].map(n => ({ cmd: 'reg.exe', args: ['add', PERSO, '/v', n, '/t', 'REG_DWORD', '/d', d, '/f'] }));
    }
    case 'volume': {
      const n = Math.round(+v); if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 25) throw new Error('pas de volume hors bornes');
      /* chaque touche de volume vaut 2 % ; 175 monte, 174 baisse */
      return [ps('$s = New-Object -ComObject WScript.Shell; 1..' + Math.abs(n) + ' | ForEach-Object { $s.SendKeys([char]' + (n > 0 ? 175 : 174) + ') }')];
    }
    case 'muet': return [ps('(New-Object -ComObject WScript.Shell).SendKeys([char]173)')];
    case 'luminosite': {
      const n = Math.round(+v); if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('luminosité hors bornes');
      return [ps('$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1; if (-not $m) { exit 3 }; Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = [byte]' + n + ' } | Out-Null')];
    }
    case 'corbeille': return [ps('Clear-RecycleBin -Force -ErrorAction Stop')];
    case 'verrouiller': return [{ cmd: 'rundll32.exe', args: ['user32.dll,LockWorkStation'] }];
    case 'eteindre': return [{ cmd: 'shutdown.exe', args: ['/s', '/t', '60', '/c', 'Blue : arrêt de l\'ordinateur dans une minute. Dites « annule l\'arrêt » pour l\'empêcher.'] }];
    case 'redemarrer': return [{ cmd: 'shutdown.exe', args: ['/r', '/t', '60', '/c', 'Blue : redémarrage dans une minute. Dites « annule l\'arrêt » pour l\'empêcher.'] }];
    case 'annuler-arret': return [{ cmd: 'shutdown.exe', args: ['/a'] }];
    case 'bureau': return [ps('(New-Object -ComObject Shell.Application).MinimizeAll()')];
    case 'fenetres-retour': return [ps('(New-Object -ComObject Shell.Application).UndoMinimizeAll()')];
    case 'lancer': {
      if (!v || typeof v !== 'string' || v.length > 300 || /[\r\n"<>|]/.test(v)) throw new Error('application inconnue');
      return [{ cmd: 'explorer.exe', args: ['shell:AppsFolder\\' + v] }];
    }
    case 'fermer': {
      const pids = [].concat(v || []).map(Number).filter(n => Number.isInteger(n) && n > 4 && n < 1e7).slice(0, 10);
      if (!pids.length) throw new Error('aucune fenêtre à fermer');
      return [ps('Get-Process -Id ' + pids.join(',') + ' -ErrorAction SilentlyContinue | ForEach-Object { [void]$_.CloseMainWindow() }')];
    }
    case 'installer': {
      if (!idValide(v)) throw new Error('paquet inconnu');
      return [{ cmd: 'winget.exe', args: ['install', '--id', v, '--exact', '--source', 'winget', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'] }];
    }
    default: throw new Error('action inconnue');
  }
}
/* ce qui se lit, sans rien changer */
const LECTURES = {
  apps: ps('Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress'),
  raccourcis: ps('$d = @([Environment]::GetFolderPath("Desktop"), (Join-Path $env:PUBLIC "Desktop")) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }; $r = foreach ($p in $d) { Get-ChildItem -LiteralPath $p -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".lnk", ".url" } | ForEach-Object { $target = ""; $arguments = ""; if ($_.Extension -ieq ".lnk") { try { $s = (New-Object -ComObject WScript.Shell).CreateShortcut($_.FullName); $target = $s.TargetPath; $arguments = $s.Arguments } catch {} } else { try { $line = Get-Content -LiteralPath $_.FullName -ErrorAction Stop | Where-Object { $_ -match "^URL=" } | Select-Object -First 1; if ($line) { $target = $line.Substring(4) } } catch {} }; [pscustomobject]@{ Name = $_.BaseName; Path = $_.FullName; Target = $target; Arguments = $arguments } } }; @($r) | ConvertTo-Json -Compress'),
  fenetres: ps('Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | Select-Object Id, ProcessName, MainWindowTitle | ConvertTo-Json -Compress'),
  corbeille: ps('$i = (New-Object -ComObject Shell.Application).NameSpace(10).Items(); $n = 0; $t = 0; foreach ($x in $i) { $n++; try { $t += [int64]$x.ExtendedProperty("Size") } catch {} }; "$n $t"'),
  theme: { cmd: 'reg.exe', args: ['query', PERSO, '/v', 'AppsUseLightTheme'] }
};
const chercherPaquet = nom => {
  const n = String(nom || '').trim();
  if (n.length < 2 || n.length > 60 || /["<>|&^%\r\n]/.test(n)) throw new Error('nom de logiciel invalide');
  return { cmd: 'winget.exe', args: ['search', '--name', n, '--source', 'winget', '--accept-source-agreements', '--disable-interactivity'] };
};
/* les fenêtres ouvertes : ce que « Get-Process … | ConvertTo-Json » rend ; jamais Blue lui-même */
function fenetresDe(json) {
  let l; try { l = JSON.parse(String(json || '').replace(/^﻿/, '').trim() || '[]'); } catch (e) { return []; }
  if (!Array.isArray(l)) l = [l];
  return l.filter(x => x && Number.isInteger(x.Id) && x.MainWindowTitle && !/^(electron|blue|textinputhost|applicationframehost|shellexperiencehost|searchhost|startmenuexperiencehost)$/i.test(String(x.ProcessName)))
    .map(x => ({ pid: x.Id, processus: String(x.ProcessName).slice(0, 60), titre: String(x.MainWindowTitle).slice(0, 120) })).slice(0, 60);
}
/* les fenêtres que nomme « ferme X » : par le nom du processus ou un mot du titre ; quelques noms connus (Teams est
   ms-teams, Outlook olk ou OUTLOOK, Word WINWORD) */
const ALIAS = { teams: ['ms-teams', 'teams'], outlook: ['olk', 'outlook'], word: ['winword'], excel: ['excel'], powerpoint: ['powerpnt'], 'bloc notes': ['notepad'], 'bloc note': ['notepad'], notepad: ['notepad'], calculatrice: ['calculatorapp', 'calculator'], edge: ['msedge'], chrome: ['chrome'], firefox: ['firefox'], explorateur: ['explorer'], whatsapp: ['whatsapp', 'whatsapp.root'], spotify: ['spotify'], paint: ['mspaint'], vlc: ['vlc'], zoom: ['zoom'] };
function fenetresNommees(fenetres, nom) {
  const N = plat(nom).trim(); if (N.length < 2) return [];
  const procs = ALIAS[N] || [N.replace(/ /g, '')];
  const parProc = fenetres.filter(f => procs.includes(f.processus.toLowerCase()));
  if (parProc.length) return parProc;
  return fenetres.filter(f => (' ' + plat(f.titre) + ' ').includes(' ' + N + ' ') || plat(f.processus).trim() === N);
}
const octets = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Go' : n >= 1e6 ? Math.round(n / 1e6) + ' Mo' : n >= 1e3 ? Math.round(n / 1e3) + ' Ko' : n + ' octets';

/* ---- les îles de 2026 sur le bureau (03/12/2026 ; le propriétaire : « je valide toutes tes suggestions ») ----
   Ce qui joue (la session média de Windows), le son de chaque application (ses sessions audio), le texte d'une image
   (l'OCR de Windows, hors ligne, dans la langue de la personne), la dictée de Windows (Windows + H). Lu ou joué par
   PowerShell 5.1, sans shell : un exécutable et ses arguments ; une image passe par une variable d'environnement,
   jamais dans le texte du script. Rien de ce qui est lu ne part vers une IA. */
/* attendre une opération de WinRT depuis PowerShell 5.1 (AsTask), bornée à 5 s */
const WINRT = 'Add-Type -AssemblyName System.Runtime.WindowsRuntime; $g = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq \'AsTask\' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq \'IAsyncOperation`1\' })[0]; '
  + 'function Attendre($op, [Type]$t) { $k = $g.MakeGenericMethod($t).Invoke($null, @($op)); if (-not $k.Wait(5000)) { throw \'delai\' }; $k.Result }; ';
const GSMTC = 'Windows.Media.Control.GlobalSystemMediaTransportControlsSession';
/* les sessions média (Spotify, un navigateur qui joue une vidéo, le lecteur de Windows) : l'application, le titre,
   l'artiste, l'état ; la session « courante » est celle que les touches multimédia commandent */
LECTURES.media = ps(WINRT + '$null = [' + GSMTC + 'Manager, Windows.Media.Control, ContentType = WindowsRuntime]; '
  + '$m = Attendre ([' + GSMTC + 'Manager]::RequestAsync()) ([' + GSMTC + 'Manager]); $c = $m.GetCurrentSession(); $l = @(); '
  + 'foreach ($s in $m.GetSessions()) { $p = $null; try { $p = Attendre ($s.TryGetMediaPropertiesAsync()) ([' + GSMTC + 'MediaProperties]) } catch { }; $i = $s.GetPlaybackInfo(); '
  + '$l += [pscustomobject]@{ app = [string]$s.SourceAppUserModelId; titre = $(if ($p) { [string]$p.Title } else { \'\' }); artiste = $(if ($p) { [string]$p.Artist } else { \'\' }); etat = [string]$i.PlaybackStatus; courante = [bool]($c -ne $null -and $s.SourceAppUserModelId -eq $c.SourceAppUserModelId) } }; '
  + 'ConvertTo-Json -Compress -InputObject @($l)');
const ETATS_MEDIA = { Playing: 'lecture', Paused: 'pause', Stopped: 'arret', Closed: 'arret', Opened: 'pause', Changing: 'lecture' };
/* le nom lisible de l'application d'une session (« Spotify.exe », « MSEdge », « Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic ») */
const NOMS_MEDIA = [[/spotify/i, 'Spotify'], [/msedge|edge/i, 'Microsoft Edge'], [/chrome/i, 'Google Chrome'], [/firefox/i, 'Firefox'], [/zunemusic|media ?player|wmplayer/i, 'le Lecteur multimédia'], [/vlc/i, 'VLC'], [/deezer/i, 'Deezer'], [/teams/i, 'Teams'], [/brave/i, 'Brave'], [/opera/i, 'Opera'], [/itunes|applemusic/i, 'Apple Music'], [/whatsapp/i, 'WhatsApp']];
const nomMedia = app => { const a = String(app || ''); const n = NOMS_MEDIA.find(([re]) => re.test(a)); return n ? n[1] : a.replace(/!.*$/, '').replace(/_[a-z0-9]{13}$/i, '').replace(/\.exe$/i, '').split(/[.\\/]/).pop().slice(0, 40) || 'une application'; };
function mediaDe(json) {
  let l; try { l = JSON.parse(String(json || '').replace(/^﻿/, '').trim() || '[]'); } catch (e) { return []; }
  if (!Array.isArray(l)) l = [l];
  return l.filter(x => x && typeof x === 'object' && x.app).map(x => ({ app: nomMedia(x.app), titre: String(x.titre || '').replace(/\s+/g, ' ').trim().slice(0, 120), artiste: String(x.artiste || '').replace(/\s+/g, ' ').trim().slice(0, 80), etat: ETATS_MEDIA[x.etat] || (/^[0-9]$/.test(String(x.etat)) ? ['arret', 'arret', 'lecture', 'lecture', 'lecture', 'pause'][+x.etat] || 'arret' : 'arret'), courante: !!x.courante }))
    .sort((a, b) => ((b.etat === 'lecture') - (a.etat === 'lecture')) || ((b.etat === 'pause') - (a.etat === 'pause')) || (b.courante - a.courante)).slice(0, 8);
}
/* les touches multimédia (le même chemin que celles du volume : 179 lecture ou pause, 176 suivant, 177 précédent) */
const TOUCHES_MEDIA = { bascule: 179, suivant: 176, precedent: 177 };
/* le son de chaque application : les sessions audio de la sortie par défaut (Core Audio, par C# dans PowerShell, comme
   l'aide d'ecran.cjs), lues ; et un réglage (un volume de 0 à 100, ou muet) pour des processus que main vient de lire */
const SONS_CS = ['using System; using System.Collections.Generic; using System.Runtime.InteropServices;',
  'public static class BlueSons {',
  '[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerateur {}',
  '[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMMDeviceEnumerator { [PreserveSig] int EnumAudioEndpoints(int flux, int etat, out IntPtr l); [PreserveSig] int GetDefaultAudioEndpoint(int flux, int role, out IMMDevice d); }',
  '[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMMDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }',
  '[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioSessionManager2 { [PreserveSig] int GetAudioSessionControl(IntPtr g, int f, out IntPtr c); [PreserveSig] int GetSimpleAudioVolume(IntPtr g, int f, out IntPtr v); [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator e); }',
  '[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioSessionEnumerator { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, out IAudioSessionControl2 s); }',
  '[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioSessionControl2 { [PreserveSig] int GetState(out int s); [PreserveSig] int GetDisplayName(out IntPtr n); [PreserveSig] int SetDisplayName(IntPtr n, IntPtr g); [PreserveSig] int GetIconPath(out IntPtr p); [PreserveSig] int SetIconPath(IntPtr p, IntPtr g); [PreserveSig] int GetGroupingParam(out Guid g); [PreserveSig] int SetGroupingParam(IntPtr g, IntPtr c); [PreserveSig] int RegisterAudioSessionNotification(IntPtr n); [PreserveSig] int UnregisterAudioSessionNotification(IntPtr n); [PreserveSig] int GetSessionIdentifier(out IntPtr s); [PreserveSig] int GetSessionInstanceIdentifier(out IntPtr s); [PreserveSig] int GetProcessId(out uint pid); [PreserveSig] int IsSystemSoundsSession(); [PreserveSig] int SetDuckingPreference(bool b); }',
  '[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISimpleAudioVolume { [PreserveSig] int SetMasterVolume(float v, ref Guid g); [PreserveSig] int GetMasterVolume(out float v); [PreserveSig] int SetMute(bool m, ref Guid g); [PreserveSig] int GetMute(out bool m); }',
  'static List<IAudioSessionControl2> Sessions() { IMMDeviceEnumerator en = (IMMDeviceEnumerator)(new Enumerateur()); IMMDevice d; Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out d)); Guid iid = typeof(IAudioSessionManager2).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref iid, 23, IntPtr.Zero, out o)); IAudioSessionEnumerator e; Marshal.ThrowExceptionForHR(((IAudioSessionManager2)o).GetSessionEnumerator(out e)); int n; e.GetCount(out n); List<IAudioSessionControl2> l = new List<IAudioSessionControl2>(); for (int i = 0; i < n; i++) { IAudioSessionControl2 s; if (e.GetSession(i, out s) == 0 && s != null) l.Add(s); } return l; }',
  'public static string Lire() { System.Text.StringBuilder b = new System.Text.StringBuilder(); foreach (IAudioSessionControl2 s in Sessions()) { int st; s.GetState(out st); if (st == 2 || s.IsSystemSoundsSession() == 0) continue; uint pid; s.GetProcessId(out pid); ISimpleAudioVolume v = s as ISimpleAudioVolume; if (pid == 0 || v == null) continue; float x; bool m; v.GetMasterVolume(out x); v.GetMute(out m); b.Append(pid).Append("\\t").Append((int)Math.Round(x * 100)).Append("\\t").Append(m ? 1 : 0).Append("\\t").Append(st).Append("\\n"); } return b.ToString(); }',
  'public static int Regler(uint[] pids, int volume, int muet) { Guid g = Guid.Empty; int n = 0; foreach (IAudioSessionControl2 s in Sessions()) { uint pid; s.GetProcessId(out pid); ISimpleAudioVolume v = s as ISimpleAudioVolume; if (v == null || Array.IndexOf(pids, pid) < 0) continue; if (volume >= 0) v.SetMasterVolume(volume / 100f, ref g); if (muet >= 0) v.SetMute(muet == 1, ref g); n++; } return n; }',
  '}'].join('\n');
const AJOUT_SONS = 'Add-Type -TypeDefinition \'' + SONS_CS.replace(/'/g, '\'\'') + '\'; ';
const LIRE_SONS = '$r = @(); foreach ($x in ([BlueSons]::Lire() -split "`n")) { if (-not $x) { continue }; $c = $x -split "`t"; $p = Get-Process -Id ([int]$c[0]) -ErrorAction SilentlyContinue; '
  + '$r += [pscustomobject]@{ pid = [int]$c[0]; processus = $(if ($p) { [string]$p.ProcessName } else { \'\' }); titre = $(if ($p) { [string]$p.MainWindowTitle } else { \'\' }); volume = [int]$c[1]; muet = ($c[2] -eq \'1\'); actif = ($c[3] -eq \'1\') } }; ConvertTo-Json -Compress -InputObject @($r)';
LECTURES.sons = ps(AJOUT_SONS + LIRE_SONS);
/* les sessions audio lues (jamais Blue lui-même, ni les sons du système) */
function sonsDe(json) {
  let l; try { l = JSON.parse(String(json || '').replace(/^﻿/, '').trim() || '[]'); } catch (e) { return []; }
  if (!Array.isArray(l)) l = [l];
  /* un processus peut avoir plusieurs sessions (Teams, WhatsApp) : une ligne par processus, muet s'il l'est partout */
  const vus = new Map();
  for (const x of l) {
    if (!x || !Number.isInteger(x.pid) || x.pid <= 4 || /^(electron|blue|audiodg|svchost|idle)$/i.test(String(x.processus || ''))) continue;
    const s = { pid: x.pid, processus: String(x.processus || '').slice(0, 60), titre: String(x.titre || '').slice(0, 120), volume: Math.max(0, Math.min(100, Math.round(+x.volume) || 0)), muet: !!x.muet, actif: !!x.actif };
    const d = vus.get(x.pid); if (d) { d.muet = d.muet && s.muet; d.actif = d.actif || s.actif; d.volume = Math.max(d.volume, s.volume); } else vus.set(x.pid, s);
  }
  return [...vus.values()].slice(0, 40);
}
/* les applications que nomme « le son de X », « coupe X » : par leur processus (le navigateur : ceux qu'on connaît) */
const ALIAS_SON = Object.assign({}, ALIAS, { navigateur: ['msedge', 'chrome', 'firefox', 'brave', 'opera', 'vivaldi', 'arc'], navigateurs: ['msedge', 'chrome', 'firefox', 'brave', 'opera', 'vivaldi', 'arc'], 'le navigateur': ['msedge', 'chrome', 'firefox', 'brave', 'opera', 'vivaldi', 'arc'], deezer: ['deezer'], discord: ['discord'], musique: ['spotify', 'deezer', 'music.ui', 'zunemusic', 'wmplayer', 'vlc', 'itunes', 'applemusic'], 'microsoft edge': ['msedge'], 'google chrome': ['chrome'] });
function sonsNommes(sons, nom) {
  const N = plat(nom).trim(); if (N.length < 2) return [];
  const procs = ALIAS_SON[N] || [N.replace(/ /g, '')];
  const l = sons.filter(s => procs.includes(String(s.processus).toLowerCase()));
  return l.length ? l : sons.filter(s => plat(s.processus).trim() === N || (N.length >= 4 && plat(s.processus).trim().startsWith(N.replace(/ /g, ''))));
}
const pidsValides = v => [].concat(v || []).map(Number).filter(n => Number.isInteger(n) && n > 4 && n < 1e7).slice(0, 20);
/* l'OCR de Windows (Windows.Media.Ocr), hors ligne, dans les langues de la personne ; l'image : $env:BLUE_OCR_IMAGE */
LECTURES.ocr = ps(WINRT + '$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]; $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]; $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]; '
  + '$f = Attendre ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:BLUE_OCR_IMAGE)) ([Windows.Storage.StorageFile]); $s = Attendre ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream]); '
  + '$d = Attendre ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder]); $b = Attendre ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]); '
  + '$e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); if (-not $e) { $s.Dispose(); exit 4 }; $r = Attendre ($e.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult]); $s.Dispose(); '
  + '[string]::Join("`n", @($r.Lines | ForEach-Object { $_.Text }))');
/* le texte lu, propre : des lignes, 20 000 caractères au plus */
const texteOcr = s => String(s || '').replace(/^﻿/, '').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').slice(0, 20000);
/* Windows + H (la dictée de Windows) : la touche Windows et H, enfoncées puis relâchées (keybd_event), rien d'autre */
const DICTEE = ps('Add-Type -TypeDefinition \'using System; using System.Runtime.InteropServices; public static class BlueTouche { [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra); }\'; '
  + '[BlueTouche]::keybd_event(0x5B, 0, 1, [UIntPtr]::Zero); [BlueTouche]::keybd_event(0x48, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [BlueTouche]::keybd_event(0x48, 0, 2, [UIntPtr]::Zero); [BlueTouche]::keybd_event(0x5B, 0, 3, [UIntPtr]::Zero)');
/* les commandes de ces îles, validées : une touche multimédia, le son de processus nommés, la dictée */
function commandesIles(action, v) {
  switch (action) {
    case 'media': {
      if (!Object.prototype.hasOwnProperty.call(TOUCHES_MEDIA, v)) throw new Error('touche multimédia inconnue');
      return [ps('(New-Object -ComObject WScript.Shell).SendKeys([char]' + TOUCHES_MEDIA[v] + ')')];
    }
    case 'son': {
      const o = v || {}, pids = pidsValides(o.pids);
      if (!pids.length) throw new Error('aucune application à régler');
      const volume = o.volume == null ? -1 : Math.round(+o.volume), muet = o.muet == null ? -1 : o.muet === true ? 1 : o.muet === false ? 0 : NaN;
      if (!Number.isInteger(volume) || volume < -1 || volume > 100 || !Number.isInteger(muet) || (volume < 0 && muet < 0)) throw new Error('réglage du son refusé');
      return [ps(AJOUT_SONS + '$null = [BlueSons]::Regler([uint32[]]@(' + pids.join(',') + '), ' + volume + ', ' + muet + '); ' + LIRE_SONS)];
    }
    case 'dicter': return [DICTEE];
    default: throw new Error('action inconnue');
  }
}

module.exports = { PARAMETRES, parametreDit, parametre, SENSIBLES, appsDe, raccourcisDe, urlRaccourciValide, appTrouvee, paquetsDe, idValide, commandes, LECTURES, chercherPaquet, fenetresDe, fenetresNommees, octets, plat,
  mediaDe, nomMedia, sonsDe, sonsNommes, texteOcr, commandesIles, TOUCHES_MEDIA };
