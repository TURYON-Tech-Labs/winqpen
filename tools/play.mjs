// node tools/play.mjs <story.json> [--openai] [--no-voice] [--no-open] [--freeze] [--boards]: make a beat story playable. The story is
// any <id>.json inside this folder (made/ is there for yours); a bare <id> means made/<id>.json.
// 1. Lays it out (the same winqpen.js the player uses) and stops with the beat to fix when it cannot be drawn.
// 2. Warns where it will read as words, not a picture: labels over four words, lines too long or short for one beat.
// 3. Voices it (voice.mjs: Kokoro, local and free; --openai is billed), unless its lines are already voiced.
// 4. Serves this folder on localhost (starts serve.mjs when nothing of ours answers) and opens the player.
// 5. Saves the finished drawing as <id>.png beside the story, taken from the player page in a headless Chrome-family browser
//    (WINQPEN_BROWSER, or the first one installed), so the author can look at what was drawn, and reports what that
//    browser measured: words past their box, in the real font.
// --boards also saves one still per board (<id>.boards/01.png …) and a contact sheet of them all (<id>.boards.png):
// the landed frame of a long story is too small to read.
// --freeze writes the laid-out commands into the story (`cmds`, `laidOut`): what you share then keeps its look when
// the strategies improve. A frozen story plays its cmds, so after editing its beats, freeze it again (or delete cmds).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { promisify } from 'node:util'

const here = new URL('..', import.meta.url).pathname, args = process.argv.slice(2), arg = args.find((a) => !a.startsWith('--'))
if (!arg) { console.error('node tools/play.mjs <story.json> [--openai] [--no-voice] [--no-open] [--freeze] [--boards]   (a bare <id> means made/<id>.json)'); process.exit(1) }
const file = arg.endsWith('.json') ? path.resolve(arg) : here + `made/${arg}.json`, id = path.basename(file, '.json'), rel = path.relative(here, file), dir = path.dirname(file) + '/'
if (!fs.existsSync(file)) { console.error(`no story at ${rel}`); process.exit(1) }
if (rel.startsWith('..')) { console.error(`${file} is outside ${here}: the player can only open a story inside this folder (made/ is there for yours)`); process.exit(1) }
let s
try { s = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { console.error(`${rel} is not JSON: ${e.message}`); process.exit(1) }
if (s.id !== id || !Array.isArray(s.beats)) { console.error(`${rel} needs { "v": 2, "id": "${id}", "beats": [...] } (the id is the file's name)`); process.exit(1) }

// 1. layout, exactly as the player will do it
const ctx = vm.createContext({})
vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx)
const { WINQPen } = ctx
const page = () => ({ w: 4096, h: 4096, px: 2, py: 2, row: 0, x: { font: '', measureText(t) { return { width: t.length * .54 * parseFloat(this.font.split(' ')[1]) } }, fillText() {} } })
let r
try { r = WINQPen.compile(WINQPen.fromJSON(s, id), { page: page() }) } catch (e) { console.error(`cannot draw ${id}: ${e.message}`); process.exit(1) }

// 2. where it will read as words
const warn = []
r.hits.filter((h) => !h.box && h.s !== s.kicker && h.s.split(/\s+/).length > 4).forEach((h) => warn.push(`label "${h.s}" is ${h.s.split(/\s+/).length} words: say it, draw less`))
s.beats.forEach((b, i) => { const n = String(b.say || '').split(/\s+/).length; if (n > 32) warn.push(`beat ${i + 1} says ${n} words: split it, one idea per beat`); if (n < 6) warn.push(`beat ${i + 1} says ${n} words: too short to draw much in`) })
if (s.beats.length > 7 && !(s.v >= 3)) warn.push(`${s.beats.length} beats: one screen holds about 4 to 6 (say "v": 3 and the story goes on to fresh boards)`)
WINQPen.lint(s).filter((x) => !(x.where === 'voice' && !s.voice)).forEach((x) => warn.push(`${x.where}: ${x.says}${x.level === 'error' ? ' (error)' : ''}`))
// a story that cites links: every thing a viewer can click should open one (its card's first choice; drawing it deeper is the second)
if (JSON.stringify(s.beats).includes('"sources"')) {
  const bare = [...new Set(r.hits.filter((h) => !h.box).map((h) => h.s))].filter((x) => { const k = WINQPen.thing(s, x); return k && !k.sources.some((u) => /^https?:/.test(u)) })
  if (bare.length) warn.push(`no source link on: ${bare.join(', ')} (give each its "sources", the direct page first)`)
}
warn.forEach((w) => console.log('warn: ' + w))

// 3. the voice, unless every line is already voiced as it now reads
const ons = (o, out = []) => { if (Array.isArray(o)) o.forEach((x) => ons(x, out)); else if (o && typeof o === 'object') { if (typeof o.on === 'string') out.push(o.on.toLowerCase()); Object.values(o).forEach((x) => ons(x, out)) } return out }
const said = s.beats.map((b) => b.say), voiced = s.voice && s.audio && fs.existsSync(dir + s.audio) && JSON.stringify(s.voice.lines.map((l) => l.text)) === JSON.stringify(said)
  && s.beats.every((b, i) => ons(b).every((ph) => s.voice.lines[i].cues && ph in s.voice.lines[i].cues))      // and every `on` phrase has its measured time
if (!args.includes('--no-voice') && !voiced) {
  try { execFileSync('node', [here + 'tools/voice.mjs', file, ...(args.includes('--openai') ? ['--openai'] : [])], { stdio: 'inherit' }) }
  catch { console.error('no voice: the story is drawn and plays silently. npm run setup says what the voice still needs.') }      // a first story should never stop here
}

// 4. the player, on a local server that serves this folder
const mine = fs.readFileSync(here + 'winqpen.js', 'utf8')
const ours = async (port) => { try { const x = await fetch(`http://localhost:${port}/winqpen.js`); return x.ok && (await x.text()) === mine } catch { return false } }
let port = 0
for (const p of [8000, 8137]) if (await ours(p)) { port = p; break }
if (!port) {
  port = (await fetch('http://localhost:8000/').then(() => true, () => false)) ? 8137 : 8000      // 8000 taken by something else: use our own port
  spawn('node', [here + 'tools/serve.mjs', String(port)], { detached: true, stdio: 'ignore' }).unref()
  for (let i = 0; i < 40 && !(await ours(port)); i++) await new Promise((ok) => setTimeout(ok, 150))
  if (!(await ours(port))) { console.error(`could not start a server on ${port}: run node tools/serve.mjs ${port} in ${here}`); process.exit(1) }
}
// 5. with the real voice timing: a line whose drawing ends long before the line does leaves the pen resting
s = JSON.parse(fs.readFileSync(file, 'utf8'))
if (args.includes('--freeze')) {      // the layout as it is now, with the voice's cues, kept in the story
  delete s.cmds; s.cmds = WINQPen.layout(s); s.laidOut = WINQPen.VERSION
  fs.writeFileSync(file, JSON.stringify(s, null, 1) + '\n'); console.log(`frozen: ${rel} keeps the layout of WINQPen ${WINQPen.VERSION} (${s.cmds.length} commands)`)
} else if (s.cmds) console.log(`warn: ${rel} is frozen (laid out by ${s.laidOut || 'an earlier version'}): its cmds play, not its beats. Changed the beats? run with --freeze again, or delete "cmds"`)
const timed = WINQPen.compile(WINQPen.fromJSON(s, id), { page: page(), voice: s.voice || null })
if (s.voice) timed.beats.forEach((b, i) => {
  if (ons(s.beats[i]).length) return      // its parts land on their words: the pen rests after the last one by design
  const rest = b.end - b.drawn; if (rest > 1.5) console.log(`warn: beat ${i + 1}: the pen rests ${rest.toFixed(1)} s before its line ends: draw more in it, or end it with "hold" on purpose`)
})
const url = `http://localhost:${port}/player.html?f=${encodeURIComponent(rel)}`
console.log(`${id}: ${s.beats.length} beats, ${r.dur.toFixed(0)} s, ${r.hits.filter((h) => h.box).length} clickable boxes\n${url}`)
// the finished frame, and the real measurement
const BROWSERS = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
const browser = process.env.WINQPEN_BROWSER || BROWSERS.find((b) => fs.existsSync(b)), png = dir + id + '.png'
let measured = null
if (browser) {
  try {
    fs.rmSync(png, { force: true })
    const dom = execFileSync(browser, ['--headless=new', '--user-data-dir=' + os.tmpdir() + '/winqpen-frame', '--hide-scrollbars', '--window-size=1340,806', '--virtual-time-budget=8000',
      '--screenshot=' + png, '--dump-dom', url + '&frame=end'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 })
    const m = /data-report="([^"]*)"/.exec(dom)
    if (m) measured = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
  } catch (e) { console.log(`warn: no frame: ${browser} failed (${String(e.message).split('\n')[0]})`) }
}
if (measured) {
  if (!measured.kalam) console.log('warn: Kalam did not load in the browser: the frame is drawn in a fallback font')
  measured.overflow.forEach((o) => console.log(`warn: "${o.s}" runs past its ${o.over} by ${o.by} px (measured in the browser)`))
  // words drawn over words: a word's ink sits in the middle of its box (the box is 1.5 lines tall), so compare the inked parts
  const ink = ([s, x, y, w, h]) => ({ s, x0: x + 2, x1: x + w - 2, y0: y + h * .3, y1: y + h * .82 }), ws = (measured.words || []).map(ink)
  ws.forEach((a, i) => ws.slice(i + 1).forEach((b) => { if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) console.log(`warn: "${a.s}" and "${b.s}" are drawn on top of each other: move or drop one (a "label", "oddLabel" or "fail" label)`) }))
} else r.overflow.forEach((o) => console.log(`warn: "${o.s}" may run past its ${o.over} by about ${o.by} px (estimated: no browser measured it)`))
// 6. --boards: each board just before the camera leaves it (the last one at the end), and a sheet of them all
if (args.includes('--boards') && browser) {
  const turns = timed.views.map((v) => v.t), ats = (s.land === false || !turns.length ? turns.concat(timed.dur) : turns).map((t) => Math.max(0, t - .05))
  const out = dir + id + '.boards/', shot = promisify(execFile), n2 = (i) => String(i + 1).padStart(2, '0')
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out)
  for (let i = 0; i < ats.length; i += 4)      // four browsers at a time, each with its own profile
    await Promise.all(ats.slice(i, i + 4).map((t, j) => shot(browser, ['--headless=new', `--user-data-dir=${os.tmpdir()}/winqpen-board-${j}`, '--hide-scrollbars', '--window-size=1340,806', '--virtual-time-budget=8000',
      `--screenshot=${out}${n2(i + j)}.png`, `${url}&frame=${t.toFixed(2)}`], { timeout: 60000 }).catch((e) => console.log(`warn: board ${i + j + 1}: ${String(e.message).split('\n')[0]}`))))
  const cols = 3, w = 446, h = 268, rows = Math.ceil(ats.length / cols)
  fs.writeFileSync(out + 'index.html', `<!doctype html><body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">`
    + ats.map((t, i) => `<figure style="margin:0;position:relative"><img src="${n2(i)}.png" width="${w}" height="${h}"><figcaption style="position:absolute;right:6px;bottom:6px;font:bold 14px sans-serif;color:#fff;background:#0008;padding:1px 5px">${i + 1}</figcaption></figure>`).join('') + '</body>')
  try { execFileSync(browser, ['--headless=new', '--user-data-dir=' + os.tmpdir() + '/winqpen-frame', '--hide-scrollbars', '--allow-file-access-from-files', `--window-size=${cols * (w + 2)},${rows * (h + 2)}`,
    '--screenshot=' + dir + id + '.boards.png', 'file://' + out + 'index.html'], { stdio: 'ignore', timeout: 60000 }) } catch (e) { console.log(`warn: no contact sheet: ${String(e.message).split('\n')[0]}`) }
  console.log(`boards: ${ats.length} stills in ${path.relative(here, out)}, sheet ${path.relative(here, dir + id + '.boards.png')}`)
}
console.log(fs.existsSync(png) ? `frame: ${path.relative(here, png)}` : browser ? 'frame: none (the browser failed: see the warning above)' : 'frame: none (no Chrome-family browser found; set WINQPEN_BROWSER to one)')
if (!args.includes('--no-open')) execFileSync('open', [url])
