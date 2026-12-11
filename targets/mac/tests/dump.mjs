// node tests/dump.mjs <out>: what winqpen.js draws from every gallery story, for tests/parity.rs to hold the Rust
// port to. Measured as test/check.mjs measures (no font: half an em a letter). One <id>.json and <id>.strokes / <id>.texts
// (raw float32) per story.
import fs from 'node:fs'
import vm from 'node:vm'
const here = new URL('../../../', import.meta.url).pathname, out = process.argv[2]
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx); const { WINQPen } = ctx
const page = () => ({ w: 4096, h: 4096, px: 2, py: 2, row: 0, x: { font: '', measureText(s) { return { width: s.length * .5 * parseFloat(this.font.split(' ')[1]) } }, fillText() {} } })
fs.mkdirSync(out, { recursive: true })
const ids = JSON.parse(fs.readFileSync(here + 'gallery/index.json', 'utf8')).map((x) => x.id)
// every object the library knows, laid out five to a scene: the port must draw each the same way
const syms = WINQPen.SYMBOLS, every = { v: 3, id: 'every-object', beats: [] }
for (let i = 0; i < syms.length; i += 5) every.beats.push({ say: 'objects', form: 'scene', things: syms.slice(i, i + 5).map((k) => ({ label: k, sym: k })) })
// test/features.json uses every field and form added since the gallery was drawn: laid out the same, and its cards found the same
const features = JSON.parse(fs.readFileSync(here + 'test/features.json', 'utf8')), names = ['Curiosities', 'jailbreaks tested', 'DAN', 'used modem', 'password', '71%']
const meta = { version: WINQPen.VERSION, format: WINQPen.FORMAT, ids, objects: WINQPen.OBJECTS, every, everyCmds: WINQPen.layout(every),
  features, featuresCmds: WINQPen.layout(features), featuresThings: names.map((n) => [n, WINQPen.thing(features, n)]) }
for (const id of ids) {
  const s = JSON.parse(fs.readFileSync(here + `gallery/${id}.json`, 'utf8'))
  const cmds = Array.isArray(s.beats) && !s.cmds ? WINQPen.layout(s) : s.cmds
  const r = WINQPen.compile(WINQPen.fromJSON(s, id), { page: page(), voice: s.voice })
  fs.writeFileSync(`${out}/${id}.strokes`, Buffer.from(r.strokes.buffer)); fs.writeFileSync(`${out}/${id}.texts`, Buffer.from(r.texts.buffer))
  const tips = [], cams = []; for (let t = 0; t <= r.dur; t += .25) { tips.push(WINQPen.tip(r, t)); cams.push(WINQPen.camera(r, t)) }
  const thing = (h) => WINQPen.thing(s, h.s)
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ cmds, dur: r.dur, hud: r.hud, sheet: r.sheet, views: r.views, hits: r.hits, beats: r.beats, overflow: r.overflow,
    tracks: r.tracks.map((k) => [k.t0, k.t1, k.total]), tips, cams, things: r.hits.map(thing) }))
}
fs.writeFileSync(`${out}/meta.json`, JSON.stringify(meta))
