// node tools/serve.mjs [port]: serve this folder for the bench and the player, the way Safari needs it as much as Chrome:
// the right type for every file (python's http.server calls an .m4a "audio/mp4a-latm", which Safari will not play),
// no caching (a page always gets the library as it is now, not one from before your last change), and byte ranges
// (Safari reads media in ranges). Local only: it listens on 127.0.0.1 and serves nothing outside this folder.
// It takes one kind of write: POST /ask, a question from the player about a drawn thing, filed as made/asks/<qid>.json
// for an agent to answer (ASK.md). The answer is a file the player then reads like any other.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)), port = +(process.argv[2] || 8000)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf', '.m4a': 'audio/mp4', '.png': 'image/png', '.css': 'text/css; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' }

const ASKS = path.join(here, 'made', 'asks'), json = (r, code, o) => { r.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); r.end(JSON.stringify(o)) }
function ask(q, r) {
  let body = ''
  q.on('data', (c) => { body += c; if (body.length > 16384) q.destroy() })
  q.on('end', () => {
    let a; try { a = JSON.parse(body) } catch { return json(r, 400, { error: 'not JSON' }) }
    const text = (v, n) => typeof v === 'string' && v.trim() && v.length <= n
    if (!text(a.story, 300) || !/^[\w./-]+\.json$/.test(a.story) || a.story.includes('..')) return json(r, 400, { error: 'story: the path of a story file in this folder' })
    if (!text(a.to, 200)) return json(r, 400, { error: 'to: the name of the thing asked about' })
    if (!text(a.q, 500)) return json(r, 400, { error: 'q: the question, 500 characters at most' })
    if (!(a.at >= 0 && a.at < 36000)) return json(r, 400, { error: 'at: seconds into the story' })
    const qid = 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
    fs.mkdirSync(ASKS, { recursive: true })
    fs.writeFileSync(path.join(ASKS, qid + '.json'), JSON.stringify({ qid, story: a.story, to: a.to.trim(), q: a.q.trim(), at: +a.at, part: typeof a.part === 'string' ? a.part : null, asked: new Date().toISOString() }, null, 1) + '\n')
    json(r, 200, { qid, answer: `made/asks/${qid}.answer.json` })
  })
}

http.createServer((q, r) => {
  if (q.method === 'POST') return q.url === '/ask' ? ask(q, r) : json(r, 405, { error: 'the only write is POST /ask' })
  const rel = decodeURIComponent(q.url.split(/[?#]/)[0]), f = path.join(here, rel === '/' ? '/index.html' : rel)
  if (/^\/made\/asks\/q-[\w-]+\.answer\.json$/.test(rel) && !fs.existsSync(f)) { r.writeHead(204, { 'Cache-Control': 'no-store' }); return r.end() }      // not answered yet: the player asks again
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
