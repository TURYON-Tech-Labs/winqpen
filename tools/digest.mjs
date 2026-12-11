// node tools/digest.mjs <items.json> [--out made/<id>.json]: a news digest as a story. One beat per item, each its own
// picture; an opening beat that counts the items by theme; boards headed by their theme, two items a board.
// items.json: { id, kicker?, title?, intro?, objects?, items: [{ title, url, thread?, theme, kind?, key?, say, about?, picture }] }
//   kind ("breach", "release", "claim") + key (the name that anchors it: a person, product, company): the beat's tag
//   picture: a beat without `say` (form and its fields). Its main thing (the first `hot` one, or else the first one)
//   carries the item's card: `about` (the item's, or its title) and `sources` (the thread first, then the page), so a
//   click on it opens the discussion. Then: node tools/play.mjs <id> --boards, to voice it and look at every board.
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2), arg = args.find((a) => !a.startsWith('--'))
if (!arg) { console.error('node tools/digest.mjs <items.json> [--out made/<id>.json]'); process.exit(1) }
const here = new URL('..', import.meta.url).pathname, src = JSON.parse(fs.readFileSync(arg, 'utf8'))
const fail = (why) => { console.error(`${arg}: ${why}`); process.exit(1) }
if (!/^[a-z0-9][\w.-]*$/i.test(src.id || '')) fail('id: letters, digits, dots and dashes (it names the story file)')
if (!Array.isArray(src.items) || !src.items.length) fail('items: [...] is empty')
src.items.forEach((it, i) => {
  const at = `item ${i + 1}`
  if (!it || typeof it.say !== 'string' || !it.say.trim()) fail(`${at}: say, the one sentence spoken for it`)
  if (!it.theme || !it.title) fail(`${at}: theme and title`)
  if (!it.picture || !it.picture.form) fail(`${at}: picture, a beat without "say" ({ form, ... })`)
  if ('say' in it.picture) fail(`${at}: the picture's words go in the item's "say"`)
})

// themes in the order they first come; items grouped under them, in their own order
const themes = [...new Set(src.items.map((it) => it.theme))], items = themes.flatMap((t) => src.items.filter((it) => it.theme === t))
const count = (t) => src.items.filter((it) => it.theme === t).length, biggest = themes.reduce((a, t) => (count(t) > count(a) ? t : a))
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], say = (n) => words[n] || String(n)
const intro = { say: src.intro || `${say(items.length).replace(/^./, (c) => c.toUpperCase())} stories today, in ${say(themes.length)} themes; the biggest is ${biggest}, with ${say(count(biggest))}.`,
  form: 'quantity', label: 'stories by theme', h: Math.min(600, 60 * themes.length + 80), grow: true,
  items: themes.map((t) => ({ label: t, value: count(t), show: String(count(t)), ...(t === biggest ? { hot: true } : {}) })) }

// the thing that carries the card: the first hot thing in the picture, else the first thing
const LISTS = ['thing', 'steps', 'items', 'events', 'nodes', 'things', 'layers', 'parts', 'regions']
function main(pic) {
  const found = []
  ;(function walk(v, owner, key) {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, v, i)); return }
    if (typeof v === 'string' && owner && Array.isArray(owner)) { found.push({ owner, key, hot: false }); return }
    if (!v || typeof v !== 'object') return
    if (owner && v.label !== undefined && !v.items && !v.steps && !v.parts) found.push({ owner, key, hot: !!v.hot })
    LISTS.concat('before', 'after', 'left', 'right', 'whole', 'inside').forEach((k) => { if (v[k] !== undefined) walk(v[k], v, k) })
  })(pic, null, null)
  const f = found.find((x) => x.hot) || found[0]
  if (!f) return null
  if (typeof f.owner[f.key] === 'string') f.owner[f.key] = { label: f.owner[f.key] }
  return f.owner[f.key]
}

const beats = [intro]
let board = null, onBoard = 0
items.forEach((it, i) => {
  const b = { say: it.say, ...JSON.parse(JSON.stringify(it.picture)) }
  const t = main(b), sources = [it.thread, it.url].filter(Boolean)
  if (t) { if (!t.about) t.about = it.about || it.title; if (!t.sources) t.sources = sources }
  else Object.assign(b, { about: it.about || it.title, sources })      // nothing to hang it on: the beat carries it
  const hero = b.form === 'hero'      // one thing drawn large takes a board of its own
  if (it.theme !== board || onBoard === 2 || hero) { b.board = true; if (!it.key) b.heading = it.theme; board = it.theme; onBoard = 0 }
  b.count = `${i + 1} / ${items.length}`
  if (it.key) b.tag = [it.theme, it.kind, it.key].filter(Boolean).join(' / ')      // the story's own name over its picture
  if (b.h === undefined && b.grow === undefined) { b.h = hero ? 600 : 300; b.grow = true }
  onBoard += hero ? 2 : 1; beats.push(b)
})
intro.board = true
const story = { v: 3, id: src.id, kicker: src.kicker || 'news digest', ...(src.title ? { title: src.title } : {}), ...(src.objects ? { objects: src.objects } : {}),
  sources: [...new Set(items.flatMap((it) => [it.thread, it.url].filter(Boolean)))], beats }

// laid out here, so a mistake is caught before it is voiced
const vm = await import('node:vm'), ctx = vm.createContext({})
vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx)
try { ctx.WINQPen.layout(story) } catch (e) { fail(`cannot draw it: ${e.message}`) }
ctx.WINQPen.lint(story).forEach((x) => console.log(`${x.level}: ${x.where}: ${x.says}`))
const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : here + `made/${src.id}.json`
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(story, null, 1) + '\n')
console.log(`${path.relative(process.cwd(), out)}: ${beats.length} beats, ${themes.length} themes\nnext: node tools/play.mjs ${path.relative(here, out)} --boards`)
