---
name: winqpen-hn
description: Explain what changed on Hacker News since yesterday as a WINQPen story, from the research already polled; every drawn thing links to the original page and its HN thread. Use when the user invokes winqpen-hn (/winqpen-hn in Claude Code, $winqpen-hn in Codex), or asks for the "HN delta" or "what's new on Hacker News since yesterday" as a drawn story. For Show HN posts, use winqpen-showhn.
---

# winqpen-hn [date]

Today's Hacker News list against yesterday's, explained as one voiced story. Read the `winqpen` skill first
(`../winqpen/SKILL.md`): its rules on facts, forms, checking and looking all hold. This one adds what follows.
Do not poll Hacker News again: the lists are already there. Show HN has its own skill, `winqpen-showhn`.

## 1. The delta

`python3 <this folder>/delta.py [date]`, run where the research is (a folder with `episodes/_briefs/<date>/leads.md`;
otherwise `--leads DIR`). It prints the new, stayed and dropped stories, with points and links. Pass on its `notes`:
when today's list is missing, say so and ask before using an older one.

## 2. Read before explaining

Pick 5 to 7 subjects from the new stories: the top by points, and any theme several share. Read each one's
**original page** (several at once, with subagents). The title is not a source: a page that could not be read is named
in the report, its claims left out or said to be only the headline's. Allegations stay allegations.

## 3. The story

`made/hn-delta-<date>.json`, `"v": 3`, kicker `what changed · Hacker News · <from> → <to>`, 6 to 8 boards:

1. the count: new, stayed, dropped; beside it the top three new stories by points;
2. one board per subject, saying what happened and **how it works**, never only that it trended;
3. last, the stayed stories that gained most overnight.

Learned from the first ones: bars are `quantity`, not `change` (its labels overlap); two `quantity` halves show a
before and after; `fail` draws a cross, so only for something that breaks (its label goes `"side": "above"`); `flow`
only for an order, never for "and"; a `territory` crossing goes unlabelled (the words land on the border).

## 4. Two links on everything

Every thing a viewer can click carries `about` and `sources`: **the original page first, then the HN thread**.
That includes headings, side labels, arrow captions (give a step that caption as its `id`) and the count bars, which
carry both links of every story they count. Done when `tools/play.mjs` prints no `no source link` warning.

## 5. Open, then answer

Open the player once, then keep `node tools/asks.mjs wait --story made/hn-delta-<date>.json` running in the background.
When a question comes, answer it as the `winqpen` skill says (beats, links on their things too), and wait again.
Report the link, the counts, one line per board, and what could not be confirmed.
