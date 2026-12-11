# Contributing to WINQPen

Read [VISION.md](VISION.md) first: it is short, and it says what must stay true. The two rules that decide most
questions: a story is data and never runs, and the same story draws the same way every time.

## Set up

Node 20 or later. Nothing to install for the library or its checks.

```bash
npm start            # http://localhost:8000 : the gallery; /test/bench.html to inspect one story
npm test             # the library's promises; silent when they hold
npm run test:security   # the skill, scanned by Snyk Agent Scan (needs uv and SNYK_TOKEN); run it when skills/ changes
```

For voices: `ffmpeg`, `uv`, and the Kokoro model in `~/.cache/winqpen/kokoro` (see `tools/tts_kokoro.py`).
For `npm run test:visual`: Playwright, and `WINQPEN_PLAYWRIGHT` / `WINQPEN_BROWSER` pointing at it and at a Chrome.

## The checks

- **`npm test`** (`test/check.mjs`) runs in Node with no browser. It compiles every story in `gallery/` and compares
  what was drawn with `test/hashes.json`.
- **`npm run test:visual`** (`test/visual.cjs`) draws every story in a real browser and compares each finished frame
  with its picture in `gallery/`, along with overflow, click timing and the layout at phone width.

A change that is meant to change a drawing is accepted with `node test/check.mjs --update` and
`node test/visual.cjs --update`. Say in the commit which stories moved and why. A change that moves a story you did
not mean to touch is a bug.

## Adding a story

Write `gallery/<id>.json` as beats ([FORMAT.md](FORMAT.md)), add it to `gallery/index.json` with one line on why
it is there (what it shows that no other story does), voice it (`npm run voice -- <id>`), and accept its hash and
picture (`gallery/<id>.png`). A story earns its place by using the pen in a way the others do not.

Your own stories that are not test cases go in `made/`, which git ignores: write `made/<id>.json` ([FORMAT.md](FORMAT.md)), then run
`npm run play -- made/<id>.json` from the repo's folder. Its voice and its picture are written beside it. The agent
skill writes there too.

## Changing the library

`winqpen.js` has three parts, in this order: the renderer (pen commands to a frozen drawing), the strategies (beats
to pen commands) and the player (WebGL).

- **A new object** is one entry in `objects.js` (path data in a 100 x 100 box; FORMAT.md section 4, "Objects"), and its
  name in FORMAT.md's list. It does not touch `winqpen.js`, so it needs no version bump; the Rust port reads the same
  file, and `npm test` fails if a gallery story moves (accept it with `--update`). Try it first as a
  story's own `objects`; it joins the library when a second story needs it. Look at it drawn small: circles under
  about 8 units come out as blobs. The twelve older symbols are functions in `SYMBOLS`; new ones are data.
- **A new form** is one function in `S`, its default size and height in `SIZE` and `HEIGHT`, and its fields in
  `FIELDS`. It draws one beat inside the region it is given, calls `cue(part)` before each part it draws so `on`
  works, and `keep(id, box)` for each thing a later beat may point at. Add its row to FORMAT.md, and a story in the gallery that
  uses it.
- **A new pen command or a new story field** changes the format. Raise `FORMAT` only if an older player could not
  draw the story at all, and describe it in FORMAT.md in the same change.

Add something when a real story needs it, not before. Keep it plain JavaScript that a 2020 TV's browser runs
(Chromium 69): no optional chaining in `winqpen.js`, no modules, no build.

## Versions

Every change to `winqpen.js` bumps `WINQPen.VERSION` (and `package.json`) and adds an entry to
[CHANGELOG.md](CHANGELOG.md) here; `npm test` fails while the file differs from the tag of the version it claims. While
the version is 0.x: a minor bump may change what a story draws or the API, a patch bump changes neither. A release
is a commit and `git tag -a v<VERSION>`.

**The architecture story follows the version.** `gallery/winqpen-architecture.json` is WINQPen drawn by itself; the
`a` key in the player (and in the Mac player) opens it in place of whatever is loaded. Its `from` names the version
it describes, and `npm test` fails when that is not `WINQPen.VERSION`. On a bump: read the story against the change,
edit the beats and the `about` of each thing that no longer holds, run `node tools/play.mjs gallery/winqpen-architecture.json`
(it voices only the lines that changed), accept its hash and picture, then set `from`.

## The Rust port

`targets/mac/` draws the same stories natively (a GPUI player on this Mac). `cd targets/mac && cargo test` runs
`winqpen.js` beside it over every gallery story and fails when the two draw differently or claim different versions.
A change to the renderer or the strategies is ported there in the same change. See [targets/mac/README.md](../targets/mac/README.md).

## Before you send a change

- `npm test` passes, and `npm run test:visual` if you touched drawing, the player or a page; `cargo test` in
  `targets/mac/` if you touched `winqpen.js`.
- You looked at it: open the gallery and the stories you changed. Numbers cannot judge how a story looks.
- Anything that changes the cost of a frame was tried on old hardware, or says that it was not.
