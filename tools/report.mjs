// node tools/report.mjs [days] [--json]: what viewers did in the player, from made/logs/<day>.jsonl (the last 7 days by
// default), turned into what to improve: stories people leave early, clicks that hit nothing (a thing too small or
// not clickable), things clicked that knew nothing, questions and how long their answers took, and errors.
import fs from 'node:fs'

const here = new URL('..', import.meta.url).pathname, dir = here + 'made/logs/', days = +process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 7
const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10)
const ev = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.jsonl') && f.slice(0, 10) >= since).sort()
  .flatMap((f) => fs.readFileSync(dir + f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean))
if (!ev.length) { console.log(`no player logs in made/logs/ since ${since} (open a story with npm start running)`); process.exit(0) }

const by = (k, list = ev) => list.reduce((m, e) => { (m[e[k]] = m[e[k]] || []).push(e); return m }, {})
const of = (name) => ev.filter((e) => e.e === name), med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] }
const secs = (ms) => (ms == null ? '-' : (ms / 1000).toFixed(1) + ' s'), short = (p) => p.replace(/^.*\//, '').replace(/\.json$/, '')

const stories = Object.entries(by('story')).map(([story, list]) => {
  const sessions = new Set(list.map((e) => e.sid)).size, ready = list.filter((e) => e.e === 'ready'), dur = ready.length ? ready[0].dur : null
  const leave = list.filter((e) => e.e === 'leave'), clicks = list.filter((e) => e.e === 'click')
  return { story, sessions, plays: list.filter((e) => e.e === 'play').length, ends: list.filter((e) => e.e === 'end').length, dur,
    reached: med(leave.map((e) => e.farthest)), stayed: med(leave.map((e) => e.stayed)), load: med(ready.map((e) => e.ms)),
    clicks: clicks.length, misses: clicks.filter((e) => !e.hit).length, asks: list.filter((e) => e.e === 'ask').length }
}).sort((a, b) => b.sessions - a.sessions)

const clicks = of('click'), hits = clicks.filter((e) => e.hit), cards = of('card')
const thingCount = Object.entries(by('thing', cards)).map(([thing, l]) => ({ thing, story: short(l[0].story), opened: l.length, knew: l.some((e) => e.about), deeper: l.some((e) => e.deeper) })).sort((a, b) => b.opened - a.opened)
const answered = of('answered'), asks = of('ask'), errors = Object.entries(by('message', of('error'))).map(([m, l]) => ({ message: m, times: l.length }))
const open = fs.existsSync(here + 'made/asks/') ? fs.readdirSync(here + 'made/asks/').filter((f) => /^[qw]-[\w-]+\.json$/.test(f) && !f.endsWith('.answer.json') && !fs.existsSync(here + 'made/asks/' + f.replace(/\.json$/, '.answer.json'))) : []
const report = {
  since, events: ev.length, sessions: new Set(ev.map((e) => e.sid)).size, stories,
  clicks: { total: clicks.length, onThings: hits.length, onNothing: clicks.length - hits.length, missed: clicks.filter((e) => !e.hit).map((e) => ({ story: short(e.story), at: e.at, x: e.x, y: e.y })) },
  things: thingCount, nothingKnown: thingCount.filter((t) => !t.knew).map((t) => `${t.story}: ${t.thing}`),
  asks: { asked: asks.length, answered: answered.length, waited: secs(med(answered.map((e) => e.ms))), drawn: of('drawn').length, deeper: of('deeper').length, questions: asks.map((e) => `${short(e.story)} · ${e.thing}: ${e.q}`) },
  background: { filed: of('want').reduce((n, e) => n + (e.filed || 0), 0), learned: of('learned').reduce((n, e) => n + e.things, 0), open: open.length },
  errors, lost: of('lost').length,
}
if (process.argv.includes('--json')) { console.log(JSON.stringify(report, null, 1)); process.exit(0) }

console.log(`WINQPen player, since ${since}: ${report.sessions} visits, ${report.events} events\n`)
console.log('story                                visits  plays  ends  reached / long   stayed   load  clicks  missed  asks')
stories.forEach((s) => console.log(`${short(s.story).padEnd(36).slice(0, 36)} ${String(s.sessions).padStart(6)} ${String(s.plays).padStart(6)} ${String(s.ends).padStart(5)}  ${(s.reached == null ? '-' : s.reached + ' s').padStart(7)} / ${(s.dur == null ? '-' : Math.round(s.dur) + ' s').padEnd(6)} ${secs(s.stayed).padStart(7)} ${secs(s.load).padStart(6)} ${String(s.clicks).padStart(7)} ${String(s.misses).padStart(7)} ${String(s.asks).padStart(5)}`))
console.log(`\nclicks: ${report.clicks.onThings} on things, ${report.clicks.onNothing} on nothing${report.clicks.onNothing ? ' (a word too small, or a part that is not clickable: look at these moments)' : ''}`)
report.clicks.missed.slice(0, 12).forEach((m) => console.log(`  missed  ${m.story} at ${m.at} s, ${Math.round(m.x * 100)}% across, ${Math.round(m.y * 100)}% down`))
if (thingCount.length) { console.log('\nthings opened (most first):'); thingCount.slice(0, 15).forEach((t) => console.log(`  ${String(t.opened).padStart(3)}  ${t.story}: ${t.thing}${t.knew ? '' : '   (knew nothing)'}${t.deeper ? '   (had a picture)' : ''}`)) }
console.log(`\nquestions: ${report.asks.asked} asked, ${report.asks.answered} answered (median wait ${report.asks.waited}), ${report.asks.drawn} drawn, ${report.asks.deeper} deeper pictures opened`)
report.asks.questions.slice(-10).forEach((q) => console.log('  ' + q))
console.log(`background: ${report.background.filed} things asked about ahead, ${report.background.learned} learned by open players, ${report.background.open} still open (node tools/asks.mjs wait)`)
if (errors.length || report.lost) { console.log('\nerrors:'); errors.forEach((x) => console.log(`  ${x.times} x ${x.message}`)); if (report.lost) console.log(`  ${report.lost} x the browser dropped the drawing surface`) }
