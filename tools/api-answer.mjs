// node tools/api-answer.mjs [--once] [--model <m>]: answers the player's questions (ASK.md) by calling a model over an
// OpenAI-compatible chat API directly, with no agent in between. The same loop as the skill's section 6: wait for a
// question (tools/asks.mjs wait), ask the model for the answer as JSON, publish it (tools/asks.mjs answer, or
// tools/live.mjs beat by beat for a new story), and when a beat is refused, send the reason back and try again.
// Prints how long the model and the publishing took, so the two can be compared.
//   The API: Cerebras by default (CEREBRAS_API_KEY, model gpt-oss-120b). Any other OpenAI-compatible API:
//   WINQPEN_API_BASE (e.g. https://api.openai.com/v1), WINQPEN_API_KEY and --model.
//   --once     answer one question and stop
//   --ahead    also answer the background questions (kind explain, nobody waiting): off by default, because the queue
//              can hold many, and each sends that story's sentences to the API
// The library still never calls a model (VISION.md): this is a tool beside it, like the skill.
import fs from 'node:fs'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('..', import.meta.url)), tmp = fs.mkdtempSync(os.tmpdir() + '/winqpen-api-')
const args = process.argv.slice(2), opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null }
const base = process.env.WINQPEN_API_BASE || 'https://api.cerebras.ai/v1', key = process.env.WINQPEN_API_KEY || process.env.CEREBRAS_API_KEY
const model = opt('--model') || process.env.WINQPEN_API_MODEL || 'gpt-oss-120b', TRIES = 3
if (!key) { console.error('set CEREBRAS_API_KEY (or WINQPEN_API_KEY with WINQPEN_API_BASE for another OpenAI-compatible API)'); process.exit(1) }

// what the model is taught: the format, how a story is planned and how a question is answered (the skill's own words),
// and one gallery story as the example
const skill = fs.readFileSync(here + 'skills/winqpen/SKILL.md', 'utf8')
const part = (from, to) => skill.slice(skill.indexOf(from), to ? skill.indexOf(to) : undefined)
const SYSTEM = [
  'You write WINQPen stories: hand-drawn diagrams that draw themselves in time with a voice. You reply with JSON only.',
  '# The format\n' + fs.readFileSync(here + 'docs/FORMAT.md', 'utf8'),
  '# How to plan a story\n' + part('## 2. Plan the story', '## 3.'),
  '# How to answer a question\n' + part('Questions come in three kinds'),
  '# An example story\n' + fs.readFileSync(here + 'gallery/https-keeps-a-secret.json', 'utf8'),
].join('\n\n')

const WANT = {
  story: 'Reply with { "id": "<kebab-case>", "title": "<short title>", "kicker": "how it works · <topic>", "v": 3, "beats": [...] }: 4 to 8 beats, a "board": true on each beat that starts a stage, and an "about" on every thing worth a card.',
  question: 'Reply with { "about": "...", "sources": [...], "beats": [...] }: two or three beats on one board when a picture helps (always for "draw how X works").',
  explain: 'Reply with { "about": "...", "sources": [...] }, and "beats" (two or three, one board) only when the thing is a mechanism worth a picture.',
}

async function ask(messages) {
  const t0 = Date.now()
  const r = await fetch(base + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, messages, response_format: { type: 'json_object' }, temperature: 0.4 }) })
  if (!r.ok) throw new Error(`${base} said ${r.status}: ${(await r.text()).slice(0, 300)}`)
  const d = await r.json(), s = (Date.now() - t0) / 1000, u = d.usage || {}
  console.log(`  model: ${s.toFixed(1)} s, ${u.completion_tokens || '?'} tokens out${u.completion_tokens ? ` (${Math.round(u.completion_tokens / s)}/s)` : ''}`)
  return d.choices[0].message.content
}
const node = (...a) => spawnSync('node', a, { cwd: here, encoding: 'utf8' })
const save = (name, o) => { const f = `${tmp}/${name}.json`; fs.writeFileSync(f, JSON.stringify(o)); return f }

// one question: ask, publish, and on a refusal tell the model why and ask again
async function answer(q) {
  const kind = q.kind || 'question', messages = [{ role: 'system', content: SYSTEM }, { role: 'user', content: JSON.stringify(q, null, 1) + '\n\n' + WANT[kind] }]
  let done = 0, sid = null      // a new story: its beats already published, and its id (kept once one is out)
  for (let t = 1; t <= TRIES; t++) {
    let a; const text = await ask(messages)
    try { a = JSON.parse(text) } catch (e) { messages.push({ role: 'assistant', content: text }, { role: 'user', content: 'That is not JSON: ' + e.message }); continue }
    if (sid) a.id = sid
    const t0 = Date.now(), out = kind === 'story' ? story(q, a, done) : node('tools/asks.mjs', 'answer', q.qid, save(q.qid, a))
    if (kind === 'story') { done = out.done; if (done) sid = out.id }
    process.stdout.write(out.stdout || ''); console.log(`  published in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
    if (out.status === 0) return true
    console.error('  refused: ' + out.stderr.trim())
    messages.push({ role: 'assistant', content: text }, { role: 'user', content: `Refused, fix it and reply with the whole JSON again${done ? ` (beats 1 to ${done} are already published and stay: reply with the same id and only the beats after them)` : ''}:\n${out.stderr}` })
  }
  console.error(`  ${q.qid}: no answer after ${TRIES} tries`); return false
}

// a new story, beat by beat (tools/live.mjs): the screen plays beat 1 while the rest are voiced
function story(q, a, done) {
  const id = String(a.id || '').replace(/[^\w-]/g, '') || q.qid.replace(/^n-/, 'story-'), beats = a.beats || []
  if (!beats.length) return { status: 1, stderr: 'no beats', stdout: '', done, id }
  const extra = done ? [] : ['--for', q.qid, '--title', a.title || q.topic, '--kicker', a.kicker || 'how it works · ' + q.topic, '--v', String(a.v || 3)]
  let out = node('tools/live.mjs', 'beat', id, save(id + '-1', beats.slice(0, 1)), ...extra)
  if (out.status === 0 && beats.length > 1) { const rest = node('tools/live.mjs', 'beat', id, save(id + '-rest', beats.slice(1))); out = { status: rest.status, stdout: out.stdout + rest.stdout, stderr: rest.stderr } }
  const published = (out.stdout.match(/^beat \d+: published/gm) || []).length + done
  if (out.status === 0) { const end = node('tools/live.mjs', 'done', id); out.stdout += end.stdout; out.status = end.status; out.stderr += end.stderr }
  return Object.assign(out, { done: published, id })
}

for (;;) {
  const w = node('tools/asks.mjs', 'wait')
  if (w.status !== 0) { console.error(w.stderr); process.exit(1) }
  const q = JSON.parse(w.stdout)
  if (q.kind === 'explain' && !args.includes('--ahead')) { await new Promise((ok) => setTimeout(ok, 1000)); continue }      // viewers' questions come first in wait, so one will show up here
  console.log(`${q.qid} (${q.kind}): ${q.topic || `"${q.to}": ${q.q}`}`)
  try { await answer(q) } catch (e) { console.error('  ' + e.message) }
  if (args.includes('--once')) break
}
