# WINQPen: vision

**A pen that draws an explanation while it is being said.** A story is a few kilobytes of data: what the pen draws,
line by line, and the voice it keeps time with. The renderer turns that into one frozen drawing; the player draws it
at any moment. Nothing is a video until someone asks for one.

This file says where WINQPen is going and what must stay true while it gets there, so it can grow on its own, apart
from any app that uses it. The README says how to use it today.

## The insight

A video of an explanation is one rendering of it, frozen and heavy. Shared as a script, the same explanation is
small, always in sync with its voice, checkable line by line, clickable after it is drawn, and drawable in any style
the viewer prefers. The idea is not new in the abstract: asciinema shares terminal sessions as events, Scrimba plays
code lessons as events plus audio, Lottie and Rive ship animation as data plus a player. What is new here: an agent
can write the script on the fly from checked facts, one story at a time, and the person watching can stop, point at
any drawn thing and ask about it.

## What has already been proven (the verdicts this rests on)

These came from using the pen inside WINQPad, its first host, from 2026-11-06 to 2026-11-27.

- **On a 2020 Samsung TV with a remote:** "working wonderfully", "this is right format", and with the voice and the
  drawing both made by AI, "in TV it looks very live". A story drawn live in step with its voice feels alive in a way
  a played video file does not.
- **Speed on old hardware:** plain WebGL 1 on the TV's browser held 48-54 fps at its lowest, far ahead of DOM and
  Lightning.js prototypes of the same screens. That headroom comes from the design: a story is meshed once, and every
  frame after that moves one number.
- **Pictures, not words:** one drawing per spoken line, each part arriving on the phrase that names it, almost no
  text, numbers drawn as quantities. Judged "super and very good" and "very engaging". Printing the sentence being
  spoken makes the viewer read what they already hear.
- **Symbols over boxes:** a scene of boxes with words "looks very empty". People recall a known symbol or a brand's
  real mark at a glance; a box with a word is the last resort.
- **One script, many styles:** six pen styles (ink, chalkboard, blueprint, notebook, whiteboard, pencil) drew the same
  stories unchanged, because a style is data the pen reads, never part of the script.
- **Strict stories:** a story as JSON, nine commands and nothing that runs, played a free demo with no server and no
  agent. That is what makes a stranger's story safe to play.

## Two directions

A video player's buffer brings in the next stretch of a fixed timeline. WINQPen also moves in a second direction:
down into what the story draws. The viewer can select a drawn thing and ask about it. The intelligence engine
supplies the next story in the direction the viewer chose. The player draws and speaks that story on the same
sheet, and the viewer can ask about something in the answer and keep going. Asking aloud is part of that vision.

The story format makes this repeatable. Each beat pairs a spoken line with a drawing, and the things it draws can
be named and selected. The engine returns a story in that same structure, linked to the thing that prompted it.
That gives the player enough information to play the answer, offer its things for further exploration, and replay
the path the viewer took.

The player shows what its connection lets it do (connected, thinking, no engine, offline), much as a video player
shows buffering. With no engine, it still plays and shows what is kept with the story. The engine lives outside
the library (rule 6), and `ASK.md` defines how the player and engine communicate.

## What must stay true

1. **The same script draws the same drawing.** The hand's wobble is seeded. A change that moves a single pixel of an
   existing story is a visible change, and is made on purpose.
2. **The player only moves time.** All the work happens once, at compile. A frame is a draw at t. Play, pause, seek,
   scrub and a still are the same operation.
3. **The voice is the clock.** Each spoken line owns the drawing made while it is said. The drawing stretches to fit
   the sentence, never the other way round.
4. **The script says what, the style says how.** Scripts name ink slots, never colours. Paper, inks, width, wobble
   and font belong to the style.
5. **A stranger's story never runs.** The strict form (JSON, the pen's few commands) is the only thing a feed, a demo or a
   shared link carries. JavaScript stories are for your own machine.
6. **The host owns the room.** The library owns the drawing, its timing and its hit test. The page around it, the
   audio, the keys and the touch belong to the host. Nothing in WINQPen knows about lanes, cards or agents.
7. **Old hardware is the bar.** WebGL 1, no extensions, Chromium 69, a 2020 TV. Any animation at 60 fps; under 30 is
   a failure. A Mac being fast proves nothing.
8. **Readable from the sofa.** Words in a story are legible at ten feet on a TV. A story is complete on one screen,
   with nothing to scroll.
9. **Small and plain.** Three classic scripts, no build step, no dependencies. Something new is added when a real story
   needs it, never in advance.
10. **Creativity stays with the author.** The library gives tools: the pen, styles, symbols, spacing, checks. What a
    story's picture *is* (what becomes what, the one idea that lands) is the author's judgment, human or agent. No
    templates that make every story of a kind look the same.

## Where it goes

Roughly in the order it pays. Each step keeps everything above true, and each is proven on real stories before the
next.

1. **The player stands alone.** A page that plays any strict story plus its voice from an address: play, seek, a
   chapter per spoken line, captions from the voice's lines, and drawn things clickable. A link anyone can open, with
   no app installed. The voice needs compressing for this (raw PCM is about 3 MB a story).
2. **Pen styles move in.** The six styles live in WINQPad today; they belong here, with a way to load your own
   style as data.
3. **A field that fits the screen.** Coordinates are pixels on one fixed field today. A relative grid lets one story
   draw well on a TV, a laptop, a tablet and a phone.
4. **Symbols the pen can draw.** A growing library of drawn objects and icons, so a script says "a database" and the
   pen draws one, in the current style. Generic symbols never resemble a real logo. A part joins the library the
   second time a story needs it, not before.
5. **Semantic beats.** One level above geometry, each beat is what is said and what it means: the objects it names,
   the relations between them, what is emphasised. The pen becomes one renderer of beats, and the same story can also
   play as a diagram, a dark field, a notebook page, audio alone, or a video. Because beats know what they show, a
   question can point at an object, the same object across two stories becomes a link, and a story in another
   language keeps its picture and changes only its words.
6. **Feeds.** A feed is a folder at a web address: cards, strict stories, voices. The player shows it under its
   author's name. Engineers share explanations with engineers, as data, not as uploads.
7. **Open renderers.** A developer publishes a new renderer of beats; once its safety is validated it joins the
   library under their name.
8. **Export.** A video, a still, a page or a slide is one more renderer. It comes last on purpose, because the live
   player is the product.

## What it is not

- Not a slide tool. Nothing appears that was not just said.
- Not a video editor and not an animation suite. There is no timeline to drag; the voice is the timeline.
- No AI inside. Agents write scripts outside the library; the library never calls a model or the network.
- Not tied to one app. WINQPad is the first host, not the owner.

## How a change is judged

- `node check.mjs` holds the renderer's promises.
- `demo.html` plays the sample story with no host.
- In a host (WINQPad first): existing stories compile to the same bytes and draw the same pixels, unless the change
  means them not to.
- On the old TV, against the 60 fps bar, for anything that changes the cost of a frame.
- By eye, for anything about how a story looks or lands. Numbers cannot judge that.

## Open questions

- The licence, and when the repo is published.
- The name of the story format once beats exist.
- How a JavaScript story is sandboxed (a Web Worker) before anyone else installs a host.
- Which compressed audio a 2020 TV decodes fast enough. AAC took 4-6 seconds per story there, which is why the
  voice is raw PCM today.

## Where it came from

The pen began on 2026-11-06 as a lab inside WINQPad: one WebGL canvas drawing the morning's tech stories on a TV, each
story a small script with its own voice. The case for a separate library was made on 2026-10-24: a grammar for
explanations, as Vega-Lite is for charts, so a picture costs a few hundred tokens of script once and renders free
forever, instead of an image model inventing text each time. On 2026-11-27 the pen moved into its own repo, unchanged:
all 68 stories of that day compiled to the same bytes before and after.
