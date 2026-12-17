// SPDX-FileCopyrightText: 2026 TURYON Tech Labs
// SPDX-License-Identifier: Apache-2.0
// node tools/qsvg.mjs <story.json | gallery id> [--out file.svg]: the story as one self-playing SVG file in the shape of
// Qwen-SVG's video scenes (CSS keyframes on plain vector paths, subtitles as timed <text>), beside the story (<id>.svg).
// Open it in a browser: with a voice beside the story (its `audio`, read with ffmpeg), a click plays the voice and the
// drawing follows the voice's clock; with none, it draws itself at once. No browser or server is needed to make it: the
// story is compiled here, as the tests do, and each stroke becomes a path revealed over the seconds it was drawn.
// What it leaves out: the pen tip, the answers a story grew, and the ease along each stroke (a stroke is revealed at an
// even speed between its start and end). The voice plays only when the SVG is opened as a page (an <img> runs no
// script: it then draws silently).
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)) + '/'
// the player's dark paper and its seven inks (winqpen.js DARK), as CSS colours
const PAPER = [.09, .11, .145], INKS = [[.925, .902, .839], [.651, .647, .608], [.894, .604, .478], [.941, .541, .333], [.498, .69, .941], [.263, .212, .059], [.133, .161, .212]]
const css = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
const n = (v) => +v.toFixed(2), s3 = (v) => +v.toFixed(3)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function load() {
  const ctx = vm.createContext({})
  vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx)
  return ctx.WINQPen
}
// ponytail: no font in Node; the atlas only needs a width, and the SVG sets its own words in Kalam
const page = () => ({ w: 4096, h: 4096, px: 2, py: 2, row: 0, x: { font: '', measureText(s) { return { width: s.length * .5 * parseFloat(this.font.split(' ')[1]) } }, fillText() {} } })

// THE VOICE, in a standard codec: AAC (MPEG-4 Audio, ISO/IEC 14496-3) in an MP4 file, mono, 32 kbit/s, carried in the
// SVG as base64. Every browser decodes it itself (decodeAudioData), so the file holds no decoder of its own, and the
// voice can be taken out of it and played by any audio tool. A voice file -> { data (base64), type }. Needs ffmpeg.
export function voiceOf(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'winqpen-qsvg-')), out = path.join(dir, 'voice.m4a')
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-c:a', 'aac', '-b:a', '32k', '-movflags', '+faststart', out])
    return { data: fs.readFileSync(out).toString('base64'), type: 'audio/mp4; codecs="mp4a.40.2"' }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

// the player inside the SVG: a click has the browser decode the voice (once) and plays it; every animation is held and
// moved to the voice's clock each frame, so the drawing cannot drift from it. A click again pauses; after the end, it
// starts over.
const PLAYER = `var svg = document.documentElement, meta = document.getElementById('voice'), cover = document.getElementById('play')
var dur = parseFloat(svg.getAttribute('data-duration')), anims = [], ctx = null, buf = null, src = null, t0 = 0, playing = false
function state(s) { svg.setAttribute('data-audio-state', s) }
function at() { return ctx.currentTime - t0 }
function tick() {
  if (!playing) return
  var t = Math.min(at(), dur) * 1000
  anims.forEach(function (a) { a.currentTime = t })
  if (at() >= dur) { playing = false; cover.style.display = ''; state('ended'); return }
  requestAnimationFrame(tick)
}
window.addEventListener('load', function () { anims = document.getAnimations(); anims.forEach(function (a) { a.pause(); a.currentTime = 0 }); state('ready') })
svg.addEventListener('click', async function () {
  try {
    if (!ctx) {
      ctx = new AudioContext(); state('decoding')
      var bin = Uint8Array.from(atob(meta.textContent.trim()), function (c) { return c.charCodeAt(0) })
      buf = await ctx.decodeAudioData(bin.buffer)
    }
    if (playing) { playing = false; await ctx.suspend(); cover.style.display = ''; state('paused'); return }
    if (!src || at() >= dur) {
      if (src) src.stop()
      await ctx.resume(); src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); t0 = ctx.currentTime; src.start(t0)
    } else await ctx.resume()
    playing = true; cover.style.display = 'none'; state('playing'); tick()
  } catch (e) { state('failed'); console.error('the voice could not play', e) }
})`

// story (parsed JSON) -> the SVG text. font: a data: URL or file URL for Kalam, or null to name it only. voice: what
// voiceOf returns, or null for a silent SVG that draws itself at once.
export function toSvg(W, story, font, voice) {
  const texts = []
  const script = W.fromJSON(story)
  // the renderer keeps a word's string only in its atlas, so the text calls are noted as they pass; the last pass is the real one
  const noted = (pen) => { texts.length = 0; script(Object.assign({}, pen, { text(x, y, s, o) { texts.push({ x, y, s, o: o || {} }); pen.text(x, y, s, o) } })) }
  const r = W.compile(noted, { page: page(), voice: story.voice || null })
  // each stroke's ink and width: its first vertex carries its start time, and no other stroke's vertex has that time
  const look = new Map()
  for (let i = 0; i < r.sn; i++) { const t = r.strokes[i * 6 + 2]; if (!look.has(t)) look.set(t, { half: r.strokes[i * 6 + 4], ink: r.strokes[i * 6 + 5] }) }
  const wordAt = new Set(); for (let i = 0; i < r.tn; i += 6) wordAt.add(r.texts[i * 8 + 4])
  const dur = r.dur, paths = [], words = []
  let w = 0
  for (const k of r.tracks) {
    if (wordAt.has(Math.fround(k.t0)) && k.pts.length === 2) {
      const t = texts[w++], size = t.o.size || 36
      words.push(`<text x="${n(t.x)}" y="${n(t.y)}" font-size="${size}" fill="${css(INKS[W.INKS[t.o.c || 'ink']])}" style="animation-delay:${s3(k.t0)}s;animation-duration:${s3(Math.max(.01, k.t1 - k.t0))}s">${esc(t.s)}</text>`)
      continue
    }
    const L = look.get(Math.fround(k.t0)); if (!L) continue
    const d = 'M' + k.pts.map((p) => `${n(p[0])} ${n(p[1])}`).join('L')
    paths.push(`<path d="${d}" pathLength="1" stroke="${css(INKS[L.ink])}" stroke-width="${n(L.half * 2 + 1)}" style="animation-delay:${s3(k.t0)}s;animation-duration:${s3(Math.max(.01, k.t1 - k.t0))}s"/>`)
  }
  if (w !== texts.length) throw new Error(`qsvg: ${texts.length} words written, ${w} found in the drawing`)
  // the camera: the sheet's transform sampled through each glide, held between them
  let cam = ''
  if (r.views.length) {
    const at = (t) => { const c = W.camera(r, t); return `${(t / dur * 100).toFixed(3)}%{transform:matrix(${s3(c.s)},0,0,${s3(c.s)},${n(c.x)},${n(c.y)})}` }
    const keys = [at(0)]
    for (const v of r.views) for (let i = 0; i <= 15; i++) keys.push(at(Math.min(dur, v.t + v.d * i / 15)))
    keys.push(at(dur))
    cam = `@keyframes cam{${keys.join('')}}#sheet{animation:cam ${s3(dur)}s linear 1 both}`
  }
  // subtitles: each spoken line shown while it is said (the animation fills none, so it is hidden before and after)
  const cues = ((story.voice && story.voice.lines) || []).filter((l) => l.text).map((l, i) =>
    `<g id="cue-${i + 1}" class="cue" style="animation-delay:${s3(l.start)}s;animation-duration:${s3(l.end - l.start)}s"><text x="670" y="752" text-anchor="middle" font-size="24">${esc(l.text)}</text></g>`)
  const face = font ? `@font-face{font-family:Kalam;src:url(${font})}` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1340" height="806" viewBox="0 0 1340 806" data-from="winqpen ${W.VERSION}" data-duration="${s3(dur)}s">
<title>${esc(story.title || story.id || 'WINQPen story')}</title>
<style>${face}
path{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 2;stroke-dashoffset:1;animation:draw linear 1 both}
@keyframes draw{to{stroke-dashoffset:0}}
#words text{font-family:Kalam,cursive;clip-path:inset(-50% 100% -50% 0);animation:write linear 1 both}
@keyframes write{to{clip-path:inset(-50% 0 -50% 0)}}
.cue{opacity:0;animation:say steps(1,end) 1 none}.cue text{font-family:Kalam,cursive;fill:${css(INKS[0])};stroke:${css(PAPER)};stroke-width:6px;paint-order:stroke}
@keyframes say{from,to{opacity:1}}
#rule{stroke-dasharray:none;stroke-dashoffset:0;animation:none}#progress{animation-duration:${s3(dur)}s}
${cam}</style>
<rect width="1340" height="806" fill="${css(PAPER)}"/>
<g id="sheet"><g id="strokes">
${paths.join('\n')}
</g><g id="words">
${words.join('\n')}
</g></g>
<path id="rule" d="M44 782L1296 782" stroke="${css(INKS[6])}" stroke-width="7"/>
<path id="progress" d="M44 782L1296 782" pathLength="1" stroke="${css(INKS[3])}" stroke-width="7"/>
${cues.join('\n')}
${voice ? `<metadata id="voice" data-type='${voice.type}' data-encoding="base64">${voice.data}</metadata>
<g id="play" style="cursor:pointer"><rect width="1340" height="806" fill="${css(PAPER)}" fill-opacity=".55"/><circle cx="670" cy="403" r="64" fill="${css(INKS[3])}"/><path d="M650 371L700 403L650 435Z" fill="${css(PAPER)}"/><text x="670" y="510" text-anchor="middle" font-size="28" style="font-family:Kalam,cursive" fill="${css(INKS[0])}">click to play, with its voice</text></g>
<script><![CDATA[
${PLAYER}
]]></script>` : ''}
</svg>
`
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2), oi = args.indexOf('--out'), arg = args.find((a, i) => !a.startsWith('--') && i !== oi + 1)
  const file = arg && (fs.existsSync(arg) ? path.resolve(arg) : `${here}gallery/${arg}.json`)
  if (!file || !fs.existsSync(file)) { console.error('node tools/qsvg.mjs <story.json | gallery id> [--out file.svg]'); process.exit(1) }
  const story = JSON.parse(fs.readFileSync(file, 'utf8')), id = story.id || path.basename(file, '.json')
  if (story.asks && story.asks.length) console.log(`warn: this story grew ${story.asks.length} answer(s): only the main story is in the SVG`)
  const out = path.resolve(oi >= 0 ? args[oi + 1] : path.dirname(file) + `/${id}.svg`)
  const font = 'data:font/ttf;base64,' + fs.readFileSync(here + 'fonts/Kalam-Bold.ttf').toString('base64')
  // the voice must sit beside the story: a story names a file, and only its own folder's files go into the SVG
  const near = story.audio && path.resolve(path.dirname(file), story.audio), audio = near && near.startsWith(path.dirname(file) + path.sep) && fs.existsSync(near) ? near : null
  if (!audio) console.log('warn: no voice beside the story: the SVG is silent')
  fs.writeFileSync(out, toSvg(load(), story, font, audio ? voiceOf(audio) : null))
  console.log(`${path.relative(process.cwd(), out)}: ${(fs.statSync(out).size / 1024).toFixed(0)} KB`)
}
