// node tools/collect.mjs <story> ["why"] …: copy aired WINQPad stories into stories/ as test cases, in the strict JSON form.
// <story> is a path under curiosity-studio's signals/lab/doodle/stories, without .js (2026-11-17/ublocks-element-picker).
// The script is run once against a recording pen (loops and sums flatten into plain commands); its voice timing comes
// from WINQPad's voice cache, and its voice track (24 kHz s16le, on the same clock) is kept as stories/<id>.m4a. Refuses a story whose JSON replay does not draw exactly what its script draws.
import fs from 'node:fs'
import vm from 'node:vm'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const here = new URL('..', import.meta.url).pathname
const CS = process.env.CURIOSITY_STUDIO || process.env.HOME + '/work/tooling/curiosity-studio'
const SRC = CS + '/signals/lab/doodle/stories/', CACHE = CS + '/signals/dist/doodle-voice/done/'
const VOICES = ['gpt-4o-mini-tts-fable', 'bulbul-v3-aayan-en-IN', 'kokoro-am_michael-0.95']      // build.py VOICES
const ctx = vm.createContext({})
vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx)      // collected stories are format 1: the nine commands, as WINQPad wrote them
const { WINQPen } = ctx
const page = () => ({ w: 4096, h: 4096, px: 2, py: 2, row: 0, x: { font: '', measureText: (s) => ({ width: s.length * 17 }), fillText() {} } })
const hash = (r) => crypto.createHash('sha1').update(Buffer.from(r.strokes.buffer)).update(Buffer.from(r.texts.buffer)).update(JSON.stringify([r.tracks, r.hits, r.dur])).digest('hex')

const index = JSON.parse(fs.readFileSync(here + 'stories/index.json', 'utf8'))
const args = process.argv.slice(2)
for (let i = 0; i < args.length; i++) {
  const from = args[i], why = args[i + 1] && !args[i + 1].includes('/') ? args[++i] : ''
  const src = fs.readFileSync(SRC + from + '.js', 'utf8'), id = from.split('/').pop()
  let script; vm.runInNewContext(src, { DOODLE: (_, fn) => { script = fn }, window: {} })
  const cmds = []
  script(new Proxy({}, { get: (_, op) => { if (!WINQPen.OPS.includes(op)) throw new Error(`${from}: pen.${op} is not one of the nine`); return (...a) => { cmds.push([op, ...a]) } } }))
  // build.py voice(): the cache key is the voice name + the said lines
  const said = [...src.matchAll(/pen\.say\((["'])(.+?)\1\)/g)].map((m) => m[2])
  const key = VOICES.map((v) => CACHE + crypto.createHash('sha1').update(v + said.join('\n')).digest('hex').slice(0, 20) + '.json').find((f) => fs.existsSync(f))
  if (!key) throw new Error(`${from}: no voice timing in ${CACHE}`)
  const v = JSON.parse(fs.readFileSync(key, 'utf8'))
  // the joined track starts at t = 0 of the voice timeline (build.py voice()), so the player's t is the audio's time
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', key.replace(/\.json$/, '.pcm'), '-c:a', 'aac', '-b:a', '48k', here + `stories/${id}.m4a`])
  const story = { v: 1, id, from: 'curiosity-studio signals/lab/doodle/stories/' + from + '.js', audio: id + '.m4a', voice: { engine: v.engine, lines: v.lines }, cmds: JSON.parse(JSON.stringify(cmds)) }
  const a = hash(WINQPen.compile(script, { page: page(), voice: story.voice })), b = hash(WINQPen.compile(WINQPen.fromJSON(story, id), { page: page(), voice: story.voice }))
  if (a !== b) throw new Error(`${from}: the JSON replay draws differently from the script`)
  fs.writeFileSync(here + `stories/${id}.json`, JSON.stringify(story, null, 1) + '\n')
  const was = index.find((s) => s.id === id); if (was) was.why = why || was.why; else index.push({ id, why })
  console.log(`${id}: ${cmds.length} commands, ${v.lines.length} lines, ${v.lines.at(-1).end.toFixed(0)} s`)
}
fs.writeFileSync(here + 'stories/index.json', JSON.stringify(index, null, 1) + '\n')
