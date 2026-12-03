# Samsung TV (Tizen)

The current `player.html` packaged as a TV app, in its lean-back TV layout. `tv.js` adds the remote's media keys, Back and a frame meter. Every gallery story is inside the app.

```sh
targets/tizen/build.sh <tv-ip>:26101 <signing-profile>   # build dist/tizen/WINQPen.wgt, install it, start it
# the same by name, from any folder: winqpen tv build <tv-ip>:26101 <signing-profile>
targets/tizen/build.sh --pack-only <signing-profile>     # build the .wgt and stop
node targets/tizen/probe.mjs --tv <tv-ip>:26101 [--secs 20] [story ...]   # play stories on the TV, print the frame rate
# or set WINQPEN_TV and WINQPEN_TIZEN_PROFILE once and leave the arguments out
```

**Setup (once).** Install the VS Code "Tizen" extension, which puts `tz` and `sdb` in `~/.tizen-extension-platform`; to use another location, set `TIZEN_TOOLS`. Make a signing profile with your Samsung certificate. Turn on Developer Mode on the TV and enter this Mac's IP. Set `WINQPEN_TV` (the TV's address, port 26101) and `WINQPEN_TIZEN_PROFILE` to leave them out of each command.

**Remote.** The controls fade after 4 s while a story plays. The first OK brings them back.
- OK: play or pause
- ◀ ▶: 10 s back or forward
- Rewind and Fast-forward: 10 s back or forward
- Play/Pause key: play or pause
- ▲: list the things on screen. In the list, ▲ ▼ choose, OK opens one, and Back closes it. Opening a thing draws its
  deeper story right there if one is kept, opens its linked story if it has one, asks the agent (with a loading ring)
  if the player can reach one, or else shows what it is.
- 0–9: open a thing on screen
- Channel ±: previous or next story
- Back: close the card, or hide the controls, or leave the app
- Info: show or hide the frame meter

The TV layout lives in `player.html`, not here. To see it on a computer, open `player.html?s=<story>&tv` at
1920×1080. See [../README.md](../README.md).

The app carries `made/knows/` and `made/answers/` from this machine, so the things that already know something, and
the deeper stories already drawn, open on the TV without an agent. The TV app cannot ask an agent itself: it runs
from the app's own files, with no server.

**Meter.** The first number is the frame rate the screen really got. "draw" is the pen's own JavaScript per frame. The rest of each frame goes to the GPU and the compositor.

Target: Chromium 69 (Tizen 5.5, 2020 sets). The TV it was measured on, and what it means for WINQPen: [tested_on_model_spec.md](tested_on_model_spec.md).
