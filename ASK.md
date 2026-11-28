# Asking: the two-way contract

A story can be asked about while it plays. The viewer pauses, points at a drawn thing and asks; an agent answers; the
answer is drawn on the same sheet and spoken, and the story plays on. This file is the whole contract between the
surface (a player) and the agent, so any agent in any harness can drive it. The library knows nothing of agents
(VISION.md, rule 6): the files below are the meeting point.

## 1. The question (surface → agent)

The player sends `POST /ask` to the local server (`npm start`), which files it as `made/asks/<qid>.json`:

```json
{ "qid": "q-mx0dayvq-5h5q", "story": "gallery/how-a-web-page-loads.json", "to": "SYN-ACK",
  "q": "why does the server answer with SYN-ACK?", "at": 17.2, "part": null, "asked": "2026-11-28T12:09:33.000Z" }
```

| field | |
|---|---|
| `qid` | The question's name: `q-` and letters, digits and dashes. Its answer is named after it. |
| `story` | The story file asked about, from the served folder's root. |
| `to` | The drawn thing it is about: its label as drawn (the player finds the thing by it, `WINQPen.thing`). |
| `q` | The question, as typed (500 characters at most). |
| `at` | When it was asked, in seconds of the session (the story with the answers it already has). |
| `part` | `null` when the thing is in the story; the id of an earlier answer when it is in one. |

The server takes nothing else: one JSON body of at most 16 KB, only on 127.0.0.1, only into `made/asks/`.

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
  player draws them on the next free board where the story stands, goes there and comes back (`show.append`; FORMAT.md
  section 7). `audio` is a path from the served folder's root.

Until the answer exists, the server answers its address with `204 No Content`, and the player asks again every second
and a half, for up to fifteen minutes.

## 3. The agent's loop

```bash
node tools/asks.mjs wait                    # the oldest open question, with every sentence of its story; exits when one comes
node tools/asks.mjs answer <qid> <file>     # file: { "about", "more", "sources", "beats" }: lays out, voices, publishes
node tools/asks.mjs list                    # the questions still open
```

`answer` refuses beats that cannot be drawn (with the beat and the reason) and fields an answer does not take, voices
the beats with Kokoro (`--no-voice` skips it; `--openai` is billed), and writes the answer file. The `winqpen` skill
(`skills/winqpen/SKILL.md`) runs this loop.

## 4. What stays true

- **Answers are data.** The surface draws beats and shows text; nothing an agent sends runs.
- **The record replays.** "Save session" keeps the story with its answers (`asks`) and what things learned; played
  again, it draws the same way.
- **Without a server, nothing breaks.** A story on a static host plays and its cards open; the card says asking needs
  the local server.
