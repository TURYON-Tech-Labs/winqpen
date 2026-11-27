# WINQPen

A pen for explanations. A story is a small script of what the pen draws, line by line, in time with a voice.
**WINQ Renderer** (`renderer.js`) draws the script once into a frozen drawing: every stroke and every word carries
the time it is made. **WINQ Player** (`player.js`) draws that at a time t on WebGL, so playing, pausing and seeking
are all one number. Boxes and words stay clickable after they are drawn.

An independent TURYON library: its own repo, usable by anyone. WINQPad is its first user
(`curiosity-studio/signals/lab/doodle/app.js`, which reads these files live from `~/work/tooling/winqpen`, or from
`WINQPEN_DIR`). Improvements to the pen are made here, then picked up there.

- Plain JavaScript, two classic scripts, no build step, no dependencies.
- Runs on WebGL 1 with no extensions, written for Chromium 69 (2020 Samsung TVs); the renderer also runs in Node.
- Deterministic: the hand wobble is seeded, so the same script draws the same way every time.

Where it is going, and what must stay true on the way: [VISION.md](VISION.md). Read it before changing the pen.

## Try it

```bash
python3 -m http.server 8000     # in this folder, then open http://localhost:8000/demo.html
node check.mjs                  # the renderer's promises; silent when they hold
```

## A story

A script is a function of `pen`, or the strict form: JSON, a list of these nine commands and nothing else.

| command | what it draws |
|---|---|
| `say()` | starts the next spoken line: what follows is drawn while it is said |
| `line(points, o)` | a hand-drawn polyline, `[[x, y], …]` |
| `curve(a, c, b, o)` | a quadratic curve from `a` to `b`, pulled toward `c` |
| `box(x, y, w, h, o)` | a box; clickable by the (at most three) words drawn inside it |
| `arrow(a, b, o)` | a bowed arrow, `o.bow` for how much |
| `marker(x1, y, x2, h, o)` | a highlighter stroke |
| `text(x, y, s, o)` | words in the hand font, wiped in left to right, `o.size` |
| `pause(s)` | the pen rests `s` seconds |
| `pace(v)` | pen speed, pixels a second (820 by default) |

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
player.draw(story, t, x, y, scale);                             // every frame
WINQPen.hitAt(story, x, y, t);                                  // the word or box under a point, once drawn
```

`compile` throws `the story atlas is full` when a page has no room: upload it, start a new page, compile again.
The host owns the clock and the voice: play the audio, read its time, pass it in as t.

## Not yet

- Coordinates are pixels on a fixed field, not a relative grid.
- Stories written as JavaScript (WINQPad's) are trusted code; only the JSON form is safe to load from anyone.
- No licence chosen yet; not published.
