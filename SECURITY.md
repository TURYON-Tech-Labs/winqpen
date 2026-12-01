# Security

WINQPen is meant to be safe to use in any browser, with stories from anyone. This page says what holds today, what
has not been checked yet, and how to report a problem.

## What holds today

These are about `winqpen.js`, the library, given a story as JSON.

- **A story can't run code.** It is only data. The library has no `eval`, no `new Function`, and never writes HTML:
  every word is drawn on a canvas as text.
- **A story can't make your browser call an address of its choosing.** The library fetches only the voice your page
  gives it, and voices that sit beside the story as paths. A full URL inside a story's own data is ignored (since
  0.13.5).
- **A story's names can't reach JavaScript's built-ins.** A thing named `__proto__` or `constructor` is just a name
  (since 0.13.5, with a test).
- **The library never calls an AI or a server by itself.** Talking to an agent is the page's choice, through the
  local server ([ASK.md](ASK.md)).

## Not checked yet

- **No independent security review** has been done. The points above come from our own review of the code
  (December 2026).
- **No size limits.** A very large story can slow down or freeze the tab it plays in. If your page plays stories you
  don't trust, check their size first.
- **The page around the library is yours.** What your page shows about a story is up to your page. The included
  `player.html` escapes every word it puts in HTML, and only links to `http` and `https` sources.
- **The local server** (`npm start -- --lan`) is for your own network. Every request from the network needs the token,
  and only stories, answers and the player's own calls are served. Don't expose it to the internet.

## Reporting a problem

Please report it privately: on GitHub, open the repository's **Security** tab and choose **Report a vulnerability**.
Don't open a public issue for it. We will reply, fix it, and credit you if you want.
