# Reflections from Simon Willison: code-driven illustrations

Source: Simon Willison, "Code-driven AI illustrations are more useful than images from dedicated image models",
2026-11-28. Read against WINQPen 0.11.0 on 2026-11-29.

This is a reflection only. Nothing in the library, the format, the skill or the backlog was changed. Each idea
below is a candidate, to be judged the way VISION.md judges any change.

## What the article says, in five lines

1. Text-output models have become good at visual design by writing code (SVG, canvas, HTML, shaders, Blender).
2. A picture made of code stays editable: every element can be changed alone, by a person or by the model.
3. Bitmap image models are flat, glitch in the details and invent their own letter shapes.
4. A model that cannot see its own picture makes mistakes it cannot find ("the text doesn't fit the pill").
5. The bitter lesson: a specialist image model turned out not to be needed. The general model kept improving until
   it could do the job with code.

## Where WINQPen already stands on this

The article is the argument VISION.md made on 2026-10-24: a picture costs a few hundred tokens of script once and
renders free forever, "instead of an image model inventing text each time". On most of the article's points
WINQPen is already past it:

| the article | WINQPen today |
|---|---|
| code-driven beats bitmap | a story is JSON, drawn by the pen |
| real fonts, not invented letter shapes | Kalam, measured in the browser by `tools/play.mjs` |
| every element is its own object | things have ids, hit tests, `about`, `more`, `sources` |
| research the facts first | the skill's step 1, "Facts first" |
| the model must see its picture | the skill's step 4, "Look at it", plus measured overflow and overlap warnings |

Three things WINQPen has that the article does not reach:

- **Data, not code.** The article's pictures are code that runs. A strict story never runs (rule 5). That is what
  lets a stranger's story play, and no SVG, canvas script or shader has that property.
- **Time.** The article's pictures are stills. A story is drawn in step with a voice (rule 3).
- **Asking.** The article's "editable" means a person opens Inkscape. Here the viewer points at a thing and asks.

So the direction needs no correction. What the article does is point at four soft spots.

## 1. The bitter lesson applies to the thirteen forms (the most important one)

The article's lesson is that hand-built specialism lost to a general model that kept improving. WINQPen has a
hand-built layer of its own: thirteen forms, twelve symbols, and strategies that turn them into pen commands. The
skill says: "If the concept needs a picture no form can draw, use the closest form and name the gap in the report."

In late 2026 the author on the other side of the format can draw a realistic kākāpō in SVG. The forms were a floor
when models drew badly. They are at risk of becoming a ceiling now that models draw well. The backlog's "Richer
pictures" item (real charts, trees, graphs, code, one thing turning into another) is the same gap, and it is
planned as more forms added by hand, one at a time.

The layer below the forms does not have this problem. The eleven pen commands are general, strict and safe, and a
model that can write SVG can write them.

**Candidates.**

- **A free region in a beat story.** A beat whose picture is pen commands, in coordinates relative to the region
  the layout gives it. The layout still places it, the voice still times it, `on` still works, and it still never
  runs. A beat story has no coordinates today, so the only way to draw freely is a fully frozen story, which gives
  up layout for the whole sheet. This lets the model's growing skill through one beat at a time.
- **Symbols as data in the story.** `sym` takes one of twelve names built into `winqpen.js`. A story could carry
  its own symbols: a name and the pen commands that draw it in a unit box. VISION already found that "a scene of
  boxes with words looks very empty" and that people recall a symbol at a glance. The current rule (a part joins
  the library the second time a story needs it) stays for the built-in set. A story-local symbol needs no library
  change at all, which fits rule 9 better than growing the library does.

**What it costs.** Free drawing is where overlaps, small text and sameness come back, and rule 8 (readable from
the sofa) is harder to check. The overlap and overflow measurements in `tools/play.mjs` would have to cover it.

**What stays true.** Rule 10 already says the library gives tools and the picture is the author's judgment. This
is that rule taken at its word.

## 2. The agent sees one frame of a story that lives in time

The article's iteration loop was three rounds of a human pasting screenshots back, because the model could not see
its output. WINQPen closes that loop for the last frame: `made/<id>.png`, then the skill's five things to look for.

But the product is the drawing in time, and none of that is seen by the agent that wrote it:

- a part drawn before the words that name it, or long after;
- a board the camera leaves half empty (already noted in the backlog);
- what a viewer sees on a board mid-story, before the landing shrinks it;
- on a format 3 story, the landing frame shows words at half size, so the one frame the agent checks is the least
  legible one.

Rule 2 makes the fix cheap: a still is a draw at t.

**Candidate.** `tools/play.mjs` saves a contact sheet as well: one still at the end of each beat, and one per
board at full size. The skill's step 4 looks at that instead of the single frame. No library change.

Two of the backlog's "Found in use" items (a fail mark hiding its word, headings floating away from their column)
are the article's "text doesn't fit the pill" bug. Both were found by a person watching. Both are geometry the
layout already knows, so both can become measured warnings rather than things to notice by eye.

## 3. Editable is a stronger promise than askable

The article's central claim is that code-driven pictures win because each element can be taken hold of and
changed. WINQPen lets the viewer ask about a thing. It does not let the viewer correct one. A wrong label, a stale
number or a missing step can only be fixed by editing JSON by hand or by asking the agent in a terminal.

ASK.md already carries questions out and patches in (fill `about`, append an answer board). A correction is the
same trip with a different verb.

**Candidate.** A second kind of ask: "this is wrong" or "change this", addressed to a thing the same way a
question is. The agent's reply is a patch to the beat that drew it, the story is laid out again, and only the
changed line is voiced again (`tools/voice.mjs` already caches by line). The record keeps the correction, so rule
1 holds: the corrected story is a new story that draws the same way every time.

**Also worth a note.** Export is last in VISION on purpose, and that should stay. But a still as SVG is a
different thing from a video: pen commands are lines, curves, boxes and text, which is what SVG is made of. It
would put a story's final frame into Inkscape, Illustrator and a slide deck, the editing world the article
describes, at very low cost. Worth knowing it is cheap. Not worth doing before the wiki work.

## 4. "I've checked and they are all correct" is the whole test of a factual picture

The poster's numbers came from search, and what made the poster usable was that Simon could check each one. The
skill says facts first, and things can carry `sources`. Nothing yet requires a drawn number to have one, and
"Trust" sits in the backlog's "Then" list, behind wikis.

Code-driven pictures make a claim look more exact than a bitmap does: a bar drawn to scale with "1.3 ms" beside
it reads as measured. The more convincing the drawing, the more a wrong number costs.

**Candidate.** A lint warning, not an error: a thing with a `value`, or a `timeline` event with a date, and no
`sources`. It is a few lines in `lint`, it changes no drawing, and it starts the Trust item without waiting for
the rest of it. Wikis as stories will need it anyway ("Reference" links become sources).

## 5. The honest test: does the grammar still beat free-form code?

The article implies a competitor WINQPen has not measured itself against. It is not image models. It is the same
agent writing a one-off HTML and canvas animation with a voice track, with no WINQPen at all. A year ago that
would have been a mess. The article says it may not be now.

What WINQPen holds over that, by design: strict safety (rule 5), the same drawing every time (rule 1), a 2020 TV
(rule 7), a few hundred tokens a story, and things that can be asked about. What free-form code holds: any picture
at all.

**Candidate, and it is a measurement, not a feature.** Take three gallery concepts. Have the current model make
each one twice: as a WINQPen story with the skill, and as a single free HTML file with the same voice. Compare
tokens spent, rounds to a clean picture, defects found by eye, and which one a viewer prefers. Run it again with
each new model generation. If free-form wins on the picture, that is the signal to do section 1 sooner. If the
story wins, that is evidence for the README. Either way the bitter lesson is being checked rather than assumed.

## What the article does not change

- **"Not a slide tool."** The article notes the business world runs on PowerPoint and that decks are where the
  money looked. That is a reason for a slide exporter to exist one day (VISION step 8). It is not a reason to
  become a slide tool: the live, spoken, askable drawing is the thing nobody else in the article has.
- **No AI inside.** Every tool in the article is a model wrapped in a product. The library staying out of that
  (rule 6, and "No AI inside") is why any agent in any harness can drive it.
- **Photoreal.** The article leaves photorealistic images to image models. So does WINQPen.

A small signal from the article's update: Ideogram 4.0 takes layout as structured JSON. Image models are moving
toward pictures described as data too. If that holds, an image model could one day be one more renderer of beats
(VISION step 7), for the cases where a photo is the right picture.

## In order of what it would pay

1. The contact sheet (section 2): a tool change only, and every story the skill makes gets better checked.
2. The sources warning (section 4): a few lines, and the wiki work needs it.
3. The measurement (section 5): costs an afternoon, and decides how urgent the next item is.
4. Story-local symbols, then a free region (section 1): the real answer to the bitter lesson, and a format change,
   so it goes through FORMAT.md, the Rust port and the TV.
5. Corrections through ASK (section 3): after wikis, when there are enough stories that wrong ones are common.

None of these displaces "wikis as stories" as the next backlog item.
