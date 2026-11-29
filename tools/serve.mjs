// node tools/serve.mjs [port]: serve this folder for the bench and the player, the way Safari needs it as much as Chrome:
// the right type for every file (python's http.server calls an .m4a "audio/mp4a-latm", which Safari will not play),
// no caching (a page always gets the library as it is now, not one from before your last change), and byte ranges
// (Safari reads media in ranges). Local only: it listens on 127.0.0.1 and serves nothing outside this folder.
// It takes three writes, all into made/ and all small (ASK.md): POST /ask, a viewer's question about a drawn thing
// (made/asks/q-*.json); POST /want, the things of an open story that know nothing yet, for an agent to explain in the
// background (made/asks/w-*.json, one per story and thing, never twice); POST /log, what the viewer did, appended to
// made/logs/<day>.jsonl. Answers and what things know are files the player reads like any other.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import crypto from 'node:crypto'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)), port = +(process.argv[2] || 8000)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf', '.m4a': 'audio/mp4', '.png': 'image/png', '.css': 'text/css; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' }

const ASKS = path.join(here, 'made', 'asks'), json = (r, code, o) => { r.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); r.end(JSON.stringify(o)) }
const text = (v, n) => typeof v === 'string' && v.trim() && v.length <= n
const storyPath = (v) => text(v, 300) && /^[\w./-]+\.json$/.test(v) && !v.includes('..') && fs.existsSync(path.join(here, v))
function body(q, r, max, then) {
  let b = ''
  q.on('data', (c) => { b += c; if (b.length > max) { json(r, 413, { error: 'too large' }); q.destroy() } })
  q.on('end', () => { let a; try { a = JSON.parse(b) } catch { return json(r, 400, { error: 'not JSON' }) } then(a) })
}
// the things of a story that know nothing yet: one background question each, named by the story and the thing, so
// asking twice (another visit, another tab) files nothing new
function want(q, r) {
  body(q, r, 32768, (a) => {
    if (!storyPath(a.story)) return json(r, 400, { error: 'story: the path of a story file in this folder' })
    if (!Array.isArray(a.things) || a.things.length > 80) return json(r, 400, { error: 'things: a list of names, 80 at most' })
    const depth = Math.max(1, Math.min(9, +a.depth || 1)); let filed = 0
    fs.mkdirSync(ASKS, { recursive: true })
    a.things.filter((t) => text(t, 200)).forEach((to) => {
      const qid = 'w-' + crypto.createHash('sha1').update(a.story + '\n' + to.trim().toLowerCase()).digest('hex').slice(0, 12), f = path.join(ASKS, qid + '.json')
      if (fs.existsSync(f)) return
      fs.writeFileSync(f, JSON.stringify({ qid, kind: 'explain', story: a.story, to: to.trim(), q: `What is "${to.trim()}" here?`, depth, asked: new Date().toISOString() }, null, 1) + '\n'); filed++
    })
    json(r, 200, { filed })
  })
}
// what the viewer did: one line a event, for tools/report.mjs
function log(q, r) {
  body(q, r, 65536, (a) => {
    if (!Array.isArray(a.events) || a.events.length > 500) return json(r, 400, { error: 'events: a list' })
    const dir = path.join(here, 'made', 'logs'); fs.mkdirSync(dir, { recursive: true })
    fs.appendFileSync(path.join(dir, new Date().toISOString().slice(0, 10) + '.jsonl'), a.events.filter((e) => e && typeof e === 'object' && text(e.e, 40)).map((e) => JSON.stringify(e) + '\n').join(''))
    json(r, 200, { ok: true })
  })
}
function ask(q, r) {
  body(q, r, 16384, (a) => {
    if (!storyPath(a.story)) return json(r, 400, { error: 'story: the path of a story file in this folder' })
    if (!text(a.to, 200)) return json(r, 400, { error: 'to: the name of the thing asked about' })
    if (!text(a.q, 500)) return json(r, 400, { error: 'q: the question, 500 characters at most' })
    if (!(a.at >= 0 && a.at < 36000)) return json(r, 400, { error: 'at: seconds into the story' })
    const qid = 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
    fs.mkdirSync(ASKS, { recursive: true })
    fs.writeFileSync(path.join(ASKS, qid + '.json'), JSON.stringify({ qid, story: a.story, to: a.to.trim(), q: a.q.trim(), at: +a.at, part: typeof a.part === 'string' ? a.part : null, asked: new Date().toISOString() }, null, 1) + '\n')
    json(r, 200, { qid, answer: `made/asks/${qid}.answer.json` })
  })
}
const POSTS = { '/ask': ask, '/want': want, '/log': log }
// what a player can do here (ASK.md section 6): asking works (this server), and whether an agent is listening (it
// marked made/asks/listening.json within the last two minutes), with how many questions wait
function status(q, r) {
  let listening = false, open = { questions: 0, background: 0 }
  try { listening = Date.now() - Date.parse(JSON.parse(fs.readFileSync(path.join(ASKS, 'listening.json'), 'utf8')).at) < 120e3 } catch {}
  try { fs.readdirSync(ASKS).filter((f) => /^[qw]-[\w-]+\.json$/.test(f) && !f.endsWith('.answer.json') && !fs.existsSync(path.join(ASKS, f.replace(/\.json$/, '.answer.json')))).forEach((f) => { open[f[0] === 'q' ? 'questions' : 'background']++ }) } catch {}
  json(r, 200, { asking: true, listening, open })
}

http.createServer((q, r) => {
  if (q.method === 'GET' && q.url.split('?')[0] === '/status') return status(q, r)
  if (q.method === 'POST') return POSTS[q.url] ? POSTS[q.url](q, r) : json(r, 405, { error: 'the writes are POST /ask, /want and /log' })
  const rel = decodeURIComponent(q.url.split(/[?#]/)[0]), f = path.join(here, rel === '/' ? '/index.html' : rel)
  if (/^\/made\/(asks\/[qw]-[\w-]+\.answer|asks\/listening|knows\/[\w.-]+)\.json$/.test(rel) && !fs.existsSync(f)) { r.writeHead(204, { 'Cache-Control': 'no-store' }); return r.end() }      // not answered yet: the player asks again
  if (!f.startsWith(here + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { 'Content-Type': 'text/plain' }); return r.end('not found') }
  const size = fs.statSync(f).size, head = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' }
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '')
  if (m) {
    const a = m[1] ? +m[1] : size - +m[2], b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1
    if (a > b || a < 0 || a >= size) { r.writeHead(416, { 'Content-Range': `bytes */${size}` }); return r.end() }
    r.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(r)
  }
  r.writeHead(200, { ...head, 'Content-Length': size }); fs.createReadStream(f).pipe(r)
}).listen(port, '127.0.0.1', () => console.log(`WINQPen: http://localhost:${port}/  (the gallery) · /player.html?s=<id> · /test/bench.html`))
