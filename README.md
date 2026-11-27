# WINQPen

A pen for explanations. You give it a story, a few kilobytes of JSON that says what each spoken line means. It draws
the story by hand, in time with a voice, and what it drew stays clickable.

![A finished story: why caches are fast, drawn as a stack, a log-scale bar chart, a before and after, ten requests and a stale answer](gallery/why-caches-are-fast.png)

```
  a story (JSON)   ──►   winqpen.js   ──►   a drawing that plays
  gallery/why-caches-are-fast.json          gallery/why-caches-are-fast.png, at its last moment
```

See them all being drawn:

```bash
npm start          # then open http://localhost:8000
```

## Use it

```html
<canvas id="c" width="1340" height="806"></canvas>
<script src="winqpen.js"></script>
<script>
  fetch('gallery/why-caches-are-fast.json').then((r) => r.json()).then((story) =>
    WINQPen.play(document.getElementById('c'), story, { audio: 'gallery/why-caches-are-fast.m4a' }))
</script>
```

That is the whole library: one file, one call. It needs the hand font on the page
(`@font-face { font-family: Kalam; src: url(fonts/Kalam-Bold.ttf) }`). `play` gives back a handle with `play()`,
`pause()`, `seek(seconds)`, `line()` (the sentence being said) and `at(event)` (what is under a click).
[`player.html`](player.html) is that call and a few buttons.

- No build step, no dependencies, plain JavaScript.
- A story is data. Nothing in it runs, so a stranger's story is safe to play.
- The same story draws the same way every time.
- Runs on WebGL 1, on a 2020 TV's browser.

## A story

A story is a list of **beats**, one per spoken line. Each beat has a **form**: the kind of picture, picked by the
question the line answers.

```json
{ "v": 2, "id": "why-caches-are-fast", "kicker": "how it works · caching",
  "beats": [
    { "say": "Fetching from L1 takes about a nanosecond, from RAM about a hundred, and across an ocean about a hundred and fifty million.",
      "form": "quantity", "label": "time to fetch one piece of data",
      "items": [{ "label": "L1", "value": 1, "show": "~1 ns" },
                { "label": "RAM", "value": 100, "show": "~100 ns", "on": "from RAM" },
                { "label": "over an ocean", "value": 150000000, "show": "~150 ms", "hot": true, "on": "across an ocean" }] } ] }
```

There are no coordinates: the pen places each beat on the screen. `on` puts a part on the words that name it.
A longer story says `"v": 3` and goes on to fresh boards of a larger sheet; the camera follows, and pulls back to
the whole sheet as the story lands ([an example](gallery/how-a-web-page-loads.json)).
Thirteen forms: how much (`quantity`), what changed (`change`), where it breaks (`fail`), how it gets from A to B
(`flow`), when (`timeline`), and eight more.

Every form and field: **[FORMAT.md](FORMAT.md)**.

## Make one

Write a story file and play it:

```bash
npm run play -- made/my-story.json              # checks it, voices it, saves made/my-story.png, opens the player
npm run play -- made/my-story.json --freeze     # also keeps the layout in the file, so it looks the same after updates
```

It stops with the beat to fix when a story cannot be drawn (too tall for the screen, a mistyped field, a name that
points at nothing), and warns where a story reads as words instead of a picture. The voice is Kokoro, local and free
(it needs `uv`, `ffmpeg`, and the model in `~/.cache/winqpen/kokoro`); `--openai` uses OpenAI's and is billed.

Or let an agent write it. `skills/winqpen/` is an agent skill in the common `SKILL.md` format; link it once:

```bash
ln -s "$PWD/skills/winqpen" ~/.claude/skills/winqpen     # Claude Code:  /winqpen how DNS finds a website
ln -s "$PWD/skills/winqpen" ~/.codex/skills/winqpen      # Codex:        $winqpen how DNS finds a website
```

It checks its facts, writes the beats, voices them, looks at its own drawing, fixes it, and opens the player.

## What is here

| | |
|---|---|
| `winqpen.js` | The library. |
| `gallery/` | Nineteen stories: for each, the JSON that goes in, its voice, and the picture that comes out. |
| `index.html` | The gallery page: every story being drawn. |
| `player.html` | One story with its voice and its script: `player.html?s=<id>`, or `?f=<path to a story file>`. |
| `FORMAT.md` | The story format. |
| `made/` | A place for your own stories. Git ignores what you put there. |
| `tools/` | `play` (check, voice and open a story), `voice`, `serve` (a local server Safari is happy with). |
| `test/` | `npm test`, the visual check, and a bench to inspect one story closely. |
| `skills/winqpen/` | The agent skill. |
| `docs/` | `CONTRIBUTING.md`, `CHANGELOG.md`, `VISION.md`, and `BACKLOG.md`: what is next. |
| `fonts/` | Kalam, the hand (SIL Open Font License). |

## Versions

Two numbers, on purpose.

- **The format** (`"v"` in a story, `WINQPen.FORMAT`): 2 today. It moves only when a story can say something an older
  player could not draw. Old stories stay valid.
- **The library** (`WINQPen.VERSION`, a git tag `v<VERSION>`, [the changelog](docs/CHANGELOG.md)). While it is 0.x, a
  minor version may change how a beat story is laid out; freeze a story you share. An app pins the version it was
  tested with.

## Going further

- An app with its own clock, or many stories on one screen, uses `WINQPen.player` and `WINQPen.compile` directly:
  `index.html` draws every story in the gallery with one WebGL context that way.
- [docs/BACKLOG.md](docs/BACKLOG.md) says what is next: stories that grow when you ask.
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) says how to change the library; [docs/VISION.md](docs/VISION.md) says
  what must stay true. WINQPad, the app the pen came out of, is its first user.

## Not yet

- No licence chosen yet, and not published.
- Coordinates are pixels on a fixed field, not a grid that fits the screen.
