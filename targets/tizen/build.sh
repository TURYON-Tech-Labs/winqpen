#!/bin/sh
# The player as a Samsung TV app: copy what player.html reads into dist/tizen, add tv.js, package, sign, install, start.
#   targets/tizen/build.sh [tv-ip:port] [signing-profile]        --pack-only as the first argument: build the .wgt, no TV
# Needs the Tizen tools (the VS Code "Tizen" extension puts tz and sdb in ~/.tizen-extension-platform), a signing
# profile made with your Samsung certificate, and the TV in Developer Mode with this Mac's IP. See README.md.
set -e
TV="${1:-$WINQPEN_TV}"; PROFILE="${2:-$WINQPEN_TIZEN_PROFILE}"
[ "$TV" = "--pack-only" ] || [ -n "$TV" ] || { echo "the TV: targets/tizen/build.sh <tv-ip>:26101 <signing-profile>, or set WINQPEN_TV and WINQPEN_TIZEN_PROFILE"; exit 1; }
[ -n "$PROFILE" ] || { echo "a signing profile (made with your Samsung certificate): second argument, or WINQPEN_TIZEN_PROFILE"; exit 1; }
TOOLS="${TIZEN_TOOLS:-$HOME/.tizen-extension-platform/server/sdktools/data/tools}"; TZ="$TOOLS/tizen-core/tz"; SDB="$TOOLS/sdb"
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"; OUT="$ROOT/dist/tizen"; APP=WINQPenPly.Player

rm -rf "$OUT"; mkdir -p "$OUT/app"
cp -R "$ROOT/winqpen.js" "$ROOT/objects.js" "$ROOT/fonts" "$ROOT/gallery" "$HERE/tv.js" "$HERE/icon.png" "$OUT/app/"
rm -f "$OUT/app/gallery/"*.now.png
# what the stories' things already know, and the deeper stories already drawn (made/, kept on this machine): the TV,
# which cannot reach an agent, opens and draws these from its own list
for d in knows answers; do [ -d "$ROOT/made/$d" ] && mkdir -p "$OUT/app/made" && cp -R "$ROOT/made/$d" "$OUT/app/made/"; done
VERSION=$(node -p "require('$ROOT/package.json').version")
sed "s/version=\"[0-9.]*\" viewmodes/version=\"$VERSION\" viewmodes/" "$HERE/config.xml" > "$OUT/app/config.xml"
# this Mac's server, for asking an agent and for the phone remote (npm start -- --lan made the token): the app reaches
# it at WINQPEN_SERVER, or at this Mac's Wi-Fi address. No token: the app plays from its own files only.
: > "$OUT/app/server.js"
if [ -f "$ROOT/made/lan-token" ]; then
  SERVER="${WINQPEN_SERVER:-http://$(ipconfig getifaddr en0 || ipconfig getifaddr en1):8000}"
  printf "window.WINQPEN_SERVER = '%s'; window.WINQPEN_TOKEN = '%s';\n" "$SERVER" "$(tr -d '\n' < "$ROOT/made/lan-token")" > "$OUT/app/server.js"
  echo "the app will reach $SERVER"
fi
sed 's#<script src="winqpen.js"></script>#<script src="server.js"></script><script src="tv.js"></script><script src="winqpen.js"></script>#' "$ROOT/player.html" > "$OUT/app/player.html"
grep -q 'src="tv.js"' "$OUT/app/player.html" || { echo "player.html no longer loads winqpen.js the way build.sh expects"; exit 1; }
(cd "$OUT/app" && zip -qr -X "$OUT/base.wgt" . -x '.*')
"$TZ" pack -t wgt -s "$PROFILE" -b "$OUT/base.wgt" -o "$OUT/WINQPen.wgt" | tail -1
[ "$1" = "--pack-only" ] && { echo "$OUT/WINQPen.wgt"; exit 0; }
"$SDB" connect "$TV" >/dev/null
"$TZ" install -p "$OUT/WINQPen.wgt" -e "$TV" | tail -2
"$SDB" -s "$TV" shell 0 kill "${APP%%.*}" >/dev/null 2>&1 || true
"$SDB" -s "$TV" shell 0 was_execute "$APP" | tail -1
