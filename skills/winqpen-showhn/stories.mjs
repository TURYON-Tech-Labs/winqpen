// node stories.mjs check <folder>             lays out every <hn id>.json in it and says what to fix (exit 1 when any)
// node stories.mjs finish <folder> <posts.json> [--jobs 4]   gives every drawn thing the post's links, and each story its voice
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { spawn } from 'node:child_process'
const root = path.resolve(path.dirname(fs.realpathSync(new URL(import.meta.url).pathname)), '../..') + '/'
const [cmd, dir, posts] = process.argv.slice(2), ctx = vm.createContext({})
for (const f of ['winqpen.js', 'objects.js']) vm.runInContext(fs.readFileSync(root + f, 'utf8'), ctx)
const { WINQPen } = ctx, page = () => ({ w: 4096, h: 4096, px: 2, py: 2, row: 0, x: { font: '', measureText(t) { return { width: t.length * .54 * parseFloat(this.font.split(' ')[1]) } }, fillText() {} } })
const FIELDS = { flow: 'steps via', compare: 'left right', quantity: 'items label', stack: 'layers', territory: 'regions', multiples: 'n odd oddLabel shape label', zoom: 'whole focus inside' }
const BOTH = 'say form h size grow board about sources'.split(' ')
const things = (b) => { const out = [], list = (a) => (a || []).forEach((x) => out.push(x)), side = (o) => { if (o) { out.push(o); list(o.steps); list(o.items); list(o.parts) } }
  ;['steps', 'items', 'layers', 'nodes'].forEach((k) => list(b[k])); (b.regions || []).forEach(side); ['left', 'right', 'whole', 'inside'].forEach((k) => side(b[k])); return out }

function faults(s, id) {
  const out = [], n = s.beats && s.beats.length
  if (s.v !== 3 || s.id !== id || !String(s.kicker || '').startsWith('Show HN · ')) out.push(`needs "v": 3, "id": "${id}", "kicker": "Show HN · <name>"`)
  if (!(n >= 2 && n <= 4)) return out.concat('needs 2 to 4 beats')
  s.beats.forEach((b, i) => {
    const at = `beat ${i + 1}: `, say = String(b.say || ''), w = say.split(/\s+/).length
    if (!FIELDS[b.form]) return out.push(`${at}form "${b.form}": use ${Object.keys(FIELDS).join(', ')}`)
    const extra = Object.keys(b).filter((k) => !BOTH.includes(k) && !FIELDS[b.form].split(' ').includes(k)); if (extra.length) out.push(`${at}${b.form} does not take ${extra}`)
    if (w < 8 || w > 30) out.push(`${at}says ${w} words (10 to 26)`)
    if (/[\d@#&%$<>/\\_|*`]/.test(say)) out.push(`${at}say has a digit or a symbol: write it as spoken`)
    if (!!b.board !== (i % 2 === 0)) out.push(`${at}"board" belongs on beats 1 and 3 only`)
    things(b).forEach((t) => {
      if (!t || typeof t !== 'object' || !t.label || !t.about) return out.push(`${at}every thing is {label, about}: ${JSON.stringify(t).slice(0, 60)}`)
      if (t.label.length > 18) out.push(`${at}label "${t.label}" is long: 16 letters at most`)
      if (t.on && !say.toLowerCase().includes(t.on.toLowerCase())) out.push(`${at}on "${t.on}" is not in its say`)
      if (t.sym && !WINQPen.SYMBOLS.includes(t.sym)) out.push(`${at}no symbol "${t.sym}"`)
    })
    if (['flow', 'graph'].includes(b.form)) (b.steps || b.nodes || []).forEach((t) => { if (t && !t.sym) out.push(`${at}"${t.label}" needs a sym`) })
    if (b.form === 'multiples' && String(b.oddLabel || '').length > 9 && b.n > 4 && (b.odd[0] < 1 || b.odd[0] > b.n - 2)) out.push(`${at}a long oddLabel runs off the edge: mark one nearer the middle`)
    if (b.via && b.via.length !== (b.steps || []).length - 1) out.push(`${at}via needs one word per arrow`)
  })
  if (new Set(s.beats.map((b) => b.form)).size < Math.min(3, n)) out.push('use at least three different forms')
  try { WINQPen.compile(WINQPen.fromJSON(s, id), { page: page() }).overflow.forEach((o) => out.push(`"${o.s}" runs past its ${o.over}`)) } catch (e) { out.push('cannot be drawn: ' + e.message) }
  return out
}

const files = fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)), good = []
let bad = 0
for (const f of files) {
  let s, x; try { s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); x = faults(s, f.slice(0, -5)) } catch (e) { x = ['not JSON: ' + e.message] }
  if (x.length) { bad++; console.log(f + '\n  ' + x.join('\n  ')) } else good.push(f)
}
console.log(`${good.length} good, ${bad} to fix`)
if (cmd === 'finish') {
  const links = Object.fromEntries(JSON.parse(fs.readFileSync(posts, 'utf8')).posts.map((p) => [p.sources.at(-1).split('=')[1], p]))
  const todo = good.filter((f) => {
    const file = path.join(dir, f), s = JSON.parse(fs.readFileSync(file, 'utf8')), p = links[f.slice(0, -5)], src = p && p.sources.filter((u) => /^https?:/.test(u))
    if (!p) { console.log(f + ': no such post'); return false }
    s.title = p.title; s.land = false      // it ends on its last board, large
    // a symbol beside words in these forms is drawn too small to see
    s.beats.forEach((b) => ['left', 'right', 'whole', 'inside'].forEach((k) => ['steps', 'parts', 'items'].forEach((l) => ((b[k] || {})[l] || []).forEach((x) => { delete x.sym }))))
    s.beats.forEach((b) => { b.sources = src; b.about ||= p.title; things(b).forEach((t) => { t.sources = src }); if (typeof b.oddLabel === 'string') b.oddLabel = b.oddLabel.slice(0, 24) })
    fs.writeFileSync(file, JSON.stringify(s, null, 1) + '\n')
    return !(s.voice && JSON.stringify(s.voice.lines.map((l) => l.text)) === JSON.stringify(s.beats.map((b) => b.say)) && fs.existsSync(path.join(dir, s.audio)))
  }).map((f) => path.join(dir, f))
  const i = process.argv.indexOf('--jobs'), jobs = i > 0 ? +process.argv[i + 1] : 4; let done = 0
  // each with its own cache: the voice tool keeps its working files there
  await Promise.all(Array.from({ length: jobs }, async (_, j) => { const cache = `${os.homedir()}/.cache/winqpen/voice-${j}`; fs.mkdirSync(cache, { recursive: true })
    for (let f; (f = todo.shift());) { const code = await new Promise((ok) => { const c = spawn('node', [root + 'tools/voice.mjs', f], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WINQPEN_VOICE_CACHE: cache } }); c.on('close', ok) }); if (code) { bad++; console.log('no voice: ' + f) } else done++ } }))
  console.log(`${done} voiced`)
}
process.exit(bad ? 1 : 0)
