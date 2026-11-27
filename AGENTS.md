# Working in this repo

WINQPen is one file, `winqpen.js`: a renderer, strategies (beats to pen commands) and a WebGL player. A story is JSON
that never runs. Read these before changing anything:

- [CONTRIBUTING.md](CONTRIBUTING.md): setup, the checks, how to add a story, a symbol or a form, and the version rule.
- [FORMAT.md](FORMAT.md): the story format. A change to what a story may say is a change to this file.
- [VISION.md](VISION.md): what must stay true.

The rules that are easy to break:

- Run `npm test` after every change to `winqpen.js`, a story or a tool. It is silent when everything holds.
- Any change to `winqpen.js` bumps `WINQPen.VERSION` (and `package.json`) and adds a CHANGELOG entry; `npm test` fails
  otherwise once a version is tagged.
- A story that draws differently after your change must be one you meant to change. Accept it with
  `node test/check.mjs --update`, and say which stories moved.
- `winqpen.js` runs on Chromium 69: no optional chaining, no modules, no build step, no dependencies.
- Your own stories go in `made/`, not `stories/`. `stories/` is the gallery and the test set.
- To make a story from a concept, use the skill in `skills/winqpen/SKILL.md`.
