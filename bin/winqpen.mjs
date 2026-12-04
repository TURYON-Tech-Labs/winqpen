#!/usr/bin/env node
// winqpen <command>: the repo's tools by one name, from any folder.
//   winqpen desktop [story] [port]  this computer is the screen and your phone the remote: serves to the network, opens
//                            the screen in the browser here (on the story, a gallery id or a .json path, when given),
//                            prints the phone's link and its QR code
//   winqpen tv [port]        for a real TV (its browser, or the Samsung app): serves to the network and prints the
//                            TV's link and the phone's; opens nothing here
//   winqpen tv build [...]   build the Samsung TV app and install it (targets/tizen/build.sh; its arguments follow)
//   winqpen start [port]     this computer only: the gallery, the player, asking
//   winqpen status [port]    is the server up, is an agent answering, how many questions wait
//   winqpen play <story>     lay out a story, give it its voice and picture, and open it
//   winqpen voice <story>…   give stories their voice
//   winqpen test             the checks (npm test)
//   winqpen setup            link the skill, check what is installed
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const [cmd, ...args] = process.argv.slice(2)
const HELP = `winqpen desktop [story] [port]  this computer is the screen, your phone the remote
winqpen tv [port]         serve for a real TV (browser or Samsung app) and the phone
winqpen tv build [...]    build and install the Samsung TV app (targets/tizen)
winqpen start [port]      this computer only
winqpen status [port]     server, agent and waiting questions
winqpen play <story.json> · winqpen voice <story.json>… · winqpen test · winqpen setup`
const TOOLS = { start: 'tools/serve.mjs', desktop: 'tools/serve.mjs', tv: 'tools/serve.mjs', play: 'tools/play.mjs', voice: 'tools/voice.mjs', test: 'test/check.mjs', setup: 'tools/setup.mjs' }
const run = (bin, a) => { const child = spawn(bin, a, { cwd: here, stdio: 'inherit' }); child.on('exit', (code) => process.exit(code || 0)); process.on('SIGINT', () => child.kill('SIGINT')) }
const port = args.find((a) => /^\d+$/.test(a)) || '8000'

if (cmd === 'status') {
  fetch(`http://localhost:${port}/status`).then((r) => r.json()).then((s) => {
    console.log(`server: up on port ${port}`)
    console.log(`agent: ${s.listening ? 'answering' : 'none answering (in Claude Code, in this repo: /winqpen answer)'}`)
    console.log(`waiting: ${s.open.questions} from viewers, ${s.open.background} in the background`)
  }, () => { console.log(`server: not running on port ${port} (winqpen desktop, winqpen tv or winqpen start)`); process.exit(1) })
} else if (cmd === 'tv' && args[0] === 'build') run('sh', [path.join(here, 'targets/tizen/build.sh'), ...args.slice(1)])
else if (!TOOLS[cmd]) { console.log(HELP); process.exit(cmd && cmd !== 'help' ? 1 : 0) }
else {
  // a story path is taken from where the command was typed; the tools run from the repo
  const files = cmd === 'play' || cmd === 'voice' ? args.map((a) => (/\.json$/.test(a) ? path.resolve(a) : a)) : args
  const story = cmd === 'desktop' ? args.find((a) => a !== port && !a.startsWith('-')) : null      // the story the screen opens on
  const serving = cmd === 'start' || cmd === 'desktop' || cmd === 'tv', others = args.filter((a) => a !== port && a !== story)
  run(process.execPath, [path.join(here, TOOLS[cmd]), ...(serving ? [port, ...(cmd === 'start' ? [] : ['--lan']), ...others] : files)])
  if (cmd === 'desktop') {      // the screen: this computer's browser, once the server answers
    const at = !story ? '' : /\.json$/.test(story) ? '&f=' + encodeURIComponent(path.relative(here, path.resolve(story))) : '&s=' + encodeURIComponent(story)
    const url = `http://localhost:${port}/player.html?tv${at}`, opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open'
    const tryOpen = (n) => fetch(`http://localhost:${port}/status`).then(() => spawn(opener, [url], { stdio: 'ignore' }).on('error', () => {}), () => n && setTimeout(() => tryOpen(n - 1), 300))
    tryOpen(20)
  }
}
