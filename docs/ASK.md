# Asking: the two-way contract

A story can be asked about while it plays. The viewer pauses, points at a drawn thing and asks; an agent answers; the
answer is drawn on the same sheet and spoken, and the story plays on. This file is the whole contract between the
surface (a player) and the agent, so any agent in any harness can drive it. The library knows nothing of agents
(VISION.md, promise 6): the files below are the meeting point.

## 1. The question (surface → agent)

The player sends `POST /ask` to the local server (`npm start`), which files it as `made/asks/<qid>.json`:

```json
{ "qid": "q-mx0dayvq-5h5q", "story": "gallery/how-a-web-page-loads.json", "to": "SYN-ACK",
  "q": "why does the server answer with SYN-ACK?", "at": 17.2, "part": null, "asked": "2026-11-28T12:09:33.000Z" }
```

| field | |
|---|---|
| `qid` | The question's name: `q-` (a viewer's) or `w-` (asked ahead, section 3), then letters, digits and dashes. Its answer is named after it. |
| `story` | The story file asked about, from the served folder's root. |
| `to` | The drawn thing it is about: its `id`, or its label as drawn when it has none (`WINQPen.thing` finds it by either). |
| `q` | The question, as typed (500 characters at most). |
| `at` | When it was asked, in seconds of the session (the story with the answers it already has). |
| `part` | `null` when the thing is in the story; the id of an earlier answer when it is in one. |

The server takes nothing else: small JSON bodies, only on 127.0.0.1, only into `made/` (`/ask` and `/want` into
`made/asks/`, `/log` into `made/logs/`). With `npm start -- --lan` it also takes a TV and a phone on the same network.
Each request needs the token from `made/lan-token`. From the network only stories, answers, what things know, these
calls and the TV's channel are served (`POST /tv/state` and `GET /tv/state`, `POST /tv/cmd` and `GET /tv/cmd`; see
`targets/README.md`). The channel is kept in memory, never in `made/`.

## 2. The answer (agent → surface)

The agent writes `made/asks/<qid>.answer.json`, whole (write it beside and rename it, so the player never reads half):

```json
{ "qid": "q-…", "to": "SYN-ACK", "q": "…",
  "about": "The server's reply in TCP's handshake: …", "more": "how-tcp-survives-loss", "sources": ["https://…"],
  "story": { "id": "q-…", "beats": [ … ], "voice": { "lines": [ … ] }, "audio": "made/answers/q-….m4a" } }
```

An answer is one or both of:

- **What the thing knows**: `about`, `more`, `sources`, as FORMAT.md section 4 has them for a thing. The player
  attaches them to every thing of that name (`show.know`); nothing drawn changes, and its card shows them.
- **More of the story**: `story`, two or three beats (FORMAT.md section 4) that fit one board, with their voice. The
  player draws them on a board beside what they answer (the tree), linked to the thing by a numbered line, goes there
  and comes back (`show.append`; FORMAT.md section 7). `audio` is a path from the served folder's root. A thing of the
  beats that the story already draws is pointed back to (`is`) by `tools/asks.mjs`, so it is not drawn as if new.

Until the answer exists, the server answers its address with `204 No Content`, and the player asks again every second
and a half, for up to an hour. An agent waiting for questions writes `made/asks/listening.json` (`{ "at" }`) every
second; when it is more than 90 seconds old, the card tells the viewer that no agent is answering, and how to start one.

## 3. Asking ahead, and in depth

A viewer should not have to wait. When a story opens, the player sends `POST /want` with every thing it names that
knows nothing yet (`WINQPen.things`); the server files one background question for each, `made/asks/w-<hash>.json`,
named by the story and the thing so it is filed once however often the story is opened:

```json
{ "qid": "w-513b8dc3b3bc", "kind": "explain", "story": "gallery/how-dns-finds-a-website.json", "to": "resolver",
  "q": "What is \"resolver\" here?", "depth": 1, "asked": "…" }
```

An agent answers these like any question, after the viewers' own. Every answer is also kept with its story, in
`made/knows/<story id>.json`, keyed by the thing's id (its label when it has none), however the question named it:

```json
{ "story": "gallery/how-dns-finds-a-website.json",
  "things": { "resolver": { "about": "…", "sources": ["…"], "deeper": { "id": "w-…", "beats": […], "voice": {…}, "audio": "made/answers/w-….m4a" }, "by": "w-…", "at": "…" } } }
```

The player reads the store as the story opens and every few seconds while it plays: a card fills in while the viewer
watches, and opens at once on the next visit. `deeper` is the thing's picture: the card offers "Show me, drawn", which
draws it at once as more of the story. A thing with no picture yet offers "Draw it for me", which asks for one as a
viewer's question (answered first, with beats) and draws it when it comes.

**Depth.** A story is a player in two directions: along its time, and down into any thing it names. When an answer
asked ahead has beats, the things those beats name with an `id` (the author's mark: worth a card of its own) are
asked about in turn, one level deeper, except what is already asked anywhere under the same first story (the story
above, or a sibling answer). The background stops at depth 2 (`DEEPEST` in `tools/asks.mjs`); a viewer can always
go deeper by clicking a thing in an answer, which asks about its things too.

## 4. The agent's loop

```bash
node tools/asks.mjs wait                    # the next open question (a viewer's first, then asked-ahead, shallowest first); exits when one comes
node tools/asks.mjs answer <qid> <file>     # file: { "about", "more", "sources", "beats" }: lays out, voices, publishes
node tools/asks.mjs list                    # the questions still open
```

`answer` refuses beats that cannot be drawn or fail the lint (with the beat and the reason) and fields an answer does not take, voices
the beats with Kokoro (`--no-voice` skips it; `--openai` is billed), and writes the answer file. The `winqpen` skill
(`skills/winqpen/SKILL.md`) runs this loop. So does `tools/api-answer.mjs`, with a model called over an OpenAI-compatible API (Cerebras by default) and no agent: it
sends a refused answer's reason back to the model and tries again, up to three times.

## 5. What the viewer did

The player sends what happens to `POST /log`, in batches: `open`, `ready` (how long it took), `play`, `pause`,
`seek`, `skip`, `end`, `click` (where, and the thing hit or nothing), `card` (and whether the thing knew anything or had
a picture), `ask`, `draw-asked` ("Draw it for me"), `answered` (how long the answer took), `drawn`, `deeper`, `more`, `learned`, `want`, `save`,
`speed`, `mute`, `captions`, `fullscreen`, `strip` (a key or a button of the strip under the bar, and which), `error`, `lost`, `leave` (how long the viewer stayed and how far they got).
Each line carries the visit (`sid`), the story and the time in it. The server appends them to `made/logs/<day>.jsonl`;
`node tools/report.mjs` turns them into what to fix: stories left early, clicks that hit nothing, things opened that
knew nothing, how long answers took, errors. Logs stay on this machine, in `made/`, which git ignores.

## 6. The connection: an intelligence engine, not a buffer

A video player's connection is its buffer: it streams the next stretch of the same timeline. This player's
connection is an intelligence engine (the agent of section 4): it streams new answers, in depth. So a player says
what its connection lets it do, as a video player shows buffering. `GET /status` answers
`{ "asking": true, "listening": <an engine marked made/asks/listening.json in the last two minutes>, "open": { "questions", "background" } }`:

| state | when | what the viewer can do | shown |
|---|---|---|---|
| **connected** | `listening` | explore freely: ask, draw any thing, go as deep as they like | nothing (or a dot, if chosen) |
| **thinking** | connected, and a viewer's question is open | as connected; the answer is coming | a pulsing dot, as buffering is shown |
| **no engine** | the server answers, `listening` is false | everything kept; questions wait, and are drawn when an engine connects | "No engine · questions wait" |
| **offline** | no `/status` (a static host, no server) | play, and read what is kept with the story; no asking | "Offline · showing what is kept" |

The card follows the state: offline it offers only what is kept; with no engine it says a question will wait. An
engine marks itself as listening only while it loops (`asks.mjs wait` with no timeout, or one of a minute or more)
or answers: a quick look at the queue is not listening. Whether the state shows when connected is the viewer's
choice (`?status=always|issues|never`, remembered).

## 7. A new story (surface → agent → surface)

A viewer can ask for a whole new story by its topic; the phone remote's "New story" does it. `POST /new` with
`{ "topic": "how Wi-Fi works" }` files `made/asks/n-<id>.json`:

```json
{ "qid": "n-mx4m2a1b-k3p9", "kind": "story", "topic": "how Wi-Fi works", "asked": "2026-12-01T11:30:00.000Z" }
```

A viewer is waiting, so `tools/asks.mjs wait` hands it out before the background questions. The agent writes the story
as `/winqpen <concept>` does (`made/<id>.json`, played once with `tools/play.mjs` so it has its voice). Then it runs
`node tools/asks.mjs answer <qid> --story made/<id>.json`, which writes `made/asks/<qid>.answer.json`:
`{ "qid", "topic", "story": "made/<id>.json" }`. The surface that asked plays that story from its start. On the TV,
the phone tells the TV to show it being made (`making`), and then to play it (`story` with `f`).

**Beat by beat.** So the viewer is not kept waiting for the whole story, the agent can publish it one beat at a time:
`node tools/live.mjs beat <id> <beats.json> --for <qid> --title <t> --kicker <k>`, then more beats, then
`node tools/live.mjs done <id>`. Each beat is checked as part of the story so far, voiced and published:
`made/<id>.json` is the story so far, marked `"live": true`, and the request is answered with the first beat, so the
screen starts playing while the rest is written. The server sends each added beat to the screens as Server-Sent
Events: `GET /stream?f=made/<id>.json` gives one event a line of `made/<id>.jsonl` (`{ "id", "v", "title", "kicker" }`,
then `{ "n", "dur", "beat" }` for each beat, then `{ "done": true, "beats" }`), numbered, so a screen that reconnects is
sent only what it missed. The player loads the story so far again where its last line ends and plays on; what was
already drawn does not move, because a story's first beats are laid out the same whatever follows them. A player
that reaches the end before the next beat says so and waits. A finished story is an ordinary `made/<id>.json`.

## 8. What stays true

- **Answers are data.** The surface draws beats and shows text; nothing an agent sends runs.
- **The record replays.** "Save session" keeps the story with its answers (`asks`) and what things learned; played
  again, it draws the same way.
- **Without a server, nothing breaks.** A story on a static host plays and its cards open; the card says asking needs
  the local server.
