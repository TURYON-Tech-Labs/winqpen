// node tools/live.mjs <beat | done>: a story published beat by beat, so a screen plays its first beat while the rest
// is still being written.
//   beat <id> <beats.json | -> [--for <qid>] [--title <t>] [--kicker <k>] [--v <2|3>]
//        adds the beats of the file (one beat, or a list; - reads them from stdin), one at a time. Each is checked as
//        part of the story so far (laid out, linted), voiced, and published: made/<id>.json is the story so far
//        (marked "live"), and a line is added to made/<id>.jsonl, which the server sends on to the screens
//        (GET /stream?f=made/<id>.json, as Server-Sent Events). A beat that cannot be drawn is refused with the
//        reason; the beats before it stay published. --title, --kicker and --v are taken when the story starts.
//        --for: the request it answers (made/asks/n-*.json): answered with the first beat, so the screen plays at once.
//   done <id>   the story is whole: "live" is dropped, its voice becomes <id>.m4a, and the stream ends
// The finished made/<id>.json is an ordinary story.
import fs from 'node:fs'
import vm from 'node:vm'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('..', import.meta.url)), made = here + 'made/', stage = made + 'live/', asks = made + 'asks/'
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx); const { WINQPen } = ctx
const [cmd, id, ...rest] = process.argv.slice(2), opt = (f) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : null }
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const write = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1) + '\n'); fs.renameSync(f + '.tmp', f) }      // whole, or not at all: a screen may read it at any moment
const stop = (m) => { console.error(m); process.exit(1) }
if (!['beat', 'done'].includes(cmd) || !/^[\w-]+$/.test(id || '')) stop('node tools/live.mjs beat <id> <beats.json | -> [--for <qid>] [--title <t>] [--kicker <k>] [--v <2|3>]  ·  node tools/live.mjs done <id>')
const file = made + id + '.json', lines = made + id + '.jsonl', say = (o) => fs.appendFileSync(lines, JSON.stringify(o) + '\n')
const old = (keep) => fs.readdirSync(made).filter((f) => f.startsWith(id + '-v') && f.endsWith('.m4a') && f !== keep).forEach((f) => fs.rmSync(made + f))

if (cmd === 'done') {
  if (!fs.existsSync(file)) stop(`no story made/${id}.json`)
  const s = read(file); if (!s.live) stop(`made/${id}.json is already whole`)
  delete s.live
  if (s.audio) { fs.copyFileSync(made + s.audio, made + id + '.m4a'); s.audio = id + '.m4a' }
  write(file, s); say({ done: true, beats: s.beats.length }); setTimeout(() => old(), 0)
  console.log(`${id}: whole, ${s.beats.length} beats · player.html?f=made/${id}.json`); process.exit(0)
}

const input = rest.filter((a, i) => !a.startsWith('--') && !(rest[i - 1] || '').startsWith('--'))[0]
if (!input) stop('beat: a file with one beat or a list of them, or - for stdin')
let beats; try { beats = JSON.parse(fs.readFileSync(input === '-' ? 0 : input, 'utf8')) } catch (e) { stop('the beats are not JSON: ' + e.message) }
if (!Array.isArray(beats)) beats = [beats]
let story = fs.existsSync(file) ? read(file) : { v: +opt('--v') || 3, id, kicker: opt('--kicker') || undefined, title: opt('--title') || undefined, live: true, beats: [] }
if (!story.live) stop(`made/${id}.json is a finished story: a live story needs a new id`)
if (!fs.existsSync(lines)) say({ id, v: story.v, title: story.title, kicker: story.kicker })
fs.mkdirSync(stage, { recursive: true })
const qid = opt('--for'); if (qid && (!/^n-[\w-]+$/.test(qid) || !fs.existsSync(asks + qid + '.json'))) stop(`no request for a story ${qid} in made/asks/`)

for (const beat of beats) {
  const n = story.beats.length + 1, next = Object.assign({}, story, { beats: story.beats.concat([beat]) }), t0 = Date.now()
  try { WINQPen.layout(next) } catch (e) { stop(`beat ${n} cannot be drawn: ${e.message} (${n - 1} published)`) }
  const lint = WINQPen.lint(next).filter((x) => x.where !== 'voice' && (x.where === 'beat ' + n || x.level === 'error'))
  lint.forEach((x) => console.error(`${x.level}: ${x.where}: ${x.says}`))
  if (lint.some((x) => x.level === 'error')) stop(`beat ${n} is refused (${n - 1} published)`)
  // voiced in a folder of its own, then moved into place under a new name: a screen never reads a half-written voice
  fs.writeFileSync(stage + id + '.json', JSON.stringify(next))
  try { execFileSync('node', [here + 'tools/voice.mjs', stage + id + '.json'], { stdio: ['ignore', 'ignore', 'inherit'] }) } catch { stop(`beat ${n} has no voice (${n - 1} published)`) }
  const v = read(stage + id + '.json'), audio = `${id}-v${n}.m4a`
  fs.renameSync(stage + id + '.m4a', made + audio); v.audio = audio; v.live = true
  write(file, v); story = v
  const dur = v.voice.lines[n - 1].end; say({ n, dur, beat })
  old(audio)      // a screen holds the voice it loaded; the story file names only the newest
  if (qid && !fs.existsSync(asks + qid + '.answer.json')) write(asks + qid + '.answer.json', { qid, topic: read(asks + qid + '.json').topic, story: `made/${id}.json`, live: true })
  console.log(`beat ${n}: published in ${((Date.now() - t0) / 1000).toFixed(1)} s, the story runs to ${dur.toFixed(0)} s`)
}
