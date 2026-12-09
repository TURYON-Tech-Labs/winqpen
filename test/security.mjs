// The skill's security promises. Run by npm test (test/check.mjs ends with it); silent when they hold.
//   node test/security.mjs          the local checks: no network, nothing installed
//   node test/security.mjs --scan   also Snyk Agent Scan over skills/winqpen/SKILL.md (npm run test:security)
// A skill is instructions an agent follows on someone's machine, so what it may make the agent download, install or
// run is held here. The checks:
// 1. Every command in SKILL.md that fetches or installs software sits in the one paragraph that requires the user's
//    yes first, and that paragraph says what the command does.
// 2. What costs money or sends text out (--openai) is "only when the user asks".
// 3. package.json has no dependencies and no install hooks: cloning and `npm run setup` run only this repo's code.
// 4. tools/setup.mjs downloads only behind --voice.
// 5. The README does not promise that the skill installs anything by itself.
// --scan needs uv and SNYK_TOKEN (a free Snyk account). It sends SKILL.md to Snyk's analysis service; the version is
// pinned to the one whose issue codes (E004, W011…) match the audit skills.sh shows. An E code fails; W codes are listed.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'

const here = new URL('..', import.meta.url).pathname, read = (f) => fs.readFileSync(here + f, 'utf8')
const SKILL = 'skills/winqpen/SKILL.md', skill = read(SKILL)

// 1. installs need a yes
const INSTALLS = /\bgit\s+(-C\s+\S+\s+)?(clone|pull)\b|\bnpm\s+(install|i|ci|run\s+setup)\b|\bnpx\b|\bcurl\b|\bwget\b|\bpip3?\s+install\b|\buv\s+(pip|tool|add)\b|\bbrew\s+install\b|\bapt(-get)?\s+install\b/
const paras = skill.split(/\n\s*\n/), consent = paras.filter((p) => /do not install anything yourself/.test(p))
assert.equal(consent.length, 1, `${SKILL}: one paragraph must say "do not install anything yourself"`)
assert.match(consent[0], /only after they say yes or have\s+run it/, `${SKILL}: the install paragraph must wait for the user's yes`)
assert.match(consent[0], /say what it does/, `${SKILL}: the install paragraph must tell the user what the command does`)
assert.match(consent[0], /only when the user asks/, `${SKILL}: updating the library must be the user's choice`)
for (const p of paras) if (p !== consent[0]) for (const line of p.split('\n'))
  assert.ok(!INSTALLS.test(line), `${SKILL}: a command that fetches or installs software is outside the paragraph that asks the user first:\n  ${line.trim()}`)

// 2. what is billed or leaves the machine
for (const line of skill.split('\n')) if (/--openai/.test(line)) assert.match(line, /only when the user asks/, `${SKILL}: --openai must be "only when the user asks":\n  ${line.trim()}`)

// 3. nothing of someone else's runs on install
const pkg = JSON.parse(read('package.json'))
for (const k of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) assert.ok(!pkg[k] || !Object.keys(pkg[k]).length, `package.json has ${k}: setup would run code this repo does not hold`)
for (const k of ['preinstall', 'install', 'postinstall', 'prepare', 'presetup', 'postsetup']) assert.ok(!(pkg.scripts || {})[k], `package.json has a "${k}" script: it would run without being asked for`)

// 4. setup downloads only when asked to
const setup = read('tools/setup.mjs'), gate = setup.indexOf("process.argv.includes('--voice')")
assert.ok(gate > 0, 'tools/setup.mjs: the download must be behind --voice')
for (const m of setup.matchAll(/execFileSync\('curl'|\bfetch\(/g)) assert.ok(m.index > gate && m.index < setup.indexOf('\n}\n', gate), 'tools/setup.mjs downloads something outside its --voice block')

// 5. the README says the same
assert.doesNotMatch(read('README.md'), /sets up the rest on first use/, 'README.md still says the skill sets itself up on first use')

// --scan: Snyk Agent Scan, the scanner behind the audit on skills.sh
if (process.argv.includes('--scan')) {
  const VERSION = '0.5.17'
  const has = (c) => { try { execFileSync('which', [c], { stdio: 'ignore' }); return true } catch { return false } }
  if (!has('uvx')) { console.error('the scan needs uv: https://docs.astral.sh/uv/ (brew install uv, pacman -S uv)'); process.exit(2) }
  if (!process.env.SNYK_TOKEN) { console.error('the scan needs SNYK_TOKEN (a free account at snyk.io):\n  read -rs SNYK_TOKEN && export SNYK_TOKEN'); process.exit(2) }
  const r = spawnSync('uvx', [`snyk-agent-scan@${VERSION}`, '--json', here + SKILL], { encoding: 'utf8', timeout: 300000 })
  const out = (r.stdout || '') + (r.stderr || ''), codes = [...new Set(out.match(/\b[EW]\d{3}\b/g) || [])].sort()
  let parsed = false; try { JSON.parse(r.stdout); parsed = true } catch {}
  if (!parsed) { console.error(`snyk-agent-scan ${VERSION} gave no result (exit ${r.status}):\n${out.trim().slice(0, 2000)}`); process.exit(2) }      // never a pass by silence
  fs.mkdirSync(here + 'made', { recursive: true }); fs.writeFileSync(here + 'made/snyk-scan.json', r.stdout)
  const errors = codes.filter((c) => c[0] === 'E')
  console.log(`snyk-agent-scan ${VERSION} on ${SKILL}: ${codes.length ? codes.join(', ') : 'no issue codes'}   (the whole result: made/snyk-scan.json)`)
  if (errors.length) { console.error(`failed: ${errors.join(', ')}. Read made/snyk-scan.json, fix the skill, scan again.`); process.exit(1) }
}
