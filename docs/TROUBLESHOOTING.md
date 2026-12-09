# Troubleshooting

Problems people hit when they put WINQPen in their own page, by what you see. Each entry gives the cause, the fix,
and how to check it. Found a new one? Add it here.

## The pen draws in the wrong colours, sometimes, after a reload

**What you see.** Usually the colours are right. After some reloads, more often in Safari, the whole drawing comes out
in another set of inks: for example red where your highlight colour should be, or dark grey ink on a dark background.
Reload again and it is right again.

**Cause.** A race in the page, not in the library. `player.setInks(...)` is called once, when the player is built,
and the player keeps those colours. Pages usually build the player when the hand font is ready:

```js
document.fonts.load('400 36px Kalam').then(() => {
  const pl = WINQPen.player(gl, size);
  pl.setInks(window.MY_INKS || DEFAULT_INKS);   // MY_INKS is set by a <script> further down the page
});
```

When the font is already cached (a reload), `fonts.load` can finish before the browser has run the later `<script>`
that sets `MY_INKS`. `setInks` then gets the default inks, and nothing calls it again.

**Fix.** Build the player when the font is ready *and* every script in the page has run:

```js
const docReady = document.readyState === 'loading'
  ? new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }))
  : Promise.resolve();
Promise.all([document.fonts.load('400 36px Kalam'), docReady]).then(() => {
  const pl = WINQPen.player(gl, size);
  pl.setInks(window.MY_INKS || DEFAULT_INKS);
});
```

Or set the inks before `winqpen.js` loads, or call `setInks` again whenever they change: it can be called at any
time and takes effect on the next frame. `WINQPen.play` has no race of this kind, because its inks come in with
the call (`o.inks`).

**Check.** Reload the page a dozen times, including a hard reload. The colours should never change.

## Nothing draws in Safari, but Chrome plays it

**Cause.** Safari sometimes loses every WebGL context for the whole browser session, usually after a long session
or many reloads. When that happens, even a blank page with a single WebGL canvas loses its context within moments.

**Fix.** Quit Safari completely (every window) and open it again. Do this before you suspect your latest change.

**Check.** On a blank page, call `canvas.getContext('webgl')`, wait a second, then call `gl.isContextLost()`.
`true` means Safari's session is the problem, not your page.

## A voice will not play in Safari

**Cause.** The server labels `.m4a` files with a type Safari does not play. Python's `http.server`, for example,
sends `audio/mp4a-latm`.

**Fix.** Serve the files with `tools/serve.mjs`, or set the type to `audio/mp4`. `WINQPen.play` and `WINQPen.voice`
fetch the voice themselves and label it `audio/mp4`, so this only happens when your page plays the file directly.
