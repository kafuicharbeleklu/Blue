# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

**Blue** is an animated companion agent and a product of its own, in the spirit of Mochi in Coucou: a character that hangs from the top edge of the screen, opens into an "island", chats, answers from what the host application knows about itself, and **acts on the host through tools it is given, always after a confirmation**. It is meant to be plugged into any application (a security console such as Wazuh, a register, an internal tool) and, later, onto the desktop. The owner's goal: a customisable agent that brings agentic AI to any application.

**Nothing host-specific lives in this repository.** An integration (destinations, help, tools, rights, navigation) is one configuration object kept in the host's own repository; `demo/` is the reference integration, on made-up data. Blue started inside another of the owner's projects and was split out on 17/10/2026; the owner wants nothing of that project here.

UI text, comments and identifiers are in **French**, like the owner's other projects. No em dash in any text the user reads (the owner: *ça donne trop IA*).

## Running and checking

```
node serveur.js            # http://localhost:8094/demo/ ; zero dependency; relays /__blue/ia if a key exists
npm install ; npm run verif   # Playwright + installed Chrome: 29 checks on the demo and on verif/essai.html
```

Without `npm install`, point Node at another Playwright: `NODE_PATH=<…>/node_modules node verif/verif.cjs`. The check starts its own server on 8095 and launches installed Google Chrome (`channel: 'chrome'`). Each new check must fail on the code before the fix (run it against the previous commit in a copy) and must end in a ✘, never hang: pages get `setDefaultTimeout`.

## Layout

- `src/blue.js`: everything, as one IIFE exposing `window.Blue = { monter, relais, version, textes }`. `Blue.monter(config)` mounts the island once per page and returns the instance API (`ouvrir`, `fermer`, `sortir`, `dire`, `demander`, `nouvelle`, `agir`, `terminer`, `ile`, `etats`).
  - The character engine (springs, eyes, eyebrows, mouth, fins, physics, emotes), the island (sizes, state machine, views) and their timings are **Mochi's mechanics (Coucou, MIT)** ported with their own numbers; see `NOTICE.md`.
  - Everything host-specific is configuration: destinations, help (`connaissances()`), tools (`outils`), file drop (`depot`), AI (`ia`), rights (`peut`), navigation, search, journal, announcements, dialogs (`confirmer`), what to light up after a write (`eclairer`), time limits (`delaiOutil`, `delaiIA`). See `README.md` for the table.
- `src/blue.css`: all styles, every colour/size/radius/duration a `--blue-*` variable declared under `:where(:root)` (zero specificity, so any host declaration wins). Defaults are Blue's own palette. `--blue-decalage` is the width of a fixed left sidebar (the island centres on the work area). Screen only; nothing prints.
- `assets/`: the 14 images. `outils-image/`: the owner's `Blue.png` and the three tools that cut it (`decoupe-blue.py`, `visage-blue.py`, `yeux-blue.ps1`; outputs go to `../assets`). `yeux-blue.ps1` keeps its UTF-8 BOM: PowerShell 5.1 reads a BOM-less script as ANSI and an accented character breaks parsing.
- `demo/`: a fictional equipment inventory (made-up data) showing a full integration: destinations, help, two tools (`chiffres`, `déplacer` with a card), a drop, the relay.
- `verif/`: `verif.cjs` (the checks) and `essai.html` (a bare page whose tools misbehave on purpose: one throws after `prive()`, one hangs, one answers late).
- `serveur.js`: static server plus `/__blue/etat` and `/__blue/ia` (Mistral). Guards: local origin only, 48 KB max, `system`/`user` messages only, models/temperature/length fixed server-side, a model whose quota is 0 is skipped. The key comes from `BLUE_IA_CLE` or `~/.blue/ia.cle`, **never from this folder**.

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
2. Plug in anywhere: a relay deployable next to any host (allowed origins and provider set by configuration, not `localhost` only), `detruire()` and a host `rafraichir` instead of `location.reload()` for single-page hosts, an npm package and an ES module, the checks on Chromium, Firefox and WebKit (Chrome channel configurable).
3. Lighter: the rAF loop sleeps when Blue is hidden and still; the halo and the dashed drop frame animate only when shown; the wavy envelope is composed from a pre-scaled layer (it is ~94 % of the drawing time). Measure before and after.
4. More alive: expressions follow the real outcome (`proud`, `approval`, `error`, badges `!` and `?` exist but are unused; every answer currently ends with `happy`), gaze targets by state (the field while typing, the answer while writing), a thinking that changes over long waits.
5. Smarter: help extracts actually sent to the model (today `guider` only runs when the help found nothing sure, so its extracts are always empty), a corpus of questions to measure routing, then tools described to the model on a pseudonymised question.
6. The desktop: the same core in a transparent, always-on-top window.

`NOTICE.md`: the exact Coucou copyright line must be copied from Coucou's repository before any public release.
