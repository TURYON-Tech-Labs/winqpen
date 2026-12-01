// The Samsung TV (Tizen) build of player.html: build.sh adds this script before winqpen.js, nothing else changes.
// It does three things the TV needs and a browser does not:
//   1. the remote: its keys become the player's own keys (Enter and Play/Pause play, Rewind/FastForward −10/+10 s,
//      Up/Down or Channel ± the story before/after in gallery/index.json, Back closes a card or leaves the app)
//   2. a frame meter in the corner (Info toggles it), and window.METER for probe.mjs to read over the debug port
//   3. the layout: the drawing as large as the screen allows, the controls under it, no page chrome
// Chromium 69 (Tizen 5.5, 2020 sets): plain ES2017, no modules.
'use strict';
(function () {
  var q = new URLSearchParams(location.search);
  if (!q.get('s') && !q.get('f')) { location.replace('player.html?s=' + (localStorage.getItem('winqpen.tv') || 'how-dns-finds-a-website')); return; }
  localStorage.setItem('winqpen.tv', q.get('s') || '');

  // 1. the remote
  try { ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaRewind', 'MediaFastForward', 'ChannelUp', 'ChannelDown', 'Info', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
    .forEach(function (k) { tizen.tvinputdevice.registerKey(k); }); } catch (e) { /* not a TV: a browser's keys already work */ }
  function key(k) { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }
  function story(by) {
    fetch('gallery/index.json').then(function (r) { return r.json(); }).then(function (ix) {
      var i = ix.findIndex(function (x) { return x.id === q.get('s'); });
      location.search = '?s=' + ix[(i + by + ix.length) % ix.length].id;
    });
  }
  var REMOTE = { 13: ' ', 10252: ' ', 415: ' ', 19: ' ', 412: 'j', 417: 'l' };
  addEventListener('keydown', function (e) {
    if (!e.isTrusted) return;
    var c = e.keyCode, card = document.getElementById('card');
    if (REMOTE[c] && !(c === 13 && e.target.tagName === 'BUTTON')) { e.preventDefault(); key(REMOTE[c]); }
    else if (c === 38 || c === 427) { e.preventDefault(); story(-1); }
    else if (c === 40 || c === 428) { e.preventDefault(); story(1); }
    else if (c === 457) meter.hidden = !meter.hidden;
    else if (c === 10009) { if (card && !card.hidden) key('Escape'); else try { tizen.application.getCurrentApplication().exit(); } catch (x) { history.back(); } }
  }, true);

  // 2. the meter. Every requestAnimationFrame callback is timed (cpu: the pen's draw, in ms) and every frame's gap
  // to the last (the rate the screen really got). Paused, the page asks for no frames, so the meter's own loop keeps
  // it ticking: read it while a story plays.
  var METER = window.METER = { frames: 0, slow: 0, worst: 0, cpu: 0, cpuMax: 0, fps: 0, gaps: [] };
  var raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (f) {
    return raf(function (now) { var a = performance.now(); f(now); var d = performance.now() - a; METER.cpu += d; if (d > METER.cpuMax) METER.cpuMax = d; });
  };
  var meter = document.createElement('div'), last = 0, shown = performance.now(), n = 0, cpu = 0;
  meter.style.cssText = 'position:fixed;left:16px;top:12px;z-index:9;padding:4px 10px;border-radius:6px;background:#000c;color:#6fcf8f;font:600 20px/1.3 monospace;pointer-events:none';
  (function tick(now) {
    if (last) { var g = now - last; METER.frames++; n++; if (g > 38) METER.slow++; if (g > METER.worst) METER.worst = g; if (METER.gaps.length < 4000) METER.gaps.push(g); }
    last = now;
    if (now - shown >= 1000) {
      METER.fps = n * 1000 / (now - shown);
      meter.textContent = METER.fps.toFixed(0) + ' fps · hitches ' + METER.slow + ' · draw ' + ((METER.cpu - cpu) / n).toFixed(1) + ' ms · worst ' + METER.worst.toFixed(0) + ' ms';
      meter.style.color = METER.fps >= 48 ? '#6fcf8f' : METER.fps >= 30 ? '#e8b64c' : '#e0675a';
      shown = now; n = 0; cpu = METER.cpu;
    }
    raf(tick);
  })(0);

  // 3. the layout: 1920 × 1080 (or 1280 × 720) with the controls under the drawing. Chromium 69 has no min() or
  // aspect-ratio, which the page's own layout uses.
  var css = document.createElement('style');
  css.textContent = 'main{width:auto;min-width:0;padding:0;margin:0} header,.title,details{display:none}'
    + ' .player{border:0;border-radius:0} canvas{width:calc((100vh - 112px) * 1340 / 806);height:calc(100vh - 112px);margin:0 auto}'
    + ' .controls{width:calc((100vh - 112px) * 1340 / 806);margin:0 auto} #said{font-size:26px} .card{font-size:20px}';
  document.head.appendChild(css);
  addEventListener('DOMContentLoaded', function () { document.body.appendChild(meter); });
})();
