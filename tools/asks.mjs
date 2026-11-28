// node tools/asks.mjs <wait | list | answer>: the agent's side of asking (ASK.md). The player files a question about a
// drawn thing as made/asks/<qid>.json (through tools/serve.mjs); an agent answers it here, and the player draws it.
//   wait [--timeout <s>]   waits for the oldest question with no answer, prints it with what the story says, and exits
//                          (exit 2 when the time runs out; no timeout waits for ever)
//   list                   the questions with no answer yet
//   answer <qid> <file>    publishes the answer in <file>: { "about", "more", "sources", "beats" } (any of them). Beats
//                          are laid out (one board, refused with the reason when they do not fit) and voiced (Kokoro;
//                          --no-voice skips it, --openai is billed), then the answer appears as made/asks/<qid>.answer.json
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { execFileSync } from 'node:child_process'

const here = new URL('..', import.meta.url).pathname, asks = here + 'made/asks/', answers = here + 'made/answers/'
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(here + 'winqpen.js', 'utf8'), ctx); const { WINQPen } = ctx
const [cmd, ...rest] = process.argv.slice(2), flag = (f) => rest.includes(f), opt = (f) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : null }
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const open = () => (fs.existsSync(asks) ? fs.readdirSync(asks) : []).filter((f) => /^q-[\w-]+\.json$/.test(f) && !f.endsWith('.answer.json') && !fs.existsSync(asks + f.replace(/\.json$/, '.answer.json'))).map((f) => read(asks + f)).sort((a, b) => (a.asked < b.asked ? -1 : 1))
const write = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1) + '\n'); fs.renameSync(f + '.tmp', f) }      // whole, or not at all: the player may read it at any moment

// a question, and what the agent needs to answer it: the story's sentences, and what the thing already knows
function brief(a) {
  const s = fs.existsSync(here + a.story) ? read(here + a.story) : null, beats = s && s.beats || []
  const named = (b) => JSON.stringify(b).toLowerCase().includes(JSON.stringify(a.to.toLowerCase()).slice(1, -1))
  return { qid: a.qid, q: a.q, to: a.to, at: a.at, story: a.story, kicker: s && s.kicker, knows: s ? WINQPen.thing(s, a.to) : null,
    says: beats.map((b, i) => (named(b) ? '→ ' : '  ') + (i + 1) + '. ' + b.say), part: a.part,
    then: `write the answer as JSON ({ "about", "sources", "beats" }) and run: node tools/asks.mjs answer ${a.qid} <file>` }
}

if (cmd === 'list') { open().forEach((a) => console.log(`${a.qid}  ${a.story}  "${a.to}": ${a.q}`)); process.exit(0) }
if (cmd === 'wait') {
  const until = opt('--timeout') ? Date.now() + +opt('--timeout') * 1000 : Infinity
  for (;;) {
    const a = open()[0]
    if (a) { console.log(JSON.stringify(brief(a), null, 1)); process.exit(0) }
    if (Date.now() > until) { console.error('no question'); process.exit(2) }
    await new Promise((ok) => setTimeout(ok, 1000))
  }
}
if (cmd === 'answer') {
  const [qid, file] = rest.filter((x) => !x.startsWith('--'))
  if (!/^q-[\w-]+$/.test(qid || '') || !fs.existsSync(asks + qid + '.json')) { console.error(`no question ${qid} in made/asks/`); process.exit(1) }
  if (!file || !fs.existsSync(file)) { console.error('node tools/asks.mjs answer <qid> <answer.json>'); process.exit(1) }
  const a = read(asks + qid + '.json'), ans = read(file), out = { qid, to: a.to, q: a.q }
  const bad = Object.keys(ans).find((k) => ['about', 'more', 'sources', 'beats'].indexOf(k) < 0)
  if (bad) { console.error(`an answer takes about, more, sources and beats, not "${bad}"`); process.exit(1) }
  const knows = { about: ans.about, more: ans.more, sources: ans.sources }
  // what is attached is checked as a thing would check it (the thing itself is the player's to find)
  try { WINQPen.attach({ beats: [{ steps: [a.to] }] }, a.to, knows) } catch (e) { console.error(e.message); process.exit(1) }
  Object.keys(knows).forEach((k) => { if (knows[k] !== undefined) out[k] = knows[k] })
  if (ans.beats) {
    const st = { v: 2, id: qid, beats: ans.beats }
    try { WINQPen.layout(st) } catch (e) { console.error('the answer cannot be drawn: ' + e.message.replace('does not fit one screen', 'does not fit one board')); process.exit(1) }
    fs.mkdirSync(answers, { recursive: true }); fs.writeFileSync(answers + qid + '.json', JSON.stringify(st, null, 1) + '\n')
    if (!flag('--no-voice')) execFileSync('node', [here + 'tools/voice.mjs', answers + qid + '.json'].concat(flag('--openai') ? ['--openai'] : []), { stdio: 'inherit' })
    const v = read(answers + qid + '.json')
    out.story = { id: qid, beats: v.beats, voice: v.voice }
    if (v.audio) out.story.audio = 'made/answers/' + v.audio      // from the served folder's root
  }
  if (!out.about && !out.more && !out.sources && !out.story) { console.error('the answer is empty'); process.exit(1) }
  write(asks + qid + '.answer.json', out)
  console.log(`answered ${qid}: ${['about', 'more', 'sources'].filter((k) => out[k]).join(', ')}${out.story ? (out.about ? ', ' : '') + out.story.beats.length + ' beats' + (out.story.audio ? ', voiced' : '') : ''}`)
  process.exit(0)
}
console.error('node tools/asks.mjs <wait [--timeout s] | list | answer <qid> <file> [--no-voice] [--openai]>'); process.exit(1)
