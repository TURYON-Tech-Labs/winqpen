# WINQPen

A pen for explanations. A story is a small script of what the pen draws, line by line, in time with a voice.
All of it is one file, `winqpen.js`. **WINQ Renderer** draws the script once into a frozen drawing: every stroke and every word carries
the time it is made. **WINQ Player** draws that at a time t on WebGL, so playing, pausing and seeking
are all one number. Boxes and words stay clickable after they are drawn.

An independent TURYON library: its own repo, usable by anyone. WINQPad is its first user
(`curiosity-studio/signals/lab/doodle/app.js`, which reads the library live from `~/work/tooling/winqpen`, or from
`WINQPEN_DIR`). Improvements to the pen are made here, then picked up there.

- Plain JavaScript, one classic script (`<script src="winqpen.js">`), no build step, no dependencies.
- Stands alone: its font, its voice tool and its checks live here. WINQPad uses it; nothing here needs WINQPad.
- Runs on WebGL 1 with no extensions, written for Chromium 69 (2020 Samsung TVs); the renderer also runs in Node.
- Deterministic: the hand wobble is seeded, so the same script draws the same way every time.

Where it is going, and what must stay true on the way: [VISION.md](VISION.md). Read it before changing the pen.

## Try it

```bash
node serve.mjs                  # in this folder, then open http://localhost:8000/demo.html (python's http.server
                                # mislabels .m4a, so Safari plays no voice from it)
node check.mjs                  # the renderer's promises; silent when they hold
node visual.cjs                 # the same stories in headless Chromium: pixels, overflow, clicks, phone (needs Playwright)
# http://localhost:8000/bench.html: every test story on one clock, click one to inspect it (the visual bench)
```

## Test stories

`stories/` holds aired WINQPad stories as test cases, each picked for something different it asks of the pen
(`stories/index.json` says what). `node check.mjs` compiles every one with its real voice timing and fails when one
draws differently from `stories/hashes.json`; a change meant to change the drawing is accepted with
`node check.mjs --update`. Each aired story brings its voice track, `stories/<id>.m4a`, named by the story's `audio`
field. The track and `voice.lines` share one clock (t = 0 is the track's start), so your own voice works too: put
your file in `stories/` and set `audio` to it. If you do, set each line's `start` and `end` to where that line
falls in your recording.

`bench.html` is the visual test bench: every story in a grid on one clock (silent), and one story up close with its
voice, its lines to jump between, what is clickable, and three ink sets. `demo.html?s=<id>` plays one, silently.

```bash
node collect.mjs 2026-11-20/black-hole-bound "why this one"   # add or refresh one from curiosity-studio's doodle stories
```

## Versions

`WINQPen.VERSION` is the library's version, and each release is a git tag `v<VERSION>`; [CHANGELOG.md](CHANGELOG.md)
says what each one changed. A host pins the version it was tested with, so evolving the pen here never changes it
underneath them:

```bash
git -C ~/work/tooling/winqpen worktree add ../winqpen-0.1.0 v0.1.0     # a frozen copy of 0.1.0, next to the repo
WINQPEN_DIR=~/work/tooling/winqpen-0.1.0                               # point the host at it (WINQPad's default)
```

A host can also check at load: `if (WINQPen.VERSION !== '0.1.0') …`. Changing `winqpen.js` means
bumping `VERSION` and adding a CHANGELOG entry; `node check.mjs` fails while it differs from the tag of the version
it claims. To release: commit, then `git tag -a v<VERSION>`. To move a host up: add the new version's worktree and
point it there, after its stories pass on the new one.

## A story as beats

The easy way to write a story: say what each spoken line means, and let WINQ Strategy draw it. One beat per line; its
`form` picks how it is drawn, and it takes the next free region of the screen, left to right, then down. No pixels.

```json
{ "v": 1, "id": "why-caches-are-fast", "kicker": "how it works · caching",
  "beats": [
    { "say": "Fetching from L1 takes about a nanosecond … across an ocean about a hundred and fifty million.",
      "form": "quantity", "label": "time to fetch one piece of data",
      "items": [{ "label": "L1", "value": 1, "show": "~1 ns" }, { "label": "over an ocean", "value": 150000000, "show": "~150 ms", "hot": true }] } ] }
```

| form | answers | fields |
|---|---|---|
| `flow` | how does it get from A to B | `steps` (things), `via` (labels on the arrows) |
| `change` | what changed | `before` / `after`: `{ label, items }` (numbers `{ value, label }` draw as bars on one scale across both sides, words as boxes; the side's `label` is its heading), `op` (the word on the arrow between) |
| `quantity` | how much, how much more | `items: [{ label, value, show, hot }]`, `label`, `scale` (`log` by itself when the spread is over 1000×) |
| `timeline` | when, in what order | `events: [{ at, label, when, hot }]` (spaced by `at`), `unit` |
| `territory` | where the line is, what crosses it | `regions: [{ label, items }]`, `cross: { from, to, label, over }` |
| `compare` | A or B | `left` / `right`: `{ label, steps }`, `join: "stack"` for layers |
| `zoom` | what is inside that part | `whole: { label, parts }`, `focus` (index), `inside: { label, items }` |
| `fail` | where exactly it breaks | `at` (a thing an earlier beat drew: the mark goes on it and takes no region of its own) or `steps` + `broken` (index); `label` (drawn just under the mark, or `side: "above"`) |
| `loop` | what keeps it going | `steps` |
| `stack` | which layer | `layers` (top first), `top` / `bottom` |
| `scene` | what is it, at a glance | `things` (with `sym`), `links: [{ from, to, label }]` |
| `multiples` | which one among many alike | `n`, `odd` (indexes from 0), `oddLabel` (under each odd one), `labels` (one inside each copy), `shape` (a symbol), `label` (under the row), `id` |
| `note` | a few words, when nothing else fits | `text` |

A **thing** (flow `steps`, `items`, scene `things`, stack `layers`) is a word or `{ id, label, sym, hot }`; `sym` draws a known shape instead of a box: `db` `page` `person`
`server` `cloud` `lock` `chip` `meter` `phone` `laptop` `key` `packet`. Things are named by `id` (or their label) so a
later beat can point at them (`fail.at`, `cross`, `links`); `multiples` names its copies `<id>1`, `<id>2`… counting from 1,
so `odd: [3]` is `<id>4`.
**`on`** puts a part on its words: `{ "label": "nice 5", "value": 335, "on": "nice five" }` is drawn when the voice
reaches "nice five". Any part takes it (a thing, an item, an event, a step, a layer, a region, a link, a crossing),
and so does a `fail` (its mark) or a whole beat. The part is finished just as those words are heard. The words must be in the
beat's `say`; `voice.mjs` measures when they are spoken (until a story is voiced, the time is guessed from where they
sit in the sentence). Use it when one sentence names several things; parts without `on` are drawn in order.

Any beat takes `size` (`full`, `half`, `third`, `twothirds`), `h` (its height in pixels) and `hold` (seconds the pen
rests after drawing it, on purpose: the voice sets the story's length, a hold only says the rest is meant; a beat that uses `on` rests after its last part anyway, and ignores it). Most forms
are `full` by default (`quantity`, `loop`, `stack` and a standalone `fail` are `half`), and the screen is about 680 px
tall, so a story of five or six beats needs some of them to share a row. A story that does not fit one screen is refused, naming the beat that overflowed.

Voice it, then play it:

```bash
node voice.mjs why-caches-are-fast            # Kokoro, local and free (tools/tts_kokoro.py; model in ~/.cache/winqpen/kokoro)
node voice.mjs why-caches-are-fast --openai   # gpt-4o-mini-tts "fable", OPENAI_API_KEY, billed
# http://localhost:8000/demo.html?s=why-caches-are-fast   the player, with its voice
```

The six `how it works` samples in `stories/` use every form between them.

### Your own stories: `/winqpen <concept>`

`skill/` is a Claude Code skill that writes a beat story from a concept, voices it and opens it in the player. It
lives here, so it always matches this version's beat format; link it in once:

```bash
ln -s ~/work/tooling/winqpen/skill ~/.claude/skills/winqpen
```

Its stories go in `made/` (not committed). By hand, the same last step is one command:

```bash
node play.mjs <id>     # made/<id>.json: lays it out (stops naming the beat to fix), warns where it reads as words,
                       # voices it if its lines changed, serves this folder, saves the finished frame as
                       # made/<id>.png (headless Chrome) and opens demo.html?s=<id>&dir=made
```

## A story as pen commands

Underneath, every story is this: a function of `pen`, or the strict form: JSON, a list of these ten commands and
nothing else. Beats are laid out into exactly these.

| command | what it draws |
|---|---|
| `say()` | starts the next spoken line: what follows is drawn while it is said |
| `at(f)` | what follows is drawn from this point of the spoken line on, `f` from 0 to 1; the drawing before it is fitted to the line up to here |
| `line(points, o)` | a hand-drawn polyline, `[[x, y], …]` |
| `curve(a, c, b, o)` | a quadratic curve from `a` to `b`, pulled toward `c` |
| `box(x, y, w, h, o)` | a box; clickable by the (at most three) words drawn inside it |
| `arrow(a, b, o)` | a bowed arrow, `o.bow` for how much |
| `marker(x1, y, x2, h, o)` | a highlighter stroke |
| `text(x, y, s, o)` | words in the hand font, wiped in left to right, `o.size` |
| `pause(s)` | the pen rests `s` seconds |
| `pace(v)` | pen speed, pixels a second (820 by default) |

Draw the idea, don't write the sentence: real numbers, the thing changing, the failure marked where it happens. A label
is a few words (the bench flags ones over four), and fits its box (`overflow` lists the ones that don't). A line whose
drawing ends long before its sentence leaves the pen resting (the bench shows `pen rests N s`): end it with a
`pause` on purpose, or draw more.

`o.c` names an ink slot: `ink`, `dim`, `meta`, `hot`, `cool`, `hi` (the marker), `rule`. The host gives each slot its
colour, so one script is drawn in any style. Coordinates are pixels on a 1340 x 806 field; a progress rule runs along
y = 782.

```json
{ "v": 1, "id": "hello", "voice": { "lines": [{ "start": 0.3, "end": 4.2 }] },
  "cmds": [["say"], ["box", 90, 120, 300, 150], ["text", 140, 210, "script", { "size": 44 }]] }
```

With a voice, the renderer makes a dry pass first to price each line's drawing, then stretches the real pass so each
line's drawing fits its own sentence. The number of `say()` must equal the number of voiced lines.

## Using it

```js
const player = WINQPen.player(gl, { w: 1920, h: 1080 });      // gl: WebGL 1, blending on
player.setInks([[r, g, b], …7]);                               // WINQPen.INKS order
const page = WINQPen.newPage(2048, 2048);                      // the text atlas
const story = player.load(WINQPen.compile(script, { page, voice, style: { width: 1, jitter: 1 }, font: (f) => f }));
player.uploadPage(page);                                        // once the page is full or the stories are compiled
player.draw(story, t, x, y, scale, pen);                        // every frame; pen: 'calm' (default: glides), 'jump', 'always', 'never'
WINQPen.hitAt(story, x, y, t);                                  // the word or box under a point, once drawn
```

`compile` throws `the story atlas is full` when a page has no room: upload it, start a new page, compile again.
The host owns the clock and the voice: play the audio, read its time, pass it in as t.

## Not yet

- Coordinates are pixels on a fixed field, not a relative grid.
- Stories written as JavaScript (WINQPad's) are trusted code; only the JSON form is safe to load from anyone.
- No licence chosen yet; not published.
