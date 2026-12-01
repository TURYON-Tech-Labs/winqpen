# Samsung TV (Tizen)

The current `player.html` packaged as a TV app, with `tv.js` added. `tv.js` handles the remote, shows a frame meter and fits the layout to the TV. Every gallery story is inside the app.

```sh
targets/tizen/build.sh [tv-ip:port] [signing-profile]   # build dist/tizen/WINQPen.wgt, install it, start it
targets/tizen/build.sh --pack-only                       # build the .wgt and stop
node targets/tizen/probe.mjs [--secs 20] [story ...]     # play stories on the TV and print the frame rate it got
```

**Setup (once).** Install the VS Code "Tizen" extension, which puts `tz` and `sdb` in `~/.tizen-extension-platform`; to use another location, set `TIZEN_TOOLS`. Make a signing profile with your Samsung certificate. Turn on Developer Mode on the TV and enter this Mac's IP. You can set defaults with `WINQPEN_TV` and `WINQPEN_TIZEN_PROFILE`.

**Remote:**
- OK or Play/Pause: play or pause
- ← →: 5 s back or forward
- Rewind and Fast-forward: 10 s back or forward
- ↑ ↓ or Channel ±: previous or next story
- 0–9: open a thing on screen
- Back: close the card, or leave the app
- Info: show or hide the frame meter

**Meter.** The first number is the frame rate the screen really got. "draw" is the pen's own JavaScript per frame. The rest of each frame goes to the GPU and the compositor.

Target: Chromium 69 (Tizen 5.5, 2020 sets), measured on a UA55TU8000.
