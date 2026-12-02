/* la fenêtre de l'extension : le code que Blue montre, une fois ; puis l'état du lien */
const $ = id => document.getElementById(id), etat = $('etat');
const dire = (t, oui) => { etat.textContent = t; etat.className = 'etat ' + (oui ? 'oui' : 'non'); };
const voir = () => chrome.runtime.sendMessage({ type: 'etat?' }).then(r => {
  $('port').value = r.port;
  if (r.relie) dire('Relié à Blue.', true); else if (r.jeton) dire('Blue n\'est pas ouvert sur cet ordinateur, ou ne répond pas.', false); else dire('Pas encore relié : dans Blue, dites « relie mon navigateur ».', false);
}).catch(() => {});
$('relier').addEventListener('click', () => {
  const code = $('code').value.replace(/\D/g, '');
  if (code.length !== 6) { dire('Le code a 6 chiffres.', false); return; }
  dire('Je me relie…', true);
  chrome.runtime.sendMessage({ type: 'appairer', code: code, port: +$('port').value || 0 });
});
$('oublier').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'oublier' }).then(voir));
chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'etat') { if (m.relie) { dire('Relié à Blue.', true); $('code').value = ''; } else dire(m.raison || 'Blue a refusé ce code.', false); } });
/* Firefox peut installer l'extension sans l'accès aux pages : il se demande ici, d'un clic (la personne l'accorde) */
const TOUT = { origins: ['<all_urls>'] };
const acces = () => (chrome.permissions && chrome.permissions.contains ? chrome.permissions.contains(TOUT) : Promise.resolve(true)).then(oui => { $('acces').hidden = !!oui; }).catch(() => {});
$('permettre').addEventListener('click', () => { chrome.permissions.request(TOUT).then(oui => { $('acces').hidden = !!oui; if (oui) voir(); }).catch(() => {}); });
voir(); acces();
