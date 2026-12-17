# Backlog

What is next, in order. Start at the top. Each item says why it matters, what is already decided, where to begin and
how we will know it is done. Written 2026-11-27, at the end of the session that took WINQPen from 0.1.0 to 0.6.0.

## Now, top priority: WINQPen live (opened 2026-12-06)

**Start here.** This comes before everything below, wikis included. Resume at step 1 of "In order": run
`tools/api-answer.mjs` against Cerebras and read its timings.

**The idea.** A board you talk with. You speak, and the answer is drawn and spoken back; the model explains by
drawing, and you draw back by asking. Every node of a story leads on to a next story, so the player never runs out:
an infinite player. Two speeds decide whether it feels live: how fast the next story is *found* (it already exists)
and how fast it is *made* (a model writes it).

**Three layers, each its own work.**
- **Renderer.** Already draws beat by beat as they arrive (`tools/live.mjs`, 0.14). The open stutters are in "Then".
- **Protocol.** A thing already carries `more` (a story that goes deeper) and `made/knows/` keeps answers per story.
  Missing: a way to find an existing story for a thing across all stories (the "names" open question above), so the
  next story is *found* before one is *made*.
- **The answering side.** Done first, 2026-12-06: `tools/api-answer.mjs` answers over a direct API (Cerebras by
  default) with no agent in between, retrying a refused beat with its reason.

**In order.**
1. Measure: time from question to first beat on screen, model vs voice vs layout, on Cerebras against the skill
   loop. Voice (Kokoro, per beat) is expected to dominate once the model is fast.
2. Find before make: an index of every story's things (id, label, `about`, `more`), looked up before the model is
   called; a hit plays at once.
3. Stream: parse beats out of the model's stream and publish each as it closes, instead of waiting for the whole JSON.
4. Voice in: speech to a question (the card takes typing only today), then a conversation that keeps its context.

**Done when** a spoken question gets its first drawn, spoken beat in under three seconds, and asking about a thing
that has a story already plays it with no model call.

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

## Now: the daily digest (opened 2026-12-07)

**The use case.** The day's Hacker News as one story, one picture per item, made every day, for the person and for
anyone else: watch it with little effort, then answer back on the threads. Validated by the person on 2026-12-07
(`docs/reflections/2026-12-07-hn-digest-handover-prompt.md` is the work order).

**Done in 0.15.0:** the `hero` form; `grow`; `heading` and `count`; a card on a beat and on a `multiples` label;
`quantity.base`; `compare` as a table; the timeline's unit and log scale; `change.unit`; scene links that arc over
things; a `fail` label under symbol labels; nine objects (`drone`, `kernel` and the digest's seven); a 4096 atlas for a
long story; `play.mjs --boards`; `tools/digest.mjs`; the card's first link as one click.

**Still open, in order:**
1. **Navigation by item.** Keys and the phone remote to go to the next or previous item or theme, and a list of the
   items to jump into (the boards' headings are the chapters). The digest is 8 minutes; the person reads the
   overview, then dips.
2. **The way out on the TV and the phone.** A QR of the current item's thread on the TV; on the phone remote, one
   tap opens the discussion of the item on screen.
3. **Label placement.** A timeline label below the axis can land on the next beat's label ("1929" on "Mt. Gox
   bitcoin" in the regenerated digest); labels should avoid words already drawn.
4. **Sourcing the items.** A tool that fetches the day's top items and their pages, so writing a digest is writing
   60 sentences and 60 pictures; the writing stays with an agent and the person.

## After WINQPen live: wikis as stories

Turn an LLM wiki (Karpathy's pattern, or any folder of linked Markdown pages) into playable stories.

- **Decided.** Two parts. A plain converter with no AI: one small "card" story per page (its opening sentence spoken,
  the page drawn with the pages it links to; each link's `about` is that page's summary and its `more` is that page's
  story; "Reference" links become sources). Then the skill, given a page instead of a concept, writes the full story
  when a card is not enough. Neither goes inside `winqpen.js`.
- **Reuse the rules, not the code.** WINQPad already reads these wikis into cards (its wiki importer): which files are pages and which are the wiki's machinery, how
  `[[links]]` resolve (path, file name, title, alias), front matter fields, and which sections hold the summary, the
  "what" and the "how". Follow the same rules in a small tool under `tools/`, so both agree on what a wiki is.
  WINQPen must not import WINQPad.
- **First wiki to try:** a personal notes wiki of about 80 linked pages with no front matter. Its stories go in
  `made/`, which git ignores, because they are personal notes.
- **Cautions.** Many pages are lists with no thread: allow a one-beat card instead of forcing six beats. Record which
  version of a page a story was made from, so stale stories can be found.
- **Needs step 1 above** (there is nowhere to put `about` and `more` until then).

## Soon: a standard agent interface (MCP and OpenAPI)

**Today.** The player and the agent talk through small JSON files in `made/asks/`, with the local server in between
([ASK.md](ASK.md)). It is simple, and any agent that can read and write files can answer. But each agent has to be
taught the loop: in Claude Code and Codex that is the `/winqpen answer` skill running in a loop.

**Next.** Speak the standards, so any agent or app can plug in without being taught:

- **MCP.** A small MCP server (`tools/mcp.mjs`, over stdio) with a handful of tools: wait for the next question,
  answer it, make a new story, see what is on a screen, and play a story on it. Any MCP client (Claude Code, Claude
  Desktop, Codex, Cursor and others) then connects with one line of config, with no skill and no loop to start.
- **OpenAPI.** An `openapi.yaml` that describes the local server's HTTP calls (`/ask`, `/new`, `/status`, `/tv/state`,
  `/tv/cmd`, the token), so other apps can call it, and clients can be generated in any language.

**What stays the same.** The files in `made/asks/` stay the meeting point underneath, so today's skill keeps working.
The library still never calls a model (VISION.md, promise 6). Both new pieces are tools next to the library, not
inside it.

**Done when** an MCP client answers a pick made on the TV with no skill installed, and a test checks that
`openapi.yaml` and `tools/serve.mjs` describe the same calls.

## Then

- **Trust.** Every claim carries its source; unverified claims are drawn in a visibly different style; a second agent
  can check a story before it plays. This decides whether an AI-drawn explanation can be relied on.
- **Boards that use their room.** Boards in `gallery/how-a-web-page-loads` are half empty. Spread or enlarge a
  board's content, and let an arrow run from a thing on one board to a thing on the next.
- **The 2020 TV.** Done for 0.13: it plays at the TV's 50 Hz with its voice (`targets/tizen`). Still open: about four
  small stutters a second while a story plays, and the landing's words at half size.
- **The bench in Safari.** `test/bench.html` still copies tiles with `drawImage`, which Safari gets wrong; the gallery
  was moved to reading pixels from WebGL. Do the same in the bench.
- **Real word timing.** `on` uses cues measured by speaking a sentence up to the phrase. A voice that reports word
  times would replace that measurement and nothing else.
- **Reach.** A layout that fits a phone and a TV, moving between drawn things with a remote, captions, a transcript.
- **Sharing.** A single-file link, an embeddable tag, export to video and stills.
- **Qwen-SVG's own audio.** `tools/qsvg.mjs` carries the voice as standard AAC, decoded by the browser. To play in
  Qwen's player as well, also write Qwen's `<metadata id="av-export-audio">` (profile `mdct-r16000-h512-q9-legacybg`):
  read their tech report for the codec first, and check it in their player.
- **Richer pictures.** Real charts, trees (graphs with branches and loops arrived in 0.14.0 as `graph`), code, one thing visibly turning into another, two things in one
  box (the hash-collision story could not show that).

## Enhanced features (opt-in, beyond the core)

Features a host turns on when it needs them. Every story still plays without them. Background:
`docs/reflections/from_simons.md`, which argues that models now draw well enough for the thirteen forms to hold
them back.

### Security levels, and pictures

**The idea.** A story may ask for more than the strict format: pictures first, and other kinds later. The host
decides how much it allows, the way a phone app asks for permissions.

| level | a story may carry | default for |
|---|---|---|
| 0 · strict | beats, pen commands, its own symbols as pen data | shared links, feeds, the TV |
| 1 · pictures | SVG (and later PNG) drawn as images; no scripts run | your own gallery |
| 2 · remote | pictures fetched from other addresses | a feed you trust |
| 3 · code | JavaScript stories (as today) | only your own machine |

**Decided.**
- The host sets the level, never the story (rule 6). A story declares what it needs, and the player decides.
- Every story plays at level 0. Each picture names a fallback (a symbol, or a box with its label). A player below
  the level draws the fallback and says so.
- Assets load before play, never during it (rules 1 to 3). A missing one falls back.
- An SVG is always loaded as an image, never inline: then a browser runs no script in it and fetches nothing it
  names.

**Tried 2026-11-29**, in `made/experiments/svg-pictures/` (its README has the results). Loading, checks, fallback
and the hostile-SVG probe all held. What it found: a picture on the host's own layer hides any mark the pen draws
on it later, so a picture has to be part of the compiled drawing. Placement also had to be guessed, because the
library does not report a thing's drawn rectangle.

**In order.**
1. The library reports each thing's drawn rectangle (needed by any picture, and by better overlap checks).
2. `tools/svg2pen.mjs`: an SVG (written by the model, or exported from Inkscape or Figma) becomes pen commands, a
   story-local symbol drawn by the pen at level 0, in any style. No library change.
3. Level 1 in the library: a thing's picture, a story's `needs`, the host's level, and the picture compiled into
   the drawing order (a textured quad). This is a format change: `FORMAT.md`, `targets/mac`, and the 2020 TV.
4. Levels 2 and 3, only when a real story needs them.

**Done when:** a story names an SVG for a thing. At level 0 it plays with its fallback and no picture is fetched.
At level 1 the picture is drawn in time with its line, under any later mark on that thing, and a hostile SVG runs
nothing in Chromium 69, Safari and the Rust player.

## Decisions that are the owner's

- **A light skill that runs from the CDN** (opened 2026-12-11; to analyse more, then decide). **The idea.** The
  `winqpen` skill installs nothing: the agent writes one HTML file, the story plus script tags for `winqpen.js` and
  `objects.js` on jsDelivr (already served from the GitHub repo; the README has an example). Cloning and
  `npm run setup` are only for people who work on WINQPen or want everything. **Why.** A newcomer needs only the
  skill, and the skill no longer asks an agent to clone and run code, which is what the Snyk scan warns about.
  - *Gained:* one-step install, and most likely fewer scan warnings (W011 and W013 should go; W012 may stay, a CDN
    is still an outside link). The scan's `W` codes vary from run to run; none of them block a push.
  - *Lost in the light version:* the voice (Kokoro is local), the check of the drawing before it is seen
    (`tools/play.mjs`), and questions, the phone and the TV (the local server). Voice and questions are what
    "explainer videos that answer back" means, so this is the thing to weigh.
  - *If built:* pin the CDN version, never `@main`; ship `FORMAT.md` inside the skill folder; move the clone, server
    and answering steps to a second skill (say `winqpen-studio`), and end the light one by pointing to it.
  - *To find out first:* can the light version have a voice (the browser's own speech?), and can it check its
    drawing without the repo? Try the HTML page opened straight from disk, and scan a draft of the light skill.
- **The licence.** There is none, so nobody else may use this yet.
- **The twelve aired stories.** They are real WINQPad stories about real companies and people, correct on the day they
  aired. Publish them with the repo, or keep only the "how it works" stories public.
- **A public home** for the repo. It has no remote.

## How to pick this up

1. `npm test` and `npm start` (the gallery at http://localhost:8000).
2. Read the "Growing stories" section above, then `FORMAT.md` sections 4 to 6 and the `play` function at the end of
   `winqpen.js`.
3. Begin with step 1: add `about`, `more`, `sources` to `THING`, write the lookup, and make the player show them.

## From the morning brief (opened 2026-11-29)

**The idea.** A hosted daily tech-news brief draws its EXPLAINS leaf with WINQPen every day from 2026-11-30:
about thirty beats a morning, on a recorded human voice, about real tech news. That makes it the pen's daily test.
The aim, in the person's words: in a month the pen has every kind of illustration a tech story needs.

**Where the work comes from.** Each morning's story file lists what the pen could not draw (`gaps`), and the brief's
own tooling adds them up across the briefs with how often each form was used.

Take the gap that came up on the most mornings. A gap seen once is a note; seen three times it is a form, a symbol or
a field. The first morning (2026-11-29, 33 drawings: 9 `flow`, 6 `scene`, 4 `change`, 4 `compare`) wrote down nine:
a file's layout with a tail, a funnel, a value that is a range, two things proved equal, a gate with three outcomes,
missing symbols (agent, model, terminal, real marks), a visual before and after, small labels inside `zoom` and
`territory`, and a wide sheet (the brief's leaf is 2.5 to 1; a board is 1340 x 806).

**How we will know.** Flow's share of the drawings falls (27% on day one: a flow is often boxes of words), and a
week of briefs writes down no gap that an earlier week already had. Review on 2026-12-29.

The requirements behind these, with what was seen and why, are kept in the maintainers' own notes
(R1, the person's: a library of objects the pen can draw).

**R1, first step done in 0.12.0.** Objects are data (SVG path data in a 100 x 100 box, drawn by the pen), the first
morning's cast is in the library (`agent` `model` `file` `terminal` `repo` `window` `binary`), a story may bring its
own (`objects`), and a name nobody knows is a box plus a `lint` warning instead of a refused story. Still open from
R1: real marks (Hugging Face, GitHub, Ollama) are pictures, so they wait for "Security levels, and pictures" level 1;
the studio's `pictures-lib.js` icons share the path language but use arcs, so bringing them over needs
`tools/svg2pen.mjs` (arcs to quadratics), which is item 2 of that same list.

Where this sits in the order above is the person's call; it was appended, not ranked.

**2026-12-07 morning: two symbols the person asked for by name** (done in 0.15.0: `drone`, `kernel`). The Dec 7 brief drew a Tello drone with `robot` (at
6:42, "drone" and "robot" side by side came out as two robots) and the Linux kernel with `chip` (the FUSE hop:
`ls` -> kernel -> mcpfs -> MCP server). The person: for the kernel "it should show the right drawing". Wanted in the
library: `drone` (a quadcopter: body plus four rotors, seen from the front) and `kernel` (the OS core, not hardware:
e.g. a ring around a core, or a shell over a nucleus, so it never reads as a `chip`). Fixed in the library, not in
the story (story `objects` would only fix one morning).
