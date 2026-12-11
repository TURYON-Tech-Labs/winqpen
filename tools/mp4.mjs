// node tools/mp4.mjs <story.json | gallery id> [--fps 30] [--width 1920] [--px 2] [--inks blueprint] [--hand 0]
//   [--pictures made/x/pictures.json] [--out file.mp4]: the story as a video file with its voice, beside the story
// (<id>.mp4). The story is not played: a headless Chrome-family browser (WINQPEN_BROWSER, or the first one installed)
// opens the player, moves the story to each frame's moment and keeps the canvas, and ffmpeg joins the frames with the
// voice. So every frame is exact, and it does not wait for the story's own length. Needs the local server (npm start)
// and ffmpeg. --px draws the canvas that many times larger than its 1340 x 806, so a 1920 wide video is scaled down
// from more pixels, never up. --inks, --hand and --pictures are the player's own options.
// What it leaves out: the caption line, and the answers a story grew (their boards and voices): the main story only.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)) + '/', args = process.argv.slice(2)
const FLAGS = ['--fps', '--width', '--px', '--inks', '--hand', '--pictures', '--out']
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1] }
const arg = args.find((a, i) => !a.startsWith('--') && !(i && FLAGS.includes(args[i - 1])))
const file = arg && (fs.existsSync(arg) ? path.resolve(arg) : `${here}gallery/${arg}.json`)
if (!file || !fs.existsSync(file) || !file.startsWith(here)) { console.error('node tools/mp4.mjs <story.json | gallery id> [--fps 30] [--width 1920] [--px 2] [--inks blueprint] [--hand 0] [--pictures file] [--out file.mp4]   (the story is a file in this folder)'); process.exit(1) }
const FPS = +opt('--fps', 30), WIDTH = +opt('--width', 1920), PX = Math.max(1, Math.min(3, +opt('--px', 2))), HOLD = 1
const story = JSON.parse(fs.readFileSync(file, 'utf8')), dir = path.dirname(file) + '/', id = story.id || path.basename(file, '.json')
const voice = story.audio && fs.existsSync(dir + story.audio) ? dir + story.audio : null, out = path.resolve(opt('--out', `${dir}${id}.mp4`))
const BROWSERS = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
const browser = process.env.WINQPEN_BROWSER || BROWSERS.find((b) => fs.existsSync(b))
if (!browser) { console.error('needs a Chrome-family browser (set WINQPEN_BROWSER)'); process.exit(1) }
if (!(await fetch('http://localhost:8000/status').then((r) => r.ok, () => false))) { console.error('start the local server first: npm start'); process.exit(1) }
if (story.asks && story.asks.length) console.log(`warn: this story grew ${story.asks.length} answer(s): only the main story is in the video`)
if (!voice) console.log('warn: no voice beside the story: the video is silent, drawn at the hand\'s own speed')

const q = new URLSearchParams({ f: path.relative(here, file), px: String(PX) });
['inks', 'hand', 'pictures'].forEach((k) => { if (opt('--' + k) !== undefined) q.set(k, opt('--' + k)) })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'winqpen-mp4-')), port = 9300 + Math.floor(Math.random() * 500), started = Date.now()
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${tmp}/profile`, '--window-size=1340,806', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
let ff = null
try {
  let page = null
  for (let i = 0; i < 50 && !page; i++) { page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null); if (!page) await sleep(200) }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
  let n = 0; const waiting = {}
  ws.onmessage = (m) => { const r = JSON.parse(m.data); if (waiting[r.id]) { waiting[r.id](r); delete waiting[r.id] } }
  const call = (method, params = {}) => new Promise((ok) => { waiting[++n] = ok; ws.send(JSON.stringify({ id: n, method, params })) })
  const js = (expression) => call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then((r) => r.result.result && r.result.result.value)
  await call('Page.navigate', { url: `http://localhost:8000/player.html?${q}` })
  for (let i = 0; i < 100 && !(await js("!!document.getElementById('play') && !document.getElementById('play').disabled")); i++) await sleep(200)
  if (!(await js("!document.getElementById('play').disabled"))) throw new Error('the player did not load the story: ' + (await js("document.getElementById('said').textContent")))
  if (q.has('pictures')) {      // the pictures load after the story: wait for their layer, and say so when it never comes
    for (let i = 0; i < 50 && (await js("document.getElementById('pics').hidden")); i++) await sleep(200)
    if (await js("document.getElementById('pics').hidden")) console.log('warn: the pictures did not load: the video has none')
  }
  const dur = await js("+document.getElementById('seek').max"), size = await js("document.getElementById('c').width + 'x' + document.getElementById('c').height")
  // each moment: move the story there (as the seek bar does), and in the same task, while it is drawn, put the drawing
  // and the pictures laid over it on one canvas and read that
  const at = (t) => js(`(() => { const s = document.getElementById('seek'), c = document.getElementById('c'), p = document.getElementById('pics'); s.value = ${t}; s.dispatchEvent(new Event('input'));
    const m = window.__mp4 || (window.__mp4 = document.createElement('canvas')); m.width = c.width; m.height = c.height; const g = m.getContext('2d'); g.drawImage(c, 0, 0); if (p && !p.hidden) g.drawImage(p, 0, 0, m.width, m.height);
    return m.toDataURL('image/png').split(',')[1] })()`)
  ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', ...(voice ? ['-i', voice] : []),
    '-vf', `scale=${WIDTH}:-2:flags=lanczos`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', ...(voice ? ['-c:a', 'copy'] : []), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
  const done = new Promise((ok, no) => { ff.on('close', (code) => (code ? no(new Error('ffmpeg stopped with ' + code)) : ok())); ff.on('error', no) })
  const put = (buf) => new Promise((ok) => (ff.stdin.write(buf) ? ok() : ff.stdin.once('drain', ok)))
  const frames = Math.ceil(dur * FPS); let last = null, blank = 0
  for (let i = 0; i <= frames; i++) {
    last = Buffer.from(await at(Math.min(dur, i / FPS)), 'base64'); if (last.length < 2000) blank++
    await put(last); if (i % 30 === 0) process.stdout.write(`\r  frame ${i} of ${frames}`)
  }
  for (let k = 0; k < HOLD * FPS; k++) await put(last)      // the finished drawing, held
  ff.stdin.end(); ws.close(); await done
  if (blank > frames / 2) console.log(`\nwarn: ${blank} of ${frames} frames look empty: the drawing surface was not read (see docs/TROUBLESHOOTING.md)`)
  const took = (Date.now() - started) / 1000
  console.log(`\r${path.relative(here, out)}: ${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${Math.round(dur + HOLD)} s at ${FPS} fps, drawn at ${size}, made in ${Math.round(took)} s (${(dur / took).toFixed(1)}× the story's own speed)`)
} catch (e) { if (ff) ff.kill(); console.error('\n' + e.message); process.exitCode = 1 } finally { chrome.kill(); chrome.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })) }      // after the browser has let go of its profile
