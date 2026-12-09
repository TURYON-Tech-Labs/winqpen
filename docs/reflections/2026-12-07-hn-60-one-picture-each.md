# 2026-12-07 · Sixty HN stories, one picture each (made/hacker-news-60-dec-7.json)

61 beats, 31 boards, ~6.5 min. First version drew each theme as a row of icons; the person's verdict: the icons do
not explain the line, draw the essence of each story even while one line is spoken. Rebuilt as one beat per story,
with the form chosen by what the story is (number, change, fail, boundary, loop). What the library could not do:

1. **Hero form.** One object drawn large (half a board) with 2-4 callouts around it, for a story whose essence is one
   thing (a modem with a stranger's network inside, an owl in a towel). Today a symbol is ~40 px whatever `h` is.
2. **Beats grow to fill their board.** Two beats on a board leave half of it empty; `size`/`h` should scale symbols and
   type, not only the region.
3. **Difference in `quantity`.** 630 vs 633 draw as equal bars. A `base` (axis start) or a `delta` view.
4. **Attribute table in `compare`.** Score and cost were drawn as steps joined by arrows, which reads as a sequence.
   `join: "table"`: rows aligned across both sides, no arrows.
5. **Cards on `multiples`.** Its copies cannot carry `about`/`sources`, so a "2 of 7 still work" story had to become
   bars. Also a beat-level `about` (a card for the whole picture).
6. **`timeline` bugs.** `unit` is appended to `when` ("20 min h", "1910 year"); and mixed scales (20 min vs 10 h) need a
   broken or log axis.
7. **Label placement.** A `fail` label lands on its arrow or the step beside it (two overlap warnings); a scene link
   is routed through another thing (modem to terminal through the cloud).
8. **Board heading.** `kicker` is one line for the whole story; a long story wants a heading per board (the theme)
   and a counter ("12 / 60").
9. **Symbols.** Wanted and missing: owl (story-local here), drone, truck, book, ship, bank, star field / galaxy,
   certificate chain, money bag.
10. **Per-board stills.** `play.mjs --boards` writing one still per board, or a contact sheet: the landed frame of a
    31-board story is unreadable, so each board had to be split into its own story to be looked at.
11. **`change` with `unit`.** Money before/after ($30B to $20B) took no unit.
