// node tools/asks.mjs <wait | list | answer>: the agent's side of asking (ASK.md). The player files a viewer's question
// about a drawn thing (made/asks/q-*.json) and, in the background, one for each thing of an open story that knows
// nothing yet (made/asks/w-*.json); an agent answers them here, and the player draws the answers.
//   wait [--timeout <s>]   waits for the next question with no answer (a viewer's first, then the background ones,
//                          shallowest first), prints it with what the story says, and exits (2 when the time runs out)
//          --story made/<id>.json   only viewers' questions about that story (the background ones are left)
//          --new       only requests for a new story (the phone, a Show HN map's "Draw it for me")
//   list                   the questions with no answer yet
//   answer <qid> --story made/<id>.json   answers a request for a new story (n-*, the phone's "New story") with the
//                          story written for it (skill sections 1-4, played once with tools/play.mjs so it has its voice)
//   answer <qid> <file>    publishes the answer in <file>: { "about", "more", "sources", "beats" } (any of them). Beats
//                          are laid out (one board, refused with the reason when they do not fit) and voiced (Kokoro;
//                          --no-voice skips it, --openai is billed), then the answer appears as made/asks/<qid>.answer.json
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const here = new URL('..', import.meta.url).pathname, asks = here + 'made/asks/', answers = here + 'made/answers/', store = here + 'made/knows/'
// how deep the background goes on its own: a thing of the story (1), a thing of an answer about it (2). A viewer can
// always ask deeper; only the asking ahead stops here.
const DEEPEST = 2
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync(here + 'objects.js', 'utf8'), ctx); const { WINQPen } = ctx
const [cmd, ...rest] = process.argv.slice(2), flag = (f) => rest.includes(f), opt = (f) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : null }
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const rank = (a) => (a.kind === 'explain' ? 1 : 0)
const open = () => (fs.existsSync(asks) ? fs.readdirSync(asks) : []).filter((f) => /^[qwn]-[\w-]+\.json$/.test(f) && !f.endsWith('.answer.json') && !fs.existsSync(asks + f.replace(/\.json$/, '.answer.json'))).map((f) => read(asks + f))
  .filter((a) => !a.story || fs.existsSync(here + a.story))      // a story renamed or removed since: its questions can never be shown
  .sort((a, b) => rank(a) - rank(b) || (a.depth || 0) - (b.depth || 0) || (a.asked < b.asked ? -1 : 1))
const write = (f, o) => { const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o, null, 1) + '\n'); fs.renameSync(tmp, f) }      // whole, or not at all: the player may read it at any moment

// a question, and what the agent needs to answer it: the story's sentences, and what the thing already knows
function brief(a) {
  if (a.kind === 'story') return { qid: a.qid, kind: 'story', topic: a.topic, open: open().length,
    then: `a viewer wants a new story about "${a.topic}": write it as /winqpen <concept> does (made/<id>.json, then node tools/play.mjs made/<id>.json --no-open until it is right), and run: node tools/asks.mjs answer ${a.qid} --story made/<id>.json` }
  const s = fs.existsSync(here + a.story) ? read(here + a.story) : null, beats = s && s.beats || []
  const named = (b) => JSON.stringify(b).toLowerCase().includes(JSON.stringify(a.to.toLowerCase()).slice(1, -1))
  return { qid: a.qid, kind: a.kind || 'question', depth: a.depth || null, q: a.q, to: a.to, at: a.at, story: a.story, kicker: s && s.kicker, knows: s ? WINQPen.thing(s, a.to) : null,
    says: beats.map((b, i) => (named(b) ? '→ ' : '  ') + (i + 1) + '. ' + b.say), part: a.part, open: open().length,
    then: a.kind === 'explain'
      ? `asked ahead, nobody is waiting: write { "about", "sources" } and, when a picture would teach it, two or three "beats"; run: node tools/asks.mjs answer ${a.qid} <file>`
      : `a viewer is waiting: write { "about", "sources", "beats" } and run: node tools/asks.mjs answer ${a.qid} <file>` }
}

if (cmd === 'list') { open().forEach((a) => console.log(a.kind === 'story' ? `${a.qid}  new story: ${a.topic}` : `${a.qid}  ${a.story}  "${a.to}": ${a.q}`)); process.exit(0) }
// an agent that is waiting says so (made/asks/listening.json, every second), so the player can tell a viewer whether
// anyone will answer
const listening = () => { fs.mkdirSync(asks, { recursive: true }); write(asks + 'listening.json', { at: new Date().toISOString(), pid: process.pid }) }
if (cmd === 'wait') {
  const until = opt('--timeout') ? Date.now() + +opt('--timeout') * 1000 : Infinity, loop = !opt('--timeout') || +opt('--timeout') >= 60      // a quick look (a short timeout) is not listening
  for (;;) {
    if (loop) listening()
    const only = opt('--story'), a = open().filter((x) => !flag('--new') || x.kind === 'story').filter((x) => !only || x.kind !== 'explain' && (x.story === only || x.root === only))[0]
    if (a) { console.log(JSON.stringify(brief(a), null, 1)); process.exit(0) }
    if (Date.now() > until) { console.error('no question'); process.exit(2) }
    await new Promise((ok) => setTimeout(ok, 1000))
  }
}
if (cmd === 'answer' && opt('--story')) {      // a new story: the answer is the story's file, ready to play
  const qid = rest[0], f = opt('--story')
  if (!/^n-[\w-]+$/.test(qid || '') || !fs.existsSync(asks + qid + '.json')) { console.error(`no request for a story ${qid} in made/asks/`); process.exit(1) }
  if (!/^made\/[\w-]+\.json$/.test(f) || !fs.existsSync(here + f)) { console.error('--story: a story file in made/, as made/<id>.json'); process.exit(1) }
  const st = read(here + f)
  try { WINQPen.layout(st) } catch (e) { console.error(`${f} cannot be drawn: ${e.message}`); process.exit(1) }
  if (!st.voice) console.error(`note: ${f} has no voice, so it plays silently (node tools/play.mjs ${f} --no-open voices it)`)
  listening(); write(asks + qid + '.answer.json', { qid, topic: read(asks + qid + '.json').topic, story: f })
  console.log(`answered ${qid}: ${f}`); process.exit(0)
}
if (cmd === 'answer') {
  const [qid, file] = rest.filter((x) => !x.startsWith('--'))
  if (!/^[qw]-[\w-]+$/.test(qid || '') || !fs.existsSync(asks + qid + '.json')) { console.error(`no question ${qid} in made/asks/`); process.exit(1) }
  if (!file || !fs.existsSync(file)) { console.error('node tools/asks.mjs answer <qid> <answer.json>'); process.exit(1) }
  listening()      // answering counts as listening
  const a = read(asks + qid + '.json'), ans = read(file), out = { qid, to: a.to, q: a.q }
  const bad = Object.keys(ans).find((k) => ['about', 'more', 'sources', 'beats'].indexOf(k) < 0)
  if (bad) { console.error(`an answer takes about, more, sources and beats, not "${bad}"`); process.exit(1) }
  const knows = { about: ans.about, more: ans.more, sources: ans.sources }
  // what is attached is checked as a thing would check it (the thing itself is the player's to find)
  try { WINQPen.attach({ beats: [{ steps: [a.to] }] }, a.to, knows) } catch (e) { console.error(e.message); process.exit(1) }
  Object.keys(knows).forEach((k) => { if (knows[k] !== undefined) out[k] = knows[k] })
  if (ans.beats) {
    // a thing the story already draws is pointed back to (`is`), not drawn again as if new: drawn quieter, and its
    // card is the one it already has
    const rootPath = a.root || a.story, base = fs.existsSync(here + rootPath) ? read(here + rootPath) : null, drawn = {}
    if (base) WINQPen.things(base).forEach((t) => { drawn[t.label.toLowerCase()] = t.id })
    let marked = 0
    const SKIP = ['say', 'on', 'sources', 'text', 'labels', 'via', 'links', 'cross', 'label', 'oddLabel', 'op', 'top', 'bottom', 'unit', 'show', 'when']
    const mark = (v) => {
      if (!Array.isArray(v)) { if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (SKIP.indexOf(k) < 0) mark(v[k]) }); return }
      v.forEach((x, i) => {
        const label = typeof x === 'string' ? x : x && !(x.items || x.steps || x.parts) && x.label, id = label != null && drawn[String(label).trim().toLowerCase()]
        if (id && (typeof x === 'string' || !x.is)) { v[i] = Object.assign(typeof x === 'string' ? { label: x } : x, { is: id }); marked++ } else mark(x)
      })
    }
    ans.beats.forEach((b) => mark(b))
    if (marked) console.log(`${marked} things of the answer are already drawn in the story: pointed back to them (is)`)
    const st = { v: 2, id: qid, beats: ans.beats }
    try { WINQPen.layout(st) } catch (e) { console.error('the answer cannot be drawn: ' + e.message.replace('does not fit one screen', 'does not fit one board')); process.exit(1) }
    const lint = WINQPen.lint(st).filter((x) => x.where !== 'voice')
    lint.forEach((x) => console.error(`${x.level}: ${x.where}: ${x.says}`))
    if (lint.some((x) => x.level === 'error')) process.exit(1)
    fs.mkdirSync(answers, { recursive: true }); fs.writeFileSync(answers + qid + '.json', JSON.stringify(st, null, 1) + '\n')
    if (!flag('--no-voice')) execFileSync('node', [here + 'tools/voice.mjs', answers + qid + '.json'].concat(flag('--openai') ? ['--openai'] : []), { stdio: 'inherit' })
    const v = read(answers + qid + '.json')
    out.story = { id: qid, beats: v.beats, voice: v.voice }
    if (v.audio) out.story.audio = 'made/answers/' + v.audio      // from the served folder's root
  }
  if (!out.about && !out.more && !out.sources && !out.story) { console.error('the answer is empty'); process.exit(1) }
  write(asks + qid + '.answer.json', out)
  // what the thing knows, kept with its story (made/knows/<story id>.json), so the next viewer has it at once; the
  // answer's beats are its deeper picture
  const told = fs.existsSync(here + a.story) ? read(here + a.story) : null, sid = told && told.id
  if (sid && /^[\w.-]+$/.test(sid)) {
    fs.mkdirSync(store, { recursive: true })
    const t = WINQPen.thing(told, a.to), key = t ? t.id : a.to      // one key a thing: its id (its label when it has none), however it was asked
    const kf = store + sid + '.json', kept = fs.existsSync(kf) ? read(kf) : { story: a.story, things: {} }, k = kept.things[key] || {}
    ;['about', 'more', 'sources'].forEach((f) => { if (out[f]) k[f] = out[f] })
    if (out.story) k.deeper = Object.assign(a.kind === 'explain' ? {} : { q: a.q }, out.story)      // asked ahead: nobody asked, so no question heads it
    k.by = qid; k.at = new Date().toISOString(); kept.things[key] = k; write(kf, kept)
  }
  // asked ahead, and drawn: its own things are asked about too, one level deeper, until DEEPEST
  if (out.story && (a.depth || 1) < DEEPEST) {
    const sub = 'made/answers/' + qid + '.json', d = (a.depth || 1) + 1; let n = 0
    // only what the answer's author marked as worth a card (a thing with an `id`), and nothing already asked anywhere
    // under the same first story (the story above, or a sibling answer)
    const root = a.root || a.story, asked = fs.readdirSync(asks).filter((f) => /^w-[\w-]+\.json$/.test(f) && !f.endsWith('.answer.json')).map((f) => read(asks + f)).filter((w) => (w.root || w.story) === root || w.story === root)
    const above = (told ? WINQPen.things(told).map((t) => t.label.toLowerCase()) : []).concat(asked.map((w) => String(w.label || w.to).toLowerCase()))
    WINQPen.things(read(here + sub)).forEach((t) => {
      if (t.about || t.id === t.label || above.indexOf(t.label.toLowerCase()) >= 0) return
      above.push(t.label.toLowerCase())
      const w = 'w-' + crypto.createHash('sha1').update(sub + '\n' + t.id.trim().toLowerCase()).digest('hex').slice(0, 12)      // named as serve.mjs names it
      if (!fs.existsSync(asks + w + '.json')) { write(asks + w + '.json', { qid: w, kind: 'explain', story: sub, root, to: t.id, label: t.label, q: `What is "${t.label}" here?`, depth: d, asked: new Date().toISOString() }); n++ }
    })
    if (n) console.log(`asked ahead about ${n} things of the answer (depth ${d})`)
  }
  console.log(`answered ${qid}: ${['about', 'more', 'sources'].filter((k) => out[k]).join(', ')}${out.story ? (out.about ? ', ' : '') + out.story.beats.length + ' beats' + (out.story.audio ? ', voiced' : '') : ''}`)
  process.exit(0)
}
console.error('node tools/asks.mjs <wait [--timeout s] | list | answer <qid> <file> [--no-voice] [--openai] | answer <n-qid> --story made/<id>.json>'); process.exit(1)
