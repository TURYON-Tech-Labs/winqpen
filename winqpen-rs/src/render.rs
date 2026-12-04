// WINQ Renderer, in Rust: pen commands -> one frozen drawing, the same drawing winqpen.js's compile() makes.
// Every stroke point and every word carries the time it is drawn, so a player only moves one number (time) per
// frame. Seeded: the same commands draw the same way every time. Follows winqpen.js line for line; when that file
// changes, this one follows (tests/parity.rs says where they differ).
use crate::js::{self, hypot};
use serde_json::Value;

pub const VERSION: &str = "0.14.0";
pub const FORMAT: i64 = 3;
pub const INKS: [&str; 7] = ["ink", "dim", "meta", "hot", "cool", "hi", "rule"];
pub const GLIDE: f64 = 0.7;
pub const OPS: [&str; 11] = ["pace", "pause", "say", "at", "view", "line", "curve", "arrow", "box", "marker", "text"];
const W: f64 = 1340.0;
const H: f64 = 806.0;

pub fn ink_of(name: &str) -> f32 { INKS.iter().position(|&n| n == name).map_or(0.0, |i| i as f32) }

#[derive(Clone, Debug)]
pub struct Line { pub start: f64, pub end: f64, pub text: Option<String> }
pub fn voice_of(v: Option<&Value>) -> Option<Vec<Line>> {
    let lines = v?.get("lines")?.as_array()?;
    Some(lines.iter().map(|l| Line { start: js::num(l.get("start")), end: js::num(l.get("end")), text: l.get("text").and_then(|t| t.as_str()).map(String::from) }).collect())
}

/// one stroke for a player: its centre line, each point with the time the pen passes it
#[derive(Clone, Debug)]
pub struct Stroke { pub pts: Vec<[f32; 2]>, pub ts: Vec<f32>, pub half: f32, pub ink: f32, pub hud: bool }
/// one word: its box on the sheet (top-left, the size it was measured at) and when it is written
#[derive(Clone, Debug)]
pub struct Text { pub x: f64, pub top: f64, pub w: f64, pub h: f64, pub size: f64, pub s: String, pub t0: f64, pub t1: f64, pub ink: f32 }
#[derive(Clone, Debug)]
pub struct Track { pub t0: f64, pub t1: f64, pub pts: Vec<[f64; 2]>, pub cum: Vec<f64>, pub total: f64 }
#[derive(Clone, Debug, PartialEq)]
pub struct Hit { pub x: f64, pub y: f64, pub w: f64, pub h: f64, pub t: f64, pub s: String, pub is_box: bool }
#[derive(Clone, Copy, Debug)]
pub struct View { pub t: f64, pub d: f64, pub x: f64, pub y: f64, pub w: f64, pub h: f64, pub s: f64, pub ox: f64, pub oy: f64 }
#[derive(Clone, Debug)]
pub struct Overflow { pub s: String, pub over: &'static str, pub by: f64 }
#[derive(Clone, Copy, Debug)]
pub struct Beat { pub start: f64, pub end: f64, pub drawn: f64 }

#[derive(Clone, Debug, Default)]
pub struct Drawing {
    /// 6 floats a vertex (x, y, t, side, half, ink), one triangle strip: exactly winqpen.js's `strokes`
    pub strip: Vec<f32>,
    pub strokes: Vec<Stroke>,
    pub texts: Vec<Text>,
    pub tracks: Vec<Track>,
    pub dur: f64,
    pub hits: Vec<Hit>,
    pub overflow: Vec<Overflow>,
    pub beats: Vec<Beat>,
    pub views: Vec<View>,
    pub hud: [usize; 2],
    pub sheet: (f64, f64),
}

#[derive(Clone, Copy)]
struct Seg { f: f64, cost: f64, k: f64, t: f64 }

/// how wide the words s are at `size` px in the hand's font
pub type Measure<'a> = &'a dyn Fn(&str, f64) -> f64;

struct Pen<'a> {
    voice: Option<&'a [Line]>,
    measure: Measure<'a>,
    dry: bool, now: f64, pace: f64, seed: f64, beat: i64, k: f64, seg_start: f64, seg: usize,
    segs: Vec<Vec<Seg>>, drawn: Vec<f64>,
    d: Drawing, hits: Vec<Hit>,
}

fn opt<'v>(o: Option<&'v Value>, k: &str) -> Option<&'v Value> { o.and_then(|o| o.get(k)) }
fn col(o: Option<&Value>, dflt: &str) -> f32 {
    match opt(o, "c") { Some(v) if js::truthy(Some(v)) => ink_of(&js::words(Some(v))), _ => ink_of(dflt) }
}
fn width(o: Option<&Value>) -> f64 { let w = opt(o, "w"); if js::truthy(w) { js::num(w) } else { 4.5 } }

fn sample(ctrl: &[[f64; 2]], step: f64) -> Vec<[f64; 2]> {
    let mut out = vec![ctrl[0]];
    for i in 1..ctrl.len() {
        let (a, b) = (ctrl[i - 1], ctrl[i]);
        let n = js::max(1.0, (hypot(b[0] - a[0], b[1] - a[1]) / step).ceil());
        let n = if n.is_nan() { 1.0 } else { n } as usize;
        for k in 1..=n { out.push([a[0] + (b[0] - a[0]) * k as f64 / n as f64, a[1] + (b[1] - a[1]) * k as f64 / n as f64]); }
    }
    out
}
pub fn quad(a: [f64; 2], c: [f64; 2], b: [f64; 2], n: usize) -> Vec<[f64; 2]> {
    (0..=n).map(|i| { let t = i as f64 / n as f64; let u = 1.0 - t; [u * u * a[0] + 2.0 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2.0 * u * t * c[1] + t * t * b[1]] }).collect()
}
fn soften(ctrl: Vec<[f64; 2]>) -> Vec<[f64; 2]> {     // a pen rounds its corners
    if ctrl.len() < 3 { return ctrl; }
    let mut out = vec![ctrl[0]];
    for i in 1..ctrl.len() - 1 {
        let (p, c, n) = (ctrl[i - 1], ctrl[i], ctrl[i + 1]);
        let (lp, ln) = (hypot(c[0] - p[0], c[1] - p[1]), hypot(n[0] - c[0], n[1] - c[1]));
        let r = js::min(7.0, js::min(lp / 2.0, ln / 2.0));
        out.extend(quad([c[0] + (p[0] - c[0]) * r / lp, c[1] + (p[1] - c[1]) * r / lp], c, [c[0] + (n[0] - c[0]) * r / ln, c[1] + (n[1] - c[1]) * r / ln], 4));
    }
    out.push(ctrl[ctrl.len() - 1]);
    out
}

impl<'a> Pen<'a> {
    fn rnd(&mut self, a: f64) -> f64 { self.seed = (self.seed * 16807.0) % 2147483647.0; (self.seed / 2147483647.0 * 2.0 - 1.0) * a }

    fn emit(&mut self, pts: Vec<[f64; 2]>, c: f32, half: f64, t0: f64, dur: f64, hud: bool) -> (Vec<[f64; 2]>, Vec<f64>, f64) {
        let mut total = 0.0; let mut cum = vec![0.0];
        for i in 1..pts.len() { total += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(total); }
        let s = &mut self.d.strip; let start = s.len();
        let mut st = Stroke { pts: vec![], ts: vec![], half: half as f32, ink: c, hud };
        for (i, p) in pts.iter().enumerate() {
            let (a, b) = (pts[i.saturating_sub(1)], pts[(i + 1).min(pts.len() - 1)]);
            let (mut nx, mut ny) = (-(b[1] - a[1]), b[0] - a[0]); let n = hypot(nx, ny); let n = if n == 0.0 { 1.0 } else { n }; nx /= n; ny /= n;
            let t = t0 + (if total != 0.0 { cum[i] / total } else { 0.0 }) * dur; let o = half + 1.0;
            s.extend([(p[0] + nx * o) as f32, (p[1] + ny * o) as f32, t as f32, 1.0, half as f32, c, (p[0] - nx * o) as f32, (p[1] - ny * o) as f32, t as f32, -1.0, half as f32, c]);
            st.pts.push([p[0] as f32, p[1] as f32]); st.ts.push(t as f32);
        }
        if start > 0 {      // zero-area triangles join this stroke to the last, as winqpen.js does
            let first: Vec<f32> = s[start..start + 6].to_vec(); let last: Vec<f32> = s[start - 6..start].to_vec();
            s.splice(start..start, last.into_iter().chain(first));
        }
        self.d.strokes.push(st);
        (pts, cum, total)
    }

    fn ink(&mut self, ctrl: Vec<[f64; 2]>, c: f32, half: f64) {
        let fine = sample(&ctrl, 8.0); let phase = self.rnd(9.0);
        let b0 = self.rnd(0.5); let bow = b0 + if self.rnd(1.0) > 0.0 { 0.9 } else { -0.9 };
        let pts: Vec<[f64; 2]> = (0..fine.len()).map(|i| {
            let (a, b, p) = (fine[i.saturating_sub(1)], fine[(i + 1).min(fine.len() - 1)], fine[i]);
            let n = hypot(b[0] - a[0], b[1] - a[1]); let n = if n == 0.0 { 1.0 } else { n };
            let w = (i as f64 * 0.09 + phase).sin() * bow;
            [p[0] - (b[1] - a[1]) / n * w, p[1] + (b[0] - a[0]) / n * w]
        }).collect();
        let mut total = 0.0; for i in 1..pts.len() { total += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); }
        let dur = total / self.pace * self.k;
        if !self.dry {
            let now = self.now; let (pts, cum, total) = self.emit(pts, c, half, now, dur, false);
            self.d.tracks.push(Track { t0: now, t1: now + dur, pts, cum, total });
        }
        self.now += dur + 0.045 * self.k;
    }
    fn j(&mut self, p: [f64; 2]) -> [f64; 2] { let x = p[0] + self.rnd(2.5); [x, p[1] + self.rnd(2.5)] }

    fn line(&mut self, ctrl: Vec<[f64; 2]>, o: Option<&Value>) {
        let span = hypot(ctrl[1][0] - ctrl[0][0], ctrl[1][1] - ctrl[0][1]);
        let ctrl = if span < 30.0 { ctrl } else { ctrl.into_iter().map(|p| self.j(p)).collect() };
        self.ink(soften(ctrl), col(o, "ink"), width(o) / 2.0);
    }
    fn curve(&mut self, a: [f64; 2], c: [f64; 2], b: [f64; 2], o: Option<&Value>) { self.ink(quad(a, c, b, 24), col(o, "ink"), width(o) / 2.0); }

    fn say(&mut self) -> Result<(), String> {
        let Some(voice) = self.voice else { return Ok(()) };
        if self.dry && self.beat >= 0 { let b = self.beat as usize; let l = self.segs[b].len() - 1; self.segs[b][l].cost = self.now - self.seg_start; }
        self.beat += 1;
        let line = voice.get(self.beat as usize).ok_or("more pen.say than voiced lines")?.clone();
        if self.dry { self.segs.push(vec![Seg { f: 0.0, cost: 0.0, k: 0.0, t: 0.0 }]); self.seg_start = self.now; return Ok(()); }
        if self.beat > 0 { self.drawn.push(self.now); }
        if self.now < line.start { self.now = line.start; }
        self.seg = 0; self.k = self.segs[self.beat as usize][0].k;
        Ok(())
    }
    fn at(&mut self, f: f64) -> Result<(), String> {
        if self.voice.is_none() || self.beat < 0 { return Ok(()); }
        if !(f >= 0.0 && f <= 1.0) { return Err(format!("pen.at takes a point in the line, 0 to 1: {}", js::num_str(f))); }
        let b = self.beat as usize;
        if self.dry {
            let l = self.segs[b].len() - 1; self.segs[b][l].cost = self.now - self.seg_start;
            let lf = self.segs[b][l].f; self.segs[b].push(Seg { f: js::max(f, lf), cost: 0.0, k: 0.0, t: 0.0 }); self.seg_start = self.now; return Ok(());
        }
        self.seg += 1; let sg = self.segs[b][self.seg];
        self.now = js::max(self.now, sg.t); self.k = sg.k;
        Ok(())
    }

    fn cmd(&mut self, c: &Value) -> Result<(), String> {
        let a = c.as_array().ok_or("not a command")?;
        let name = a.first().and_then(|n| n.as_str()).unwrap_or("");
        let arg = |i: usize| a.get(i);
        let n = |i: usize| js::num(a.get(i));
        let p = |i: usize| a.get(i).map(js::pt).unwrap_or([f64::NAN; 2]);
        match name {
            "pace" => self.pace = n(1),
            "pause" => self.now += n(1) * self.k,
            "say" => self.say()?,
            "at" => self.at(n(1))?,
            "view" => {
                let (x, y, w, h) = (n(1), n(2), n(3), n(4));
                if !(w > 0.0 && h > 0.0) || !(x + y).is_finite() { return Err("pen.view takes a rectangle: x, y, w, h".into()); }
                let d = GLIDE * self.k; let sc = js::min(W / w, H / h);
                if !self.dry { self.d.views.push(View { t: self.now, d, x, y, w, h, s: sc, ox: (W - w * sc) / 2.0 - x * sc, oy: (H - h * sc) / 2.0 - y * sc }); }
                self.now += d;
            }
            "line" => {
                let pts: Vec<[f64; 2]> = arg(1).and_then(|v| v.as_array()).map(|v| v.iter().map(js::pt).collect()).unwrap_or_default();
                if pts.len() < 2 { return Err("pen.line takes two points or more".into()); }
                self.line(pts, arg(2));
            }
            "curve" => self.curve(p(1), p(2), p(3), arg(4)),
            "box" => {
                let (x, y, w, h) = (n(1), n(2), n(3), n(4));
                self.line(vec![[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y - 5.0]], arg(5));
                if !self.dry { self.hits.push(Hit { x, y, w, h, t: self.now, s: String::new(), is_box: true }); }
            }
            "arrow" => {
                let (pa, pb, o) = (p(1), p(2), arg(3));
                let bow = match opt(o, "bow") { None => 16.0, Some(v) => js::num(Some(v)) };
                self.curve(pa, [(pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0 - bow], pb, o);
                let th = (pb[1] - pa[1]).atan2(pb[0] - pa[0]);
                for t in [0.5, -0.5] { self.line(vec![[pb[0] - 24.0 * (th + t).cos(), pb[1] - 24.0 * (th + t).sin()], pb], o); }
            }
            "marker" => {
                let o = arg(5); let sv = self.pace; self.pace = 1400.0;
                let c = if js::truthy(opt(o, "c")) { col(o, "hi") } else { ink_of("hi") };
                self.ink(vec![[n(1), n(2)], [n(3), n(2)]], c, n(4) / 2.0); self.pace = sv;
            }
            "text" => {
                let (x, y, s, o) = (n(1), n(2), js::words(arg(3)), arg(4));
                let len = js::ulen(&s);
                if self.dry { self.now += (js::max(0.25, len * 0.05) + 0.06) * self.k; return Ok(()); }
                let size = if js::truthy(opt(o, "size")) { js::num(opt(o, "size")) } else { 36.0 };
                let w = (self.measure)(&s, size).ceil() + 4.0; let h = (size * 1.5).ceil();
                let dur = js::max(0.25, len * 0.05) * self.k; let (t0, t1) = (self.now, self.now + dur); let top = y - size * 1.1;
                self.d.tracks.push(Track { t0, t1, pts: vec![[x, y + 6.0], [x + w, y + 6.0]], cum: vec![0.0, w], total: w });
                if js::has_word(&s) { self.hits.push(Hit { x, y: top, w, h, t: t1, s: s.clone(), is_box: false }); }
                self.d.texts.push(Text { x, top, w, h, size, s, t0, t1, ink: col(o, "ink") });
                self.now = t1 + 0.06 * self.k;
            }
            other => return Err(format!("not a pen command: {other}")),
        }
        Ok(())
    }
    fn run(&mut self, cmds: &[Value]) -> Result<(), String> { for c in cmds { self.cmd(c)?; } Ok(()) }
}

/// pen commands -> the frozen drawing. voice: the spoken lines (each `say` starts the next one).
pub fn compile(cmds: &[Value], voice: Option<&[Line]>, measure: Measure) -> Result<Drawing, String> {
    let mut p = Pen { voice, measure, dry: voice.is_some(), now: if voice.is_some() { 0.0 } else { 0.35 }, pace: 820.0, seed: 7.0, beat: -1, k: 1.0,
        seg_start: 0.0, seg: 0, segs: vec![], drawn: vec![], d: Drawing::default(), hits: vec![] };
    if let Some(lines) = voice {
        p.run(cmds)?;
        if p.beat < 0 { if !lines.is_empty() { return Err("fewer pen.say than voiced lines".into()); } }
        else { let b = p.beat as usize; let l = p.segs[b].len() - 1; p.segs[b][l].cost = p.now - p.seg_start; }
        if (p.beat + 1) as usize != lines.len() { return Err("fewer pen.say than voiced lines".into()); }
        const LAND: f64 = 0.35;
        for (i, l) in lines.iter().enumerate() {
            let b = &mut p.segs[i]; let dur = l.end - l.start;
            for j in (1..b.len()).rev() {
                let cost = if b[j].cost != 0.0 && !b[j].cost.is_nan() { b[j].cost } else { 1e-9 };
                b[j].k = js::min(1.0, js::max(0.4, (b[j].f - b[j - 1].f) * dur / cost));
                b[j].t = l.start + b[j].f * dur + LAND - cost * b[j].k;
            }
            let room = if b.len() > 1 { js::max(0.0, b[1].t - l.start) } else { dur };
            b[0].k = js::min(2.6, js::max(0.4, room * 0.94 / b[0].cost));
        }
        p.dry = false; p.now = 0.0; p.pace = 820.0; p.seed = 7.0; p.beat = -1; p.k = 1.0;
    }
    let rule = sample(&[[44.0, 782.0], [1296.0, 782.0]], 8.0);
    p.emit(rule.clone(), ink_of("rule"), 3.0, -2.0, 1.0, true);      // the progress rule: always there
    let hud0 = p.d.strip.len() / 6;
    p.run(cmds)?;
    if voice.is_some() { p.drawn.push(p.now); }
    let dur = js::max(p.now, voice.and_then(|l| l.last()).map_or(0.0, |l| l.end)) + 0.1;
    let hud1 = p.d.strip.len() / 6;
    p.emit(rule, ink_of("hot"), 3.0, 0.0, dur, true);
    let mut d = p.d;
    d.dur = dur; d.hud = [hud0, hud1];
    d.sheet = (js::max_of(std::iter::once(W).chain(d.views.iter().map(|v| v.x + v.w))), js::max_of(std::iter::once(H).chain(d.views.iter().map(|v| v.y + v.h))));
    // a box is its label: the words drawn inside it, clickable once they are drawn. ponytail: a box around more than
    // three words is a container, not a thing, and is not clickable
    let words: Vec<Hit> = p.hits.iter().filter(|h| !h.is_box).cloned().collect();
    let within = |t: &Hit, b: &Hit| t.x + t.w / 2.0 > b.x && t.x + t.w / 2.0 < b.x + b.w && t.y + t.h / 2.0 > b.y && t.y + t.h / 2.0 < b.y + b.h;
    let all: Vec<(Hit, usize)> = p.hits.iter().filter(|h| h.is_box).map(|b| {
        let inside: Vec<&Hit> = words.iter().filter(|t| within(t, b)).collect();
        let t = inside.iter().fold(b.t, |m, w| js::max(m, w.t));
        (Hit { t, s: inside.iter().map(|w| w.s.as_str()).collect::<Vec<_>>().join(" "), ..b.clone() }, inside.len())
    }).collect();
    let mut boxes: Vec<Hit> = all.iter().filter(|(_, n)| *n >= 1 && *n <= 3).map(|(b, _)| b.clone()).collect();
    boxes.sort_by(|a, b| (b.w * b.h).partial_cmp(&(a.w * a.h)).unwrap_or(std::cmp::Ordering::Equal));
    for (b, _) in &all { for t in &words {
        if within(t, b) && (t.x < b.x || t.x + t.w > b.x + b.w || t.y + t.h * 0.2 < b.y || t.y + t.h * 0.8 > b.y + b.h) {
            d.overflow.push(Overflow { s: t.s.clone(), over: "box", by: js::round(js::max(b.x - t.x, t.x + t.w - b.x - b.w)) });
        }
    } }
    for t in &words { if t.x < 0.0 || t.x + t.w > d.sheet.0 || t.y < 0.0 || t.y + t.h > d.sheet.1 { d.overflow.push(Overflow { s: t.s.clone(), over: "field", by: js::round(js::max(-t.x, t.x + t.w - d.sheet.0)) }); } }
    if let Some(lines) = voice { d.beats = lines.iter().enumerate().map(|(i, l)| Beat { start: l.start, end: l.end, drawn: p.drawn[i] }).collect(); }
    boxes.extend(words); d.hits = boxes;
    Ok(d)
}

/// A story as JSON -> its pen commands: a { cmds } story as it is; a { beats } story laid out (unless frozen). Refuses,
/// with the reason, what this format cannot draw.
pub fn from_json(s: &Value, id: Option<&str>) -> Result<Vec<Value>, String> {
    let sid = s.get("id").and_then(|v| v.as_str());
    let name = id.or(sid).unwrap_or("undefined").to_string();
    if !s.is_object() || (id.is_some() && sid != id) { return Err(format!("not a strict story: {name}")); }
    let v = js::num(s.get("v"));
    if !(v >= 1.0) || v.floor() != v { return Err(format!("story \"{name}\" does not say its format (\"v\": {FORMAT})")); }
    if v > FORMAT as f64 { return Err(format!("story \"{name}\" needs format {}; this WINQPen ({VERSION}) draws up to format {FORMAT}", js::num_str(v))); }
    let beats = s.get("beats").map_or(false, |b| b.is_array());
    if beats && v < 2.0 { return Err(format!("story \"{name}\" has beats, which need format 2: say \"v\": 2")); }
    let cmds: Vec<Value> = match s.get("cmds") {
        Some(c) if js::truthy(Some(c)) || !beats => c.as_array().cloned().ok_or(format!("story \"{name}\" has neither cmds nor beats"))?,
        _ if beats => crate::strategy::layout(s)?,
        _ => return Err(format!("story \"{name}\" has neither cmds nor beats")),
    };
    let needs = |op: &str| match op { "at" => 2.0, "view" => 3.0, _ => 1.0 };
    let ops: Vec<&str> = OPS.iter().copied().filter(|op| needs(op) <= v).collect();
    for (i, c) in cmds.iter().enumerate() {
        let op = c.as_array().and_then(|a| a.first()).and_then(|x| x.as_str());
        if !op.map_or(false, |o| ops.contains(&o)) {
            let shown = c.as_array().map_or(c.to_string(), |a| a.first().map_or("undefined".into(), |x| x.to_string()));
            let extra = match op { Some(o) if needs(o) > 1.0 => format!(" (\"{o}\" needs format {})", needs(o)), _ => String::new() };
            return Err(format!("not a strict story: {name}: command {} is {shown}, not one of {}{extra}", i + 1, ops.join(", ")));
        }
    }
    Ok(cmds)
}

// WHEN THE PEN SHOWS: on strokes long and slow enough to follow, gliding between them (see winqpen.js's PEN).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PenRule { pub len: f64, pub dur: f64, pub speed: f64, pub glide: f64 }
pub const CALM: PenRule = PenRule { len: 60.0, dur: 0.2, speed: 1800.0, glide: 1.2 };
pub const JUMP: PenRule = PenRule { len: 60.0, dur: 0.2, speed: 1800.0, glide: 0.0 };
pub const ALWAYS: PenRule = PenRule { len: 0.0, dur: 0.0, speed: f64::INFINITY, glide: 0.0 };
pub fn pen_rule(name: &str) -> Option<PenRule> { match name { "never" => None, "jump" => Some(JUMP), "always" => Some(ALWAYS), _ => Some(CALM) } }
const LAND_IN: f64 = 0.35;

/// where the pen is at t, or None when it is lifted (or, by the rule, not shown)
pub fn tip(d: &Drawing, t: f64, rule: Option<PenRule>) -> Option<[f64; 2]> {
    let rule = rule?;
    let shows = |k: &Track| { let du = k.t1 - k.t0; k.total >= rule.len && du >= rule.dur && k.total <= rule.speed * du };
    let tr = &d.tracks; if tr.is_empty() { return None; }
    let (mut lo, mut hi) = (0usize, tr.len() - 1);
    while lo < hi { let m = (lo + hi + 1) >> 1; if tr[m].t0 <= t { lo = m } else { hi = m - 1 } }
    let k = &tr[lo];
    if t < k.t0 || t > k.t1 + 0.05 || !shows(k) {
        if rule.glide == 0.0 { return None; }
        let mut p = lo as i64; while p >= 0 && !(shows(&tr[p as usize]) && tr[p as usize].t1 <= t) { p -= 1; }
        let mut n = lo; while n < tr.len() && !(shows(&tr[n]) && tr[n].t0 > t) { n += 1; }
        if n >= tr.len() { return None; }
        let to = tr[n].pts[0]; let (from, f);
        if p >= 0 && tr[n].t0 - tr[p as usize].t1 <= rule.glide { let q = &tr[p as usize]; from = *q.pts.last().unwrap(); f = (t - q.t1) / (tr[n].t0 - q.t1); }
        else { if tr[n].t0 - t > LAND_IN { return None; } from = [to[0] + 46.0, to[1] - 60.0]; f = 1.0 - (tr[n].t0 - t) / LAND_IN; }
        let e = f * f * (3.0 - 2.0 * f); let lift = (std::f64::consts::PI * f).sin() * js::min(18.0, hypot(to[0] - from[0], to[1] - from[1]) * 0.15);
        return Some([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e - lift]);
    }
    let want = js::min(1.0, (t - k.t0) / (k.t1 - k.t0)) * k.total; let (mut a, mut b) = (0usize, k.cum.len() - 1);
    while b - a > 1 { let m = (a + b) >> 1; if k.cum[m] <= want { a = m } else { b = m } }
    let f = if k.cum[b] > k.cum[a] { (want - k.cum[a]) / (k.cum[b] - k.cum[a]) } else { 0.0 };
    Some([k.pts[a][0] + (k.pts[b][0] - k.pts[a][0]) * f, k.pts[a][1] + (k.pts[b][1] - k.pts[a][1]) * f])
}

/// THE CAMERA: a point (px, py) of the sheet is drawn at (x + px * s, y + py * s) of the 1340 x 806 screen
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cam { pub x: f64, pub y: f64, pub s: f64 }
pub const STILL: Cam = Cam { x: 0.0, y: 0.0, s: 1.0 };
pub fn camera(d: &Drawing, t: f64, start: Cam) -> Cam {
    let vs = &d.views; if vs.is_empty() { return start; }
    let mut i: i64 = -1; while ((i + 1) as usize) < vs.len() && vs[(i + 1) as usize].t <= t { i += 1; }
    if i < 0 { return start; }
    let to = vs[i as usize]; let (fx, fy, fs) = if i > 0 { let v = vs[i as usize - 1]; (v.ox, v.oy, v.s) } else { (start.x, start.y, start.s) };
    let f = js::min(1.0, (t - to.t) / if to.d != 0.0 { to.d } else { 1e-9 }); let e = f * f * (3.0 - 2.0 * f);
    Cam { x: fx + (to.ox - fx) * e, y: fy + (to.oy - fy) * e, s: fs + (to.s - fs) * e }
}
pub fn to_sheet(d: &Drawing, x: f64, y: f64, t: f64) -> [f64; 2] { let c = camera(d, t, STILL); [(x - c.x) / c.s, (y - c.y) / c.s] }
/// the drawn word or box under (x, y) of the sheet, once it is finished
pub fn hit_at(d: &Drawing, x: f64, y: f64, t: f64) -> Option<&Hit> { d.hits.iter().find(|h| h.t <= t && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) }

/// A GROWING STORY'S CLOCK: the main story plus answers that play where they were asked, the main story holding still.
pub struct Timeline { pub total: f64, pub order: Vec<usize>, pub g: Vec<f64>, asks: Vec<(f64, f64)>, main: f64 }
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Where { pub i: usize, pub m: f64, pub local: f64, pub off: f64 }
pub fn timeline(main: f64, asks: &[(f64, f64)]) -> Timeline {      // asks: (at, dur)
    let mut order: Vec<usize> = (0..asks.len()).collect();
    order.sort_by(|&x, &y| asks[x].0.partial_cmp(&asks[y].0).unwrap_or(std::cmp::Ordering::Equal).then(x.cmp(&y)));
    let mut g = vec![0.0; asks.len()]; let mut off = 0.0;
    for &k in &order { g[k] = asks[k].0 + off; off += asks[k].1; }
    Timeline { total: main + off, order, g, asks: asks.to_vec(), main }
}
impl Timeline {
    pub fn at(&self, g: f64) -> Where {
        let mut o = 0.0;
        for &k in &self.order {
            let (at, dur) = self.asks[k];
            if g < self.g[k] { return Where { i: 0, m: g - o, local: g - o, off: o }; }
            if g < self.g[k] + dur { return Where { i: k + 1, m: at, local: g - self.g[k], off: o }; }
            o += dur;
        }
        let m = js::min(self.main, g - o); Where { i: 0, m, local: m, off: o }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_clock_runs_through_answers() {      // check.mjs section 14
        let t = timeline(60.0, &[(20.0, 10.0), (5.0, 4.0)]);
        assert_eq!(t.total, 74.0);
        let w = |g: f64| { let x = t.at(g); format!("{},{},{}", x.i, (x.m * 100.0).round() / 100.0, (x.local * 100.0).round() / 100.0) };
        let got: Vec<String> = [3.0, 6.0, 10.0, 25.0, 33.0, 35.0, 80.0].iter().map(|&g| w(g)).collect();
        assert_eq!(got, ["0,3,3", "2,5,1", "0,6,6", "1,20,1", "1,20,9", "0,21,21", "0,60,60"]);
    }
    #[test]
    fn refuses_what_it_cannot_draw() {      // check.mjs section 11
        let e = |s: &str| from_json(&serde_json::from_str(s).unwrap(), Some("x")).unwrap_err();
        assert!(e(r#"{"v":4,"id":"x","cmds":[]}"#).contains("needs format 4; this WINQPen"));
        assert!(e(r#"{"v":2,"id":"x","cmds":[["say"],["view",0,0,1340,806]]}"#).contains("\"view\" needs format 3"));
        assert!(e(r#"{"id":"x","cmds":[]}"#).contains("does not say its format"));
        assert!(e(r#"{"v":1,"id":"x","beats":[{"say":"a","form":"note","text":"a"}]}"#).contains("beats, which need format 2"));
        assert!(e(r#"{"v":1,"id":"x","cmds":[["eval","1"]]}"#).contains("not a strict story"));
    }
}
