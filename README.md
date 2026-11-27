# WINQPen

A pen for explanations. A story is a few kilobytes of JSON that says what each spoken line means. WINQPen lays it
out, draws it by hand in time with a voice, and what it drew stays clickable.

```bash
npm start          # then open http://localhost:8000 : the gallery, every story being drawn
```

- One file, `winqpen.js`. Plain JavaScript, one `<script>` tag, no build step, no dependencies.
- A story is data. Nothing in it runs, so a stranger's story is safe to play.
- The same story draws the same way every time: the hand's wobble is seeded.
- The voice is the clock. All the work happens once; a frame is "draw at time t", so play, pause and seek are one number.
- Runs on WebGL 1 with no extensions, written for a 2020 TV's browser (Chromium 69).

## A story

```json
{ "v": 2, "id": "why-caches-are-fast", "kicker": "how it works · caching",
  "beats": [
    { "say": "Fetching from L1 takes about a nanosecond, from RAM about a hundred, and across an ocean about a hundred and fifty million.",
      "form": "quantity", "label": "time to fetch one piece of data",
      "items": [{ "label": "L1", "value": 1, "show": "~1 ns" },
                { "label": "RAM", "value": 100, "show": "~100 ns", "on": "from RAM" },
                { "label": "over an ocean", "value": 150000000, "show": "~150 ms", "hot": true, "on": "across an ocean" }] } ] }
```

One beat per spoken line. Its `form` is the kind of picture, picked by the question the line answers: how much
(`quantity`), what changed (`change`), where it breaks (`fail`), how it gets from A to B (`flow`), and nine more.
There are no coordinates: the pen places each beat on the screen. `on` puts a part on the words that name it.

The whole format, every form and field: **[FORMAT.md](FORMAT.md)**.

## Make one

`skills/winqpen/` is an agent skill in the common `SKILL.md` format. Link it into your agent's skills folder once,
then ask for any concept:

```bash
ln -s "$PWD/skills/winqpen" ~/.claude/skills/winqpen     # Claude Code
ln -s "$PWD/skills/winqpen" ~/.codex/skills/winqpen      # Codex
ln -s "$PWD/skills/winqpen" ~/.agents/skills/winqpen     # agents that read the shared folder
```

Then invoke it the way your agent invokes skills: `/winqpen how DNS finds a website` in Claude Code,
`$winqpen how DNS finds a website` in Codex (in a new session), or in plain words anywhere: "make a WINQPen story
about how DNS finds a website".

It checks its facts, writes the beats, voices them, looks at its own drawing, fixes it, and opens the player.

By hand, write `made/<id>.json` and run:

```bash
npm run play -- <id>              # lays it out, voices it, saves the finished frame as made/<id>.png, opens the player
npm run play -- <id> --freeze     # also keeps the layout in the file, so the story looks the same after library updates
```

It stops with the beat to fix when a story cannot be drawn (too tall for the screen, a mistyped field, a name that
points at nothing), and warns where a story reads as words instead of a picture. The voice is Kokoro, local and free
(`uv`, `ffmpeg`, and the model in `~/.cache/winqpen/kokoro`); `--openai` uses OpenAI's and is billed.

## Use it in a page

```html
<script src="winqpen.js"></script>
```

```js
const player = WINQPen.player(gl, { w: 1340, h: 806 });        // gl: WebGL 1, blending on
player.setInks([[r, g, b], …7]);                               // a colour for each ink slot, in WINQPen.INKS order
const page = WINQPen.newPage(2048, 2048);                      // where the words are drawn once
const story = player.load(WINQPen.compile(WINQPen.fromJSON(json), { page, voice: json.voice }));
player.uploadPage(page);
player.draw(story, t, 0, 0, 1, 'calm');                        // every frame; t is your audio's current time
WINQPen.hitAt(story, x, y, t);                                 // the word or box under a point, once drawn
```

You own the clock and the sound: play the audio, read its time, pass it in. `player.html` is this, in about sixty
lines. The last argument of `draw` is when the pen shows: `'calm'` (only on strokes worth following, gliding between
them), `'jump'`, `'always'` or `'never'`. `compile` throws `the story atlas is full` when a page has no room: upload
it, start a new one, compile again.

## What is here

| | |
|---|---|
| `winqpen.js` | The library: the renderer, the strategies (beats to pen commands) and the player. |
| `index.html` | The gallery. |
| `player.html` | One story with its voice and its script: `player.html?s=<id>`. |
| `FORMAT.md` | The story format. |
| `stories/` | Eighteen stories with their voices: the gallery, and the test set. |
| `fonts/` | Kalam, the hand (SIL Open Font License). |
| `tools/` | `serve` (a local server Safari is happy with), `play`, `voice`, `collect`. |
| `test/` | `check.mjs` (`npm test`), `visual.cjs` (pictures in a real browser), `bench.html` (every story on one clock, to inspect). |
| `skills/winqpen/` | The winqpen agent skill (`SKILL.md`): `/winqpen` in Claude Code, `$winqpen` in Codex. |
| `made/` | Your own stories. Not committed. |

## Versions

Two numbers, on purpose.

- **The format** (`"v"` in a story, `WINQPen.FORMAT`): 2 today. It moves only when a story can say something an older
  player could not draw. Old stories stay valid.
- **The library** (`WINQPen.VERSION`, a git tag `v<VERSION>`, [CHANGELOG.md](CHANGELOG.md)). While it is 0.x, a minor
  version may change how a beat story is laid out; freeze a story you share. A host pins the version it was tested
  with: `git worktree add ../winqpen-0.4.0 v0.4.0`, and load the library from there.

## Changing it

[CONTRIBUTING.md](CONTRIBUTING.md) says how; [VISION.md](VISION.md) says what must stay true. WINQPad, the app the
pen came out of, is its first user and is pinned to 0.1.0.

## Not yet

- No licence chosen yet, and not published.
- One screen per story: no acts, no camera.
- Coordinates are pixels on a fixed field, not a grid that fits the screen.
- Stories written as JavaScript functions of `pen` are trusted code; only the JSON form is safe to load from anyone.
