// node tools/gif.mjs <story id in gallery/> [--speed 3] [--width 900] [--fps 12]: the story drawing itself, as a GIF
// beside it (gallery/<id>.gif), for places that cannot run the player, such as a GitHub README. Silent, sped up, and
// held for a moment on the finished drawing. The frames are exact, not a screen recording: a headless Chrome-family
// browser (WINQPEN_BROWSER, or the first one installed) opens the player, moves the story to each moment and keeps
// the canvas; ffmpeg turns them into a GIF with a palette made for them. Needs the local server (npm start).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)) + '/', args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : +args[i + 1] }
const id = args.find((a, i) => !a.startsWith('--') && !(i && args[i - 1].startsWith('--')))
if (!id || !fs.existsSync(`${here}gallery/${id}.json`)) { console.error('node tools/gif.mjs <story id in gallery/> [--speed 3] [--width 900] [--fps 12]'); process.exit(1) }
const SPEED = opt('--speed', 3), WIDTH = opt('--width', 900), FPS = opt('--fps', 12), HOLD = 3
const BROWSERS = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
const browser = process.env.WINQPEN_BROWSER || BROWSERS.find((b) => fs.existsSync(b))
if (!browser) { console.error('needs a Chrome-family browser (set WINQPEN_BROWSER)'); process.exit(1) }
if (!(await fetch('http://localhost:8000/status').then((r) => r.ok, () => false))) { console.error('start the local server first: npm start'); process.exit(1) }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'winqpen-gif-')), port = 9300 + Math.floor(Math.random() * 500)
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${tmp}/profile`, '--window-size=1340,806', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
try {
  let page = null
  for (let i = 0; i < 50 && !page; i++) { page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page'), () => null); if (!page) await sleep(200) }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
  let n = 0; const waiting = {}
  ws.onmessage = (m) => { const r = JSON.parse(m.data); if (waiting[r.id]) { waiting[r.id](r); delete waiting[r.id] } }
  const call = (method, params = {}) => new Promise((ok) => { waiting[++n] = ok; ws.send(JSON.stringify({ id: n, method, params })) })
  const js = (expression) => call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then((r) => r.result.result.value)
  await call('Page.navigate', { url: `http://localhost:8000/player.html?s=${id}` })
  for (let i = 0; i < 100 && !(await js("!!document.getElementById('play') && !document.getElementById('play').disabled")); i++) await sleep(200)
  const dur = await js("+document.getElementById('seek').max")
  // each moment: move the story there (as the seek bar does) and read the canvas in the same task, while it is drawn
  const at = (t) => js(`(() => { const s = document.getElementById('seek'); s.value = ${t}; s.dispatchEvent(new Event('input')); return document.getElementById('c').toDataURL('image/png').split(',')[1] })()`)
  const frames = Math.ceil(dur / SPEED * FPS)
  for (let i = 0; i <= frames; i++) {
    fs.writeFileSync(`${tmp}/f${String(i).padStart(5, '0')}.png`, Buffer.from(await at(Math.min(dur, i * SPEED / FPS)), 'base64'))
    if (i % 50 === 0) process.stdout.write(`\r  frame ${i} of ${frames}`)
  }
  const last = `${tmp}/f${String(frames).padStart(5, '0')}.png`
  for (let k = 1; k <= HOLD * FPS; k++) fs.copyFileSync(last, `${tmp}/f${String(frames + k).padStart(5, '0')}.png`)      // the finished drawing, held
  ws.close()
  const out = `${here}gallery/${id}.gif`, scale = `fps=${FPS},scale=${WIDTH}:-1:flags=lanczos`
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${tmp}/f%05d.png`, '-vf', `${scale},palettegen=max_colors=64:stats_mode=diff`, `${tmp}/palette.png`])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${tmp}/f%05d.png`, '-i', `${tmp}/palette.png`, '-lavfi', `${scale}[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle`, '-loop', '0', out])
  console.log(`\r${path.relative(here, out)}: ${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${frames + HOLD * FPS} frames, ${Math.round(dur / SPEED + HOLD)} s (${SPEED}× the story's ${Math.round(dur)} s)`)
} finally { chrome.kill(); fs.rmSync(tmp, { recursive: true, force: true }) }
