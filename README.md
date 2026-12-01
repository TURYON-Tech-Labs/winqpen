# WINQPen

**A pen for explanations.** A story is a few kilobytes of JSON that says what each spoken line means. WINQPen draws
it by hand, in time with a voice. Everything it draws stays clickable.

[![WINQPen explaining how WINQPen works, drawing itself line by line](gallery/winqpen-architecture.gif)](https://turyon-tech-labs.github.io/winqpen/player.html?s=winqpen-architecture)

<sub>WINQPen explaining itself, drawn by WINQPen (silent, 3× speed). **[Watch it with its voice ▶](https://turyon-tech-labs.github.io/winqpen/player.html?s=winqpen-architecture)**</sub>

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

## Install

WINQPen comes two ways. Take the one you need.

### The library: a player for your own page

`winqpen.js` is one file with no dependencies. Load it from the CDN:

```html
<script src="https://cdn.jsdelivr.net/gh/TURYON-Tech-Labs/winqpen@v0.13.5/winqpen.js"></script>
```

Then play a story with one call (see [Use it in your own page](#use-it-in-your-own-page)).

### The skill: let your coding agent make stories

```bash
git clone https://github.com/TURYON-Tech-Labs/winqpen && cd winqpen
npm run setup               # checks what you have, links the skill into Claude Code and Codex
npm run setup -- --voice    # optional: downloads the local voice model (~350 MB)
npm start                   # the gallery and your stories, at http://localhost:8000
```

Then ask: `/winqpen how TCP survives packet loss` in Claude Code, or `$winqpen …` in Codex.

Or install just the skill with [`npx skills add TURYON-Tech-Labs/winqpen`](https://github.com/vercel-labs/skills). On
first use it sets up the rest in `~/.winqpen`.

## Try it now

Open **[turyon-tech-labs.github.io/winqpen](https://turyon-tech-labs.github.io/winqpen/)**. Nothing to install.

- Press play on any story. The drawing follows the voice.
- Click anything drawn to see what it means.
- See it [the way a TV shows it](https://turyon-tech-labs.github.io/winqpen/player.html?s=how-dns-finds-a-website&tv).

## Ways to use it

| You want to | Ask your agent |
|---|---|
| understand a concept | `/winqpen how DNS finds a website` |
| understand some code | `/winqpen explain src/cache.ts` |
| see how a project fits together | `/winqpen how this repo is built` |
| understand a change | `/winqpen what this pull request changes` |
| see why something broke | `/winqpen why this error happens` |
| read a long document | `/winqpen explain docs/ARCHITECTURE.md` |
| catch up on news | `/winqpen what this article says: <link>` |

The agent reads what you point it at, checks its facts, writes the story, voices it and looks at its own drawing.

While a story plays:

- **Go deeper.** Pause, click any drawn thing, and ask. The answer is drawn beside it. Click inside the answer to go
  deeper again.
- **Watch on a TV.** Steer it from your phone (below).
- **Embed it.** Put a story in your own page with one call (below).

Examples to watch: [how a web page loads](https://turyon-tech-labs.github.io/winqpen/player.html?s=how-a-web-page-loads),
[a security fix in uBlock Origin](https://turyon-tech-labs.github.io/winqpen/player.html?s=ublocks-element-picker),
[two bugs a proof found in firmware](https://turyon-tech-labs.github.io/winqpen/player.html?s=griottes-two-bugs).

## On a TV, steered from your phone

1. On your computer, run `npm start -- --lan`. It prints two links.
2. Open the **screen** link on the TV's browser (or a tablet, or a laptop plugged into the TV).
3. Open the **remote** link on your phone.

From the phone you can play, pause and skip, pick a thing on screen to have it drawn, or type any topic for a new
story. A Samsung TV can also run it as an app: [targets/tizen](targets/tizen/README.md). If your phone can't reach
your computer, use [Tailscale](targets/README.md).

## How it works

The picture at the top is WINQPen explaining itself ([its story](gallery/winqpen-architecture.json)). It draws four parts, in this order:

| Part | What it shows |
|---|---|
| **1. The big picture** | A story and a voice track go into `winqpen.js`, which draws on a canvas. Inside, three parts run in order: strategies (13 forms) lay out each line, the renderer draws, the player plays. |
| **2. Drawing** | Pen commands are drawn once and frozen, each stroke stamped with its time. Every frame is one draw at the voice's current time. The same story always draws the same picture. |
| **3. Where it plays** | A laptop, a TV, or your own app. Your phone steers the TV through a small local server. A Rust port draws the same picture natively. |
| **4. Going deeper** | Click a thing, a question goes to an agent as a file, and the answer is drawn on a fresh board. |

The tests check this story against the code in every version, so the picture stays true.

## How the player talks to an agent

The player never calls an AI itself.

1. You pick a thing. The question is saved as a small JSON file.
2. An agent answers with another file.
3. The player draws the answer.

The local server passes the files along. [ASK.md](ASK.md) is the whole contract, so any agent that can read and write
files can take part. In Claude Code or Codex, run `/loop /winqpen answer` to keep answering.

**Next:** the same conversation over standard **MCP** and an **OpenAPI** description, so any AI tool or app can
plug in. See the [backlog](docs/BACKLOG.md#soon-a-standard-agent-interface-mcp-and-openapi).

## Use it in your own page

Save this as an `.html` file and open it. It loads everything from the CDN:

```html
<style>@font-face { font-family: Kalam; src: url(https://cdn.jsdelivr.net/gh/TURYON-Tech-Labs/winqpen@v0.13.5/fonts/Kalam-Bold.ttf); }</style>
<canvas id="c" width="1340" height="806" style="width: 100%"></canvas>
<button id="go">Play</button>
<script src="https://cdn.jsdelivr.net/gh/TURYON-Tech-Labs/winqpen@v0.13.5/winqpen.js"></script>
<script>
  const at = 'https://cdn.jsdelivr.net/gh/TURYON-Tech-Labs/winqpen@v0.13.5/gallery/';
  fetch(at + 'why-caches-are-fast.json').then((r) => r.json()).then((story) =>
    WINQPen.play(document.getElementById('c'), story, { audio: at + 'why-caches-are-fast.m4a', paused: true }))
    .then((show) => { document.getElementById('go').onclick = () => show.play(); });
</script>
```

- **One file, one call.** No build step, no dependencies.
- **The handle** `play` gives back has `play()`, `pause()`, `seek(seconds)`, `line()` (the sentence being said) and
  `at(event)` (what is under a click).
- **Sound needs a click** in most browsers, hence the button.

[`player.html`](player.html) is this call plus the full set of controls.

## A story

A story is a list of **beats**, one per spoken line. Each beat picks a **form**, the kind of picture, by the question
the line answers.

```json
{ "v": 2, "id": "why-caches-are-fast", "kicker": "how it works · caching",
  "beats": [
    { "say": "Fetching from L1 takes about a nanosecond, from RAM about a hundred, and across an ocean about a hundred and fifty million.",
      "form": "quantity", "label": "time to fetch one piece of data",
      "items": [{ "label": "L1", "value": 1, "show": "~1 ns" },
                { "label": "RAM", "value": 100, "show": "~100 ns", "on": "from RAM" },
                { "label": "over an ocean", "value": 150000000, "show": "~150 ms", "hot": true, "on": "across an ocean" }] } ] }
```

- **No coordinates.** WINQPen places every beat on the screen.
- **`on`** lands a part on the words that name it.
- **13 forms,** such as how much (`quantity`), what changed (`change`), where it breaks (`fail`) and how it gets from
  A to B (`flow`).
- **Longer stories** (`"v": 3`) move across several boards, and the camera follows.

Every form and field is in **[FORMAT.md](FORMAT.md)**. To play a story you wrote by hand:
`npm run play -- made/my-story.json`.

## The voice

WINQPen plays any voice track: your own recording, or any text-to-speech you like. The story only needs to say when
each line starts and ends ([FORMAT.md](FORMAT.md), `voice`). With no voice, a story plays silently.

To make a voice track, the included tool (`npm run voice`) uses **Kokoro**, a small open model that runs on your
computer for free. `--openai` uses OpenAI's voice instead (your own account, billed).

The gallery's voice tracks were made with Kokoro (voice `am_michael`), except one: the uBlock Origin story used
OpenAI's `gpt-4o-mini-tts` (voice `fable`).

Thanks to the projects the included voice tool uses. None of them is part of this repository: they are downloaded on
your machine and keep their own licenses.

| Project | By | License | Used for |
|---|---|---|---|
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | hexgrad | Apache 2.0 | the voice model |
| [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | thewh1teagle | MIT | running Kokoro |
| [espeak-ng](https://github.com/espeak-ng/espeak-ng) | eSpeak NG authors | GPL 3.0 | turning words into sounds |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | running the model |
| [FFmpeg](https://ffmpeg.org) | FFmpeg developers | LGPL 2.1+ | joining the lines into one track |
| [uv](https://github.com/astral-sh/uv) | Astral | MIT or Apache 2.0 | running the Python side |

## Security

`winqpen.js` is built so a story from anyone is safe to play in a browser:

- **A story can't run code.** It is only data, and every word is drawn as text, never as HTML.
- **A story can't make your browser call an address of its choosing.** Only the voice your page gives it, and paths
  beside the story, are fetched.
- **Not yet:** an independent security review, and size limits (a huge story can slow a tab).

This holds from version 0.13.5. If you load the library from the CDN, use `@v0.13.5` or later.

Details, and how to report a problem privately: [SECURITY.md](SECURITY.md).

## Requirements

| To | You need |
|---|---|
| watch stories | a browser with WebGL 1 (any modern browser; a 2020 TV's is enough) |
| run it locally | Node.js 22 or newer (no npm packages) |
| make stories with an agent | Claude Code or Codex |
| make voice tracks | `ffmpeg`, `uv` and the Kokoro model (`npm run setup -- --voice`) |
| let the agent see its picture | a Chrome-family browser (Chrome, Chromium, Edge or Brave) |
| the Samsung TV app *(optional)* | Samsung's Tizen tools and a Samsung certificate ([targets/tizen](targets/tizen/README.md)) |
| the native Mac player *(optional)* | Rust ([winqpen-rs](winqpen-rs/README.md)) |

`npm run setup` checks all of these and says how to get what is missing.

## What is in this repository

| Path | What it is |
|---|---|
| `winqpen.js` | the library |
| `index.html`, `player.html`, `remote.html` | the gallery page, the player, the phone remote |
| `gallery/` | 22 stories, each with its JSON and picture, and all but one with a voice track |
| `FORMAT.md`, `ASK.md` | the story format, and how a player and an agent talk |
| `SECURITY.md` | what is safe today, what is not checked yet, and how to report a problem |
| `LICENSE`, `NOTICE` | Apache 2.0, and the credits for the font and the voice tracks |
| `skills/winqpen/` | the agent skill behind `/winqpen` |
| `tools/` | setup, play, voice, the local server, the agent's side of asking, and `gif` (the picture at the top) |
| `targets/` | the player on other screens (the Samsung TV app) |
| `winqpen-rs/` | the Rust port and native Mac player |
| `test/` | `npm test` and the visual checks |
| `docs/` | [vision](docs/VISION.md), [backlog](docs/BACKLOG.md), [changelog](docs/CHANGELOG.md), [contributing](docs/CONTRIBUTING.md) |
| `made/` | your own stories (ignored by git) |

## Versions

- **The library** has a version (`WINQPen.VERSION`, git tag `v0.13.5`). While it is 0.x, a new minor version may
  lay a story out differently. To keep a shared story's look, freeze it: `npm run play -- <story> --freeze`.
- **On the CDN,** each link names a version, and old versions stay available, so a page never changes under you.
  To upgrade, change the version in the link.
- **The story format** has its own number (`"v"` in a story, 3 today). Old stories stay valid.

## License

[Apache License 2.0](LICENSE), © 2026 TURYON Tech Labs. See [NOTICE](NOTICE). The hand font, Kalam, is under the
SIL Open Font License ([fonts/OFL-Kalam.txt](fonts/OFL-Kalam.txt)).
