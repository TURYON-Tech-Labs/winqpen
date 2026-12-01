// node tools/voice.mjs <story.json | gallery id>… [--openai]: give a beat story its voice. Each beat's `say` is spoken once,
// the clips are joined with a short gap into <id>.m4a beside the story, and the story's voice.lines get each line's measured
// start and end, on the track's clock (t = 0 is the track's start). Clips are cached by voice + text in
// ~/.cache/winqpen/voice, so a story whose lines did not change costs nothing.
// Kokoro (local, free, tools/tts_kokoro.py) by default; --openai uses gpt-4o-mini-tts "fable" (OPENAI_API_KEY, billed).
// A part with `on` (the words that name it) also gets its cue: when those words are said, in seconds into the line,
// measured by speaking the sentence up to them (voice.lines[i].cues). The strategy lands the part on that moment.
// Needs ffmpeg and, for Kokoro, uv.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const here = new URL('..', import.meta.url).pathname, GAP = .3
const openai = process.argv.includes('--openai'), engine = openai ? 'gpt-4o-mini-tts-fable' : 'kokoro-am_michael-0.95'
const cache = (process.env.WINQPEN_VOICE_CACHE || os.homedir() + '/.cache/winqpen/voice') + '/'
fs.mkdirSync(cache, { recursive: true })
// what the voice needs, checked first, so a missing piece is one sentence and not a stack trace (README: "What it needs")
{
  const has = (c) => { try { execFileSync('which', [c], { stdio: 'ignore' }); return true } catch { return false } }
  const model = process.env.WINQPEN_KOKORO_DIR || os.homedir() + '/.cache/winqpen/kokoro'
  const missing = [!(has('ffmpeg') && has('ffprobe')) && 'ffmpeg', !openai && !has('uv') && 'uv', !openai && !fs.existsSync(model + '/kokoro-v1.0.onnx') && 'the Kokoro model (npm run setup -- --voice)', openai && !process.env.OPENAI_API_KEY && 'OPENAI_API_KEY'].filter(Boolean)
  if (missing.length) { console.error(`the voice needs ${missing.join(', ')}: npm run setup says how to get each`); process.exit(1) }
}
const clip = (t) => cache + crypto.createHash('sha1').update(engine + '\n' + t).digest('hex').slice(0, 16) + '.wav'
const seconds = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' })
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a])
// every `on` phrase in a beat
const ons = (o, out = []) => { if (Array.isArray(o)) o.forEach((x) => ons(x, out)); else if (o && typeof o === 'object') { if (typeof o.on === 'string') out.push(o.on); Object.values(o).forEach((x) => ons(x, out)) } return out }
// how long a clip speaks for, without the silence a finished clip trails off into
const spoken = (f) => { ff('-i', f, '-af', 'areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', cache + 'trim.wav'); return seconds(cache + 'trim.wav') }

async function speak(texts) {
  const todo = texts.filter((t) => !fs.existsSync(clip(t)))
  if (!todo.length) return
  if (!openai) {
    fs.writeFileSync(cache + 'jobs.json', JSON.stringify(todo.map((t) => [t, clip(t)])))
    execFileSync('uv', ['run', '--quiet', '--script', here + 'tools/tts_kokoro.py', cache + 'jobs.json'], { stdio: 'inherit' })
    return
  }
  if (!process.env.OPENAI_API_KEY) throw new Error('--openai needs OPENAI_API_KEY')
  for (const t of todo) {
    const r = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'fable', input: t, instructions: 'A calm, curious explainer talking to one engineer. Clear, unhurried, warm.', response_format: 'mp3' }) })
    if (!r.ok) throw new Error(`OpenAI speech: ${r.status} ${await r.text()}`)
    fs.writeFileSync(cache + 'clip.mp3', Buffer.from(await r.arrayBuffer())); ff('-i', cache + 'clip.mp3', '-ar', '24000', '-ac', '1', clip(t))
    console.log('  openai  ' + t.slice(0, 60))
  }
}

const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'))      // a path to a story file, or the id of one in gallery/
if (!ids.length) { console.error('node tools/voice.mjs <story.json | gallery id>… [--openai]'); process.exit(1) }
for (const arg of ids) {
  const file = arg.endsWith('.json') ? path.resolve(arg) : here + `gallery/${arg}.json`, s = JSON.parse(fs.readFileSync(file, 'utf8')), id = s.id
  if (id !== path.basename(file, '.json')) throw new Error(`${file}: its "id" is "${id}", and a story's file is named <id>.json`)
  if (!Array.isArray(s.beats)) throw new Error(`${id}: voice.mjs voices beat stories (each beat's "say")`)
  const texts = s.beats.map((b, i) => { if (!b.say) throw new Error(`${id}: beat ${i + 1} has nothing to say`); return b.say })
  // the sentence up to each `on` phrase: its length is when the phrase is said
  const pre = s.beats.map((b) => [...new Set(ons(b))].map((ph) => { const i = b.say.toLowerCase().indexOf(ph.toLowerCase()); if (i < 0) throw new Error(`${id}: on "${ph}" is not in "${b.say.slice(0, 40)}…"`); return [ph.toLowerCase(), b.say.slice(0, i).trim()] }))
  await speak([...texts, ...pre.flat().map((p) => p[1]).filter(Boolean)])
  const gap = cache + 'gap.wav'; if (!fs.existsSync(gap)) ff('-f', 'lavfi', '-i', `anullsrc=r=24000:cl=mono:d=${GAP}`, gap)
  let t = GAP; const lines = [], files = [gap]
  texts.forEach((x, i) => {
    const d = seconds(clip(x)), line = { start: +t.toFixed(3), end: +(t + d).toFixed(3), text: x }
    if (pre[i].length) line.cues = Object.fromEntries(pre[i].map(([ph, before]) => [ph, before ? +Math.min(d, spoken(clip(before))).toFixed(3) : 0]))
    lines.push(line); files.push(clip(x), gap); t += d + GAP
  })
  fs.writeFileSync(cache + 'list.txt', files.map((f) => `file '${f}'\n`).join(''))
  ff('-f', 'concat', '-safe', '0', '-i', cache + 'list.txt', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', path.join(path.dirname(file), id + '.m4a'))
  s.audio = id + '.m4a'; s.voice = { engine, lines }
  fs.writeFileSync(file, JSON.stringify(s, null, 1) + '\n')
  console.log(`${id}: ${lines.length} lines, ${t.toFixed(0)} s, ${engine}`)
}
