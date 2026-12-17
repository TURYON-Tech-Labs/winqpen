// node test/check.mjs (npm test): the renderer's promises, with no browser. Silent and exit 0 when they hold.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const here = new URL('..', import.meta.url).pathname
const ctx = vm.createContext({})
vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx)
const { WINQPen } = ctx
// ponytail: no font in Node; a Kalam letter is about half an em wide, close enough to see a word run off the page
const page = () => ({ w: 2048, h: 2048, px: 2, py: 2, row: 0, x: { font: '', measureText(s) { return { width: s.length * .5 * parseFloat(this.font.split(' ')[1]) } }, fillText() {} } })
const hello = JSON.parse(fs.readFileSync(here + 'gallery/hello.json', 'utf8'))
const run = (o) => WINQPen.compile(WINQPen.fromJSON(hello, 'hello'), { page: page(), ...o })
const hash = (r) => crypto.createHash('sha1').update(Buffer.from(r.strokes.buffer)).update(Buffer.from(r.texts.buffer)).update(JSON.stringify([r.tracks, r.hits, r.dur])).digest('hex')

// 1. seeded: the same script draws the same way every time
assert.equal(hash(run({ voice: hello.voice })), hash(run({ voice: hello.voice })), 'two compiles of one script differ')
// 2. voiced: each pen.say() starts its line, and the drawing ends with the voice
const r = run({ voice: hello.voice })
assert.ok(r.dur >= hello.voice.lines.at(-1).end, 'the drawing ends before its voice')
assert.ok(r.sn > 0 && r.tn > 0, 'nothing drawn')
// 3. a script and its voice must agree on the number of lines
assert.throws(() => run({ voice: { lines: hello.voice.lines.slice(0, 2) } }), /more pen.say than voiced lines/)
assert.throws(() => run({ voice: { lines: [...hello.voice.lines, { start: 13, end: 15 }] } }), /fewer pen.say than voiced lines/)
// 4. the strict form replays only the pen's ten commands
assert.throws(() => WINQPen.fromJSON({ v: 1, id: 'x', cmds: [['eval', '1']] }, 'x'), /not a strict story/)
// 5. a box is clickable by the words inside it, once they are drawn
const box = r.hits.find((h) => h.box && h.s === 'renderer')
assert.ok(box, 'the renderer box has no label')
assert.equal(WINQPen.hitAt(r, box.x + 5, box.y + 5, 1e3), box)
assert.equal(WINQPen.hitAt(r, box.x + 5, box.y + 5, 0), null, 'a box is clickable before it is drawn')
const label = r.hits.filter((h) => !h.box && h.s === 'renderer')
assert.ok(label.length && label.every((w) => box.t >= w.t), 'a box is clickable before its label is finished')
// 6. the pen tip is on the page while it draws and lifted after
assert.ok(WINQPen.tip(r, r.tracks[1].t0 + .01, 'always'), 'no pen tip while drawing')
// the calm pen (the default) shows on a stroke long enough to follow and stays off a short one; 'never' shows none
const long = r.tracks.find((k) => k.total >= 200 && k.t1 - k.t0 >= .3), short = r.tracks.find((k) => k.total < 40)
assert.ok(long && short, 'the hello story needs a long stroke and a short one')
assert.ok(WINQPen.tip(r, (long.t0 + long.t1) / 2), 'the calm pen is missing on a long stroke')
assert.equal(WINQPen.tip(r, (short.t0 + short.t1) / 2, 'jump'), null, 'the pen shows on a short stroke')
// between two strokes it shows on, the calm pen glides from the end of one to the start of the next; 'jump' is away
const calm = (k) => k.total >= 60 && k.t1 - k.t0 >= .2 && k.total <= 1800 * (k.t1 - k.t0), seen = r.tracks.filter(calm)
const g = seen.findIndex((k, i) => seen[i + 1] && seen[i + 1].t0 - k.t1 > .1 && seen[i + 1].t0 - k.t1 <= 1.2)
assert.ok(g >= 0, 'the hello story needs two long strokes with a short gap between')
const a = seen[g].pts.at(-1), z = seen[g + 1].pts[0], mid = WINQPen.tip(r, (seen[g].t1 + seen[g + 1].t0) / 2)
assert.ok(mid && Math.abs(mid[0] - (a[0] + z[0]) / 2) < 1 && mid[1] <= Math.max(a[1], z[1]), 'the calm pen does not glide between two strokes')
assert.equal(WINQPen.tip(r, (seen[g].t1 + seen[g + 1].t0) / 2, 'jump'), null)
assert.ok(WINQPen.tip(r, (short.t0 + short.t1) / 2, 'always'))
assert.equal(WINQPen.tip(r, (long.t0 + long.t1) / 2, 'never'), null)
assert.equal(WINQPen.tip(r, r.dur + 5), null)

// 7. every test story in gallery/index.json compiles with its voice, fits its sentences, and draws what it drew last
// time (test/hashes.json). A change to the pen that is meant to change the drawing: node test/check.mjs --update
const big = () => ({ ...page(), w: 4096, h: 4096 })
const index = JSON.parse(fs.readFileSync(here + 'gallery/index.json', 'utf8'))
const hashes = fs.existsSync(here + 'test/hashes.json') ? JSON.parse(fs.readFileSync(here + 'test/hashes.json', 'utf8')) : {}
const now = {}, moved = []
for (const { id } of index) {
  const s = JSON.parse(fs.readFileSync(here + `gallery/${id}.json`, 'utf8')), r = WINQPen.compile(WINQPen.fromJSON(s, id), { page: big(), voice: s.voice })
  assert.ok(r.dur >= s.voice.lines.at(-1).end, `${id}: the drawing ends before its voice`)
  assert.ok(r.hits.some((h) => h.box), `${id}: no clickable box`)
  for (const b of r.hits.filter((h) => h.box)) for (const w of r.hits.filter((h) => !h.box && h.x + h.w / 2 > b.x && h.x + h.w / 2 < b.x + b.w && h.y + h.h / 2 > b.y && h.y + h.h / 2 < b.y + b.h))
    assert.ok(b.t >= w.t, `${id}: box "${b.s}" is clickable before "${w.s}" is drawn`)
  assert.ok(r.tracks.every((k) => k.pts.every(([x, y]) => x > -50 && x < r.sheet.w + 50 && y > -50 && y < r.sheet.h + 50)), `${id}: the pen leaves its sheet (${r.sheet.w} x ${r.sheet.h})`)
  now[id] = hash(r); if (hashes[id] && hashes[id] !== now[id]) moved.push(id)
}
if (process.argv.includes('--update') || !fs.existsSync(here + 'test/hashes.json')) fs.writeFileSync(here + 'test/hashes.json', JSON.stringify(now, null, 1) + '\n')
else assert.deepEqual(moved, [], `these stories draw differently now: ${moved.join(', ')} (meant to? node test/check.mjs --update)`)

// 9. beats: laid out the same way every time, and refused when they cannot be drawn
const caches = JSON.parse(fs.readFileSync(here + 'gallery/why-caches-are-fast.json', 'utf8'))
assert.deepEqual(WINQPen.layout(caches), WINQPen.layout(caches), 'one beat story laid out twice differs')
assert.throws(() => WINQPen.layout({ beats: [{ say: 'x', form: 'pie' }] }), /form must be one of/)
assert.throws(() => WINQPen.layout({ beats: Array(5).fill({ say: 'x', form: 'zoom', whole: { parts: ['a'] } }) }), /does not fit one screen/)
assert.throws(() => WINQPen.layout({ beats: [{ say: 'x', form: 'fail', at: 'nowhere' }] }), /nothing drawn yet is called "nowhere"/)

// 10. `on`: a part lands on its words (finished as they are said, not seconds before), and words that are not in
// the sentence are refused
const said = 'First the small one, then after a long while the big one arrives at last.', word = 10 * said.indexOf('the big one') / said.length
const landed = (items) => {      // when the last thing drawn of the "big" item (its value) is finished
  const s = { v: 2, id: 't', beats: [{ say: said, form: 'quantity', items }] }
  return WINQPen.compile(WINQPen.fromJSON(s, 't'), { page: page(), voice: { lines: [{ start: 0, end: 10 }] } }).hits.find((h) => h.s === '9').t
}
assert.ok(landed([{ label: 'small', value: 1 }, { label: 'big', value: 9 }]) < word - 1, 'the test needs a part that is early without `on`')
const on = landed([{ label: 'small', value: 1 }, { label: 'big', value: 9, on: 'the big one' }])
assert.ok(on >= word && on <= word + .6, `a part with \`on\` lands ${(on - word).toFixed(2)} s from its words`)
assert.throws(() => WINQPen.layout({ beats: [{ say: said, form: 'quantity', items: [{ label: 'x', value: 1, on: 'not said' }] }] }), /on "not said" is not in what the beat says/)

// 11. the format: a story says the format it needs, and is refused with the reason when it cannot be drawn or is mistyped
assert.equal(WINQPen.FORMAT, 3)
assert.throws(() => WINQPen.fromJSON({ v: 4, id: 'x', cmds: [] }, 'x'), /needs format 4; this WINQPen .* draws up to format 3/)
assert.throws(() => WINQPen.fromJSON({ v: 2, id: 'x', cmds: [['say'], ['view', 0, 0, 1340, 806]] }, 'x'), /"view" needs format 3/)
assert.throws(() => WINQPen.fromJSON({ id: 'x', cmds: [] }, 'x'), /does not say its format/)
assert.throws(() => WINQPen.fromJSON({ v: 1, id: 'x', beats: [{ say: 'a', form: 'note', text: 'a' }] }, 'x'), /beats, which need format 2/)
assert.throws(() => WINQPen.fromJSON({ v: 1, id: 'x', cmds: [['say'], ['at', .5]] }, 'x'), /"at" needs format 2/)
assert.ok(WINQPen.fromJSON({ v: 2, id: 'x', cmds: [['say'], ['at', .5]] }, 'x'))
assert.throws(() => WINQPen.layout({ beats: [{ say: 'a', form: 'quantity', itmes: [] }] }), /beat 1 \(quantity\): the field "itmes" is not one it reads/)
assert.throws(() => WINQPen.layout({ beats: [{ say: 'a', form: 'flow', steps: [{ lable: 'x' }, 'y'] }] }), /a thing has the field "lable"/)
// a beat story that carries cmds is frozen: the cmds play, whatever the beats would lay out to now
const frozen = WINQPen.compile(WINQPen.fromJSON({ v: 2, id: 'x', beats: caches.beats, cmds: [['say'], ['text', 100, 100, 'frozen']] }, 'x'), { page: page() })
assert.equal(frozen.hits.map((h) => h.s).join(), 'frozen', 'a frozen beat story was laid out again')
// package.json carries the same version as the library
assert.equal(JSON.parse(fs.readFileSync(here + 'package.json', 'utf8')).version, WINQPen.VERSION, 'package.json and WINQPen.VERSION disagree')

// 12. boards and the camera (format 3): a story too long for one screen goes on to a fresh board, the camera follows,
// and as the last line ends it pulls back to the whole sheet. A story with no view never moves.
{
const flowBeat = (n) => ({ say: 'Step ' + n + ' follows the one before it in order.', form: 'flow', h: 300, steps: ['a' + n, 'b' + n] })
const tall = { v: 3, id: 'long', beats: [1, 2, 3, 4, 5].map(flowBeat) }, longVoice = { lines: tall.beats.map((b, i) => ({ start: i * 5, end: i * 5 + 4.5, text: b.say })) }
assert.throws(() => WINQPen.layout({ v: 2, beats: tall.beats }), /does not fit one screen.*or say "v": 3/)
const L = WINQPen.compile(WINQPen.fromJSON(tall, 'long'), { page: big(), voice: longVoice })
assert.equal(L.views.length, 3, 'five tall beats: two turns to a new board, and the landing')
assert.equal(L.sheet.w + 'x' + L.sheet.h, '2680x1612', 'three boards make a sheet two across and two down')
assert.equal(WINQPen.camera(L, 0).s, 1); assert.equal(WINQPen.camera(L, 0).x, 0)
const mid = WINQPen.camera(L, L.views[0].t + L.views[0].d + .01)
assert.equal(Math.round(mid.x) + ',' + Math.round(mid.y) + ',' + mid.s, '-1340,0,1', 'after the first turn the screen frames the second board')
const end = WINQPen.camera(L, L.dur)
assert.equal(end.s, .5, 'the story lands on the whole sheet'); assert.ok(L.views[2].t + L.views[2].d <= longVoice.lines[4].end + .5, 'the landing ends with the last line')
const onB2 = L.hits.find((h) => h.s === 'a3'), at = (x, y, t) => { const p = WINQPen.toSheet(L, x, y, t); return WINQPen.hitAt(L, p[0], p[1], t) }
assert.ok(onB2 && onB2.x > 1340, 'the third beat is drawn on the second board')
assert.equal(at((onB2.x + 5) * .5, (onB2.y + 5) * .5, L.dur).s, 'a3', 'a click is mapped back through the camera')
assert.equal(WINQPen.camera(r, 5), WINQPen.camera(r, 0), 'a story with no view has a camera that moves')
}

// Continuing a grown scene changes neither existing ink nor the next free region.
{
  const [open, reply, hit] = JSON.parse(fs.readFileSync(here + 'test/features.json')).beats.slice(-4)
  const draw = (...beats) => WINQPen.layout({ v: 3, beats })
  const initial = draw(open), full = draw(open, reply, hit)
  assert.deepEqual(full.slice(0, initial.length), initial)
  assert.equal(full.filter(c => c[0] === 'say').length, 3)
  assert.equal(full.filter(c => c[0] === 'at').length, 2)
  const after = { form: 'note', text: 'next' }
  assert.deepEqual(draw(open, reply, hit, after).at(-1), draw(open, after).at(-1))
  const [mark] = draw(open, { form: 'scene', continue: [{ at: 'store', sym: 'image' }] }).slice(initial.length + 1)
  assert.equal(mark[0], 'line')
  assert.ok(Math.abs((mark[1][0][0] + mark[1][1][0]) / 2 - 670) < .1, 'mark is centred on the grown chip')
  const action = a => ({ form: 'scene', continue: [a] })
  // Auto spacing measures each letter and reserves a return lane before any reply exists.
  const labels = (...beats) => draw(...beats).filter(c => c[0] === 'text')
  const [phone, cache, server, ask, back] = labels(open, reply)
  assert.ok(phone[4].size > 46 && phone[4].size === cache[4].size && cache[4].size === server[4].size)
  assert.ok(ask[4].size < phone[4].size && back[4].size === ask[4].size)
  const narrow = { form: 'scene', spacing: 'auto', things: [{ sym: 'phone', label: 'iii' }, { sym: 'server', label: 'WWW' }] }
  const [thin, wide] = labels(narrow)
  assert.ok(Math.abs(thin[1] + 3 * .260 * thin[4].size / 2 - 360) < .1)
  assert.ok(Math.abs(wide[1] + 3 * .785 * wide[4].size / 2 - 980) < .1)
  const classic = { ...open }
  delete classic.spacing
  assert.equal(labels(classic)[0][4].size, 46.2)
  assert.deepEqual(draw(classic, reply).slice(0, draw(classic).length), draw(classic))
  assert.throws(() => draw({ ...open, spacing: true }), /expected "auto"/)
  assert.throws(() => draw(open, { ...reply, spacing: 'auto' }), /opening scene/)
  assert.throws(() => draw({ ...open, links: [open.links[0], open.links[0]] }), /neighbouring pair/)
  assert.throws(() => draw({ ...open, links: [{ from: 'handset', to: 'origin' }] }), /neighbouring pair/)
  assert.throws(() => draw({ ...open, things: ['box'] }), /known symbols/)
  assert.throws(() => draw({ ...open, things: [open.things[0], open.things[0]] }), /distinct names/)
  assert.throws(() => draw({ ...open, things: [{ label: 'W'.repeat(120), sym: 'chip' }] }), /shorten labels/)
  assert.throws(() => draw({ ...open, links: {} }), /list of links/)
  const views = draw(open, reply, hit, after).filter(c => c[0] === 'view')
  assert.equal(views.length, 3)
  assert.ok(views[0][3] < views[1][3] && views[1][3] < 1340)
  assert.equal(JSON.stringify(views[2]), '["view",0,0,1340,806]')
  assert.throws(() => WINQPen.layout({ v: 2, beats: [{ ...open, board: false }, reply] }), /focus needs format 3/)
  assert.throws(() => draw(open, action({ focus: ['store', 'origin', 'handset'] })), /two symbol names/)
  assert.throws(() => draw(open, action({ from: 'store', to: 'handset', label: 'too long to fit the gap between symbols' })), /shorter link label/)
  const reset = draw(open, action({ focus: ['store'] }), action({ focus: [] }), after)
  assert.equal(reset.filter(c => c[0] === 'view').length, 2, 'a manual reset needs no automatic return')
  assert.throws(() => draw(reply), /preceding scene/)
  assert.throws(() => draw(open, after, reply), /preceding scene/)
  assert.throws(() => draw(open, { ...reply, board: true }), /opening scene/)
  assert.throws(() => draw(open, action({ from: 'origin', to: 'handset' })), /neighbours/)
  assert.throws(() => draw(open, action({ at: 'unknown', sym: 'image' })), /one scene symbol/)
  assert.throws(() => draw(open, action({ at: 'store', sym: 'missing' })), /unknown mark/)
  assert.throws(() => draw(open, reply, action({ at: 'store', sym: 'image' })), /already marked/)
  assert.throws(() => draw(open, hit, hit), /lane already used/)
  assert.throws(() => draw(open, action({ at: 'store', sym: 'image', colour: 'red' })), /unexpected field/)
  assert.throws(() => draw(open, { form: 'scene', continue: [] }), /needs a list/)
}

// 12b. what 0.15 added (test/features.json uses all of it; the Rust port lays it out the same): it lays out clean,
// `base` shows a small difference, and a beat's heading opens the beat's card
{
const F = JSON.parse(fs.readFileSync(here + 'test/features.json', 'utf8')), cmds = WINQPen.layout(F)
assert.equal(WINQPen.lint(F).length, 0, 'test/features.json has lint findings')
const bars = cmds.filter((c) => c[0] === 'line' && c[2].w > 10 && c[1].length === 2 && c[1][0][1] === c[1][1][1]).slice(0, 2).map((c) => c[1][1][0] - c[1][0][0])
assert.ok(bars[0] > bars[1] * 1.2, `quantity.base: 633 against 630 should differ visibly (${bars})`)
assert.equal(WINQPen.thing(F, 'jailbreaks tested').about, F.beats[3].about, "a beat's label does not open the beat's card")
assert.throws(() => WINQPen.layout({ beats: [{ say: 'a', form: 'quantity', base: 700, items: [{ label: 'x', value: 630 }, { label: 'y', value: 633 }] }] }), /base \(700\) must be below/)
}

// 13. things that know: a click on a drawn word or box finds its thing in the beats, and what is attached to it
{
const web = JSON.parse(fs.readFileSync(here + 'gallery/how-a-web-page-loads.json', 'utf8'))
const W2 = WINQPen.compile(WINQPen.fromJSON(web, web.id), { page: big(), voice: web.voice })
const dnsHit = W2.hits.find((h) => h.box && h.s === 'DNS'), dns = WINQPen.thing(web, dnsHit.s)
assert.ok(dns.about && dns.sources.length, 'the DNS box does not carry what it means')
assert.equal(dns.more, 'how-dns-finds-a-website'); assert.ok(index.some((x) => x.id === dns.more), '`more` points at a story that is not in the gallery')
assert.deepEqual(WINQPen.thing(web, '  dns '), dns, 'the lookup minds case or spacing')
assert.equal(JSON.stringify(WINQPen.thing(web, 'SYN-ACK')), JSON.stringify({ id: 'SYN-ACK', label: 'SYN-ACK', about: null, more: null, sources: [], is: null }), 'a plain word is a thing that knows nothing')
assert.equal(WINQPen.thing(web, 'nothing drawn'), null)
assert.equal(W2.hits.map((h) => h.s).join(), WINQPen.compile(WINQPen.fromJSON(JSON.parse(JSON.stringify(web, (k, v) => (['about', 'more', 'sources'].includes(k) ? undefined : v))), web.id), { page: big(), voice: web.voice }).hits.map((h) => h.s).join(), 'what a thing knows changes what is drawn')
assert.throws(() => WINQPen.layout({ beats: [{ say: 'a', form: 'flow', steps: [{ label: 'x', sources: 'one' }, 'y'] }] }), /"sources" must be a list/)
assert.throws(() => WINQPen.layout({ beats: [{ say: 'a', form: 'flow', steps: [{ label: 'x', about: 3 }, 'y'] }] }), /"about" must be a sentence/)
}

// 14. a story that grows: an answer is laid out on a fresh board, goes there and comes back, links the thing it answers,
// and is frozen, so a saved session draws the same way; one clock runs through the story and its answers
{
const web = JSON.parse(fs.readFileSync(here + 'gallery/how-a-web-page-loads.json', 'utf8'))
const M = WINQPen.compile(WINQPen.fromJSON(web, web.id), { page: big(), voice: web.voice })
const st = { id: 'a1', beats: [{ say: 'It is a phone book for the internet.', form: 'flow', steps: ['name', { label: 'DNS', hot: true }, 'number'] }, { say: 'Answers are kept for later.', form: 'note', text: 'cached' }],
  voice: { lines: [{ start: 0, end: 3, text: 'It is a phone book for the internet.' }, { start: 3.3, end: 5, text: 'Answers are kept for later.' }] } }
const ask = { at: 14, to: 'DNS', q: 'what is it?', slot: 3, story: st }, A = WINQPen.answer(web, M, ask)
assert.equal(JSON.stringify(A), JSON.stringify(WINQPen.answer(web, M, ask)), 'one answer laid out twice differs')
assert.deepEqual([...A.cmds[1]], ['view', 1340, 806, 1340, 806], 'the answer does not go to its board first')
const back = A.cmds.findLast((c) => c[0] === 'view'), was = WINQPen.camera(M, 14)
assert.equal(back[1] + ',' + back[2] + ',' + back[3], `${Math.round(-was.x / was.s * 10) / 10 || 0},${Math.round(-was.y / was.s * 10) / 10 || 0},${Math.round(1340 / was.s * 10) / 10}`, 'the answer does not come back to where the story was')
const arrow = A.cmds.at(-1), dnsBox = M.hits.find((h) => h.box && h.s === 'DNS')
assert.ok(arrow[0] === 'arrow' && Math.abs(arrow[1][0] - (dnsBox.x + dnsBox.w / 2)) <= dnsBox.w / 2 + 12, 'no arrow from the thing to its answer')
const R = WINQPen.compile(WINQPen.fromJSON(A), { page: big(), voice: A.voice })
assert.ok(R.hits.every((h) => h.x >= 1340 && h.y >= 806), 'the answer is drawn outside its board')
assert.equal(hash(R), hash(WINQPen.compile(WINQPen.fromJSON(JSON.parse(JSON.stringify(A))), { page: big(), voice: A.voice })), 'a saved answer draws differently')
assert.throws(() => WINQPen.answer(web, M, { ...ask, story: { id: 'x', beats: Array(5).fill({ say: 'x', form: 'zoom', whole: { parts: ['a'] } }) } }), /does not fit one board/)
assert.throws(() => WINQPen.answer(web, M, { ...ask, slot: 0 }), /free board/)
// the clock: the main story holds still while an answer plays, and runs on after it
const T = WINQPen.timeline(60, [{ at: 20, dur: 10 }, { at: 5, dur: 4 }])
assert.equal(T.total, 74)
const w = (g) => { const x = T.where(g); return [x.i, +x.m.toFixed(2), +x.local.toFixed(2)].join() }
assert.deepEqual([3, 6, 10, 25, 33, 35, 80].map(w), ['0,3,3', '2,5,1', '0,6,6', '1,20,1', '1,20,9', '0,21,21', '0,60,60'])
assert.equal(WINQPen.timeline(30, []).total, 30)
}

// 15. a thing learns (an agent's answer): what it knows is attached without changing what is drawn
{
const web = JSON.parse(fs.readFileSync(here + 'gallery/how-a-web-page-loads.json', 'utf8')), drawn = (s) => hash(WINQPen.compile(WINQPen.fromJSON(s, s.id), { page: big(), voice: s.voice }))
const L = WINQPen.attach(web, 'syn-ack', { about: 'The server agrees, and asks back.', sources: ['https://www.rfc-editor.org/rfc/rfc9293'] })
assert.equal(WINQPen.thing(L, 'SYN-ACK').about, 'The server agrees, and asks back.')
assert.equal(WINQPen.thing(web, 'SYN-ACK').about, null, 'attach changed the story it was given')
assert.equal(drawn(L), drawn(web), 'a thing that learned draws differently')
assert.throws(() => WINQPen.attach(web, 'nothing drawn', { about: 'x' }), /nothing in the story is called/)
assert.throws(() => WINQPen.attach(web, 'DNS', { colour: 'red' }), /does not take "colour"/)
assert.throws(() => WINQPen.attach(web, 'DNS', { sources: 'one' }), /"sources" must be a list/)
}

// 16. the things a story names (what is asked about ahead), and the lint: every gallery story is free of errors
{
const dns = JSON.parse(fs.readFileSync(here + 'gallery/how-dns-finds-a-website.json', 'utf8'))
assert.equal(WINQPen.things(dns).map((t) => t.label).join('|'), 'your laptop|resolver|root|.com servers|name server|example.com|IP address|cached|full walk', 'things(): the things, without captions or headings')
for (const { id } of index) {
  const errors = WINQPen.lint(JSON.parse(fs.readFileSync(here + `gallery/${id}.json`, 'utf8'))).filter((x) => x.level === 'error')
  assert.equal(JSON.stringify(errors.map((x) => x.where + ': ' + x.says)), '[]', `${id} does not pass the lint`)
}
const says = (s) => WINQPen.lint(s).map((x) => x.level + ' ' + x.says).join('\n')
assert.match(says({ ...dns, kickr: 'x' }), /warn "kickr" is not a field/)
assert.match(says({ ...dns, voice: { lines: dns.voice.lines.slice(1) } }), /error 4 voiced lines for 5 beats/)
assert.match(says({ ...dns, asks: [{ at: 3, to: 'root', slot: 1, story: { id: 'a', beats: [] } }] }), /error story: the answer, frozen/)
assert.match(says({ v: 2, id: 'x', beats: [{ say: 'a', form: 'flow', steps: [{ id: 'a', label: 'DNS', about: 'x' }, { id: 'b', label: 'DNS' }] }] }), /two things are called "DNS"/)
}

// 17. the tree (0.11): an answer sits one column right of what it answers, a row of its own in the order asked;
// links run only in the gutters; answers are laid out on their own board; `is` points back to a thing already drawn
{
const J = (v) => JSON.stringify(v)
const asks = [{ to: 'a', story: { id: 'x1' } }, { to: 'b', story: { id: 'x2' } }, { to: 'c', parent: 'x1', story: { id: 'x3' } }, { to: 'd', slot: 3, story: { id: 'old' } }]
const T = WINQPen.tree({ w: 1340, h: 806 }, asks), G = 260
assert.equal(J(T), J([{ x: 1340 + G, y: 0, depth: 1 }, { x: 1340 + G, y: 2 * (806 + 120), depth: 1 }, { x: 1340 + G + 1340 + G, y: 806 + 120, depth: 2 }, null]), 'the tree places answers by parent, then in order')
assert.equal(J(WINQPen.tree({ w: 1340, h: 806 }, asks, [300, 400, 200]).map((q) => q && q.y)), J([0, 300 + 120 + 200 + 120, 300 + 120, null]), 'a short answer takes a short row')
assert.equal(J(WINQPen.tree({ w: 1340, h: 806 }, asks.slice(0, 2))), J(WINQPen.tree({ w: 1340, h: 806 }, asks.slice(0, 2))), 'the tree is not the same twice')
const L = WINQPen.link({ x: 100, y: 200, w: 120, h: 60 }, 1340, { x: 1600, y: 0 }, 1, 0), line = L.find((c) => c[0] === 'line')[1]
assert.ok(line.every(([x], i) => i === 0 ? x >= 1340 : x >= 1340 && x <= 1600), 'a link leaves the drawing: it runs only in the gutter')
assert.equal(L.filter((c) => c[0] === 'text').map((c) => c[3]).join(), '1,1', 'a link has the same number on the thing and on the answer')
const web = JSON.parse(fs.readFileSync(here + 'gallery/how-a-web-page-loads.json', 'utf8')), M = WINQPen.compile(WINQPen.fromJSON(web, web.id), { page: big(), voice: web.voice })
const st = { id: 'a1', beats: [{ say: 'It is a phone book for the internet.', form: 'flow', steps: ['name', { label: 'DNS', hot: true, is: 'DNS' }, 'number'] }] }
const A = WINQPen.answer(web, M, { at: 14, to: 'DNS', q: 'what is it?', story: st })
assert.ok(!A.cmds.some((c) => c[0] === 'view' || c[0] === 'arrow' && c[3] && c[3].bow === 40), 'a 0.11 answer bakes in no camera and no link: the player places it')
const R = WINQPen.compile(WINQPen.fromJSON(A), { page: big() })
assert.ok(R.hits.every((h) => h.x < 1340 && h.y < 806), 'a 0.11 answer is laid out on its own board')
assert.equal(WINQPen.thing(A, 'DNS').is, 'DNS')
const plain = { v: 2, id: 'p', beats: [{ say: 'a b c d e f', form: 'flow', steps: ['one', 'two'] }] }, seen = { v: 2, id: 'p', beats: [{ say: 'a b c d e f', form: 'flow', steps: ['one', { label: 'two', is: 'two' }] }] }
const inks = (s) => { const r = WINQPen.compile(WINQPen.fromJSON(s, 'p'), { page: page() }); return Array.from({ length: r.tn / 6 }, (_, i) => r.texts[i * 48 + 7]) }
assert.deepEqual([inks(plain)[1], inks(seen)[1]], [WINQPen.INKS.ink, WINQPen.INKS.dim], 'a thing that is drawn elsewhere (is) is not drawn quieter')
assert.throws(() => WINQPen.layout({ beats: [{ say: 'a', form: 'flow', steps: [{ label: 'x', is: 3 }, 'y'] }] }), /"is" names a thing/)
assert.match(WINQPen.lint({ ...web, asks: [{ at: 1, to: 'DNS', parent: 'nobody', story: { id: 'z', cmds: [] } }] }).map((x) => x.says).join(), /parent "nobody" is not an answer asked before it/)
}

// 14. objects (R1): a thing is drawn as itself, from data; a story may bring its own; a name nobody knows is a box
{
const one = (sym, extra) => ({ v: 2, id: 'o', ...extra, beats: [{ say: 'a b c d e f', form: 'scene', things: [{ label: 'it', sym }, 'other'] }] })
const draw = (s) => WINQPen.layout(s).filter((c) => c[0] === 'line' || c[0] === 'curve')
assert.equal(new Set(WINQPen.SYMBOLS).size, WINQPen.SYMBOLS.length, 'two objects share a name')
for (const k of WINQPen.SYMBOLS) assert.ok(draw(one(k)).length > draw(one('nothing-by-this-name')).length, `"${k}" draws nothing more than a box`)
assert.deepEqual(draw(one('agnt')), draw(one(undefined)), 'a name nobody knows is not drawn as a box')
assert.match(WINQPen.lint(one('agnt')).map((x) => x.says).join(), /no object is called "agnt"/)
assert.equal(WINQPen.lint(one('agent')).length, 0)
const gpu = { d: 'M6 30 H94 V76 H6 Z', o: [[30, 53, 13]] }
assert.notDeepEqual(draw(one('gpu', { objects: { gpu } })), draw(one('gpu')), "a story's own object is not drawn")
assert.notDeepEqual(draw(one('chip', { objects: { chip: gpu } })), draw(one('chip')), "a story's own object does not win over the library's")
assert.equal(WINQPen.lint(one('gpu', { objects: { gpu } })).length, 0)
assert.match(WINQPen.lint(one('gpu', { objects: { gpu: { d: 'M0 0 A 5 5 0 0 1 10 10' } } })).map((x) => x.says).join(), /"A" is not a path command/)
assert.throws(() => WINQPen.layout(one('gpu', { objects: { gpu: { d: 'L 4 4' } } })), /"L" before M/)
assert.throws(() => WINQPen.layout(one('gpu', { objects: { gpu: { fill: 'red' } } })), /"fill" is not one of/)
assert.equal(draw(one('constructor')).length, draw(one(undefined)).length, 'a name from Object.prototype is an object')
// relative commands and a cubic land where the absolute ones do
assert.deepEqual(draw(one('x', { objects: { x: { d: 'm10 10 l20 0 v20 h-20 z c0 10 20 10 20 0' } } })), draw(one('x', { objects: { x: { d: 'M10 10 L30 10 V30 H10 Z C10 20 30 20 30 10' } } })))
// the library is outside the core: winqpen.js alone knows only the symbols drawn by code, and draws an object's name as
// a box; addObjects checks a whole table before it adds any of it
const bare = vm.createContext({}); vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), bare)
assert.equal(bare.WINQPen.SYMBOLS.length, 12, 'winqpen.js carries objects of its own')
assert.deepEqual(Array.from(bare.WINQPen.layout(one('agent'))), Array.from(bare.WINQPen.layout(one('agnt'))), 'without objects.js an object is not a box')
assert.throws(() => bare.WINQPen.addObjects({ ok: { d: 'M0 0 L9 9' }, bad: { d: 'L 4 4' } }), /"L" before M/)
assert.equal(bare.WINQPen.SYMBOLS.length, 12, 'a refused table was added in part')
assert.throws(() => bare.WINQPen.addObjects({ db: { d: 'M0 0 L9 9' } }), /a symbol drawn by code/)
}

// 8a. the pen draws its own architecture (the player's a key): gallery/winqpen-architecture.json says which version it
// describes, so every bump makes someone read it against the code again. It names the forms, so those are held too.
{
  const arch = JSON.parse(fs.readFileSync(here + 'gallery/winqpen-architecture.json', 'utf8'))
  assert.equal(arch.from, 'winqpen.js ' + WINQPen.VERSION, `gallery/winqpen-architecture.json describes ${arch.from}: read it against winqpen.js ${WINQPen.VERSION}, change what no longer holds (node tools/play.mjs voices it again), then set its "from"`)
  assert.equal(String(arch.beats.find((b) => b.form === 'multiples').labels), String(WINQPen.FORMS), 'gallery/winqpen-architecture.json does not name the forms winqpen.js has')
}
// 8. versioned: winqpen.js is exactly what its version's tag (v<VERSION>) holds, so a host that pins
// a version gets what was tested. Changed it? Bump WINQPen.VERSION and add it to docs/CHANGELOG.md; tag it when it is released.
const tag = 'v' + WINQPen.VERSION, git = (...a) => execFileSync('git', ['-C', here, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
assert.match(fs.readFileSync(here + 'docs/CHANGELOG.md', 'utf8'), new RegExp(`^## ${WINQPen.VERSION.replace(/\./g, '\\.')} `, 'm'), `docs/CHANGELOG.md has no entry for ${WINQPen.VERSION}`)
let tagged = true; try { git('rev-parse', '--verify', '--quiet', tag + '^{commit}') } catch { tagged = false }
if (tagged) for (const f of ['winqpen.js'].filter((f) => { try { git('cat-file', '-e', `${tag}:${f}`); return true } catch { return false } }))
  assert.equal(git('show', `${tag}:${f}`), fs.readFileSync(here + f, 'utf8'), `${f} differs from ${tag}: bump WINQPen.VERSION in winqpen.js and add it to docs/CHANGELOG.md`)

// the pages' own scripts parse: player.html and the TV's tv.js run in every browser and on the TV, where one stray
// comment stops the player from loading at all (2026-12-01)
for (const f of ['player.html', 'playground.html', 'targets/phone/remote.html', 'targets/tizen/tv.js']) {
  const src = fs.readFileSync(here + f, 'utf8')
  for (const js of f.endsWith('.js') ? [src] : [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]))
    assert.doesNotThrow(() => new vm.Script(js), `${f}: its script does not parse`)
}

// a stranger's story may name its things after JavaScript's built-in keys: nothing breaks (0.13.5)
{
  const hostile = { v: 2, id: 'hostile', beats: [{ say: 'one two three', form: 'flow', steps: [{ id: '__proto__', label: 'proto' }, { id: 'constructor', label: 'ctor' }] }, { say: 'it breaks here', form: 'fail', at: 'constructor', label: 'boom' }] }
  assert.doesNotThrow(() => WINQPen.layout(hostile), 'a thing named __proto__ or constructor breaks the layout')
  assert.doesNotThrow(() => WINQPen.tree({ w: 1340, h: 806 }, [{ parent: 'constructor', story: {} }, { parent: '__proto__', story: {} }], [100, 100]), 'an answer whose parent is named constructor breaks the tree')
}

// the QR code the server prints for the phone (tools/qr.mjs): when it was written the encoder was checked module for
// module against segno (versions 1 to 9, every mask) and read back by OpenCV's decoder; these two hold it there
{
  const { qr } = await import('../tools/qr.mjs')
  const print = (t) => crypto.createHash('sha1').update(qr(t).map((r) => r.map((d) => (d ? 1 : 0)).join('')).join('\n')).digest('hex').slice(0, 16)
  assert.equal(print('hi'), 'ccc7a8bc2be478d7', 'tools/qr.mjs: the code for "hi" changed')
  assert.equal(print('http://192.168.0.10:8000/remote.html?t=' + 'x'.repeat(32)), 'd471839189306e7e', 'tools/qr.mjs: the code for a remote link changed')
}

// a story still being written (tools/live.mjs) is played as it grows: a screen that drew the first beats must find
// them where they were when more follow. So the first k beats of every gallery story are laid out as the whole story
// lays them out, but for the closing commands (the camera's pull back to the whole sheet)
for (const id of index.map((x) => x.id)) {
  const s = JSON.parse(fs.readFileSync(here + `gallery/${id}.json`, 'utf8')); if (!s.beats || s.cmds) continue
  const head = { v: s.v, id: s.id, kicker: s.kicker, title: s.title, objects: s.objects, land: s.land }, whole = Array.from(WINQPen.layout(Object.assign({}, head, { beats: s.beats })))
  for (let k = 1; k < s.beats.length; k++) {
    const part = Array.from(WINQPen.layout(Object.assign({}, head, { beats: s.beats.slice(0, k) })))
    let same = 0; while (same < part.length && JSON.stringify(part[same]) === JSON.stringify(whole[same])) same++
    assert.ok(part.length - same <= 2, `${id}: its first ${k} beats are drawn differently once more beats follow (command ${same + 1}), so a live story would jump`)
  }
}

// the skill's security promises (test/security.mjs): what it may make an agent install or run
await import('./security.mjs')

// the Qwen-SVG export (tools/qsvg.mjs): every stroke becomes one path and every word one text, timed as they were drawn
{
  const { toSvg } = await import('../tools/qsvg.mjs')
  // with a voice, the file carries it and the player that keeps the drawing on its clock; without one, neither
  const voiced = toSvg(WINQPen, hello, null, { data: 'AA==', type: 'audio/mp4' })
  assert.ok(voiced.includes('<metadata id="voice"') && voiced.includes('decodeAudioData'), 'tools/qsvg.mjs: the voice or its player is missing')
  assert.ok(!toSvg(WINQPen, hello, null).includes('<script'), 'tools/qsvg.mjs: a silent SVG carries a player')
  const svg = toSvg(WINQPen, hello, null), words = hello.cmds.filter((c) => c[0] === 'text').length
  assert.equal((svg.match(/<path /g) || []).length - 2, r.tracks.length - words, 'tools/qsvg.mjs: a stroke is missing from the SVG')
  assert.equal((svg.match(/<text /g) || []).length, words + hello.voice.lines.length, 'tools/qsvg.mjs: a word or a subtitle is missing')
  assert.ok(svg.includes(`data-duration="${+r.dur.toFixed(3)}s"`), 'tools/qsvg.mjs: the SVG does not last as long as the story')
}
