// winqpen-player: a WINQPen story played natively on this Mac, drawn by GPUI (Zed's GPU UI framework, on Metal).
//   cargo run --release -- [story.json | gallery id]      (no argument: the gallery's hello story)
// The library (src/render.rs, src/strategy.rs) freezes a story into strokes and words that each carry the time they
// are drawn; a frame is "draw at t". The voice is the clock. A story that grew (asks) plays its answers where they
// were asked, on the sheet the tree gives them. Keys: space/k play, ←/→ 5 s, c captions, p pen, f full screen,
// [ / ] the gallery's previous / next story, a WINQPen's own architecture, esc closes a card. --at <seconds> opens it paused at that moment.
mod voice;

use gpui::{
    canvas, div, font, point, prelude::*, px, size, App, Application, Bounds, ContentMask, FocusHandle, Font, FontWeight, Hsla, KeyDownEvent,
    MouseButton, MouseDownEvent, MouseMoveEvent, PathBuilder, PathStyle, Pixels, Rgba, SharedString, StrokeOptions, TextRun, Window, WindowBounds,
    WindowOptions,
};
use serde_json::Value;
use std::{borrow::Cow, cell::Cell, path::{Path, PathBuf}, rc::Rc, sync::Arc, time::{Duration, Instant}};
use voice::Voice;
use winqpen::{js, render::{self, Drawing, PenRule, Timeline}, Cam, Thing, STILL};

const SW: f64 = 1340.0;
const SH: f64 = 806.0;
const GL_IN: f64 = 0.7;
// the dark style of winqpen.js (DARK): the paper, and the seven ink slots in WINQPen.INKS order
const PAPER: [f32; 3] = [0.09, 0.11, 0.145];
const INKS: [[f32; 3]; 7] = [[0.925, 0.902, 0.839], [0.651, 0.647, 0.608], [0.894, 0.604, 0.478], [0.941, 0.541, 0.333], [0.498, 0.69, 0.941], [0.263, 0.212, 0.059], [0.133, 0.161, 0.212]];
const PENS: [&str; 4] = ["calm", "jump", "always", "never"];
fn rgb(c: [f32; 3], a: f32) -> Hsla { Rgba { r: c[0], g: c[1], b: c[2], a }.into() }
fn ink(i: f32) -> Hsla { rgb(INKS[(i as usize).min(6)], 1.0) }
fn hand() -> Font { let mut f = font("Kalam"); f.weight = FontWeight::BOLD; f }
fn gallery() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../gallery") }

type Measure = Rc<dyn Fn(&str, f64) -> f64>;

/// one part of a session: the main story, or an answer, with its drawing, its voice and its place on the sheet
struct Part { json: Value, ask: Option<Value>, d: Rc<Drawing>, voice: Option<Voice>, x: f64, y: f64, h: f64, lead: f64, total: f64, link: Option<Rc<Drawing>>, n: usize }
impl Part { fn placed(&self) -> bool { self.ask.as_ref().map_or(false, |a| a.get("slot").is_none()) } }

struct Card { title: String, about: Option<String>, sources: Vec<String>, more: Option<PathBuf>, copy: bool }

struct Player {
    file: PathBuf, parts: Vec<Part>, tl: Timeline, measure: Measure, error: Option<String>,
    t: f64, playing: bool, t0: Instant, sounding: Option<usize>, started: bool,
    pen: usize, cc: bool, card: Option<Card>, focus: FocusHandle,
    stage: Rc<Cell<Bounds<Pixels>>>, seek: Rc<Cell<Bounds<Pixels>>>,
}

fn compile(json: &Value, measure: &Measure) -> Result<Drawing, String> {
    let cmds = winqpen::from_json(json, None)?; let voice = winqpen::voice_of(json.get("voice"));
    winqpen::compile(&cmds, voice.as_deref(), &|s: &str, z: f64| measure(s, z))
}
fn ease(f: f64) -> f64 { let f = f.clamp(0.0, 1.0); f * f * (3.0 - 2.0 * f) }
fn mix(a: Cam, b: Cam, f: f64) -> Cam { Cam { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s: a.s + (b.s - a.s) * f } }

impl Player {
    fn new(file: PathBuf, measure: Measure, focus: FocusHandle) -> Self {
        let mut p = Player { file: file.clone(), parts: vec![], tl: render::timeline(0.0, &[]), measure, error: None, t: 0.0, playing: false, t0: Instant::now(),
            sounding: None, started: false, pen: 0, cc: true, card: None, focus, stage: Rc::new(Cell::new(Bounds::default())), seek: Rc::new(Cell::new(Bounds::default())) };
        p.open(file);
        p
    }
    /// a story file -> its parts, placed and timed; a story it cannot draw is refused with the reason, on screen
    fn open(&mut self, file: PathBuf) {
        for p in &self.parts { if let Some(v) = &p.voice { v.pause(); } }
        self.file = file.clone(); self.parts.clear(); self.card = None; self.t = 0.0; self.playing = false; self.started = false; self.sounding = None;
        if let Err(e) = self.load(&file) { self.error = Some(e); self.parts.clear(); self.tl = render::timeline(0.0, &[]); } else { self.error = None; }
    }
    fn load(&mut self, file: &Path) -> Result<(), String> {
        let text = std::fs::read_to_string(file).map_err(|e| format!("{}: {e}", file.display()))?;
        let json: Value = serde_json::from_str(&text).map_err(|e| format!("{}: not JSON: {e}", file.display()))?;
        let base = file.parent().unwrap_or(Path::new(".")).to_path_buf();
        let audio = |j: &Value| j.get("audio").and_then(|a| a.as_str()).and_then(|a| Voice::open(&base.join(a)));
        let main = Part { d: Rc::new(compile(&json, &self.measure)?), voice: audio(&json), json: json.clone(), ask: None, x: 0.0, y: 0.0, h: 0.0, lead: 0.0, total: 0.0, link: None, n: 0 };
        self.parts.push(main);
        for (k, a) in json.get("asks").and_then(|a| a.as_array()).cloned().unwrap_or_default().into_iter().enumerate() {
            let st = a.get("story").cloned().unwrap_or(Value::Null);
            let d = compile(&st, &self.measure).map_err(|e| format!("answer {} (\"{}\"): {e}", k + 1, js::words(st.get("id"))))?;
            self.parts.push(Part { d: Rc::new(d), voice: audio(&st), json: st, ask: Some(a), x: 0.0, y: 0.0, h: 0.0, lead: 0.0, total: 0.0, link: None, n: 0 });
        }
        self.place(); Ok(())
    }
    /// where every answer goes (the tree), the links drawn to them, and the one clock through them all
    fn place(&mut self) {
        let tall = |d: &Drawing| { let mut y = 0f64; for k in &d.tracks { for q in &k.pts { y = y.max(q[1]); } } for h in &d.hits { y = y.max(h.y + h.h); } (y + 50.0).ceil().min(806.0) };
        for p in self.parts.iter_mut().skip(1) { p.h = if p.placed() { tall(&p.d) } else { p.d.sheet.1 }; }
        let asks: Vec<Value> = self.parts[1..].iter().map(|p| p.ask.clone().unwrap()).collect();
        let at = winqpen::tree(self.parts[0].d.sheet.0, &asks, &self.parts[1..].iter().map(|p| p.h).collect::<Vec<_>>());
        for (k, p) in self.parts.iter_mut().skip(1).enumerate() {
            let q = at[k]; p.x = q.map_or(0.0, |q| q.0); p.y = q.map_or(0.0, |q| q.1); p.lead = if q.is_some() { GL_IN } else { 0.0 }; p.total = p.d.dur + 2.0 * p.lead;
        }
        let mut n = 0;
        for k in 1..self.parts.len() {
            if !self.parts[k].placed() { continue; } n += 1;
            let ask = self.parts[k].ask.clone().unwrap();
            let parent = ask.get("parent").and_then(|v| v.as_str());
            let from = parent.and_then(|id| self.parts[1..].iter().position(|q| q.json.get("id").and_then(|v| v.as_str()) == Some(id)).map(|i| i + 1)).unwrap_or(0);
            let f = &self.parts[from]; let w = if from == 0 { f.d.sheet.0 } else { SW };
            let to = js::words(ask.get("to")); let named = winqpen::thing(&f.json, &to).map_or(to, |t| t.label);
            let hs: Vec<_> = f.d.hits.iter().filter(|h| js::key(&h.s) == js::key(&named)).collect();
            let h = hs.iter().find(|h| h.is_box).or(hs.first());
            let bx = h.map(|h| (h.x + f.x, h.y + f.y, h.w, h.h));
            let cmds = winqpen::link(bx, f.x + w, (self.parts[k].x, self.parts[k].y), n, k - 1);
            let d = winqpen::compile(&cmds, None, &|s: &str, z: f64| (self.measure)(s, z)).ok();
            let p = &mut self.parts[k]; p.n = n; p.link = d.map(Rc::new);
        }
        let asks: Vec<(f64, f64)> = self.parts[1..].iter().map(|p| (js::num(p.ask.as_ref().unwrap().get("at")), p.total)).collect();
        self.tl = render::timeline(self.parts[0].d.dur, &asks);
    }
    fn sheet(&self) -> (f64, f64) {
        let (mut w, mut h) = self.parts[0].d.sheet;
        for p in &self.parts[1..] { w = w.max(p.x + if p.placed() { SW } else { p.d.sheet.0 }); h = h.max(p.y + p.h); }
        (w, h)
    }
    /// where the camera is at session time g: the story's own camera; gliding to an answer's board and back; and at the
    /// end of a story that grew, pulled back to the whole sheet
    fn cam_at(&self, g: f64) -> Cam {
        let w = self.tl.at(g); let main = &self.parts[0].d;
        if w.i > 0 {
            let p = &self.parts[w.i];
            if !p.placed() { return render::camera(&p.d, w.local, render::camera(main, w.m, STILL)); }
            let before = self.cam_at(self.tl.g[w.i - 1] - 1e-3); let there = Cam { x: -p.x, y: -p.y, s: 1.0 };
            return if w.local < p.lead { mix(before, there, ease(w.local / p.lead)) } else if w.local > p.total - p.lead { mix(there, before, ease((w.local - (p.total - p.lead)) / p.lead)) } else { there };
        }
        let c = render::camera(main, w.m, STILL); let from = self.tl.total - 1.2;
        if self.parts.len() < 2 || g < from { return c; }
        let (zw, zh) = self.sheet(); let s = (SW / zw).min(SH / zh);
        mix(c, Cam { x: (SW - zw * s) / 2.0, y: (SH - zh * s) / 2.0, s }, ease((g - from) / 0.7))
    }
    fn own(&self, i: usize, local: f64) -> f64 { local - self.parts[i].lead }
    fn wanted(&self) -> Option<usize> {
        let w = self.tl.at(self.t); let p = &self.parts[w.i]; let e = self.own(w.i, w.local);
        (self.playing && p.voice.as_ref().map_or(false, |v| e >= 0.0 && e < v.duration())).then_some(w.i)
    }
    /// the voice of the part that plays at t, and only that one, sounds from the right moment
    fn sound(&mut self) {
        let w = self.tl.at(self.t); let want = self.wanted();
        for (i, q) in self.parts.iter().enumerate() { if let Some(v) = &q.voice { if Some(i) != want && v.playing() { v.pause(); } } }
        if let Some(i) = want { let v = self.parts[i].voice.as_ref().unwrap(); if Some(i) != self.sounding || !v.playing() { v.set_time(self.own(i, w.local)); v.play(); } }
        self.sounding = want;
    }
    fn tick(&mut self) {      // one frame while playing: the voice is the clock when it sounds
        let w = self.tl.at(self.t);
        let voiced = self.sounding.filter(|&i| i == w.i).and_then(|i| self.parts[i].voice.as_ref()).filter(|v| v.playing());
        self.t = match voiced { Some(v) => (if w.i > 0 { self.tl.g[w.i - 1] + self.parts[w.i].lead } else { w.off }) + v.time(), None => self.t0.elapsed().as_secs_f64() };
        self.sync_clock();
        if self.t >= self.tl.total { self.t = self.tl.total; self.playing = false; }
        let want = self.wanted();
        if self.tl.at(self.t).i != w.i || !self.playing || want != self.sounding || want.map_or(false, |i| !self.parts[i].voice.as_ref().unwrap().playing()) { self.sound(); }
    }
    fn sync_clock(&mut self) { self.t0 = Instant::now().checked_sub(Duration::from_secs_f64(self.t.max(0.0))).unwrap_or_else(Instant::now); }
    fn play(&mut self) {
        if self.parts.is_empty() || self.playing { return; }
        if !self.started || self.t >= self.tl.total { self.t = 0.0; }
        self.started = true; self.card = None; self.playing = true; self.sync_clock(); self.sound();
    }
    fn pause(&mut self) { self.playing = false; self.sound(); }
    fn toggle(&mut self) { if self.playing { self.pause() } else { self.play() } }
    fn seek_to(&mut self, s: f64) { self.started = true; self.t = s.clamp(0.0, self.tl.total); self.sync_clock(); self.sounding = None; self.sound(); }
    /// the sentence being said
    fn line(&self) -> String {
        let w = self.tl.at(self.t); let e = self.own(w.i, w.local);
        winqpen::voice_of(self.parts[w.i].json.get("voice")).unwrap_or_default().iter().filter(|l| l.start <= e).last().and_then(|l| l.text.clone()).unwrap_or_default()
    }
    /// what is under (fx, fy) of the 1340 x 806 field: the drawn word or box, and the thing it names
    fn at(&self, fx: f64, fy: f64) -> Option<Card> {
        let w = self.tl.at(self.t); let c = if self.parts.len() > 1 { self.cam_at(self.t) } else { render::camera(&self.parts[0].d, w.m, STILL) };
        let (x, y) = ((fx - c.x) / c.s, (fy - c.y) / c.s);
        let find = |k: usize, local: f64| -> Option<Card> {
            let p = &self.parts[k]; let h = render::hit_at(&p.d, x - p.x, y - p.y, local)?;
            let mut t = winqpen::thing(&p.json, &h.s); let mut copy = false;
            if let Some(orig) = t.as_ref().and_then(|t| t.is.clone()).and_then(|is| winqpen::thing(&self.parts[0].json, &is)) { t = Some(orig); copy = true; }
            let t = t.unwrap_or(Thing { id: h.s.clone(), label: h.s.clone(), about: None, more: None, sources: vec![], is: None });
            Some(Card { title: t.label, about: t.about, sources: t.sources, more: t.more.and_then(|m| self.deeper(&m)), copy })
        };
        for k in (1..self.parts.len()).rev() { if self.t >= self.tl.g[k - 1] { if let Some(h) = find(k, self.t - self.tl.g[k - 1] - self.parts[k].lead) { return Some(h); } } }
        find(0, w.m)
    }
    /// `more`: a story id in the same gallery, or a path to a story file
    fn deeper(&self, more: &str) -> Option<PathBuf> {
        let here = self.file.parent().unwrap_or(Path::new("."));
        let f = if more.ends_with(".json") || more.contains('/') { here.join(more) } else { here.join(format!("{more}.json")) };
        let f = if f.is_file() { f } else { gallery().join(format!("{more}.json")) };
        f.is_file().then_some(f)
    }
    fn step_gallery(&mut self, by: i64) {
        let Ok(ix) = std::fs::read_to_string(gallery().join("index.json")) else { return };
        let ids: Vec<String> = serde_json::from_str::<Value>(&ix).ok().and_then(|v| v.as_array().cloned()).unwrap_or_default().iter().filter_map(|x| x.get("id")?.as_str().map(String::from)).collect();
        if ids.is_empty() { return; }
        let me = self.file.file_stem().and_then(|s| s.to_str()).unwrap_or("");
        let i = ids.iter().position(|x| x == me).map_or(0, |i| (i as i64 + by).rem_euclid(ids.len() as i64) as usize);
        self.open(gallery().join(format!("{}.json", ids[i])));
    }
    fn title(&self) -> String { self.file.file_stem().and_then(|s| s.to_str()).unwrap_or("story").replace('-', " ") }

    fn key(&mut self, e: &KeyDownEvent, window: &mut Window) {
        let m = &e.keystroke.modifiers; if m.platform || m.control || m.alt { if m.platform && e.keystroke.key == "q" { std::process::exit(0); } return; }
        match e.keystroke.key.as_str() {
            "space" | "k" => self.toggle(),
            "left" => self.seek_to(self.t - 5.0),
            "right" => self.seek_to(self.t + 5.0),
            "c" => self.cc = !self.cc,
            "p" => self.pen = (self.pen + 1) % PENS.len(),
            "f" => window.toggle_fullscreen(),
            "escape" => self.card = None,
            "[" => self.step_gallery(-1),
            "]" => self.step_gallery(1),
            "a" => self.open(gallery().join("winqpen-architecture.json")),      // the pen's own architecture, as in player.html
            _ => return,
        }
        window.set_window_title(&format!("{} · WINQPen", self.title()));
    }
    fn click(&mut self, e: &MouseDownEvent) {
        if self.parts.is_empty() { return; }
        let b = self.stage.get(); let (s, ox, oy) = fit(b);
        let fx = (f64::from(e.position.x) - ox) / s; let fy = (f64::from(e.position.y) - oy) / s;
        let hit = if self.started { self.at(fx, fy) } else { None };
        match hit { Some(card) => { self.pause(); self.card = Some(card); } None => { self.card = None; self.toggle(); } }
    }

    /// what this frame draws: each part at its own time, through its camera
    fn frame(&self) -> Frame {
        let mut items = vec![]; if self.parts.is_empty() { return Frame { items }; }
        let t = if self.started { self.t } else { self.tl.total };      // before it plays: the finished drawing
        let pen = if self.started { render::pen_rule(PENS[self.pen]) } else { None };
        let w = self.tl.at(t); let main = &self.parts[0];
        let c = if self.parts.len() > 1 { self.cam_at(t) } else { render::camera(&main.d, w.m, STILL) };
        items.push(Item { d: main.d.clone(), t: w.m, cam: c, hud: false, pen: if w.i > 0 { None } else { pen } });      // its own seek bar: no progress rule
        for k in 1..self.parts.len() {
            if t < self.tl.g[k - 1] { continue; }
            let p = &self.parts[k]; let local = t - self.tl.g[k - 1];
            if let Some(l) = &p.link { items.push(Item { d: l.clone(), t: local.min(l.dur), cam: c, hud: false, pen: None }); }
            let cam = Cam { x: c.x + p.x * c.s, y: c.y + p.y * c.s, s: c.s };
            items.push(Item { d: p.d.clone(), t: (local - p.lead).min(p.d.dur), cam, hud: false, pen: if w.i == k { pen } else { None } });
        }
        Frame { items }
    }
}

struct Item { d: Rc<Drawing>, t: f64, cam: Cam, hud: bool, pen: Option<PenRule> }
struct Frame { items: Vec<Item> }

/// the field (1340 x 806) fitted inside the stage: its scale and where its (0, 0) is in the window
fn fit(b: Bounds<Pixels>) -> (f64, f64, f64) {
    let (bw, bh) = (f64::from(b.size.width), f64::from(b.size.height)); let s = (bw / SW).min(bh / SH);
    (s, f64::from(b.origin.x) + (bw - SW * s) / 2.0, f64::from(b.origin.y) + (bh - SH * s) / 2.0)
}

fn stroke(window: &mut Window, pts: &[(f64, f64)], width: f64, color: Hsla, round: bool) {
    if pts.len() < 2 { return; }
    let mut o = StrokeOptions::default().with_line_width(width as f32);
    if round { o = o.with_line_join(lyon::path::LineJoin::Round); }      // butt ends, as the WebGL mesh has them
    let mut b = PathBuilder::stroke(px(width as f32)).with_style(PathStyle::Stroke(o));
    b.move_to(point(px(pts[0].0 as f32), px(pts[0].1 as f32)));
    for p in &pts[1..] { b.line_to(point(px(p.0 as f32), px(p.1 as f32))); }
    if let Ok(path) = b.build() { window.paint_path(path, color); }
}

// ponytail: every stroke is tessellated again each frame (a few ms for a gallery story on Apple silicon); cache the
// finished ones per camera if a long story drops frames
fn paint(bounds: Bounds<Pixels>, f: Frame, window: &mut Window, cx: &mut App) {
    let (s, ox, oy) = fit(bounds);
    for it in &f.items {
        let (cx0, cy0, cs) = (ox + it.cam.x * s, oy + it.cam.y * s, s * it.cam.s);
        for st in &it.d.strokes {
            if st.hud && !it.hud { continue; }
            let (x0, y0, k) = if st.hud { (ox, oy, s) } else { (cx0, cy0, cs) };
            let n = st.ts.partition_point(|&ts| (ts as f64) <= it.t);      // the points the pen has passed
            if n == 0 { continue; }
            let mut pts: Vec<(f64, f64)> = st.pts[..n].iter().map(|p| (x0 + p[0] as f64 * k, y0 + p[1] as f64 * k)).collect();
            if n < st.pts.len() {      // and the way to the next one
                let (a, b) = (st.pts[n - 1], st.pts[n]); let (ta, tb) = (st.ts[n - 1] as f64, st.ts[n] as f64);
                let u = if tb > ta { ((it.t - ta) / (tb - ta)).clamp(0.0, 1.0) } else { 1.0 };
                pts.push((x0 + (a[0] as f64 + (b[0] - a[0]) as f64 * u) * k, y0 + (a[1] as f64 + (b[1] - a[1]) as f64 * u) * k));
            }
            stroke(window, &pts, 2.0 * st.half as f64 * k, ink(st.ink), true);
        }
        for w in &it.d.texts {      // a word is wiped in from left to right between t0 and t1
            if it.t < w.t0 { continue; }
            let shown = ((it.t - w.t0) / (w.t1 - w.t0).max(1e-9) * 1.1 + 0.04).clamp(0.0, 1.0);
            let size = w.size * cs; let lh = w.h * cs;
            let run = TextRun { len: w.s.len(), font: hand(), color: ink(w.ink), background_color: None, underline: None, strikethrough: None };
            let line = window.text_system().shape_line(SharedString::from(w.s.clone()), px(size as f32), &[run], None);
            let base = cy0 + (w.top + w.size * 1.1) * cs; let pad = (lh - f64::from(line.ascent + line.descent)) / 2.0;
            let origin = point(px((cx0 + w.x * cs) as f32), px((base - pad - f64::from(line.ascent)) as f32));
            let clip = Bounds { origin: point(px((cx0 + w.x * cs) as f32), px((cy0 + w.top * cs) as f32)), size: size_px(w.w * cs * shown, lh) };
            window.with_content_mask(Some(ContentMask { bounds: clip }), |window| { let _ = line.paint(origin, px(lh as f32), window, cx); });
        }
        if let Some(p) = (it.t < it.d.dur).then(|| render::tip(&it.d, it.t, it.pen)).flatten() {      // the pen: a dark nib and a body, its own size
            let (px0, py0) = (cx0 + p[0] * cs, cy0 + p[1] * cs);
            let at = |x: f64, y: f64| (px0 + x * s, py0 + y * s);
            stroke(window, &[at(10.0, -14.0), at(52.0, -72.0)], 16.0 * s, ink(3.0), false);
            stroke(window, &[at(0.0, 0.0), at(10.0, -14.0)], 6.0 * s, ink(0.0), false);
        }
    }
}
fn size_px(w: f64, h: f64) -> gpui::Size<Pixels> { size(px(w.max(0.0) as f32), px(h as f32)) }
fn clock(s: f64) -> String { format!("{}:{:02}", (s / 60.0) as u64, (s % 60.0) as u64) }

impl Render for Player {
    fn render(&mut self, window: &mut Window, cx: &mut gpui::Context<Self>) -> impl IntoElement {
        if self.playing { self.tick(); window.request_animation_frame(); }
        let fg = rgb(INKS[0], 1.0); let mute = rgb(INKS[1], 1.0); let hot = rgb(INKS[3], 1.0); let line = rgb([0.17, 0.2, 0.25], 1.0);
        let (stage_b, seek_b) = (self.stage.clone(), self.seek.clone());
        let frame = self.frame(); let total = self.tl.total.max(1e-9); let at = if self.started { self.t } else { 0.0 };
        let end = !self.playing && self.started && self.t >= self.tl.total;
        let caption = if let Some(e) = &self.error { e.clone() } else if self.cc && self.started && self.card.is_none() { if end { self.trail() } else { self.line() } } else { String::new() };
        let button = |id: &'static str, label: String| div().id(id).px_3().py_1().rounded_md().cursor_pointer().hover(|s| s.bg(rgb([1.0, 1.0, 1.0], 0.08))).child(label);
        div()
            .size_full().flex().flex_col().bg(rgb(PAPER, 1.0)).text_color(fg).text_size(px(15.0))
            .track_focus(&self.focus)
            .on_key_down(cx.listener(|this, e: &KeyDownEvent, window, cx| { this.key(e, window); cx.notify(); }))
            .child(
                div().flex_1().relative().overflow_hidden()
                    .on_mouse_down(MouseButton::Left, cx.listener(|this, e: &MouseDownEvent, _, cx| { this.click(e); cx.notify(); }))
                    .child(canvas(move |b, _, _| { stage_b.set(b); }, move |b, _, window, cx| paint(b, frame, window, cx)).size_full())
                    .when(!self.started && self.error.is_none(), |d| d.child(
                        div().absolute().top_0().left_0().size_full().flex().items_center().justify_center()
                            .child(div().size(px(84.0)).rounded_full().bg(hot).flex().items_center().justify_center().text_color(rgb(PAPER, 1.0)).text_size(px(34.0)).child("▶"))))
                    .when(!caption.is_empty(), |d| d.child(
                        div().absolute().bottom(px(22.0)).w_full().flex().justify_center()
                            .child(div().max_w(px(900.0)).px_3().py_1().rounded_md().bg(rgb([0.0, 0.0, 0.0], 0.73)).text_color(gpui::white()).text_size(px(17.0)).child(caption))))
                    .when_some(self.card.as_ref(), |d, card| {
                        let more = card.more.clone();
                        d.child(div().absolute().top(px(16.0)).right(px(16.0)).w(px(340.0)).p_4().rounded_lg().bg(rgb([0.06, 0.075, 0.1], 0.95)).border_1().border_color(line)
                            .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
                            .child(div().font(hand()).text_size(px(24.0)).text_color(hot).child(card.title.clone()))
                            .when(card.copy, |d| d.child(div().text_size(px(11.0)).text_color(mute).child("DRAWN AGAIN HERE: WHAT THE STORY KEEPS ABOUT IT")))
                            .child(div().mt_1().text_color(if card.about.is_some() { fg } else { mute }).child(card.about.clone().unwrap_or_else(|| "Nothing is kept about this yet.".into())))
                            .when_some(more, |d, m| d.child(button("more", format!("Go deeper: {} →", m.file_stem().and_then(|s| s.to_str()).unwrap_or("").replace('-', " "))).mt_2().text_color(hot)
                                .on_click(cx.listener(move |this, _, window, cx| { this.open(m.clone()); window.set_window_title(&format!("{} · WINQPen", this.title())); cx.notify(); }))))
                            .children(card.sources.iter().map(|s| div().mt_1().text_size(px(12.0)).text_color(mute).child(format!("· {s}")))))
                    }),
            )
            .child(
                div().border_t_1().border_color(line).px_3().pt_2().pb_2().flex().flex_col().gap_1()
                    .child(div().h(px(14.0)).w_full().cursor_pointer()
                        .on_mouse_down(MouseButton::Left, cx.listener(|this, e: &MouseDownEvent, _, cx| { this.drag(f64::from(e.position.x)); cx.notify(); }))
                        .on_mouse_move(cx.listener(|this, e: &MouseMoveEvent, _, cx| { if e.pressed_button == Some(MouseButton::Left) { this.drag(f64::from(e.position.x)); cx.notify(); } }))
                        .child(canvas(move |b, _, _| { seek_b.set(b); }, move |b, _, window, _| {
                            let y = f64::from(b.origin.y) + f64::from(b.size.height) / 2.0; let (x0, w) = (f64::from(b.origin.x), f64::from(b.size.width));
                            stroke(window, &[(x0, y), (x0 + w, y)], 4.0, rgb(INKS[6], 1.0).opacity(1.0), true);
                            stroke(window, &[(x0, y), (x0 + w * (at / total).clamp(0.0, 1.0) + 0.01, y)], 4.0, rgb(INKS[3], 1.0), true);
                        }).size_full()))
                    .child(div().flex().items_center().gap_2()
                        .child(button("play", if self.playing { "❚❚ Pause".into() } else if end { "↻ Again".into() } else { "▶ Play".into() }).on_click(cx.listener(|this, _, _, cx| { this.toggle(); cx.notify(); })))
                        .child(div().text_color(mute).child(format!("{} / {}", clock(at), clock(self.tl.total))))
                        .child(div().flex_1())
                        .child(div().text_color(mute).text_size(px(12.0)).child(format!("WINQPen {} · GPUI", winqpen::VERSION)))
                        .child(button("pen", format!("Pen: {}", PENS[self.pen])).on_click(cx.listener(|this, _, _, cx| { this.pen = (this.pen + 1) % PENS.len(); cx.notify(); })))
                        .child(button("cc", "CC".into()).text_color(if self.cc { fg } else { mute }).on_click(cx.listener(|this, _, _, cx| { this.cc = !this.cc; cx.notify(); })))),
            )
    }
}

impl Player {
    fn drag(&mut self, x: f64) {
        let b = self.seek.get(); let w = f64::from(b.size.width); if w <= 0.0 || self.parts.is_empty() { return; }
        self.seek_to((x - f64::from(b.origin.x)) / w * self.tl.total); self.card = None;
    }
    /// at the end of a story that grew: the way the viewer went, numbered as on the sheet
    fn trail(&self) -> String {
        if self.parts.len() < 2 { return self.line(); }
        let steps: Vec<String> = self.parts[1..].iter().map(|p| format!("{} {}", p.n, js::words(p.ask.as_ref().unwrap().get("to")))).collect();
        format!("Your path: {}", steps.join("  →  "))
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // --at <seconds>: open paused at that moment (a still, as player.html's ?frame=end)
    let at = args.iter().position(|a| a == "--at").and_then(|i| args.get(i + 1)).and_then(|s| s.parse::<f64>().ok());
    let arg = args.iter().enumerate().find(|(i, a)| !a.starts_with("--") && (*i == 0 || args[i - 1] != "--at")).map_or("hello".to_string(), |(_, a)| a.clone());
    let file = if Path::new(&arg).is_file() { PathBuf::from(&arg) } else { gallery().join(format!("{arg}.json")) };
    let file = std::fs::canonicalize(&file).unwrap_or(file);
    Application::new().run(move |cx: &mut App| {
        cx.text_system().add_fonts(vec![Cow::Borrowed(include_bytes!("../../../fonts/Kalam-Bold.ttf").as_slice())]).expect("the hand font (fonts/Kalam-Bold.ttf)");
        let bounds = Bounds::centered(None, size(px(1180.0), px(780.0)), cx);
        cx.open_window(WindowOptions { window_bounds: Some(WindowBounds::Windowed(bounds)), ..Default::default() }, move |window, cx| {
            let ts: Arc<_> = window.text_system().clone();
            let measure: Measure = Rc::new(move |s: &str, z: f64| {
                let run = TextRun { len: s.len(), font: hand(), color: gpui::white(), background_color: None, underline: None, strikethrough: None };
                f64::from(ts.shape_line(SharedString::from(s.to_string()), px(z as f32), &[run], None).width)
            });
            let focus = cx.focus_handle(); window.focus(&focus);
            let mut p = Player::new(file.clone(), measure, focus);
            if let Some(t) = at { p.seek_to(t); }
            window.set_window_title(&format!("{} · WINQPen", p.title()));
            cx.new(|_| p)
        }).unwrap();
        cx.on_window_closed(|cx| cx.quit()).detach();
        cx.activate(true);
    });
}
