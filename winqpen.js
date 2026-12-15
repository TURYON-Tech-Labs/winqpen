// SPDX-FileCopyrightText: 2026 TURYON Tech Labs
// SPDX-License-Identifier: Apache-2.0
// WINQPen · https://github.com/TURYON-Tech-Labs/winqpen
// winqpen.js: the whole library in one classic script. Three parts, in load order: the WINQ Renderer (a script ->
// one frozen drawing), WINQ Strategy (beats -> pen commands) and the WINQ Player (draws the frozen drawing on WebGL 1).
// Loads as window.WINQPen in a browser, globalThis.WINQPen in Node. No build step: this file is the source.

// WINQ Renderer: a story script -> one frozen drawing. A script draws through `pen` (say, line, curve, box, arrow,
// marker, text, pause, pace). The renderer meshes it once: every stroke and every word carries the time it is drawn, so a
// player only moves one number (time) per frame. With a voice (lines with start/end seconds), each `pen.say()` starts the
// next spoken line, and a dry pass first prices each line's drawing so the real pass can stretch it to fit its sentence.
// Seeded, so the same script draws the same way every time. No GL, no network: the output is plain arrays.
// Loads as a classic script (window.WINQPen), so it runs on old TV browsers (Chromium 69) and in Node (globalThis.WINQPen).
(function (root) {
'use strict';
const WINQPen = root.WINQPen = root.WINQPen || {};
// The library's version (this whole file). Any change to it bumps the version; see CHANGELOG.md.
const VERSION = '0.18.0';
// The story format this library draws (FORMAT.md). A story says the format it needs in `v`; the format's number moves
// only when a story can say something an older player could not draw. 1: the nine pen commands. 2: `at`, and beats.
// 3: `view` (the camera), and boards: a story that goes on to fresh areas of a larger sheet.
const FORMAT = 3;
// the seven ink slots a script may name; a host maps each slot to a colour (the player's setInks)
const INKS = { ink: 0, dim: 1, meta: 2, hot: 3, cool: 4, hi: 5, rule: 6 };
const GLIDE = .7;      // seconds the camera takes to reach a new view
const PLAIN = { width: 1, jitter: 1 };      // a pen style: stroke width and how much the hand shakes

// THE TEXT ATLAS: a page is a 2D canvas plus a cursor; words are packed into it row by row and never redrawn.
function newPage(w, h, read) {      // read: the host reads the page back block by block (willReadFrequently)
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
  x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; return { c, x, w, h, px: 2, py: 2, row: 0, tex: null };
}
function place(pg, w, h) {
  if (pg.px + w + 2 > pg.w) { pg.px = 2; pg.py += pg.row + 2; pg.row = 0; }
  if (pg.py + h + 2 > pg.h) return null;
  const at = { x: pg.px, y: pg.py }; pg.px += w + 2; pg.row = Math.max(pg.row, h); return at;
}

// THE RENDERER. o: { page (the text atlas), voice ({ lines: [{ start, end }] } or null), pal (slot name -> index),
//   style ({ width, jitter }), font (a CSS font string -> the one to draw with; 'Kalam' is the hand) }.
// Returns { strokes, sn, texts, tn, tracks, dur, verts, page, hits, overflow, beats }: strokes are 6 floats per vertex (x, y, t, side,
// half, ink), one triangle strip; texts are 8 floats per vertex (x, y, u, v, t0, t1, xn, ink), triangles; tracks are
// where the pen tip runs (tip()); hits are the drawn words and the labelled boxes, with the time each is finished;
// overflow lists words that cross their box or the field; beats are the voiced lines with when each one's drawing ends.
// Throws 'the story atlas is full' when the page has no room: give it a fresh page and compile again.
function compile(script, o) {
  o = o || {};
  const storyPage = o.page, voice = o.voice || null, PAL = o.pal || INKS, STYLE = o.style || PLAIN, fontOf = o.font || ((f) => f);
  const views = [];      // the camera: each { t, d, x, y, w, h } says that from t, over d seconds, the screen comes to frame that rectangle of the sheet
  const strokes = [], texts = [], tracks = [], hits = [];      // hits: where each drawn word and box sits and when it is finished (drawEls)
  // Two passes: a dry one prices each spoken beat's drawing, the real one stretches that drawing to fit its own sentence.
  let dry = !!voice, now = voice ? 0 : .35, pace = 820, seed = 7, beat = -1, k = 1, segStart = 0, seg = 0; const segs = [], drawn = [];      // segs[beat]: the beat's drawing in parts, each { f (where in the line it starts, 0..1), cost, k }
  const rnd = (a) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 * 2 - 1) * a; };
  const col = (c) => PAL[c || 'ink'];

  function emit(pts, c, half, t0, dur) {     // pts: an evenly sampled polyline
    let total = 0; const cum = [0];
    for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(total); }
    const start = strokes.length;
    pts.forEach((p, i) => {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
      const t = t0 + (total ? cum[i] / total : 0) * dur, o = half + 1;
      strokes.push(p[0] + nx * o, p[1] + ny * o, t, 1, half, c, p[0] - nx * o, p[1] - ny * o, t, -1, half, c);
    });
    if (start) {      // zero-area triangles join this stroke to the last, so the whole story is one draw call
      const first = strokes.slice(start, start + 6), last = strokes.slice(start - 6, start);
      Array.prototype.splice.apply(strokes, [start, 0].concat(last, first));
    }
    return { pts, cum, total };
  }
  function sample(ctrl, step) {
    const out = [ctrl[0]];
    for (let i = 1; i < ctrl.length; i++) {
      const a = ctrl[i - 1], b = ctrl[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return out;
  }
  const quad = (a, c, b, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } return o; };
  function soften(ctrl) {    // a pen rounds its corners, and a sharp mitre on a thin mesh would spike
    if (ctrl.length < 3) return ctrl;
    const out = [ctrl[0]];
    for (let i = 1; i < ctrl.length - 1; i++) {
      const p = ctrl[i - 1], c = ctrl[i], n = ctrl[i + 1], lp = Math.hypot(c[0] - p[0], c[1] - p[1]), ln = Math.hypot(n[0] - c[0], n[1] - c[1]), r = Math.min(7, lp / 2, ln / 2);
      quad([c[0] + (p[0] - c[0]) * r / lp, c[1] + (p[1] - c[1]) * r / lp], c, [c[0] + (n[0] - c[0]) * r / ln, c[1] + (n[1] - c[1]) * r / ln], 4).forEach((q2) => out.push(q2));
    }
    out.push(ctrl[ctrl.length - 1]);
    return out;
  }
  function ink(ctrl, c, half, track) {
    const fine = sample(ctrl, 8), phase = rnd(9), bow = (rnd(.5) + (rnd(1) > 0 ? .9 : -.9)) * STYLE.jitter; half *= STYLE.width;
    const pts = fine.map((p, i) => { const a = fine[Math.max(i - 1, 0)], b = fine[Math.min(i + 1, fine.length - 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = Math.sin(i * .09 + phase) * bow; return [p[0] - (b[1] - a[1]) / n * w, p[1] + (b[0] - a[0]) / n * w]; });
    let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const dur = total / pace * k;
    if (!dry) { const t = emit(pts, c, half, now, dur); if (track !== false) tracks.push({ t0: now, t1: now + dur, pts: t.pts, cum: t.cum, total: t.total }); }
    now += dur + .045 * k;
  }
  const j = (p) => [p[0] + rnd(2.5) * STYLE.jitter, p[1] + rnd(2.5) * STYLE.jitter];
  const pen = {
    pace(v) { pace = v; },
    pause(s) { now += s * k; },
    // from here the screen frames this rectangle of the sheet (a fresh board, or the whole sheet at the end). The hand
    // lifts while the camera travels there: GLIDE seconds of its own time.
    view(x, y, w, h) {
      if (!(w > 0 && h > 0) || !isFinite(x + y)) throw new Error('pen.view takes a rectangle: x, y, w, h');
      const d = GLIDE * k, sc = Math.min(1340 / w, 806 / h);
      if (!dry) views.push({ t: now, d, x, y, w, h, s: sc, ox: (1340 - w * sc) / 2 - x * sc, oy: (806 - h * sc) / 2 - y * sc });
      now += d;
    },
    say() {        // starts the next spoken beat. The words themselves are read from the script at build time and voiced there.
      if (!voice) return;
      if (dry && beat >= 0) segs[beat][segs[beat].length - 1].cost = now - segStart;
      beat++;
      const line = voice.lines[beat];
      if (!line) throw new Error('more pen.say than voiced lines');
      if (dry) { segs[beat] = [{ f: 0, cost: 0 }]; segStart = now; return; }
      if (beat > 0) drawn[beat - 1] = now;
      if (now < line.start) now = line.start;
      seg = 0; k = segs[beat][0].k;
    },
    // what follows lands on this point of the spoken line: f is how far into the line, 0..1 (when the words that name
    // a part are said). It is drawn at the hand's own speed and started early enough to be finished just as the voice
    // passes that point; the drawing before it is fitted to the time that leaves.
    at(f) {
      if (!voice || beat < 0) return;
      if (!(f >= 0 && f <= 1)) throw new Error('pen.at takes a point in the line, 0 to 1: ' + f);
      if (dry) { const b = segs[beat], last = b[b.length - 1]; last.cost = now - segStart; b.push({ f: Math.max(f, last.f), cost: 0 }); segStart = now; return; }
      const sg = segs[beat][++seg];
      now = Math.max(now, sg.t); k = sg.k;
    },
    line(ctrl, o) {
      o = o || {};
      const span = Math.hypot(ctrl[1][0] - ctrl[0][0], ctrl[1][1] - ctrl[0][1]);       // a two-pixel shake is a lot on a ten-pixel stroke
      ink(soften(span < 30 ? ctrl : ctrl.map(j)), col(o.c), (o.w || 4.5) / 2);
    },
    curve(a, c, b, o) { o = o || {}; ink(quad(a, c, b, 24), col(o.c), (o.w || 4.5) / 2); },
    box(x, y, w, h, o) { pen.line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y - 5]], o); if (!dry) hits.push({ x, y, w, h, t: now, box: 1 }); },
    arrow(a, b, o) {
      o = o || {};
      pen.curve(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (o.bow === undefined ? 16 : o.bow)], b, o);
      const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
      [.5, -.5].forEach((t) => pen.line([[b[0] - 24 * Math.cos(th + t), b[1] - 24 * Math.sin(th + t)], b], o));
    },
    marker(x1, y, x2, h, o) { o = o || {}; const sv = pace; pace = 1400; ink([[x1, y], [x2, y]], col(o.c || 'hi'), h / 2); pace = sv; },
    text(x, y, s, o) {
      o = o || {};
      if (dry) { now += (Math.max(.25, s.length * .05) + .06) * k; return; }
      const size = o.size || 36, g = storyPage.x;
      g.font = fontOf(`400 ${size}px Kalam`);
      const w = Math.ceil(g.measureText(s).width) + 4, h = Math.ceil(size * 1.5), at = place(storyPage, w, h);
      if (!at) throw new Error('the story atlas is full');
      g.fillText(s, at.x, at.y + size * 1.1);
      const dur = Math.max(.25, s.length * .05) * k, t0 = now, t1 = now + dur, c = col(o.c), top = y - size * 1.1;
      const U = (px) => px / storyPage.w, V = (py) => py / storyPage.h;
      const vert = (vx, vy, u, v, xn) => texts.push(vx, vy, U(u), V(v), t0, t1, xn, c);
      vert(x, top, at.x, at.y, 0); vert(x + w, top, at.x + w, at.y, 1); vert(x, top + h, at.x, at.y + h, 0);
      vert(x + w, top, at.x + w, at.y, 1); vert(x + w, top + h, at.x + w, at.y + h, 1); vert(x, top + h, at.x, at.y + h, 0);
      tracks.push({ t0, t1, pts: [[x, y + 6], [x + w, y + 6]], cum: [0, w], total: w });
      if (/[\p{L}\p{N}]/u.test(s)) hits.push({ x, y: top, w, h, t: t1, s });
      now = t1 + .06 * k;
    },
  };
  if (voice) {
    script(pen); segs[beat][segs[beat].length - 1].cost = now - segStart;
    if (beat + 1 !== voice.lines.length) throw new Error('fewer pen.say than voiced lines');
    // A line with no pen.at is one part, stretched to fill its sentence. With pen.at, each later part is drawn at the
    // hand's own speed (faster only when it would not fit since the part before) and starts so that it is finished
    // LAND seconds after its point of the line: the word is on the page as it is heard. The first part gets what is left.
    const LAND = .35;
    voice.lines.forEach((l, i) => {
      const b = segs[i], dur = l.end - l.start;
      for (let j = b.length - 1; j >= 1; j--) { const sg = b[j], cost = sg.cost || 1e-9; sg.k = Math.min(1, Math.max(.4, (sg.f - b[j - 1].f) * dur / cost)); sg.t = l.start + sg.f * dur + LAND - cost * sg.k; }
      b[0].k = Math.min(2.6, Math.max(.4, (b.length > 1 ? Math.max(0, b[1].t - l.start) : dur) * .94 / b[0].cost));
    });
    dry = false; now = 0; pace = 820; seed = 7; beat = -1; k = 1;
  }
  // the progress rule sits under everything, and is always visible (t = -1)
  emit(sample([[44, 782], [1296, 782]], 8), PAL.rule, 3, -2, 1);
  const hud0 = strokes.length / 6;      // the progress rule stays put on the screen while the camera moves the rest: [0, hud0) and [hud1, end)
  script(pen);
  if (voice) drawn[beat] = now;
  const dur = Math.max(now, voice ? voice.lines[voice.lines.length - 1].end : 0) + .1;
  const hud1 = strokes.length / 6;
  emit(sample([[44, 782], [1296, 782]], 8), PAL.hot, 3, 0, dur);
  // the sheet: the screen, and every rectangle the camera frames
  const sheet = { w: Math.max.apply(null, [1340].concat(views.map((v) => v.x + v.w))), h: Math.max.apply(null, [806].concat(views.map((v) => v.y + v.h))) };
  const sv = new Float32Array(strokes), tv = new Float32Array(texts);
  // a box is its label: the words drawn inside it. ponytail: a box around more than three words is a container, not a thing, and is not clickable
  // It is clickable once both the box and its label are drawn, never before the label is finished.
  const words = hits.filter((h) => !h.box), within = (t, b) => t.x + t.w / 2 > b.x && t.x + t.w / 2 < b.x + b.w && t.y + t.h / 2 > b.y && t.y + t.h / 2 < b.y + b.h;
  const all = hits.filter((h) => h.box).map((b) => { const inside = words.filter((t) => within(t, b)); return { ...b, t: Math.max(b.t, ...inside.map((t) => t.t)), s: inside.map((t) => t.s).join(' '), n: inside.length }; });
  const boxes = all.filter((b) => b.n && b.n <= 3).sort((a, b) => b.w * b.h - a.w * a.h);
  // what does not fit: a word that sits in a box but crosses its edge, or runs off the field (measured in the font it was drawn in)
  const overflow = [];
  all.forEach((b) => words.forEach((t) => { if (within(t, b) && (t.x < b.x || t.x + t.w > b.x + b.w || t.y + t.h * .2 < b.y || t.y + t.h * .8 > b.y + b.h)) overflow.push({ s: t.s, over: 'box', by: Math.round(Math.max(b.x - t.x, t.x + t.w - b.x - b.w)) }); }));
  words.forEach((t) => { if (t.x < 0 || t.x + t.w > sheet.w || t.y < 0 || t.y + t.h > sheet.h) overflow.push({ s: t.s, over: 'field', by: Math.round(Math.max(-t.x, t.x + t.w - sheet.w)) }); });
  // beats: each spoken line and when its drawing ends; a line drawn well before its end leaves the pen resting (a hold)
  const beats = voice ? voice.lines.map((l, i) => ({ start: l.start, end: l.end, drawn: drawn[i] })) : [];
  return { strokes: sv, sn: sv.length / 6, texts: tv, tn: tv.length / 8, tracks, dur, verts: sv.length / 6 + tv.length / 8, page: storyPage, hits: boxes.concat(words), overflow, beats, views, hud: [hud0, hud1], sheet };
}

// THE STRICT FORM: a story as JSON, a list of pen commands. Nothing of it runs: only these nine commands are replayed.
const OPS = ['pace', 'pause', 'say', 'at', 'view', 'line', 'curve', 'arrow', 'box', 'marker', 'text'];
const NEEDS = { at: 2, view: 3 };      // the format a command came in with; the rest are format 1
// A story as JSON -> a script. A { cmds } story is replayed as it is. A { beats } story is laid out by WINQ Strategy,
// unless it also carries `cmds`: then it is frozen (the layout it was shared with), and that is what plays.
function fromJSON(s, id) {
  const name = id || (s && s.id);
  if (!s || typeof s !== 'object' || (id && s.id !== id)) throw new Error('not a strict story: ' + name);
  if (!(s.v >= 1) || Math.floor(s.v) !== s.v) throw new Error(`story "${name}" does not say its format ("v": ${FORMAT})`);
  if (s.v > FORMAT) throw new Error(`story "${name}" needs format ${s.v}; this WINQPen (${VERSION}) draws up to format ${FORMAT}`);
  if (Array.isArray(s.beats) && s.v < 2) throw new Error(`story "${name}" has beats, which need format 2: say "v": 2`);
  if (Array.isArray(s.beats) && !s.cmds) s = Object.assign({}, s, { cmds: WINQPen.layout(s) });
  const ops = OPS.filter((op) => (NEEDS[op] || 1) <= s.v);
  if (!Array.isArray(s.cmds)) throw new Error(`story "${name}" has neither cmds nor beats`);
  s.cmds.forEach((c, i) => { if (!Array.isArray(c) || ops.indexOf(c[0]) < 0) throw new Error(`not a strict story: ${name}: command ${i + 1} is ${JSON.stringify(Array.isArray(c) ? c[0] : c)}, not one of ${ops.join(', ')}${Array.isArray(c) && NEEDS[c[0]] ? ` ("${c[0]}" needs format ${NEEDS[c[0]]})` : ''}`); });
  return (pen) => s.cmds.forEach((c) => pen[c[0]].apply(pen, c.slice(1)));
}

// WHEN THE PEN SHOWS. The pen leads the eye, so it shows on a stroke long enough to follow and slow enough to see, and
// stays off the page for arrowheads, ticks, a symbol's small lines and anything dashed off: shown on all of those it
// flickers several times a second and jumps about. Between two strokes it shows on, it glides through the air (a
// little lifted) instead of vanishing and reappearing, passing over the small strokes it skips; after a longer rest
// than `glide` seconds it leaves, and comes back down onto the next stroke. 'calm' is all of that; 'jump' is calm
// without the glide; 'always' shows it on every stroke (as before 0.4.0); 'never' draws with no pen; or give your own
// { len (px), dur (s), speed (px a second), glide (s, 0 for none) }.
const PEN = { calm: { len: 60, dur: .2, speed: 1800, glide: 1.2 }, jump: { len: 60, dur: .2, speed: 1800, glide: 0 }, always: { len: 0, dur: 0, speed: Infinity, glide: 0 } };
const LAND_IN = .35;      // seconds the pen takes to come down onto a stroke after a rest
function tip(story, t, pen) {     // where the pen is at time t, or null when it is lifted or (by `pen`) not shown
  if (pen === 'never') return null;
  const rule = typeof pen === 'object' && pen ? pen : PEN[pen] || PEN.calm;
  const shows = (k) => { const d = k.t1 - k.t0; return k.total >= rule.len && d >= rule.dur && k.total <= rule.speed * d; };
  const tr = story.tracks; let lo = 0, hi = tr.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tr[m].t0 <= t) lo = m; else hi = m - 1; }
  const k = tr[lo]; if (!k) return null;
  if (t < k.t0 || t > k.t1 + .05 || !shows(k)) {      // not on a stroke it shows on: in the air, or away
    if (!rule.glide) return null;
    let p = lo, n = lo; while (p >= 0 && !(shows(tr[p]) && tr[p].t1 <= t)) p--;      // the last stroke it showed on, and the next
    while (n < tr.length && !(shows(tr[n]) && tr[n].t0 > t)) n++;
    if (n >= tr.length) return null;
    const to = tr[n].pts[0]; let from, f;
    if (p >= 0 && tr[n].t0 - tr[p].t1 <= rule.glide) { from = tr[p].pts[tr[p].pts.length - 1]; f = (t - tr[p].t1) / (tr[n].t0 - tr[p].t1); }
    else { if (tr[n].t0 - t > LAND_IN) return null; from = [to[0] + 46, to[1] - 60]; f = 1 - (tr[n].t0 - t) / LAND_IN; }
    const e = f * f * (3 - 2 * f), lift = Math.sin(Math.PI * f) * Math.min(18, Math.hypot(to[0] - from[0], to[1] - from[1]) * .15);
    return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e - lift];
  }
  const want = Math.min(1, (t - k.t0) / (k.t1 - k.t0)) * k.total; let a = 0, b = k.cum.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (k.cum[m] <= want) a = m; else b = m; }
  const f = k.cum[b] > k.cum[a] ? (want - k.cum[a]) / (k.cum[b] - k.cum[a]) : 0;
  return [k.pts[a][0] + (k.pts[b][0] - k.pts[a][0]) * f, k.pts[a][1] + (k.pts[b][1] - k.pts[a][1]) * f];
}
// THE CAMERA. Where the sheet sits on the 1340 x 806 screen at t: a point (px, py) of the sheet is drawn at
// (x + px * s, y + py * s). A story with no views never moves: { 0, 0, 1 }.
const STILL = { x: 0, y: 0, s: 1 };
function camera(story, t, start) {      // start: where the camera is before the story's first view (STILL)
  const vs = story.views; start = start || STILL; if (!vs || !vs.length) return start;
  let i = -1; while (i + 1 < vs.length && vs[i + 1].t <= t) i++;
  if (i < 0) return start;
  const to = vs[i], from = i ? vs[i - 1] : { ox: start.x, oy: start.y, s: start.s }, f = Math.min(1, (t - to.t) / (to.d || 1e-9)), e = f * f * (3 - 2 * f);
  return { x: from.ox + (to.ox - from.ox) * e, y: from.oy + (to.oy - from.oy) * e, s: from.s + (to.s - from.s) * e };
}
function toSheet(story, x, y, t) { const c = camera(story, t); return [(x - c.x) / c.s, (y - c.y) / c.s]; }      // a point of the screen -> the sheet (for hitAt)
function hitAt(story, x, y, t) {      // the drawn word or box under (x, y), in the story's own pixels, once it is finished
  return story.hits.find((h) => h.t <= t && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) || null;
}

// A GROWING STORY'S CLOCK. A story that was asked about is its main part plus answers, each answer its own small
// story that plays where it was asked (`at`, in the main story's seconds) while the main story holds still. One clock
// runs through them all: timeline(main's duration, [{ at, dur }]) -> { total, where(g) }, and where(g) says which part
// plays at g and at what time of its own: { i (0 the main story, k the k-th answer), m (the main story's time),
// local (the part's own time), off (seconds of answers before this stretch of the main story) }.
// Answers are taken in order of `at`, and in the order given when two share one.
function timeline(mainDur, asks) {
  const order = asks.map((a, k) => k).sort((x, y) => asks[x].at - asks[y].at || x - y), G = [];
  let off = 0; order.forEach((k) => { G[k] = asks[k].at + off; off += asks[k].dur; });
  return {
    total: mainDur + off, order, G,
    where(g) {
      let o = 0;
      for (let n = 0; n < order.length; n++) {
        const k = order[n], a = asks[k];
        if (g < G[k]) return { i: 0, m: g - o, local: g - o, off: o };
        if (g < G[k] + a.dur) return { i: k + 1, m: a.at, local: g - G[k], off: o };
        o += a.dur;
      }
      const m = Math.min(mainDur, g - o); return { i: 0, m, local: m, off: o };
    },
  };
}

Object.assign(WINQPen, { VERSION, FORMAT, INKS, newPage, place, compile, fromJSON, OPS, PEN, tip, hitAt, camera, toSheet, timeline });
})(typeof window !== 'undefined' ? window : globalThis);

// WINQ Strategy: a story as meaning (beats) -> the nine pen commands. Each spoken line is one beat: what it names, the
// numbers, what changes, what breaks; never pixels. A beat's `form` picks a strategy (flow, change, quantity, timeline,
// territory, compare, zoom, fail, loop, stack, scene, multiples, note, graph, hero), which lays the beat out in the next free region
// of the screen, in reading order, and draws it with the pen. Deterministic: no randomness here (the renderer seeds the
// hand), so the same beats draw the same story. Data in, commands out: nothing in a beat runs.
// After the renderer: WINQPen.layout(story) -> cmds; WINQPen.fromJSON plays a { beats } story directly.
(function (root) {
'use strict';
const WINQPen = root.WINQPen = root.WINQPen || {};
const LEFT = 50, RIGHT = 1290, TOP = 84, BOTTOM = 764, GAP = 34, W = RIGHT - LEFT;
// ponytail: text widths are estimated (Kalam Bold is about half an em a letter) so layout runs in Node with no font;
// the compiled story's `overflow` is the real measurement, and the bench shows it
const EM = .54;
// Kalam-Bold.ttf hmtx advances, ASCII 32..126 in thousandths of an em.
// Layout also runs without a canvas. Sum integers before scaling on both hosts.
const KALAM = [
  385, 478, 484, 780, 592, 991, 786, 220, 478, 530, 375, 600, 262, 531, 237, 282,
  513, 302, 583, 547, 545, 506, 542, 472, 590, 506, 246, 306, 475, 672, 616, 608,
  1078, 630, 624, 617, 666, 551, 542, 597, 651, 309, 486, 602, 546, 756, 631, 619,
  549, 659, 601, 552, 544, 595, 532, 785, 585, 561, 646, 463, 600, 521, 422, 619,
  258, 510, 567, 489, 539, 488, 435, 481, 563, 260, 260, 493, 266, 819, 554, 456,
  538, 519, 362, 467, 451, 486, 422, 710, 474, 520, 480, 462, 456, 626, 586
];
function labelEm(s) {
  let units = 0;
  for (const ch of s) units += KALAM[ch.charCodeAt(0) - 32] || (ch === '–' ? 624 : 1000);
  return units / 1000;
}
const WIDTH = { full: W, half: (W - GAP) / 2, third: (W - 2 * GAP) / 3, twothirds: W - (W - 2 * GAP) / 3 - GAP };
const SIZE = { flow: 'full', change: 'full', quantity: 'half', timeline: 'full', territory: 'full', compare: 'full', zoom: 'full', fail: 'half', loop: 'half', stack: 'half', scene: 'full', multiples: 'full', note: 'full', graph: 'full', hero: 'full' };
const HEIGHT = { flow: 120, change: 190, quantity: null, timeline: 130, territory: 210, compare: 250, zoom: 220, fail: 120, loop: 250, stack: null, scene: 160, multiples: 130, note: 44, graph: 250, hero: 360 };
const FORMS = Object.keys(SIZE);
// what each form reads from its beat, besides what every beat takes. A field that is in neither list is a mistake.
// (0.15) `grow` draws the beat larger to fill its region, `heading` and `count` label its board, and `about`, `more`,
// `sources` are a card for the whole picture (reached by clicking its heading or its label)
const EVERY = ['say', 'form', 'size', 'h', 'hold', 'on', 'id', 'c', 'board', 'grow', 'heading', 'count', 'tag', 'about', 'more', 'sources'];
const FIELDS = { flow: ['steps', 'via', 'hotEdges'], change: ['before', 'after', 'op', 'unit'], quantity: ['items', 'label', 'scale', 'unit', 'base'], timeline: ['events', 'unit', 'scale'], territory: ['regions', 'cross'],
  compare: ['left', 'right', 'join', 'rows'], zoom: ['whole', 'focus', 'inside'], fail: ['at', 'steps', 'broken', 'label', 'side'], loop: ['steps', 'label'], stack: ['layers', 'top', 'bottom'],
  scene: ['things', 'links', 'continue', 'spacing'], multiples: ['n', 'odd', 'oddLabel', 'labels', 'shape', 'label'], note: ['text'], graph: ['nodes', 'edges'], hero: ['thing', 'callouts'] };
const THING = ['id', 'label', 'sym', 'hot', 'on', 'c', 'value', 'show', 'at', 'when', 'about', 'more', 'sources', 'is'];
// what a thing carries that is not drawn: silent until someone points at it (thing())
const KNOWS = { about: 'a sentence or two', more: 'a story id or a path to one', sources: 'a list of where its claims come from' };

// OBJECTS: drawn things that are data, not code. The library's live in objects.js, outside the core, so it grows
// without touching layout; a host loads it after this file (WINQPen.addObjects). The core keeps only the symbols drawn
// by code (SYMBOLS, in layout). An object is drawn in a 100 x 100 box: `d` is SVG path data in the thing's own ink,
// `dim` and `hot` path data in those inks, and `o` its circles, [cx, cy, r] or [cx, cy, r, 'dim' | 'hot']. Drawn in
// that order: d, o, dim, hot. A story may bring its own (`objects`, by name), which win over these.
// ponytail: paths take M L H V Q C Z (absolute or relative) and no arcs (a circle is `o`); a cubic is drawn as one
// quadratic, the only curve the pen has. Enough for hand-drawn objects; an SVG with arcs needs converting first.
const OBJECTS = Object.create(null);
// the symbols drawn by code in layout (SYMBOLS), named here so lint can tell a known name from a typo
const SYMBOL_NAMES = ['db', 'page', 'person', 'server', 'cloud', 'lock', 'chip', 'meter', 'phone', 'laptop', 'key', 'packet'];
const hasOwn = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
// path data -> pen moves in the 100 x 100 box: ['line', [[x, y], ...]] or ['curve', a, k, b]. Throws on what it cannot read.
function pathMoves(d, name) {
  const fail = (why) => { throw new Error(`object "${name}": ${why}`); };
  if (typeof d !== 'string') fail('path data is a string');
  const re = /[A-Za-z]|-?\d*\.?\d+/g, tok = d.match(re) || [];
  if (d.replace(re, '').replace(/[\s,]/g, '')) fail(`path data has something that is not a command or a number: "${d.replace(re, '').replace(/[\s,]/g, '')}"`);
  const out = [], isCmd = (v) => /^[A-Za-z]$/.test(v);
  let i = 0, cmd = '', x = 0, y = 0, x0 = 0, y0 = 0, run = null, moved = false;
  const n = () => { const v = tok[i]; if (v === undefined || isCmd(v)) fail(`"${cmd}" needs more numbers`); i++; return +v; };
  const flush = () => { if (run && run.length > 1) out.push(['line', run]); run = null; };
  while (i < tok.length) {
    if (isCmd(tok[i])) cmd = tok[i++]; else if (!cmd) fail('path data starts with M');
    const C = cmd.toUpperCase(), bx = cmd === C ? 0 : x, by = cmd === C ? 0 : y;
    if (C === 'M') { flush(); x = bx + n(); y = by + n(); x0 = x; y0 = y; run = [[x, y]]; moved = true; cmd = cmd === C ? 'L' : 'l'; continue; }
    if (C === 'Z') { if (run) run.push([x0, y0]); x = x0; y = y0; flush(); cmd = ''; continue; }
    if (!moved) fail(`"${cmd}" before M`);
    if (!run) run = [[x, y]];      // after Z, the next stroke starts where the last one closed
    if (C === 'L') { x = bx + n(); y = by + n(); run.push([x, y]); }
    else if (C === 'H') { x = bx + n(); run.push([x, y]); }
    else if (C === 'V') { y = by + n(); run.push([x, y]); }
    else if (C === 'Q' || C === 'C') {
      let kx = bx + n(), ky = by + n();
      if (C === 'C') { const k2x = bx + n(), k2y = by + n(), ex = bx + n(), ey = by + n(); kx = (3 * (kx + k2x) - x - ex) / 4; ky = (3 * (ky + k2y) - y - ey) / 4; flush(); out.push(['curve', [x, y], [kx, ky], [ex, ey]]); x = ex; y = ey; }
      else { const ex = bx + n(), ey = by + n(); flush(); out.push(['curve', [x, y], [kx, ky], [ex, ey]]); x = ex; y = ey; }
      run = [[x, y]];
    } else fail(`"${cmd}" is not a path command this pen draws (M L H V Q C Z)`);
  }
  flush();
  return out;
}
// an object -> [ink, move] in drawing order; ink null is the thing's own. ['ring', cx, cy, r] is a circle.
function objectMoves(o, name) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(`object "${name}": { d, o, dim, hot }`);
  const bad = Object.keys(o).find((k) => ['d', 'o', 'dim', 'hot'].indexOf(k) < 0); if (bad) throw new Error(`object "${name}": "${bad}" is not one of d, o, dim, hot`);
  const out = [], path = (k, ink) => { if (o[k] !== undefined) pathMoves(o[k], name).forEach((m) => out.push([ink, m])); };
  path('d', null);
  if (o.o !== undefined) {
    if (!Array.isArray(o.o)) throw new Error(`object "${name}": o is a list of circles`);
    o.o.forEach((r) => {
      if (!Array.isArray(r) || r.length < 3 || r.length > 4 || !r.slice(0, 3).every((v) => typeof v === 'number' && isFinite(v)) || (r.length === 4 && r[3] !== 'dim' && r[3] !== 'hot')) throw new Error(`object "${name}": a circle is [cx, cy, r] or [cx, cy, r, 'dim' | 'hot']`);
      out.push([r[3] || null, ['ring', r[0], r[1], r[2]]]);
    });
  }
  path('dim', 'dim'); path('hot', 'hot');
  return out;
}

function layout(story) {
  const beats = story && story.beats;
  if (!Array.isArray(beats) || !beats.length) throw new Error('a beat story needs beats: [...]');
  const cmds = [], things = Object.create(null);      // names come from the story: no built-in keys (__proto__, constructor) to collide with
  let x = LEFT, y = TOP, rowH = 0;
  // BOARDS (format 3). The sheet is boards of one screen each, two across, then down. A story starts on the first; when
  // it is full, or a beat asks (`"board": true`), the story turns to the next and the camera follows. Nothing is erased.
  const boards = story.v >= 3; let board = 0, bx = 0, by = 0;
  function turn() { board++; bx = (board % 2) * 1340; by = Math.floor(board / 2) * 806; x = LEFT; y = TOP; rowH = 0; cmds.push(['view', bx, by, 1340, 806]); }
  const r1 = (v) => { if (!isFinite(v)) throw new Error('a beat gave a number that is not one'); return Math.round(v * 10) / 10; };
  const pt = (p) => [r1(p[0]), r1(p[1])];
  const o = (c, w) => { const r = {}; if (c && c !== 'ink') r.c = c; if (w) r.w = w; return r; };
  const words = (v) => String(v == null ? '' : v);
  const num = (v, what) => { const n = +v; if (!isFinite(n)) throw new Error(`${what}: not a number (${v})`); return n; };
  const list = (v, what) => { if (!Array.isArray(v) || !v.length) throw new Error(`${what}: needs a list`); return v; };
  const unknowing = (v) => Object.keys(KNOWS).find((k) => v[k] !== undefined && (k === 'sources' ? !Array.isArray(v[k]) || !v[k].every((x) => typeof x === 'string' && x) : typeof v[k] !== 'string' || !v[k]));
  const item = (v) => {
    if (!v || typeof v !== 'object') return { label: v };
    const bad = Object.keys(v).find((k) => THING.indexOf(k) < 0); if (bad) throw new Error(`beat ${beatNo}: a thing has the field "${bad}", which nothing reads (a thing takes: ${THING.join(', ')})`);
    const wrong = unknowing(v);
    if (wrong) throw new Error(`beat ${beatNo}: a thing's "${wrong}" must be ${KNOWS[wrong]}${wrong === 'sources' ? ' (strings)' : ''}`);
    if (v.is !== undefined && (typeof v.is !== 'string' || !v.is.trim())) throw new Error(`beat ${beatNo}: a thing's "is" names a thing drawn elsewhere on the sheet`);
    return v;
  };

  // ---- the pen, in field pixels
  const line = (pts, c, w) => cmds.push(['line', pts.map(pt), o(c, w)]);
  const curve = (a, k, b, c, w) => cmds.push(['curve', pt(a), pt(k), pt(b), o(c, w)]);
  const arrow = (a, b, c, bow) => cmds.push(['arrow', pt(a), pt(b), Object.assign(o(c), { bow: bow === undefined ? 6 : bow })]);
  const box = (bx, by, bw, bh, c, w) => cmds.push(['box', r1(bx), r1(by), r1(bw), r1(bh), o(c, w)]);
  const fit = (s, size, maxW) => Math.max(14, Math.min(size, maxW / Math.max(1, s.length * EM)));
  const tw = (s, size) => s.length * size * EM;
  // text centred on (cx, cy), shrunk to maxW; returns its size
  function say(s, cx, cy, size, c, maxW) {
    s = words(s); if (!s) return 0; size = fit(s, size, maxW || W);
    cmds.push(['text', r1(cx - tw(s, size) / 2), r1(cy + size * .35), s, Object.assign({ size: r1(size) }, o(c))]); return size;
  }
  function sayLeft(s, lx, cy, size, c, maxW) {
    s = words(s); if (!s) return 0; size = fit(s, size, maxW || W);
    cmds.push(['text', r1(lx), r1(cy + size * .35), s, Object.assign({ size: r1(size) }, o(c))]); return size;
  }
  function circle(cx, cy, r, c, w) {      // eight quadratic arcs: a hand's circle, not a compass's
    const k = r / Math.cos(Math.PI / 8);
    for (let i = 0; i < 8; i++) {
      const a0 = (i - 2) * Math.PI / 4, a1 = a0 + Math.PI / 4, am = a0 + Math.PI / 8;
      curve([cx + r * Math.cos(a0), cy + r * Math.sin(a0)], [cx + k * Math.cos(am), cy + k * Math.sin(am)], [cx + r * Math.cos(a1), cy + r * Math.sin(a1)], c, w);
    }
  }
  const head = (b, ang, c) => [.5, -.5].forEach((t) => line([[b[0] - 20 * Math.cos(ang + t), b[1] - 20 * Math.sin(ang + t)], b], c));
  function cross(cx, cy, s, c) { line([[cx - s, cy - s], [cx + s, cy + s]], c || 'hot', 6); line([[cx + s, cy - s], [cx - s, cy + s]], c || 'hot', 6); }
  // where the line from a box's centre toward p leaves the box, pushed out by pad
  function edge(t, p, pad) {
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2, dx = p[0] - cx, dy = p[1] - cy;
    const s = Math.min(Math.abs(dx) > 1e-6 ? (t.w / 2) / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-6 ? (t.h / 2) / Math.abs(dy) : 1e9), n = Math.hypot(dx, dy) || 1;
    return [cx + dx * s + dx / n * (pad || 10), cy + dy * s + dy / n * (pad || 10)];
  }
  const centre = (t) => [t.x + t.w / 2, t.y + t.h / 2];
  function link(a, b, c, label, lc, bow) {      // an arrow from thing a to thing b, labelled at its middle; bow arcs it over what is between
    const lift = bow || 0, p = edge(a, centre(b)), q = edge(b, centre(a)), up = Math.abs(q[0] - p[0]) >= Math.abs(q[1] - p[1]);
    if (lift) { p[1] = a.y - 6; q[1] = b.y - 6; p[0] = a.x + a.w / 2; q[0] = b.x + b.w / 2; }
    // an arc ends pointing down into its box, not along the chord: its head follows the curve where it arrives
    if (lift) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - lift]; curve(p, m, q, c); head(q, Math.atan2(q[1] - m[1], q[0] - m[0]), c); }
    else arrow(p, q, c, up ? 6 : 0);
    if (label) say(label, (p[0] + q[0]) / 2 + (up ? 0 : 14 + tw(words(label), 20) / 2), (p[1] + q[1]) / 2 - (lift ? lift / 2 - 22 : (up ? 22 : 0)), 20, lc || c || 'meta', Math.max(90, Math.abs(q[0] - p[0]) * .6));
  }
  // `on`: the words of the beat's sentence that name a part. The part lands on the page as the voice says them.
  // When they are said comes from the voice (voice.lines[i].cues: seconds into the line, measured by voice.mjs).
  // ponytail: with no measured cue, where the words sit in the text stands in for when they are spoken; that guess
  // was up to a second late on real lines, so voice the story before judging its timing
  let saying = '', beatNo = 0, cues = null, lineDur = 0, cued = false;
  function cue(v) {
    if (!v || typeof v !== 'object' || v.on === undefined) return;
    const i = saying.toLowerCase().indexOf(words(v.on).toLowerCase());
    if (i < 0 || !words(v.on)) throw new Error(`beat ${beatNo}: on "${v.on}" is not in what the beat says ("${saying.slice(0, 50)}…")`);
    cued = true; const at = cues && cues[words(v.on).toLowerCase()];
    cmds.push(['at', Math.round(Math.min(1, at !== undefined && lineDur > 0 ? at / lineDur : i / saying.length) * 1000) / 1000]);
  }
  const kept = [];      // every rect a beat registers, in order: a grown beat scales its own (grown())
  const keep = (id, t) => { if (id !== undefined && id !== '') things[String(id)] = t; kept.push(t); return t; };

  // ---- symbols: a known shape reads faster than a word in a box. Each fits a w x h box at (sx, sy).
  const SYMBOLS = {
    db(sx, sy, w, h, c) { const e = h * .14, cx = sx + w / 2; curve([sx, sy + e], [cx, sy - e], [sx + w, sy + e], c); curve([sx, sy + e], [cx, sy + 3 * e], [sx + w, sy + e], c); line([[sx, sy + e], [sx, sy + h - e]], c); line([[sx + w, sy + e], [sx + w, sy + h - e]], c); curve([sx, sy + h - e], [cx, sy + h + e], [sx + w, sy + h - e], c); },
    page(sx, sy, w, h, c) { const f = Math.min(w, h) * .25; line([[sx, sy], [sx + w - f, sy], [sx + w, sy + f], [sx + w, sy + h], [sx, sy + h], [sx, sy - 4]], c); line([[sx + w - f, sy], [sx + w - f, sy + f], [sx + w, sy + f]], c); [.42, .6, .78].forEach((k, i) => line([[sx + w * .18, sy + h * k], [sx + w * (i === 2 ? .6 : .82), sy + h * k]], 'dim', 3)); },
    person(sx, sy, w, h, c) { const r = h * .17, cx = sx + w / 2; circle(cx, sy + r + 2, r, c); line([[cx, sy + 2 * r + 6], [cx, sy + h * .68]], c); line([[cx - w * .3, sy + h * .45], [cx + w * .3, sy + h * .45]], c); line([[cx - w * .25, sy + h], [cx, sy + h * .68], [cx + w * .25, sy + h]], c); },
    server(sx, sy, w, h, c) { const u = h / 3; for (let i = 0; i < 3; i++) { line([[sx, sy + i * u + 3], [sx + w, sy + i * u + 3], [sx + w, sy + (i + 1) * u - 3], [sx, sy + (i + 1) * u - 3], [sx, sy + i * u - 1]], c); line([[sx + w * .14, sy + (i + .5) * u], [sx + w * .22, sy + (i + .5) * u]], 'hot', 5); } },
    cloud(sx, sy, w, h, c) { const b = sy + h * .8; curve([sx + w * .12, b], [sx - w * .1, sy + h * .45], [sx + w * .3, sy + h * .4], c); curve([sx + w * .3, sy + h * .4], [sx + w * .45, sy - h * .1], [sx + w * .68, sy + h * .32], c); curve([sx + w * .68, sy + h * .32], [sx + w * 1.08, sy + h * .3], [sx + w * .88, b], c); line([[sx + w * .88, b], [sx + w * .12, b]], c); },
    lock(sx, sy, w, h, c) { const t = sy + h * .45; line([[sx, t], [sx + w, t], [sx + w, sy + h], [sx, sy + h], [sx, t - 4]], c); curve([sx + w * .22, t], [sx + w * .22, sy - h * .15], [sx + w * .5, sy + 2], c); curve([sx + w * .5, sy + 2], [sx + w * .78, sy - h * .15], [sx + w * .78, t], c); line([[sx + w / 2, t + h * .18], [sx + w / 2, t + h * .36]], 'hot', 6); },
    chip(sx, sy, w, h, c) { const i = Math.min(w, h) * .2; line([[sx + i, sy + i], [sx + w - i, sy + i], [sx + w - i, sy + h - i], [sx + i, sy + h - i], [sx + i, sy + i - 4]], c); for (let k = 1; k <= 3; k++) { const fx = sx + i + (w - 2 * i) * k / 4, fy = sy + i + (h - 2 * i) * k / 4; line([[fx, sy], [fx, sy + i - 4]], c, 3); line([[fx, sy + h - i + 4], [fx, sy + h]], c, 3); line([[sx, fy], [sx + i - 4, fy]], c, 3); line([[sx + w - i + 4, fy], [sx + w, fy]], c, 3); } },
    meter(sx, sy, w, h, c) { const cx = sx + w / 2, by = sy + h * .85, r = Math.min(w / 2, h * .8); curve([cx - r, by], [cx, by - r * 1.95], [cx + r, by], c); line([[cx - r, by], [cx + r, by]], c); line([[cx, by], [cx + r * .55, by - r * .7]], 'hot', 6); },
    phone(sx, sy, w, h, c) { const pw = Math.min(w, h * .55), px = sx + (w - pw) / 2; line([[px, sy], [px + pw, sy], [px + pw, sy + h], [px, sy + h], [px, sy - 4]], c); line([[px + pw * .35, sy + h * .88], [px + pw * .65, sy + h * .88]], c, 3); },
    laptop(sx, sy, w, h, c) { line([[sx + w * .12, sy + h * .72], [sx + w * .12, sy], [sx + w * .88, sy], [sx + w * .88, sy + h * .72]], c); line([[sx, sy + h], [sx + w * .12, sy + h * .72], [sx + w * .88, sy + h * .72], [sx + w, sy + h], [sx - 4, sy + h]], c); },
    key(sx, sy, w, h, c) { const r = Math.min(w, h) * .22, cy = sy + h / 2; circle(sx + r + 2, cy, r, c); line([[sx + 2 * r + 4, cy], [sx + w, cy]], c); line([[sx + w * .72, cy], [sx + w * .72, cy + h * .2]], c); line([[sx + w * .9, cy], [sx + w * .9, cy + h * .26]], c); },
    packet(sx, sy, w, h, c) { const ph = Math.min(h, w * .7), py = sy + (h - ph) / 2; line([[sx, py], [sx + w, py], [sx + w, py + ph], [sx, py + ph], [sx, py - 4]], c); line([[sx, py], [sx + w / 2, py + ph * .5], [sx + w, py]], c, 3); },
  };
  // a story's own objects win over the library's; a name nobody knows is drawn as a box with its label (lint says so)
  const mine = story.objects;
  if (mine !== undefined && (!mine || typeof mine !== 'object' || Array.isArray(mine))) throw new Error('objects: { name: { d, o, dim, hot } }');
  const known = (k) => typeof k === 'string' && (hasOwn(mine, k) || hasOwn(SYMBOLS, k) || hasOwn(OBJECTS, k));
  function symbol(kind, sx, sy, w, h, c) {
    if (!hasOwn(mine, kind) && hasOwn(SYMBOLS, kind)) { SYMBOLS[kind](sx, sy, w, h, c); return; }
    const at = (p) => [sx + p[0] * w / 100, sy + p[1] * h / 100];
    objectMoves(hasOwn(mine, kind) ? mine[kind] : OBJECTS[kind], kind).forEach(([ink, m]) => {
      const col = ink || c;
      if (m[0] === 'line') line(m[1].map(at), col);
      else if (m[0] === 'curve') curve(at(m[1]), at(m[2]), at(m[3]), col);
      else { const p = at([m[1], m[2]]); circle(p[0], p[1], m[3] * w / 100, col); }
    });
  }
  // one thing: a symbol with its label under it, or a box with its label inside. Returns where it sits (for links).
  function thing(t, cx, cy, bw, bh, c) {
    cue(t); t = item(t); const col = t.hot ? 'hot' : (t.c || (t.is ? 'dim' : c)), label = words(t.label);      // `is`: seen before, so drawn quieter
    if (known(t.sym)) {
      const s = Math.min(bw, bh - 30), sx = cx - s / 2, sy = cy - bh / 2;
      symbol(t.sym, sx, sy, s, s, col); say(label, cx, sy + s + 22, 22, col, bw + 30);
      return keep(t.id || label, { x: sx, y: sy, w: s, h: s });
    }
    box(cx - bw / 2, cy - bh / 2, bw, bh, col); say(label, cx, cy, 28, col, bw - 18);
    return keep(t.id || label, { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh });
  }

  function caption(s, cx, cy, size, c) {
    if (s) cmds.push(['text', r1(cx - labelEm(s) * size / 2), r1(cy + size * .35), s, Object.assign({ size: r1(size) }, o(c))]);
  }

  // Reserve the middle 32% between centres for future returns. Never look at later beats.
  let routeSize = 0;      // final field pixels, shared by outgoing and return labels
  function spacedScene(b, R, ts, k) {
    if (b.links !== undefined && !Array.isArray(b.links)) throw new Error('scene.spacing: expected a list of links');
    const cell = R.w / ts.length, links = b.links || [], names = ts.map((t) => words(t.id || t.label));
    if (b.spacing !== 'auto') throw new Error('scene.spacing: expected "auto"');
    if (ts.some((t, i) => !known(t.sym) || !names[i] || names.indexOf(names[i]) !== i))
      throw new Error('scene.spacing: use distinct names and known symbols');
    if (links.some((l) => !l || typeof l !== 'object')) throw new Error('scene.spacing: expected a link');
    const widest = (items) => items.reduce((w, t) => Math.max(w, labelEm(words(t.label))), 1);
    const name = Math.min(27, 56 / k, cell * .68 / widest(ts), R.h / 6);
    const side = Math.min(110, R.h - name * 2, cell - Math.max(52, 68 / k));
    const route = Math.min(21, 44 / k, name * .8, (cell - side - 32) / widest(links));
    if (side * k < 60 || name * k < 18 || route * k < 14) throw new Error('scene.spacing: shorten labels or give the row more room');
    routeSize = r1(r1(route) * k);
    const top = R.y + (R.h - side - name * 1.6) / 2;
    ts.forEach((t, i) => {
      cue(t);
      const cx = R.x + cell * (i + .5), c = t.hot ? 'hot' : (t.c || (t.is ? 'dim' : b.c));
      const x = cx - side / 2;
      symbol(t.sym, x, top, side, side, c);
      caption(words(t.label), cx, top + side + name, name, c);
      keep(names[i], { x, y: top, w: side, h: side });
    });
    const used = [];
    links.forEach((l) => {
      cue(l);
      const i = names.indexOf(l.from), j = names.indexOf(l.to), gap = Math.min(i, j);
      if (gap < 0 || Math.abs(i - j) !== 1 || used[gap]) throw new Error('scene.spacing: use one link per neighbouring pair');
      used[gap] = true;
      link(things[l.from], things[l.to], l.hot ? 'hot' : 'dim');
      caption(words(l.label), R.x + cell * (gap + 1), top + side / 2 - route * 1.15, route, l.hot ? 'hot' : 'meta');
    });
  }

  // ---- the strategies: each draws one beat in its region R = { x, y, w, h }
  const S = {
    flow(b, R) {      // how does it get from A to B: steps in reading order, joined by arrows
      const steps = list(b.steps, 'flow.steps'), n = steps.length, via = b.via || [], gap = via.some(Boolean) ? 110 : 76;
      const bw = Math.min(230, (R.w - (n - 1) * gap) / n), bh = Math.min(steps.some((s) => known(item(s).sym)) ? 120 : 78, R.h - 10), cy = R.y + R.h / 2;
      const x0 = R.x + (R.w - (n * bw + (n - 1) * gap)) / 2, at = [];
      steps.forEach((s, i) => {
        const t = thing(s, x0 + i * (bw + gap) + bw / 2, cy, bw, bh, b.c);
        if (i) { const a = at[i - 1]; link(a, t, item(s).hot && b.hotEdges !== false ? 'hot' : 'dim', via[i - 1]); keep(`${item(steps[i - 1]).id || item(steps[i - 1]).label}>${item(s).id || item(s).label}`, { x: (a.x + a.w + t.x) / 2 - 10, y: cy - 10, w: 20, h: 20 }); }
        at.push(t);
      });
    },
    change(b, R) {      // what changed: the same things in two states, and the operation between them
      const sw = (R.w - 170) / 2, sides = [b.before || {}, b.after || {}], all = sides.flatMap((s) => list(s.items, 'change items'));
      const numeric = all.every((v) => v && typeof v === 'object' && v.value !== undefined && v.value !== '' && isFinite(+v.value));
      const max = numeric ? Math.max(...all.map((v) => num(item(v).value, 'change value'))) : 1;
      sides.forEach((s, k) => {
        const sx = R.x + k * (sw + 170), c = k ? (b.c || 'ink') : 'dim', items = s.items, n = items.length;
        cue(s);
        say(s.label, sx + sw / 2, R.y + 14, 24, k ? 'meta' : 'dim', sw);
        if (k === 1) { const ax = R.x + sw + 25, ay = R.y + R.h / 2 + 8; arrow([ax, ay], [ax + 120, ay], 'hot', 18); say(b.op, ax + 60, ay - 34, 24, 'hot', 160); }
        const top = R.y + 40, bot = R.y + R.h - (numeric ? 30 : 0), cw = Math.min(numeric ? 110 : 230, sw / n);      // words need wider boxes than bars
        items.forEach((v, i) => {
          v = item(v); const cx = sx + (sw - n * cw) / 2 + (i + .5) * cw, col = v.hot ? 'hot' : c;
          if (numeric) {
            cue(v);
            const h = (bot - top) * num(v.value, 'change value') / max;
            line([[cx, bot], [cx, bot - Math.max(4, h)]], col, Math.min(26, cw * .5)); say(v.label === undefined ? `${v.value}${b.unit ? ' ' + b.unit : ''}` : v.label, cx, bot + 22, 20, col, cw - 4);
          } else thing(v, cx, (top + bot) / 2, cw - 14, Math.min(64, bot - top), col);
        });
      });
    },
    quantity(b, R) {      // how much, how much more: bars drawn to scale (log when the spread is huge), real numbers beside them
      const items = list(b.items, 'quantity.items').map(item), n = items.length, vals = items.map((v) => num(v.value, 'quantity value'));
      const pos = vals.filter((v) => v > 0), log = b.scale ? b.scale === 'log' : (pos.length === n && Math.max(...pos) / Math.min(...pos) > 1000);
      // `base`: the axis starts there, so a small difference between large numbers shows (630 vs 633); the start is written under it
      const base = !log && b.base !== undefined ? num(b.base, 'quantity.base') : 0;
      if (base && !(base < Math.min(...vals))) throw new Error(`beat ${beatNo}: quantity.base (${base}) must be below the smallest value`);
      const lo = log ? Math.log10(Math.min(...pos)) - .5 : base, hi = log ? Math.log10(Math.max(...pos)) : Math.max(...vals);
      const rowH = (R.h - (b.label ? 34 : 0) - (log ? 24 : 0)) / n, labW = Math.min(R.w * .32, 210), valW = Math.min(150, R.w * .25), x0 = R.x + labW, x1 = R.x + R.w - valW;
      let y0 = R.y; if (b.label) { sayLeft(b.label, R.x, R.y + 12, 22, 'meta', R.w); y0 += 34; }
      items.forEach((v, i) => {
        cue(v);
        const cy = y0 + (i + .5) * rowH, col = v.hot ? 'hot' : (v.c || 'ink'), f = log ? (Math.log10(Math.max(vals[i], 1e-9)) - lo) / (hi - lo) : base ? (vals[i] - base) / (hi - base) : vals[i] / (hi || 1);
        sayLeft(v.label, R.x, cy, 24, col, labW - 14);
        const end = x0 + Math.max(8, (x1 - x0) * f);
        line([[x0, cy], [end, cy]], col, Math.min(14, rowH * .3));
        sayLeft(v.show || `${vals[i]}${b.unit ? ' ' + b.unit : ''}`, end + 12, cy, 22, col, valW + (x1 - end) - 16);
        keep(v.id || v.label, { x: x0, y: cy - 10, w: end - x0, h: 20 });
      });
      if (log) sayLeft('(each step to the right is 10× more)', x0, y0 + n * rowH + 6, 16, 'dim', x1 - x0);
      if (base) { const by = y0 + n * rowH; line([[x0 - 6, by - 2], [x0 + 6, by - 14]], 'dim', 2.5); line([[x0 - 6, by + 8], [x0 + 6, by - 4]], 'dim', 2.5); sayLeft(`(from ${base}${b.unit ? ' ' + b.unit : ''})`, x0 + 14, by + 4, 16, 'dim', x1 - x0); }
    },
    timeline(b, R) {      // when, in what order: events spaced by real time, not evenly
      // `scale: "log"` spaces events by the logarithm of `at`, for mixed scales (20 minutes, then 10 hours)
      const ev = list(b.events, 'timeline.events').map(item), log = b.scale === 'log', ats = ev.map((e) => { const a = num(e.at, 'timeline at'); if (log && !(a > 0)) throw new Error(`beat ${beatNo}: a log timeline needs every at above 0`); return log ? Math.log10(a) : a; }), lo = Math.min(...ats), hi = Math.max(...ats);
      const ay = R.y + R.h * .5, x0 = R.x + 40, x1 = R.x + R.w - 100, X = (a) => x0 + (hi > lo ? (a - lo) / (hi - lo) : .5) * (x1 - x0);
      arrow([R.x, ay], [R.x + R.w, ay], 'dim', 0);
      let lastRight = -1e9, flip = false;
      ev.forEach((e, i) => {
        cue(e);
        const ex = X(ats[i]), col = e.hot ? 'hot' : 'ink', s = words(e.label), size = 24, wide = tw(s, size);
        flip = ex - wide / 2 < lastRight + 16 ? !flip : false;      // too close to the last label: go below the axis instead
        if (e.hot) circle(ex, ay, 9, 'hot', 5); else line([[ex, ay - 12], [ex, ay + 12]], col);
        say(s, ex, flip ? ay + 64 : ay - 36, size, col, (x1 - x0) / Math.max(2, ev.length - 1) * 1.6);
        if (e.when !== undefined) say(`${e.when}${b.unit && /^-?[\d.,]+$/.test(words(e.when)) ? ' ' + b.unit : ''}`, ex, flip ? ay + 90 : ay + 30, 18, 'dim', 120);      // "20 min" keeps its own unit
        if (!flip) lastRight = ex + wide / 2;
        keep(e.id || s, { x: ex - 12, y: ay - 12, w: 24, h: 24 });
      });
      if (log) sayLeft('(each step to the right is 10× later)', R.x, R.y + R.h - 8, 16, 'dim', R.w);
    },
    territory(b, R) {      // where is the line, and what crosses it: regions with their things, one crossing drawn hot
      const regions = list(b.regions, 'territory.regions'), n = regions.length, g = 60, rw = (R.w - (n - 1) * g) / n;
      regions.forEach((rg, k) => {
        cue(rg);
        const rx = R.x + k * (rw + g), col = rg.hot ? 'hot' : 'dim';
        line([[rx, R.y], [rx + rw, R.y], [rx + rw, R.y + R.h], [rx, R.y + R.h], [rx, R.y - 4]], col, 2.5);
        sayLeft(rg.label, rx + 14, R.y + 22, 22, rg.hot ? 'hot' : 'meta', rw - 28);
        const items = rg.items || [], m = items.length, iw = Math.min(150, (rw - 40) / Math.max(1, m) - 20);
        items.forEach((t, i) => thing(t, rx + (rw / m) * (i + .5), R.y + 44 + (R.h - 54) / 2, iw, Math.min(known(item(t).sym) ? 110 : 64, R.h - 70), b.c));
        keep(rg.id || rg.label, { x: rx, y: R.y, w: rw, h: R.h });
      });
      (b.cross ? [].concat(b.cross) : []).forEach((x) => { cue(x); const a = things[x.from], z = things[x.to]; if (!a || !z) throw new Error(`territory.cross: no thing "${a ? x.to : x.from}"`); link(a, z, x.c || 'hot', x.label, x.c || 'hot', x.over ? 70 : 0); });
    },
    compare(b, R) {      // A or B: two columns that share most parts; the parts that differ are hot
      if (b.join === 'table') { S.table(b, R); return; }
      const cols = [b.left || {}, b.right || {}], cw = (R.w - 80) / 2;
      line([[R.x + R.w / 2, R.y + 6], [R.x + R.w / 2, R.y + R.h - 6]], 'dim', 2);
      cols.forEach((col, k) => {
        const steps = list(col.steps, 'compare steps'), n = steps.length, cx = R.x + k * (cw + 80) + cw / 2, stack = b.join === 'stack';
        say(col.label, cx, R.y + 14, 28, 'meta', cw);
        const gap = stack ? 6 : 38, bh = Math.min(58, (R.h - 44 - (n - 1) * gap) / n), bw = Math.min(cw * .8, 340); let prev = null;
        steps.forEach((s, i) => {
          const t = thing(s, cx, R.y + 44 + i * (bh + gap) + bh / 2, bw, bh, col.c);
          if (prev && !stack) arrow([cx, prev.y + prev.h + 4], [cx, t.y - 4], 'dim', 0);
          prev = t;
        });
      });
    },
    table(b, R) {      // compare as rows: the same attribute (score, cost) side by side, no arrows; `rows` names each row
      const cols = [b.left || {}, b.right || {}], sides = cols.map((c) => list(c.steps, 'compare steps')), rows = b.rows === undefined ? null : list(b.rows, 'compare.rows');
      const n = Math.max(sides[0].length, sides[1].length), rw = rows ? Math.min(260, R.w * .28) : 0, cw = (R.w - rw) / 2, rh = (R.h - 44) / n, size = Math.min(30, rh * .5);
      cols.forEach((c, k) => say(c.label, R.x + rw + (k + .5) * cw, R.y + 14, 28, 'meta', cw - 20));
      line([[R.x, R.y + 36], [R.x + R.w, R.y + 36]], 'dim', 2);
      for (let i = 0; i < n; i++) {
        const cy = R.y + 44 + (i + .5) * rh;
        if (rows && rows[i] !== undefined) sayLeft(rows[i], R.x + 8, cy, size * .85, 'meta', rw - 16);
        sides.forEach((steps, k) => {
          if (steps[i] === undefined) return;
          const v = item(steps[i]), label = words(v.label), cx = R.x + rw + (k + .5) * cw; cue(v);
          const sz = say(label, cx, cy, size, v.hot ? 'hot' : (v.c || cols[k].c || 'ink'), cw - 24), w = tw(label, sz);
          keep(v.id || label, { x: cx - w / 2, y: cy - sz * .75, w, h: sz * 1.5 });
        });
        if (i < n - 1) line([[R.x, cy + rh / 2], [R.x + R.w, cy + rh / 2]], 'dim', 1.5);
      }
    },
    zoom(b, R) {      // what is inside that part: the whole, the one part, and that part magnified
      const whole = b.whole || {}, parts = list(whole.parts, 'zoom.whole.parts'), n = parts.length, f = Math.max(0, Math.min(n - 1, +b.focus || 0));
      const ww = R.w * .52, cr = Math.min(R.h / 2 - 8, R.w * .2), ccx = R.x + R.w - cr - 10, ccy = R.y + R.h / 2;
      line([[R.x, R.y + 30], [R.x + ww, R.y + 30], [R.x + ww, R.y + R.h], [R.x, R.y + R.h], [R.x, R.y + 26]], 'dim', 2.5);
      sayLeft(whole.label, R.x + 14, R.y + 12, 24, 'meta', ww);
      const pw = Math.min(150, (ww - 30) / n - 16), ph = Math.min(64, R.h - 90); let fp = null;
      parts.forEach((p, i) => { const t = thing(i === f ? Object.assign({}, item(p), { hot: true }) : p, R.x + 15 + (ww - 30) / n * (i + .5), R.y + 30 + (R.h - 30) / 2, pw, ph); if (i === f) fp = t; });
      line([[fp.x + fp.w + 6, fp.y], [ccx - cr * .5, ccy - cr * .87]], 'dim', 2); line([[fp.x + fp.w + 6, fp.y + fp.h], [ccx - cr * .5, ccy + cr * .87]], 'dim', 2);
      circle(ccx, ccy, cr, 'hot', 5);
      const inside = b.inside || {}, rows = (inside.items || []).map((v) => words(item(v).label)), lh = Math.min(34, (cr * 1.5) / (rows.length + (inside.label ? 1 : 0)));
      let ly = ccy - (rows.length + (inside.label ? 1 : 0) - 1) * lh / 2;
      if (inside.label) { say(inside.label, ccx, ly, 24, 'hot', cr * 1.6); ly += lh; }
      rows.forEach((s) => { say(s, ccx, ly, 22, 'ink', cr * 1.7); ly += lh; });
      keep(b.id || inside.label, { x: ccx - cr, y: ccy - cr, w: 2 * cr, h: 2 * cr });
    },
    fail(b, R) {      // where exactly it breaks: the mark goes on the thing (or the hop) that fails, never in a caption beside it
      let t;
      if (b.at !== undefined) { t = things[String(b.at)]; if (!t) throw new Error(`fail.at: nothing drawn yet is called "${b.at}" (ids so far: ${Object.keys(things).join(', ')})`); }
      else {
        const steps = list(b.steps, 'fail.steps'), k = Math.max(1, Math.min(steps.length - 1, +b.broken || 1));
        S.flow({ steps: steps.map((s, i) => (i === k ? Object.assign({}, item(s), { hot: true }) : s)), hotEdges: false }, { x: R.x, y: R.y, w: R.w, h: R.h - 40 });
        const a = item(steps[k - 1]), z = item(steps[k]); t = things[`${a.id || a.label}>${z.id || z.label}`];
        // a symbol's label hangs under it: the fail's label goes under that, not on it
        const zb = things[z.id || z.label]; t = { x: t.x, y: t.y, w: t.w, h: t.h, below: zb.y + zb.h + 30 + (steps.some((x) => known(item(x).sym)) ? 40 : 0) };
      }
      const cx = t.x + t.w / 2, cy = t.y + t.h / 2, s = Math.min(26, Math.max(16, Math.min(t.w, t.h) * .35));
      cue(b);      // a fail's own `on` times the mark, not the steps before it
      cross(cx, cy, s);
      if (b.label) {
        const below = b.side !== 'above', ly = below ? (t.below || t.y + t.h + 46) : t.y - 34;
        say(b.label, cx, ly, 26, 'hot', b.at !== undefined ? 420 : R.w);
      }
    },
    loop(b, R) {      // what keeps it going: steps round a circle, each arc pointing to the next
      const steps = list(b.steps, 'loop.steps').map(item), n = steps.length, cx = R.x + R.w / 2, cy = R.y + R.h / 2 + 6;
      const r = Math.min(R.h / 2 - 34, R.w / 2 - 130), gap = Math.min(.5, Math.PI / n * .55);
      steps.forEach((s, i) => {
        cue(s);
        const a = -Math.PI / 2 + i * 2 * Math.PI / n, a0 = a + gap, a1 = a + 2 * Math.PI / n - gap, am = (a0 + a1) / 2, k = r / Math.cos((a1 - a0) / 2);
        const P = (ang, rr) => [cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)], col = s.hot ? 'hot' : 'ink';
        const lx = cx + (r + 18) * Math.cos(a), ly = cy + (r + 18) * Math.sin(a), c = Math.cos(a), size = 24, label = words(s.label);
        if (Math.abs(c) < .3) say(label, lx, ly + (Math.sin(a) < 0 ? -6 : 10), size, col, 260);
        else if (c > 0) sayLeft(label, lx, ly, size, col, R.x + R.w - lx);
        else { const sz = fit(label, size, lx - R.x); sayLeft(label, lx - tw(label, sz), ly, sz, col, lx - R.x); }
        keep(s.id || label, { x: lx - 12, y: ly - 12, w: 24, h: 24 });
        curve(P(a0, r), P(am, k), P(a1, r), 'dim'); head(P(a1, r), a1 + Math.PI / 2, 'dim');
      });
      if (b.label) say(b.label, cx, cy, 24, 'meta', r * 1.5);
    },
    stack(b, R) {      // which layer: the whole stack thin, the layer in play thick and hot
      const ends = b.top || b.bottom, layers = list(b.layers, 'stack.layers').map(item), n = layers.length, g = 8, lh = Math.min(56, (R.h - (n - 1) * g) / n), lw = Math.min(R.w - (ends ? 190 : 0), 520), lx = ends ? R.x : R.x + (R.w - lw) / 2;
      layers.forEach((l, i) => { cue(l); const ly = R.y + i * (lh + g); box(lx, ly, lw, lh, l.hot ? 'hot' : 'dim', l.hot ? 6 : 3); say(l.label, lx + lw / 2, ly + lh / 2, 26, l.hot ? 'hot' : 'ink', lw - 30); keep(l.id || l.label, { x: lx, y: ly, w: lw, h: lh }); });
      if (ends) { const ax = lx + lw + 26; arrow([ax, R.y + n * (lh + g) - g], [ax, R.y], 'dim', 0); sayLeft(b.top, ax + 14, R.y + 12, 20, 'dim', 150); sayLeft(b.bottom, ax + 14, R.y + n * (lh + g) - g - 12, 20, 'dim', 150); }
    },
    scene(b, R, k) {      // what is it, at a glance: known shapes, not boxes, and what passes between them
      const ts = list(b.things, 'scene.things').map(item), n = ts.length, cw = R.w / n, s = Math.min(110, R.h - 40, cw - 60);
      if (b.spacing !== undefined) return spacedScene(b, R, ts, k || 1);
      ts.forEach((t, i) => thing(t, R.x + cw * (i + .5), R.y + (R.h - 30) / 2 + 4, known(t.sym) ? s + 30 : Math.min(200, cw - 70), known(t.sym) ? s + 30 : 70, b.c));
      const at = ts.map((t) => words(t.id || t.label));      // a link between things that are not neighbours arcs over the ones between
      (b.links || []).forEach((l) => { cue(l); const a = things[l.from], z = things[l.to]; if (!a || !z) throw new Error(`scene.links: no thing "${a ? l.to : l.from}"`);
        const ia = at.indexOf(words(l.from)), iz = at.indexOf(words(l.to)); link(a, z, l.hot ? 'hot' : 'dim', l.label, l.hot ? 'hot' : 'meta', ia >= 0 && iz >= 0 && Math.abs(ia - iz) > 1 ? 50 : 0); });
    },
    multiples(b, R) {      // which one, among many alike: one shape repeated, the odd ones hot
      const n = Math.max(1, Math.min(40, Math.round(num(b.n, 'multiples.n')))), odd = new Set([].concat(b.odd === undefined ? [] : b.odd).map(Number)), labels = b.labels || [];
      const shaped = known(b.shape), under = shaped && labels.length ? 24 : 0;      // labels under symbols take a line of each row
      const perRow = n > 16 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / perRow), capH = b.label ? 34 : 0, cell = Math.min(110, R.w / perRow, (R.h - capH - (b.oddLabel ? 30 : 0) - rows * under) / rows);
      const sz = cell * .7, x0 = R.x + (R.w - perRow * cell) / 2, bottom = R.y + rows * cell + rows * under;
      for (let i = 0; i < n; i++) {
        const cx = x0 + (i % perRow + .5) * cell, cy = R.y + (Math.floor(i / perRow) + .5) * cell + Math.floor(i / perRow) * under, col = odd.has(i) ? 'hot' : 'dim';
        if (shaped) symbol(b.shape, cx - sz / 2, cy - sz / 2, sz, sz, col);
        else box(cx - sz / 2, cy - sz / 2, sz, sz, col, odd.has(i) ? 6 : 3);
        keep(`${b.id || 'copy'}${i + 1}`, { x: cx - sz / 2, y: cy - sz / 2, w: sz, h: sz });
        if (labels[i] !== undefined) {      // a label may be a thing, with a card of its own (about, sources)
          // inside a box; under a symbol, where it can be read
          const lab = item(labels[i]); cue(lab); say(lab.label, cx, shaped ? cy + sz / 2 + 14 : cy, shaped ? 20 : 22, odd.has(i) || lab.hot ? 'hot' : 'ink', shaped ? cell - 6 : sz - 8);
          if (lab.id !== undefined) keep(lab.id, { x: cx - sz / 2, y: cy - sz / 2, w: sz, h: sz });
        }
        if (odd.has(i) && b.oddLabel) say(b.oddLabel, cx, bottom + 14, 22, 'hot', Math.max(160, cell * 2));
      }
      if (b.label) say(b.label, R.x + R.w / 2, bottom + (b.oddLabel ? 46 : 16), 22, 'meta', R.w);
    },
    hero(b, R) {      // one thing drawn large, with callouts pointing at its parts (`at`: [x, y] on the thing, 0 to 100)
      if (b.thing === undefined) throw new Error(`beat ${beatNo}: hero.thing: the one thing to draw`);
      const calls = (b.callouts === undefined ? [] : list(b.callouts, 'hero.callouts')).map(item), s = Math.min(R.h - 40, R.w * .42), ox = R.x + (R.w - s) / 2, oy = R.y;
      if (calls.length > 6) throw new Error(`beat ${beatNo}: hero.callouts: at most 6 (there are ${calls.length})`);
      // the thing itself, as thing() draws one, with its name written large under it
      cue(b.thing); const t = item(b.thing), col = t.hot ? 'hot' : (t.c || (t.is ? 'dim' : b.c)), name = words(t.label);
      if (known(t.sym)) symbol(t.sym, ox, oy, s, s, col); else box(ox, oy, s, s, col);
      say(name, ox + s / 2, known(t.sym) ? oy + s + 6 : oy + s / 2, 34, col, s + 80); keep(t.id || name, { x: ox, y: oy, w: s, h: s });
      // each callout goes on the side of its point, at its height, pushed apart so no two touch, kept inside the region
      const where = calls.map((c, i) => {
        const a = c.at === undefined ? [i % 2 ? 80 : 20, 50] : c.at;
        if (!Array.isArray(a) || a.length !== 2 || !a.every((v) => typeof v === 'number' && isFinite(v))) throw new Error(`beat ${beatNo}: a callout's "at" is [x, y] on the thing, 0 to 100`);
        return { i, k: a[0] < 50 ? 0 : 1, p: [ox + a[0] * s / 100, oy + a[1] * s / 100] };
      }), y = [], top = R.y + 18, bot = R.y + R.h - 18, apart = 52;
      [0, 1].forEach((k) => {
        const side = where.filter((w) => w.k === k).sort((a, z) => a.p[1] - z.p[1] || a.i - z.i);
        side.forEach((w, j) => { y[w.i] = Math.max(w.p[1], j ? y[side[j - 1].i] + apart : top); });
        for (let j = side.length - 1; j >= 0; j--) y[side[j].i] = Math.min(y[side[j].i], j === side.length - 1 ? bot : y[side[j + 1].i] - apart);
      });
      const room = (R.w - s) / 2 - 60;
      where.forEach((w) => {
        const c = calls[w.i], label = words(c.label), col = c.hot ? 'hot' : (c.c || 'ink'); cue(c);
        const sz = fit(label, 28, room), lw = tw(label, sz), lx = w.k ? ox + s + 40 : ox - 40, tx = w.k ? lx + 10 : lx - 10 - lw;
        sayLeft(label, tx, y[w.i], sz, col, room);
        line([[lx, y[w.i]], w.p], 'dim', 2.5); circle(w.p[0], w.p[1], 6, col, 3);
        keep(c.id || label, { x: tx, y: y[w.i] - sz * .75, w: lw, h: sz * 1.5 });
      });
    },
    note(b, R) { sayLeft(b.text, R.x, R.y + R.h / 2, b.size || 28, b.c || 'meta', R.w); },
    graph(b, R) {      // what can happen next: nodes in columns, each one right of what leads to it; an edge back arcs over the top
      const nodes = list(b.nodes, 'graph.nodes').map(item), name = (t) => words(t.id || t.label), idx = Object.create(null);
      nodes.forEach((t, i) => { idx[name(t)] = i; });
      // an edge to a node listed earlier goes back (a retry, a loop): nodes are listed in reading order, so the story says which way is forward
      const edges = list(b.edges, 'graph.edges').map((e) => {
        if (!e || typeof e !== 'object' || Array.isArray(e)) throw new Error(`beat ${beatNo}: graph.edges: each edge is { from, to, label, hot, on }`);
        const bad = Object.keys(e).find((k) => ['from', 'to', 'label', 'hot', 'on'].indexOf(k) < 0);
        if (bad) throw new Error(`beat ${beatNo}: a graph edge has the field "${bad}", which nothing reads (an edge takes: from, to, label, hot, on)`);
        const a = idx[words(e.from)], z = idx[words(e.to)];
        if (a === undefined || z === undefined) throw new Error(`beat ${beatNo}: graph.edges: no node "${a === undefined ? e.from : e.to}"`);
        if (a === z) throw new Error(`beat ${beatNo}: graph.edges: "${e.from}" points at itself`);
        return { e: e, a: a, z: z, back: z < a };
      });
      const col = nodes.map(() => 0), row = [], count = [];
      nodes.forEach((t, i) => { edges.forEach((d) => { if (!d.back && d.z === i) col[i] = Math.max(col[i], col[d.a] + 1); }); row[i] = count[col[i]] || 0; count[col[i]] = row[i] + 1; });
      const cols = count.length, rows = Math.max(...count), lane = edges.some((d) => d.back || col[d.z] - col[d.a] > 1) ? 70 : 0;
      const gap = edges.some((d) => !d.back && d.e.label) ? 110 : 76, bw = Math.min(230, (R.w - (cols - 1) * gap) / cols), cellH = (R.h - lane) / rows;
      const bh = Math.min(nodes.some((t) => known(t.sym)) ? 120 : 78, cellH - 34), x0 = R.x + (R.w - (cols * bw + (cols - 1) * gap)) / 2;
      const at = [], done = edges.map(() => false);
      nodes.forEach((t, i) => {
        at[i] = thing(t, x0 + col[i] * (bw + gap) + bw / 2, R.y + lane + (R.h - lane) / 2 + (row[i] - (count[col[i]] - 1) / 2) * cellH, bw, bh, b.c);
        edges.forEach((d, k) => {      // each edge as soon as both its ends are drawn, so the pen follows the reading
          if (done[k] || d.a > i || d.z > i) return; done[k] = true; cue(d.e);
          const p = at[d.a], q = at[d.z], arc = d.back || col[d.z] - col[d.a] > 1;
          // ponytail: an arc leaves from the top of its box, so one from a node stacked under another crosses it; keep loops between top-row nodes
          const full = arc ? Math.max(40, 2 * (Math.min(p.y, q.y) - R.y - 16)) : 0;
          // an arc's name sits under its top; when the arc is too narrow there for the words, the name goes above and the arc is drawn lower
          const named = arc && d.e.label && tw(words(d.e.label), 20) / 2 + 8 > Math.abs(q.x + q.w / 2 - p.x - p.w / 2) / 2 * Math.sqrt(24 / full), lift = named ? Math.max(40, full - 56) : full;
          link(p, q, d.e.hot ? 'hot' : 'dim', named ? null : d.e.label, d.e.hot ? 'hot' : 'meta', lift);
          if (named) say(d.e.label, (p.x + p.w / 2 + q.x + q.w / 2) / 2, Math.min(p.y, q.y) - 6 - lift / 2 - 18, 20, d.e.hot ? 'hot' : 'meta', Math.max(90, Math.abs(q.x - p.x) * .6));
          const mx = arc ? (p.x + p.w / 2 + q.x + q.w / 2) / 2 : (centre(p)[0] + centre(q)[0]) / 2, my = arc ? Math.min(p.y, q.y) - 6 - lift / 2 : (centre(p)[1] + centre(q)[1]) / 2;
          keep(`${name(nodes[d.a])}>${name(nodes[d.z])}`, { x: mx - 10, y: my - 10, w: 20, h: 20 });
        });
      });
    },
  };

  // ---- the screen: each beat takes the next free region in reading order (left to right, then down)
  const placed = [];      // what each beat so far takes up, for the error when the screen is full
  // the height a beat takes when it says none
  const natural = (b) => (HEIGHT[b.form] != null ? HEIGHT[b.form] : b.form === 'quantity' ? 46 * list(b.items, 'quantity.items').length + (b.label ? 34 : 0) + 34 : 64 * list(b.layers, 'stack.layers').length);
  function region(b) {
    const size = b.size || SIZE[b.form], w = WIDTH[size]; if (!w) throw new Error(`size "${size}": one of ${Object.keys(WIDTH).join(', ')}`);
    const h = b.h !== undefined ? num(b.h, 'h') : natural(b);
    if (x > LEFT && x + w > RIGHT + 1) { x = LEFT; y += rowH + GAP; rowH = 0; }
    const n = cmds.filter((c) => c[0] === 'say').length;
    if (y + h > BOTTOM + 1 && boards && y > TOP) { turn(); placed.length = 0; }      // the board is full: on to the next
    if (y + h > BOTTOM + 1) throw new Error(`the story does not fit one screen: beat ${n} ("${words(b.say).slice(0, 40)}") needs ${Math.round(h)} px below y = ${Math.round(y)}, and the screen ends at ${BOTTOM}. `
      + `So far: ${placed.join('; ')}. Beats of size "half" or "third" share a row: make some of them share, lower an "h", or drop a beat`
      + (boards ? '.' : `; or say "v": 3, and the story goes on to a fresh board when one is full.`));
    placed.push(`beat ${n} ${b.form} ${size} ${Math.round(h)} px tall at y ${Math.round(y)}`);
    const R = { x: x + bx, y: y + by, w, h }; x += w + GAP; rowH = Math.max(rowH, h); return R;
  }
  // `grow`: the beat is drawn at its natural size in a smaller region, then everything it drew is scaled up to fill
  // its own, symbols, words and bars alike (true: as much as the region's height allows; a number: that factor). 1 to 3.
  function grown(b, R) {
    if (b.grow === undefined || b.grow === false) { S[b.form](b, R); return; }
    const k = Math.max(1, Math.min(3, b.grow === true ? R.h / natural(b) : num(b.grow, 'grow'))), c0 = cmds.length, t0 = kept.length;
    S[b.form](b, { x: R.x, y: R.y, w: R.w / k, h: R.h / k }, k);
    if (k === 1) return;
    const P = (p) => [r1(R.x + (p[0] - R.x) * k), r1(R.y + (p[1] - R.y) * k)], L = (v) => r1(v * k);
    cmds.slice(c0).forEach((c) => {
      const o = c[c.length - 1];
      if (c[0] === 'line') c[1] = c[1].map(P);
      else if (c[0] === 'curve') { c[1] = P(c[1]); c[2] = P(c[2]); c[3] = P(c[3]); }
      else if (c[0] === 'arrow') { c[1] = P(c[1]); c[2] = P(c[2]); o.bow = L(o.bow); }
      else if (c[0] === 'box' || c[0] === 'text') { const q = P([c[1], c[2]]); c[1] = q[0]; c[2] = q[1]; if (c[0] === 'box') { c[3] = L(c[3]); c[4] = L(c[4]); } else o.size = L(o.size); }
      if (o && typeof o === 'object' && o.w) o.w = L(o.w);
    });
    kept.slice(t0).filter((t, i, all) => all.indexOf(t) === i).forEach((t) => { t.x = R.x + (t.x - R.x) * k; t.y = R.y + (t.y - R.y) * k; t.w *= k; t.h *= k; });
  }
  // `heading`: the board's theme, at its top (beside the kicker on the first); `count` ("12 / 60"): over the beat's corner
  function heads(b, R) {
    if (b.heading !== undefined) { const kick = beatNo === 1 && story.kicker ? tw(words(story.kicker), 22) + 30 : 0; sayLeft(b.heading, LEFT + bx + kick, by + 48, 28, 'meta', W * .7 - kick); }
    if (b.count !== undefined && R) { const s = words(b.count); sayLeft(s, R.x + R.w - tw(s, 18), R.y - 12, 18, 'dim', 200); }
  }
  // `tag` ("Security / breach / HashiCorp"): what this one beat is about, written over its picture, which moves down for it
  function tagged(b, R) {
    if (b.tag === undefined) return R;
    sayLeft(b.tag, R.x, R.y + 14, 26, 'meta', R.w * .8);
    return { x: R.x, y: R.y + 44, w: R.w, h: R.h - 44 };
  }
  // A continuation adds ink to the preceding scene. Resolve names after grow has scaled
  // its rectangles. Each symbol has one centre and each gap has one lower lane.
  let scene = null;
  function continueScene(b) {
    const fail = (reason) => { throw new Error(`beat ${beatNo} (scene.continue): ${reason}`); };
    if (!scene) fail('needs a preceding scene on this board');
    const extra = ['things', 'links', 'spacing', 'size', 'h', 'grow', 'board', 'heading', 'count', 'tag', 'c'].find((k) => b[k] !== undefined);
    if (extra) fail(`put "${extra}" on the opening scene`);
    const resolve = (name) => {
      const i = scene.names.indexOf(name);
      if (typeof name !== 'string' || !name || i < 0 || i !== scene.names.lastIndexOf(name)) fail(`expected one scene symbol named "${name}"`);
      const t = things[name];
      if (!known(scene.items[i].sym) || !t || t.w < 60) fail(`"${name}" needs a symbol at least 60 px wide`);
      return i;
    };
    list(b.continue, 'scene.continue').forEach((a) => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) fail('expected a mark, link or focus');
      const mark = a.at !== undefined, keys = a.focus !== undefined ? ['focus', 'on'] : mark ? ['at', 'sym', 'hot', 'on'] : ['from', 'to', 'label', 'hot', 'on'];
      const bad = Object.keys(a).find((k) => keys.indexOf(k) < 0);
      if (bad) fail(`unexpected field "${bad}"`);
      cue(a);
      const c = a.hot ? 'hot' : 'cool';
      if (a.focus !== undefined) {
        if (!boards) fail('focus needs format 3');
        if (!Array.isArray(a.focus) || a.focus.length > 2) fail('focus takes up to two symbol names');
        scene.focused = a.focus.length > 0;
        if (!scene.focused) { cmds.push(['view', bx, by, 1340, 806]); return; }
        a.focus.forEach(resolve);
        const u = things[a.focus[0]], v = things[a.focus[a.focus.length - 1]];
        // Include the labels when following a route. A single symbol gets a tighter detail view.
        const pair = u !== v, cx = (centre(u)[0] + centre(v)[0]) / 2, cy = centre(u)[1] + (pair ? .13 * u.w : 0);
        // Keep the edges of a detail shot inside the gaps, away from neighbouring captions.
        const w = pair ? Math.min(1340, Math.max(Math.abs(u.x - v.x) + u.w + 64, u.w * 2.65)) : u.w + 12;
        const h = w * 806 / 1340, margin = h < 806 - TOP && u.y >= by + TOP ? TOP - 8 : 0;
        const left = Math.max(bx, Math.min(bx + 1340 - w, cx - w / 2)), top = Math.max(by + margin, Math.min(by + 806 - h, cy - h / 2));
        cmds.push(['view', r1(left), r1(top), r1(w), r1(h)]);
      } else if (mark) {
        const i = resolve(a.at), t = things[a.at], p = centre(t), s = t.w * .46;
        if (!known(a.sym)) fail(`unknown mark "${a.sym}"`);
        if (scene.marks[i]) fail(`already marked "${a.at}"`);
        scene.marks[i] = true;
        symbol(a.sym, p[0] - s / 2, p[1] - s / 2, s, s, c);
      } else {
        const i = resolve(a.from), j = resolve(a.to), gap = Math.min(i, j);
        if (Math.abs(i - j) !== 1) fail('link two neighbours');
        if (scene.lanes[gap]) fail('lower lane already used');
        scene.lanes[gap] = true;
        const u = things[a.from], v = things[a.to], dir = j - i, r = u.w;
        const y = u.y + .72 * r, x1 = centre(u)[0] + dir * (r / 2 + 10), x2 = centre(v)[0] - dir * (r / 2 + 10);
        const mid = (x1 + x2) / 2, bend = .34 * r, width = Math.abs(x2 - x1);
        if (width < 48) fail('leave at least 68 px between symbols');
        curve([x1, y], [mid, y + bend], [x2, y], c, Math.max(4, r / 36));
        head([x2, y], Math.atan2(-bend, x2 - mid), c);
        if (a.label) {
          if (routeSize) {
            const room = Math.min(width - 12, (width + r + 20) * .32 - 12);
            const size = Math.min(routeSize, room / Math.max(1, labelEm(words(a.label))));
            if (typeof a.label !== 'string' || size < 14) fail('use a shorter link label');
            caption(a.label, mid, y + bend + size * .16, size, c);
            return;
          }
          if (typeof a.label !== 'string' || tw(a.label, 14) > width - 12) fail('use a shorter link label');
          say(a.label, mid, y + bend, Math.max(14, Math.min(36, r * .18)), c, width - 12);
        }
      }
    });
  }
  beats.forEach((b, i) => {
    if (!b || FORMS.indexOf(b.form) < 0) throw new Error(`beat ${i + 1}: form must be one of ${FORMS.join(', ')}`);
    const bad = Object.keys(b).find((k) => EVERY.indexOf(k) < 0 && FIELDS[b.form].indexOf(k) < 0);
    if (bad) throw new Error(`beat ${i + 1} (${b.form}): the field "${bad}" is not one it reads (${b.form} takes: ${FIELDS[b.form].join(', ')}; every beat: ${EVERY.join(', ')})`);
    const wrong = unknowing(b); if (wrong) throw new Error(`beat ${i + 1}: its "${wrong}" must be ${KNOWS[wrong]}${wrong === 'sources' ? ' (strings)' : ''}`);
    cmds.push(['say']); saying = words(b.say); beatNo = i + 1; cued = false;
    const vl = story.voice && story.voice.lines && story.voice.lines[i]; cues = vl && vl.cues || null; lineDur = vl ? vl.end - vl.start : 0;
    if (b.board) { if (!boards) throw new Error(`beat ${i + 1}: a new board needs format 3: say "v": 3`); if (i) { turn(); placed.length = 0; } }
    const continuing = b.form === 'scene' && b.continue !== undefined;
    if (!continuing) {
      if (scene && scene.focused && !b.board) cmds.push(['view', bx, by, 1340, 806]);
      scene = null; routeSize = 0;
    }
    if (b.form !== 'fail') cue(b);      // a beat's own `on` holds the whole beat until those words
    if (i === 0 && story.kicker) sayLeft(story.kicker, LEFT, 48, b.form === 'scene' && b.spacing === 'auto' && b.heading === undefined ? 34 : 22, 'dim', W);
    if (continuing) continueScene(b);
    else if (b.form === 'fail' && b.at !== undefined) { heads(b, null); S.fail(b, null); } else { const R = region(b); heads(b, R); grown(b, tagged(b, R)); }
    const next = beats[i + 1];
    if (b.form === 'scene' && !continuing && next && next.form === 'scene' && next.continue !== undefined) {
      const items = b.things.map(item);
      scene = { items, names: items.map((t) => words(t.id || t.label)), marks: [], lanes: [] };
    }
    if (b.hold && !cued) cmds.push(['pause', num(b.hold, 'hold')]);      // a beat whose parts land on their words already rests after the last one
  });
  // the story lands: as the last line ends, the camera pulls back to the whole sheet
  if (board > 0 && story.land !== false) cmds.push(['at', 1], ['view', 0, 0, 2680, (Math.floor(board / 2) + 1) * 806]);
  return cmds;
}

// WHAT A DRAWN THING KNOWS. A click finds a drawn word or box (hitAt); this finds the thing it names in the story's
// beats, by id or by label (case and spacing ignored), and what is attached to it: { id, label, about, more, sources }.
// A thing named twice answers with the one that carries the most. null when nothing in the beats has that name.
function thing(story, name) {
  const key = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase(), want = key(name || ''), found = [];
  if (!want || !story || !Array.isArray(story.beats)) return null;
  (function walk(v) {
    if (Array.isArray(v)) { v.forEach((x) => (typeof x === 'string' ? key(x) === want && found.push({ label: x }) : walk(x))); return; }
    if (!v || typeof v !== 'object') return;
    if ((v.label !== undefined && key(v.label) === want) || (typeof v.id === 'string' && key(v.id) === want) || (typeof v.heading === 'string' && key(v.heading) === want)) found.push(v);
    Object.keys(v).forEach((k) => { if (k !== 'say' && k !== 'on' && k !== 'sources') walk(v[k]); });
  })(story.beats);
  if (!found.length) return null;
  const weight = (t) => (t.about ? 1 : 0) + (t.more ? 1 : 0) + (t.sources ? 1 : 0), best = found.reduce((a, b) => (weight(b) > weight(a) ? b : a));
  const label = best.label !== undefined && key(best.label) === want ? best.label : best.heading !== undefined && key(best.heading) === want ? best.heading : best.label !== undefined ? best.label : best.id;
  return { id: best.id || String(label), label: String(label), about: best.about || null, more: best.more || null, sources: best.sources || [], is: best.is || null };
}

// EVERY THING A STORY NAMES, once each, in the order the beats name them: [{ id, label, about, more, sources }] (as
// thing() gives them). A host asks an agent ahead of time about the ones that know nothing yet.
function things(story) {
  const seen = {}, out = [], key = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase();
  if (!story || !Array.isArray(story.beats)) return out;
  // things are what the lists hold (steps, items, events, layers, parts, things); a beat's own words, an arrow's
  // caption and a group's heading (a label over items) are not
  const SKIP = ['say', 'on', 'sources', 'text', 'labels', 'via', 'links', 'continue', 'cross', 'label', 'oddLabel', 'op', 'top', 'bottom', 'unit', 'show', 'when'];
  story.beats.forEach(function each(b) { walk(b, false); });
  function walk(v, inList) {
    if (Array.isArray(v)) { v.forEach((x) => (typeof x === 'string' ? note(x) : walk(x, true))); return; }
    if (!v || typeof v !== 'object') return;
    const group = v.items || v.steps || v.parts;
    if (inList && !group && v.label !== undefined && String(v.label).trim()) note(v.label);
    Object.keys(v).forEach((k) => { if (SKIP.indexOf(k) < 0) walk(v[k], false); });
  }
  function note(name) { const k = key(name); if (!k || seen[k] || !/[\p{L}\p{N}]/u.test(k)) return; seen[k] = 1; out.push(thing(story, name)); }
  return out;
}

// CHECKED MORE STRICTLY THAN PLAYED. A player draws any story it can (unknown fields are ignored, so an old story
// stays valid); lint(story) says what an author or an agent should fix: [{ level: 'error' | 'warn', where, says }].
// An error is a story that will mislead (a voice that does not match its beats, an answer that will not replay);
// a warning is one that will read worse than it could. Tools and tests run it; it never stops a story playing.
const STORY = ['v', 'id', 'kicker', 'beats', 'cmds', 'laidOut', 'voice', 'audio', 'land', 'asks', 'sources', 'from', 'why', 'title', 'objects'];
function lint(story) {
  const out = [], err = (where, says) => out.push({ level: 'error', where, says }), warn = (where, says) => out.push({ level: 'warn', where, says });
  if (!story || typeof story !== 'object') { err('story', 'not a story object'); return out; }
  Object.keys(story).forEach((k) => { if (STORY.indexOf(k) < 0) warn('story', `"${k}" is not a field any player reads (a typo? a story takes: ${STORY.join(', ')})`); });
  if (typeof story.id !== 'string' || !/^[a-z0-9][\w.-]*$/i.test(story.id)) err('story', 'id: letters, digits, dots and dashes (it names the file and the voice)');
  const beats = Array.isArray(story.beats) ? story.beats : null, lines = story.voice && story.voice.lines;
  if (beats && Array.isArray(lines)) {
    if (lines.length !== beats.length) err('voice', `${lines.length} voiced lines for ${beats.length} beats: voice it again`);
    lines.forEach((l, i) => {
      if (!(l.end > l.start)) err('voice', `line ${i + 1} ends before it starts`);
      if (beats[i] && typeof l.text === 'string' && l.text !== beats[i].say) err('voice', `line ${i + 1} says something other than beat ${i + 1}: voice it again`);
      if (typeof l.text !== 'string') warn('voice', `line ${i + 1} has no text, so it has no caption`);
    });
  }
  if (story.audio && !lines) err('voice', 'an audio track with no voice lines: the drawing cannot keep time with it');
  if (lines && !story.audio) warn('voice', 'voice lines with no audio track: it plays silently');
  if (story.sources !== undefined && (!Array.isArray(story.sources) || !story.sources.every((x) => typeof x === 'string' && x))) err('story', 'sources: a list of strings');
  if (beats) {
    // one name, one thing: two different things under one name cannot both be clicked, asked about or taught
    const named = {};
    function walk(v, inList, at) {
      if (Array.isArray(v)) { v.forEach((x) => walk(x, true, at)); return; }
      if (!v || typeof v !== 'object' || !inList) { if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (k !== 'say') walk(v[k], false, at); }); return; }
      if (v.label !== undefined && !(v.items || v.steps || v.parts)) {
        const k = String(v.label).replace(/\s+/g, ' ').trim().toLowerCase(), id = v.is || v.id || k;      // `is`: the same thing, drawn again
        if (named[k] && named[k].id !== id && (v.about || named[k].about)) err(at, `two things are called "${v.label}" and one knows something: give them ids, or one name`);
        named[k] = named[k] || { id, about: v.about };
        if (String(v.label).trim().split(/\s+/).length > 4) warn(at, `"${v.label}": a label of more than four words reads as a sentence, not a thing`);
        if (v.about && v.about.length > 400) warn(at, `what "${v.label}" is about is ${v.about.length} characters: a card holds two sentences`);
      }
      Object.keys(v).forEach((k) => { if (k !== 'say') walk(v[k], false, at); });
    }
    beats.forEach((b, i) => walk(b, false, 'beat ' + (i + 1)));
    beats.forEach((b, i) => { if (b && b.form === 'quantity' && Array.isArray(b.items) && b.items.length < 2) warn('beat ' + (i + 1), 'a quantity with one bar compares nothing: give it two or more, or make it a note'); });
    // an object nobody knows is drawn as a box with its label: the story plays, and reads worse than it could
    const known = (k) => hasOwn(story.objects, k) || SYMBOL_NAMES.indexOf(k) >= 0 || hasOwn(OBJECTS, k);
    function syms(v, at) {
      if (Array.isArray(v)) { v.forEach((x) => syms(x, at)); return; }
      if (!v || typeof v !== 'object') return;
      const k = v.sym !== undefined ? v.sym : (v.form === 'multiples' && v.shape !== 'box' ? v.shape : undefined);
      if (k !== undefined && !known(k)) warn(at, `no object is called "${k}", so it is drawn as a box with its label (objects: ${SYMBOL_NAMES.concat(Object.keys(OBJECTS)).join(', ')}; or bring it in the story's "objects")`);
      Object.keys(v).forEach((x) => { if (x !== 'say') syms(v[x], at); });
    }
    beats.forEach((b, i) => syms(b, 'beat ' + (i + 1)));
  }
  if (story.objects !== undefined) {
    if (!story.objects || typeof story.objects !== 'object' || Array.isArray(story.objects)) err('objects', 'objects: { name: { d, o, dim, hot } }');
    else Object.keys(story.objects).forEach((k) => { try { objectMoves(story.objects[k], k); } catch (e) { err('objects', e.message); } });
  }
  (story.asks || []).forEach((a, i) => {
    const where = 'asks ' + (i + 1);
    if (!(a && a.at >= 0)) err(where, 'at: when it was asked, in seconds');
    if (!a || typeof a.to !== 'string' || !a.to.trim()) err(where, 'to: the thing it answers');
    if (a && a.slot !== undefined && (!(a.slot >= 1) || Math.floor(a.slot) !== a.slot)) err(where, 'slot (before 0.11): the board it is drawn on, 1 or more');
    if (a && a.parent != null && !(story.asks || []).slice(0, i).some((b) => b && b.story && b.story.id === a.parent)) err(where, `parent "${a.parent}" is not an answer asked before it`);
    if (!a || !a.story || !Array.isArray(a.story.cmds)) err(where, 'story: the answer, frozen (cmds), so it replays as it was drawn');
    (story.asks || []).slice(0, i).forEach((b) => { if (b && a && a.slot !== undefined && b.slot === a.slot) err(where, `slot ${a.slot} is taken by an earlier answer`); });
  });
  return out;
}

// A THING LEARNS. attach(story, name, knows) -> a copy of the story in which every thing called `name` (by id or label)
// carries `knows` ({ about, more, sources }, any of them). A thing written as a plain word becomes { label: word },
// which draws the same. Throws when nothing is called that, or when what it is given is not what a thing takes.
function attach(story, name, knows) {
  const key = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase(), want = key(name || ''), add = {};
  Object.keys(knows || {}).forEach((k) => {
    const v = knows[k]; if (v === undefined || v === null) return;
    if (!KNOWS[k]) throw new Error(`a thing does not take "${k}" (it takes: ${Object.keys(KNOWS).join(', ')})`);
    if (k === 'sources' ? !Array.isArray(v) || !v.every((x) => typeof x === 'string' && x) : typeof v !== 'string' || !v) throw new Error(`"${k}" must be ${KNOWS[k]}`);
    add[k] = k === 'sources' ? v.slice() : v;
  });
  const out = JSON.parse(JSON.stringify(story)); let n = 0;
  (function walk(v) {
    if (Array.isArray(v)) { v.forEach((x, i) => { if (typeof x === 'string' && key(x) === want) { v[i] = Object.assign({ label: x }, add); n++; } else walk(x); }); return; }
    if (!v || typeof v !== 'object') return;
    if ((v.label !== undefined && key(v.label) === want) || (typeof v.id === 'string' && key(v.id) === want)) { Object.assign(v, add); n++; }
    Object.keys(v).forEach((k) => { if (k !== 'say' && k !== 'on' && k !== 'sources' && k !== 'cmds' && k !== 'voice') walk(v[k]); });
  })(out.beats);
  if (!n) throw new Error(`nothing in the story is called "${name}"`);
  return out;
}

// WHERE ANSWERS GO: a tree. tree(main, asks, heights) -> one { x, y, depth } per ask (null for one drawn before 0.11, which
// carries its own `slot`). The main story keeps its sheet at (0, 0); an answer is a board one column to the right of
// what it answers (`parent`: the id of an answer, or none for the main story), and a row of its own below the ones
// before it, in the order asked, children under their parent: read left to right it is how deep, top to bottom when.
// The gutters between columns are left empty for the links (link()). heights (optional): how tall each answer's
// drawing is (a short answer takes a short row; a board is 806 at most). Worked out again from the record whenever
// it grows, so a saved session is placed the same way.
const BOARD_GAP = 260, ROW_GAP = 120;
function tree(main, asks, heights) {
  const kids = Object.create(null), out = asks.map(() => null); let row = 0;
  asks.forEach((a, k) => { if (a && a.slot === undefined) { const p = a.parent || ''; (kids[p] = kids[p] || []).push(k); } });
  const ids = asks.map((a) => a && a.story && a.story.id);
  (function place(parent, depth) {
    (kids[parent] || []).forEach((k) => {
      if (out[k]) return;      // an answer is placed once, whatever names it
      out[k] = { x: main.w + BOARD_GAP + (depth - 1) * (1340 + BOARD_GAP), y: row, depth }; row += Math.min(806, (heights && heights[k]) || 806) + ROW_GAP;
      place(ids[k], depth + 1);
    });
  })('', 1);
  return out;
}
// THE LINK from a thing to its answer, in sheet pixels, as pen commands: a numbered badge on the thing (n, the order
// it was asked), a line that leaves the side of what it answers at the thing's height and runs down the gutter to the
// answer's board, and the same number on the board. It never crosses a drawing: only the gutter. thing: the thing's
// box (null when it is not drawn), edge: the right side of what it answers, to: the answer's board { x, y }, lane: which
// of the gutter's lanes it runs in.
function link(thing, edge, to, n, lane) {
  const r1 = (v) => Math.round(v * 10) / 10, out = [['say'], ['pace', 2400]];
  const badge = (cx, cy) => {
    const r = 15, k = r / Math.cos(Math.PI / 8);
    for (let i = 0; i < 8; i++) { const a0 = (i - 2) * Math.PI / 4, a1 = a0 + Math.PI / 4, am = a0 + Math.PI / 8; out.push(['curve', [r1(cx + r * Math.cos(a0)), r1(cy + r * Math.sin(a0))], [r1(cx + k * Math.cos(am)), r1(cy + k * Math.sin(am))], [r1(cx + r * Math.cos(a1)), r1(cy + r * Math.sin(a1))], { c: 'hot', w: 3 }]); }
    out.push(['text', r1(cx - 6 * String(n).length), r1(cy + 7), String(n), { size: 20, c: 'hot' }]);
  };
  const y0 = thing ? thing.y + thing.h / 2 : to.y + 403, gx = r1(to.x - BOARD_GAP + 46 + (lane % 6) * 30), ty = to.y + 40;
  if (thing) badge(thing.x + thing.w + 2, thing.y + 2);
  out.push(['line', [[r1(edge + 14), r1(y0)], [gx, r1(y0)], [gx, r1(ty)], [r1(to.x - 28), r1(ty)]], { c: 'meta', w: 3 }]);
  out.push(['arrow', [r1(to.x - 40), r1(ty)], [r1(to.x + 4), r1(ty)], { c: 'meta', bow: 0 }]);
  badge(to.x + 24, ty);
  return out;
}

// pen commands moved by (dx, dy) on the sheet
function shift(cmds, dx, dy) {
  const P = (p) => [r1(p[0] + dx), r1(p[1] + dy)], r1 = (v) => Math.round(v * 10) / 10;
  return cmds.map((c) => {
    switch (c[0]) {
      case 'line': return ['line', c[1].map(P)].concat(c.slice(2));
      case 'curve': return ['curve', P(c[1]), P(c[2]), P(c[3])].concat(c.slice(4));
      case 'arrow': return ['arrow', P(c[1]), P(c[2])].concat(c.slice(3));
      case 'box': case 'text': case 'view': return [c[0], r1(c[1] + dx), r1(c[2] + dy)].concat(c.slice(3));
      case 'marker': return ['marker', r1(c[1] + dx), r1(c[2] + dy), r1(c[3] + dx)].concat(c.slice(4));
      default: return c.slice();
    }
  });
}
// AN ANSWER. Someone paused the main story at `at` seconds, pointed at a thing (`to`, its name) and asked `q`; the
// answer is a few beats (`story`: { id, beats, voice, audio }). answer(main, drawn, ask) lays it out as a story of its
// own on a fresh board of the main story's sheet (board `ask.slot`: 0 is the first, two across and then down): the
// camera goes there as its first line starts, an arrow runs from the thing to the board, and as its last line ends the
// camera goes back to where the main story was. It returns the answer frozen (its `cmds`), so a saved session draws
// the same way whatever the strategies become. One board: an answer that does not fit is refused.
// drawn: the main story compiled (its hits and camera).
function answer(main, drawn, ask) {
  const st = ask && ask.story;
  if (!st || !Array.isArray(st.beats) || !st.beats.length) throw new Error('an answer needs story: { id, beats: [...] }');
  if (typeof st.id !== 'string' || !st.id) throw new Error('an answer needs an id');
  const local = ask.slot === undefined;      // 0.11: laid out on its own board; the player places it on the sheet (tree)
  if (!local && (!(ask.slot >= 1) || Math.floor(ask.slot) !== ask.slot)) throw new Error('an answer needs a free board (slot 1 or more)');
  const named = thing(main, ask.to), label = named ? named.label : ask.to;      // `to` may be the thing's id: it is drawn by its label
  const own = { v: 2, beats: st.beats, objects: st.objects, voice: st.voice, kicker: ask.q ? 'you asked: ' + ask.q : 'more on ' + label };
  let cmds;
  try { cmds = layout(own); } catch (e) { throw new Error('the answer "' + st.id + '": ' + e.message.replace('does not fit one screen', 'does not fit one board')); }
  if (local) return { v: 2, id: st.id, kicker: own.kicker, beats: st.beats, cmds, laidOut: WINQPen.VERSION, voice: st.voice, audio: st.audio };
  const dx = (ask.slot % 2) * 1340, dy = Math.floor(ask.slot / 2) * 806;
  cmds = shift(cmds, dx, dy);
  const c = WINQPen.camera(drawn, ask.at), back = ['view', r1(-c.x / c.s), r1(-c.y / c.s), r1(1340 / c.s), r1(806 / c.s)];
  const out = [cmds[0], ['view', dx, dy, 1340, 806]].concat(cmds.slice(1), [['at', 1], back]);
  // the thing it answers, by its name: a box before a word, and the arrow from its edge toward the board
  const key = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase(), hs = drawn.hits.filter((h) => key(h.s) === key(label || ''));
  const h = hs.filter((x) => x.box)[0] || hs[0];
  if (h) {
    const to = [dx + 40, dy + 70], cx = h.x + h.w / 2, cy = h.y + h.h / 2, ddx = to[0] - cx, ddy = to[1] - cy;
    const sc = Math.min(Math.abs(ddx) > 1e-6 ? (h.w / 2 + 10) / Math.abs(ddx) : 1e9, Math.abs(ddy) > 1e-6 ? (h.h / 2 + 10) / Math.abs(ddy) : 1e9);
    out.push(['arrow', [r1(cx + ddx * sc), r1(cy + ddy * sc)], to, { c: 'meta', bow: 40 }]);
  }
  return { v: 3, id: st.id, kicker: own.kicker, beats: st.beats, cmds: out, laidOut: WINQPen.VERSION, voice: st.voice, audio: st.audio };
  function r1(v) { return Math.round(v * 10) / 10; }
}

// add objects to the library ({ name: { d, o, dim, hot } }): each is checked whole before any is added; a name that
// is already known is replaced. Returns the names the library now knows.
function addObjects(table) {
  if (!table || typeof table !== 'object' || Array.isArray(table)) throw new Error('addObjects: { name: { d, o, dim, hot } }');
  const names = Object.keys(table);
  names.forEach((k) => { if (SYMBOL_NAMES.indexOf(k) >= 0) throw new Error(`object "${k}": a symbol drawn by code has that name`); objectMoves(table[k], k); });
  names.forEach((k) => { OBJECTS[k] = table[k]; });
  return (WINQPen.SYMBOLS = SYMBOL_NAMES.concat(Object.keys(OBJECTS)));
}
Object.assign(WINQPen, { layout, thing, things, attach, lint, shift, answer, tree, link, addObjects, FORMS: Object.keys(SIZE), OBJECTS, SYMBOLS: SYMBOL_NAMES.slice() });
})(typeof window !== 'undefined' ? window : globalThis);

// WINQ Player: plays what the WINQ Renderer made (above) on a WebGL 1 canvas. A frozen story is two buffers; a frame
// is one draw of each with the time t as a uniform, so playing, pausing and seeking are all just "draw at t". The host owns
// the clock and the voice (play the voice, read its time, pass it in); the player owns the shaders, the buffers and the pen.
// Classic script, WebGL 1, no extensions: runs on Chromium 69 (2020 TVs).
(function (root) {
'use strict';
const WINQPen = root.WINQPen = root.WINQPen || {};
const PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';

// gl: a WebGL 1 context (blending on, SRC_ALPHA / ONE_MINUS_SRC_ALPHA). size: the field in pixels the coordinates are
// written in, { w, h }; defaults to the canvas. Shaders compile here, once: one first compiled mid-animation drops a frame.
function player(gl, size) {
  size = size || { w: gl.canvas.width, h: gl.canvas.height };
  const CLIP = `vec4 clip(vec2 p){return vec4(p.x/${size.w / 2}.-1.,1.-p.y/${size.h / 2}.,0.,1.);}`;
  function program(vs, fs, attrs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, src]) => {
      const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  function vbo(data) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function layout(sizes) {       // sizes = float count per attribute, in binding order
    const stride = sizes.reduce((a, b) => a + b, 0) * 4; let off = 0;
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); off += n * 4; });
    for (let i = sizes.length; i < 6; i++) gl.disableVertexAttribArray(i);
  }
  // ink: a stroke appears when uTime passes its vertex's time, so a line draws itself from end to end
  const strokeP = program(
    `attribute vec2 aP;attribute float aT,aSide,aHalf,aC;uniform vec2 uOrg;uniform float uTime,uS;uniform vec3 uPal[7];
     varying float vRev,vSide,vHalf;varying vec3 vCol;${CLIP}
     void main(){vRev=clamp((uTime-aT)*60.,-1.,1.);vSide=aSide;vHalf=aHalf;vCol=uPal[int(aC)];gl_Position=clip(uOrg+aP*uS);}`,
    `${PREC}varying float vRev,vSide,vHalf;varying vec3 vCol;
     void main(){float a=clamp((1.-abs(vSide))*(vHalf+1.),0.,1.)*clamp(vRev*30.+.5,0.,1.);gl_FragColor=vec4(vCol,a);}`, ['aP', 'aT', 'aSide', 'aHalf', 'aC']);
  // words: each is a quad on the atlas, wiped in from left to right between its t0 and t1
  const wipeP = program(
    `attribute vec2 aP,aUV;attribute float aT0,aT1,aXn,aC;uniform vec2 uOrg;uniform float uTime,uS;uniform vec3 uPal[7];
     varying vec2 vUV;varying float vRev;varying vec3 vCol;${CLIP}
     void main(){vUV=aUV;vRev=(uTime-aT0)/(aT1-aT0)*1.1-aXn;vCol=uPal[int(aC)];gl_Position=clip(uOrg+aP*uS);}`,
    `${PREC}varying vec2 vUV;varying float vRev;varying vec3 vCol;uniform sampler2D uTex;
     void main(){gl_FragColor=vec4(vCol,texture2D(uTex,vUV).a*clamp(vRev*12.+.5,0.,1.));}`, ['aP', 'aUV', 'aT0', 'aT1', 'aXn', 'aC']);
  // the pen: a short thick body and a dark nib, pointing at (0,0). Built by the same mesher path as a story's ink.
  const pm = [], seg = (a, b, half, c) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n, o = half + 1; if (pm.length) { pm.push.apply(pm, pm.slice(-6)); pm.push(a[0] + nx * o, a[1] + ny * o, -2, 1, half, c); } pm.push(a[0] + nx * o, a[1] + ny * o, -2, 1, half, c, a[0] - nx * o, a[1] - ny * o, -2, -1, half, c, b[0] + nx * o, b[1] + ny * o, -2, 1, half, c, b[0] - nx * o, b[1] - ny * o, -2, -1, half, c); };
  seg([0, 0], [10, -14], 3, WINQPen.INKS.ink); seg([10, -14], [52, -72], 8, WINQPen.INKS.hot);
  const penMesh = { b: vbo(new Float32Array(pm)), n: pm.length / 6 };

  return {
    setInks(rgb) {      // the seven slots' colours, 0..1, as [[r, g, b] x 7] (WINQPen.INKS gives the order)
      const flat = new Float32Array([].concat.apply([], rgb));
      [strokeP, wipeP].forEach((P) => { gl.useProgram(P.p); gl.uniform3fv(P.u.uPal, flat); });
    },
    load(story) { story.sb = vbo(story.strokes); story.tb = vbo(story.texts); return story; },      // the renderer's arrays -> GPU buffers
    unload(story) { gl.deleteBuffer(story.sb); gl.deleteBuffer(story.tb); },
    uploadPage(pg) {      // a filled atlas page -> an alpha texture; returns how many pixels have ink (0 = blank words)
      pg.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, pg.tex);
      // Bytes, not the canvas: uploading a canvas straight to an ALPHA texture arrives blank on the 2020 TV, with no GL error, while a Mac draws it fine.
      const rgba = pg.x.getImageData(0, 0, pg.w, pg.h).data, alpha = new Uint8Array(pg.w * pg.h); let inked = 0;
      for (let i = 0; i < alpha.length; i++) { const v = rgba[i * 4 + 3]; alpha[i] = v; if (v) inked++; }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, pg.w, pg.h, 0, gl.ALPHA, gl.UNSIGNED_BYTE, alpha);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      pg.c.width = pg.c.height = 1; pg.x = null;     // the atlas now lives on the GPU; keep no second copy
      return inked;
    },
    // the story as it stands at t seconds, its origin at (ox, oy) on the field, scaled by S; the pen shown while it draws
    // v (optional): { cam (the camera to look through instead of the story's own), hud (false: no progress rule) }
    draw(story, t, ox, oy, S, pen, v) {      // pen: 'calm' (the default), 'jump', 'always', 'never' or { len, dur, speed, glide }: see PEN
      gl.useProgram(strokeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, story.sb); layout([2, 1, 1, 1, 1]);
      const c = (v && v.cam) || WINQPen.camera(story, t), cx = ox + c.x * S, cy = oy + c.y * S, cs = S * c.s, hud = !v || v.hud !== false;
      gl.uniform1f(strokeP.u.uTime, t);
      if (!(v && v.cam) && hud && (!story.views || !story.views.length)) { gl.uniform2f(strokeP.u.uOrg, ox, oy); gl.uniform1f(strokeP.u.uS, S); gl.drawArrays(gl.TRIANGLE_STRIP, 0, story.sn); }      // no camera: one draw, as ever
      else {      // the sheet through the camera, then the progress rule where it always is
        gl.uniform2f(strokeP.u.uOrg, cx, cy); gl.uniform1f(strokeP.u.uS, cs); gl.drawArrays(gl.TRIANGLE_STRIP, story.hud[0], story.hud[1] - story.hud[0]);
        if (hud) { gl.uniform2f(strokeP.u.uOrg, ox, oy); gl.uniform1f(strokeP.u.uS, S); gl.drawArrays(gl.TRIANGLE_STRIP, 0, story.hud[0]); gl.drawArrays(gl.TRIANGLE_STRIP, story.hud[1], story.sn - story.hud[1]); }
      }
      if (story.tn) {
        gl.useProgram(wipeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, story.tb); layout([2, 2, 1, 1, 1, 1]);
        gl.bindTexture(gl.TEXTURE_2D, story.page.tex);
        gl.uniform2f(wipeP.u.uOrg, cx, cy); gl.uniform1f(wipeP.u.uS, cs); gl.uniform1f(wipeP.u.uTime, t);
        gl.drawArrays(gl.TRIANGLES, 0, story.tn);
      }
      const p = t < story.dur ? WINQPen.tip(story, t, pen) : null;
      if (p) {
        gl.useProgram(strokeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, penMesh.b); layout([2, 1, 1, 1, 1]);
        gl.uniform2f(strokeP.u.uOrg, cx + p[0] * cs, cy + p[1] * cs); gl.uniform1f(strokeP.u.uS, S); gl.uniform1f(strokeP.u.uTime, 1e3);      // the pen keeps its size
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, penMesh.n);
      }
    },
  };
}
WINQPen.player = player;

// THE ONE CALL: a story in, a playing drawing out.
//   WINQPen.play(canvas, story, { audio }).then((show) => { … })
// story is the story's JSON. o (all optional): audio (the voice track: a URL or an <audio> element), pen ('calm',
// 'jump', 'always', 'never'), paused (true: draw the start and wait for show.play()), inks (seven [r, g, b], in
// WINQPen.INKS order), paper ([r, g, b] behind the ink), ondraw (called with the time after every frame), onlost and
// onrestored (the browser took the drawing surface away, and gave it back), hud (false: no progress rule drawn along
// the bottom, for a page with its own seek bar; on by default, so a bare canvas still shows how far the story is).
// It waits for the hand font (Kalam, which the page declares with @font-face), draws the story, and plays it with its
// voice as the clock. Sound needs a click first in most browsers: when the voice is not allowed to start, the show
// waits, paused, for show.play() from your button.
// The show: play(), pause(), seek(seconds), time, duration, playing, line() (the sentence being said), at(event) (the
// drawn word or box under a click or touch, with .thing: what it knows, or null), story (the compiled drawing), lost,
// close(). A story grows while it plays: append(ask) draws an answer about a thing on a fresh board, where the story
// stands, and the story plays on through it; record() is the story with its answers (`asks`), which plays back the
// same way. o.base is the folder an answer's voice (story.audio) is fetched from; a full URL is used as it is when the
// host passes it to append, never when it comes from a story's own asks.
// o.style is the pen's hand, { width, jitter }: jitter 1 is the usual shake, 0 a ruled line (the renderer's `style`).
// A browser may drop a WebGL context at any time (its graphics process restarts, memory runs short). The show asks
// for it back and, when it comes, builds everything again and carries on from the same moment. close() gives the
// context up at once: a page that opens many shows, or is left, does not leave them for the browser to collect.
// An app that draws many stories or owns its own clock uses WINQPen.player and WINQPen.compile directly instead.
const DARK = { paper: [.09, .11, .145], inks: [[.925, .902, .839], [.651, .647, .608], [.894, .604, .478], [.941, .541, .333], [.498, .69, .941], [.263, .212, .059], [.133, .161, .212]] };
// A voice as an <audio> element, ready to play (null: none, or it will not load). It is fetched whole and named
// audio/mp4: a plain server may not serve byte ranges, or may name an .m4a something Safari will not play. A Samsung
// TV (Tizen 5.5) never loads a blob: URL, with no error, so when the blob has not loaded in 3 s the file's own URL
// is used instead.
function voice(url) {
  if (typeof url !== 'string') return Promise.resolve(url || null);
  const meta = (src, wait) => new Promise((ok) => {
    const el = new Audio(); el.addEventListener('loadedmetadata', () => ok(el)); el.addEventListener('error', () => ok(null));
    if (wait) setTimeout(() => ok(null), wait); el.src = src;
  });
  return fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => {
    if (!a) return null; const blob = URL.createObjectURL(new Blob([a], { type: 'audio/mp4' }));
    return meta(blob, 3000).then((el) => { if (el) return el; URL.revokeObjectURL(blob); return meta(url); });
  }, () => null);
}
WINQPen.voice = voice;

function play(canvas, json, o) {
  o = o || {}; json = Object.assign({}, json, { asks: (json.asks || []).slice() });
  const fonts = root.document && root.document.fonts, ready = fonts ? fonts.load('400 36px Kalam').then(null, () => null) : Promise.resolve();
  // an answer's voice: a full URL only when the host passes it (append); from the story's own data (asks), only a path
  // beside the story, so a stranger's story cannot make the browser call an address of its choosing
  const external = (p) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(p)
  const base = o.base || '', askAudio = (a, host) => (!a.story.audio || !host && external(a.story.audio) ? Promise.resolve(null) : voice(external(a.story.audio) ? a.story.audio : base + a.story.audio));      // a full URL is used as it is
  return Promise.all([ready, voice(o.audio)].concat(json.asks.map((a) => askAudio(a, false)))).then((got) => {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) throw new Error('WINQPen.play needs WebGL');
    const paper = o.paper || DARK.paper; let pl, lost = false;
    // the parts: the main story, then each answer, in the order they were asked. Each has its own drawing and voice,
    // and a place on the sheet (x, y: where its own (0, 0) is drawn). An answer from before 0.11 carries its place in
    // its drawing (`slot`) and its own camera; since 0.11 an answer is placed by the tree, the camera glides to it and
    // back (lead: the glide in), and its link to the thing it answers is drawn as a layer of its own.
    const GL_IN = .7, parts = [{ json, audio: got[1], x: 0, y: 0 }].concat(json.asks.map((a, k) => ({ json: a.story, ask: a, audio: got[k + 2] })));
    // a long story (or one drawn large: `grow`) can fill a 2048 page of words: it gets a 4096 one, which WebGL 1 hardware has
    const compileOne = (p) => {
      const at = (n) => { const page = WINQPen.newPage(n, n); return { page, story: WINQPen.compile(WINQPen.fromJSON(p.json), { page, voice: p.json.voice, style: o.style }) }; };
      let c; try { c = at(2048); } catch (e) { if (!/atlas is full/.test(e.message)) throw e; c = at(4096); }
      p.story = pl.load(c.story); pl.uploadPage(c.page);
    };
    const placed = (p) => p.ask && p.ask.slot === undefined;
    let tl, linkPage = null;
    function place() {      // where every answer goes (the tree), and the links drawn to them
      // how tall an answer's drawing is: its lowest stroke or word, and a margin
      const tall = (r) => { let y = 0; r.tracks.forEach((k) => k.pts.forEach((q) => { if (q[1] > y) y = q[1]; })); r.hits.forEach((h) => { if (h.y + h.h > y) y = h.y + h.h; }); return Math.min(806, Math.ceil(y + 50)); };
      parts.slice(1).forEach((p) => { p.h = placed(p) ? tall(p.story) : p.story.sheet.h; });
      const main = parts[0].story, at = WINQPen.tree(main.sheet, json.asks, parts.slice(1).map((p) => p.h)), byId = Object.create(null);
      parts.slice(1).forEach((p, k) => { const q = at[k]; p.x = q ? q.x : 0; p.y = q ? q.y : 0; p.lead = q ? GL_IN : 0; p.D = p.story.dur + 2 * p.lead; byId[p.json.id] = p; });
      if (linkPage) { parts.forEach((p) => { if (p.link) { pl.unload(p.link); p.link = null; } }); gl.deleteTexture(linkPage.tex); }
      linkPage = WINQPen.newPage(1024, 256); let n = 0;
      parts.slice(1).forEach((p, k) => {
        if (!placed(p)) return; n++;
        const from = (p.ask.parent && byId[p.ask.parent]) || parts[0], w = from === parts[0] ? main.sheet.w : 1340;
        const named = WINQPen.thing(from.json, p.ask.to), key = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase();
        const hs = from.story.hits.filter((h) => key(h.s) === key(named ? named.label : p.ask.to)), h = hs.filter((x) => x.box)[0] || hs[0];
        const box = h ? { x: h.x + from.x, y: h.y + from.y, w: h.w, h: h.h } : null;
        p.n = n; p.link = pl.load(WINQPen.compile(WINQPen.fromJSON({ v: 2, id: 'link', cmds: WINQPen.link(box, from.x + w, { x: p.x, y: p.y }, n, k) }), { page: linkPage, style: o.style }));
      });
      pl.uploadPage(linkPage);
    }
    function clock() { tl = WINQPen.timeline(parts[0].story.dur, parts.slice(1).map((p) => ({ at: p.ask.at, dur: p.D }))); }
    function build() {      // everything that lives on the GPU: at the start, and again after the context is restored
      pl = player(gl, { w: 1340, h: 806 }); linkPage = null;
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(paper[0], paper[1], paper[2], 1);
      pl.setInks(o.inks || DARK.inks);
      parts.forEach(compileOne); place(); clock();
    }
    build();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (o.onlost && !closed) o.onlost(); });      // preventDefault: we want it back
    canvas.addEventListener('webglcontextrestored', () => { if (closed) return; build(); lost = false; t0 = performance.now() - t * 1000; draw(); if (o.onrestored) o.onrestored(); });
    let t = 0, playing = false, t0 = 0, raf = 0, closed = false, sounding = null, heard = NaN, heardAt = 0, hold = 0;
    const voiced = (p, e) => !!p.audio && e >= 0 && e < p.audio.duration;
    const own = (p, w) => w.local - (p.lead || 0);      // a part's own time: an answer starts drawing once the camera is there
    const ease = (f) => { f = Math.max(0, Math.min(1, f)); return f * f * (3 - 2 * f); };
    const mix = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s: a.s + (b.s - a.s) * f });
    const sheet = () => {      // the whole sheet: the story and every answer where it is placed
      let W = parts[0].story.sheet.w, H = parts[0].story.sheet.h;
      parts.slice(1).forEach((p) => { W = Math.max(W, p.x + (placed(p) ? 1340 : p.story.sheet.w)); H = Math.max(H, p.y + p.h); });
      return { W, H };
    };
    // where the camera is at session time g. In the main story: its own camera. In an answer placed by the tree: it
    // glides from where it was to the answer's board, stays there while it is drawn, and glides back. (One from before
    // 0.11 has its own camera.) When answers exist, the end pulls back to the whole sheet, answers and all.
    function camAt(g) {
      const w = tl.where(g), main = parts[0].story;
      if (w.i) {
        const p = parts[w.i], before = camAt(tl.G[w.i - 1] - 1e-3);
        if (!placed(p)) return WINQPen.camera(p.story, w.local, WINQPen.camera(main, w.m));
        const there = { x: -p.x, y: -p.y, s: 1 };
        return w.local < p.lead ? mix(before, there, ease(w.local / p.lead)) : w.local > p.D - p.lead ? mix(there, before, ease((w.local - (p.D - p.lead)) / p.lead)) : there;
      }
      const c = WINQPen.camera(main, w.m), from = tl.total - 1.2;
      if (parts.length < 2 || g < from) return c;
      const z = sheet(), s = Math.min(1340 / z.W, 806 / z.H);
      return mix(c, { x: (1340 - z.W * s) / 2, y: (806 - z.H * s) / 2, s }, ease((g - from) / .7));
    }
    const at = (c, p) => ({ x: c.x + p.x * c.s, y: c.y + p.y * c.s, s: c.s });      // the camera, for a part placed at (p.x, p.y)
    // each answer that has begun is drawn at its own time (a finished one stays finished), and its link as it starts;
    // the main story holds still while one plays
    function draw() {
      if (!lost && !closed) {
        gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
        const w = tl.where(t), c = parts.length > 1 ? camAt(t) : null;
        pl.draw(parts[0].story, w.m, 0, 0, 1, w.i ? 'never' : show.pen, { cam: c, hud: o.hud !== false });
        for (let k = 1; k < parts.length; k++) {
          const p = parts[k]; if (t < tl.G[k - 1]) continue;
          const local = t - tl.G[k - 1];
          if (p.link) pl.draw(p.link, Math.min(local, p.link.dur), 0, 0, 1, 'never', { cam: c, hud: false });
          pl.draw(p.story, Math.min(local - (p.lead || 0), p.story.dur), 0, 0, 1, w.i === k ? show.pen : 'never', { cam: at(c, p), hud: false });
        }
      }
      if (o.ondraw) o.ondraw(t);
    }
    // the voice of the part that plays at t, and only that one, sounds from the right moment
    // hold: a voice is loading. A Samsung TV (Tizen 5.5) loads no second <audio> while one plays, so every voice waits,
    // paused, until it has; the drawing keeps time on the page's clock meanwhile, and the right voice picks up from there
    function wanted() { const w = tl.where(t), p = parts[w.i]; return playing && !hold && voiced(p, own(p, w)) ? p.audio : null; }
    function sound() {
      const w = tl.where(t), p = parts[w.i], want = wanted();
      parts.forEach((q) => { if (q.audio && q.audio !== want && !q.audio.paused) q.audio.pause(); });
      if (want && (want !== sounding || want.paused)) {
        want.currentTime = own(p, w); const pr = want.play();
        if (pr && pr.then) pr.then(null, () => { if (playing && want.paused) show.pause(); });
      }
      sounding = want;
    }
    function frame(now) {
      raf = 0; if (!playing || closed) return;
      const w = tl.where(t), p = parts[w.i];
      // the voice is the clock. A Samsung TV moves an <audio>'s currentTime only every 100 ms or so, which would draw at
      // 10 fps: between its moves the time runs on from the last one heard (at most 0.25 s), and never runs back
      if (sounding && !sounding.paused && sounding === p.audio) {
        const v = (w.i ? tl.G[w.i - 1] + (p.lead || 0) : w.off) + sounding.currentTime;
        if (v !== heard) { heard = v; heardAt = now; }
        t = Math.max(t, heard + Math.min(now - heardAt, 250) / 1000 * sounding.playbackRate);
      } else t = (now - t0) / 1000;
      t0 = now - t * 1000;
      if (t >= tl.total) { t = tl.total; playing = false; }
      const want = wanted(); if (tl.where(t).i !== w.i || !playing || want !== sounding || (want && want.paused)) sound();
      draw(); if (playing) raf = requestAnimationFrame(frame);
    }
    function find(part, x, y, local) {      // what is under (x, y) of the sheet in one part, with what it knows
      const h = WINQPen.hitAt(part.story, x - (part.x || 0), y - (part.y || 0), local); if (!h) return null;
      const k = WINQPen.thing(part.json, h.s), orig = k && k.is ? WINQPen.thing(parts[0].json, k.is) : null;      // `is`: the thing drawn before, with what it knows
      return Object.assign({}, h, orig ? { thing: orig, part: null, copy: part.json.id } : { thing: k, part: part.ask ? part.json.id : null });
    }
    const show = {
      pen: o.pen || 'calm', get story() { return parts[0].story; }, get lost() { return lost; },
      get time() { return t; }, get duration() { return tl.total; }, get playing() { return playing; },
      play() {      // call it from a click or a key press, so the browser lets the voice start
        if (closed || playing) return; if (t >= tl.total) t = 0;
        playing = true; heard = NaN; t0 = performance.now() - t * 1000; sound();
        if (!raf) raf = requestAnimationFrame(frame);
      },
      pause() { playing = false; sound(); draw(); },
      seek(s) { t = Math.max(0, Math.min(tl.total, +s || 0)); heard = NaN; t0 = performance.now() - t * 1000; sounding = null; sound(); draw(); },
      line() { const w = tl.where(t), p = parts[w.i], e = own(p, w), ls = p.json.voice && p.json.voice.lines || []; let said = ''; for (let i = 0; i < ls.length; i++) if (ls[i].start <= e) said = ls[i].text || ''; return said; },
      at(e) {      // what is under a click or touch: the drawn word or box, the thing it names in the beats, and the answer it is in (null: the main story)
        const r = canvas.getBoundingClientRect(), w = tl.where(t), c = parts.length > 1 ? camAt(t) : WINQPen.camera(parts[0].story, w.m);
        const x = ((e.clientX - r.left) * 1340 / r.width - c.x) / c.s, y = ((e.clientY - r.top) * 806 / r.height - c.y) / c.s;
        for (let k = parts.length - 1; k >= 1; k--) if (t >= tl.G[k - 1]) { const h = find(parts[k], x, y, t - tl.G[k - 1] - (parts[k].lead || 0)); if (h) return h; }
        return find(parts[0], x, y, w.m);
      },
      // the way the viewer went: every answer in the order asked, with its number on the sheet
      trail() { return parts.slice(1).map((p, k) => { const from = p.ask.parent ? parts.filter((q) => q.json.id === p.ask.parent)[0] : parts[0], named = from && WINQPen.thing(from.json, p.ask.to); return { n: p.n || k + 1, to: named ? named.label : p.ask.to, q: p.ask.q || null, depth: p.ask.parent ? 2 : 1 }; }); },
      // more of the story, here: an answer to a question about a thing, on a board of its own beside what it answers
      // (the tree), linked to the thing, where the story stands now. ask: { to (the thing's name), q (the question),
      // parent (the id of the answer the thing is in; none for the main story), story: { id, beats, voice, audio (a
      // path from o.base) } }. Resolves to the answer as recorded (frozen); the story then plays on through it.
      append(ask) {
        const w = tl.where(t), rec = { at: Math.round(w.m * 1000) / 1000, to: ask.to, q: ask.q };
        if (ask.parent) { if (!parts.some((p) => p.ask && p.json.id === ask.parent)) throw new Error(`no answer "${ask.parent}" to answer inside`); rec.parent = ask.parent; }
        rec.story = WINQPen.answer(json, parts[0].story, Object.assign({}, rec, { story: ask.story }));
        hold++; sound();
        const done = (x) => { hold--; return x; };
        return askAudio(rec, true).then(done, (err) => { done(); throw err; }).then((audio) => {
          const p = { json: rec.story, ask: rec, audio }; compileOne(p);
          parts.push(p); json.asks.push(rec); place(); clock(); sounding = null; sound(); draw();
          return rec;
        });
      },
      // what a thing knows, learned while the story plays (an agent's answer): { about, more, sources }. The story and
      // every answer that names it learn it; nothing drawn changes, and record() keeps it.
      know(name, knows) {
        let n = 0;
        parts.forEach((p, k) => { try { p.json = WINQPen.attach(p.json, name, knows); n++; } catch (e) { if (!/nothing in the story is called/.test(e.message)) throw e; } if (k) json.asks[k - 1].story = p.json; });
        if (!n) throw new Error(`nothing drawn is called "${name}"`);
        const asks = json.asks; json = Object.assign({}, parts[0].json, { asks });
      },
      record() { return JSON.parse(JSON.stringify(json)); },      // the story and every answer, in the order asked: replays the session exactly
      redraw: draw,
      close() {
        closed = true; playing = false; if (raf) cancelAnimationFrame(raf);
        parts.forEach((p) => { if (p.audio) { p.audio.pause(); if (p.audio !== o.audio) URL.revokeObjectURL(p.audio.src); } if (!lost) { pl.unload(p.story); if (p.link) pl.unload(p.link); } });
        const give = gl.getExtension('WEBGL_lose_context'); if (give) give.loseContext();
      },
    };
    draw(); if (!o.paused) show.play();
    return show;
  });
}
WINQPen.play = play;
})(typeof window !== 'undefined' ? window : globalThis);
