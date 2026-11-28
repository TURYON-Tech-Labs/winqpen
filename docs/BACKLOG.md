# Backlog

What is next, in order. Start at the top. Each item says why it matters, what is already decided, where to begin and
how we will know it is done. Written 2026-11-27, at the end of the session that took WINQPen from 0.1.0 to 0.6.0.

## Done: Growing stories (0.7.0 to 0.9.0)

**The idea.** A story should not end where its author stopped. You pause, point at something drawn, and ask. The
answer arrives as more of the same drawing: a fresh board beside the one you are on, drawn and spoken as a short
story of its own, and then the camera takes you back. By the end the sheet is a map of what you asked and learned,
and it replays and shares like any other story. WINQPen becomes an interactive story surface that agents draw on.

**Why now.** Three of the pieces exist as of 0.6.0: boards (new material has somewhere to go, nothing is erased), the
camera (it can leave and come back), and per-line voice with `on` timing (a new beat can be voiced and timed alone).

It is three steps. Do them in this order; each is useful by itself.

### Step 1. Things that carry knowledge (`about`, `more`, `sources`)

**Done in 0.7.0.** `WINQPen.thing`, `show.at(e).thing`, the player's card; "DNS" in `gallery/how-a-web-page-loads`
opens `gallery/how-dns-finds-a-website`.

A drawn thing gets a stable identity and attachments that stay silent until asked.

- **Format.** A thing may carry `about` (a sentence or two on what it means here), `more` (the id or path of a story
  that goes deeper) and `sources` (where its claims came from). Older players ignore unknown fields on a thing only
  if the validator allows them: add all three to `THING` in `winqpen.js`, and to FORMAT.md. No new format number: a
  player that ignores them still draws the story.
- **Library.** The compiled story's click targets (`hits`) know only a label today. Add a way from a hit to its
  thing: a pure function over the story JSON (label or id to `{ id, about, more, sources }`), and `show.at(event)`
  returns it with the hit.
- **Player.** Clicking a thing pauses, shows its `about`, a link that opens its `more` story, and its sources. A thing
  with nothing attached says so, and offers to ask (step 2).
- **Done when:** in `player.html`, clicking "DNS" in a story shows what DNS means there and opens the DNS story; a
  check in `test/check.mjs` covers the lookup; one gallery story carries attachments as the example.

### Step 2. A story that grows while it plays

**Done in 0.8.0.** A list of compiled parts on one clock (`WINQPen.timeline`), answers frozen on the next free
board (`WINQPen.answer`), `show.append`, `show.record`, "Save session" in the player. The open questions below on
where an answer goes and what the landing shows are decided: the next free board, and everything.

- **Append.** `show.append(beats)`: the playing story takes more beats and draws them without starting over. Today
  everything is compiled before the first stroke (`compile` in `winqpen.js` makes two passes over the whole script);
  the simplest honest version compiles the appended beats as their own small story on a new board and plays it as a
  continuation. Decide this first: one growing buffer, or a list of compiled parts drawn in turn.
- **Branch and return.** An answer goes on a fresh board that knows which thing it answers. The camera remembers the
  view it left and returns there when the answer ends. The thing gets a drawn link to its answer board, so the
  landing shows the main story with its branches.
- **The record.** Keep "the same story draws the same way" true: the growing list of beats (each question and each
  answer appended, in order) is the story. Replaying that list redraws the session exactly. Save it as one story
  file.
- **Voice.** An appended beat is voiced by itself (`tools/voice.mjs` already caches by line), so drawing can start on
  the first sentence while the rest is still being written.
- **Done when:** a story is playing, three beats are appended from outside, they draw on a new board with their
  voice, the camera returns, and reloading the saved file replays the whole session identically.

### Step 3. Ask, and an agent answers (the two-way contract)

**Done in 0.9.0.** `ASK.md`, `POST /ask` in `tools/serve.mjs`, `tools/asks.mjs`, the card's Ask box, `show.know`, and
section 6 of the skill. Tried end to end: a question about SYN-ACK was answered, voiced and drawn on a new board.
Still open: asking by remote or voice (the card takes typing only), and a thing named the same across stories.

- **Events out.** The surface reports what the viewer did: `asked { story, thing, time, question }`, by click, key,
  remote or voice.
- **Patches in.** An agent replies with a patch: fill a thing's `about`, or append beats as an answer board.
- **Smallest version first.** No new server: the player writes the question to a file under `made/`, the `winqpen`
  skill (Claude Code or Codex) watches for it, answers with two or three beats, and the player appends them. Write
  the contract down as its own short document, like FORMAT.md, so any agent in any harness can drive the surface.
- **Done when:** pause, click a thing, type a question, and a drawn, spoken answer appears on a new board without
  leaving the page.

**Open questions for these three.**
- Where does an answer board go when the sheet already has several boards: beside the asking board, or at the end?
- Should the landing pull back to everything, or to the main story with branches folded away? Judge on the TV.
- How is a thing named so the same thing is recognised across stories (needed for `more`, and for the wiki below)?

## Connecting what the viewer explores (0.11.0)

Done: answers form a tree beside what they answer, links run only in the gutters with matching numbers, an answer's
thing that the story already draws points back to it (`is`), and the end shows the trail. Next to try: **zoom in**,
an answer drawn small inside its thing and the camera diving into it (truly vertical, any depth); judge legibility
on the TV before choosing it over the tree. Also: a mini-map of the tree beside the drawing, to jump between answers.

## Found in use (2026-11-28), to fix next

Seen while testing the player in depth (0.10.0). The logs (`node tools/report.mjs`) will add to this list.

- **A fail mark hides the word it marks.** The cross in `how-dns-finds-a-website` is drawn over "name server", which
  can then not be read. Draw the mark beside the label, or strike through the box's edge.
- **Headings float away from what they head.** In the same story, "name" and "address" (a `change`) and "time to
  answer" (a `quantity`) sit far from their items. Put a heading right over its column.
- **An answer has no progress of its own.** While an answer plays, the rule at the bottom shows the main story's
  progress, which holds still. Show the answer's, or both.
- **Speed and volume reach only the main voice.** The player's controls do not reach an answer's voice yet.
- **Names.** A thing with no `id` is named by its label, and the same label means different things in different
  stories ("browser", "IP address"). Give ids to things worth explaining; the lint catches the conflicts it can.
- **Asking needs this machine.** On a static host a story plays and its cards show what is kept with it, but
  nothing can be asked. A hosted contract (the same files behind an endpoint) is for later.

## Next: wikis as stories

Turn an LLM wiki (Karpathy's pattern, or any folder of linked Markdown pages) into playable stories.

- **Decided.** Two parts. A plain converter with no AI: one small "card" story per page (its opening sentence spoken,
  the page drawn with the pages it links to; each link's `about` is that page's summary and its `more` is that page's
  story; "Reference" links become sources). Then the skill, given a page instead of a concept, writes the full story
  when a card is not enough. Neither goes inside `winqpen.js`.
- **Reuse the rules, not the code.** WINQPad already reads these wikis into cards
  (`curiosity-studio/signals/winqpad/import_wiki.py`): which files are pages and which are the wiki's machinery, how
  `[[links]]` resolve (path, file name, title, alias), front matter fields, and which sections hold the summary, the
  "what" and the "how". Follow the same rules in a small tool under `tools/`, so both agree on what a wiki is.
  WINQPen must not import WINQPad.
- **First wiki to try:** `~/second-brain` (83 pages, 81 linked, no front matter). Its stories go in `made/`, which git
  ignores: they are personal notes.
- **Cautions.** Many pages are lists with no thread: allow a one-beat card instead of forcing six beats. Record which
  version of a page a story was made from, so stale stories can be found.
- **Needs step 1 above** (there is nowhere to put `about` and `more` until then).

## Then

- **Trust.** Every claim carries its source; unverified claims are drawn in a visibly different style; a second agent
  can check a story before it plays. This decides whether an AI-drawn explanation can be relied on.
- **Boards that use their room.** Boards in `gallery/how-a-web-page-loads` are half empty. Spread or enlarge a
  board's content, and let an arrow run from a thing on one board to a thing on the next.
- **The 2020 TV.** Nothing since 0.1.0 has run on it: the strategies draw more strokes, and the landing shows words at
  half size. Measure frames a second and judge the landing by eye.
- **The bench in Safari.** `test/bench.html` still copies tiles with `drawImage`, which Safari gets wrong; the gallery
  was moved to reading pixels from WebGL. Do the same in the bench.
- **Real word timing.** `on` uses cues measured by speaking a sentence up to the phrase. A voice that reports word
  times would replace that measurement and nothing else.
- **Reach.** A layout that fits a phone and a TV, moving between drawn things with a remote, captions, a transcript.
- **Sharing.** A single-file link, an embeddable tag, export to video and stills.
- **Richer pictures.** Real charts, trees and graphs, code, one thing visibly turning into another, two things in one
  box (the hash-collision story could not show that).

## Decisions that are the owner's

- **The licence.** There is none, so nobody else may use this yet.
- **The twelve aired stories.** They are real WINQPad stories about real companies and people, correct on the day they
  aired. Publish them with the repo, or keep only the "how it works" stories public.
- **A public home** for the repo. It has no remote.

## How to pick this up

1. `npm test` and `npm start` (the gallery at http://localhost:8000).
2. Read the "Growing stories" section above, then `FORMAT.md` sections 4 to 6 and the `play` function at the end of
   `winqpen.js`.
3. Begin with step 1: add `about`, `more`, `sources` to `THING`, write the lookup, and make the player show them.
