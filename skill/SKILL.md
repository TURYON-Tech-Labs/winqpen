---
name: winqpen
description: Turn a tech concept into a WINQPen story, a hand-drawn diagram that draws itself in time with a voice, and open it in the local player. Use when the user types /winqpen <concept>, or asks to "explain X as a winqpen story", "draw X with the pen", or "make a WINQPen story about X".
---

# /winqpen <concept>

The library is `~/work/tooling/winqpen` (or `$WINQPEN_DIR`). This skill lives in that repo, so it always matches the
beat format of the version there. Before writing, read the README section **"A story as beats"** in that folder:
the forms, their fields and the symbols are listed there, and they change with the library.
For a worked example, open one of the six `how it works` samples in `stories/` (`why-caches-are-fast.json`).

## 1. Facts first

Write only what you can stand behind. Check numbers, dates and names you are not sure of (search when needed).
A rough number is said as "about" and shown as `~`. If the concept is ambiguous, pick the reading a working engineer
would mean and say which in the report; ask only if the two readings would make different stories.

## 2. Plan the story

One idea, 4 to 6 beats, one screen. Each beat is one spoken sentence and the picture of it.
For each sentence ask what question it answers, and pick the form from the README table by that question:

- a number → `quantity` with real values; a transformation → `change`; where it breaks → `fail`, with `at` pointing
  at the thing an earlier beat drew; a boundary → `territory`; layers → `stack`; many alike → `multiples`;
  known objects → `scene` with symbols; `flow` only when the order is the point.
- Use at least three different forms. Give things `id`s and refer back to them, so the screen builds up instead of
  filling with separate boxes.
- The voice carries the sentence; the pen carries the structure. Labels are four words or fewer. Never draw the
  sentence being said.
- `say`: 12 to 28 words of plain speech, numbers written the way the voice should read them ("one point three",
  "a hundred and fifty milliseconds"); no symbols, no markdown.
- `id`: kebab-case from the concept. `kicker`: `how it works · <topic>`.

If the concept needs a picture no form can draw, use the closest form and name the gap in the report.

## 3. Write, check, play

Write `made/<id>.json` in the library folder (`{ "v": 1, "id", "kicker", "beats" }`), then run there:

```bash
node play.mjs <id>
```

It lays the story out, voices it and opens the player. When it stops, its message names the beat to fix (too tall
for the screen, an `at` that points at nothing, an unknown form): change the story and run it again. Fix its
`warn:` lines too unless there is a reason not to.

- Never edit `winqpen.js` to make a story fit: it is the versioned library.
  Change the story, and report what the library could not do.
- The voice is Kokoro, local and free. `--openai` sends the lines to OpenAI and is billed: only when the user asks.

## 4. Report

The player URL, then one line per beat: its form and what it shows. Then offer the next step: click anything drawn
and say "more on <thing>" for a follow-up story, or name a beat to change (edit the JSON and rerun `play.mjs`;
only changed lines are voiced again).
