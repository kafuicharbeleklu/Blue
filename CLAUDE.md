# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

**Blue** is an animated companion agent and a product of its own, in the spirit of Mochi in Coucou: a character that hangs from the top edge of the screen, opens into an "island", chats, answers from what the host application knows about itself, and **acts on the host through tools it is given, always after a confirmation**. It is meant to be plugged into any application (a security console such as Wazuh, a register, an internal tool) and, later, onto the desktop. The owner's goal: a customisable agent that brings agentic AI to any application.

**Nothing host-specific lives in this repository.** An integration (destinations, help, tools, rights, navigation) is one configuration object kept in the host's own repository; `demo/` is the reference integration, on made-up data. Blue started inside another of the owner's projects and was split out on 17/10/2026; the owner wants nothing of that project here.

UI text, comments and identifiers are in **French**, like the owner's other projects. No em dash in any text the user reads (the owner: *ça donne trop IA*).

## Running and checking

```
node serveur.js            # http://localhost:8094/demo/ ; zero dependency; relays /__blue/ia if a key exists
npm install ; npm run verif   # Playwright + installed Chrome: 48 checks on the demo, verif/essai.html and the relay; `node verif/mesures.cjs [dir]` measures the cost (hidden idle, drawing) and writes a frozen render to compare versions
```

Without `npm install`, point Node at another Playwright: `NODE_PATH=<…>/node_modules node verif/verif.cjs`. The check starts its own servers on 8095 and 8096 (the second one against a fake AI service) and launches installed Google Chrome; `BLUE_NAVIGATEUR=chromium|firefox|webkit|edge` picks another engine. CI (`.github/workflows/verif.yml`) runs it on Chromium, Firefox and WebKit. Each new check must fail on the code before the fix (run it against the previous commit in a copy) and must end in a ✘, never hang: pages get `setDefaultTimeout`.

## Layout

- `src/blue.js`: everything, as one IIFE exposing `window.Blue = { monter, relais, version, textes }`. `Blue.monter(config)` mounts the island once per page and returns the instance API (`ouvrir`, `fermer`, `sortir`, `dire`, `demander`, `nouvelle`, `agir`, `terminer`, `detruire`, `ile`, `etats`). Listeners on `document`/`window` and repeating timers go through `ecoute()`/`chaque()` so `detruire()` removes them; after it, `Blue.monter` can mount again. `src/blue.mjs` is the ES module entry (imports the script for its effect).
  - The character engine (springs, eyes, eyebrows, mouth, fins, physics, emotes), the island (sizes, state machine, views) and their timings are **Mochi's mechanics (Coucou, MIT)** ported with their own numbers; see `NOTICE.md`.
  - Everything host-specific is configuration: destinations, help (`connaissances()`), tools (`outils`), file drop (`depot`), AI (`ia`), rights (`peut`), navigation, search, journal, announcements, dialogs (`confirmer`), what to light up after a write (`eclairer`), a host refresh instead of a reload for single-page hosts (`rafraichir`), time limits (`delaiOutil`, `delaiIA`). See `README.md` for the table.
- `src/blue.css`: all styles, every colour/size/radius/duration a `--blue-*` variable declared under `:where(:root)` (zero specificity, so any host declaration wins). Defaults are Blue's own palette. `--blue-decalage` is the width of a fixed left sidebar (the island centres on the work area). Screen only; nothing prints.
- `assets/`: the 14 images. `outils-image/`: the owner's `Blue.png` and the three tools that cut it (`decoupe-blue.py`, `visage-blue.py`, `yeux-blue.ps1`; outputs go to `../assets`). `yeux-blue.ps1` keeps its UTF-8 BOM: PowerShell 5.1 reads a BOM-less script as ANSI and an accented character breaks parsing.
- `demo/`: a fictional equipment inventory (made-up data) showing a full integration: destinations, help, two tools (`chiffres`, `déplacer` with a card), a drop, the relay.
- `verif/`: `verif.cjs` (the checks) and `essai.html` (a bare page whose tools misbehave on purpose: one throws after `prive()`, one hangs, one answers late).
- `serveur.js`: static server plus `/__blue/etat` and `/__blue/ia`. Set by environment: `BLUE_HOTE` (listen address, `127.0.0.1`), `BLUE_ORIGINES` (allowed host origins, which get CORS), `BLUE_IA_URL` (any chat-completions service, Mistral by default; https unless on the workstation), `BLUE_IA_MODELES`. A 5xx or zero-quota model falls through to the next; a page that leaves aborts the upstream call; >48 KB gets 413. Guards: allowed origins only (no Origin only from loopback), 48 KB max, `system`/`user` messages only, models/temperature/length fixed server-side, a model whose quota is 0 is skipped. The key comes from `BLUE_IA_CLE` or `~/.blue/ia.cle`, **never from this folder**.

## Rules that hold Blue (the owner's)

- **Nothing a tool reads leaves the workstation.** A tool calls `ctx.prive()`; private exchanges (`p` in `JOURNAL`) are filtered out of what `guider()` sends (`JOURNAL.filter(e => !e.p)`). `guider()` is the only door to the model and refuses a question marked private; a tool that throws or runs out of time keeps the question on the workstation (fail closed). The model only gets the question, the destinations list with descriptions, matching help extracts and non-private exchanges. From its answer Blue keeps a text (sentences with a 3+ digit number removed by `sansChiffres`) and a destination number checked against its closed list. `verif.cjs` proves it with a mocked relay.
- **Every wait is bounded and can be stopped.** Tools and help get `delaiOutil` (15 s), the model `delaiIA` (25 s; 0 means no limit); while Blue waits, the send button is *Arrêter*. Each question takes the floor (`TOUR`); *Nouvelle discussion*, *Arrêter* or a time limit take it back, and a late reply from the old turn is dropped. What a tool *did* (`agir`, `noter`, `recharger`) still lands; only what it would *say* is dropped.
- **Every write goes through a card** (`ctx.carte`): items to tick, nothing applied before *Confirmer*. Rights: the host's `peut(droit)`; an action the role lacks is not offered.
- **Blue is seen acting**: `agit(quoi, suite)` shows a blurred conic halo around the **whole screen** and a pulsing point by his name; `suite.ids` survive a reload (session key `<cle>.agit`, 15 s) so the touched elements light up (`eclairer`).
- **Character**: Blue is the owner's image, cut into layers and animated as itself, never redrawn; no hearts (removed on request), no rolling on himself (sway and jump only); a closed eye is an arc, never a flat line; the veil's fins are his limbs; the folded strip and the hidden lip share the « \\___/ » shape with no blur; explicit close and back buttons in the open island; the island survives navigation (session key `<cle>.ile`, 10 min); one greeting per session (`<cle>.coucou`, set when the greeting starts), and an interrupted greeting leaves nothing behind.
- **Keyboard**: what is not shown is `inert`; hidden or folded, Blue is one tab stop (the « Ouvrir » button), which shows the folded strip while it has focus.
- A discussion restarts (*Nouvelle discussion*, or typing *efface*, *recommence*, *nouvelle discussion*).

## Known limits and next steps

The audit of 17/10/2026 set the order:

1. Done: the separation from the original host, then fail-closed privacy, time limits and *Arrêter*, the turn that drops stale replies, the interrupted greeting, keyboard (`inert`), the halo under reduced motion, `sansChiffres` on decimals.
2. Done: plug in anywhere. Deployable relay (origins, provider, models by environment; CORS; 5xx fallback; 413; abort), `detruire()`, `rafraichir`, the greeting no longer takes over an island already opened, `src/blue.mjs` and package `exports`, `BLUE_NAVIGATEUR` and CI on three engines (Firefox and WebKit not yet run by the author: CI is their first run).
3. Done: lighter. The rAF loop sleeps when Blue is hidden and every spring is settled, and any spring set again (`Tracked.bouge`) wakes it (`island.reveiller`); the halo and the dashed drop frame animate only when shown (`.on`); body, envelope and petals are drawn from copies reduced once with high-quality smoothing at a power-of-two scale (`reduite`), and the wavy envelope is composed on that copy in whole-pixel strips. Measured (headless Chromium): hidden idle 396 → 1 ms of main thread per 5 s, style recalcs 300 → 0; drawing 3.5 → 0.8 ms per frame; the frozen render differs on 0.66 % of pixels, all on edges. Any change to drawing: compare `verif/mesures.cjs` renders before and after.
4. Done: more alive. `repondre(…, ton)` and `exprimer(ton)`: `ok` happy, `fait` proud (after a write, reloaded or refreshed), `question` surprised with badge `?` (any text ending with « ? », every `choix` and `carte`), `echec` head shake with badge `!`, `neutre` nothing; *Confirmer* nods (`approval`); a visible Blue yawns before sleeping. Gaze goes through `island.attention()`: the field while typing (1.5 s after a key), the answer while it is written, the cursor while it moves; otherwise (still 4 s, or outside the window) small saccades around straight ahead. Thinking glances back at the person after 3 s and the header says « encore un instant… » after 8 s. The mouth opens on each group of words written (`syllabe`). The lip knocks at irregular intervals from about 30 s, spacing out ×1.6 up to 10 min until Blue is opened. The log is no longer `aria-live`: each finished answer is announced once in a hidden live region (`R.dire`).
5. Smarter: help extracts actually sent to the model (today `guider` only runs when the help found nothing sure, so its extracts are always empty), a corpus of questions to measure routing, then tools described to the model on a pseudonymised question.
6. The desktop: the same core in a transparent, always-on-top window.

`NOTICE.md`: the exact Coucou copyright line must be copied from Coucou's repository before any public release.
