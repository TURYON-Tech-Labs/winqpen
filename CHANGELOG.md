# Changelog

`WINQPen.VERSION` (in `renderer.js`) is the version of the library: `renderer.js` and `player.js` together. Each
version is a git tag, `v<VERSION>`. Any change to either file bumps the version, and `node check.mjs` fails when the
files differ from the tag of the version they claim.

While the version is 0.x: a **minor** bump (0.1 → 0.2) may change what an existing story draws, when it is
clickable, or the API; a **patch** bump (0.1.0 → 0.1.1) changes none of those. A host pins the version it was
tested with (see README, "Versions").

## 0.1.0 (2026-11-27)

The pen as it moved out of WINQPad's `app.js`, unchanged: all 68 stories of that day compiled to the same bytes.
WINQPad uses this version.
