#!/bin/sh
# The player as a Samsung TV app: copy what player.html reads into dist/tizen, add tv.js, package, sign, install, start.
#   targets/tizen/build.sh [tv-ip:port] [signing-profile]        --pack-only as the first argument: build the .wgt, no TV
# Needs the Tizen tools (the VS Code "Tizen" extension puts tz and sdb in ~/.tizen-extension-platform), a signing
# profile made with your Samsung certificate, and the TV in Developer Mode with this Mac's IP. See README.md.
set -e
TV="${1:-${WINQPEN_TV:-<tv-ip>:26101}}"; PROFILE="${2:-${WINQPEN_TIZEN_PROFILE:-<signing-profile>}}"
TOOLS="${TIZEN_TOOLS:-$HOME/.tizen-extension-platform/server/sdktools/data/tools}"; TZ="$TOOLS/tizen-core/tz"; SDB="$TOOLS/sdb"
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"; OUT="$ROOT/dist/tizen"; APP=WINQPenPly.Player

rm -rf "$OUT"; mkdir -p "$OUT/app"
cp -R "$ROOT/winqpen.js" "$ROOT/fonts" "$ROOT/gallery" "$HERE/tv.js" "$HERE/icon.png" "$OUT/app/"
rm -f "$OUT/app/gallery/"*.now.png
VERSION=$(node -p "require('$ROOT/package.json').version")
sed "s/version=\"[0-9.]*\" viewmodes/version=\"$VERSION\" viewmodes/" "$HERE/config.xml" > "$OUT/app/config.xml"
sed 's#<script src="winqpen.js"></script>#<script src="tv.js"></script><script src="winqpen.js"></script>#' "$ROOT/player.html" > "$OUT/app/player.html"
grep -q 'src="tv.js"' "$OUT/app/player.html" || { echo "player.html no longer loads winqpen.js the way build.sh expects"; exit 1; }
(cd "$OUT/app" && zip -qr -X "$OUT/base.wgt" . -x '.*')
"$TZ" pack -t wgt -s "$PROFILE" -b "$OUT/base.wgt" -o "$OUT/WINQPen.wgt" | tail -1
[ "$1" = "--pack-only" ] && { echo "$OUT/WINQPen.wgt"; exit 0; }
"$SDB" connect "$TV" >/dev/null
"$TZ" install -p "$OUT/WINQPen.wgt" -e "$TV" | tail -2
"$SDB" -s "$TV" shell 0 kill "${APP%%.*}" >/dev/null 2>&1 || true
"$SDB" -s "$TV" shell 0 was_execute "$APP" | tail -1
