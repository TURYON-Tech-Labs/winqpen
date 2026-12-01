// What the TV really draws: start the installed player (build.sh) in debug mode, play stories, and print the frame
// rate tv.js measured on the TV. Scripted keys, so the frames are real but no one is pressing the remote.
//   node targets/tizen/probe.mjs [--tv host:port] [--secs 20] [story ...]       no stories: every story in the gallery
// hitches: gaps of two refreshes or more (over 1.9 x 1000/fps ms), a stutter the eye sees. The 2020 TV refreshes web
// pages at 50 Hz, so 50 fps is its ceiling; its frame timestamps jitter (a 36 ms gap then a 4 ms one), which is not a hitch. draw is the pen's own JavaScript per frame; the rest of a frame's
// time is the GPU and the compositor.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1] }
const EVAL = opt('--eval', ''), IDLE = args.includes('--idle') && args.splice(args.indexOf('--idle'), 1)      // an experiment run on the TV page before playing; --idle: measure without playing
const TV = opt('--tv', process.env.WINQPEN_TV), SECS = +opt('--secs', 20), APP = 'WINQPenPly.Player'
if (!TV) { console.error('the TV: --tv <ip>:26101, or set WINQPEN_TV'); process.exit(1) }
const SDB = (process.env.TIZEN_TOOLS || process.env.HOME + '/.tizen-extension-platform/server/sdktools/data/tools') + '/sdb'
const root = new URL('../../', import.meta.url).pathname
const stories = args.length ? args : JSON.parse(fs.readFileSync(root + 'gallery/index.json', 'utf8')).map((x) => x.id)
const sdb = (...a) => { try { return execFileSync(SDB, ['-s', TV, ...a], { encoding: 'utf8', timeout: 60000 }) } catch (e) { return String(e.stdout || '') } }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

execFileSync(SDB, ['connect', TV])
sdb('shell', '0', 'kill', APP.split('.')[0]); await sleep(2000)      // debug hangs if the app already runs
const port = (sdb('shell', '0', 'debug', APP).match(/port:\s*(\d+)/) || [])[1]
if (!port) throw new Error('no debug port: is the app installed (targets/tizen/build.sh) and the TV in Developer Mode?')
sdb('forward', `tcp:${port}`, `tcp:${port}`)
let pages = []
for (let i = 0; i < 20 && !pages.length; i++) { pages = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []); if (!pages.length) await sleep(1000) }
const ws = new WebSocket(pages[0].webSocketDebuggerUrl)
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
let n = 0; const waiting = {}
ws.onmessage = (m) => { const r = JSON.parse(m.data); if (waiting[r.id]) { waiting[r.id](r); delete waiting[r.id] } }
const call = (method, params = {}) => new Promise((ok) => { waiting[++n] = ok; ws.send(JSON.stringify({ id: n, method, params })) })
const js = (expression) => call('Runtime.evaluate', { expression, returnByValue: true }).then((r) => r.result && r.result.result && r.result.result.value)
const press = async (key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code }) }

for (let i = 0; i < 30 && !(await js('!!window.METER')); i++) await sleep(1000)
console.log('screen', await js('[innerWidth, innerHeight, devicePixelRatio, navigator.userAgent].join(" ")'))
console.log(`${'story'.padEnd(30)}   fps   p50   p95  worst  hitches/s  draw ms (avg/max)`)
for (const s of stories) {
  await js(`location.search = '?s=${s}'`); await sleep(1500)
  let ready = false
  for (let i = 0; i < 40 && !ready; i++) { ready = await js("!!window.METER && !document.getElementById('play').disabled"); if (!ready) await sleep(500) }
  if (!ready) { console.log(s.padEnd(30), 'did not load:', await js("document.getElementById('said').textContent")); continue }
  if (EVAL) await js(EVAL)
  if (!IDLE) await press('Enter', 13); await sleep(500)      // the remote's OK: play from the start
  await js('Object.assign(METER, { frames: 0, slow: 0, worst: 0, cpu: 0, cpuMax: 0, gaps: [] })')
  await sleep(SECS * 1000)
  const m = await js('JSON.stringify(METER)').then(JSON.parse), g = m.gaps.sort((a, b) => a - b), pc = (p) => g[Math.floor(g.length * p)] || 0
  console.log(`${s.padEnd(30)} ${(1000 * g.length / g.reduce((a, b) => a + b, 0)).toFixed(1).padStart(5)} ${pc(.5).toFixed(1).padStart(5)} ${pc(.95).toFixed(1).padStart(5)} ${m.worst.toFixed(0).padStart(6)} ${(g.filter((x) => x > 1.9 * g.reduce((a, b) => a + b, 0) / g.length).length / SECS).toFixed(1).padStart(9)}   ${(m.cpu / Math.max(1, m.frames)).toFixed(1)} / ${m.cpuMax.toFixed(0)}`)
}
ws.close()
