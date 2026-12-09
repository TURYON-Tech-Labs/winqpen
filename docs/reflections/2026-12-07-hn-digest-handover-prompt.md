# Handover prompt: the news digest use case, and what WINQPen needs for it

You are working in the WINQPen repo. Read `CLAUDE.md`, `FORMAT.md` (sections 4 and 5),
`docs/BACKLOG.md` and `skills/winqpen/SKILL.md` first. `winqpen.js` is the versioned library: change it deliberately,
keep every gallery story drawing as it did (the hash tests), and move FORMAT.md with any field or form you add.

## The use case, and why it matters

On 2026-12-07 a WINQPen story was made from the day's news: the 60 stories that topped Hacker News over three days
(`made/hacker-news-60-dec-7.json`, generator in the session's scratchpad, now described here). Its shape:

- an opening beat (`quantity`: how many stories per theme), then **one beat per story**: one spoken sentence that
  states what the story actually says (written from the story's own page, not its headline), and one picture of that
  claim, the form picked by what the claim is (a number → `quantity`, a before/after → `change`, a breaking point →
  `fail`, a boundary crossed → `territory`, a loop or refusal → `graph`, a path → `flow`);
- two beats per board, 31 boards, about 6.5 minutes, Kokoro voice;
- every story's main thing carries a card: `about` = the one-liner, `sources` = the page and the HN thread.

**The person's verdict, verbatim in substance:** this pattern is very worth it. They consumed a large amount of
content with the least mental effort, then went to Hacker News and wrote their own comments on the threads, which shows
the format works. Treat this as a validated use case: **WINQPen as a daily digest you watch, then act on.**

The first version (one row of icons per theme) failed: the person said the icons do not explain the line, and that
it is fine to draw a big picture while one line is spoken, so the essence of each story lands. The rebuild, one
picture per story, is the one that worked. The requirements below come from building that rebuild.

## What to build, in order

Each item: what, why (seen in this story), done when.

1. **A hero form** (new form, e.g. `hero`). One object drawn large, about half a board, with 2 to 4 short callouts
   pointing at parts of it, each callout able to take `on`. *Why:* many stories have one thing as their essence (a
   second-hand modem with a stranger's network inside it, an owl in a towel); today a symbol is about 40 px whatever
   the beat's `h`, so it reads as an icon, not a picture. *Done when:* a beat with one symbol and three callouts fills
   half a board legibly from a sofa, and the callouts never overlap the object or each other.

2. **Beats grow to fill their board.** When a board holds one or two beats, their objects and type scale up with the
   region (`size`, `h`), not only the empty space around them. *Why:* most boards of the digest were half empty.
   *Done when:* the same two-beat board drawn at `h: 280` vs `h: 160` shows visibly larger symbols and labels, and
   existing gallery stories are unchanged (opt-in field, or a story-level flag, if needed to keep the hashes).

3. **Small differences in `quantity`.** A `base` (axis start) or a `delta` view. *Why:* 630 vs 633 (a record code
   size beaten by three) drew as two equal bars; the point was lost. *Done when:* `base: 620` makes 633 visibly longer
   than 630, and the axis start is marked so the chart does not lie.

4. **`compare` as a table.** `join: "table"`: rows aligned across both sides (score, cost…), no arrows. *Why:* score
   and cost were drawn as steps joined by arrows, which reads as a sequence. *Done when:* a two-column, three-row
   comparison reads as rows, with the winning cell `hot`.

5. **Cards beyond things.** (a) `multiples` copies can carry `about`/`sources` (or the row as a whole can); (b) a
   beat-level `about`/`sources`, a card for the whole picture. *Why:* "2 of 7 jailbreaks still work" wanted 7 bugs
   with 2 lit, but had to become bars because only a thing can hold the card. *Done when:* both are clickable in the
   player and pass `lint`.

6. **`timeline` fixes.** (a) `unit` is appended to `when` strings ("20 min h", "1910 year"): when `when` is given, do
   not append the unit. (b) Mixed scales (20 minutes then 10 hours) need a broken or log axis. *Done when:* the GCP
   story (alert due at 20 min, fired at 10 h) reads correctly without hand-tuned `at` values.

7. **Label and link placement.** A `fail` label lands on its own arrow or the step beside it (two overlap warnings in
   this story); a scene link is routed through another thing (modem → terminal through the cloud). *Done when:*
   labels avoid arrows and neighbouring labels, and links route around things or the layout reorders to avoid it.

8. **Board headings and a counter.** A per-board heading (the theme: "Cryptography", "AI money") and a counter
   ("12 / 60"), since `kicker` is one line for the whole story. *Done when:* a beat field (e.g. `heading` on the beat
   that starts a board) draws at the board's top, and the counter is optional.

9. **The digest's way out: open the thread.** The person's real action after watching was to open the HN thread and
   comment. Make a card's source a first-class action: a clear "open" link in the player card, a QR on the TV, and on
   the phone remote a one-tap "open the discussion" for the story on screen. *Done when:* from the player, the TV and
   the phone, the current story's discussion opens in one action.

10. **Navigation by story.** Jump to the next or previous story or theme (chapters from board headings), and a list
    of the stories to jump into. *Why:* 61 beats is long; the person reads the overview, then dips. *Done when:* keys
    and the phone remote can go to story N or the next theme.

11. **A still per board.** `node tools/play.mjs <story> --boards` writes one PNG per board, and a contact sheet. *Why:*
    the landed frame of a 31-board story is unreadable; to look at it each board had to be split into its own story.
    *Done when:* the skill's "look at it" step works on a long story with one command.

12. **Symbols.** Add to the library: owl (drawn as a story-local object for this story, see its `objects`), drone,
    truck, book, ship, bank, galaxy or star field, certificate chain, money bag. Same rules as the others: no object
    may resemble a company's mark.

13. **`change` takes `unit`.** Money before and after ($30B → $20B) could not carry a unit.

14. **A digest generator, after the library work.** `tools/digest.mjs <items.json>`: a list of items (`title`, `url`,
    `thread`, `say`, `picture` = a beat without `say`, `theme`) → a story with the overview beat, board headings by
    theme, two beats per board, every item's card filled from its fields. Then producing tomorrow's digest is writing
    60 sentences and 60 pictures, not assembling JSON by hand.

## How to verify

- Regenerate `made/hacker-news-60-dec-7.json` with the new features where they fit (the hero form on the modem, the owl
  and the drone; `base` on the code-size bars; the table on agent memory; multiples on the jailbreaks; headings on
  every theme), run `node tools/play.mjs made/hacker-news-60-dec-7.json --boards --no-open`, and look at every board.
- The gallery and the tests stay green; `FORMAT.md` and `CHANGELOG.md` say what was added.
- Report per item: done, measured how, or not done and why.

The earlier list of the same findings is `docs/reflections/2026-12-07-hn-60-one-picture-each.md`; this prompt
supersedes it as the work order.
