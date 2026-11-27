// WINQ Renderer: a story script -> one frozen drawing. A script draws through `pen` (say, line, curve, box, arrow,
// marker, text, pause, pace). The renderer meshes it once: every stroke and every word carries the time it is drawn, so a
// player only moves one number (time) per frame. With a voice (lines with start/end seconds), each `pen.say()` starts the
// next spoken line, and a dry pass first prices each line's drawing so the real pass can stretch it to fit its sentence.
// Seeded, so the same script draws the same way every time. No GL, no network: the output is plain arrays.
// Loads as a classic script (window.WINQPen), so it runs on old TV browsers (Chromium 69) and in Node (globalThis.WINQPen).
(function (root) {
'use strict';
const WINQPen = root.WINQPen = root.WINQPen || {};
// The library's version (renderer.js and player.js together). Any change to either file bumps it; see CHANGELOG.md.
const VERSION = '0.1.0';
// the seven ink slots a script may name; a host maps each slot to a colour (the player's setInks)
const INKS = { ink: 0, dim: 1, meta: 2, hot: 3, cool: 4, hi: 5, rule: 6 };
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
// Returns { strokes, sn, texts, tn, tracks, dur, verts, page, hits }: strokes are 6 floats per vertex (x, y, t, side,
// half, ink), one triangle strip; texts are 8 floats per vertex (x, y, u, v, t0, t1, xn, ink), triangles; tracks are
// where the pen tip runs (tip()); hits are the drawn words and the labelled boxes, with the time each is finished.
// Throws 'the story atlas is full' when the page has no room: give it a fresh page and compile again.
function compile(script, o) {
  o = o || {};
  const storyPage = o.page, voice = o.voice || null, PAL = o.pal || INKS, STYLE = o.style || PLAIN, fontOf = o.font || ((f) => f);
  const strokes = [], texts = [], tracks = [], hits = [];      // hits: where each drawn word and box sits and when it is finished (drawEls)
  // Two passes: a dry one prices each spoken beat's drawing, the real one stretches that drawing to fit its own sentence.
  let dry = !!voice, now = voice ? 0 : .35, pace = 820, seed = 7, beat = -1, k = 1, beatStart = 0; const beatCost = [], scales = [];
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
    say() {        // starts the next spoken beat. The words themselves are read from the script at build time and voiced there.
      if (!voice) return;
      if (dry && beat >= 0) beatCost[beat] = now - beatStart;
      beat++;
      const line = voice.lines[beat];
      if (!line) throw new Error('more pen.say than voiced lines');
      if (dry) { beatStart = now; return; }
      if (now < line.start) now = line.start;
      k = scales[beat];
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
    script(pen); beatCost[beat] = now - beatStart;
    if (beat + 1 !== voice.lines.length) throw new Error('fewer pen.say than voiced lines');
    voice.lines.forEach((l, i) => { scales[i] = Math.min(2.6, Math.max(.4, (l.end - l.start) * .94 / beatCost[i])); });
    dry = false; now = 0; pace = 820; seed = 7; beat = -1; k = 1;
  }
  // the progress rule sits under everything, and is always visible (t = -1)
  emit(sample([[44, 782], [1296, 782]], 8), PAL.rule, 3, -2, 1);
  script(pen);
  const dur = Math.max(now, voice ? voice.lines[voice.lines.length - 1].end : 0) + .1;
  emit(sample([[44, 782], [1296, 782]], 8), PAL.hot, 3, 0, dur);
  const sv = new Float32Array(strokes), tv = new Float32Array(texts);
  // a box is its label: the words drawn inside it. ponytail: a box around more than three words is a container, not a thing, and is not clickable
  const words = hits.filter((h) => !h.box), boxes = hits.filter((h) => h.box).map((b) => { const inside = words.filter((t) => t.x + t.w / 2 > b.x && t.x + t.w / 2 < b.x + b.w && t.y + t.h / 2 > b.y && t.y + t.h / 2 < b.y + b.h); return { ...b, s: inside.map((t) => t.s).join(' '), n: inside.length }; }).filter((b) => b.n && b.n <= 3).sort((a, b) => b.w * b.h - a.w * a.h);
  return { strokes: sv, sn: sv.length / 6, texts: tv, tn: tv.length / 8, tracks, dur, verts: sv.length / 6 + tv.length / 8, page: storyPage, hits: boxes.concat(words) };
}

// THE STRICT FORM: a story as JSON, a list of pen commands. Nothing of it runs: only these nine commands are replayed.
const OPS = ['pace', 'pause', 'say', 'line', 'curve', 'arrow', 'box', 'marker', 'text'];
function fromJSON(s, id) {
  if (!s || s.v !== 1 || (id && s.id !== id) || !Array.isArray(s.cmds) || !s.cmds.every((c) => Array.isArray(c) && OPS.indexOf(c[0]) >= 0)) throw new Error('not a strict story: ' + (id || (s && s.id)));
  return (pen) => s.cmds.forEach((c) => pen[c[0]].apply(pen, c.slice(1)));
}

function tip(story, t) {     // where the pen is at time t, or null when it is lifted
  const tr = story.tracks; let lo = 0, hi = tr.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tr[m].t0 <= t) lo = m; else hi = m - 1; }
  const k = tr[lo]; if (!k || t < k.t0 || t > k.t1 + .05) return null;
  const want = Math.min(1, (t - k.t0) / (k.t1 - k.t0)) * k.total; let a = 0, b = k.cum.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (k.cum[m] <= want) a = m; else b = m; }
  const f = k.cum[b] > k.cum[a] ? (want - k.cum[a]) / (k.cum[b] - k.cum[a]) : 0;
  return [k.pts[a][0] + (k.pts[b][0] - k.pts[a][0]) * f, k.pts[a][1] + (k.pts[b][1] - k.pts[a][1]) * f];
}
function hitAt(story, x, y, t) {      // the drawn word or box under (x, y), in the story's own pixels, once it is finished
  return story.hits.find((h) => h.t <= t && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) || null;
}

Object.assign(WINQPen, { VERSION, INKS, newPage, place, compile, fromJSON, OPS, tip, hitAt });
})(typeof window !== 'undefined' ? window : globalThis);
