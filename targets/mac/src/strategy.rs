// WINQ Strategy, in Rust: a story as meaning (beats) -> pen commands, the same commands winqpen.js's layout() writes.
// Each beat's `form` picks a strategy that lays it out in the next free region and draws it with the pen.
// Deterministic, data in and commands out. Follows winqpen.js line for line (tests/parity.rs holds them together).
use crate::js::{self, max, min, num_str, truthy, words};
use serde_json::{json, Map, Value};
use std::f64::consts::PI;

const LEFT: f64 = 50.0; const RIGHT: f64 = 1290.0; const TOP: f64 = 84.0; const BOTTOM: f64 = 764.0; const GAP: f64 = 34.0;
const W: f64 = RIGHT - LEFT;
// ponytail: text widths are estimated (Kalam Bold is about half an em a letter), as in winqpen.js; the compiled
// drawing's `overflow` is the real measurement
const EM: f64 = 0.54;
// Kalam Bold advances, ASCII 32..126 in thousandths of an em, as in winqpen.js.
const KALAM: [u16; 95] = [
  385, 478, 484, 780, 592, 991, 786, 220, 478, 530, 375, 600, 262, 531, 237, 282,
  513, 302, 583, 547, 545, 506, 542, 472, 590, 506, 246, 306, 475, 672, 616, 608,
  1078, 630, 624, 617, 666, 551, 542, 597, 651, 309, 486, 602, 546, 756, 631, 619,
  549, 659, 601, 552, 544, 595, 532, 785, 585, 561, 646, 463, 600, 521, 422, 619,
  258, 510, 567, 489, 539, 488, 435, 481, 563, 260, 260, 493, 266, 819, 554, 456,
  538, 519, 362, 467, 451, 486, 422, 710, 474, 520, 480, 462, 456, 626, 586
];
fn label_em(s: &str) -> f64 {
    s.chars().map(|ch| match ch {
        ' '..='~' => KALAM[ch as usize - 32] as f64,
        '–' => 624.0,
        _ => 1000.0,
    }).sum::<f64>() / 1000.0
}
pub const FORMS: [&str; 15] = ["flow", "change", "quantity", "timeline", "territory", "compare", "zoom", "fail", "loop", "stack", "scene", "multiples", "note", "graph", "hero"];
const EVERY: [&str; 16] = ["say", "form", "size", "h", "hold", "on", "id", "c", "board", "grow", "heading", "count", "tag", "about", "more", "sources"];
const THING: [&str; 14] = ["id", "label", "sym", "hot", "on", "c", "value", "show", "at", "when", "about", "more", "sources", "is"];
const SYMS: [&str; 12] = ["db", "page", "person", "server", "cloud", "lock", "chip", "meter", "phone", "laptop", "key", "packet"];

// OBJECTS: drawn things that are data. The library's live in ../../../objects.js, which winqpen.js hosts load after the core;
// the port reads the same file. SVG path data in a 100 x 100 box (`d` in the thing's ink, `dim`, `hot`) and circles
// (`o`); a story's own `objects` win over these.
/// objects.js as it is: `WINQPen.addObjects(<strict JSON>);` after its comments
pub const OBJECTS_JS: &str = include_str!("../../../objects.js");
/// the library's objects, the JSON objects.js gives WINQPen.addObjects (tests/parity.rs checks winqpen.js reads the same)
pub fn objects() -> &'static Value {
    static O: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    O.get_or_init(|| {
        let s = OBJECTS_JS; let a = s.find("addObjects(").expect("objects.js calls WINQPen.addObjects(") + "addObjects(".len();
        serde_json::from_str(&s[a..s.rfind(");").expect("objects.js ends with );")]).expect("objects.js gives addObjects strict JSON")
    })
}
fn library(name: &str) -> Option<Value> { objects().get(name).cloned() }
pub enum Move { Line(Vec<[f64; 2]>), Curve([f64; 2], [f64; 2], [f64; 2]), Ring(f64, f64, f64) }
/// path data -> pen moves in the 100 x 100 box (M L H V Q C Z, absolute or relative; a cubic as one quadratic)
pub fn path_moves(d: &Value, name: &str) -> R<Vec<Move>> {
    let fail = |why: String| -> R<Vec<Move>> { Err(format!("object \"{name}\": {why}")) };
    let Some(d) = d.as_str() else { return fail("path data is a string".into()) };
    // tokens as winqpen.js reads them: /[A-Za-z]|-?\d*\.?\d+/g; anything else but spaces and commas is refused
    let ch: Vec<char> = d.chars().collect(); let (mut tok, mut junk, mut i) = (Vec::<String>::new(), String::new(), 0);
    while i < ch.len() {
        let c = ch[i];
        if c.is_ascii_alphabetic() { tok.push(c.to_string()); i += 1; continue; }
        let st = i; let mut j = i; if ch[j] == '-' { j += 1; }
        let ds = j; while j < ch.len() && ch[j].is_ascii_digit() { j += 1; }
        let int_end = j;
        if j + 1 < ch.len() && ch[j] == '.' && ch[j + 1].is_ascii_digit() { j += 1; while j < ch.len() && ch[j].is_ascii_digit() { j += 1; } }
        if j > int_end || int_end > ds { tok.push(ch[st..j].iter().collect()); i = j; continue; }
        if !(c.is_whitespace() || c == ',') { junk.push(c); } i += 1;
    }
    if !junk.is_empty() { return fail(format!("path data has something that is not a command or a number: \"{junk}\"")); }
    let is_cmd = |v: &str| v.len() == 1 && v.chars().all(|c| c.is_ascii_alphabetic());
    let (mut out, mut k, mut cmd) = (Vec::new(), 0usize, String::new());
    let (mut x, mut y, mut x0, mut y0, mut moved) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, false); let mut run: Option<Vec<[f64; 2]>> = None;
    fn flush(out: &mut Vec<Move>, run: &mut Option<Vec<[f64; 2]>>) { if let Some(r) = run.take() { if r.len() > 1 { out.push(Move::Line(r)); } } }
    macro_rules! n { () => {{ match tok.get(k) { Some(v) if !is_cmd(v) => { k += 1; v.parse::<f64>().unwrap() } _ => return fail(format!("\"{cmd}\" needs more numbers")) } }} }
    while k < tok.len() {
        if is_cmd(&tok[k]) { cmd = tok[k].clone(); k += 1; } else if cmd.is_empty() { return fail("path data starts with M".into()); }
        let up = cmd.to_uppercase(); let abs = cmd == up; let (bx, by) = if abs { (0.0, 0.0) } else { (x, y) };
        if up == "M" { flush(&mut out, &mut run); x = bx + n!(); y = by + n!(); x0 = x; y0 = y; run = Some(vec![[x, y]]); moved = true; cmd = if abs { "L".into() } else { "l".into() }; continue; }
        if up == "Z" { if let Some(r) = run.as_mut() { r.push([x0, y0]); } x = x0; y = y0; flush(&mut out, &mut run); cmd.clear(); continue; }
        if !moved { return fail(format!("\"{cmd}\" before M")); }
        if run.is_none() { run = Some(vec![[x, y]]); }
        match up.as_str() {
            "L" => { x = bx + n!(); y = by + n!(); run.as_mut().unwrap().push([x, y]); }
            "H" => { x = bx + n!(); run.as_mut().unwrap().push([x, y]); }
            "V" => { y = by + n!(); run.as_mut().unwrap().push([x, y]); }
            "Q" | "C" => {
                let (mut kx, mut ky) = (bx + n!(), by + n!());
                let (ex, ey) = if up == "C" { let (k2x, k2y, ex, ey) = (bx + n!(), by + n!(), bx + n!(), by + n!()); kx = (3.0 * (kx + k2x) - x - ex) / 4.0; ky = (3.0 * (ky + k2y) - y - ey) / 4.0; (ex, ey) } else { (bx + n!(), by + n!()) };
                flush(&mut out, &mut run); out.push(Move::Curve([x, y], [kx, ky], [ex, ey])); x = ex; y = ey; run = Some(vec![[x, y]]);
            }
            _ => return fail(format!("\"{cmd}\" is not a path command this pen draws (M L H V Q C Z)")),
        }
    }
    flush(&mut out, &mut run);
    Ok(out)
}
/// an object -> (ink, move) in drawing order: d, o, dim, hot; ink "" is the thing's own
pub fn object_moves(o: &Value, name: &str) -> R<Vec<(String, Move)>> {
    let Some(m) = o.as_object() else { return Err(format!("object \"{name}\": {{ d, o, dim, hot }}")) };
    if let Some(bad) = m.keys().find(|k| !["d", "o", "dim", "hot"].contains(&k.as_str())) { return Err(format!("object \"{name}\": \"{bad}\" is not one of d, o, dim, hot")); }
    let mut out = Vec::new();
    if let Some(d) = m.get("d") { for mv in path_moves(d, name)? { out.push((String::new(), mv)); } }
    if let Some(rs) = m.get("o") {
        let Some(rs) = rs.as_array() else { return Err(format!("object \"{name}\": o is a list of circles")) };
        for r in rs {
            let ok = r.as_array().filter(|a| (3..=4).contains(&a.len()) && a[..3].iter().all(|v| v.as_f64().map_or(false, f64::is_finite)) && (a.len() == 3 || a[3] == "dim" || a[3] == "hot"));
            let Some(a) = ok else { return Err(format!("object \"{name}\": a circle is [cx, cy, r] or [cx, cy, r, 'dim' | 'hot']")) };
            out.push((a.get(3).and_then(|v| v.as_str()).unwrap_or("").to_string(), Move::Ring(a[0].as_f64().unwrap(), a[1].as_f64().unwrap(), a[2].as_f64().unwrap())));
        }
    }
    for k in ["dim", "hot"] { if let Some(d) = m.get(k) { for mv in path_moves(d, name)? { out.push((k.to_string(), mv)); } } }
    Ok(out)
}

fn width_of(size: &str) -> Option<f64> {
    match size { "full" => Some(W), "half" => Some((W - GAP) / 2.0), "third" => Some((W - 2.0 * GAP) / 3.0), "twothirds" => Some(W - (W - 2.0 * GAP) / 3.0 - GAP), _ => None }
}
fn size_of(form: &str) -> &'static str { match form { "quantity" | "fail" | "loop" | "stack" => "half", _ => "full" } }
fn height_of(form: &str) -> Option<f64> {
    Some(match form { "flow" => 120.0, "change" => 190.0, "timeline" => 130.0, "territory" => 210.0, "compare" => 250.0, "zoom" => 220.0, "fail" => 120.0,
        "loop" => 250.0, "scene" => 160.0, "multiples" => 130.0, "note" => 44.0, "graph" => 250.0, "hero" => 360.0, _ => return None })
}
fn fields(form: &str) -> &'static [&'static str] {
    match form {
        "flow" => &["steps", "via", "hotEdges"], "change" => &["before", "after", "op", "unit"], "quantity" => &["items", "label", "scale", "unit", "base"], "timeline" => &["events", "unit", "scale"],
        "territory" => &["regions", "cross"], "compare" => &["left", "right", "join", "rows"], "zoom" => &["whole", "focus", "inside"], "fail" => &["at", "steps", "broken", "label", "side"],
        "loop" => &["steps", "label"], "stack" => &["layers", "top", "bottom"], "scene" => &["things", "links", "continue", "spacing"], "multiples" => &["n", "odd", "oddLabel", "labels", "shape", "label"],
        "note" => &["text"], "graph" => &["nodes", "edges"], "hero" => &["thing", "callouts"], _ => &[],
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Rect { pub x: f64, pub y: f64, pub w: f64, pub h: f64, below: Option<f64> }
fn rect(x: f64, y: f64, w: f64, h: f64) -> Rect { Rect { x, y, w, h, below: None } }

type R<T = ()> = Result<T, String>;
/// the first of about, more, sources that is not what a thing (or a beat) may carry there
fn unknowing(o: &Map<String, Value>) -> Option<(&'static str, &'static str)> {
    for (k, what) in [("about", "a sentence or two"), ("more", "a story id or a path to one"), ("sources", "a list of where its claims come from")] {
        let Some(x) = o.get(k) else { continue };
        let wrong = if k == "sources" { !x.as_array().map_or(false, |a| a.iter().all(|s| s.as_str().map_or(false, |s| !s.is_empty()))) } else { !x.as_str().map_or(false, |s| !s.is_empty()) };
        if wrong { return Some((k, what)); }
    }
    None
}
fn g<'v>(v: &'v Value, k: &str) -> Option<&'v Value> { v.get(k) }
/// String(v) as a template literal writes it: undefined and null by name
fn tmpl(v: Option<&Value>) -> String { match v { None => "undefined".into(), Some(Value::Null) => "null".into(), v => words(v) } }
/// `a || b` for a name
fn either(a: Option<&Value>, b: Option<&Value>) -> String { if truthy(a) { tmpl(a) } else { tmpl(b) } }
fn ink_or(v: Option<&Value>, dflt: &str) -> String { if truthy(v) { words(v) } else { dflt.into() } }

// A scene owns the centres and gaps available to its next spoken beats.
struct Scene<'a> {
    items: &'a [Value],
    marks: Vec<bool>,
    lanes: Vec<bool>,
    focused: bool,
}

struct L<'s> {
    story: &'s Value,
    cmds: Vec<Value>, things: Vec<(String, Rect)>,
    x: f64, y: f64, row_h: f64, boards: bool, board: i64, bx: f64, by: f64,
    saying: String, beat_no: usize, cues: Option<&'s Map<String, Value>>, line_dur: f64, cued: bool,
    placed: Vec<String>, bad: bool,
    route_size: f64,      // final field pixels, shared by outgoing and return labels
    kept: Vec<String>,      // every name a beat registers, in order: a grown beat scales its own
}

impl<'s> L<'s> {
    fn r1(&mut self, v: f64) -> f64 { if !v.is_finite() { self.bad = true; return 0.0; } js::r1(v) }
    fn pt(&mut self, p: [f64; 2]) -> Value { json!([self.r1(p[0]), self.r1(p[1])]) }
    fn o(c: &str, w: f64) -> Map<String, Value> {
        let mut r = Map::new(); if !c.is_empty() && c != "ink" { r.insert("c".into(), json!(c)); } if w != 0.0 && !w.is_nan() { r.insert("w".into(), json!(w)); } r
    }
    fn get(&self, name: &str) -> Option<Rect> { self.things.iter().find(|(k, _)| k == name).map(|(_, r)| *r) }
    fn keep(&mut self, id: &str, t: Rect) -> Rect {
        if !id.is_empty() { if let Some(e) = self.things.iter_mut().find(|(k, _)| k == id) { e.1 = t } else { self.things.push((id.into(), t)) } self.kept.push(id.into()); } t
    }
    fn turn(&mut self) {
        self.board += 1; self.bx = (self.board % 2) as f64 * 1340.0; self.by = (self.board / 2) as f64 * 806.0;
        self.x = LEFT; self.y = TOP; self.row_h = 0.0; self.cmds.push(json!(["view", self.bx, self.by, 1340, 806]));
    }
    fn num(&self, v: Option<&Value>, what: &str) -> R<f64> { let n = js::num(v); if !n.is_finite() { return Err(format!("{what}: not a number ({})", tmpl(v))); } Ok(n) }
    fn list<'v>(&self, v: Option<&'v Value>, what: &str) -> R<&'v Vec<Value>> {
        match v { Some(Value::Array(a)) if !a.is_empty() => Ok(a), _ => Err(format!("{what}: needs a list")) }
    }
    fn item(&self, v: &Value) -> R<Value> {
        let o = match v { Value::Object(o) => o, Value::Array(a) if !a.is_empty() => return Err(format!("beat {}: a thing has the field \"0\", which nothing reads (a thing takes: {})", self.beat_no, THING.join(", "))), _ => return Ok(json!({ "label": v })) };
        if let Some(bad) = o.keys().find(|k| !THING.contains(&k.as_str())) { return Err(format!("beat {}: a thing has the field \"{bad}\", which nothing reads (a thing takes: {})", self.beat_no, THING.join(", "))); }
        if let Some((k, what)) = unknowing(o) { return Err(format!("beat {}: a thing's \"{k}\" must be {what}{}", self.beat_no, if k == "sources" { " (strings)" } else { "" })); }
        if let Some(is) = o.get("is") { if !is.as_str().map_or(false, |s| !s.trim().is_empty()) { return Err(format!("beat {}: a thing's \"is\" names a thing drawn elsewhere on the sheet", self.beat_no)); } }
        Ok(v.clone())
    }

    // ---- the pen, in field pixels
    fn line(&mut self, pts: &[[f64; 2]], c: &str, w: f64) { let p: Vec<Value> = pts.iter().map(|&q| self.pt(q)).collect(); self.cmds.push(json!(["line", p, Self::o(c, w)])); }
    fn curve(&mut self, a: [f64; 2], k: [f64; 2], b: [f64; 2], c: &str, w: f64) { let (a, k, b) = (self.pt(a), self.pt(k), self.pt(b)); self.cmds.push(json!(["curve", a, k, b, Self::o(c, w)])); }
    fn arrow(&mut self, a: [f64; 2], b: [f64; 2], c: &str, bow: f64) { let (a, b) = (self.pt(a), self.pt(b)); let mut o = Self::o(c, 0.0); o.insert("bow".into(), json!(bow)); self.cmds.push(json!(["arrow", a, b, o])); }
    fn bx(&mut self, x: f64, y: f64, w: f64, h: f64, c: &str, lw: f64) { let v = [self.r1(x), self.r1(y), self.r1(w), self.r1(h)]; self.cmds.push(json!(["box", v[0], v[1], v[2], v[3], Self::o(c, lw)])); }
    fn fit(s: &str, size: f64, max_w: f64) -> f64 { max(14.0, min(size, max_w / max(1.0, js::ulen(s) * EM))) }
    fn tw(s: &str, size: f64) -> f64 { js::ulen(s) * size * EM }
    fn text(&mut self, s: String, tx: f64, cy: f64, size: f64, c: &str) {
        let (x, y, sz) = (self.r1(tx), self.r1(cy + size * 0.35), self.r1(size));
        let mut o = Map::new(); o.insert("size".into(), json!(sz)); o.extend(Self::o(c, 0.0));
        self.cmds.push(json!(["text", x, y, s, o]));
    }
    /// text centred on (cx, cy), shrunk to max_w; returns its size
    fn say(&mut self, s: &str, cx: f64, cy: f64, size: f64, c: &str, max_w: f64) -> f64 {
        if s.is_empty() { return 0.0; } let size = Self::fit(s, size, if max_w != 0.0 && !max_w.is_nan() { max_w } else { W });
        self.text(s.into(), cx - Self::tw(s, size) / 2.0, cy, size, c); size
    }
    fn say_left(&mut self, s: &str, lx: f64, cy: f64, size: f64, c: &str, max_w: f64) -> f64 {
        if s.is_empty() { return 0.0; } let size = Self::fit(s, size, if max_w != 0.0 && !max_w.is_nan() { max_w } else { W });
        self.text(s.into(), lx, cy, size, c); size
    }
    fn circle(&mut self, cx: f64, cy: f64, r: f64, c: &str, w: f64) {      // eight quadratic arcs: a hand's circle
        let k = r / (PI / 8.0).cos();
        for i in 0..8 {
            let a0 = (i as f64 - 2.0) * PI / 4.0; let a1 = a0 + PI / 4.0; let am = a0 + PI / 8.0;
            self.curve([cx + r * a0.cos(), cy + r * a0.sin()], [cx + k * am.cos(), cy + k * am.sin()], [cx + r * a1.cos(), cy + r * a1.sin()], c, w);
        }
    }
    fn head(&mut self, b: [f64; 2], ang: f64, c: &str) { for t in [0.5, -0.5] { self.line(&[[b[0] - 20.0 * (ang + t).cos(), b[1] - 20.0 * (ang + t).sin()], b], c, 0.0); } }
    fn cross(&mut self, cx: f64, cy: f64, s: f64) { self.line(&[[cx - s, cy - s], [cx + s, cy + s]], "hot", 6.0); self.line(&[[cx + s, cy - s], [cx - s, cy + s]], "hot", 6.0); }
    fn link(&mut self, a: Rect, b: Rect, c: &str, label: Option<&Value>, lc: &str, bow: f64) {
        let lift = if bow != 0.0 && !bow.is_nan() { bow } else { 0.0 };
        let (mut p, mut q) = (edge(a, centre(b)), edge(b, centre(a))); let up = (q[0] - p[0]).abs() >= (q[1] - p[1]).abs();
        if lift != 0.0 { p[1] = a.y - 6.0; q[1] = b.y - 6.0; p[0] = a.x + a.w / 2.0; q[0] = b.x + b.w / 2.0; }
        // an arc ends pointing down into its box, not along the chord: its head follows the curve where it arrives
        if lift != 0.0 { let m = [(p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0 - lift]; self.curve(p, m, q, c, 0.0); self.head(q, (q[1] - m[1]).atan2(q[0] - m[0]), c); }
        else { self.arrow(p, q, c, if up { 6.0 } else { 0.0 }); }
        if truthy(label) {
            let s = words(label); let lcol = if !lc.is_empty() { lc } else if !c.is_empty() { c } else { "meta" };
            self.say(&s, (p[0] + q[0]) / 2.0 + if up { 0.0 } else { 14.0 + Self::tw(&s, 20.0) / 2.0 }, (p[1] + q[1]) / 2.0 - if lift != 0.0 { lift / 2.0 - 22.0 } else if up { 22.0 } else { 0.0 }, 20.0, lcol, max(90.0, (q[0] - p[0]).abs() * 0.6));
        }
    }
    /// `on`: the part lands on the page as the voice says its words
    fn cue(&mut self, v: &Value) -> R {
        let Some(on) = v.as_object().and_then(|o| o.get("on")) else { return Ok(()) };
        let want = words(Some(on)); let lower = self.saying.to_lowercase(); let wl = want.to_lowercase();
        let i = match lower.find(&wl) { Some(b) if !want.is_empty() => lower[..b].encode_utf16().count() as f64, _ => {
            let head: String = self.saying.chars().take(50).collect(); return Err(format!("beat {}: on \"{}\" is not in what the beat says (\"{head}…\")", self.beat_no, words(Some(on))));
        } };
        self.cued = true;
        let at = self.cues.and_then(|c| c.get(&wl)).map(|a| js::num(Some(a)));
        let f = match at { Some(a) if self.line_dur > 0.0 => a / self.line_dur, _ => i / js::ulen(&self.saying) };
        self.cmds.push(json!(["at", js::round(min(1.0, f) * 1000.0) / 1000.0]));
        Ok(())
    }

    // ---- symbols: a known shape reads faster than a word in a box. Each fits a w x h box at (sx, sy).
    /// a story's own objects win over the library's; a name nobody knows is drawn as a box (`known`)
    fn mine(&self, k: &str) -> Option<&'s Value> { self.story.get("objects").and_then(|o| o.as_object()).and_then(|o| o.get(k)) }
    fn known(&self, k: Option<&Value>) -> bool { k.and_then(|v| v.as_str()).map_or(false, |k| self.mine(k).is_some() || SYMS.contains(&k) || library(k).is_some()) }
    fn symbol(&mut self, kind: &str, sx: f64, sy: f64, w: f64, h: f64, c: &str) -> R {
        let cx = sx + w / 2.0;
        if self.mine(kind).is_some() || !SYMS.contains(&kind) {
            let o = match self.mine(kind) { Some(o) => o.clone(), None => library(kind).ok_or_else(|| format!("unknown object \"{kind}\""))? };
            let at = |p: [f64; 2]| [sx + p[0] * w / 100.0, sy + p[1] * h / 100.0];
            for (ink, m) in object_moves(&o, kind)? {
                let col = if ink.is_empty() { c } else { ink.as_str() };
                match m {
                    Move::Line(pts) => { let p: Vec<[f64; 2]> = pts.into_iter().map(at).collect(); self.line(&p, col, 0.0); }
                    Move::Curve(a, k, b) => self.curve(at(a), at(k), at(b), col, 0.0),
                    Move::Ring(x, y, r) => { let p = at([x, y]); self.circle(p[0], p[1], r * w / 100.0, col, 0.0); }
                }
            }
            return Ok(());
        }
        match kind {
            "db" => { let e = h * 0.14; self.curve([sx, sy + e], [cx, sy - e], [sx + w, sy + e], c, 0.0); self.curve([sx, sy + e], [cx, sy + 3.0 * e], [sx + w, sy + e], c, 0.0); self.line(&[[sx, sy + e], [sx, sy + h - e]], c, 0.0); self.line(&[[sx + w, sy + e], [sx + w, sy + h - e]], c, 0.0); self.curve([sx, sy + h - e], [cx, sy + h + e], [sx + w, sy + h - e], c, 0.0); }
            "page" => { let f = min(w, h) * 0.25; self.line(&[[sx, sy], [sx + w - f, sy], [sx + w, sy + f], [sx + w, sy + h], [sx, sy + h], [sx, sy - 4.0]], c, 0.0); self.line(&[[sx + w - f, sy], [sx + w - f, sy + f], [sx + w, sy + f]], c, 0.0); for (i, k) in [0.42, 0.6, 0.78].into_iter().enumerate() { self.line(&[[sx + w * 0.18, sy + h * k], [sx + w * if i == 2 { 0.6 } else { 0.82 }, sy + h * k]], "dim", 3.0); } }
            "person" => { let r = h * 0.17; self.circle(cx, sy + r + 2.0, r, c, 0.0); self.line(&[[cx, sy + 2.0 * r + 6.0], [cx, sy + h * 0.68]], c, 0.0); self.line(&[[cx - w * 0.3, sy + h * 0.45], [cx + w * 0.3, sy + h * 0.45]], c, 0.0); self.line(&[[cx - w * 0.25, sy + h], [cx, sy + h * 0.68], [cx + w * 0.25, sy + h]], c, 0.0); }
            "server" => { let u = h / 3.0; for i in 0..3 { let i = i as f64; self.line(&[[sx, sy + i * u + 3.0], [sx + w, sy + i * u + 3.0], [sx + w, sy + (i + 1.0) * u - 3.0], [sx, sy + (i + 1.0) * u - 3.0], [sx, sy + i * u - 1.0]], c, 0.0); self.line(&[[sx + w * 0.14, sy + (i + 0.5) * u], [sx + w * 0.22, sy + (i + 0.5) * u]], "hot", 5.0); } }
            "cloud" => { let b = sy + h * 0.8; self.curve([sx + w * 0.12, b], [sx - w * 0.1, sy + h * 0.45], [sx + w * 0.3, sy + h * 0.4], c, 0.0); self.curve([sx + w * 0.3, sy + h * 0.4], [sx + w * 0.45, sy - h * 0.1], [sx + w * 0.68, sy + h * 0.32], c, 0.0); self.curve([sx + w * 0.68, sy + h * 0.32], [sx + w * 1.08, sy + h * 0.3], [sx + w * 0.88, b], c, 0.0); self.line(&[[sx + w * 0.88, b], [sx + w * 0.12, b]], c, 0.0); }
            "lock" => { let t = sy + h * 0.45; self.line(&[[sx, t], [sx + w, t], [sx + w, sy + h], [sx, sy + h], [sx, t - 4.0]], c, 0.0); self.curve([sx + w * 0.22, t], [sx + w * 0.22, sy - h * 0.15], [sx + w * 0.5, sy + 2.0], c, 0.0); self.curve([sx + w * 0.5, sy + 2.0], [sx + w * 0.78, sy - h * 0.15], [sx + w * 0.78, t], c, 0.0); self.line(&[[sx + w / 2.0, t + h * 0.18], [sx + w / 2.0, t + h * 0.36]], "hot", 6.0); }
            "chip" => { let i = min(w, h) * 0.2; self.line(&[[sx + i, sy + i], [sx + w - i, sy + i], [sx + w - i, sy + h - i], [sx + i, sy + h - i], [sx + i, sy + i - 4.0]], c, 0.0); for k in 1..=3 { let k = k as f64; let fx = sx + i + (w - 2.0 * i) * k / 4.0; let fy = sy + i + (h - 2.0 * i) * k / 4.0; self.line(&[[fx, sy], [fx, sy + i - 4.0]], c, 3.0); self.line(&[[fx, sy + h - i + 4.0], [fx, sy + h]], c, 3.0); self.line(&[[sx, fy], [sx + i - 4.0, fy]], c, 3.0); self.line(&[[sx + w - i + 4.0, fy], [sx + w, fy]], c, 3.0); } }
            "meter" => { let by = sy + h * 0.85; let r = min(w / 2.0, h * 0.8); self.curve([cx - r, by], [cx, by - r * 1.95], [cx + r, by], c, 0.0); self.line(&[[cx - r, by], [cx + r, by]], c, 0.0); self.line(&[[cx, by], [cx + r * 0.55, by - r * 0.7]], "hot", 6.0); }
            "phone" => { let pw = min(w, h * 0.55); let px = sx + (w - pw) / 2.0; self.line(&[[px, sy], [px + pw, sy], [px + pw, sy + h], [px, sy + h], [px, sy - 4.0]], c, 0.0); self.line(&[[px + pw * 0.35, sy + h * 0.88], [px + pw * 0.65, sy + h * 0.88]], c, 3.0); }
            "laptop" => { self.line(&[[sx + w * 0.12, sy + h * 0.72], [sx + w * 0.12, sy], [sx + w * 0.88, sy], [sx + w * 0.88, sy + h * 0.72]], c, 0.0); self.line(&[[sx, sy + h], [sx + w * 0.12, sy + h * 0.72], [sx + w * 0.88, sy + h * 0.72], [sx + w, sy + h], [sx - 4.0, sy + h]], c, 0.0); }
            "key" => { let r = min(w, h) * 0.22; let cy = sy + h / 2.0; self.circle(sx + r + 2.0, cy, r, c, 0.0); self.line(&[[sx + 2.0 * r + 4.0, cy], [sx + w, cy]], c, 0.0); self.line(&[[sx + w * 0.72, cy], [sx + w * 0.72, cy + h * 0.2]], c, 0.0); self.line(&[[sx + w * 0.9, cy], [sx + w * 0.9, cy + h * 0.26]], c, 0.0); }
            "packet" => { let ph = min(h, w * 0.7); let py = sy + (h - ph) / 2.0; self.line(&[[sx, py], [sx + w, py], [sx + w, py + ph], [sx, py + ph], [sx, py - 4.0]], c, 0.0); self.line(&[[sx, py], [sx + w / 2.0, py + ph * 0.5], [sx + w, py]], c, 3.0); }
            _ => return Err(format!("unknown symbol \"{kind}\" (one of {})", SYMS.join(", "))),
        }
        Ok(())
    }
    /// one thing: a symbol with its label under it, or a box with its label inside; where it sits
    fn thing(&mut self, t: &Value, cx: f64, cy: f64, bw: f64, bh: f64, c: &str) -> R<Rect> {
        self.cue(t)?; let t = self.item(t)?;
        let col = if truthy(g(&t, "hot")) { "hot".to_string() } else if truthy(g(&t, "c")) { words(g(&t, "c")) } else if truthy(g(&t, "is")) { "dim".into() } else { c.to_string() };
        let label = words(g(&t, "label")); let id = if truthy(g(&t, "id")) { words(g(&t, "id")) } else { label.clone() };
        if self.known(g(&t, "sym")) {
            let s = min(bw, bh - 30.0); let (sx, sy) = (cx - s / 2.0, cy - bh / 2.0);
            self.symbol(&words(g(&t, "sym")), sx, sy, s, s, &col)?; self.say(&label, cx, sy + s + 22.0, 22.0, &col, bw + 30.0);
            return Ok(self.keep(&id, rect(sx, sy, s, s)));
        }
        self.bx(cx - bw / 2.0, cy - bh / 2.0, bw, bh, &col, 0.0); self.say(&label, cx, cy, 28.0, &col, bw - 18.0);
        Ok(self.keep(&id, rect(cx - bw / 2.0, cy - bh / 2.0, bw, bh)))
    }

    // ---- the strategies: each draws one beat in its region
    fn flow(&mut self, steps: &[Value], via: &[Value], hot_edges: bool, c: &str, r: Rect) -> R {
        let n = steps.len() as f64; let gap = if via.iter().any(|v| truthy(Some(v))) { 110.0 } else { 76.0 };
        let mut sym = false; for s in steps { if self.known(g(&self.item(s)?, "sym")) { sym = true; } }
        let bw = min(230.0, (r.w - (n - 1.0) * gap) / n); let bh = min(if sym { 120.0 } else { 78.0 }, r.h - 10.0); let cy = r.y + r.h / 2.0;
        let x0 = r.x + (r.w - (n * bw + (n - 1.0) * gap)) / 2.0; let mut at: Vec<Rect> = vec![];
        for (i, s) in steps.iter().enumerate() {
            let t = self.thing(s, x0 + i as f64 * (bw + gap) + bw / 2.0, cy, bw, bh, c)?;
            if i > 0 {
                let a = at[i - 1]; let it = self.item(s)?; let prev = self.item(&steps[i - 1])?;
                self.link(a, t, if truthy(g(&it, "hot")) && hot_edges { "hot" } else { "dim" }, via.get(i - 1), "", 0.0);
                let name = format!("{}>{}", either(g(&prev, "id"), g(&prev, "label")), either(g(&it, "id"), g(&it, "label")));
                self.keep(&name, rect((a.x + a.w + t.x) / 2.0 - 10.0, cy - 10.0, 20.0, 20.0));
            }
            at.push(t);
        }
        Ok(())
    }
    fn change(&mut self, b: &Value, r: Rect) -> R {
        let empty = json!({}); let sw = (r.w - 170.0) / 2.0;
        let sides = [g(b, "before").filter(|v| truthy(Some(v))).unwrap_or(&empty), g(b, "after").filter(|v| truthy(Some(v))).unwrap_or(&empty)];
        let mut all = vec![]; for s in sides { all.extend(self.list(g(s, "items"), "change items")?.iter()); }
        let numeric = all.iter().all(|v| v.is_object() && g(v, "value").map_or(false, |x| x != &json!("") && js::num(Some(x)).is_finite()));
        let mut top_v = 1.0; if numeric { top_v = f64::NEG_INFINITY; for v in &all { let it = self.item(v)?; top_v = max(top_v, self.num(g(&it, "value"), "change value")?); } }
        for (k, s) in sides.into_iter().enumerate() {
            let sx = r.x + k as f64 * (sw + 170.0); let c = if k > 0 { ink_or(g(b, "c"), "ink") } else { "dim".into() };
            let items = self.list(g(s, "items"), "change items")?; let n = items.len() as f64;
            self.cue(s)?;
            self.say(&words(g(s, "label")), sx + sw / 2.0, r.y + 14.0, 24.0, if k > 0 { "meta" } else { "dim" }, sw);
            if k == 1 { let (ax, ay) = (r.x + sw + 25.0, r.y + r.h / 2.0 + 8.0); self.arrow([ax, ay], [ax + 120.0, ay], "hot", 18.0); self.say(&words(g(b, "op")), ax + 60.0, ay - 34.0, 24.0, "hot", 160.0); }
            let top = r.y + 40.0; let bot = r.y + r.h - if numeric { 30.0 } else { 0.0 }; let cw = min(if numeric { 110.0 } else { 230.0 }, sw / n);
            for (i, v) in items.iter().enumerate() {
                let v = self.item(v)?; let cx = sx + (sw - n * cw) / 2.0 + (i as f64 + 0.5) * cw; let col = if truthy(g(&v, "hot")) { "hot".to_string() } else { c.clone() };
                if numeric {
                    self.cue(&v)?;
                    let h = (bot - top) * self.num(g(&v, "value"), "change value")? / top_v;
                    self.line(&[[cx, bot], [cx, bot - max(4.0, h)]], &col, min(26.0, cw * 0.5));
                    let unit = if truthy(g(b, "unit")) { format!(" {}", words(g(b, "unit"))) } else { String::new() };
                    let lab = if g(&v, "label").is_none() { format!("{}{unit}", tmpl(g(&v, "value"))) } else { words(g(&v, "label")) };
                    self.say(&lab, cx, bot + 22.0, 20.0, &col, cw - 4.0);
                } else { self.thing(&v, cx, (top + bot) / 2.0, cw - 14.0, min(64.0, bot - top), &col)?; }
            }
        }
        Ok(())
    }
    fn quantity(&mut self, b: &Value, r: Rect) -> R {
        let items: Vec<Value> = self.list(g(b, "items"), "quantity.items")?.iter().map(|v| self.item(v)).collect::<R<_>>()?;
        let n = items.len() as f64; let vals: Vec<f64> = items.iter().map(|v| self.num(g(v, "value"), "quantity value")).collect::<R<_>>()?;
        let pos: Vec<f64> = vals.iter().copied().filter(|&v| v > 0.0).collect();
        let log = if truthy(g(b, "scale")) { g(b, "scale") == Some(&json!("log")) } else { pos.len() == items.len() && js::max_of(pos.iter().copied()) / js::min_of(pos.iter().copied()) > 1000.0 };
        // `base`: the axis starts there, so a small difference between large numbers shows; the start is written under it
        let base = if !log && g(b, "base").is_some() { self.num(g(b, "base"), "quantity.base")? } else { 0.0 };
        if base != 0.0 && !(base < js::min_of(vals.iter().copied())) { return Err(format!("beat {}: quantity.base ({}) must be below the smallest value", self.beat_no, num_str(base))); }
        let lo = if log { js::min_of(pos.iter().copied()).log10() - 0.5 } else { base }; let hi = if log { js::max_of(pos.iter().copied()).log10() } else { js::max_of(vals.iter().copied()) };
        let label = truthy(g(b, "label"));
        let row_h = (r.h - if label { 34.0 } else { 0.0 } - if log { 24.0 } else { 0.0 }) / n; let lab_w = min(r.w * 0.32, 210.0); let val_w = min(150.0, r.w * 0.25); let x0 = r.x + lab_w; let x1 = r.x + r.w - val_w;
        let mut y0 = r.y; if label { self.say_left(&words(g(b, "label")), r.x, r.y + 12.0, 22.0, "meta", r.w); y0 += 34.0; }
        let unit = if truthy(g(b, "unit")) { format!(" {}", words(g(b, "unit"))) } else { String::new() };
        for (i, v) in items.iter().enumerate() {
            self.cue(v)?;
            let cy = y0 + (i as f64 + 0.5) * row_h; let col = if truthy(g(v, "hot")) { "hot".to_string() } else { ink_or(g(v, "c"), "ink") };
            let f = if log { (max(vals[i], 1e-9).log10() - lo) / (hi - lo) } else if base != 0.0 { (vals[i] - base) / (hi - base) } else { vals[i] / if hi != 0.0 && !hi.is_nan() { hi } else { 1.0 } };
            self.say_left(&words(g(v, "label")), r.x, cy, 24.0, &col, lab_w - 14.0);
            let end = x0 + max(8.0, (x1 - x0) * f);
            self.line(&[[x0, cy], [end, cy]], &col, min(14.0, row_h * 0.3));
            let show = if truthy(g(v, "show")) { words(g(v, "show")) } else { format!("{}{unit}", num_str(vals[i])) };
            self.say_left(&show, end + 12.0, cy, 22.0, &col, val_w + (x1 - end) - 16.0);
            let id = if truthy(g(v, "id")) { words(g(v, "id")) } else if g(v, "label").is_some() { tmpl(g(v, "label")) } else { String::new() };
            self.keep(&id, rect(x0, cy - 10.0, end - x0, 20.0));
        }
        if log { self.say_left("(each step to the right is 10× more)", x0, y0 + n * row_h + 6.0, 16.0, "dim", x1 - x0); }
        if base != 0.0 {
            let by = y0 + n * row_h; self.line(&[[x0 - 6.0, by - 2.0], [x0 + 6.0, by - 14.0]], "dim", 2.5); self.line(&[[x0 - 6.0, by + 8.0], [x0 + 6.0, by - 4.0]], "dim", 2.5);
            self.say_left(&format!("(from {}{unit})", num_str(base)), x0 + 14.0, by + 4.0, 16.0, "dim", x1 - x0);
        }
        Ok(())
    }
    fn timeline(&mut self, b: &Value, r: Rect) -> R {
        let ev: Vec<Value> = self.list(g(b, "events"), "timeline.events")?.iter().map(|v| self.item(v)).collect::<R<_>>()?;
        // `scale: "log"` spaces events by the logarithm of `at`, for mixed scales (20 minutes, then 10 hours)
        let log = g(b, "scale") == Some(&json!("log"));
        let ats: Vec<f64> = ev.iter().map(|e| { let a = self.num(g(e, "at"), "timeline at")?; if log && !(a > 0.0) { return Err(format!("beat {}: a log timeline needs every at above 0", self.beat_no)); } Ok(if log { a.log10() } else { a }) }).collect::<R<_>>()?;
        let (lo, hi) = (js::min_of(ats.iter().copied()), js::max_of(ats.iter().copied()));
        let ay = r.y + r.h * 0.5; let x0 = r.x + 40.0; let x1 = r.x + r.w - 100.0;
        let xof = |a: f64| x0 + (if hi > lo { (a - lo) / (hi - lo) } else { 0.5 }) * (x1 - x0);
        self.arrow([r.x, ay], [r.x + r.w, ay], "dim", 0.0);
        let unit = if truthy(g(b, "unit")) { format!(" {}", words(g(b, "unit"))) } else { String::new() };
        let (mut last_right, mut flip) = (-1e9, false);
        for (i, e) in ev.iter().enumerate() {
            self.cue(e)?;
            let ex = xof(ats[i]); let col = if truthy(g(e, "hot")) { "hot" } else { "ink" }; let s = words(g(e, "label")); let size = 24.0; let wide = Self::tw(&s, size);
            flip = if ex - wide / 2.0 < last_right + 16.0 { !flip } else { false };
            if truthy(g(e, "hot")) { self.circle(ex, ay, 9.0, "hot", 5.0) } else { self.line(&[[ex, ay - 12.0], [ex, ay + 12.0]], col, 0.0) }
            self.say(&s, ex, if flip { ay + 64.0 } else { ay - 36.0 }, size, col, (x1 - x0) / max(2.0, ev.len() as f64 - 1.0) * 1.6);
            if g(e, "when").is_some() {      // "20 min" keeps its own unit: the beat's is added only after a bare number
                let w = words(g(e, "when")); let bare = { let d = w.strip_prefix('-').unwrap_or(&w); !d.is_empty() && d.chars().all(|c| c.is_ascii_digit() || c == '.' || c == ',') };
                self.say(&format!("{}{}", tmpl(g(e, "when")), if bare { unit.as_str() } else { "" }), ex, if flip { ay + 90.0 } else { ay + 30.0 }, 18.0, "dim", 120.0);
            }
            if !flip { last_right = ex + wide / 2.0; }
            let id = if truthy(g(e, "id")) { words(g(e, "id")) } else { s.clone() };
            self.keep(&id, rect(ex - 12.0, ay - 12.0, 24.0, 24.0));
        }
        if log { self.say_left("(each step to the right is 10× later)", r.x, r.y + r.h - 8.0, 16.0, "dim", r.w); }
        Ok(())
    }
    fn territory(&mut self, b: &Value, r: Rect) -> R {
        let regions = self.list(g(b, "regions"), "territory.regions")?; let n = regions.len() as f64; let gp = 60.0; let rw = (r.w - (n - 1.0) * gp) / n;
        let c = words(g(b, "c"));
        for (k, rg) in regions.iter().enumerate() {
            self.cue(rg)?;
            let rx = r.x + k as f64 * (rw + gp); let hot = truthy(g(rg, "hot"));
            self.line(&[[rx, r.y], [rx + rw, r.y], [rx + rw, r.y + r.h], [rx, r.y + r.h], [rx, r.y - 4.0]], if hot { "hot" } else { "dim" }, 2.5);
            self.say_left(&words(g(rg, "label")), rx + 14.0, r.y + 22.0, 22.0, if hot { "hot" } else { "meta" }, rw - 28.0);
            let none = vec![]; let items = g(rg, "items").and_then(|v| v.as_array()).unwrap_or(&none); let m = items.len() as f64;
            let iw = min(150.0, (rw - 40.0) / max(1.0, m) - 20.0);
            for (i, t) in items.iter().enumerate() {
                let sym = self.known(g(&self.item(t)?, "sym"));
                self.thing(t, rx + (rw / m) * (i as f64 + 0.5), r.y + 44.0 + (r.h - 54.0) / 2.0, iw, min(if sym { 110.0 } else { 64.0 }, r.h - 70.0), &c)?;
            }
            let id = if truthy(g(rg, "id")) { words(g(rg, "id")) } else if g(rg, "label").is_some() { tmpl(g(rg, "label")) } else { String::new() };
            self.keep(&id, rect(rx, r.y, rw, r.h));
        }
        let cross: Vec<Value> = match g(b, "cross") { Some(Value::Array(a)) => a.clone(), Some(v) if truthy(Some(v)) => vec![v.clone()], _ => vec![] };
        for x in &cross {
            self.cue(x)?;
            let (a, z) = (self.get(&tmpl(g(x, "from"))), self.get(&tmpl(g(x, "to"))));
            let (Some(a), Some(z)) = (a, z) else { return Err(format!("territory.cross: no thing \"{}\"", if a.is_some() { tmpl(g(x, "to")) } else { tmpl(g(x, "from")) })) };
            let c = ink_or(g(x, "c"), "hot");
            self.link(a, z, &c, g(x, "label"), &c, if truthy(g(x, "over")) { 70.0 } else { 0.0 });
        }
        Ok(())
    }
    fn compare(&mut self, b: &Value, r: Rect) -> R {
        if g(b, "join") == Some(&json!("table")) { return self.table(b, r); }
        let empty = json!({}); let cols = [g(b, "left").filter(|v| truthy(Some(v))).unwrap_or(&empty), g(b, "right").filter(|v| truthy(Some(v))).unwrap_or(&empty)]; let cw = (r.w - 80.0) / 2.0;
        self.line(&[[r.x + r.w / 2.0, r.y + 6.0], [r.x + r.w / 2.0, r.y + r.h - 6.0]], "dim", 2.0);
        for (k, col) in cols.into_iter().enumerate() {
            let steps = self.list(g(col, "steps"), "compare steps")?; let n = steps.len() as f64; let cx = r.x + k as f64 * (cw + 80.0) + cw / 2.0; let stack = g(b, "join") == Some(&json!("stack"));
            self.say(&words(g(col, "label")), cx, r.y + 14.0, 28.0, "meta", cw);
            let gap = if stack { 6.0 } else { 38.0 }; let bh = min(58.0, (r.h - 44.0 - (n - 1.0) * gap) / n); let bw = min(cw * 0.8, 340.0); let mut prev: Option<Rect> = None;
            let c = words(g(col, "c"));
            for (i, s) in steps.iter().enumerate() {
                let t = self.thing(s, cx, r.y + 44.0 + i as f64 * (bh + gap) + bh / 2.0, bw, bh, &c)?;
                if let (Some(p), false) = (prev, stack) { self.arrow([cx, p.y + p.h + 4.0], [cx, t.y - 4.0], "dim", 0.0); }
                prev = Some(t);
            }
        }
        Ok(())
    }
    /// compare as rows: the same attribute side by side, no arrows; `rows` names each row
    fn table(&mut self, b: &Value, r: Rect) -> R {
        let empty = json!({}); let cols = [g(b, "left").filter(|v| truthy(Some(v))).unwrap_or(&empty), g(b, "right").filter(|v| truthy(Some(v))).unwrap_or(&empty)];
        let sides = [self.list(g(cols[0], "steps"), "compare steps")?.clone(), self.list(g(cols[1], "steps"), "compare steps")?.clone()];
        let rows = if g(b, "rows").is_none() { None } else { Some(self.list(g(b, "rows"), "compare.rows")?.clone()) };
        let n = sides[0].len().max(sides[1].len()) as f64; let rw = if rows.is_some() { min(260.0, r.w * 0.28) } else { 0.0 }; let cw = (r.w - rw) / 2.0;
        let rh = (r.h - 44.0) / n; let size = min(30.0, rh * 0.5);
        for (k, c) in cols.iter().enumerate() { self.say(&words(g(c, "label")), r.x + rw + (k as f64 + 0.5) * cw, r.y + 14.0, 28.0, "meta", cw - 20.0); }
        self.line(&[[r.x, r.y + 36.0], [r.x + r.w, r.y + 36.0]], "dim", 2.0);
        for i in 0..n as usize {
            let cy = r.y + 44.0 + (i as f64 + 0.5) * rh;
            if let Some(row) = rows.as_ref().and_then(|rs| rs.get(i)) { self.say_left(&words(Some(row)), r.x + 8.0, cy, size * 0.85, "meta", rw - 16.0); }
            for k in 0..2 {
                let Some(st) = sides[k].get(i) else { continue };
                let v = self.item(st)?; let label = words(g(&v, "label")); let cx = r.x + rw + (k as f64 + 0.5) * cw; self.cue(&v)?;
                let col = if truthy(g(&v, "hot")) { "hot".to_string() } else if truthy(g(&v, "c")) { words(g(&v, "c")) } else { ink_or(g(cols[k], "c"), "ink") };
                let sz = self.say(&label, cx, cy, size, &col, cw - 24.0); let w = Self::tw(&label, sz);
                let id = if truthy(g(&v, "id")) { words(g(&v, "id")) } else { label.clone() };
                self.keep(&id, rect(cx - w / 2.0, cy - sz * 0.75, w, sz * 1.5));
            }
            if (i as f64) < n - 1.0 { self.line(&[[r.x, cy + rh / 2.0], [r.x + r.w, cy + rh / 2.0]], "dim", 1.5); }
        }
        Ok(())
    }
    fn zoom(&mut self, b: &Value, r: Rect) -> R {
        let empty = json!({}); let whole = g(b, "whole").filter(|v| truthy(Some(v))).unwrap_or(&empty);
        let parts = self.list(g(whole, "parts"), "zoom.whole.parts")?; let n = parts.len() as f64;
        let fo = js::num(g(b, "focus")); let f = max(0.0, min(n - 1.0, if fo != 0.0 && !fo.is_nan() { fo } else { 0.0 }));
        let ww = r.w * 0.52; let cr = min(r.h / 2.0 - 8.0, r.w * 0.2); let ccx = r.x + r.w - cr - 10.0; let ccy = r.y + r.h / 2.0;
        self.line(&[[r.x, r.y + 30.0], [r.x + ww, r.y + 30.0], [r.x + ww, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y + 26.0]], "dim", 2.5);
        self.say_left(&words(g(whole, "label")), r.x + 14.0, r.y + 12.0, 24.0, "meta", ww);
        let pw = min(150.0, (ww - 30.0) / n - 16.0); let ph = min(64.0, r.h - 90.0); let mut fp = None;
        for (i, p) in parts.iter().enumerate() {
            let focus = i as f64 == f;
            let p = if focus { let mut it = self.item(p)?; it.as_object_mut().map(|o| o.insert("hot".into(), json!(true))); it } else { p.clone() };
            let t = self.thing(&p, r.x + 15.0 + (ww - 30.0) / n * (i as f64 + 0.5), r.y + 30.0 + (r.h - 30.0) / 2.0, pw, ph, "")?;
            if focus { fp = Some(t); }
        }
        let fp = fp.ok_or("zoom.focus: not one of the parts")?;
        self.line(&[[fp.x + fp.w + 6.0, fp.y], [ccx - cr * 0.5, ccy - cr * 0.87]], "dim", 2.0); self.line(&[[fp.x + fp.w + 6.0, fp.y + fp.h], [ccx - cr * 0.5, ccy + cr * 0.87]], "dim", 2.0);
        self.circle(ccx, ccy, cr, "hot", 5.0);
        let inside = g(b, "inside").filter(|v| truthy(Some(v))).unwrap_or(&empty); let none = vec![];
        let rows: Vec<String> = g(inside, "items").and_then(|v| v.as_array()).unwrap_or(&none).iter().map(|v| self.item(v).map(|it| words(g(&it, "label")))).collect::<R<_>>()?;
        let has = truthy(g(inside, "label")); let extra = if has { 1.0 } else { 0.0 };
        let lh = min(34.0, (cr * 1.5) / (rows.len() as f64 + extra)); let mut ly = ccy - (rows.len() as f64 + extra - 1.0) * lh / 2.0;
        if has { self.say(&words(g(inside, "label")), ccx, ly, 24.0, "hot", cr * 1.6); ly += lh; }
        for s in rows { self.say(&s, ccx, ly, 22.0, "ink", cr * 1.7); ly += lh; }
        let id = if truthy(g(b, "id")) { words(g(b, "id")) } else if g(inside, "label").is_some() { tmpl(g(inside, "label")) } else { String::new() };
        self.keep(&id, rect(ccx - cr, ccy - cr, 2.0 * cr, 2.0 * cr));
        Ok(())
    }
    fn fail(&mut self, b: &Value, r: Option<Rect>) -> R {
        let t = if let Some(at) = g(b, "at") {
            let name = tmpl(Some(at));
            self.get(&name).ok_or_else(|| format!("fail.at: nothing drawn yet is called \"{name}\" (ids so far: {})", self.things.iter().map(|(k, _)| k.as_str()).collect::<Vec<_>>().join(", ")))?
        } else {
            let r = r.unwrap(); let steps = self.list(g(b, "steps"), "fail.steps")?.clone(); let br = js::num(g(b, "broken"));
            let k = max(1.0, min(steps.len() as f64 - 1.0, if br != 0.0 && !br.is_nan() { br } else { 1.0 }));
            let ki = k as usize; if k.fract() != 0.0 || ki >= steps.len() { return Err("fail.broken: which step, from 1".into()); }
            let marked: Vec<Value> = steps.iter().enumerate().map(|(i, s)| if i == ki { let mut it = self.item(s)?; it.as_object_mut().map(|o| o.insert("hot".into(), json!(true))); Ok(it) } else { Ok(s.clone()) }).collect::<R<_>>()?;
            self.flow(&marked, &[], false, "", rect(r.x, r.y, r.w, r.h - 40.0))?;
            let (a, z) = (self.item(&steps[ki - 1])?, self.item(&steps[ki])?);
            let hop = self.get(&format!("{}>{}", either(g(&a, "id"), g(&a, "label")), either(g(&z, "id"), g(&z, "label")))).ok_or("fail: the broken hop was not drawn")?;
            let zb = self.get(&either(g(&z, "id"), g(&z, "label"))).ok_or("fail: the broken step was not drawn")?;
            // a symbol's label hangs under it: the fail's label goes under that, not on it
            let mut sym = false; for x in &steps { if self.known(g(&self.item(x)?, "sym")) { sym = true; } }
            Rect { below: Some(zb.y + zb.h + 30.0 + if sym { 40.0 } else { 0.0 }), ..hop }
        };
        let (cx, cy) = (t.x + t.w / 2.0, t.y + t.h / 2.0); let s = min(26.0, max(16.0, min(t.w, t.h) * 0.35));
        self.cue(b)?;      // a fail's own `on` times the mark, not the steps before it
        self.cross(cx, cy, s);
        if truthy(g(b, "label")) {
            let below = g(b, "side") != Some(&json!("above"));
            let ly = if below { t.below.filter(|&v| v != 0.0).unwrap_or(t.y + t.h + 46.0) } else { t.y - 34.0 };
            self.say(&words(g(b, "label")), cx, ly, 26.0, "hot", if g(b, "at").is_some() { 420.0 } else { r.unwrap().w });
        }
        Ok(())
    }
    fn lp(&mut self, b: &Value, r: Rect) -> R {
        let steps: Vec<Value> = self.list(g(b, "steps"), "loop.steps")?.iter().map(|v| self.item(v)).collect::<R<_>>()?; let n = steps.len() as f64;
        let (cx, cy) = (r.x + r.w / 2.0, r.y + r.h / 2.0 + 6.0);
        let rad = min(r.h / 2.0 - 34.0, r.w / 2.0 - 130.0); let gap = min(0.5, PI / n * 0.55);
        for (i, s) in steps.iter().enumerate() {
            self.cue(s)?;
            let a = -PI / 2.0 + i as f64 * 2.0 * PI / n; let a0 = a + gap; let a1 = a + 2.0 * PI / n - gap; let am = (a0 + a1) / 2.0; let k = rad / ((a1 - a0) / 2.0).cos();
            let pp = |ang: f64, rr: f64| [cx + rr * ang.cos(), cy + rr * ang.sin()]; let col = if truthy(g(s, "hot")) { "hot" } else { "ink" };
            let (lx, ly) = (cx + (rad + 18.0) * a.cos(), cy + (rad + 18.0) * a.sin()); let c = a.cos(); let size = 24.0; let label = words(g(s, "label"));
            if c.abs() < 0.3 { self.say(&label, lx, ly + if a.sin() < 0.0 { -6.0 } else { 10.0 }, size, col, 260.0); }
            else if c > 0.0 { self.say_left(&label, lx, ly, size, col, r.x + r.w - lx); }
            else { let sz = Self::fit(&label, size, lx - r.x); self.say_left(&label, lx - Self::tw(&label, sz), ly, sz, col, lx - r.x); }
            let id = if truthy(g(s, "id")) { words(g(s, "id")) } else { label.clone() };
            self.keep(&id, rect(lx - 12.0, ly - 12.0, 24.0, 24.0));
            self.curve(pp(a0, rad), pp(am, k), pp(a1, rad), "dim", 0.0); self.head(pp(a1, rad), a1 + PI / 2.0, "dim");
        }
        if truthy(g(b, "label")) { self.say(&words(g(b, "label")), cx, cy, 24.0, "meta", rad * 1.5); }
        Ok(())
    }
    fn stack(&mut self, b: &Value, r: Rect) -> R {
        let ends = truthy(g(b, "top")) || truthy(g(b, "bottom"));
        let layers: Vec<Value> = self.list(g(b, "layers"), "stack.layers")?.iter().map(|v| self.item(v)).collect::<R<_>>()?; let n = layers.len() as f64; let gp = 8.0;
        let lh = min(56.0, (r.h - (n - 1.0) * gp) / n); let lw = min(r.w - if ends { 190.0 } else { 0.0 }, 520.0); let lx = if ends { r.x } else { r.x + (r.w - lw) / 2.0 };
        for (i, l) in layers.iter().enumerate() {
            self.cue(l)?; let ly = r.y + i as f64 * (lh + gp); let hot = truthy(g(l, "hot"));
            self.bx(lx, ly, lw, lh, if hot { "hot" } else { "dim" }, if hot { 6.0 } else { 3.0 });
            self.say(&words(g(l, "label")), lx + lw / 2.0, ly + lh / 2.0, 26.0, if hot { "hot" } else { "ink" }, lw - 30.0);
            let id = if truthy(g(l, "id")) { words(g(l, "id")) } else if g(l, "label").is_some() { tmpl(g(l, "label")) } else { String::new() };
            self.keep(&id, rect(lx, ly, lw, lh));
        }
        if ends {
            let ax = lx + lw + 26.0; self.arrow([ax, r.y + n * (lh + gp) - gp], [ax, r.y], "dim", 0.0);
            self.say_left(&words(g(b, "top")), ax + 14.0, r.y + 12.0, 20.0, "dim", 150.0); self.say_left(&words(g(b, "bottom")), ax + 14.0, r.y + n * (lh + gp) - gp - 12.0, 20.0, "dim", 150.0);
        }
        Ok(())
    }
    fn continue_scene(&mut self, b: &Value, scene: &mut Scene) -> R {
        let prefix = format!("beat {} (scene.continue)", self.beat_no);
        for k in ["things", "links", "spacing", "size", "h", "grow", "board", "heading", "count", "tag", "c"] {
            if b.get(k).is_some() { return Err(format!("{prefix}: put {k} on the opening scene")); }
        }
        let items = scene.items;
        let resolve = |l: &Self, name: Option<&Value>| -> R<(usize, Rect)> {
            let name = name.and_then(Value::as_str).unwrap_or("");
            let mut found = items.iter().enumerate().filter(|(_, t)| {
                if t.is_string() { t.as_str() == Some(name) }
                else { either(t.get("id"), t.get("label")) == name }
            });
            let err = || format!("{prefix}: expected one scene symbol named {name}");
            let (i, t) = found.next().ok_or_else(err)?;
            if name.is_empty() || found.next().is_some() { return Err(err()); }
            let r = l.get(name).ok_or_else(err)?;
            if !l.known(t.get("sym")) || r.w < 60.0 { return Err(format!("{prefix}: {name} needs a symbol at least 60 px wide")); }
            Ok((i, r))
        };
        for a in self.list(b.get("continue"), "scene.continue")? {
            let obj = a.as_object().ok_or_else(|| format!("{prefix}: expected a mark, link or focus"))?;
            let mark = a.get("at").is_some();
            let keys: &[&str] = if a.get("focus").is_some() { &["focus", "on"] } else if mark { &["at", "sym", "hot", "on"] } else { &["from", "to", "label", "hot", "on"] };
            if let Some(k) = obj.keys().find(|k| !keys.contains(&k.as_str())) { return Err(format!("{prefix}: unexpected field {k}")); }
            self.cue(a)?;
            let c = if truthy(a.get("hot")) { "hot" } else { "cool" };
            if let Some(focus) = a.get("focus") {
                if !self.boards { return Err(format!("{prefix}: focus needs format 3")); }
                let names = focus.as_array().filter(|ns| ns.len() <= 2)
                    .ok_or_else(|| format!("{prefix}: focus takes up to two symbol names"))?;
                scene.focused = !names.is_empty();
                if !scene.focused {
                    self.cmds.push(json!(["view", self.bx, self.by, 1340, 806]));
                    continue;
                }
                let (i, u) = resolve(self, names.first())?;
                let (j, v) = resolve(self, names.last())?;
                let cx = (centre(u)[0] + centre(v)[0]) / 2.0;
                let cy = centre(u)[1] + if i != j { 0.13 * u.w } else { 0.0 };
                let w = if i != j { min(1340.0, max((u.x - v.x).abs() + u.w + 64.0, u.w * 2.65)) } else { u.w + 12.0 };
                let h = w * 806.0 / 1340.0;
                let left = max(self.bx, min(self.bx + 1340.0 - w, cx - w / 2.0));
                let margin = if h < 806.0 - TOP && u.y >= self.by + TOP { TOP - 8.0 } else { 0.0 };
                let top = max(self.by + margin, min(self.by + 806.0 - h, cy - h / 2.0));
                self.cmds.push(json!(["view", js::r1(left), js::r1(top), js::r1(w), js::r1(h)]));
            } else if mark {
                let (i, t) = resolve(self, a.get("at"))?;
                let p = centre(t);
                let s = t.w * 0.46;
                if !self.known(a.get("sym")) { return Err(format!("{prefix}: unknown mark")); }
                if scene.marks[i] { return Err(format!("{prefix}: already marked")); }
                scene.marks[i] = true;
                self.symbol(&words(a.get("sym")), p[0] - s / 2.0, p[1] - s / 2.0, s, s, c)?;
            } else {
                let (i, u) = resolve(self, a.get("from"))?;
                let (j, v) = resolve(self, a.get("to"))?;
                let gap = i.min(j);
                if i.abs_diff(j) != 1 { return Err(format!("{prefix}: link two neighbours")); }
                if scene.lanes[gap] { return Err(format!("{prefix}: lower lane already used")); }
                scene.lanes[gap] = true;
                let dir = j as f64 - i as f64;
                let r = u.w;
                let y = u.y + 0.72 * r;
                let x1 = centre(u)[0] + dir * (r / 2.0 + 10.0);
                let x2 = centre(v)[0] - dir * (r / 2.0 + 10.0);
                let mid = (x1 + x2) / 2.0;
                let bend = 0.34 * r;
                let width = (x2 - x1).abs();
                if width < 48.0 { return Err(format!("{prefix}: leave at least 68 px between symbols")); }
                self.curve([x1, y], [mid, y + bend], [x2, y], c, max(4.0, r / 36.0));
                self.head([x2, y], (-bend).atan2(x2 - mid), c);
                if truthy(a.get("label")) {
                    if self.route_size > 0.0 {
                        let label = a["label"].as_str().ok_or_else(|| format!("{prefix}: use a shorter link label"))?;
                        let room = min(width - 12.0, (width + r + 20.0) * 0.32 - 12.0);
                        let size = min(self.route_size, room / max(1.0, label_em(label)));
                        if size < 14.0 { return Err(format!("{prefix}: use a shorter link label")); }
                        self.caption(label, mid, y + bend + size * 0.16, size, c);
                        continue;
                    }
                    let label = a["label"].as_str().filter(|s| Self::tw(s, 14.0) <= width - 12.0)
                        .ok_or_else(|| format!("{prefix}: use a shorter link label"))?;
                    self.say(label, mid, y + bend, max(14.0, min(36.0, r * 0.18)), c, width - 12.0);
                }
            }
        }
        Ok(())
    }
    fn caption(&mut self, s: &str, cx: f64, cy: f64, size: f64, c: &str) {
        if !s.is_empty() { self.text(s.into(), cx - label_em(s) * size / 2.0, cy, size, c); }
    }

    // Keep the middle 32% of the distance between centres free for later captions.
    fn spaced_scene(&mut self, b: &Value, r: Rect, ts: &[Value], k: f64) -> R {
        if b["spacing"] != "auto" { return Err("scene.spacing: expected auto".into()); }
        let cell = r.w / ts.len() as f64;
        let links = match b.get("links") {
            None => &[][..],
            Some(Value::Array(ls)) if ls.iter().all(Value::is_object) => ls.as_slice(),
            _ => return Err("scene.spacing: expected a list of links".into()),
        };
        let names: Vec<_> = ts.iter().map(|t| ink_or(t.get("id"), &words(t.get("label")))).collect();
        for (i, t) in ts.iter().enumerate() {
            if !self.known(t.get("sym")) || names[i].is_empty() || names[..i].contains(&names[i]) {
                return Err("scene.spacing: use distinct names and known symbols".into());
            }
        }
        let widest = |items: &[Value]| items.iter().map(|t| label_em(&words(t.get("label")))).fold(1.0, f64::max);
        let name = min(min(27.0, 56.0 / k), min(cell * 0.68 / widest(ts), r.h / 6.0));
        let side = min(110.0, min(r.h - name * 2.0, cell - max(52.0, 68.0 / k)));
        let route = min(min(21.0, 44.0 / k), min(name * 0.8, (cell - side - 32.0) / widest(links)));
        if side * k < 60.0 || name * k < 18.0 || route * k < 14.0 {
            return Err("scene.spacing: shorten labels or give the row more room".into());
        }
        let rounded = self.r1(route);
        self.route_size = self.r1(rounded * k);
        let top = r.y + (r.h - side - name * 1.6) / 2.0;
        for (i, t) in ts.iter().enumerate() {
            self.cue(t)?;
            let cx = r.x + cell * (i as f64 + 0.5);
            let c = if truthy(t.get("hot")) { "hot".into() } else {
                ink_or(t.get("c"), if truthy(t.get("is")) { "dim" } else { b["c"].as_str().unwrap_or("") })
            };
            let x = cx - side / 2.0;
            self.symbol(&words(t.get("sym")), x, top, side, side, &c)?;
            self.caption(&words(t.get("label")), cx, top + side + name, name, &c);
            self.keep(&names[i], rect(x, top, side, side));
        }
        let mut used = vec![false; ts.len()];
        for l in links {
            self.cue(l)?;
            let index = |key: &str| names.iter().position(|n| l[key] == *n);
            let err = || "scene.spacing: use one link per neighbouring pair".to_string();
            let (i, j) = (index("from").ok_or_else(err)?, index("to").ok_or_else(err)?);
            let gap = i.min(j);
            if i.abs_diff(j) != 1 || used[gap] { return Err(err()); }
            used[gap] = true;
            let hot = truthy(l.get("hot"));
            self.link(self.get(&names[i]).ok_or_else(err)?, self.get(&names[j]).ok_or_else(err)?,
                      if hot { "hot" } else { "dim" }, None, "", 0.0);
            self.caption(&words(l.get("label")), r.x + cell * (gap + 1) as f64,
                         top + side / 2.0 - route * 1.15, route, if hot { "hot" } else { "meta" });
        }
        Ok(())
    }
    fn scene(&mut self, b: &Value, r: Rect, k: f64) -> R {
        let ts: Vec<Value> = self.list(g(b, "things"), "scene.things")?.iter().map(|v| self.item(v)).collect::<R<_>>()?; let n = ts.len() as f64;
        if b.get("spacing").is_some() { return self.spaced_scene(b, r, &ts, k); }
        let cw = r.w / n; let s = min(110.0, min(r.h - 40.0, cw - 60.0)); let c = words(g(b, "c"));
        for (i, t) in ts.iter().enumerate() {
            let sym = self.known(g(t, "sym"));
            self.thing(t, r.x + cw * (i as f64 + 0.5), r.y + (r.h - 30.0) / 2.0 + 4.0, if sym { s + 30.0 } else { min(200.0, cw - 70.0) }, if sym { s + 30.0 } else { 70.0 }, &c)?;
        }
        let none = vec![]; let names: Vec<String> = ts.iter().map(|t| either(g(t, "id"), g(t, "label"))).map(|s| if s == "undefined" { String::new() } else { s }).collect();
        for l in g(b, "links").and_then(|v| v.as_array()).unwrap_or(&none) {
            self.cue(l)?;
            let (a, z) = (self.get(&tmpl(g(l, "from"))), self.get(&tmpl(g(l, "to"))));
            let (Some(a), Some(z)) = (a, z) else { return Err(format!("scene.links: no thing \"{}\"", if a.is_some() { tmpl(g(l, "to")) } else { tmpl(g(l, "from")) })) };
            let hot = truthy(g(l, "hot"));
            // a link between things that are not neighbours arcs over the ones between
            let (ia, iz) = (names.iter().position(|n| *n == words(g(l, "from"))), names.iter().position(|n| *n == words(g(l, "to"))));
            let lift = match (ia, iz) { (Some(a), Some(z)) if a.abs_diff(z) > 1 => 50.0, _ => 0.0 };
            self.link(a, z, if hot { "hot" } else { "dim" }, g(l, "label"), if hot { "hot" } else { "meta" }, lift);
        }
        Ok(())
    }
    fn multiples(&mut self, b: &Value, r: Rect) -> R {
        let n = max(1.0, min(40.0, js::round(self.num(g(b, "n"), "multiples.n")?))) as usize;
        let odd: Vec<f64> = match g(b, "odd") { None => vec![], Some(Value::Array(a)) => a.iter().map(js::f).collect(), Some(v) => vec![js::f(v)] };
        let is_odd = |i: usize| odd.contains(&(i as f64));
        let none = vec![]; let labels = g(b, "labels").and_then(|v| v.as_array()).unwrap_or(&none);
        let per_row = if n > 16 { (n as f64 / 2.0).ceil() as usize } else { n }; let rows = (n as f64 / per_row as f64).ceil();
        let cap_h = if truthy(g(b, "label")) { 34.0 } else { 0.0 }; let odd_label = truthy(g(b, "oddLabel"));
        let shape = words(g(b, "shape")); let shaped = self.known(g(b, "shape")); let base = either(g(b, "id"), Some(&json!("copy")));
        let under = if shaped && !labels.is_empty() { 24.0 } else { 0.0 };      // labels under symbols take a line of each row
        let cell = min(110.0, min(r.w / per_row as f64, (r.h - cap_h - if odd_label { 30.0 } else { 0.0 } - rows * under) / rows));
        let sz = cell * 0.7; let x0 = r.x + (r.w - per_row as f64 * cell) / 2.0; let bottom = r.y + rows * cell + rows * under;
        for i in 0..n {
            let cx = x0 + ((i % per_row) as f64 + 0.5) * cell; let cy = r.y + ((i / per_row) as f64 + 0.5) * cell + (i / per_row) as f64 * under; let col = if is_odd(i) { "hot" } else { "dim" };
            if shaped { self.symbol(&shape, cx - sz / 2.0, cy - sz / 2.0, sz, sz, col)?; }
            else { self.bx(cx - sz / 2.0, cy - sz / 2.0, sz, sz, col, if is_odd(i) { 6.0 } else { 3.0 }); }
            self.keep(&format!("{base}{}", i + 1), rect(cx - sz / 2.0, cy - sz / 2.0, sz, sz));
            if let Some(l) = labels.get(i) {      // a label may be a thing, with a card of its own
                let lab = self.item(l)?; self.cue(&lab)?;
                self.say(&words(g(&lab, "label")), cx, if shaped { cy + sz / 2.0 + 14.0 } else { cy }, if shaped { 20.0 } else { 22.0 }, if is_odd(i) || truthy(g(&lab, "hot")) { "hot" } else { "ink" }, if shaped { cell - 6.0 } else { sz - 8.0 });
                if g(&lab, "id").is_some() { self.keep(&tmpl(g(&lab, "id")), rect(cx - sz / 2.0, cy - sz / 2.0, sz, sz)); }
            }
            if is_odd(i) && odd_label { self.say(&words(g(b, "oddLabel")), cx, bottom + 14.0, 22.0, "hot", max(160.0, cell * 2.0)); }
        }
        if truthy(g(b, "label")) { self.say(&words(g(b, "label")), r.x + r.w / 2.0, bottom + if odd_label { 46.0 } else { 16.0 }, 22.0, "meta", r.w); }
        Ok(())
    }
    /// what can happen next: nodes in columns, each one right of what leads to it; an edge back arcs over the top
    fn graph(&mut self, b: &Value, r: Rect) -> R {
        let nodes: Vec<Value> = self.list(g(b, "nodes"), "graph.nodes")?.iter().map(|v| self.item(v)).collect::<R<_>>()?;
        let name = |t: &Value| if truthy(g(t, "id")) { words(g(t, "id")) } else { words(g(t, "label")) };
        let mut idx: Vec<(String, usize)> = vec![];
        for (i, t) in nodes.iter().enumerate() { let k = name(t); if let Some(e) = idx.iter_mut().find(|(n, _)| *n == k) { e.1 = i } else { idx.push((k, i)) } }
        let find = |k: &str| idx.iter().find(|(n, _)| n == k).map(|(_, i)| *i);
        // an edge to a node listed earlier goes back (a retry, a loop): nodes are listed in reading order
        struct E { e: Value, a: usize, z: usize, back: bool }
        let mut edges: Vec<E> = vec![];
        for e in self.list(g(b, "edges"), "graph.edges")? {
            let Some(o) = e.as_object() else { return Err(format!("beat {}: graph.edges: each edge is {{ from, to, label, hot, on }}", self.beat_no)) };
            if let Some(bad) = o.keys().find(|k| !["from", "to", "label", "hot", "on"].contains(&k.as_str())) {
                return Err(format!("beat {}: a graph edge has the field \"{bad}\", which nothing reads (an edge takes: from, to, label, hot, on)", self.beat_no));
            }
            let (a, z) = (find(&words(g(e, "from"))), find(&words(g(e, "to"))));
            let (Some(a), Some(z)) = (a, z) else { return Err(format!("beat {}: graph.edges: no node \"{}\"", self.beat_no, if a.is_none() { tmpl(g(e, "from")) } else { tmpl(g(e, "to")) })) };
            if a == z { return Err(format!("beat {}: graph.edges: \"{}\" points at itself", self.beat_no, tmpl(g(e, "from")))); }
            edges.push(E { e: e.clone(), a, z, back: z < a });
        }
        let n = nodes.len(); let mut col = vec![0usize; n]; let mut row = vec![0usize; n]; let mut count: Vec<usize> = vec![];
        for i in 0..n {
            for d in &edges { if !d.back && d.z == i { col[i] = col[i].max(col[d.a] + 1); } }
            if count.len() <= col[i] { count.resize(col[i] + 1, 0); } row[i] = count[col[i]]; count[col[i]] += 1;
        }
        let cols = count.len() as f64; let rows = *count.iter().max().unwrap() as f64;
        let lane = if edges.iter().any(|d| d.back || col[d.z] as f64 - col[d.a] as f64 > 1.0) { 70.0 } else { 0.0 };
        let gap = if edges.iter().any(|d| !d.back && truthy(g(&d.e, "label"))) { 110.0 } else { 76.0 };
        let bw = min(230.0, (r.w - (cols - 1.0) * gap) / cols); let cell_h = (r.h - lane) / rows;
        let sym = nodes.iter().any(|t| self.known(g(t, "sym")));
        let bh = min(if sym { 120.0 } else { 78.0 }, cell_h - 34.0); let x0 = r.x + (r.w - (cols * bw + (cols - 1.0) * gap)) / 2.0;
        let c = words(g(b, "c")); let mut at: Vec<Rect> = vec![]; let mut done = vec![false; edges.len()];
        for i in 0..n {
            let cy = r.y + lane + (r.h - lane) / 2.0 + (row[i] as f64 - (count[col[i]] as f64 - 1.0) / 2.0) * cell_h;
            let t = self.thing(&nodes[i], x0 + col[i] as f64 * (bw + gap) + bw / 2.0, cy, bw, bh, &c)?; at.push(t);
            for (k, d) in edges.iter().enumerate() {      // each edge as soon as both its ends are drawn
                if done[k] || d.a > i || d.z > i { continue; } done[k] = true; self.cue(&d.e)?;
                let (p, q) = (at[d.a], at[d.z]); let arc = d.back || col[d.z] as f64 - col[d.a] as f64 > 1.0;
                let full = if arc { max(40.0, 2.0 * (min(p.y, q.y) - r.y - 16.0)) } else { 0.0 };
                // an arc's name sits under its top; when the arc is too narrow there for the words, the name goes above and the arc is drawn lower
                let named = arc && truthy(g(&d.e, "label")) && Self::tw(&words(g(&d.e, "label")), 20.0) / 2.0 + 8.0 > (q.x + q.w / 2.0 - p.x - p.w / 2.0).abs() / 2.0 * (24.0 / full).sqrt();
                let lift = if named { max(40.0, full - 56.0) } else { full };
                let hot = truthy(g(&d.e, "hot"));
                self.link(p, q, if hot { "hot" } else { "dim" }, if named { None } else { g(&d.e, "label") }, if hot { "hot" } else { "meta" }, lift);
                if named { let s = words(g(&d.e, "label")); self.say(&s, (p.x + p.w / 2.0 + q.x + q.w / 2.0) / 2.0, min(p.y, q.y) - 6.0 - lift / 2.0 - 18.0, 20.0, if hot { "hot" } else { "meta" }, max(90.0, (q.x - p.x).abs() * 0.6)); }
                let (mx, my) = if arc { ((p.x + p.w / 2.0 + q.x + q.w / 2.0) / 2.0, min(p.y, q.y) - 6.0 - lift / 2.0) } else { ((centre(p)[0] + centre(q)[0]) / 2.0, (centre(p)[1] + centre(q)[1]) / 2.0) };
                let key = format!("{}>{}", name(&nodes[d.a]), name(&nodes[d.z]));
                self.keep(&key, rect(mx - 10.0, my - 10.0, 20.0, 20.0));
            }
        }
        Ok(())
    }
    /// one thing drawn large, with callouts pointing at its parts (`at`: [x, y] on the thing, 0 to 100)
    fn hero(&mut self, b: &Value, r: Rect) -> R {
        let Some(t) = g(b, "thing") else { return Err(format!("beat {}: hero.thing: the one thing to draw", self.beat_no)) };
        let calls: Vec<Value> = if g(b, "callouts").is_none() { vec![] } else { self.list(g(b, "callouts"), "hero.callouts")?.iter().map(|v| self.item(v)).collect::<R<_>>()? };
        let s = min(r.h - 40.0, r.w * 0.42); let (ox, oy) = (r.x + (r.w - s) / 2.0, r.y);
        if calls.len() > 6 { return Err(format!("beat {}: hero.callouts: at most 6 (there are {})", self.beat_no, calls.len())); }
        // the thing itself, as thing() draws one, with its name written large under it
        self.cue(t)?; let t = self.item(t)?;
        let col = if truthy(g(&t, "hot")) { "hot".to_string() } else if truthy(g(&t, "c")) { words(g(&t, "c")) } else if truthy(g(&t, "is")) { "dim".into() } else { words(g(b, "c")) };
        let name = words(g(&t, "label")); let sym = self.known(g(&t, "sym"));
        if sym { self.symbol(&words(g(&t, "sym")), ox, oy, s, s, &col)?; } else { self.bx(ox, oy, s, s, &col, 0.0); }
        self.say(&name, ox + s / 2.0, if sym { oy + s + 6.0 } else { oy + s / 2.0 }, 34.0, &col, s + 80.0);
        let id = if truthy(g(&t, "id")) { words(g(&t, "id")) } else { name.clone() }; self.keep(&id, rect(ox, oy, s, s));
        // each callout goes on the side of its point, at its height, pushed apart so no two touch, kept inside the region
        let mut wh: Vec<(usize, usize, [f64; 2])> = vec![];
        for (i, cl) in calls.iter().enumerate() {
            let a = match g(cl, "at") { None => [if i % 2 == 1 { 80.0 } else { 20.0 }, 50.0], Some(Value::Array(a)) if a.len() == 2 && a.iter().all(|v| v.as_f64().map_or(false, |x| x.is_finite())) => [js::f(&a[0]), js::f(&a[1])],
                _ => return Err(format!("beat {}: a callout's \"at\" is [x, y] on the thing, 0 to 100", self.beat_no)) };
            wh.push((i, if a[0] < 50.0 { 0 } else { 1 }, [ox + a[0] * s / 100.0, oy + a[1] * s / 100.0]));
        }
        let (top, bot, apart) = (r.y + 18.0, r.y + r.h - 18.0, 52.0); let mut y = vec![0.0; calls.len()];
        for k in 0..2 {
            let mut side: Vec<&(usize, usize, [f64; 2])> = wh.iter().filter(|w| w.1 == k).collect();
            side.sort_by(|a, z| a.2[1].partial_cmp(&z.2[1]).unwrap().then(a.0.cmp(&z.0)));
            for j in 0..side.len() { y[side[j].0] = max(side[j].2[1], if j > 0 { y[side[j - 1].0] + apart } else { top }); }
            for j in (0..side.len()).rev() { y[side[j].0] = min(y[side[j].0], if j == side.len() - 1 { bot } else { y[side[j + 1].0] - apart }); }
        }
        let room = (r.w - s) / 2.0 - 60.0;
        for &(i, k, p) in &wh {
            let cl = &calls[i]; let label = words(g(cl, "label")); let col = if truthy(g(cl, "hot")) { "hot".to_string() } else { ink_or(g(cl, "c"), "ink") }; self.cue(cl)?;
            let sz = Self::fit(&label, 28.0, room); let lw = Self::tw(&label, sz); let lx = if k == 1 { ox + s + 40.0 } else { ox - 40.0 }; let tx = if k == 1 { lx + 10.0 } else { lx - 10.0 - lw };
            self.say_left(&label, tx, y[i], sz, &col, room);
            self.line(&[[lx, y[i]], p], "dim", 2.5); self.circle(p[0], p[1], 6.0, &col, 3.0);
            let id = if truthy(g(cl, "id")) { words(g(cl, "id")) } else { label.clone() };
            self.keep(&id, rect(tx, y[i] - sz * 0.75, lw, sz * 1.5));
        }
        Ok(())
    }
    fn note(&mut self, b: &Value, r: Rect) -> R {
        let size = if truthy(g(b, "size")) { js::num(g(b, "size")) } else { 28.0 };
        self.say_left(&words(g(b, "text")), r.x, r.y + r.h / 2.0, size, &ink_or(g(b, "c"), "meta"), r.w); Ok(())
    }

    // ---- the screen: each beat takes the next free region in reading order (left to right, then down)
    /// the height a beat takes when it says none
    fn natural(&self, b: &Value, form: &str) -> R<f64> {
        if let Some(h) = height_of(form) { return Ok(h); }
        Ok(if form == "quantity" { 46.0 * self.list(g(b, "items"), "quantity.items")?.len() as f64 + if truthy(g(b, "label")) { 34.0 } else { 0.0 } + 34.0 } else { 64.0 * self.list(g(b, "layers"), "stack.layers")?.len() as f64 })
    }
    fn region(&mut self, b: &Value, form: &str) -> R<Rect> {
        let size = if truthy(g(b, "size")) { words(g(b, "size")) } else { size_of(form).into() };
        let w = width_of(&size).ok_or_else(|| format!("size \"{size}\": one of full, half, third, twothirds"))?;
        let h = match g(b, "h") { Some(v) => self.num(Some(v), "h")?, None => self.natural(b, form)? };
        if self.x > LEFT && self.x + w > RIGHT + 1.0 { self.x = LEFT; self.y += self.row_h + GAP; self.row_h = 0.0; }
        let n = self.cmds.iter().filter(|c| c.get(0) == Some(&json!("say"))).count();
        if self.y + h > BOTTOM + 1.0 && self.boards && self.y > TOP { self.turn(); self.placed.clear(); }
        if self.y + h > BOTTOM + 1.0 {
            let head: String = words(g(b, "say")).chars().take(40).collect();
            return Err(format!("the story does not fit one screen: beat {n} (\"{head}\") needs {} px below y = {}, and the screen ends at {BOTTOM}. So far: {}. Beats of size \"half\" or \"third\" share a row: make some of them share, lower an \"h\", or drop a beat{}",
                num_str(js::round(h)), num_str(js::round(self.y)), self.placed.join("; "), if self.boards { "." } else { "; or say \"v\": 3, and the story goes on to a fresh board when one is full." }));
        }
        self.placed.push(format!("beat {n} {form} {size} {} px tall at y {}", num_str(js::round(h)), num_str(js::round(self.y))));
        let r = rect(self.x + self.bx, self.y + self.by, w, h); self.x += w + GAP; self.row_h = max(self.row_h, h); Ok(r)
    }
    fn draw(&mut self, b: &Value, form: &str, r: Rect, k: f64) -> R {
        match form {
            "flow" => { let none = vec![]; let steps = self.list(g(b, "steps"), "flow.steps")?.clone(); let via = g(b, "via").and_then(|v| v.as_array()).unwrap_or(&none).clone();
                self.flow(&steps, &via, g(b, "hotEdges") != Some(&json!(false)), &words(g(b, "c")), r) }
            "change" => self.change(b, r), "quantity" => self.quantity(b, r), "timeline" => self.timeline(b, r), "territory" => self.territory(b, r),
            "compare" => self.compare(b, r), "zoom" => self.zoom(b, r), "fail" => self.fail(b, Some(r)), "loop" => self.lp(b, r), "stack" => self.stack(b, r),
            "scene" => self.scene(b, r, k), "multiples" => self.multiples(b, r), "graph" => self.graph(b, r), "hero" => self.hero(b, r), _ => self.note(b, r),
        }
    }
    /// `grow`: the beat is drawn at its natural size in a smaller region, then all it drew is scaled up to fill its own
    fn grown(&mut self, b: &Value, form: &str, r: Rect) -> R {
        let gv = g(b, "grow");
        if gv.is_none() || gv == Some(&json!(false)) { return self.draw(b, form, r, 1.0); }
        let k = max(1.0, min(3.0, if gv == Some(&json!(true)) { r.h / self.natural(b, form)? } else { self.num(gv, "grow")? }));
        let (c0, t0) = (self.cmds.len(), self.kept.len());
        self.draw(b, form, rect(r.x, r.y, r.w / k, r.h / k), k)?;
        if k == 1.0 { return Ok(()); }
        let mut cmds = std::mem::take(&mut self.cmds);
        {
            let mut p = |v: &Value| -> Value { let (x, y) = (js::f(&v[0]), js::f(&v[1])); json!([self.r1(r.x + (x - r.x) * k), self.r1(r.y + (y - r.y) * k)]) };
            for c in cmds[c0..].iter_mut() {
                let Some(a) = c.as_array_mut() else { continue }; let op = a[0].as_str().unwrap_or("").to_string();
                match op.as_str() {
                    "line" => { let pts: Vec<Value> = a[1].as_array().unwrap().iter().map(|q| p(q)).collect(); a[1] = json!(pts); }
                    "curve" => { for i in 1..4 { a[i] = p(&a[i]); } }
                    "arrow" => { a[1] = p(&a[1]); a[2] = p(&a[2]); }
                    "box" | "text" => { let q = p(&json!([a[1], a[2]])); a[1] = q[0].clone(); a[2] = q[1].clone(); }
                    _ => {}
                }
            }
        }
        for c in cmds[c0..].iter_mut() {
            let a = c.as_array_mut().unwrap(); let op = a[0].as_str().unwrap_or("").to_string();
            if op == "box" { for i in 3..5 { let v = self.r1(js::f(&a[i]) * k); a[i] = json!(v); } }
            let n = a.len(); let Some(o) = a[n - 1].as_object_mut() else { continue };
            let scale = |o: &mut Map<String, Value>, key: &str, me: &mut Self| { if let Some(v) = o.get(key) { if truthy(Some(v)) { let x = me.r1(js::f(v) * k); o.insert(key.into(), json!(x)); } } };
            if op == "arrow" { if let Some(v) = o.get("bow") { let x = self.r1(js::f(v) * k); o.insert("bow".into(), json!(x)); } }
            if op == "text" { if let Some(v) = o.get("size") { let x = self.r1(js::f(v) * k); o.insert("size".into(), json!(x)); } }
            scale(o, "w", self);
        }
        self.cmds = cmds;
        let mut seen: Vec<String> = vec![];
        for name in self.kept[t0..].to_vec() {
            if seen.contains(&name) { continue; } seen.push(name.clone());
            if let Some(e) = self.things.iter_mut().find(|(n, _)| *n == name) { let t = &mut e.1; t.x = r.x + (t.x - r.x) * k; t.y = r.y + (t.y - r.y) * k; t.w *= k; t.h *= k; }
        }
        Ok(())
    }
    /// `heading`: the board's theme, at its top (beside the kicker on the first); `count` ("12 / 60"): over the beat's corner
    fn heads(&mut self, b: &Value, r: Option<Rect>) {
        if g(b, "heading").is_some() {
            let kick = if self.beat_no == 1 && truthy(self.story.get("kicker")) { Self::tw(&words(self.story.get("kicker")), 22.0) + 30.0 } else { 0.0 };
            self.say_left(&words(g(b, "heading")), LEFT + self.bx + kick, self.by + 48.0, 28.0, "meta", W * 0.7 - kick);
        }
        if let (Some(_), Some(r)) = (g(b, "count"), r) { let s = words(g(b, "count")); self.say_left(&s, r.x + r.w - Self::tw(&s, 18.0), r.y - 12.0, 18.0, "dim", 200.0); }
    }
    /// `tag` ("Security / breach / HashiCorp"): what this one beat is about, written over its picture, which moves down for it
    fn tagged(&mut self, b: &Value, r: Rect) -> Rect {
        if g(b, "tag").is_none() { return r; }
        self.say_left(&words(g(b, "tag")), r.x, r.y + 14.0, 26.0, "meta", r.w * 0.8);
        rect(r.x, r.y + 44.0, r.w, r.h - 44.0)
    }
}

fn edge(t: Rect, p: [f64; 2]) -> [f64; 2] {      // where the line from a box's centre toward p leaves the box, pushed out 10
    let (cx, cy) = (t.x + t.w / 2.0, t.y + t.h / 2.0); let (dx, dy) = (p[0] - cx, p[1] - cy);
    let s = min(if dx.abs() > 1e-6 { (t.w / 2.0) / dx.abs() } else { 1e9 }, if dy.abs() > 1e-6 { (t.h / 2.0) / dy.abs() } else { 1e9 });
    let n = js::hypot(dx, dy); let n = if n == 0.0 { 1.0 } else { n };
    [cx + dx * s + dx / n * 10.0, cy + dy * s + dy / n * 10.0]
}
fn centre(t: Rect) -> [f64; 2] { [t.x + t.w / 2.0, t.y + t.h / 2.0] }

/// beats -> pen commands
pub fn layout(story: &Value) -> Result<Vec<Value>, String> {
    let beats = match story.get("beats") { Some(Value::Array(b)) if !b.is_empty() => b, _ => return Err("a beat story needs beats: [...]".into()) };
    let mut l = L { story, cmds: vec![], things: vec![], x: LEFT, y: TOP, row_h: 0.0, boards: js::num(story.get("v")) >= 3.0, board: 0, bx: 0.0, by: 0.0,
        saying: String::new(), beat_no: 0, cues: None, line_dur: 0.0, cued: false, placed: vec![], bad: false, route_size: 0.0, kept: vec![] };
    if story.get("objects").map_or(false, |o| !o.is_object()) { return Err("objects: { name: { d, o, dim, hot } }".into()); }
    let mut scene: Option<Scene> = None;
    for (i, b) in beats.iter().enumerate() {
        let form = b.get("form").and_then(|f| f.as_str()).filter(|f| FORMS.contains(f)).ok_or_else(|| format!("beat {}: form must be one of {}", i + 1, FORMS.join(", ")))?;
        if let Some(bad) = b.as_object().unwrap().keys().find(|k| !EVERY.contains(&k.as_str()) && !fields(form).contains(&k.as_str())) {
            return Err(format!("beat {} ({form}): the field \"{bad}\" is not one it reads ({form} takes: {}; every beat: {})", i + 1, fields(form).join(", "), EVERY.join(", ")));
        }
        if let Some((k, what)) = b.as_object().and_then(unknowing) { return Err(format!("beat {}: its \"{k}\" must be {what}{}", i + 1, if k == "sources" { " (strings)" } else { "" })); }
        l.cmds.push(json!(["say"])); l.saying = words(b.get("say")); l.beat_no = i + 1; l.cued = false;
        let vl = l.story.get("voice").and_then(|v| v.get("lines")).and_then(|v| v.get(i));
        l.cues = vl.and_then(|v| v.get("cues")).and_then(|c| c.as_object()).filter(|_| true);
        l.line_dur = vl.map_or(0.0, |v| js::num(v.get("end")) - js::num(v.get("start")));
        if truthy(b.get("board")) { if !l.boards { return Err(format!("beat {}: a new board needs format 3: say \"v\": 3", i + 1)); } if i > 0 { l.turn(); l.placed.clear(); } }
        let continuing = form == "scene" && b.get("continue").is_some();
        if !continuing { l.route_size = 0.0; }
        if !continuing && scene.as_ref().map_or(false, |s| s.focused) && !truthy(b.get("board")) {
            l.cmds.push(json!(["view", l.bx, l.by, 1340, 806]));
        }
        if form != "fail" { l.cue(b)?; }
        if i == 0 && truthy(story.get("kicker")) { l.say_left(&words(story.get("kicker")), LEFT, 48.0, if form == "scene" && b["spacing"] == "auto" && b.get("heading").is_none() { 34.0 } else { 22.0 }, "dim", W); }
        if continuing {
            let active = scene.as_mut().ok_or_else(|| format!("beat {} (scene.continue): needs a preceding scene on this board", i + 1))?;
            l.continue_scene(b, active)?;
        } else if form == "fail" && b.get("at").is_some() { l.heads(b, None); l.fail(b, None)?; }
        else { let r = l.region(b, form)?; l.heads(b, Some(r)); let r = l.tagged(b, r); l.grown(b, form, r)?; }
        if !continuing {
            scene = if form == "scene" && beats.get(i + 1).map_or(false, |n| n["form"] == "scene" && n.get("continue").is_some()) {
                let items = l.list(b.get("things"), "scene.things")?;
                Some(Scene { items, focused: false, marks: vec![false; items.len()], lanes: vec![false; items.len()] })
            } else { None };
        }
        if truthy(b.get("hold")) && !l.cued { let h = l.num(b.get("hold"), "hold")?; l.cmds.push(json!(["pause", h])); }
        if l.bad { return Err("a beat gave a number that is not one".into()); }
    }
    if l.board > 0 && story.get("land") != Some(&json!(false)) { let h = (l.board / 2 + 1) * 806; l.cmds.push(json!(["at", 1])); l.cmds.push(json!(["view", 0, 0, 2680, h])); }
    Ok(l.cmds)
}

/// WHAT A DRAWN THING KNOWS: the thing a name points at in the beats, by id or label (case and spacing ignored)
#[derive(Clone, Debug, PartialEq)]
pub struct Thing { pub id: String, pub label: String, pub about: Option<String>, pub more: Option<String>, pub sources: Vec<String>, pub is: Option<String> }
pub fn thing(story: &Value, name: &str) -> Option<Thing> {
    let want = js::key(name); let beats = story.get("beats")?.as_array()?; if want.is_empty() { return None; }
    let mut found: Vec<Value> = vec![];
    fn walk(v: &Value, want: &str, found: &mut Vec<Value>) {
        match v {
            Value::Array(a) => for x in a { if let Value::String(s) = x { if js::key(s) == want { found.push(json!({ "label": s })); } } else { walk(x, want, found) } },
            Value::Object(o) => {
                if o.get("label").map_or(false, |l| js::key(&tmpl(Some(l))) == want) || o.get("id").and_then(|i| i.as_str()).map_or(false, |i| js::key(i) == want)
                    || o.get("heading").and_then(|h| h.as_str()).map_or(false, |h| js::key(h) == want) { found.push(v.clone()); }
                for (k, x) in o { if k != "say" && k != "on" && k != "sources" { walk(x, want, found); } }
            }
            _ => {}
        }
    }
    walk(&Value::Array(beats.clone()), &want, &mut found);
    let weight = |t: &Value| ["about", "more", "sources"].iter().filter(|k| truthy(t.get(**k))).count();
    let best = found.iter().fold(None::<&Value>, |a, b| match a { Some(a) if weight(b) <= weight(a) => Some(a), _ => Some(b) })?;
    let s = |k: &str| best.get(k).filter(|v| truthy(Some(v))).map(|v| words(Some(v)));
    // a beat found by its heading is named by it
    let hits = |k: &str| best.get(k).map_or(false, |v| js::key(&tmpl(Some(v))) == want);
    let label = if hits("label") { tmpl(best.get("label")) } else if hits("heading") { tmpl(best.get("heading")) } else if best.get("label").is_some() { tmpl(best.get("label")) } else { tmpl(best.get("id")) };
    Some(Thing {
        id: s("id").unwrap_or_else(|| label.clone()),
        label,
        about: s("about"), more: s("more"),
        sources: best.get("sources").and_then(|v| v.as_array()).map(|a| a.iter().map(|x| words(Some(x))).collect()).unwrap_or_default(),
        is: s("is"),
    })
}

/// WHERE ANSWERS GO: a tree. One (x, y, depth) per ask, None for one drawn before 0.11 (it carries its own `slot`).
pub const BOARD_GAP: f64 = 260.0; pub const ROW_GAP: f64 = 120.0;
pub fn tree(main_w: f64, asks: &[Value], heights: &[f64]) -> Vec<Option<(f64, f64, usize)>> {
    let mut kids: Vec<(String, Vec<usize>)> = vec![]; let mut out = vec![None; asks.len()];
    for (k, a) in asks.iter().enumerate() {
        if a.is_object() && a.get("slot").is_none() {
            let p = if truthy(a.get("parent")) { words(a.get("parent")) } else { String::new() };
            match kids.iter_mut().find(|(q, _)| *q == p) { Some(e) => e.1.push(k), None => kids.push((p, vec![k])) }
        }
    }
    let ids: Vec<String> = asks.iter().map(|a| tmpl(a.get("story").and_then(|s| s.get("id")))).collect();
    fn place(parent: &str, depth: usize, kids: &[(String, Vec<usize>)], ids: &[String], heights: &[f64], main_w: f64, row: &mut f64, out: &mut Vec<Option<(f64, f64, usize)>>) {
        let Some((_, ks)) = kids.iter().find(|(p, _)| p == parent) else { return };
        for &k in ks {
            if out[k].is_some() { continue; }
            out[k] = Some((main_w + BOARD_GAP + (depth - 1) as f64 * (1340.0 + BOARD_GAP), *row, depth));
            let h = heights.get(k).copied().filter(|&h| h != 0.0 && !h.is_nan()).unwrap_or(806.0);
            *row += min(806.0, h) + ROW_GAP;
            place(&ids[k], depth + 1, kids, ids, heights, main_w, row, out);
        }
    }
    let mut row = 0.0; place("", 1, &kids, &ids, heights, main_w, &mut row, &mut out);
    out
}

/// THE LINK from a thing to its answer, as pen commands: a numbered badge on the thing, a line down the gutter, the same
/// number on the answer's board. thing: (x, y, w, h) or None; edge: the right side of what it answers; to: the board.
pub fn link(thing: Option<(f64, f64, f64, f64)>, edge: f64, to: (f64, f64), n: usize, lane: usize) -> Vec<Value> {
    let r1 = js::r1; let mut out = vec![json!(["say"]), json!(["pace", 2400])];
    let badge = |out: &mut Vec<Value>, cx: f64, cy: f64| {
        let r = 15.0; let k = r / (PI / 8.0).cos();
        for i in 0..8 {
            let a0 = (i as f64 - 2.0) * PI / 4.0; let a1 = a0 + PI / 4.0; let am = a0 + PI / 8.0;
            out.push(json!(["curve", [r1(cx + r * a0.cos()), r1(cy + r * a0.sin())], [r1(cx + k * am.cos()), r1(cy + k * am.sin())], [r1(cx + r * a1.cos()), r1(cy + r * a1.sin())], { "c": "hot", "w": 3 }]));
        }
        out.push(json!(["text", r1(cx - 6.0 * n.to_string().len() as f64), r1(cy + 7.0), n.to_string(), { "size": 20, "c": "hot" }]));
    };
    let y0 = thing.map_or(to.1 + 403.0, |t| t.1 + t.3 / 2.0); let gx = r1(to.0 - BOARD_GAP + 46.0 + (lane % 6) as f64 * 30.0); let ty = to.1 + 40.0;
    if let Some(t) = thing { badge(&mut out, t.0 + t.2 + 2.0, t.1 + 2.0); }
    out.push(json!(["line", [[r1(edge + 14.0), r1(y0)], [gx, r1(y0)], [gx, r1(ty)], [r1(to.0 - 28.0), r1(ty)]], { "c": "meta", "w": 3 }]));
    out.push(json!(["arrow", [r1(to.0 - 40.0), r1(ty)], [r1(to.0 + 4.0), r1(ty)], { "c": "meta", "bow": 0 }]));
    badge(&mut out, to.0 + 24.0, ty);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    fn err(s: Value) -> String { layout(&s).unwrap_err() }
    #[test]
    fn refuses_mistakes() {      // check.mjs section 9 to 11
        assert!(err(json!({ "beats": [{ "say": "x", "form": "pie" }] })).contains("form must be one of"));
        assert!(err(json!({ "beats": vec![json!({ "say": "x", "form": "zoom", "whole": { "parts": ["a"] } }); 5] })).contains("does not fit one screen"));
        assert!(err(json!({ "beats": [{ "say": "x", "form": "fail", "at": "nowhere" }] })).contains("nothing drawn yet is called \"nowhere\""));
        assert!(err(json!({ "beats": [{ "say": "a", "form": "quantity", "itmes": [] }] })).contains("beat 1 (quantity): the field \"itmes\" is not one it reads"));
        assert!(err(json!({ "beats": [{ "say": "a", "form": "flow", "steps": [{ "lable": "x" }, "y"] }] })).contains("a thing has the field \"lable\""));
        assert!(err(json!({ "beats": [{ "say": "a", "form": "flow", "steps": [{ "label": "x", "sources": "one" }, "y"] }] })).contains("\"sources\" must be a list"));
        assert!(err(json!({ "beats": [{ "say": "a", "form": "quantity", "items": [{ "label": "x", "value": 1, "on": "not said" }] }] })).contains("on \"not said\" is not in what the beat says"));
    }
    #[test]
    fn the_tree_places_answers() {      // check.mjs section 17
        let asks = json!([{ "to": "a", "story": { "id": "x1" } }, { "to": "b", "story": { "id": "x2" } }, { "to": "c", "parent": "x1", "story": { "id": "x3" } }, { "to": "d", "slot": 3, "story": { "id": "old" } }]);
        let t = tree(1340.0, asks.as_array().unwrap(), &[]);
        assert_eq!(t, vec![Some((1600.0, 0.0, 1)), Some((1600.0, 2.0 * 926.0, 1)), Some((1600.0 + 1600.0, 926.0, 2)), None]);
        let ys: Vec<f64> = tree(1340.0, asks.as_array().unwrap(), &[300.0, 400.0, 200.0]).iter().flatten().map(|q| q.1).collect();
        assert_eq!(ys, [0.0, 300.0 + 120.0 + 200.0 + 120.0, 300.0 + 120.0]);
        let l = link(Some((100.0, 200.0, 120.0, 60.0)), 1340.0, (1600.0, 0.0), 1, 0);
        let line = l.iter().find(|c| c[0] == "line").unwrap()[1].as_array().unwrap();
        assert!(line.iter().enumerate().all(|(i, p)| { let x = p[0].as_f64().unwrap(); if i == 0 { x >= 1340.0 } else { x >= 1340.0 && x <= 1600.0 } }));
        assert_eq!(l.iter().filter(|c| c[0] == "text").map(|c| c[3].as_str().unwrap()).collect::<Vec<_>>(), ["1", "1"]);
    }
}
