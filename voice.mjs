// node voice.mjs <id>… [--openai] [--dir=made]: give a beat story (stories/<id>.json, or made/<id>.json) its voice. Each beat's `say` is spoken once,
// the clips are joined with a short gap into <dir>/<id>.m4a, and the story's voice.lines get each line's measured
// start and end, on the track's clock (t = 0 is the track's start). Clips are cached by voice + text in
// ~/.cache/winqpen/voice, so a story whose lines did not change costs nothing.
// Kokoro (local, free, tools/tts_kokoro.py) by default; --openai uses gpt-4o-mini-tts "fable" (OPENAI_API_KEY, billed).
// Needs ffmpeg and, for Kokoro, uv.
import fs from 'node:fs'
import os from 'node:os'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const here = new URL('.', import.meta.url).pathname, GAP = .3
const openai = process.argv.includes('--openai'), engine = openai ? 'gpt-4o-mini-tts-fable' : 'kokoro-am_michael-0.95'
const cache = (process.env.WINQPEN_VOICE_CACHE || os.homedir() + '/.cache/winqpen/voice') + '/'
fs.mkdirSync(cache, { recursive: true })
const clip = (t) => cache + crypto.createHash('sha1').update(engine + '\n' + t).digest('hex').slice(0, 16) + '.wav'
const seconds = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' })
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a])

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

const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), dir = (process.argv.find((a) => a.startsWith('--dir=')) || '--dir=stories').slice(6)
if (!['stories', 'made'].includes(dir)) throw new Error('--dir is stories or made')
if (!ids.length) { console.error('node voice.mjs <story id>… [--openai]'); process.exit(1) }
for (const id of ids) {
  const file = here + `${dir}/${id}.json`, s = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!Array.isArray(s.beats)) throw new Error(`${id}: voice.mjs voices beat stories (each beat's "say")`)
  const texts = s.beats.map((b, i) => { if (!b.say) throw new Error(`${id}: beat ${i + 1} has nothing to say`); return b.say })
  await speak(texts)
  const gap = cache + 'gap.wav'; if (!fs.existsSync(gap)) ff('-f', 'lavfi', '-i', `anullsrc=r=24000:cl=mono:d=${GAP}`, gap)
  let t = GAP; const lines = [], files = [gap]
  for (const x of texts) { const d = seconds(clip(x)); lines.push({ start: +t.toFixed(3), end: +(t + d).toFixed(3), text: x }); files.push(clip(x), gap); t += d + GAP }
  fs.writeFileSync(cache + 'list.txt', files.map((f) => `file '${f}'\n`).join(''))
  ff('-f', 'concat', '-safe', '0', '-i', cache + 'list.txt', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', here + `${dir}/${id}.m4a`)
  s.audio = id + '.m4a'; s.voice = { engine, lines }
  fs.writeFileSync(file, JSON.stringify(s, null, 1) + '\n')
  console.log(`${id}: ${lines.length} lines, ${t.toFixed(0)} s, ${engine}`)
}
