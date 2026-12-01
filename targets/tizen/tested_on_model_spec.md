# Tested on: Samsung UA55TU8000KBXL

The TV every number in this folder was measured on. It is a mid-range 2020 set with a slow ARMv7 CPU and an old
browser engine, so it makes a good worst case: what plays smoothly here should play smoothly on newer Samsung TVs.

## The model

| | |
|---|---|
| Model | UA55TU8000KBXL, as reported by `sdb devices` |
| Series | TU8000, "Crystal UHD" 4K, 2020 |
| Name | UA (Asia/India market) · 55 (inches) · T (2020) · U8000 (series) · K…BXL (Indian variant) |
| Region | India (PAL, 50 Hz broadcast) |
| Panel | 55", 3840×2160, native 60 Hz. "Motion Rate 100/120" is frame interpolation for video, not a faster panel. |

## What the TV reports (measured 2026-12-01)

| | | Source |
|---|---|---|
| Platform | Tizen 5.5 (product version 4.0) | `sdb capability` |
| Profile | tv-samsung | `sdb capability` |
| CPU | armv7, 32-bit | `sdb capability` |
| Web engine | Chromium 69 (69.0.3497.106) | user agent: `Mozilla/5.0 (SMART-TV; LINUX; Tizen 5.5) AppleWebKit/537.36 (KHTML, like Gecko) 69.0.3497.106/5.5 TV Safari/537.36` |
| App viewport | 1920×1080, devicePixelRatio 1 (scaled up to the 4K panel) | `probe.mjs` |
| sdbd | 2.2.31, no root | `sdb capability` |

## What it means for WINQPen

| | |
|---|---|
| Refresh of the web/app layer | **50 Hz**, so 50 fps is the ceiling. An idle page ticks at 60, but any change on screen presents at 50. |
| Video layer (AVPlay, Prime's films) | separate from the web layer and follows the content's own rate. It does not apply to the pen, which is drawn with WebGL. |
| JavaScript | ES2017 at most: no optional chaining, no `??`, no `Array.prototype.at`. `flatMap` is fine. |
| CSS missing | `min()`/`max()`, `aspect-ratio`, `inset`, `:has()`. tv.js adds a layout that avoids them. |
| `<audio>` with a `blob:` URL | never loads and reports no error. Fixed in 0.13.1 (`WINQPen.voice` falls back to the file's own URL). |
| `audio.currentTime` | moves only every 100 to 120 ms. Fixed in 0.13.2 (the clock runs on between updates). |
| WebGL | WebGL 1. `alpha:false, antialias:false`. The pen's JavaScript costs about 1.4 ms a frame. |
| Remote | keys need `tizen.tvinputdevice.registerKey` (the `tv.inputdevice` privilege). Back is keyCode 10009. |

## Connection

TV at `<tv-ip>:26101` in Developer Mode, a signing profile made with your Samsung certificate. Override them
with `WINQPEN_TV` and `WINQPEN_TIZEN_PROFILE`.
