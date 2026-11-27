// node check.mjs: the renderer's promises, with no browser. Silent and exit 0 when they hold.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const here = new URL('.', import.meta.url).pathname
const ctx = vm.createContext({})
vm.runInContext(fs.readFileSync(here + 'renderer.js', 'utf8'), ctx)
const { WINQPen } = ctx
const page = () => ({ w: 2048, h: 2048, px: 2, py: 2, row: 0, x: { font: '', measureText: (s) => ({ width: s.length * 17 }), fillText() {} } })
const hello = JSON.parse(fs.readFileSync(here + 'stories/hello.json', 'utf8'))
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
// 4. the strict form replays only the nine commands
assert.throws(() => WINQPen.fromJSON({ v: 1, id: 'x', cmds: [['eval', '1']] }, 'x'), /not a strict story/)
// 5. a box is clickable by the words inside it, once they are drawn
const box = r.hits.find((h) => h.box && h.s === 'renderer')
assert.ok(box, 'the renderer box has no label')
assert.equal(WINQPen.hitAt(r, box.x + 5, box.y + 5, 1e3), box)
assert.equal(WINQPen.hitAt(r, box.x + 5, box.y + 5, 0), null, 'a box is clickable before it is drawn')
// 6. the pen tip is on the page while it draws and lifted after
assert.ok(WINQPen.tip(r, r.tracks[1].t0 + .01), 'no pen tip while drawing')
assert.equal(WINQPen.tip(r, r.dur + 5), null)
