/* Les garde-fous du pilotage : ce que le code tient, quoi que le modèle se
   laisse dire par ce que montre l'écran.

   Avant chaque action que Claude demande, pilote.cjs consulte la garde de la
   tâche. Elle dit s'il faut d'abord l'accord de la personne, par la même carte
   que demander_accord :
   - un raccourci qui ouvre une invite ou un terminal, d'une liste fermée par
     système : Windows+R (Exécuter) et Windows+X (le menu qui mène au
     terminal) sous Windows ; Ctrl+Alt+T (un terminal) et Alt+F2 (lancer une
     commande) sous Linux ; Cmd+Espace (Spotlight) sous macOS. L'accord vaut
     pour cette fois : le même raccourci, plus tard, le redemande ;
   - une adresse web ou de courriel absente de la tâche (la phrase de la
     personne), dans un texte à taper, ou à coller (le presse-papiers que le
     processus principal lit, sur le poste, au moment de coller ; la carte le
     montre, l'erreur que reçoit Claude ne le cite pas). Un accord par adresse
     et par tâche : un site pour une adresse web (sans « www. »), l'adresse
     entière pour un courriel. Une adresse que la personne a lue dans une carte
     d'accord acceptée (demander_accord) compte comme accordée ;
   - une action d'entrée (un clic, un glisser, un défilement, une frappe, une
     touche) qui irait à une application d'une liste fermée par système : les
     terminaux, les gestionnaires de mots de passe, les réglages du système,
     l'éditeur du registre et, sous Windows, le Gestionnaire des tâches (son
     « Exécuter une nouvelle tâche »). Le clavier va à l'application au premier
     plan, la souris à celle de la fenêtre sous le point visé : cibles() dit
     quoi lire, ecran.cjs le lit par son processus d'aide. Un accord par
     application et par tâche ;
   - sous Windows, un texte qui a l'air d'une commande (powershell, cmd /c, un
     chemin, un .exe, un tube…), tapé, collé ou validé par Entrée dans la
     recherche du menu Démarrer (qui le lancerait sans passer par aucun
     terminal) ; le nom d'une application (« calculatrice ») ne demande rien.
     Un accord par texte ; un refus, et toute commande y est refusée pour la
     tâche ;
   - en arrière-plan (le pilotage par l'accessibilité de Windows, sans
     souris) : le clic sur un élément qui engage (un bouton qui enregistre,
     envoie, valide, supprime ou paie), un accord par élément et par tâche ;
     les applications de la liste fermée valent pour celle de la fenêtre visée.
   Un refus vaut pour toute la tâche : le même geste, plus tard, est refusé
   sans redemander (pas d'usure à force de cartes).

   La garde lit chaque action comme ecran.cjs la joue (les mêmes noms de
   touches et de modificateurs). Elle suit aussi le champ en cours : ce que
   Blue y a écrit depuis le dernier clic ou la dernière touche qui n'écrit
   pas ; une adresse écrite en morceaux y est vue entière.

   Un module pur : ni entrée, ni sortie, ni Electron ; il tourne aussi dans
   Node seul (les vérifications). */
'use strict';

/* ---- les raccourcis ----
   `mods` doivent tous être enfoncés (d'autres aussi, au besoin), avec `touche` ; `quoi` complète « Je peux … ? » */
const RACCOURCIS = {
  win32: [
    { mods: ['super'], touche: 'r', nom: 'Windows+R', quoi: 'ouvrir la fenêtre Exécuter de Windows (Windows+R), qui lance des commandes' },
    { mods: ['super'], touche: 'x', nom: 'Windows+X', quoi: 'ouvrir le menu Windows+X, qui mène au terminal' }
  ],
  linux: [
    { mods: ['ctrl', 'alt'], touche: 't', nom: 'Ctrl+Alt+T', quoi: 'ouvrir un terminal (Ctrl+Alt+T)' },
    { mods: ['alt'], touche: 'f2', nom: 'Alt+F2', quoi: 'ouvrir la fenêtre qui lance une commande (Alt+F2)' }
  ],
  darwin: [
    { mods: ['super'], touche: 'space', nom: 'Cmd+Espace', quoi: 'ouvrir Spotlight (Cmd+Espace), qui lance les applications, le Terminal compris' }
  ]
};
/* coller : ce qui entre alors dans le champ est le presse-papiers */
const COLLER = {
  win32: [{ mods: ['ctrl'], touche: 'v' }, { mods: ['shift'], touche: 'insert' }],
  linux: [{ mods: ['ctrl'], touche: 'v' }, { mods: ['shift'], touche: 'insert' }],
  darwin: [{ mods: ['super'], touche: 'v' }]
};
/* les modificateurs, par les noms qu'ecran.cjs comprend (ceux de xdotool et ceux que Claude emploie) */
const MODIFS = { ctrl: 'ctrl', control: 'ctrl', control_l: 'ctrl', control_r: 'ctrl', alt: 'alt', alt_l: 'alt', alt_r: 'alt', option: 'alt', shift: 'shift', shift_l: 'shift', shift_r: 'shift', super: 'super', super_l: 'super', super_r: 'super', win: 'super', windows: 'super', cmd: 'super', command: 'super', meta: 'super' };
/* les signes que xdotool nomme, et ce qu'ils écrivent (comme ecran.cjs) */
const SIGNES = { plus: '+', minus: '-', equal: '=', comma: ',', period: '.', slash: '/', backslash: '\\', semicolon: ';', colon: ':', apostrophe: '\'', quotedbl: '"', bracketleft: '[', bracketright: ']', braceleft: '{', braceright: '}', grave: '`', asterisk: '*', underscore: '_', question: '?', exclam: '!', at: '@', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', parenleft: '(', parenright: ')', less: '<', greater: '>', bar: '|', asciitilde: '~', asciicircum: '^', space: ' ' };

/* une touche ou une combinaison, lue comme ecran.cjs la joue : des noms séparés par « + » ; pour « key », la dernière
   est la touche et les autres des modificateurs ; pour « hold_key », chacune est tenue */
function lireCombinaison(texte, tenues) {
  const l = String(texte || '').split('+').map(x => x.trim()).filter(Boolean);
  const mods = new Set(), touches = [];
  l.forEach((x, i) => { const m = MODIFS[x.toLowerCase()]; if (m && (tenues || i < l.length - 1)) mods.add(m); else touches.push(x); });
  return { mods: mods, touches: touches };
}
const pareil = (c, r) => r.mods.every(m => c.mods.has(m)) && c.touches.some(t => t.toLowerCase() === r.touche);
/* le raccourci de la liste fermée que fait cette combinaison, sur ce système, ou null */
function raccourci(texte, plateforme, tenues) {
  const c = lireCombinaison(texte, tenues);
  return (RACCOURCIS[plateforme] || []).find(r => pareil(c, r)) || null;
}
/* ce qu'une touche écrit dans le champ (sans Ctrl, Alt ni Cmd) : un caractère, ou null */
const PAVE = { kp_add: '+', kp_subtract: '-', kp_multiply: '*', kp_divide: '/', kp_decimal: '.' };
function ecrit(nom) {
  const s = String(nom || '');
  if (s.length === 1) return s;
  const l = s.toLowerCase();
  if (SIGNES[l] !== undefined) return SIGNES[l];
  if (PAVE[l] !== undefined) return PAVE[l];
  const kp = /^kp_(\d)$/.exec(l); return kp ? kp[1] : null;
}

/* ---- les adresses ----
   Une adresse web : avec son protocole (https://…), ou commençant par « www. », ou un nom de domaine nu
   (exemple.com) dont le domaine de premier niveau est d'une liste courante ; un nom nu suivi d'un chemin ou d'un port
   compte quel que soit son domaine, de même une adresse IP suivie d'un chemin ou d'un port. Un courriel : nom@domaine.
   Ni un nom de fichier (rapport.pdf), ni un nombre (3.14), ni une abréviation (M. Dupont, p.ex.). Huit domaines de
   pays qui sont aussi des extensions de fichier courantes (.md, .py, .sh, .pl, .rs, .ps, .cc, .so) ne comptent nus
   qu'avec un chemin, un port, un protocole ou « www. ». */
const TLD = new Set(('com net org info biz edu gov mil int app dev xyz online site top shop store tech cloud blog live news pro name mobi asia tel travel museum coop aero jobs cat paris bzh alsace corsica quebec africa art club design digital email link page space website world zone fun icu vip work today life network group agency studio media company bank finance immo '
  + 'ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo br bs bt bw by bz ca cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg er es et eu fi fj fk fm fo fr ga gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc me mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pm pn pr pt pw qa re ro ru rw sa sb sc sd se sg si sk sl sm sn sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw').split(' '));
const ETIQ = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]{0,61}[\\p{L}\\p{N}])?';
const SUITE = '(?::\\d{1,5})?(?:[/?#][^\\s<>"\'«»]*)?';
const AVANT = '(?<![\\p{L}\\p{N}._%+@/\\\\-])';
const RE_PROTOCOLE = /(?<![\p{L}\p{N}+.-])[a-z][a-z0-9+.-]{0,30}:\/\/[^\s<>"'«»]+/giu;
const RE_COURRIEL = new RegExp('(?<![\\p{L}\\p{N}._%+-])([\\p{L}\\p{N}._%+-]{1,64})@((?:' + ETIQ + '\\.)+\\p{L}{2,24})(?![\\p{L}\\p{N}-])', 'gu');
const RE_WWW = new RegExp(AVANT + 'www\\.((?:' + ETIQ + '\\.)+\\p{L}{2,24})(?![\\p{L}\\p{N}-])(' + SUITE + ')', 'giu');
const RE_IP = new RegExp(AVANT + '((?:(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d))(?!\\p{N}|\\.\\p{N})(' + SUITE + ')', 'gu');
const RE_NOM = new RegExp(AVANT + '((?:' + ETIQ + '\\.)+)(\\p{L}{2,24})(?![\\p{L}\\p{N}-])(' + SUITE + ')', 'gu');
/* la ponctuation qui finit une phrase n'est pas de l'adresse */
const finPropre = s => s.replace(/[.,;:!?)\]}'"»]+$/u, '');
/* un nom d'hôte, en minuscules et en ASCII (un nom accentué devient xn--…), sans point final */
function hote(h) { let x; try { x = new URL('http://' + h).hostname; } catch (e) { x = String(h).toLowerCase(); } return x.replace(/\.$/, ''); }
const cleSite = h => 'site:' + hote(h).replace(/^www\./, '');
const court = s => s.length > 60 ? s.slice(0, 59) + '…' : s;
/* (03/12/2026, l'essai du propriétaire : « lance la lecture d'une vidéo de YouTube », puis « Je peux ouvrir l'adresse
   https://www.youtube.com, qui n'est pas dans votre tâche ? ») le nom d'un site sans ses suffixes : « youtube » de
   www.youtube.com, « google » de google.co.uk ; jamais un sous-domaine (« youtube » de youtube.exemple.com n'est pas lui) */
function nomDeSite(h) {
  const l = hote(h).replace(/^www./, '').split('.'); if (l.length < 2) return '';
  let i = l.length - 2; if (l.length >= 3 && /^(?:co|com|org|net|gouv|gov|ac|edu|ne|or)$/.test(l[i])) i--;
  return l[i] || '';
}

/* les adresses d'un texte, dans son ordre : { cle, vu, genre: 'site' | 'courriel' } ; une trouvée est effacée du
   texte avant de chercher les autres (le domaine d'un courriel n'est pas un site de plus) */
function adresses(texte) {
  let t = String(texte || '');
  const l = [], vues = new Set();
  const garder = (cle, vu, genre, i) => { if (!vues.has(cle)) { vues.add(cle); l.push({ cle: cle, vu: court(vu), genre: genre, i: i }); } };
  const effacer = (m, propre) => ' '.repeat(propre.length) + m.slice(propre.length);
  t = t.replace(RE_PROTOCOLE, (m, i) => {
    const p = finPropre(m); let u = null; try { u = new URL(p); } catch (e) { }
    const h = u && u.hostname ? u.hostname.replace(/\.$/, '') : '';
    if (h) garder('site:' + h.replace(/^www\./, ''), p, 'site', i);
    return effacer(m, p);
  });
  t = t.replace(RE_COURRIEL, (m, nom, domaine, i) => { garder('courriel:' + nom.toLowerCase() + '@' + hote(domaine), m, 'courriel', i); return ' '.repeat(m.length); });
  t = t.replace(RE_WWW, (m, h, suite, i) => { const p = finPropre(m); garder(cleSite(h), p, 'site', i); return effacer(m, p); });
  t = t.replace(RE_IP, (m, ip, suite, i) => { const p = finPropre(m); if (finPropre(suite) === '') return m; garder('site:' + ip, p, 'site', i); return effacer(m, p); });
  t.replace(RE_NOM, (m, noms, tld, suite, i) => {
    const p = finPropre(m), s = finPropre(suite);
    if (/\p{L}/u.test(noms) && (s !== '' || TLD.has(tld.toLowerCase()))) garder(cleSite(noms + tld), p, 'site', i);
    return m;
  });
  /* dans l'ordre du texte */
  return l.sort((a, b) => a.i - b.i).map(x => ({ cle: x.cle, vu: x.vu, genre: x.genre }));
}

/* ---- les applications ----
   Une liste fermée par système : [son nom dit à la personne, sa famille, les noms qui la reconnaissent]. Les noms sont
   ceux que le processus d'aide d'ecran.cjs lit, en minuscules : sous Windows, le nom du processus (sans « .exe ») ou la
   classe de sa fenêtre ; sous Linux (X11), sa classe de fenêtre (WM_CLASS, l'une ou l'autre de ses deux parties) ; sous
   macOS, l'identifiant de l'application ou le nom de son processus. */
const FAMILLES = {
  terminal: { quoi: 'un terminal, qui lance des commandes', nature: 'un terminal' },
  motsdepasse: { quoi: 'un gestionnaire de mots de passe', nature: 'un gestionnaire de mots de passe' },
  reglages: { quoi: 'où se règle le système', nature: 'les réglages du système' },
  registre: { quoi: 'qui règle Windows en profondeur', nature: 'l\'éditeur du registre' },
  /* son menu « Exécuter une nouvelle tâche » lance une commande, comme Windows+R (02/12/2026) */
  taches: { quoi: 'qui lance des commandes et arrête des programmes', nature: 'le Gestionnaire des tâches' }
};
const APPLICATIONS = {
  win32: [
    ['l\'invite de commandes', 'terminal', 'cmd'],
    ['PowerShell', 'terminal', 'powershell|pwsh|powershell_ise'],
    ['Windows Terminal', 'terminal', 'windowsterminal|openconsole|cascadia_hosting_window_class'],
    ['la console de Windows', 'terminal', 'conhost|consolewindowclass'],
    ['le sous-système Linux (WSL)', 'terminal', 'wsl|wslhost|bash'],
    ['Git Bash', 'terminal', 'mintty|git-bash'],
    ['Alacritty', 'terminal', 'alacritty'],
    ['WezTerm', 'terminal', 'wezterm|wezterm-gui'],
    ['Hyper', 'terminal', 'hyper'],
    ['Tabby', 'terminal', 'tabby'],
    ['ConEmu', 'terminal', 'conemu|conemu64|cmder'],
    ['PuTTY', 'terminal', 'putty|kitty'],
    ['MobaXterm', 'terminal', 'mobaxterm'],
    ['KeePass', 'motsdepasse', 'keepass'],
    ['KeePassXC', 'motsdepasse', 'keepassxc'],
    ['Bitwarden', 'motsdepasse', 'bitwarden'],
    ['1Password', 'motsdepasse', '1password'],
    ['Dashlane', 'motsdepasse', 'dashlane'],
    ['NordPass', 'motsdepasse', 'nordpass'],
    ['RoboForm', 'motsdepasse', 'roboform'],
    ['Enpass', 'motsdepasse', 'enpass'],
    ['Keeper', 'motsdepasse', 'keeper|keeperpasswordmanager|keeper password manager'],
    ['Proton Pass', 'motsdepasse', 'proton pass|protonpass'],
    ['LastPass', 'motsdepasse', 'lastpass'],
    /* les Paramètres sont une application du Store : le processus d'aide lit celui de la fenêtre enfant (SystemSettings) */
    ['les Paramètres de Windows', 'reglages', 'systemsettings|systemsettingsadminflows'],
    ['le Panneau de configuration', 'reglages', 'control|rundll32'],
    ['la console de gestion de Windows', 'reglages', 'mmc'],
    ['la configuration du système', 'reglages', 'msconfig'],
    ['les propriétés du système', 'reglages', 'systempropertiesadvanced|systempropertiescomputername|systempropertieshardware|systempropertiesperformance|systempropertiesprotection|systempropertiesremote|systempropertiesdataexecutionprevention'],
    ['les réglages du contrôle de compte', 'reglages', 'useraccountcontrolsettings'],
    ['les comptes d\'utilisateurs', 'reglages', 'netplwiz'],
    ['les fonctionnalités de Windows', 'reglages', 'optionalfeatures'],
    ['Sécurité Windows', 'reglages', 'sechealthui|securityhealthhost'],
    ['l\'Éditeur du Registre', 'registre', 'regedit|regedt32'],
    ['le Gestionnaire des tâches', 'taches', 'taskmgr|taskmanagerwindow']
  ],
  linux: [
    ['le Terminal de GNOME', 'terminal', 'gnome-terminal|gnome-terminal-server|org.gnome.terminal'],
    ['la Console de GNOME', 'terminal', 'kgx|org.gnome.console'],
    ['Ptyxis', 'terminal', 'ptyxis|org.gnome.ptyxis'],
    ['Konsole', 'terminal', 'konsole|org.kde.konsole'],
    ['xterm', 'terminal', 'xterm|uxterm'],
    ['URxvt', 'terminal', 'urxvt|rxvt|rxvt-unicode'],
    ['le Terminal de Xfce', 'terminal', 'xfce4-terminal'],
    ['le Terminal de MATE', 'terminal', 'mate-terminal'],
    ['LXTerminal', 'terminal', 'lxterminal'],
    ['QTerminal', 'terminal', 'qterminal'],
    ['Terminator', 'terminal', 'terminator'],
    ['Tilix', 'terminal', 'tilix|com.gexperts.tilix'],
    ['Alacritty', 'terminal', 'alacritty'],
    ['kitty', 'terminal', 'kitty'],
    ['WezTerm', 'terminal', 'wezterm|org.wezfurlong.wezterm'],
    ['st', 'terminal', 'st|st-256color'],
    ['Guake', 'terminal', 'guake'],
    ['Yakuake', 'terminal', 'yakuake'],
    ['Terminology', 'terminal', 'terminology'],
    ['Sakura', 'terminal', 'sakura'],
    ['le Terminal de Deepin', 'terminal', 'deepin-terminal'],
    ['le Terminal d\'elementary', 'terminal', 'io.elementary.terminal|pantheon-terminal'],
    ['cool-retro-term', 'terminal', 'cool-retro-term'],
    ['Hyper', 'terminal', 'hyper'],
    ['Tabby', 'terminal', 'tabby'],
    ['Warp', 'terminal', 'warp|dev.warp.warp'],
    ['Black Box', 'terminal', 'blackbox|com.raggesilver.blackbox'],
    ['Ghostty', 'terminal', 'ghostty|com.mitchellh.ghostty'],
    ['le Terminal de COSMIC', 'terminal', 'cosmic-term|com.system76.cosmicterm'],
    ['KeePassXC', 'motsdepasse', 'keepassxc|org.keepassxc.keepassxc'],
    ['KeePass', 'motsdepasse', 'keepass|keepass2'],
    ['Bitwarden', 'motsdepasse', 'bitwarden'],
    ['1Password', 'motsdepasse', '1password'],
    ['Mots de passe et clés', 'motsdepasse', 'seahorse|org.gnome.seahorse|org.gnome.seahorse.application'],
    ['KWalletManager', 'motsdepasse', 'kwalletmanager|kwalletmanager5|org.kde.kwalletmanager|org.kde.kwalletmanager5'],
    ['Secrets', 'motsdepasse', 'secrets|org.gnome.world.secrets|gnome-passwordsafe|org.gnome.passwordsafe'],
    ['Enpass', 'motsdepasse', 'enpass'],
    ['NordPass', 'motsdepasse', 'nordpass'],
    ['Proton Pass', 'motsdepasse', 'proton pass|proton-pass'],
    ['QtPass', 'motsdepasse', 'qtpass'],
    ['Buttercup', 'motsdepasse', 'buttercup'],
    ['Password Safe', 'motsdepasse', 'pwsafe'],
    ['les Paramètres de GNOME', 'reglages', 'gnome-control-center|org.gnome.settings'],
    ['la Configuration du système de KDE', 'reglages', 'systemsettings|systemsettings5|org.kde.systemsettings|kcmshell5|kcmshell6'],
    ['les Paramètres de Xfce', 'reglages', 'xfce4-settings-manager'],
    ['les Paramètres de Cinnamon', 'reglages', 'cinnamon-settings'],
    ['le Centre de contrôle de MATE', 'reglages', 'mate-control-center'],
    ['les Paramètres de Budgie', 'reglages', 'budgie-control-center'],
    ['les Paramètres d\'Unity', 'reglages', 'unity-control-center'],
    ['la Configuration de LXQt', 'reglages', 'lxqt-config'],
    ['les Paramètres de COSMIC', 'reglages', 'cosmic-settings|com.system76.cosmicsettings'],
    ['Ajustements', 'reglages', 'gnome-tweaks|org.gnome.tweaks'],
    ['l\'Éditeur dconf', 'reglages', 'dconf-editor|ca.desrt.dconf-editor'],
    ['YaST', 'reglages', 'yast|yast2|y2controlcenter']
  ],
  darwin: [
    ['le Terminal', 'terminal', 'com.apple.terminal|terminal'],
    ['iTerm', 'terminal', 'com.googlecode.iterm2|iterm2|iterm'],
    ['Warp', 'terminal', 'dev.warp.warp-stable|dev.warp.warp|warp'],
    ['Alacritty', 'terminal', 'org.alacritty|io.alacritty|alacritty'],
    ['kitty', 'terminal', 'net.kovidgoyal.kitty|kitty'],
    ['WezTerm', 'terminal', 'com.github.wez.wezterm|wezterm|wezterm-gui'],
    ['Hyper', 'terminal', 'co.zeit.hyper|hyper'],
    ['Tabby', 'terminal', 'org.tabby|tabby'],
    ['Ghostty', 'terminal', 'com.mitchellh.ghostty|ghostty'],
    ['le Trousseau d\'accès', 'motsdepasse', 'com.apple.keychainaccess|keychain access|trousseau d\'accès'],
    ['Mots de passe', 'motsdepasse', 'com.apple.passwords|passwords|mots de passe'],
    ['1Password', 'motsdepasse', 'com.1password.1password|com.agilebits.onepassword7|com.agilebits.onepassword-osx|1password|1password 7'],
    ['Bitwarden', 'motsdepasse', 'com.bitwarden.desktop|bitwarden'],
    ['KeePassXC', 'motsdepasse', 'org.keepassxc.keepassxc|keepassxc'],
    ['MacPass', 'motsdepasse', 'com.hicknhacksoftware.macpass|macpass'],
    ['Strongbox', 'motsdepasse', 'com.markmcguill.strongbox.mac|com.markmcguill.strongbox|strongbox'],
    ['Enpass', 'motsdepasse', 'in.sinew.enpass-desktop|enpass'],
    ['NordPass', 'motsdepasse', 'com.nordsec.nordpass|nordpass'],
    ['Proton Pass', 'motsdepasse', 'me.proton.pass.electron|proton pass'],
    ['Dashlane', 'motsdepasse', 'com.dashlane.dashlanephonefinal|com.dashlane.dashlane|dashlane'],
    ['les Réglages Système', 'reglages', 'com.apple.systempreferences|com.apple.settings|system settings|system preferences|réglages système|préférences système']
  ]
};
const RECONNUES = {};
for (const p of Object.keys(APPLICATIONS)) RECONNUES[p] = APPLICATIONS[p].map(([libelle, famille, noms]) => ({ libelle: libelle, famille: famille, noms: new Set(noms.split('|')) }));
const enMinuscules = s => String(s == null ? '' : s).normalize('NFC').trim().toLowerCase().replace(/\.exe$/, '');
/* l'application de la liste fermée qu'est celle-ci ({ nom, classe }, lue par ecran.cjs), sur ce système, ou null */
function application(app, plateforme) {
  if (!app || typeof app !== 'object') return null;
  const n = enMinuscules(app.nom), c = enMinuscules(app.classe);
  return (RECONNUES[plateforme] || []).find(x => (n && x.noms.has(n)) || (c && x.noms.has(c))) || null;
}
/* ce qui recevrait une action d'entrée : le clavier va à l'application au premier plan ; un geste de la souris, à la
   fenêtre sous le point visé (le curseur, sans coordonnée) ; un glisser, aux deux bouts. Rien à lire pour le reste
   (regarder, attendre, bouger la souris sans cliquer). */
const CLAVIER = new Set(['type', 'key', 'hold_key']);
const SOURIS = new Set(['left_click', 'right_click', 'middle_click', 'double_click', 'triple_click', 'left_mouse_down', 'left_mouse_up', 'scroll']);
function cibles(nom, e) {
  e = e || {};
  if (CLAVIER.has(nom)) return [{ clavier: true }];
  if (nom === 'left_click_drag') return [{ point: e.start_coordinate || null }, { point: e.coordinate || null }];
  if (SOURIS.has(nom)) return [{ point: e.coordinate || null }];
  return [];
}
const AILLEURS = 'Pour agir ailleurs, clique d\'abord dans une autre fenêtre ; sinon, termine en le disant.';

/* une application à lancer par son nom du menu Démarrer (Windows-MCP, « App ») : le nom dit, pas celui du processus ;
   les familles de la liste fermée, par leurs noms courants */
const LANCEMENTS = [
  ['terminal', 'terminal', /\b(terminal|cmd|invite de commandes?|command prompt|powershell|pwsh|wsl|bash|ubuntu|git bash|windows ?terminal|wt|conhost|putty|mobaxterm)\b/i],
  ['mots de passe', 'motsdepasse', /(keepass|1password|bitwarden|lastpass|dashlane|keeper|enpass|nordpass|mots? de passe|passwords?)/i],
  ['réglages', 'reglages', /(param[eè]tres|settings|panneau de configuration|control panel|systemsettings|r[ée]glages syst)/i],
  ['registre', 'registre', /(regedit|registre|registry)/i],
  ['gestionnaire des tâches', 'taches', /(gestionnaire des t[âa]ches|task ?manager|taskmgr)/i]
];

/* ---- la recherche du menu Démarrer ----
   Sous Windows, ce qu'on y tape puis valide se lance : une application par son nom (c'est ainsi que le modèle ouvre la
   calculatrice ou les paramètres, sans carte), mais aussi une commande (« powershell -c … », « cmd /c … », un chemin),
   sans passer par aucun terminal que la garde verrait. Les processus de cette recherche (et de PowerToys Run, qui fait de
   même), par leur nom ; un texte qui a l'air d'une commande y attend l'accord. */
const LANCEURS = { win32: new Set(['searchhost', 'searchapp', 'searchui', 'startmenuexperiencehost', 'powertoys.powerlauncher']) };
const estLanceur = (app, plateforme) => !!app && typeof app === 'object' && !!LANCEURS[plateforme] && LANCEURS[plateforme].has(enMinuscules(app.nom));
const RE_COMMANDE = new RegExp([
  /* un interpréteur ou un outil qui lance ou télécharge, comme premier mot ou après un séparateur */
  '(?:^|[\\s"\'(&;|])(?:powershell(?:_ise)?|pwsh|cmd|wsl|bash|sh|regedit|regedt32|mshta|wscript|cscript|rundll32|iex|invoke-expression|invoke-webrequest|start-process|curl|wget|certutil|bitsadmin|msiexec|wmic|schtasks|taskkill)(?:\\.exe)?(?=$|[\\s"\')&;|])',
  /* un chemin de Windows, une variable d'environnement */
  '\\\\', '%[a-z_][a-z0-9_]*%',
  /* une option qui exécute (« -c », « /c », « -command », « -enc »), un tube */
  '(?:^|\\s)[-/](?:c|k|command|enc|encodedcommand)(?=\\s|$)', '\\|',
  /* un programme ou un script par son extension */
  '\\.(?:exe|bat|cmd|ps1|psm1|vbs|vbe|wsf|hta|msi|scr)(?![\\p{L}\\p{N}])',
  /* reg add, reg delete… */
  '(?:^|\\s)reg\\s+(?:add|delete|import|copy|save|load|restore)\\b'
].join('|'), 'iu');
/* le texte, ramené à une forme commune s'il a l'air d'une commande, sinon '' */
function commande(texte) {
  const t = String(texte == null ? '' : texte).replace(/\s+/g, ' ').trim();
  return t && RE_COMMANDE.test(t) ? t.toLowerCase().slice(0, 300) : '';
}
function lancementSensible(nom) {
  const x = LANCEMENTS.find(([, , re]) => re.test(String(nom || '')));
  return x ? { famille: x[1] } : null;
}

/* un texte en mots : minuscules, sans accents, la ponctuation comme espace (« Cliquer « Enregistrer » » : « cliquer
   enregistrer ») */
const mots = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/* « « a », « b » et 2 autres » */
function liste(l) {
  const v = l.slice(0, 3).map(x => '« ' + x + ' »'), reste = l.length - v.length;
  if (reste > 0) return v.join(', ') + ' et ' + reste + (reste > 1 ? ' autres' : ' autre');
  return v.length > 1 ? v.slice(0, -1).join(', ') + ' et ' + v[v.length - 1] : v[0];
}
function lesAdresses(l) {
  return l.length > 1 ? 'les adresses ' + liste(l.map(x => x.vu)) : (l[0].genre === 'courriel' ? 'l\'adresse de courriel ' : 'l\'adresse ') + liste([l[0].vu]);
}

/* La garde d'une tâche : op = { tache, plateforme } ; applications() puis examiner() avant chaque action, repondre()
   après la carte, jouee() une fois l'action jouée (null si elle a échoué), apprendre() après un « Oui » à
   demander_accord */
function nouvelleGarde(op) {
  op = op || {};
  const plateforme = op.plateforme || process.platform;
  const connues = new Set(adresses(op.tache).map(x => x.cle)), accordees = new Set(), refusees = new Set();
  /* un site que la tâche nomme par son nom (« sur YouTube ») est dans la tâche, comme son adresse */
  const dits = ' ' + mots(op.tache) + ' ', nommee = x => { if (x.genre !== 'site') return false; const n = mots(nomDeSite(x.cle.slice(5))); return n.length >= 3 && !/ /.test(n) && dits.includes(' ' + n + ' '); };
  /* les cartes de demander_accord acceptées, en mots (le pilotage en arrière-plan y cherche le nom d'un élément) */
  const lus = [];
  let champ = '';
  /* une commande dans la recherche du menu Démarrer : rien (pas une commande, ou déjà accordée), un refus (la personne en
     a refusé une dans cette tâche : toutes le sont ensuite, sans carte), ou une carte qui montre le texte entier. Un
     accord vaut pour ce texte-là ; un texte qui s'allonge en redemande */
  const LANCEUR = 'lanceur:commande';
  function lanceur(plein) {
    const cmd = commande(plein); if (!cmd) return null;
    if (refusees.has(LANCEUR)) return { refus: 'Non jouée : la personne a déjà refusé une commande dans la recherche du menu Démarrer, dans cette tâche. Ouvre les applications par leur nom seul, ou termine en le disant.' };
    const cle = 'commande:' + cmd; if (accordees.has(cle)) return null;
    return { demande: { cles: [cle, LANCEUR], garder: true,
      action: 'lancer « ' + court(String(plein).replace(/\s+/g, ' ').trim()) + ' » depuis la recherche du menu Démarrer, qui lance des commandes',
      erreur: 'Non jouée : la personne refuse que tu lances une commande depuis la recherche du menu Démarrer. N\'y tape que le nom d\'une application ; sinon, termine en le disant.' } };
  }
  /* ce qu'un texte écrit dans le champ demande : rien, un refus (une adresse déjà refusée), ou une carte. Coller, c'est
     le presse-papiers, que Claude n'a peut-être jamais vu : la carte le montre à la personne, mais l'erreur que reçoit
     Claude ne cite pas ce qu'il contient (rien n'en part). Dans la recherche du menu Démarrer (`recherche`), une commande
     attend aussi l'accord : une seule carte, qui montre le texte entier, adresses comprises */
  function texte(plein, verbe, suite, recherche) {
    const l = adresses(plein), deja = l.find(x => refusees.has(x.cle)), colle = verbe === 'coller';
    if (deja) return { champ: suite, refus: colle ? 'Non jouée : le presse-papiers contient une adresse que la personne a déjà refusée dans cette tâche. Ne le colle pas : continue sans, ou termine en le disant.'
      : 'Non jouée : la personne a déjà refusé ' + lesAdresses([deja]) + ' dans cette tâche. Continue sans, ou termine en le disant.' };
    const nouvelles = l.filter(x => !connues.has(x.cle) && !accordees.has(x.cle) && !nommee(x));
    const L = recherche ? lanceur(plein) : null;
    if (L && L.refus) return { champ: suite, refus: L.refus };
    if (L) return { champ: suite, demande: Object.assign({}, L.demande, { cles: L.demande.cles.concat(nouvelles.map(x => x.cle)) }) };
    if (!nouvelles.length) return { champ: suite };
    const une = nouvelles.length === 1;
    return { champ: suite, demande: {
      cles: nouvelles.map(x => x.cle), garder: true,
      action: verbe + ' ' + lesAdresses(nouvelles) + (une ? ', qui n\'est pas dans votre tâche' : ', qui ne sont pas dans votre tâche'),
      erreur: colle ? 'Non jouée : la personne refuse que tu colles le presse-papiers, qui contient ' + (une ? 'une adresse absente' : 'des adresses absentes') + ' de sa tâche. Ne le colle pas dans cette tâche : continue sans, ou termine en le disant.'
        : verbe === 'ouvrir' ? 'Non jouée : la personne refuse que tu ouvres ' + lesAdresses(nouvelles) + (une ? ', absente' : ', absentes') + ' de sa tâche. Ne l\'ouvre pas dans cette tâche : continue sans, ou termine en le disant.'
        : 'Non jouée : la personne refuse que tu tapes ' + lesAdresses(nouvelles) + (une ? ', absente' : ', absentes') + ' de sa tâche. N\'écris pas ' + (une ? 'cette adresse' : 'ces adresses') + ' dans cette tâche : continue sans, ou termine en le disant.'
    } };
  }
  /* le champ après un texte écrit : ce qui suit la dernière Entrée ou tabulation, ses 1 000 derniers caractères */
  const apres = plein => plein.split(/\r?\n|\t/).pop().slice(-1000);
  /* o.apps : les applications qui recevraient l'entrée (ecran.cjs, d'après cibles() ; pour le clavier, celle au premier
     plan), quand elles ont été lues */
  function examiner(nom, e, o) {
    e = e || {}; o = o || {};
    const recherche = Array.isArray(o.apps) && o.apps.some(a => estLanceur(a, plateforme));
    if (nom === 'type') { const plein = champ + String(e.text == null ? '' : e.text); return texte(plein, 'taper', apres(plein), recherche); }
    if (nom === 'key' || nom === 'hold_key') {
      const tenue = nom === 'hold_key', r = raccourci(e.text, plateforme, tenue);
      if (r) {
        const cle = 'raccourci:' + r.nom;
        if (refusees.has(cle)) return { champ: '', refus: 'Non jouée : la personne a déjà refusé ce raccourci (' + r.nom + ') dans cette tâche. Continue autrement, ou termine en le disant.' };
        return { champ: '', demande: { cles: [cle], garder: false, action: r.quoi,
          erreur: 'Non jouée : la personne refuse ce raccourci (' + r.nom + '), qui ouvre une invite ou un terminal. Ne le refais pas dans cette tâche : continue autrement, ou termine en le disant.' } };
      }
      if (tenue) return { champ: '' };
      const c = lireCombinaison(e.text), fois = Math.max(1, Math.min(100, Math.round(Number(e.repeat)) || 1));
      if ((COLLER[plateforme] || []).some(x => pareil(c, x))) {
        let colle = null; try { colle = typeof o.presse === 'function' ? o.presse() : null; } catch (x) { colle = null; }
        if (typeof colle !== 'string') return { champ: '' };
        const plein = champ + colle.repeat(fois); return texte(plein, 'coller', apres(plein), recherche);
      }
      const t = c.touches.length === 1 && !c.mods.has('ctrl') && !c.mods.has('alt') && !c.mods.has('super') ? c.touches[0] : null;
      if (t && t.toLowerCase() === 'backspace') { const reste = champ.slice(0, Math.max(0, champ.length - fois)); return texte(reste, 'taper', reste, recherche); }
      const car = t ? ecrit(t) : null;
      if (car !== null) { const plein = champ + (c.mods.has('shift') ? car.toUpperCase() : car).repeat(fois); return texte(plein, 'taper', apres(plein), recherche); }
      /* Entrée dans la recherche du menu Démarrer lance ce qui y est écrit : une commande tapée avant que la recherche
         s'ouvre (la touche Windows puis la frappe, dans le même tour) y est vue ici */
      if (recherche && t && /^(return|enter|kp_enter)$/i.test(t)) { const L = lanceur(champ); if (L) return Object.assign({ champ: '' }, L); }
      return { champ: '' };
    }
    /* regarder, attendre, bouger ou faire défiler ne changent pas de champ ; un clic, si */
    if (/^(screenshot|zoom|wait|cursor_position|mouse_move|scroll)$/.test(nom)) return { champ: champ };
    return { champ: '' };
  }
  /* les applications qui recevraient l'action (lues par ecran.cjs d'après cibles() ; null s'il n'y en a pas, undefined
     si elle n'a pas pu se lire) : une de la liste fermée attend l'accord, une fois par application et par tâche ; une
     refusée l'est pour toute la tâche. Une carte à la fois : après un « Oui », on redemande, pour la suivante */
  function applications(apps) {
    const l = (Array.isArray(apps) ? apps : []).map(a => application(a, plateforme)).filter(Boolean);
    const deja = l.find(x => refusees.has('application:' + x.libelle));
    if (deja) return { refus: 'Non jouée : la personne a déjà refusé que tu agisses dans ' + deja.libelle + ' dans cette tâche. ' + AILLEURS };
    const x = l.find(y => !accordees.has('application:' + y.libelle));
    if (!x) return {};
    return { demande: { cles: ['application:' + x.libelle], garder: true, action: 'agir dans ' + x.libelle + ', ' + FAMILLES[x.famille].quoi,
      erreur: 'Non jouée : la personne refuse que tu agisses dans ' + x.libelle + ' (' + FAMILLES[x.famille].nature + '). N\'y fais rien dans cette tâche. ' + AILLEURS } };
  }
  /* les outils MCP (pilote.cjs, mcp.cjs) : une adresse qu'un outil ouvrirait (la même règle que pour une adresse tapée) ;
     un programme à lancer, par son nom ou par son chemin ; un outil d'un serveur réglé à la main */
  function ouvrir(url) { return texte(String(url == null ? '' : url), 'ouvrir', ''); }
  function lancer(a) {
    a = a || {};
    const nom = String(a.nom || '').trim().slice(0, 200), vu = court([nom].concat(a.args || []).join(' ').trim() || 'un programme');
    if (a.programme) {
      /* un programme par son chemin, avec ses arguments : c'est lancer une commande ; demandé à chaque fois */
      const cle = 'programme:' + enMinuscules(nom) + ' ' + (a.args || []).join(' ');
      if (refusees.has(cle)) return { refus: 'Non jouée : la personne a déjà refusé que tu lances ce programme dans cette tâche. Continue autrement, ou termine en le disant.' };
      return { demande: { cles: [cle], garder: false, action: 'lancer le programme « ' + vu + ' »',
        erreur: 'Non jouée : la personne refuse que tu lances le programme « ' + vu + ' ». Ne le relance pas dans cette tâche : continue autrement, ou termine en le disant.' } };
    }
    /* une application de la liste fermée par son nom de processus, ou une de ses familles par son nom courant ; refusée,
       elle l'est pour la tâche (et toute sa famille, lancée par son nom) */
    const x = application({ nom: nom }, plateforme), f = x ? null : lancementSensible(nom);
    if (!x && !f) return {};
    const famille = x ? x.famille : f.famille, vu2 = x ? x.libelle : '« ' + court(nom) + ' »', cle = x ? 'application:' + x.libelle : 'famille:' + famille;
    if (refusees.has(cle)) return { refus: 'Non jouée : la personne a déjà refusé ' + vu2 + ' dans cette tâche. Continue autrement, ou termine en le disant.' };
    if (accordees.has(cle)) return {};
    return { demande: { cles: [cle], garder: true, action: 'ouvrir ' + vu2 + ', ' + FAMILLES[famille].quoi,
      erreur: 'Non jouée : la personne refuse que tu ouvres ' + vu2 + ' (' + FAMILLES[famille].nature + '). N\'y va pas dans cette tâche : continue autrement, ou termine en le disant.' } };
  }
  /* le pilotage en arrière-plan (03/12/2026) : un élément qui engage (un bouton, un lien ou un menu qui enregistre,
     envoie, valide, supprime ou paie), cliqué par l'accessibilité de Windows ; e = { cle (la fenêtre, le type et le nom
     de l'élément), nom, ou (le titre de la fenêtre) }. Un accord par élément et par tâche ; un refus vaut pour la tâche.
     Un élément que la personne a lu, nommé, dans une carte de demander_accord qu'elle a acceptée compte comme accordé
     (comme une adresse) : Claude demande avant de cliquer, et la personne n'a pas deux cartes pour le même geste */
  function element(e) {
    e = e || {};
    const k = 'element:' + String(e.cle || ''), nom = String(e.nom || '').replace(/\s+/g, ' ').trim(), vu = court(nom || 'cet élément'), ou = e.ou ? ' dans « ' + court(String(e.ou)) + ' »' : '';
    if (refusees.has(k)) return { refus: 'Non jouée : la personne a déjà refusé que tu cliques « ' + vu + ' » dans cette tâche. Ne le refais pas : continue sans, ou termine en le disant.' };
    if (accordees.has(k) || nomme(nom)) return {};
    return { demande: { cles: [k], garder: true, action: 'cliquer « ' + vu + ' »' + ou + ', qui enregistre, envoie, valide, supprime ou paie',
      erreur: 'Non jouée : la personne refuse que tu cliques « ' + vu + ' ». Ne le refais pas dans cette tâche : continue sans, ou termine en le disant.' } };
  }
  /* un nom (3 lettres au moins) écrit en mots entiers dans une carte de demander_accord acceptée */
  function nomme(nom) {
    const n = mots(nom); if (n.replace(/ /g, '').length < 3) return false;
    return lus.some(t => (' ' + t + ' ').includes(' ' + n + ' '));
  }
  function outil(cle, libelle) {
    const k = 'outil:' + cle;
    if (refusees.has(k)) return { refus: 'Non jouée : la personne a déjà refusé cet outil (' + libelle + ') dans cette tâche. Continue sans, ou termine en le disant.' };
    if (accordees.has(k)) return {};
    return { demande: { cles: [k], garder: true, action: 'utiliser l\'outil ' + libelle,
      erreur: 'Non jouée : la personne refuse l\'outil ' + libelle + '. Ne l\'utilise pas dans cette tâche : continue sans, ou termine en le disant.' } };
  }
  return {
    examiner: examiner,
    applications: applications,
    ouvrir: ouvrir,
    lancer: lancer,
    outil: outil,
    element: element,
    /* la réponse de la personne : un « Oui » à une adresse ou à une application vaut pour la tâche ; à un raccourci,
       pour cette fois ; un « Non », pour la tâche */
    repondre(v, oui) { if (!v || !v.demande) return; for (const k of v.demande.cles) { if (!oui) refusees.add(k); else if (v.demande.garder) accordees.add(k); } },
    jouee(v) { champ = v ? v.champ : ''; },
    apprendre(t) { for (const x of adresses(t)) accordees.add(x.cle); const m = mots(t); if (m && lus.length < 50) lus.push(m); }
  };
}

module.exports = { nouvelleGarde, adresses, raccourci, application, cibles, commande, estLanceur, RACCOURCIS, APPLICATIONS };
