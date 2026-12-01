# WINQPen: vision

**A pen that draws an explanation while it is being said.** A story is a few kilobytes of data: what each spoken
line means. WINQPen draws it by hand in time with the voice, and everything it draws stays clickable.

## Why

A video of an explanation is heavy and frozen. The same explanation as a script is small, in step with its voice,
checkable line by line, and clickable after it is drawn. An agent can write one from checked facts in a minute.
The person watching can stop, point at any drawn thing and ask about it, and the answer is drawn on the same sheet.

## Two directions

A video player only moves forward in time. WINQPen also moves *down*: pick a thing, an agent answers with a short
story about it, and you can pick again inside the answer, as deep as you like. [ASK.md](../ASK.md) is how a player
and an agent talk. The library itself never calls a model.

## What must stay true

1. **Same story, same drawing.** The hand's wobble is seeded. A change that moves one pixel of an existing story is
   made on purpose.
2. **The voice is the clock.** The drawing fits the sentence, never the other way round.
3. **A frame is a draw at time t.** All the work is done once, before playing. Play, pause and seek are one operation.
4. **A story is data.** Nothing in it runs, so a stranger's story is safe to play.
5. **The script says what, the style says how.** Colours, paper and pen belong to the style, not the story.
6. **The host owns the room.** The library draws, times and finds what is under a click. The page, the keys, the
   audio and any agent belong to the app around it.
7. **Old hardware is the bar.** WebGL 1, a 2020 TV's browser. A fast laptop proves nothing.
8. **Readable from the sofa.** One idea per screen, words big enough at ten feet.
9. **Small and plain.** One file, no build step, no dependencies. Something is added when a real story needs it.
10. **The author decides what the picture is.** The library gives tools (forms, symbols, checks), not templates.

## Proven so far

- **On a 2020 Samsung TV:** smooth at the TV's own 50 Hz, the voice in step, steered from a phone.
- **With agents:** Claude Code and Codex write stories with `/winqpen`, and answer a viewer's pick in about thirty
  seconds.
- **Pictures over words:** a symbol, a number or a before-and-after reads at a glance; a box with words is the last
  resort.

## Next

In the order it pays (details in [BACKLOG.md](BACKLOG.md)):

1. **Wikis as stories:** a wiki or a docs folder, explored by picking what is on screen.
2. **More symbols,** as real stories need them.
3. **Any screen:** one story drawn well on a phone, a tablet and a TV.
4. **Feeds:** a folder of stories at a web address, shown under its author's name.
5. **Export** to video or a still, last, because the live player is the product.

## What it is not

- Not slides: nothing appears that was not just said.
- Not a video editor: there is no timeline to drag; the voice is the timeline.
- No AI inside: agents write stories outside the library.
- Not tied to one app: WINQPad, where the pen began, is its first host, not its owner.

## How a change is judged

`npm test` holds the library's promises. The TV holds the speed. Your eyes judge how a story looks and lands;
numbers cannot.

## Where it came from

The pen began on 2026-11-06 as a lab inside WINQPad: one WebGL canvas drawing the morning's tech stories on a TV, each
a small script with its own voice. On 2026-11-27 it moved into its own repo, unchanged, and on 2026-12-01 it was
published under the Apache License 2.0 by TURYON Tech Labs.
