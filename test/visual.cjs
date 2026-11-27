// node test/visual.cjs: what check.mjs cannot see without a browser. Every test story is drawn in headless Chromium with
// Kalam (fonts/) and compared with gallery/ and test/visual.json: its finished frame (a PNG, byte for byte) and what it measured
// (overflow, when its boxes become clickable, the bench at phone width). Silent and exit 0 when nothing moved.
// A change meant to move them: node test/visual.cjs --update. Needs Playwright: WINQPEN_PLAYWRIGHT=<path to playwright>,
// WINQPEN_BROWSER=<a Chrome binary> if Playwright has no browser of its own.
// ponytail: byte-equal PNGs hold for one browser build on one machine; a new Chrome redraws text, so --update after it.
const { chromium } = require(process.env.WINQPEN_PLAYWRIGHT || 'playwright')
const fs = require('fs'), http = require('http'), path = require('path')
const here = path.join(__dirname, '..'), out = path.join(here, 'gallery'), report = path.join(here, 'test/visual.json'), update = process.argv.includes('--update')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.m4a': 'audio/mp4' }
const server = http.createServer((q, r) => {
  const f = path.join(here, decodeURIComponent(q.url.split(/[?#]/)[0]))
  if (!f.startsWith(here) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r)
}).listen(0, '127.0.0.1');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.WINQPEN_BROWSER ? { executablePath: process.env.WINQPEN_BROWSER } : {}) })
  const page = await browser.newPage({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 1 }), errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`http://127.0.0.1:${server.address().port}/test/bench.html`)
  await page.waitForFunction(() => stories.length && stories.every((s) => s.r || s.ms === undefined) && document.querySelectorAll('.tile p').length === stories.length)
  const now = await page.evaluate(() => ({
    kalam: document.fonts.check('400 36px Kalam'),
    stories: Object.fromEntries(stories.map((s) => [s.id, s.r ? {
      overflow: s.r.overflow,
      earlyBoxes: s.r.hits.filter((b) => b.box && s.r.hits.some((w) => !w.box && w.t > b.t && w.x + w.w / 2 > b.x && w.x + w.w / 2 < b.x + b.w && w.y + w.h / 2 > b.y && w.y + w.h / 2 < b.y + b.h)).map((b) => b.s),
    } : { error: true }])),
  }))
  fs.mkdirSync(out, { recursive: true }); const moved = []
  for (const id of Object.keys(now.stories)) {
    await page.evaluate((id) => { open(stories.findIndex((s) => s.id === id), stories.find((s) => s.id === id).r.dur); playing = false; draw() }, id)
    const png = await page.locator('#big').screenshot(), f = path.join(out, id + '.png')
    if (update || !fs.existsSync(f)) fs.writeFileSync(f, png); else if (!png.equals(fs.readFileSync(f))) { moved.push(id + ' (pixels)'); fs.writeFileSync(path.join(out, id + '.now.png'), png) }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  now.phone = await page.evaluate(() => ({ stage: Math.round(document.getElementById('big').getBoundingClientRect().width), scroll: document.documentElement.scrollWidth }))
  await browser.close(); server.close()

  const fail = []
  if (!now.kalam) fail.push('Kalam did not load: text was measured in a fallback font')
  if (now.phone.stage < 300 || now.phone.scroll > 390) fail.push(`at 390 px the drawing is ${now.phone.stage} px wide and the page ${now.phone.scroll} px`)
  for (const [id, s] of Object.entries(now.stories)) if (s.earlyBoxes && s.earlyBoxes.length) fail.push(`${id}: clickable before their labels are drawn: ${s.earlyBoxes.join(', ')}`)
  if (errors.length) fail.push('page errors: ' + errors.join(' | '))
  const jf = report, was = fs.existsSync(jf) ? JSON.parse(fs.readFileSync(jf, 'utf8')) : null
  if (was && !update) for (const id of Object.keys(now.stories)) if (JSON.stringify(was.stories[id]) !== JSON.stringify(now.stories[id])) moved.push(id + ' (overflow)')
  if (update || !was) fs.writeFileSync(jf, JSON.stringify(now, null, 1) + '\n')
  if (moved.length) fail.push(`these stories look different now: ${moved.join(', ')} (see gallery/*.now.png; meant to? node test/visual.cjs --update)`)
  if (fail.length) { console.error(fail.join('\n')); process.exit(1) }
})().catch((e) => { console.error(e); process.exit(1) })
