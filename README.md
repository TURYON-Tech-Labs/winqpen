# WINQPen

A pen for explanations. You give it a story, a few kilobytes of JSON that says what each spoken line means. It draws
the story by hand, in time with a voice, and what it drew stays clickable.

> Hi. This is a fast JavaScript player that draws a story from compatible JSON. The interesting part is that each
> laid-out item is clickable: wherever the story is frozen, an item opens up another drawable story, or an interactive
> storyboard, on the same canvas.
>
> I first wanted to check whether I could generate movie-like HTML files and play them on a Samsung TV through Tizen
> devtools, at no less than 30 fps and targeting 60 fps. I experimented with a couple of formats, arrived at this
> player, and soon found it is good even for reading news and exploring topics on the computer. I have enhanced it
> from there.
>
> I now use it every day: to generate tech stories I want to understand, and to read the day's developer and tech
> news, drawn, with my take on it.
>
> — Prabhanjana Kumar, the author

![A finished story: why caches are fast, drawn as a stack, a log-scale bar chart, a before and after, ten requests and a stale answer](gallery/why-caches-are-fast.png)

```
  a story (JSON)   ──►   winqpen.js   ──►   a drawing that plays
  gallery/why-caches-are-fast.json          gallery/why-caches-are-fast.png, at its last moment
```

## Ways to use it

In Claude Code type `/winqpen` and say what you want explained; in Codex it is `$winqpen`. The agent reads what you
point it at, checks its facts, and makes a story you can watch and click through.

| You want to | Say |
|---|---|
| understand a concept | `/winqpen how DNS finds a website` |
| understand some code | `/winqpen explain src/cache.ts` |
| see how a whole project fits together | `/winqpen how this repo is built` |
| understand a change | `/winqpen what this pull request changes` |
| see why something broke | `/winqpen why this error happens` (paste the error or point at the log) |
| turn a long document into a picture | `/winqpen explain docs/ARCHITECTURE.md` |
| catch up on news | `/winqpen what this article says: <link>` |

And while any story plays:

- **Go deeper.** Pause, click anything drawn, and ask. An agent running `/loop /winqpen answer` draws the answer on the
  same sheet, and you can keep going deeper.
- **Watch it on a TV.** Steer it from your phone: play, pause, pick a thing to have it drawn, or type a new topic.
- **Put it in your own page.** One file and one call: `WINQPen.play(canvas, story)` (see "Use it" below).

The gallery has examples: a concept ([how a web page loads](https://turyon-tech-labs.github.io/winqpen/player.html?s=how-a-web-page-loads)), a project's
architecture ([WINQPen itself](https://turyon-tech-labs.github.io/winqpen/player.html?s=winqpen-architecture)), a security fix in an open-source tool
([uBlock Origin's element picker](https://turyon-tech-labs.github.io/winqpen/player.html?s=ublocks-element-picker)), and two bugs a proof found in real firmware
code ([Griotte](https://turyon-tech-labs.github.io/winqpen/player.html?s=griottes-two-bugs)). Each link plays it.

## Try it

Three ways, from no install to the whole loop:

**1. In your browser, nothing to install.** Open **https://turyon-tech-labs.github.io/winqpen/**: every story in the
gallery draws itself, with its voice. Press play on one, click any drawn thing to see what it means, and try
[the TV layout](https://turyon-tech-labs.github.io/winqpen/player.html?s=how-dns-finds-a-website&tv).

**2. In your coding agent: `/winqpen <anything>`.** Clone, set up, ask:

```bash
git clone https://github.com/turyon-tech-labs/winqpen && cd winqpen
npm run setup                  # checks what is missing, links the skill into Claude Code and Codex
npm run setup -- --voice       # once: downloads the local voice model (~350 MB)
npm start                      # the gallery and your stories, at http://localhost:8000
```

Then, in Claude Code, `/winqpen how TCP survives packet loss`, or in Codex, `$winqpen how TCP survives packet loss`.
The agent checks its facts, writes the beats, voices them, looks at its own drawing, fixes it and opens the player.
While a story plays, pause and click a thing: an agent running `/loop /winqpen answer` draws the answer on the same
sheet, and the story plays on.

**3. On a TV, steered from your phone.** On the same Wi-Fi:

```bash
npm start -- --lan             # prints two links: the screen and the remote
```

Open the screen link on the TV's browser (or a tablet, or a laptop plugged into the TV) and the remote link on your
phone. The phone plays, pauses and skips, lists the things on screen (tap one to have it drawn), and makes a whole new
story from any topic you type. A Samsung TV can also run it as an app: [targets/tizen](targets/tizen/README.md). If
the phone cannot reach the computer on your Wi-Fi, use Tailscale ([targets/README.md](targets/README.md)).

## WINQPen, drawn by WINQPen

How WINQPen works, explained by WINQPen itself. This is the last moment of a real story,
[gallery/winqpen-architecture.json](gallery/winqpen-architecture.json), when the camera pulls back to the whole
sheet. **[Play it with its voice](https://turyon-tech-labs.github.io/winqpen/player.html?s=winqpen-architecture)**, or press `A` in any player.

![WINQPen's own architecture, drawn by WINQPen: a story file and a voice track go into winqpen.js, which draws on a canvas; inside, beats go through strategies, the renderer and the player; the renderer meshes eleven pen commands once into a frozen drawing; the voice is the clock and each frame is one draw at time t; asking is a loop of click, question file, agent answer and fresh board; JavaScript and the Rust port draw the same picture.](gallery/winqpen-architecture.png)

Reading it from the top left:

- **The whole idea.** A story file and a voice track go into one script, `winqpen.js`, and come out as a drawing on a
  canvas. The voice is the clock. Inside the script, three parts run in order: the strategies (thirteen forms, from
  `flow` to `note`, lay out each beat), the renderer and the player.
- **The renderer** (top right). It draws each of its eleven pen commands once, by hand, and stamps every stroke with
  the second it appears. It runs twice: a dry pass to price each line's drawing, and a real pass to fit it to the
  spoken sentence. So the same story draws the same way every time.
- **The player** (right, below the renderer). The voice gives the time `t`, and each frame is a single draw at `t` from two buffers kept on the
  graphics card.
- **Asking** (bottom left). Click a thing, a question file goes out, an agent answers, and the answer is drawn on a
  fresh board. **Two implementations** (beside it): JavaScript in the browser and a Rust port for a native Mac
  player draw the same picture, and the tests hold them together.

The story is checked against the code with every version (`npm test`), so this picture stays true.

## How the player talks to an agent

The player never calls an AI itself. When you pick something, the question is written as a small JSON file, an agent
answers with another file, and the player draws the answer. The local server (`npm start`) passes them along.
[ASK.md](ASK.md) is the whole contract, so any agent that can read and write files can take part. Today, Claude Code
and Codex do it with the skill: `/loop /winqpen answer`.

**Coming next: standard MCP and OpenAPI interfaces,** so any MCP client (Claude Desktop, Cursor, Codex and others) or
any app can plug in without being taught the loop. See the [backlog](docs/BACKLOG.md#soon-a-standard-agent-interface-mcp-and-openapi).

## What it needs

| To | You need | Notes |
|---|---|---|
| play stories | a browser with WebGL 1 | Chrome, Safari, Firefox, Edge; a 2020 TV's browser is enough. |
| run it locally | Node.js 22 or newer | No npm packages: `npm install` has nothing to do. |
| make stories | an agent: Claude Code or Codex | Or write the JSON yourself ([FORMAT.md](FORMAT.md)). |
| give them a voice | `ffmpeg`, `uv`, the Kokoro model | Local and free (credits and licenses: see "The voice" below). `uv` fetches Python and `kokoro-onnx` itself; `npm run setup -- --voice` downloads the model (~350 MB) into `~/.cache/winqpen/kokoro`. Without them, stories play silently. `--openai` uses OpenAI's voice instead (needs `OPENAI_API_KEY`, billed). |
| see the picture an agent made | a Chrome-family browser | Chrome, Chromium, Edge or Brave (`WINQPEN_BROWSER` picks one). |
| the Samsung TV app | Samsung's Tizen tools, a Samsung certificate, the TV in Developer Mode | Optional: any TV browser works without it. [targets/tizen](targets/tizen/README.md). |
| the native Mac player | Rust | Optional: [winqpen-rs](winqpen-rs/README.md). |

`npm run setup` checks each of these and prints how to get what is missing.

## The voice: what it uses, and credits

WINQPen's voice depends on other people's open work. None of it is part of WINQPen's code or included in this
repository: `npm run setup` (and `uv`) fetch it on your machine, and each part keeps its own license.

| Part | By | License | What it does here |
|---|---|---|---|
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), v1.0 | hexgrad | Apache 2.0 (the model weights) | The voice itself: a small text-to-speech model that runs locally and free. WINQPen uses its voice `am_michael`, at 0.95 speed. |
| [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | thewh1teagle | MIT | Runs Kokoro with ONNX Runtime; the model files `setup --voice` downloads come from its releases. |
| [espeak-ng](https://github.com/espeak-ng/espeak-ng) | the eSpeak NG authors | GPL 3.0 | Turns words into the sounds Kokoro speaks (through `phonemizer-fork` and `espeakng-loader`). |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | Runs the model. |
| [FFmpeg](https://ffmpeg.org) | the FFmpeg developers | LGPL 2.1 or later (some builds GPL) | Joins the spoken lines into one track. |
| [uv](https://github.com/astral-sh/uv) | Astral | MIT or Apache 2.0 | Installs and runs the Python side of the voice. |

**Every voice in WINQPen is AI-generated.** Twenty of the gallery's voice tracks were made with Kokoro (`am_michael`);
one, [uBlock Origin's element picker](gallery/ublocks-element-picker.json), was made with OpenAI's text-to-speech
(`gpt-4o-mini-tts`, voice `fable`), which you can also choose with `--openai` (your own OpenAI account, under
[OpenAI's terms](https://openai.com/policies/), billed). Kokoro's author says it was trained only on permissively
licensed and public-domain audio ([model card](https://huggingface.co/hexgrad/Kokoro-82M)).

Thank you to all of them.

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
(see "What it needs"); `--no-voice` makes a silent story, and `--openai` uses OpenAI's voice and is billed.

Or let an agent write it. `skills/winqpen/` is an agent skill in the common `SKILL.md` format; `npm run setup` links
it into Claude Code (`/winqpen how DNS finds a website`) and Codex (`$winqpen how DNS finds a website`).

It checks its facts, writes the beats, voices them, looks at its own drawing, fixes it, and opens the player.

## What is here

| | |
|---|---|
| `winqpen.js` | The library. |
| `gallery/` | Twenty-one stories: for each, the JSON that goes in, its voice, and the picture that comes out. |
| `index.html` | The gallery page: every story being drawn. |
| `player.html` | One story with its voice and its script: `player.html?s=<id>`, or `?f=<path to a story file>`. |
| `FORMAT.md` | The story format. |
| `made/` | A place for your own stories. Git ignores what you put there. |
| `tools/` | `setup`, `play` (check, voice and open a story), `voice`, `serve` (the local server; `--lan` for a TV and a phone), `asks` (the agent's side of asking). |
| `remote.html` | The phone remote. |
| `targets/` | The player on other screens: a Samsung TV app, and how the TV, the phone and the agent connect. |
| `test/` | `npm test`, the visual check, and a bench to inspect one story closely. |
| `skills/winqpen/` | The agent skill. |
| `winqpen-rs/` | The Rust port and a native Mac player. |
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

## License

Apache License 2.0, © 2026 TURYON Tech Labs ([LICENSE](LICENSE), [NOTICE](NOTICE)). The hand font, Kalam, is under the SIL Open Font License
([fonts/OFL-Kalam.txt](fonts/OFL-Kalam.txt)).

## Not yet

- No licence chosen yet, and not published.
- Coordinates are pixels on a fixed field, not a grid that fits the screen.
