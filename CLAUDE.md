# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

**Blue** is an animated companion agent for web applications: a character that hangs from the top edge of the screen, opens into an "island", chats, answers from what the host application knows about itself, and **acts on the host through tools it is given, always after a confirmation**. It was born inside **BIASA** (the fixed-asset register of Clinique BIASA, `C:\Users\eklu\Downloads\111\01\BIASA`, October 2026) and was extracted here on 17/10/2026 so that it can be customised and plugged into any project. **Its improvement continues in this repository.** The owner's goal: a customisable agent that brings agentic AI to any application.

UI text, comments and identifiers are in **French**, like the owner's other projects. No em dash in any text the user reads (the owner: *ça donne trop IA*).

## Running and checking

```
node serveur.js            # http://localhost:8094/demo/ ; zero dependency; relays /__blue/ia if a key exists
npm install ; npm run verif   # Playwright + installed Chrome: 18 checks on the demo
```

Without `npm install`, point Node at another Playwright: `NODE_PATH=<…>/node_modules node verif/verif.cjs` (BIASA's `.ui-audit/node_modules` works). The check starts its own server on 8095.

## Layout

- `src/blue.js`: everything, as one IIFE exposing `window.Blue = { monter, relais, version, textes }`. `Blue.monter(config)` mounts the island once per page and returns the instance API (`ouvrir`, `fermer`, `sortir`, `dire`, `demander`, `nouvelle`, `agir`, `terminer`, `ile`, `etats`).
  - The character engine (springs, eyes, eyebrows, mouth, fins, physics, emotes), the island (sizes, state machine, views) and their timings are **Mochi's mechanics (Coucou, MIT)** ported with their own numbers; see `NOTICE.md`. They came verbatim from BIASA's `js/compagnon.js` (classes renamed `bs-ile-*` → `blue-*`, colours read from `--blue-*`).
  - Everything host-specific is configuration: destinations, help (`connaissances()`), tools (`outils`), file drop (`depot`), AI (`ia`), rights (`peut`), navigation, search, journal, announcements, dialogs (`confirmer`), what to light up after a write (`eclairer`). See `README.md` for the table.
- `src/blue.css`: all styles, every colour/size/radius/duration a `--blue-*` variable declared under `:where(:root)` (zero specificity, so any host declaration wins). Defaults are BIASA's measured token values. `--blue-decalage` is the width of a fixed left sidebar (the island centres on the work area). Screen only; nothing prints.
- `assets/`: the 14 images. `outils-image/`: the owner's `Blue.png` and the three tools that cut it (`decoupe-blue.py`, `visage-blue.py`, `yeux-blue.ps1`; outputs go to `../assets`). `yeux-blue.ps1` keeps its UTF-8 BOM: PowerShell 5.1 reads a BOM-less script as ANSI and an accented character breaks parsing.
- `adaptateurs/biasa.js`: `BlueBiasa.config()`, the complete BIASA integration (its 13 destinations and keywords, help read from `Aide.html`, the *chiffres* tool, the *lieu ou responsable* tool with its confirmation card and reversible write, the `.xlsx` drop, BIASA's Mistral relay and consent, rights, palette search, journal). **BIASA itself still runs its own `js/compagnon.js`**; re-integration = copy `src/blue.css`, `src/blue.js`, `adaptateurs/biasa.js` into BIASA and change `chargerCompagnon()` in its `app.js` to load them and call `Blue.monter(BlueBiasa.config())`. That swap was proved on a copy of BIASA on 17/10/2026: the 14-step journey of BIASA's own Blue probe passed 14/14 (ask for the fiches then the place, the card, the write, `immo.lot`, the journal line, *C'est fait* after reload, undo, both ways of restarting, instructions, a reader refused), and the figure answers were word for word those of BIASA's Blue.
- `demo/`: a fictional equipment inventory (made-up data, nothing from the clinic) showing a full integration: destinations, help, two tools (`chiffres`, `déplacer` with a card), a drop, the relay.
- `serveur.js`: static server plus `/__blue/etat` and `/__blue/ia` (Mistral). Same guards as BIASA's relay: local origin only, 48 KB max, `system`/`user` messages only, models/temperature/length fixed server-side, a model whose quota is 0 is skipped. The key comes from `BLUE_IA_CLE` or `~/.blue/ia.cle`, **never from this folder**.

## Rules that hold Blue (the owner's, from BIASA)

- **Nothing a tool reads leaves the workstation.** A tool calls `ctx.prive()`; private exchanges (`p` in `JOURNAL`) are filtered out of what `guider()` sends (`JOURNAL.filter(e => !e.p)`). The model only gets the question, the destinations list with descriptions, matching help extracts and non-private exchanges. From its answer Blue keeps a text (sentences with a 3+ digit number removed by `sansChiffres`) and a destination number checked against its closed list. `verif.cjs` proves it with a mocked relay.
- **Every write goes through a card** (`ctx.carte`): items to tick, nothing applied before *Confirmer*. Rights: the host's `peut(droit)`; an action the role lacks is not offered.
- **Blue is seen acting**: `agit(quoi, suite)` shows a blurred conic halo around the **whole screen** and a pulsing point by his name; `suite.ids` survive a reload (session key `<cle>.agit`, 15 s) so the touched elements light up (`eclairer`).
- **Character**: Blue is the owner's image, cut into layers and animated as itself, never redrawn; no hearts (removed on request), no rolling on himself (sway and jump only); a closed eye is an arc, never a flat line; the veil's fins are his limbs; the folded strip and the hidden lip share the « \\___/ » shape with no blur; explicit close and back buttons in the open island; the island survives navigation (session key `<cle>.ile`, 10 min); one greeting per session (`<cle>.coucou`, set when the greeting starts).
- A discussion restarts (*Nouvelle discussion*, or typing *efface*, *recommence*, *nouvelle discussion*).

## Known limits and next steps

- Tool selection is rule-based inside each tool (`essayer` returns true or false). Next: tools described to the model (name, parameters, right) so the AI proposes a tool and arguments that Blue validates against the closed list before showing the card; more providers behind the relay; an npm package and an ES module build; other languages.
- `NOTICE.md`: the exact Coucou copyright line must be copied from Coucou's repository before any public release.
- Not a git history of BIASA's Blue: that lives in BIASA (`CLAUDE.md`, sections "Evening of 15/10/2026", "Blue, installed", "17/10/2026 · Blue reads the register").
