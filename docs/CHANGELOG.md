# Changelog

`WINQPen.VERSION` (in `winqpen.js`) is the version of the library, which is that one file. Each version is a git tag,
`v<VERSION>`. Any change to it bumps the version, and `node check.mjs` fails when it differs from the tag of the
version it claims.

While the version is 0.x: a **minor** bump (0.1 → 0.2) may change what an existing story draws, when it is
clickable, or the API; a **patch** bump (0.1.0 → 0.1.1) changes none of those. A host pins the version it was
tested with (see README, "Versions").

## 0.18.0 (2026-12-15)

A scene of neighbouring symbols can opt into `"spacing": "auto"`. Names share a size,
arrow labels fit the gaps and later returns leave the opening drawing intact.
The JavaScript and Rust strategies use the same Kalam Bold widths. Existing stories keep their layout.

## 0.17.0 (2026-12-15)

A `scene` can continue across spoken beats. Add a curved link below the original route or draw a
symbol inside an existing symbol. Frame one symbol or a pair by name with `focus`.
Existing marks stay in place. The new layout uses
existing pen commands. Freeze it for players that predate this strategy.

## 0.16.0 (2026-12-09)

An arc that goes over the top (a `graph` edge back or across, a `scene` link over what is between) now ends as an
arc does. Six gallery stories draw differently: `https-keeps-a-secret`, `how-a-web-page-loads`,
`winqpen-story-format`, `winqpen-strategies`, `winqpen-asking`, `an-agent-is-a-graph`.

- The head of such an arc follows the curve where it arrives (down into the box). It used to follow the straight line
  between the two ends, so it lay sideways across the stroke.
- The name of a `graph` arc still sits under the top of the arc when it fits there. When the arc is too narrow for the
  words, the name is written above it and the arc is drawn lower to leave room; the arc used to run through the name.
- The pen command `arrow` is unchanged: its head still follows the line between its ends, which is right for the small
  bow it is meant for.
- 55 objects join the library (`objects.js`; the core is not touched by them): `thread` to `token`, listed in
  FORMAT.md. They are the things 441 stories named and drew as something else or as a box of words: a thread as a
  `chip`, a tv as a `window`, a vm as a `chip`, a lawsuit as a `page`.

## 0.15.0 (2026-12-07)

From the Hacker News digest of 2026-12-07 (60 stories, one picture each): what the library could not draw, drawn.
The digest pattern is validated: watch the day's news with little effort, then go and comment on the threads. Every
gallery story draws as before, except the architecture story, which counts fifteen forms.

- A fifteenth form, `hero`: one `thing` drawn large (about half a board), its name written large under it, and up to
  six `callouts` (things with `at: [x, y]` on the thing, 0 to 100, and `on`) on the side of their point, pushed apart
  so none touches the thing or another.
- `tag` (every beat): what this one beat is about ("Security / breach / HashiCorp"), written above its picture, which
  moves down to make room. `tools/digest.mjs` writes it from an item's `theme`, `kind` and `key` (the name that anchors
  the story), and then leaves out the board `heading` it would repeat. Asked for on the 2026-12-09 digest: the second
  story on a board had no name of its own.
- `grow` (every beat): `true` draws the beat at its natural size and scales all of it (symbols, words, bars) up to fill
  its region's height; a number is the factor. 1 to 3. A two-beat board is no longer half empty.
- `heading` (every beat): the board's theme, at its top. `count` ("12 / 60"): small, over the beat's corner.
- `about`, `more`, `sources` on a beat: a card for the whole picture, opened by clicking its heading or its label.
- `quantity.base`: the axis starts there, marked with a break and "(from 620)", so 630 against 633 shows.
- `compare` with `join: "table"`: rows aligned across both sides, no arrows; `rows` names each row.
- `multiples.labels` may be things (with `id`, `about`, `sources`, `on`). Under a symbol a label goes below it, where
  it can be read (it was drawn on the symbol).
- `timeline`: `unit` is added to a `when` only when it is a bare number ("20 min" no longer reads "20 min h");
  `scale: "log"` spaces events by the logarithm of `at`, for 20 minutes against 10 hours.
- `change.unit`, added to a bar's value when it has no label.
- A `scene` link between things that are not neighbours arcs over the ones between; a `fail` label under symbol steps
  goes under their labels, not on them.
- Nine objects: `drone`, `kernel` (a core in rings, never a chip), `owl`, `truck`, `book`, `ship`, `bank`, `galaxy`,
  `money`.
- The player: a story whose words fill a 2048 atlas gets a 4096 one (a long digest stopped with "the story atlas is
  full"); `?frame=<s>` shows the drawing at s seconds; a card's first link is one click ("Open news.ycombinator.com →").
- `tools/play.mjs --boards`: one still per board and a contact sheet. `tools/digest.mjs`: a list of items (title, url,
  thread, theme, say, picture) becomes a digest story: an opening count by theme, boards headed by theme, two items a
  board (a hero alone), every item's card filled with its thread first.
- The Rust port draws all of it the same; `test/features.json` uses every addition and `cargo test` lays it out in both.
- **Objects are out of the core.** The library's 37 objects moved from `OBJECTS` in `winqpen.js` to `objects.js`, a
  file of data beside it, so the set can grow (to thousands) without touching layout or the core's version. A host
  loads it after `winqpen.js` (`<script src="objects.js">`); it calls `WINQPen.addObjects(table)`, which checks a
  whole table before adding any of it and refuses a name a code-drawn symbol has. The core keeps the twelve symbols
  drawn by code and the path language. Without `objects.js` a story still plays, its object names drawn as boxes.
  `winqpen-rs` reads the same file (`include_str!`) instead of keeping a JSON copy. No story draws differently.
  **For a host:** add the second script tag; the players, the gallery page, the playground, the bench, the TV build
  and the Node tools already load it.

## 0.14.0 (2026-12-04)

A fourteenth form, `graph`: what can happen next. `nodes` are things in reading order and `edges` join them
(`{ from, to, label, hot, on }`). Each node sits one column right of what leads to it, so a branch fans out into a
column; an edge to a node listed earlier goes back and arcs over the top, so a retry or a loop is drawn as one. Each
edge is drawn as soon as both its ends are, and is named `<from>><to>` for a later `fail`. An agent built as a graph
(Koog, Spring AI Agent) drew as a straight `flow` before, and lost the point: its branches and its loop. The Rust port
draws it the same. The lint takes a thing with `is` as the thing it names, not a second thing under the same name.
`WINQPen.play` takes `style` (`{ width, jitter }`, the renderer's own option): a host can steady the hand. The player
reads it from `?hand=` (0 ruled, 1 the usual) and keeps it for that browser. A story with no `style` draws as before.
New gallery stories: `an-agent-is-a-graph`, and five that the architecture story's parts open (`more`): `winqpen-story-format`,
`winqpen-strategies`, `winqpen-renderer`, `winqpen-asking`, `winqpen-rust-port`. `winqpen desktop <story>` opens the screen on a story. The architecture story counts fourteen forms. Nothing
else draws differently.

## 0.13.6 (2026-12-01)

`winqpen.js` carries its license at the top (SPDX: Apache-2.0, TURYON Tech Labs, and where it comes from), so the
file keeps it when it travels alone, from the CDN or copied into another project. The rest of the repository is
covered by `LICENSE`. The Rust crate states its license too. Nothing draws differently.

## 0.13.5 (2026-12-01)

Safer with a stranger's story. An answer's voice that comes from a story's own data (`asks`) is now only fetched as
a path beside the story, never from a full URL, so a story cannot make the browser call an address of its choosing.
A full URL still works when the host passes it to `append` (the TV does). The lookup tables built from a story's
names have no built-in keys, so a thing named `__proto__` or `constructor` cannot confuse them. Nothing draws
differently.

## 0.13.4 (2026-12-01)

An answer's voice (`story.audio` in `append` and `asks`) may be a full URL, which is used as it is instead of under
`o.base`. A TV draws the answers this Mac's agent writes, and fetches their voices from the Mac. Nothing draws
differently.

While an answer's voice loads, every voice holds, paused, and the drawing keeps time on the page's clock; the right
voice picks up when it has loaded. A Samsung TV (Tizen 5.5) loads no second `<audio>` while one plays, so an answer
asked for during a story never finished loading there, and the TV stayed on "Drawing…".

## 0.13.3 (2026-12-01)

The progress rule is optional. `WINQPen.play` takes `hud: false` and then draws no rule along the bottom of the
drawing. That is for a page that has its own seek bar, where the two showed the same progress twice. It stays on by
default, so a bare canvas still shows how far the story is. `player.html` (and so the TV app) turns it off, except
for a still (`?frame=end`). The Rust player has its own seek bar too, so it draws no rule. Stories and stills draw
as before.

## 0.13.2 (2026-12-01)

The pen moves smoothly on a Samsung TV. The voice is still the clock, but a TV (Tizen 5.5) moves an `<audio>`'s
`currentTime` only every 100 to 120 ms, so the drawing advanced about 9 times a second while the screen refreshed 50.
Between the voice's moves the time now runs on from the last one heard (at most 0.25 s ahead of it, never backwards).
A browser that moves `currentTime` every frame draws as before. The Rust player reads `AVAudioPlayer`, which is
continuous, and changes only its version.

## 0.13.1 (2026-12-01)

The voice plays on a Samsung TV. `WINQPen.voice(url)` is the one voice loader (`WINQPen.play`, answers' voices and
`player.html` all use it). It still fetches the voice whole into a `blob:` URL, but a Samsung TV (Tizen 5.5,
Chromium 69) never loads a `blob:` URL in an `<audio>` and reports no error, so when the blob has not loaded in 3 s the
file's own URL is used. Nothing draws differently. New: `targets/tizen/`, the player as a TV app (see its README).

## 0.13.0 (2026-11-29)

Twenty-one objects, from every morning brief with a script (29 scripts, 2026-10-09 to 11-29). Each is a noun two
briefs or more named and the library could not draw. Briefs naming it, by a keyword count over the scripts (rough:
a keyword can match an unrelated word):

| object | briefs | stands for |
|---|---|---|
| `editor` | many | an IDE (JetBrains, VS Code, Cursor, GoLand) |
| `search` | 20 | search, scan, query, review |
| `coin` | 19 | a price, a cost, a payment, a wallet |
| `check` | 17 | a verifier, a test that passes, a checker |
| `package` | 16 | a library, a dependency, a release |
| `api` | 15 | an API, MCP, a protocol, an endpoint |
| `board` | 14 | a device, firmware, an SoC, a controller |
| `bug` | 13 | a vulnerability, a CVE, an exploit |
| `certificate` | 11 | a certificate, a proof certificate |
| `sandbox` | 10 | a sandbox, a microVM, a jail |
| `robot` | 10 | a robot arm, a humanoid |
| `gpu` | 10 | a graphics card, an accelerator |
| `router` | 9 | a model router, a fallback chain, routing |
| `clock` | 9 | a deadline, a timer, a disclosure clock |
| `globe` | 8 | the web, websites, a domain |
| `power` | 7 | electricity, the grid, a battery |
| `badge` | 6 | an identity, a credential, a service account |
| `browser` | 6 | a browser, an extension, a page |
| `shield` | 5 | a guard, a guardrail, a shield |
| `plug` | 3 | an adapter, a plug-in |
| `molecule` | 3 | a molecule, a protein, a drug |

- Left out: a kernel and a queue (layers and lines, which `stack` and `multiples` draw), a camera (said, rarely meant),
  a car and a factory (one brief each).
- `winqpen-rs` keeps its objects as a JSON copy of `OBJECTS`, and `cargo test` fails when they differ or when any
  object draws differently in Rust.
- The gallery page's objects section shows all 40.

## 0.12.0 (2026-11-29)

Objects: a thing in a tech story is drawn as itself (R1 in `requirements_input.md`, from the first morning brief,
where `chip` stood in for a coding agent). Every gallery story draws as before.

- An object is data, not code: SVG path data in a 100 x 100 box (`d` in the thing's ink, `dim`, `hot`) and circles
  (`o`). Paths take M L H V Q C Z, absolute or relative; no arcs. `WINQPen.OBJECTS` holds the library's,
  `WINQPen.SYMBOLS` every name a `sym` may take.
- Seven new objects, the first morning's cast: `agent`, `model`, `file` (a file with a type), `terminal`, `repo`,
  `window`, `binary`.
- A story may bring its own (`"objects": { "gpu": { "d": "..." } }`), drawn by the pen like the rest; they win over
  the library's. A noun joins the library when a second story needs it.
- A `sym` (or a `multiples` shape) nobody knows is drawn as a box with its label, and `lint` says so. It used to stop
  the story.

## 0.11.0 (2026-11-28)

Exploring makes a map. Answers go where they belong, linked without crossing a drawing, numbered in the order asked;
an answer that names a thing already drawn points back to it; and the end shows the way the viewer went. Stories with
no answers draw as before; answers recorded before 0.11 still play as they were.

- `WINQPen.tree(main, asks, heights)`: where answers go. Each answer is a board one column right of what it answers
  (`parent`: an answer's id, or the story), on its own row in the order asked, children under their parent; a row is
  as tall as the answer's drawing. Worked out again from the record whenever it grows, so a saved session is placed
  and drawn the same way (checked pixel for pixel).
- `WINQPen.link(...)`: the link from a thing to its answer, drawn as a layer of its own: a numbered badge on the thing,
  a line that runs only in the gutter between columns, and the same number on the answer's board.
- `answer()` lays an answer out on its own board; the player places it, glides the camera there and back, and draws
  its link. `show.append` takes `parent`; `show.trail()` is the way the viewer went, and the player shows it at the end.
- A thing may say `is`: it is a thing already drawn on the sheet. It is drawn in the `dim` ink, and a click on it opens
  the original's card. `tools/asks.mjs` marks such things in an answer's beats by itself.
- `lint` checks `parent`; `slot` is only for answers recorded before 0.11.

## 0.10.1 (2026-11-28)

From the first background run (40 answers by an agent): fewer, better questions. Nothing drawn changes.

- `lint` warns about a `quantity` with one bar (it compares nothing).
- `tools/asks.mjs`: what a thing knows is kept under one key, its id, however the question named it (the run had
  "name server" and "auth" kept twice). Depth 2 asks only about things an answer's author gave an `id` (worth a card),
  once under each first story: the run had filed captions such as "connect please" and one idea under three answers.
- The player finds a kept thing by its id or its label; every card leads to the thing's own story ("Show me, drawn",
  or "Draw it for me", which asks for a picture and draws it when it comes).
- The skill says when to give an answer's things ids, and that a `flow` reads as who sends to whom.

## 0.10.0 (2026-11-28)

A player in two directions: along the story's time, and down into any thing it names, asked about ahead in the
background. The format is checked more strictly, and the player says what viewers did. Nothing drawn changes.

- `WINQPen.things(story)`: every thing a story names, once each (not arrow captions or group headings). The player
  sends the ones that know nothing to `POST /want` as it opens; an agent explains them in the background
  (`made/asks/w-*.json`, after the viewers' own questions), and what it says is kept with the story in
  `made/knows/<id>.json`. Cards fill in while the story plays, and open at once next time; a thing with a picture
  offers "Show me, drawn", which draws it at once as more of the story.
- Depth: an answer asked ahead that has beats gets its own things asked about, one level deeper (to depth 2),
  skipping what the story above already asks about. Clicking a thing inside an answer goes deeper still.
- `WINQPen.lint(story)`: stricter than playing: voice and beats that disagree, two things under one name when one
  knows something, answers that are not frozen, fields nothing reads, labels of more than four words. Every gallery
  story passes; `tools/play.mjs` and `tools/asks.mjs` run it. FORMAT.md section 1 lists every story field.
- `answer()` finds the thing it answers by its id as well as its label; the player names things by id when they
  have one, so two things with one label stay apart.
- What the viewer did: the player logs plays, seeks, clicks (on what, or on nothing), cards, questions, answers and
  their waits, errors and how far a visit got, through `POST /log` to `made/logs/<day>.jsonl`.
  `node tools/report.mjs` turns them into what to improve.

## 0.9.0 (2026-11-28)

Ask, and an agent answers: pause, click a thing, type a question, and a drawn, spoken answer appears on a new board
without leaving the page. Nothing drawn changes.

- `ASK.md`: the two-way contract. A question goes out as a file (`made/asks/<qid>.json`: the story, the thing, the
  question, when); an answer comes back as a file: what the thing knows (`about`, `more`, `sources`), more of the
  story (a few voiced beats), or both. Any agent in any harness can drive it; the library knows nothing of agents.
- `WINQPen.attach(story, name, knows)`: a copy of the story in which a thing has learned what it means; it draws the
  same. `show.know(name, knows)` does it to a playing story, and `record()` keeps it.
- `tools/serve.mjs` takes one write, `POST /ask` (local only, small, only into `made/asks/`), and answers `204` for an
  answer that has not come yet. `tools/asks.mjs` is the agent's side: `wait`, `list`, and `answer <qid> <file>`, which
  lays the beats out, voices them and publishes the answer.
- The player's card has an Ask box. The answer fills in the card, and its beats are drawn and played at once.
- The `winqpen` skill answers questions from the player (`/winqpen answer`, section 6).

## 0.8.0 (2026-11-28)

A story that grows while it plays. Nothing drawn changes for a story with no answers.

- `show.append({ to, q, story })`: an answer about a thing, drawn on a fresh board of the same sheet where the story
  stands. The camera goes to the answer as its first line starts and comes back to where the story was as its last
  ends; an arrow links the thing to its answer; the story then plays on. The answer has its own voice, captions and
  clickable things.
- `show.record()`: the story with its answers (`asks`, FORMAT.md section 7). Replaying it draws the session exactly
  (checked pixel for pixel in a browser): answers are kept frozen (`WINQPen.answer` returns their `cmds`).
- One clock through the story and its answers (`WINQPen.timeline`): seek, captions, the voice that sounds, and clicks
  all follow it. As a story with answers ends, the camera pulls back to the whole sheet, answers and all.
- Decided (the backlog's open questions): an answer goes on the next free board, after the story's own boards and the
  answers before it; the landing shows everything.
- `WINQPen.shift(cmds, dx, dy)` moves pen commands on the sheet. `camera(story, t, start)` takes where the camera
  starts. `player.draw` takes `{ cam, hud }`: another camera, and no progress rule.
- `play` takes `o.base`, the folder an answer's voice is read from. The player has "Save session" once a story has
  answers, and plays a saved one from `made/` (`?f=made/<id>.json`).

## 0.7.0 (2026-11-28)

Things that know: a drawn thing carries what it means, a deeper story and its sources, silent until it is clicked.
Nothing drawn changes; the format number stays 3 (a player that ignores the new fields still draws the story).

- A thing may carry `about` (a sentence or two on what it means here), `more` (the id or path of a story that goes
  deeper) and `sources` (where its claims come from). They are checked like every other field: the wrong type is
  refused with the beat's number.
- `WINQPen.thing(story, name)`: from a clicked word or box back to the thing it names in the beats, by id or label,
  with what is attached: `{ id, label, about, more, sources }`. `show.at(event)` returns it with the hit (`.thing`).
- The player: clicking a thing pauses and shows a card with its meaning, a link to the deeper story (it opens in the
  same player) and its sources. A thing with nothing attached says so.
- `gallery/how-a-web-page-loads`: "DNS", "IP address" and "HTML" carry attachments; "DNS" opens
  `gallery/how-dns-finds-a-website`, which joins the gallery as the example of a deeper story.
- The gallery picks inks and a pen style for every tile at once, and the player has the usual video controls.

## 0.6.0 (2026-11-27)

A story in, a playing drawing out: one call, and a repo that shows it. Nothing drawn changes.

- `WINQPen.play(canvas, story, { audio })`: the whole library in one call. It waits for the font, draws the story and
  plays it with its voice as the clock, and gives back a small handle: `play`, `pause`, `seek`, `time`, `line()`,
  `at(event)` (what is under a click), `close`. `WINQPen.player` and `compile` stay for an app that needs its own
  clock or draws many stories at once. `player.html` is now this call and a few buttons.
- A story is no longer held to one screen (format 3). The eleventh pen command, `view(x, y, w, h)`, says what the
  screen frames from there on; the camera glides to it, and a frame is still "the drawing at t". A beat story that
  says `"v": 3` goes on to a fresh board when one is full or a beat says `"board": true`, and as its last line ends
  the camera pulls back to the whole sheet. `WINQPen.camera(story, t)` and `toSheet` map between the screen and the
  sheet; `show.at(event)` does it for a click. The progress rule stays put. Graphics memory is unchanged: the sheet
  is coordinates, not pixels. `gallery/how-a-web-page-loads` is the example: three boards, 63 s.
- A lost WebGL context is survived. A browser may drop one at any time (Safari did, for a whole session, until it
  was restarted). `play` asks for the context back, rebuilds everything when it comes and carries on from the same
  moment (`onlost`, `onrestored`, `show.lost`); `close()` gives the context up at once. The gallery, the player and
  the bench say what happened instead of sitting blank, reload when the context returns, and release it when the
  page is left.
- The gallery and the bench pack every story's words into shared text pages (a few textures instead of eighteen) and
  read each tile's pixels straight from WebGL: Safari gave every tile the same stale picture through `drawImage`.
- `gallery/` (was `stories/`): each story's JSON, its voice and the picture it makes, side by side, so the input and
  the output are seen together. The visual check compares against those pictures.
- `tools/play.mjs` and `tools/voice.mjs` take any story file in the repo and write the voice and the picture beside
  it (`npm run play -- made/<id>.json`). `player.html?f=<path>` opens any story file; `?s=<id>` one from the gallery.
- Tidied for publishing: `CHANGELOG.md`, `CONTRIBUTING.md` and `VISION.md` are in `docs/`. Out of the repo (still in
  the history, at tag v0.5.0): the v0.2 review and `tools/collect.mjs`, which only worked with WINQPad's own folders.
  The aired stories say `aired on WINQPad, <date>` instead of a path in another repo. The README opens with a
  picture. `made/` exists in a fresh clone.

## 0.5.0 (2026-11-27)

A repo someone else can use: the format has its own version and a spec, and the top level is the library, a gallery,
the player and the docs. Nothing drawn changes.

- The story format has its own number, `WINQPen.FORMAT` (2), apart from the library's version, and a spec: `FORMAT.md`.
  A story says the format it needs in `"v"`. Format 1 is the nine pen commands; format 2 adds `at` and beats. A story
  that needs a newer format, or uses beats or `at` while saying format 1, is refused with the reason.
- Beats are checked: a field nothing reads (a typo) is refused, naming the beat, the field and what the form takes.
- A beat story that also carries `cmds` is frozen: those commands play, so a shared story keeps its look when the
  strategies improve. `tools/play.mjs <id> --freeze` writes them; delete `cmds` to lay it out afresh.
- Layout: `index.html` is the gallery (every story playing, click one for the player and its script), `player.html`
  (was `demo.html`), `tools/` (serve, play, voice, collect), `test/` (check, visual, the bench, hashes and
  snapshots), `docs/reviews/`. `package.json` has scripts only: `npm start`, `npm test`, `npm run play -- <id>`.
- `CONTRIBUTING.md`, and `AGENTS.md` for an agent working in the repo. The skill moved to `skills/winqpen/` (the
  common `SKILL.md` layout) and finds the library from its own location, so it works from any agent's skills folder.

## 0.4.0 (2026-11-27)

Parts arrive on their words, and the author can see the drawing. Every story without `on` draws exactly as in 0.3.0.

- A tenth pen command, `at(f)`: what follows lands on that point of the spoken line (f is 0 to 1). It is drawn at the
  hand's own speed and started early enough to be finished just as the voice passes that point; the drawing before
  it is fitted to the time that leaves. A line with no `at` is one part stretched over its sentence, as before.
- `on` in a beat story: any part (a thing, an item, an event, a step, a layer, a region, a link, a crossing, a
  `fail` mark, or a whole beat) can name the words of the sentence that it belongs to, and lands on the page as the
  voice says them. A phrase that is not in the sentence is refused, naming the beat.
- `voice.mjs` measures when each `on` phrase is spoken (by speaking the sentence up to it) and keeps it as
  `voice.lines[i].cues`. Guessing from the position in the text was up to a second late on real lines.
- The pen shows only where it helps: `player.draw(…, pen)` and `tip(story, t, pen)` take `'calm'` (the default: only on
  strokes of 60 px or more that last 0.2 s or more and are not dashed off, gliding through the air between them
  instead of jumping, and coming down onto a stroke after a rest), `'jump'` (calm without the glide), `'always'`
  (every stroke, as before) or `'never'`, or your own `{ len, dur, speed, glide }`. Decided when a frame is drawn: no story changes. The bench and the
  player page have a pen switch.
- (was 0.3.1, never tagged) `play.mjs` saves the finished frame as `made/<id>.png`, taken from the player page in a headless Chrome-family
  browser (`WINQPEN_BROWSER`, or the first installed), and reports overflow as that browser measured it, in the real
  font; the Node estimate is only the fallback when no browser is found.
- `demo.html?frame=end` shows only the finished drawing, edge to edge.
- The `/winqpen` skill looks at that frame and fixes the story before it shows it: at most two rounds.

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
