// The Samsung TV (Tizen) build of player.html: build.sh adds this script before winqpen.js, nothing else changes.
// The TV layout and its controls live in player.html (its lean-back "tv" mode, which ?tv previews in any browser);
// this file holds only what is the TV's own:
//   1. the remote: its media keys become the player's keys (Play/Pause k, Rewind/FastForward −10/+10 s), Channel ±
//      the story before/after in gallery/index.json, Back closes the list, a card or the loading ring, or hides the controls, else leaves the app.
//      OK and the arrows reach the player as they are.
//   2. a frame meter (Info shows it), and window.METER for probe.mjs to read over the debug port
// Chromium 69 (Tizen 5.5, 2020 sets): plain ES2017, no modules.
'use strict';
window.WINQPEN_TV = true;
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
  var MEDIA = { 10252: 'k', 415: 'k', 19: 'k', 412: 'j', 417: 'l' };
  addEventListener('keydown', function (e) {
    if (!e.isTrusted) return;
    var c = e.keyCode, card = document.getElementById('card'), cls = document.body.classList;
    if (MEDIA[c]) { e.preventDefault(); key(MEDIA[c]); }
    else if (c === 427 || c === 428) { e.preventDefault(); story(c === 427 ? -1 : 1); }
    else if (c === 457) meter.hidden = !meter.hidden;
    else if (c === 10009) {      // Back: one step out at a time
      if (card && !card.hidden || cls.contains('open') || cls.contains('playing') && !cls.contains('idle')) key('Escape');
      else try { tizen.application.getCurrentApplication().exit(); } catch (x) { history.back(); }
    }
  }, true);

  // 2. the meter. Every requestAnimationFrame callback is timed (draw: the pen's JavaScript, in ms) and every frame's
  // gap to the last (the rate the screen really got). This TV shows web pages at 50 Hz: 50 fps is its ceiling, and a
  // hitch is a gap over 38 ms (two refreshes). Paused, the page asks for no frames: read it while a story plays.
  var METER = window.METER = { frames: 0, slow: 0, worst: 0, cpu: 0, cpuMax: 0, fps: 0, gaps: [] };
  var raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (f) {
    return raf(function (now) { var a = performance.now(); f(now); var d = performance.now() - a; METER.cpu += d; if (d > METER.cpuMax) METER.cpuMax = d; });
  };
  var meter = document.createElement('div'), last = 0, shown = performance.now(), n = 0, cpu = 0;
  meter.hidden = true;
  meter.style.cssText = 'position:fixed;right:16px;top:12px;z-index:9;padding:4px 10px;border-radius:6px;background:#000c;color:#6fcf8f;font:600 20px/1.3 monospace;pointer-events:none';
  (function tick(now) {
    if (last) { var g = now - last; METER.frames++; n++; if (g > 38) METER.slow++; if (g > METER.worst) METER.worst = g; if (METER.gaps.length < 4000) METER.gaps.push(g); }
    last = now;
    if (now - shown >= 1000) {
      METER.fps = n * 1000 / (now - shown);
      if (!meter.hidden) {
        meter.textContent = METER.fps.toFixed(0) + ' fps · hitches ' + METER.slow + ' · draw ' + ((METER.cpu - cpu) / n).toFixed(1) + ' ms · worst ' + METER.worst.toFixed(0) + ' ms';
        meter.style.color = METER.fps >= 48 ? '#6fcf8f' : METER.fps >= 30 ? '#e8b64c' : '#e0675a';
      }
      shown = now; n = 0; cpu = METER.cpu;
    }
    raf(tick);
  })(0);
  addEventListener('DOMContentLoaded', function () { document.body.appendChild(meter); });
})();
