# Working in this repo

WINQPen's core is one file, `winqpen.js`: a renderer, strategies (beats to pen commands) and a WebGL player. The
objects it draws by name are data in `objects.js`, outside the core (a host loads it after). A story is JSON
that never runs. Read these before changing anything:

- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md): setup, the checks, how to add a story, a symbol or a form, and the version rule.
- [docs/BACKLOG.md](docs/BACKLOG.md): what is next, in order. The top priority is **WINQPen live** (first item there): the
  time from a question to its first drawn beat, starting with `tools/api-answer.mjs` on Cerebras. Start there when
  asked to continue the work; **wikis as stories** comes after it.
- [docs/ASK.md](docs/ASK.md): the two-way contract: a question about a drawn thing goes out as a file, an answer comes back.
- [docs/FORMAT.md](docs/FORMAT.md): the story format. A change to what a story may say is a change to this file.
- [docs/VISION.md](docs/VISION.md): what must stay true.

## Before every push: this repo is public

**Critical. Every push goes to open source (github.com/TURYON-Tech-Labs/winqpen) and to the live site. Nothing is
pushed without a clean review of the whole diff first.** Push only when the user asks, and before it:

1. Read the full diff (`git status`, `git diff`, and every new file), not a summary of it.
2. Nothing personal or private: no names, emails, home paths, tokens, keys, real network addresses, internal notes,
   or anything from `winqpen-internal/`. Examples use made-up values.
3. Nothing unfinished or unrelated: no debug code, test leftovers, scratch files or generated files (`made/`,
   `.playwright-mcp/`, `dist/`).
4. `npm test` passes (and `cd targets/mac && cargo test` when `winqpen.js` changed).
   When `skills/` changed: `npm run test:security` too (Snyk Agent Scan; needs `uv` and `SNYK_TOKEN`). An `E` code
   blocks the push; say which `W` codes it listed.
5. A newcomer can use what changed: the README and the docs that describe it are updated in the same push.
6. Say what was reviewed and what was left out, then commit and push.

The rules that are easy to break:

- Run `npm test` after every change to `winqpen.js`, a story or a tool. It is silent when everything holds.
- Any change to `winqpen.js` bumps `WINQPen.VERSION` (and `package.json`) and adds an entry to `docs/CHANGELOG.md`; `npm test` fails
  otherwise once a version is tagged.
- A story that draws differently after your change must be one you meant to change. Accept it with
  `node test/check.mjs --update`, and say which stories moved.
- The pen draws its own architecture: `gallery/winqpen-architecture.json`, opened by the `a` key in both players. A
  version bump means reading it against the code, changing what no longer holds, and setting its `from` to the new
  version; `npm test` fails until then. When the story changes, remake the README's animation with
  `node tools/gif.mjs winqpen-architecture`.
- `winqpen.js` runs on Chromium 69: no optional chaining, no modules, no build step, no dependencies.
- Your own stories go in `made/`, not `gallery/`. `gallery/` is what the front page shows and what the tests draw:
  each story's JSON, its voice and the picture it makes, side by side.
- To make a story from a concept, use the skill in `skills/winqpen/SKILL.md`.
- `targets/mac/` is the Rust port and the native Mac player (GPUI). A change to the renderer or strategies in
  `winqpen.js` is ported there in the same change, with its `VERSION` bumped to match; `cd targets/mac && cargo test`
  holds the two together over the whole gallery. See [targets/mac/README.md](targets/mac/README.md).
