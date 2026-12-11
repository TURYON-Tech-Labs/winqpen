// node tools/serve.mjs [port]: serve this folder for the bench and the player, the way Safari needs it as much as Chrome:
// the right type for every file (python's http.server calls an .m4a "audio/mp4a-latm", which Safari will not play),
// no caching (a page always gets the library as it is now, not one from before your last change), and byte ranges
// (Safari reads media in ranges). Local only: it listens on 127.0.0.1 and serves nothing outside this folder (with
// --lan, see below, it also takes a TV and a phone on this network, each with a token).
// It takes three writes, all into made/ and all small (ASK.md): POST /ask, a viewer's question about a drawn thing
// (made/asks/q-*.json); POST /want, the things of an open story that know nothing yet, for an agent to explain in the
// background (made/asks/w-*.json, one per story and thing, never twice); POST /log, what the viewer did, appended to
// made/logs/<day>.jsonl. Answers and what things know are files the player reads like any other.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import crypto from 'node:crypto'
import os from 'node:os'
import { terminal } from './qr.mjs'

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname)), port = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 8000)
// --lan: also take requests from this network (a TV, a phone), each with the token from made/lan-token (made once, kept
// out of git with the rest of made/). From the network only what a player and the phone remote need is served:
// stories, answers, what things know, the asking calls and the TV's channel. Without --lan, nothing changes.
const LAN = process.argv.includes('--lan'), TOKEN_FILE = path.join(here, 'made', 'lan-token')
const TOKEN = LAN ? (fs.existsSync(TOKEN_FILE) ? fs.readFileSync(TOKEN_FILE, 'utf8').trim() : (fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true }), fs.writeFileSync(TOKEN_FILE, crypto.randomBytes(16).toString('hex') + '\n'), fs.readFileSync(TOKEN_FILE, 'utf8').trim())) : null
const FROM_LAN = /^\/(status|ask|want|new|log|stream|tv\/(state|cmd)|remote\.html|player\.html|winqpen\.js|fonts\/[\w.-]+|gallery\/[\w.-]+|made\/[\w-]+\.(json|m4a)|made\/(answers|knows)\/[\w.-]+|made\/asks\/([qwn]-[\w-]+\.answer|listening)\.json)$/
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
// THE TV'S CHANNEL (targets/README.md): a TV player says what it shows (POST /tv/state, about once a second) and takes
// what the phone asks of it (GET /tv/cmd?since=<n>); the phone (targets/phone/remote.html, served as /remote.html) reads the first and adds to the second.
// Kept in memory: one screen, the last 50 commands.
const room = { screens: {}, n: Date.now(), cmds: [], waiting: [] }      // n from the clock: a restarted server never reuses a number a TV has already seen
// each screen (a TV app, a browser in ?tv) reports on its own; the phone is shown the one opened last of those still reporting
function tvState(q, r) { body(q, r, 65536, (a) => { room.screens[String(a.sid || '')] = Object.assign({}, a, { at: Date.now() }); json(r, 200, { ok: true }) }) }
const screen = () => Object.values(room.screens).filter((s) => Date.now() - s.at < 5000).sort((a, b) => (b.opened || 0) - (a.opened || 0))[0] || {}
function tvCmd(q, r) {
  body(q, r, 4096, (a) => {
    if (!['toggle', 'skip', 'pick', 'story', 'making', 'back', 'seek'].includes(a.do)) return json(r, 400, { error: 'do: toggle, skip, pick, story, making, back or seek' })
    room.cmds.push(Object.assign({}, a, { n: ++room.n })); room.cmds = room.cmds.slice(-50); json(r, 200, { n: room.n })
    room.waiting.splice(0).forEach((w) => w())      // a screen holding a request open gets it at once
  })
}
// a new story, asked for by its topic (the phone's "New story"): filed as made/asks/n-*.json for an agent to write as a
// whole story (made/<id>.json); its answer names that file, and the phone then has the TV play it (ASK.md section 7)
function newStory(q, r) {
  body(q, r, 4096, (a) => {
    if (!text(a.topic, 200)) return json(r, 400, { error: 'topic: what the story is about, 200 characters at most' })
    const qid = 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
    fs.mkdirSync(ASKS, { recursive: true })
    fs.writeFileSync(path.join(ASKS, qid + '.json'), JSON.stringify({ qid, kind: 'story', topic: a.topic.trim(), asked: new Date().toISOString() }, null, 1) + '\n')
    json(r, 200, { qid, answer: `made/asks/${qid}.answer.json` })
  })
}
const POSTS = { '/ask': ask, '/want': want, '/new': newStory, '/log': log, '/tv/state': tvState, '/tv/cmd': tvCmd }
// what a player can do here (ASK.md section 6): asking works (this server), and whether an agent is listening (it
// marked made/asks/listening.json within the last two minutes), with how many questions wait
function status(q, r) {
  let listening = false, open = { questions: 0, background: 0 }
  try { listening = Date.now() - Date.parse(JSON.parse(fs.readFileSync(path.join(ASKS, 'listening.json'), 'utf8')).at) < 120e3 } catch {}
  try { fs.readdirSync(ASKS).filter((f) => /^[qwn]-[\w-]+\.json$/.test(f) && !f.endsWith('.answer.json') && !fs.existsSync(path.join(ASKS, f.replace(/\.json$/, '.answer.json')))).forEach((f) => { let s = null; try { s = JSON.parse(fs.readFileSync(path.join(ASKS, f), 'utf8')).story } catch {}
    if (!s || fs.existsSync(path.join(here, s))) open[f[0] === 'w' ? 'background' : 'questions']++ }) } catch {}      // as tools/asks.mjs counts: not those of a story that is gone
  json(r, 200, { asking: true, listening, open })
}

http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), route = url.pathname
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(q.socket.remoteAddress)) {      // from the network (only with --lan)
    let rel = route; try { rel = decodeURIComponent(route) } catch { rel = '' }
    // the token comes in the link (?t=), and is then kept in a cookie, so a TV or tablet browser that opened
    // player.html?tv&t=… also gets the page's own files (the script, the font, the stories), which carry no token
    const given = url.searchParams.get('t'), kept = (/(?:^|;\s*)winqpen_t=([0-9a-f]+)/.exec(q.headers.cookie || '') || [])[1]
    if (!TOKEN || (given !== TOKEN && kept !== TOKEN) || !FROM_LAN.test(rel)) { r.writeHead(403, { 'Content-Type': 'text/plain' }); return r.end('forbidden') }
    if (given === TOKEN && kept !== TOKEN) r.setHeader('Set-Cookie', `winqpen_t=${TOKEN}; Path=/; SameSite=Lax; HttpOnly; Max-Age=31536000`)
    r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'Content-Type')      // the TV app's page is a file:// one
    if (q.method === 'OPTIONS') { r.writeHead(204); return r.end() }
  }
  if (q.method === 'GET' && route === '/status') return status(q, r)
  if (q.method === 'GET' && route === '/tv/state') return json(r, 200, screen())
  // A STORY STILL BEING WRITTEN (tools/live.mjs): its lines, made/<id>.jsonl, as Server-Sent Events, one event a line,
  // numbered, so a screen that lost the connection is sent only what it missed (Last-Event-ID). It ends with the story.
  if (q.method === 'GET' && route === '/stream') {
    const f = url.searchParams.get('f') || ''; if (!/^made\/[\w-]+\.json$/.test(f)) return json(r, 400, { error: 'f: a story in made/, as made/<id>.json' })
    const lines = path.join(here, f + 'l'); let sent = +(q.headers['last-event-id'] || 0) || 0
    r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    const push = () => {      // ponytail: the file is read again four times a second; a watcher if many screens ever stream at once
      let all = []; try { all = fs.readFileSync(lines, 'utf8').split('\n').filter(Boolean) } catch {}
      for (; sent < all.length; sent++) { r.write(`id: ${sent + 1}\ndata: ${all[sent]}\n\n`); if (/^\{"done":true/.test(all[sent])) { stop(); return r.end() } }
    }
    const tick = setInterval(push, 250), alive = setInterval(() => r.write(': here\n\n'), 15e3), stop = () => { clearInterval(tick); clearInterval(alive) }
    r.on('close', stop); push(); return
  }
  if (q.method === 'GET' && route === '/tv/cmd') {      // ?wait=1: held open until a command comes (or 20 s), so the screen acts as the phone asks
    const since = +url.searchParams.get('since'), reply = () => json(r, 200, { n: room.n, cmds: since < 0 ? [] : room.cmds.filter((c) => c.n > since) })
    if (!url.searchParams.has('wait') || since < 0 || room.n > since) return reply()
    let done = false; const w = () => { if (!done) { done = true; clearTimeout(t); reply() } }, t = setTimeout(() => { room.waiting = room.waiting.filter((x) => x !== w); w() }, 20e3)
    room.waiting.push(w); r.on('close', () => { done = true; clearTimeout(t); room.waiting = room.waiting.filter((x) => x !== w) }); return
  }
  if (q.method === 'POST') return POSTS[route] ? POSTS[route](q, r) : json(r, 405, { error: 'the writes are POST /ask, /want, /new, /log, /tv/state and /tv/cmd' })
  const rel = decodeURIComponent(route), f = path.join(here, rel === '/' ? '/index.html' : rel === '/remote.html' ? '/targets/phone/remote.html' : rel)
  if (/^\/made\/(asks\/[qwn]-[\w-]+\.answer|asks\/listening|knows\/[\w.-]+)\.json$/.test(rel) && !fs.existsSync(f)) { r.writeHead(204, { 'Cache-Control': 'no-store' }); return r.end() }      // not answered yet: the player asks again
  if (!f.startsWith(here + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { 'Content-Type': 'text/plain' }); return r.end('not found') }
  const size = fs.statSync(f).size, head = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' }
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '')
  if (m) {
    const a = m[1] ? +m[1] : size - +m[2], b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1
    if (a > b || a < 0 || a >= size) { r.writeHead(416, { 'Content-Range': `bytes */${size}` }); return r.end() }
    r.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(r)
  }
  r.writeHead(200, { ...head, 'Content-Length': size }); fs.createReadStream(f).pipe(r)
}).listen(port, LAN ? '::' : '127.0.0.1', () => {      // '::' takes IPv4 and IPv6 (Tailscale gives both)
  console.log(`WINQPen: http://localhost:${port}/  (the gallery) · /player.html?s=<id> · /test/bench.html`)
  if (!LAN) return
  const ip = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal && !/^100\./.test(i.address)).map((i) => i.address)[0]      // the Wi-Fi address, not Tailscale's
  console.log(`On this network (${ip}):
  this computer as the screen: open http://localhost:${port}/player.html?tv  (click it once, so it may play sound)
  another screen: open http://${ip}:${port}/player.html?tv&t=${TOKEN}  on a TV's browser, a tablet, or a laptop on the TV
  the remote: open http://${ip}:${port}/remote.html?t=${TOKEN}  on your phone, or point its camera here:
${terminal(`http://${ip}:${port}/remote.html?t=${TOKEN}`)}
  (a Samsung TV app built now with targets/tizen/build.sh reaches http://${ip}:${port} with this token)`)
})
