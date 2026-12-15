# The WINQPen story format

Format **3**. This file is the reference: what a story file may contain and what a player does with it.
`winqpen.js` is one player of this format; another one (a video exporter, a native TV player) is checked against the
same files.

A story is one JSON object. Nothing in it runs: a player reads data and draws.

```json
{ "v": 2, "id": "why-caches-are-fast", "kicker": "how it works · caching",
  "beats": [
    { "say": "A cache remembers answers. The first request still pays a hundred milliseconds; the repeats pay one.",
      "form": "change", "op": "remember",
      "before": { "label": "no cache", "items": [{ "value": 100, "label": "100 ms" }, { "value": 100, "label": "100 ms" }] },
      "after": { "label": "with a cache", "on": "the repeats", "items": [{ "value": 100, "label": "100 ms" }, { "value": 1, "label": "1 ms", "hot": true }] } } ] }
```

## 1. The story object

| field | |
|---|---|
| `v` | The format the story needs: `1`, `2` or `3`. Required. |
| `id` | Its name. A player asked for story X refuses a file whose `id` is not X. |
| `beats` | The story as meaning (section 4). Format 2. |
| `cmds` | The story as pen commands (section 3). A story has `beats`, `cmds`, or both (section 6). |
| `kicker` | With `beats`: a small line at the top, such as `how it works · caching`. |
| `voice` | `{ "engine", "lines": [{ "start", "end", "text", "cues" }] }`: each spoken line's start and end in seconds, on the audio's clock (0 is the start of the track). One line per beat, or per `say` command. `cues` (optional) is `{ "<words>": seconds into the line }` for the words named by `on`. |
| `audio` | The voice track's file name, beside the story. |
| `live` | `true` while the story is still being written (`tools/live.mjs`, ASK.md section 7): more beats will follow these. A player may wait for them; one that does not plays what is there. |
| `laidOut` | With frozen `cmds`: the WINQPen version that laid them out. |
| `land` | Format 3: `false` keeps the camera on the last board instead of pulling back to the whole sheet. |
| `asks` | The answers the story grew while it played (section 7). |
| `sources` | Where the story's claims come from: a list of addresses or citations. |
| `objects` | With `beats`: objects of its own, by name, that a thing's `sym` may name (section 4, "Objects"). |
| `from`, `why`, `title` | Notes for people: where the story came from, why it is in a gallery, a title. |
| anything else | Ignored by a player, so an old story stays valid; `WINQPen.lint` warns about it, since it is usually a typo. |

**Checked more strictly than played.** A player draws any story it can. `WINQPen.lint(story)` says what an author or
an agent should fix: a voice that does not match its beats (an error), two different things under one name when one
of them knows something (an error: it cannot be asked about), an answer that is not frozen, a field nothing reads, a
label of more than four words. The tools run it (`tools/play.mjs`, `tools/asks.mjs`) and every gallery story passes it.

A story with no `voice` is still a story: it draws at the hand's own speed, silently.

## 2. Format versions

The format has its own number, apart from the version of any library.

- **1**: `cmds` with the nine commands `pace pause say line curve arrow box marker text`.
- **2**: adds the command `at`, and `beats`.
- **3**: adds the command `view` (the camera), and boards: a beat story that goes on to fresh areas of a larger sheet.

The number moves only when a story can say something an older player could not draw. A player refuses a story whose
`v` is greater than the format it draws, saying so, and refuses a story that uses `beats` or `at` while saying
`"v": 1`. A format 1 story stays valid for ever.

## 3. Pen commands

`cmds` is a list of commands, each `["name", …arguments]`. These eleven and no others.

| command | |
|---|---|
| `["say"]` | The next spoken line begins. What follows is drawn while it is said. |
| `["at", f]` | What follows lands on this point of the current line, `f` from 0 to 1: it is finished just as the voice passes it. |
| `["line", [[x, y], …], o]` | A hand-drawn line through the points. |
| `["curve", a, c, b, o]` | A curve from `a` to `b`, pulled toward `c` (each `[x, y]`). |
| `["box", x, y, w, h, o]` | A box. It is clickable by the words drawn inside it, when there are one to three. |
| `["arrow", a, b, o]` | An arrow from `a` to `b`; `o.bow` is how far it bows (16 if not given). |
| `["marker", x1, y, x2, h, o]` | A highlighter stroke, `h` thick. |
| `["text", x, y, s, o]` | The words `s`, written left to right; `y` is the baseline, `o.size` the size (36). |
| `["view", x, y, w, h]` | From here the screen frames this rectangle of the sheet. The camera glides there (0.7 s of the hand's time) and the pen waits for it. Format 3. |
| `["pause", s]` | The pen rests `s` seconds. |
| `["pace", v]` | Pen speed from here on, pixels a second (820). |

`o` is optional: `{ "c": ink, "w": stroke width }`.

**The field.** Coordinates are pixels on a field 1340 wide and 806 high, origin at the top left. A progress rule runs
along y = 782, so a story keeps above about y = 764.

**The sheet and the camera.** With `view`, the story's coordinates run past one screen: the sheet is as large as the
rectangles the camera frames. A view is fitted inside the screen and centred. A story with no `view` never moves.
The progress rule stays where it is on the screen. A player maps a click back through the camera before asking what
is under it.

**Ink.** `c` names a slot, never a colour: `ink` (the default), `dim`, `meta`, `hot`, `cool`, `hi` (the marker),
`rule`. Whoever shows the story gives each slot its colour, so one story is drawn in any style.

**Time.** The voice is the clock.
- Each `say` starts at its line's `start`. The drawing that follows is priced at the hand's own speed, then stretched
  or squeezed (between 0.4 and 2.6 times) to fill 94% of the line.
- `at` splits a line's drawing into parts. Each part after an `at` is drawn at the hand's own speed, squeezed only if
  it would not fit since the part before, and timed to finish 0.35 s after its point of the line. The part before the
  first `at` is fitted to the time that leaves.
- The number of `say` commands equals the number of `voice.lines`.

**Clicks.** Every drawn word, and every box with one to three words inside it, can be pointed at once it has finished
drawing. A box is finished when its label is.

## 4. Beats

A beat is one spoken line and what it means. Its `form` says what kind of picture it is; the player lays it out and
turns it into pen commands. A beat story has no coordinates.

Every beat takes:

| field | |
|---|---|
| `say` | The sentence spoken. Required. |
| `form` | One of the fifteen forms below. Required. |
| `size` | The width it takes: `full`, `half`, `third`, `twothirds`. |
| `h` | Its height in pixels. |
| `on` | Words of `say`: the whole beat waits for them (section 5). |
| `hold` | Seconds the pen rests after it, on purpose. Ignored when the beat uses `on`. |
| `board` | `true`: this beat starts a fresh board (format 3). |
| `id`, `c` | A name for what it draws (where the form uses one), and an ink for it. |
| `grow` | `true`: everything the beat draws (symbols, words, bars) is scaled up to fill its region's height; a number is the factor. 1 to 3. |
| `heading` | The board's theme, written at the top of the board the beat is on. |
| `count` | A short mark such as `12 / 60`, small, over the beat's top right corner. |
| `tag` | What this one beat is about, such as `Security / breach / HashiCorp`, written above the beat's picture, which moves down to make room. A digest gives each story one, so the second story on a board is named too. |
| `about`, `more`, `sources` | A card for the whole picture (as a thing's, below), opened by clicking the beat's `heading` or its `label`. |

The forms, by the question the line answers:

| form | answers | fields |
|---|---|---|
| `flow` | how does it get from A to B | `steps` (things), `via` (a label for each arrow) |
| `change` | what changed | `before`, `after`: `{ label, items }`; `op` (the word on the arrow between); `unit` (after a bar's value when it has no label). Items with a `value` draw as bars on one scale across both sides; words draw as boxes. |
| `quantity` | how much, how much more | `items` (things with `value`; `show` is the text beside the bar), `label`, `unit`, `scale` (`linear` or `log`; log by itself when the largest is over 1000 times the smallest), `base` (linear: the axis starts there, and says so, so a small difference between large numbers shows) |
| `timeline` | when, in what order | `events` (things with `at`, a number: they are spaced by it; `when` is the text under the tick), `unit` (added after a `when` that is a bare number), `scale` (`log`: spaced by the logarithm of `at`, for minutes against hours) |
| `territory` | where the line is, what crosses it | `regions`: `[{ id, label, items, hot, on }]`; `cross`: `{ from, to, label, over }` (`over` arcs it above what is between) |
| `compare` | A or B | `left`, `right`: `{ label, steps }`; `join`: `"stack"` draws layers, `"table"` rows side by side with no arrows (`rows` names each), otherwise arrows |
| `zoom` | what is inside that part | `whole`: `{ label, parts }`; `focus` (which part, from 0); `inside`: `{ label, items }` |
| `fail` | where exactly it breaks | `at` (the name of a thing an earlier beat drew: the mark goes on it, and the beat takes no region), or `steps` and `broken` (which step, from 0); `label`; `side` (`"above"`, otherwise below) |
| `loop` | what keeps it going | `steps`, `label` (in the middle) |
| `stack` | which layer | `layers` (top first), `top`, `bottom` (a word at each end) |
| `scene` | what is there and what passes between things | `things` with optional `spacing: "auto"` and `links` of the form `[{ from, to, label, hot, on }]`, or `continue` to add to the preceding scene |
| `multiples` | which one among many alike | `n` (1 to 40), `odd` (which ones, from 0), `oddLabel`, `labels` (one for each: inside a box, under a symbol; a label may be a thing, with a card), `shape` (a symbol), `label` (under the row) |
| `graph` | what can happen next: branches, loops | `nodes` (things, in reading order), `edges`: `[{ from, to, label, hot, on }]`. An edge to a node listed earlier goes back and arcs over the top (a retry, a loop). |
| `hero` | what it is, drawn large | `thing` (one thing, best with a `sym`), `callouts` (up to six things with `at`: `[x, y]` on the thing, 0 to 100; each goes on the side of its point, with a line to it) |
| `note` | a few words, when nothing else fits | `text` |

**Things.** Steps, items, events, layers, parts and scene things are all things: a word, or
`{ id, label, sym, hot, on, c, value, show, at, when, about, more, sources, is }`.
- `sym` draws an object instead of a box: `db` `page` `person` `server` `cloud` `lock` `chip` `meter` `phone`
  `laptop` `key` `packet`; (0.12) `agent` `model` `file` `terminal` `repo` `window` `binary`; (0.13) `sandbox`
  `robot` `gpu` `browser` `shield` `check` `certificate` `badge` `coin` `bug` `board` `router` `power` `clock`
  `search` `package` `plug` `editor` `api` `globe` `molecule`; (0.15) `drone` `kernel` `owl` `truck` `book` `ship`
  `bank` `galaxy` `money`; (2026-12-09) `thread` `tool` `code` `chart` `chat` `checklist` `memory` `warning` `cache`
  `loop` `patch` `people` `layers` `network` `image` `camera` `gate` `table` `gear` `link` `mail` `scales` `flask`
  `flag` `map` `attacker` `tv` `bridge` `queue` `switch` `antenna` `wifi` `star` `disk` `diff` `car` `mic` `sound`
  `container` `vm` `filter` `hash` `firewall` `pipe` `folder` `rocket` `house` `gamepad` `building` `eye` `cat`
  `calendar` `hook` `video` `token` `drawer`; or one the story brings (`objects`). A name no object has is drawn as a box with its label, and `lint` says so.
- `hot` draws it in the `hot` ink: the point of the beat.
- `about`, `more` and `sources` are what a thing knows, and are never drawn: `about` is a sentence or two on what it
  means here, `more` the id of a story in the same gallery (or a path to a story file) that goes deeper, `sources` a
  list of where its claims come from (addresses or citations). A player shows them when the thing is clicked. A player
  that does not know them still draws the story the same way.
- `is` names a thing already drawn elsewhere on the sheet (in the story an answer answers): this one is the same
  thing, drawn again for the picture to read. It is drawn in the `dim` ink unless it is `hot`, and a click on it opens
  the card of the one it is.
- A thing is named by its `id`, or by its `label` when it has none. A later beat points at it by that name (`fail.at`,
  `cross.from`, `links.to`). `multiples` names its copies `<id>1`, `<id>2`…, counting from 1, so `odd: [3]` is `<id>4`. `graph` names each edge
  `<from>><to>` (`check>tool`), so a `fail` can mark the loop itself.

### Automatic spacing (WINQPen 0.18)

Put `"spacing": "auto"` on the opening `scene` for a row of named symbols. Give each a
distinct `id` or label and a known `sym`. Use at most one opening link per neighbouring pair.
For boxes or links that skip a neighbour, omit `spacing` to keep the original layout.

The row uses a common name size and smaller arrow labels. The pen reserves space between names
for later return labels, so adding a beat never moves the opening drawing. A long return label
can shrink to fit. If the row cannot fit, shorten labels, increase `h` or use fewer symbols.
The first scene also enlarges the kicker when there is no heading.
Both engines use Kalam Bold character widths for printable ASCII and the en dash. Other
characters get one em each. Check the result with the actual font, especially for other scripts.

### Continue a scene (WINQPen 0.17)

Use a single map when later sentences describe changes to the same objects. Start with a
`scene` and follow it immediately with one or more `scene` beats carrying a nonempty
`continue` list. Each gets its own spoken line and adds ink in place. A different beat or a
new opening scene ends the sequence. Only the opener sets the board, size, growth and headings.

```json
{
  "v": 3, "id": "photo-trip",
  "beats": [
    { "form": "scene", "spacing": "auto", "h": 390, "grow": 2,
      "say": "The phone asks the cache for a photo.",
      "things": [
        { "id": "phone", "label": "Phone", "sym": "phone" },
        { "id": "store", "label": "Cache", "sym": "drawer", "c": "cool" }
      ],
      "links": [{ "from": "phone", "to": "store", "label": "ask" }] },
    { "form": "scene", "say": "The cache already holds a copy.",
      "continue": [{ "focus": ["store"] }, { "at": "store", "sym": "image", "hot": true }] },
    { "form": "scene", "say": "It sends the photo straight back to the phone.",
      "continue": [
        { "focus": ["phone", "store"] },
        { "from": "store", "to": "phone", "label": "hit", "hot": true },
        { "at": "phone", "sym": "image", "hot": true, "on": "the phone" },
        { "focus": [] }
      ] }
  ]
}
```

Actions run in list order. Each may use `on` (section 5). Name each target by its unique
`id` or, if omitted, its label. Use known symbols at least 60 field pixels wide after scaling.

- `{ "at": "store", "sym": "image" }` draws one mark in the centre, 46% of the symbol's width.
  Pick a symbol with a clear centre, such as `phone`, `drawer` or `chip`. Existing strokes remain visible.
  Use `drawer` to show what gets stored. The shelves in `cache` would run through the mark.
- `{ "from": "store", "to": "phone", "label": "hit" }` adds a curved arrow below the original
  connection. Use neighbours with at least 68 pixels between symbols. Each gap holds one such
  arrow and an optional short label. Marks and arrows default to `cool`. Set `hot: true` for emphasis.
- `focus` requires format 3. One name frames the centre in detail, two frame the route
  between them, and an empty list restores the board. The view persists across continuations.
  The next ordinary beat returns to the board automatically. Use an explicit return to end
  the last line on the full board.

The existing pen commands can carry these drawings to an older player. Freeze the story with
`node tools/play.mjs made/photo-trip.json --freeze` before sharing with a version earlier than 0.18 for automatic spacing,
or earlier than 0.17 for continuations alone.

### Space and boards

**The screen.** Each beat that needs a region takes the next free region, left to right, then down, between y = 84 and y = 764. Most
forms are `full` wide by default; `quantity`, `loop`, `stack` and a `fail` with steps are `half`. A story that does
not fit one screen is refused, naming the beat that did not fit and what the beats before it took.

**Boards (format 3).** A story that says `"v": 3` is not held to one screen. Its sheet is made of boards, each one
screen in size, two across and then down. The story starts on the first; when a board is full, or a beat says
`"board": true` (a turn in the story), it goes on to the next and the camera follows. Nothing is erased. As the last
line ends the camera pulls back to the whole sheet, unless the story says `"land": false`. One board holds one idea;
a mark that points back at a thing on an earlier board (`fail.at`) is drawn there, out of view until the story lands.

**Mistakes are refused.** An unknown form, a field that nothing reads, a name that points at nothing, an `on` whose
words are not in `say`: each is refused with the beat's number and what was expected. A player never guesses.

**Objects.** An object is data, drawn by the pen like everything else, in a 100 x 100 box (y down):

```json
"objects": { "gpu": { "d": "M6 30 H94 V76 H6 Z", "o": [[30, 53, 13], [70, 53, 13]], "hot": "M30 53 L30 44" } }
```

- `d`, `dim`, `hot`: SVG path data drawn in the thing's own ink, in `dim` and in `hot`. Commands `M L H V Q C Z`,
  absolute or relative; no arcs. A cubic (`C`) is drawn as one quadratic curve.
- `o`: circles, `[cx, cy, r]` or `[cx, cy, r, "dim" | "hot"]`.
- Drawn in that order: `d`, `o`, `dim`, `hot`. A story's own object wins over the library's of the same name.
- No object may look like a company's mark. Real marks are pictures with owners, not objects (see the backlog's
  "Security levels, and pictures").

The library's objects are in `objects.js`, outside the core: a host loads it after `winqpen.js`, and it hands them to
`WINQPen.addObjects` (which checks a table whole before adding any of it). A player without it still draws the story,
with those names as boxes. `WINQPen.SYMBOLS` lists every name the library knows and `WINQPen.OBJECTS` holds the
library's objects as data. An
object a story keeps needing joins the library when a second story needs it.

## 5. `on`: a part on its words

```json
{ "label": "nice 5", "value": 335, "on": "nice five" }
```

`on` gives the words of the beat's `say` that name a part. The part lands on the page as the voice says them: it
becomes an `at` just before that part's commands. Any thing takes it, and so do a region, a link, a crossing, a side
of a `change`, a `fail` (its mark) and a whole beat.

When the words are said comes from `voice.lines[i].cues`, measured from the voice. With no cue, a player guesses from
where the words sit in the sentence; on real lines that guess was up to a second late.

## 6. Frozen stories

A beat story may also carry `cmds`: the commands its beats were laid out into, and `laidOut`, the version that did
it. A player plays the `cmds` and leaves the beats alone. That is how a shared story keeps its look when layout
improves; the beats stay in the file as the source, to edit and lay out again.

## 7. A story that grew: `asks`

A story can grow while it plays. Someone pauses, points at a drawn thing and asks; the answer is drawn as more of the
same sheet, and the story plays on. A story that grew carries its answers, in the order they were asked:

```json
"asks": [{ "at": 14, "to": "DNS", "q": "why is DNS so fast?",
           "story": { "v": 2, "id": "why-dns-is-fast", "beats": [...], "cmds": [...], "laidOut": "0.11.0", "voice": {...}, "audio": "answers/why-dns-is-fast.m4a" } },
         { "at": 14, "to": "cache", "q": "how long is it kept?", "parent": "why-dns-is-fast", "story": { ... } }]
```

| field | |
|---|---|
| `at` | When it was asked, in the main story's seconds. The answer plays there; the main story holds still meanwhile. |
| `to` | The name of the thing it answers (its id or label). An arrow runs from that thing to the answer's board. |
| `q` | The question, written at the top of the answer's board. |
| `parent` | The `id` of the answer the thing is in, when the question was asked inside an answer; none for the story itself. |
| `story` | The answer: a story of its own, one board of beats, frozen (`cmds`), laid out on its own board from (0, 0). Its `audio` is read from the story file's folder. |
| `slot` | Only in answers recorded before 0.11: the board of a two-across grid the answer was drawn on, with its camera and its arrow in its `cmds`. A player still plays them so. |

**Where answers go: a tree.** The story keeps its sheet. An answer is placed one column to the right of what it
answers (the story, or its `parent`), on a row of its own below the answers asked before it, children under their
parent: read across, how deep; read down, in what order. A row is as tall as the answer's drawing. The columns are
260 pixels apart, and that gutter is the only place a link runs: from the side of what it answers, at the height of
the thing, down the gutter, into the answer's board. The thing and the answer carry the same number, the order in
which it was asked. The camera glides to an answer's board as it starts (0.7 s), and back to where it was as it ends.
The places are worked out from `asks` whenever it grows, so a story with answers is placed and drawn the same way
every time it is played. As it ends, the camera pulls back to the whole sheet, and a player says the way the viewer
went (the trail: the numbers in order).

Replaying a story with `asks` draws the session exactly as it was: the answers are frozen, and everything else is the
same story drawn the same way. As the story ends, the camera pulls back to the whole sheet, answers and all. A player
that does not know `asks` draws the main story alone.

## 8. What a player owes a story

- **The same story draws the same way every time.** Any wobble of the hand is seeded.
- **Nothing runs.** A story is data. A player must be safe to hand a stranger's file.
- **The voice is the clock.** The drawing is fitted to the voice, never the other way round.
- **It refuses what it cannot draw**, with the reason, instead of drawing something else.

`gallery/` is the test set: twelve format 1 stories, six format 2 beat stories that use every form and two format 3 stories on three boards each, each with the
picture `winqpen.js` draws from it (`<id>.png`, its finished frame); `test/hashes.json` holds what each compiles to. Exact pixels belong to that
implementation's hand; times, click targets and the refusals are the format's.
