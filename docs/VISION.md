# WINQPen: the vision

WINQPen draws an explanation while you listen to it.

You hear a sentence, and the picture for that sentence appears, drawn by hand, right as it is said. When the story
ends, everything on the screen is still alive. Tap any part of it and ask what it means.

## Why we built it

Most explanations online are videos. Videos are heavy, and once they are made, they never change. You can't stop one
and ask about the thing in the corner.

A WINQPen story is different. It is a small text file, a few kilobytes, that says what each sentence means. The
library turns it into a drawing. Because it is just text, an AI agent can write a new one in about a minute, and you
can check every line of it.

## Going deeper

A normal video only moves forward. WINQPen can also go deeper.

Pause on anything in the drawing and pick it. An agent writes a short story about that one thing, and it is drawn
right next to what you were watching. Then you can pick something inside that answer, and go deeper again, for as
long as you are curious.

The library itself never talks to an AI. It only draws. How a player and an agent pass questions and answers to each
other is written down in [ASK.md](../ASK.md).

## Promises we keep

1. **The same story always draws the same picture.** Even the shaky lines of the hand are the same every time.
2. **The voice sets the pace.** The drawing waits for the words, never the other way round.
3. **Playing, pausing and jumping are instant.** All the hard work happens once, before the story starts.
4. **A story can't run code.** It is only data, so a story from a stranger is safe to open.
5. **The story says what to draw. The style says how it looks.** Colours and pens can change without touching the
   story.
6. **The library only draws.** The page around it, the buttons, the sound and any AI belong to the app that uses it.
7. **It has to work on old hardware.** If it plays smoothly on a 2020 TV, it will play anywhere.
8. **You should be able to read it from your sofa.** One idea per screen, with words big enough to see from across
   the room.
9. **It stays small.** One core file, nothing to build, nothing else to install. What it draws by name is data in a
   file beside it, so the objects can grow into thousands while the core does not. We add something only when a real story
   needs it.
10. **The author decides what the picture is.** The library gives you tools, not templates.

## What we've learned so far

- **It works on a TV.** On a 2020 Samsung TV it plays smoothly, the voice stays in step, and you can steer it from
  your phone.
- **AI agents are good at it.** In Claude Code or Codex, `/winqpen` makes a new story. When you pick something on
  screen, the answer is drawn in about thirty seconds.
- **Pictures beat words.** A symbol, a number or a before-and-after is understood at a glance. A box with words in it
  is our last resort.

## What comes next

1. **Wikis as stories.** Point it at a wiki or a folder of docs, and explore it by picking what you see.
2. **A standard way to talk to agents.** Today the player and an agent pass small files to each other. Next, the
   same thing over MCP and an OpenAPI description, so any AI tool or app can plug in.
3. **More symbols,** added as real stories ask for them.
4. **Every screen.** The same story should look good on a phone, a tablet and a TV.
5. **Feeds.** A folder of stories at a web address, shared under its author's name.
6. **Export to video,** last of all. The live player is the real product.

The full list is in [BACKLOG.md](BACKLOG.md).

## What it is not

- **It is not a slide tool.** Nothing appears on screen unless it was just said.
- **It is not a video editor.** There is no timeline to drag. The voice is the timeline.
- **There is no AI inside it.** Agents write stories, but the library never calls them.
- **It doesn't belong to one app.** It started inside WINQPad, but WINQPad is just its first user.

## How we check a change

The tests (`npm test`) make sure the library keeps its promises. The old TV tells us if it is still fast. And our own
eyes tell us whether a story looks right and makes sense, because no number can measure that.

## Where it came from

WINQPen started on 6 November 2026 as an experiment inside WINQPad: one screen drawing the morning's tech stories on
a TV, each story with its own voice. On 27 November it moved into its own project. On 1 December 2026 TURYON Tech
Labs published it as open source, under the Apache License 2.0.
