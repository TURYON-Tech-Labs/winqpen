#!/usr/bin/env node
// winqpen <command>: the repo's tools by one name, from any folder.
//   winqpen tv [port]        serve this computer to the network and open it as the screen; the phone's link and its QR code are printed
//   winqpen start [port]     serve on this Mac only (the gallery, the player, asking)
//   winqpen play <story>     lay out a story, give it its voice and picture, and open it
//   winqpen voice <story>…   give stories their voice
//   winqpen test             the checks (npm test)
//   winqpen setup            link the skill, check what is installed
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const [cmd, ...args] = process.argv.slice(2)
const TOOLS = { start: 'tools/serve.mjs', tv: 'tools/serve.mjs', play: 'tools/play.mjs', voice: 'tools/voice.mjs', test: 'test/check.mjs', setup: 'tools/setup.mjs' }

if (!TOOLS[cmd]) {
  console.log('winqpen tv [port]  ·  winqpen start [port]  ·  winqpen play <story.json>  ·  winqpen voice <story.json>…  ·  winqpen test  ·  winqpen setup')
  process.exit(cmd ? 1 : 0)
}
// a story path is taken from where the command was typed; the tools run from the repo
const files = cmd === 'play' || cmd === 'voice' ? args.map((a) => (/\.json$/.test(a) ? path.resolve(a) : a)) : args
const port = (cmd === 'tv' || cmd === 'start') && (args.find((a) => /^\d+$/.test(a)) || '8000')
const rest = cmd === 'tv' ? [port, '--lan', ...args.filter((a) => a !== port)] : cmd === 'start' ? [port, ...args.filter((a) => a !== port)] : files
const child = spawn(process.execPath, [path.join(here, TOOLS[cmd]), ...rest], { cwd: here, stdio: 'inherit' })
child.on('exit', (code) => process.exit(code || 0))
process.on('SIGINT', () => child.kill('SIGINT'))

if (cmd === 'tv') {      // the screen: this Mac's browser, once the server answers
  const url = `http://localhost:${port}/player.html?tv`
  const tryOpen = (n) => fetch(`http://localhost:${port}/status`).then(() => spawn(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [url], { stdio: 'ignore' }).on('error', () => {}), () => n && setTimeout(() => tryOpen(n - 1), 300))
  tryOpen(20)
}
