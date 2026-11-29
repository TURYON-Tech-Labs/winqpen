//! WINQPen in Rust: the renderer (pen commands -> a frozen drawing) and the strategies (beats -> pen commands) of
//! winqpen.js, ported line for line so a story draws the same here as in the browser. tests/parity.rs runs the JS
//! beside this port over every gallery story; when winqpen.js changes, this port follows it.
pub mod js;
pub mod render;
pub mod strategy;

pub use render::{camera, compile, from_json, hit_at, tip, timeline, to_sheet, voice_of, Cam, Drawing, Hit, PenRule, FORMAT, STILL, VERSION};
pub use strategy::{layout, link, thing, tree, Thing};

/// the width the tests (test/check.mjs) give a word with no font: half an em a letter
pub fn no_font(s: &str, size: f64) -> f64 { js::ulen(s) * 0.5 * size }
