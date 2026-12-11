// npm run setup [-- --voice]: get this folder ready to make stories, and say what is missing. It changes only a few
// things: it makes made/ (your own stories), links the skill into Claude Code (~/.claude/skills/winqpen) and Codex
// (~/.codex/skills/winqpen) when they are installed, and with --voice it downloads the Kokoro voice model (~350 MB)
// into ~/.cache/winqpen/kokoro. Run it again at any time: what is done is left alone.
// Playing stories needs none of this, only a browser. Each dependency below is listed in README.md ("What it needs").
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)), home = os.homedir(), mac = process.platform === 'darwin'
const has = (cmd) => { try { execFileSync(mac || process.platform === 'linux' ? 'which' : 'where', [cmd], { stdio: 'ignore' }); return true } catch { return false } }
const install = (brew, apt) => (mac ? `brew install ${brew}` : `sudo apt install ${apt}   (or your system's package manager)`)
fs.mkdirSync(path.join(here, 'made'), { recursive: true })      // your own stories; git ignores it
const rows = []
const check = (name, ok, forWhat, fix) => { rows.push([ok, name, forWhat, fix]); return ok }

// 1. what the tools need
const node = +process.versions.node.split('.')[0]
check('Node.js 22 or newer', node >= 22, 'npm start, the tools, the skill', `you have ${process.versions.node}: https://nodejs.org`)
const ff = check('ffmpeg (with ffprobe)', has('ffmpeg') && has('ffprobe'), 'voicing a story (joining the spoken lines)', install('ffmpeg', 'ffmpeg'))
const uv = check('uv', has('uv'), 'running the local voice (it fetches Python 3.10-3.12 and kokoro-onnx itself)', mac ? 'brew install uv' : 'curl -LsSf https://astral.sh/uv/install.sh | sh')
const MODEL = process.env.WINQPEN_KOKORO_DIR || path.join(home, '.cache', 'winqpen', 'kokoro'), FILES = ['kokoro-v1.0.onnx', 'voices-v1.0.bin']
const URL0 = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
let model = FILES.every((f) => fs.existsSync(path.join(MODEL, f)))
if (!model && process.argv.includes('--voice')) {
  fs.mkdirSync(MODEL, { recursive: true })
  for (const f of FILES) {
    if (fs.existsSync(path.join(MODEL, f))) continue
    console.log(`downloading ${f} into ${MODEL} …`)
    execFileSync('curl', ['-fL', '--progress-bar', '-o', path.join(MODEL, f + '.part'), URL0 + f], { stdio: 'inherit' })
    fs.renameSync(path.join(MODEL, f + '.part'), path.join(MODEL, f))
  }
  model = true
}
check('the Kokoro voice model (~350 MB)', model, 'the voice, local and free', `npm run setup -- --voice   (downloads ${FILES.join(' and ')} into ${MODEL})`)
const BROWSERS = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
const browser = process.env.WINQPEN_BROWSER || BROWSERS.find((b) => fs.existsSync(b))
check('a Chrome-family browser', !!browser, 'the still picture of each story (so the agent can look at it)', 'install Chrome, Chromium, Edge or Brave, or set WINQPEN_BROWSER to one')

// 2. the skill, linked where the agents look
const skill = path.join(here, 'skills', 'winqpen'), agents = []
for (const [agent, dir] of [['Claude Code', path.join(home, '.claude')], ['Codex', path.join(home, '.codex')]]) {
  if (!fs.existsSync(dir)) continue
  const link = path.join(dir, 'skills', 'winqpen'); let now = null
  try { now = fs.realpathSync(link) } catch {}
  if (now === skill) { agents.push(`${agent}: linked`); continue }
  if (fs.existsSync(link) || (() => { try { fs.lstatSync(link); return true } catch { return false } })()) { agents.push(`${agent}: ${link} already exists and points elsewhere (${now || 'a broken link'}); left alone`); continue }
  fs.mkdirSync(path.dirname(link), { recursive: true }); fs.symlinkSync(skill, link); agents.push(`${agent}: linked ${link} → ${skill}`)
}

// 3. what works now
console.log('\nWINQPen setup\n')
for (const [ok, name, forWhat, fix] of rows) console.log(`  ${ok ? '✓' : '✗'} ${name.padEnd(34)} ${forWhat}${ok ? '' : `\n      get it: ${fix}`}`)
console.log('\n  skill: ' + (agents.length ? agents.join('\n         ') : 'neither Claude Code (~/.claude) nor Codex (~/.codex) is installed: install one, then run this again'))
const voice = ff && uv && model
console.log(`
  Play stories:          yes (npm start, then http://localhost:8000)
  Make stories:          ${node >= 22 ? (voice ? 'yes, with a voice' : 'yes, silent (no voice until the ✗ above are fixed: play.mjs --no-voice)') : 'no: Node 22 first'}${agents.some((a) => /linked/.test(a)) ? `
  In your agent:         /winqpen how TCP works      (Claude Code)
                         $winqpen how TCP works      (Codex)` : ''}
  On a TV, with a phone: npm start -- --lan          (see targets/README.md)
`)
