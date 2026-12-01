#!/usr/bin/env -S uv run --quiet --script
# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["kokoro-onnx>=0.4", "soundfile"]
# ///
"""WINQPen's local voice: Kokoro (82M, onnx), free and offline. A draft voice: good for review, not a master.

  uv run --script tools/tts_kokoro.py <jobs.json>     # [[text, out.wav], ...]; the model loads once for all of them

voice.mjs calls this. The model is not in the repo (~350 MB): put kokoro-v1.0.onnx and voices-v1.0.bin in
~/.cache/winqpen/kokoro (or WINQPEN_KOKORO_DIR), from github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0.
Voice am_michael at 0.95 speed.
"""
import json
import os
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

MODEL = Path(os.environ.get("WINQPEN_KOKORO_DIR") or Path.home() / ".cache" / "winqpen" / "kokoro")
VOICE, SPEED = "am_michael", 0.95

jobs = json.loads(Path(sys.argv[1]).read_text())
if not (MODEL / "kokoro-v1.0.onnx").exists():
    raise SystemExit(f"no Kokoro model in {MODEL}: run npm run setup -- --voice, or download kokoro-v1.0.onnx and voices-v1.0.bin from "
                     "github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0")
k = Kokoro(str(MODEL / "kokoro-v1.0.onnx"), str(MODEL / "voices-v1.0.bin"))
for text, out in jobs:
    audio, sr = k.create(text, voice=VOICE, speed=SPEED, lang="en-us")
    sf.write(out, audio, sr)
    print(f"  kokoro  {text[:60]}")
