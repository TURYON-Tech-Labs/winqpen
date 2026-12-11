// The port draws what winqpen.js draws. For every story in gallery/index.json, winqpen.js (run by node, as
// test/check.mjs runs it) and this crate lay it out, compile it, and are compared: the pen commands, every stroke
// vertex, every word, the click targets, the camera and the pen tip over time, and what each clicked thing knows.
// When this fails after a change to winqpen.js, the port has not followed it yet.
use serde_json::Value;
use std::{fs, path::PathBuf, process::Command};
use winqpen::*;

fn root() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..") }
fn close(a: f64, b: f64, tol: f64) -> bool { (a - b).abs() <= tol || (a.is_nan() && b.is_nan()) }
fn same(a: &Value, b: &Value, at: &str) -> Result<(), String> {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) if close(x.as_f64().unwrap(), y.as_f64().unwrap(), 1e-9) => Ok(()),
        (Value::Array(x), Value::Array(y)) if x.len() == y.len() => { for (i, (p, q)) in x.iter().zip(y).enumerate() { same(p, q, &format!("{at}[{i}]"))?; } Ok(()) }
        (Value::Object(x), Value::Object(y)) if x.len() == y.len() => { for (k, p) in x { same(p, y.get(k).unwrap_or(&Value::Null), &format!("{at}.{k}"))?; } Ok(()) }
        _ if a == b => Ok(()),
        _ => Err(format!("{at}: js {a} / rust {b}")),
    }
}
fn floats(p: PathBuf) -> Vec<f32> { fs::read(p).unwrap().chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect() }

#[test]
fn every_gallery_story_draws_as_winqpen_js_draws_it() {
    let out = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join("parity");
    let st = Command::new("node").arg(root().join("targets/mac/tests/dump.mjs")).arg(&out).status().expect("node is needed to run winqpen.js beside the port");
    assert!(st.success(), "tests/dump.mjs failed");
    let meta: Value = serde_json::from_str(&fs::read_to_string(out.join("meta.json")).unwrap()).unwrap();
    assert_eq!(meta["version"], VERSION, "winqpen.js is {} and the port says {VERSION}: follow its CHANGELOG entry, then bump render::VERSION", meta["version"]);
    assert_eq!(meta["format"], FORMAT);
    assert_eq!(&meta["objects"], winqpen::strategy::objects(), "winqpen.js and the port read objects.js differently");
    let every = winqpen::layout(&meta["every"]).expect("every object lays out");
    same(&Value::Array(every), &meta["everyCmds"], "every object").unwrap_or_else(|e| panic!("an object draws differently in Rust: {e}"));
    let f = winqpen::layout(&meta["features"]).expect("test/features.json lays out");
    same(&Value::Array(f), &meta["featuresCmds"], "test/features.json").unwrap_or_else(|e| panic!("test/features.json draws differently in Rust: {e}"));
    for nt in meta["featuresThings"].as_array().unwrap() {
        let (n, want) = (nt[0].as_str().unwrap(), &nt[1]);
        let got = winqpen::strategy::thing(&meta["features"], n).map(|t| serde_json::json!({ "id": t.id, "label": t.label, "about": t.about, "more": t.more, "sources": t.sources, "is": t.is }));
        assert_eq!(&got.unwrap_or(Value::Null), want, "what \"{n}\" knows differs in Rust");
    }
    let mut failed = vec![];
    for id in meta["ids"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()) {
        if let Err(e) = story(id, &out) { failed.push(format!("{id}: {e}")); }
    }
    assert!(failed.is_empty(), "these stories draw differently in Rust:\n{}", failed.join("\n"));
}

fn story(id: &str, out: &PathBuf) -> Result<(), String> {
    let s: Value = serde_json::from_str(&fs::read_to_string(root().join(format!("gallery/{id}.json"))).unwrap()).unwrap();
    let js: Value = serde_json::from_str(&fs::read_to_string(out.join(format!("{id}.json"))).unwrap()).unwrap();
    let cmds = from_json(&s, Some(id))?;
    same(&js["cmds"], &Value::Array(cmds.clone()), "cmds")?;
    let voice = voice_of(s.get("voice"));
    let d = compile(&cmds, voice.as_deref(), &no_font)?;
    if !close(js["dur"].as_f64().unwrap(), d.dur, 1e-9) { return Err(format!("dur: js {} / rust {}", js["dur"], d.dur)); }
    if js["hud"] != serde_json::json!(d.hud) { return Err(format!("hud: js {} / rust {:?}", js["hud"], d.hud)); }
    let strip = floats(out.join(format!("{id}.strokes")));
    if strip.len() != d.strip.len() { return Err(format!("{} stroke floats in js, {} in rust", strip.len(), d.strip.len())); }
    if let Some(i) = (0..strip.len()).find(|&i| !close(strip[i] as f64, d.strip[i] as f64, 1e-3)) { return Err(format!("stroke vertex {} float {}: js {} / rust {}", i / 6, i % 6, strip[i], d.strip[i])); }
    let texts = floats(out.join(format!("{id}.texts")));
    if texts.len() != d.texts.len() * 48 { return Err(format!("{} words in js, {} in rust", texts.len() / 48, d.texts.len())); }
    for (i, t) in d.texts.iter().enumerate() {
        let v = &texts[i * 48..];
        let want = [(v[0], t.x), (v[1], t.top), (v[4], t.t0), (v[5], t.t1), (v[7], t.ink as f64), (v[32], t.x + t.w), (v[33], t.top + t.h)];
        if want.iter().any(|&(a, b)| !close(a as f64, b, 1e-3)) { return Err(format!("word {i} \"{}\" sits or times differently", t.s)); }
    }
    let hits = js["hits"].as_array().unwrap();
    if hits.len() != d.hits.len() { return Err(format!("{} click targets in js, {} in rust", hits.len(), d.hits.len())); }
    for (h, r) in hits.iter().zip(&d.hits) {
        let ok = h["s"] == r.s.as_str() && h.get("box").is_some() == r.is_box && [("x", r.x), ("y", r.y), ("w", r.w), ("h", r.h), ("t", r.t)].iter().all(|(k, v)| close(h[k].as_f64().unwrap(), *v, 1e-6));
        if !ok { return Err(format!("click target {h} / rust {r:?}")); }
    }
    for (k, v) in js["views"].as_array().unwrap().iter().zip(&d.views) {
        if ![("t", v.t), ("d", v.d), ("ox", v.ox), ("oy", v.oy), ("s", v.s)].iter().all(|(n, x)| close(k[n].as_f64().unwrap(), *x, 1e-9)) { return Err(format!("view {k} / rust {v:?}")); }
    }
    if js["views"].as_array().unwrap().len() != d.views.len() || !close(js["sheet"]["w"].as_f64().unwrap(), d.sheet.0, 0.0) || !close(js["sheet"]["h"].as_f64().unwrap(), d.sheet.1, 0.0) { return Err("the views or the sheet differ".into()); }
    for (i, b) in js["beats"].as_array().unwrap().iter().enumerate() { if !close(b["drawn"].as_f64().unwrap(), d.beats[i].drawn, 1e-9) { return Err(format!("beat {} drawn by {} in js, {} in rust", i + 1, b["drawn"], d.beats[i].drawn)); } }
    if js["overflow"].as_array().unwrap().len() != d.overflow.len() { return Err("overflow differs".into()); }
    let tracks = js["tracks"].as_array().unwrap();
    if tracks.len() != d.tracks.len() || tracks.iter().zip(&d.tracks).any(|(a, k)| !close(a[0].as_f64().unwrap(), k.t0, 1e-9) || !close(a[2].as_f64().unwrap(), k.total, 1e-6)) { return Err("pen tracks differ".into()); }
    for (i, (tp, cm)) in js["tips"].as_array().unwrap().iter().zip(js["cams"].as_array().unwrap()).enumerate() {
        let t = i as f64 * 0.25;
        let mine = tip(&d, t, render::pen_rule("calm"));
        let ok = match (tp.as_array(), mine) { (None, None) => true, (Some(a), Some(p)) => close(a[0].as_f64().unwrap(), p[0], 1e-6) && close(a[1].as_f64().unwrap(), p[1], 1e-6), _ => false };
        if !ok { return Err(format!("pen tip at {t} s: js {tp} / rust {mine:?}")); }
        let c = camera(&d, t, STILL);
        if !(close(cm["x"].as_f64().unwrap(), c.x, 1e-9) && close(cm["y"].as_f64().unwrap(), c.y, 1e-9) && close(cm["s"].as_f64().unwrap(), c.s, 1e-9)) { return Err(format!("camera at {t} s: js {cm} / rust {c:?}")); }
    }
    for (h, k) in d.hits.iter().zip(js["things"].as_array().unwrap()) {
        let mine = thing(&s, &h.s);
        let ok = match (k.is_null(), &mine) { (true, None) => true, (false, Some(m)) => k["id"] == m.id.as_str() && k["label"] == m.label.as_str() && k["about"].as_str() == m.about.as_deref() && k["more"].as_str() == m.more.as_deref() && k["is"].as_str() == m.is.as_deref() && k["sources"].as_array().map_or(0, |a| a.len()) == m.sources.len(), _ => false };
        if !ok { return Err(format!("what \"{}\" knows: js {k} / rust {mine:?}", h.s)); }
    }
    Ok(())
}
