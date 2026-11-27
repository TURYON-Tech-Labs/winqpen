# Changelog

`WINQPen.VERSION` (in `winqpen.js`) is the version of the library, which is that one file. Each version is a git tag,
`v<VERSION>`. Any change to it bumps the version, and `node check.mjs` fails when it differs from the tag of the
version it claims.

While the version is 0.x: a **minor** bump (0.1 → 0.2) may change what an existing story draws, when it is
clickable, or the API; a **patch** bump (0.1.0 → 0.1.1) changes none of those. A host pins the version it was
tested with (see README, "Versions").

## 0.3.0 (2026-11-27)

Drawing strategies: a story can be written as meaning, not pixels.

- One file: `renderer.js`, `strategy.js` and `player.js` are now `winqpen.js`, loaded with one `<script>`. A host
  that loaded the three loads this instead; the API is unchanged.
- WINQ Strategy: `WINQPen.layout(story)` turns `beats` (one per spoken
  line: a `form` and what it names) into the nine pen commands. Forms: flow, change, quantity, timeline, territory,
  compare, zoom, fail, loop, stack, scene, multiples, note. Beats take the next free region in reading order; a story
  that does not fit one screen is refused with the beat that overflowed. Symbols: db, page, person, server, cloud,
  lock, chip, meter, phone, laptop, key, packet. `fail.at` marks a thing an earlier beat drew.
- `fromJSON` plays a `{ beats }` story. Every `{ cmds }` story draws exactly as before.
- `voice.mjs`: voices a beat story (Kokoro on this machine by default, OpenAI with `--openai`) into
  `stories/<id>.m4a` and its `voice.lines`. Its own Kokoro script is in `tools/`.
- `demo.html` plays a story's voice: the small player app.
- Six sample stories, written as beats, that between them use every form.
- `/winqpen <concept>`: a Claude Code skill in `skill/` that writes a beat story into `made/`, and `play.mjs`, which
  checks, voices, serves and opens it in one command. `voice.mjs --dir=made` and `demo.html?dir=made` read `made/`.

## 0.2.0 (never tagged: these changes shipped in 0.3.0)

From the v0.2 visual review (`reviews/v0.2/`). Every test story draws the same pixels as 0.1.0; what changed is when
boxes become clickable, so `stories/hashes.json` moved.

- A box is clickable only once its label is finished, not when its outline is (`hits[].t`). Before, clicking a box
  mid-label answered with the whole label.
- `compile` also returns `overflow` (words that cross their box's edge or the field, measured in the font they were
  drawn in) and `beats` (each voiced line with `drawn`, when its drawing ends, so a hold is visible).
- The bench and the demo load Kalam from `fonts/` and wait for it, so what is measured is what is drawn; the bench
  shows overflow, holds and long labels, and fits a phone.
- `node visual.cjs`: visual regression snapshots in a real browser.

## 0.1.0 (2026-11-27)

The pen as it moved out of WINQPad's `app.js`, unchanged: all 68 stories of that day compiled to the same bytes.
WINQPad uses this version.
