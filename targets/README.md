# Targets

Where the player runs besides a desktop browser. Each folder packages the **same `player.html`** for one platform and
holds only what is that platform's own: packaging, keys the platform must register, how to install, and how to measure.

How player features stay the same everywhere:

- **`winqpen.js`** is the library: the story drawn at time t, with play, pause, seek, the time, the line being said, and
  what is under a click (`WINQPen.play`). It has no controls. Options such as `hud: false` (no progress rule) let a
  host that has its own controls turn off what would show twice.
- **`player.html`** is the one player UI, with two layouts:
  - **desk:** the page, with the controls under the drawing.
  - **lean-back:** the drawing fills the screen, the controls lie over its foot, and they fade after 4 s without input
    while it plays. The TV always uses it, a browser uses it in full screen, and `?tv` previews the TV's 10-foot
    version on any computer.

  How the viewer reaches the things on screen differs by layout. On the desk, the strip under the bar and a click on
  the drawing open a thing. On the TV, ▲ lists them; picking one draws its deeper story, with a loading ring while an
  agent answers.

  A new control goes here once and reaches every target.
- **`targets/<platform>/`** adds only glue. On the TV, `tv.js` registers the remote's media keys and Back, and keeps a
  frame meter for `probe.mjs`.
- **`targets/mac/`** (the native Mac player) is its own UI over the Rust port, and follows the same choices (for
  example, its own seek bar and no progress rule).

## The phone remote and the agent, from the TV

The TV can ask this Mac's agent and be steered from a phone. Both go through the Mac's server:

1. Run `winqpen tv` (or `npm start -- --lan`). It makes a token once (`made/lan-token`) and prints the phone's link with a QR code, for example
   `http://<your computer>:8000/remote.html?t=…`. Open that link on the iPhone (or point its camera at the code); Add to Home Screen keeps it.
2. Run `targets/tizen/build.sh`. With a token present, it builds the Mac's Wi-Fi address and the token into the app
   (`server.js`). Set `WINQPEN_SERVER` to use another address. If the Mac's address changes, build again.
3. Have an agent answer: in Claude Code, `/loop /winqpen answer`.

While the story plays, the TV sends what it shows to the Mac about once a second and picks up what the phone asked.
The phone's commands reach the screen at once (the screen holds `GET /tv/cmd?wait=1` open).
On the phone you get play, pause, ±10 s, a bar to seek with, the things on screen, a box to say or type a topic for a
new story, and the gallery's stories under "Try one". Tapping a thing is the same as
picking it from the TV's ▲ list: the TV draws it, with the loading ring while the agent answers, and the phone shows
the same progress. A drawn answer has things of its own, so the phone's list grows as you go deeper.

With the Mac off, or without `--lan`, the TV plays from its own files as before.

If the phone cannot reach the Mac on the home Wi-Fi (on 2026-12-01 the iPhone could reach the router but not the Mac,
whatever the router's isolation settings), use **Tailscale**. Put the Mac and the phone on it, and open
`http://<the Mac's Tailscale address>:8000/remote.html?t=…` (`tailscale ip -4`). The server takes it with the same
token, and the TV keeps using the Wi-Fi address. The phone then works away from home too.

| Target | Folder | Status |
|---|---|---|
| Samsung TV (Tizen 5.5+) | [tizen/](tizen/) | plays, with voice; 50 fps on a 50 Hz set |
