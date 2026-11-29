# winqpen-rs: WINQPen in Rust, and a native Mac player on GPUI

A second player of the same format ([FORMAT.md](../FORMAT.md) already expects one), in two parts:

- **The library** (`src/render.rs`, `src/strategy.rs`, `src/js.rs`): the renderer and the strategies of `winqpen.js`,
  ported line for line. Beats lay out to the same pen commands, and the commands compile to the same strokes, words,
  click targets, camera and pen tip, so a story draws the same way here as it does in the browser.
- **The player** (`src/main.rs`, `src/voice.rs`): a Mac app drawn by [GPUI](https://www.gpui.rs) (Zed's GPU UI
  framework, on Metal), with the voice played through AVAudioPlayer as the clock. It plays stories, boards and the
  camera, and grown sessions (`asks`: the answers placed on the tree, with their links and the trail). Clicking a drawn
  thing opens its card, and "Go deeper" opens its `more` story.

```bash
cargo run --release                                  # the gallery's hello story
cargo run --release -- how-a-web-page-loads          # a gallery story by id
cargo run --release -- ../made/tree-session.json     # any story file
cargo run --release -- how-dns-finds-a-website --at 20   # opens paused at 20 s
```

Keys: <kbd>space</kbd>/<kbd>k</kbd> play/pause, <kbd>←</kbd> <kbd>→</kbd> 5 s, <kbd>c</kbd> captions, <kbd>p</kbd> pen
(calm, jump, always, never), <kbd>f</kbd> full screen, <kbd>[</kbd> <kbd>]</kbd> the previous and next gallery story,
<kbd>esc</kbd> closes a card.

It needs Rust and Node (for the parity test), but not Xcode: GPUI compiles its shaders at run time (`runtime_shaders`).

## It changes when winqpen.js changes

`cargo test` runs `winqpen.js` in Node beside the port, over every story in `gallery/index.json`
([tests/parity.rs](tests/parity.rs)). It compares the pen commands exactly; every stroke vertex, every word, every
click target and the views; the pen tip and the camera every quarter second; and what each clicked thing knows. It also
fails when `winqpen.js`'s `VERSION` is not `render::VERSION`. So a change to `winqpen.js` is followed here in the same
change: port the diff, bump `VERSION` in `src/render.rs` and `Cargo.toml`, and run `cargo test`.

What is not ported, because the JS tools that use it run in Node: `lint`, `attach`, `answer` (drawing a new answer
while the story plays) and `things`. Add them here when this player asks an engine questions itself.

Exact pixels belong to each implementation's hand. Words are measured with the real Kalam font here, as they are in
the browser; the parity test measures both sides with the same estimate that `test/check.mjs` uses.
