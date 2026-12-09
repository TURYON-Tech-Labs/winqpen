// WINQPen's objects: drawn things that are data, not code, kept out of the core (winqpen.js) so the library grows
// without touching layout or bumping the core's version. Load it after winqpen.js; without it a story still draws, and
// each name it would have known is a box with its label (lint says so). The Rust port reads this same file.
//
// An object is drawn in a 100 x 100 box: `d` is SVG path data in the thing's own ink, `dim` and `hot` path data in
// those inks, and `o` its circles, [cx, cy, r] or [cx, cy, r, 'dim' | 'hot']. Drawn in that order: d, o, dim, hot.
// Paths take M L H V Q C Z (absolute or relative) and no arcs (a circle is `o`). Generic: none may look like a
// company's mark. Where they came from: agent to binary, the first morning brief (0.12.0); sandbox to molecule, every
// noun named in two briefs or more from 2026-10-09 to 11-29 (0.13.0); drone to money, the Hacker News digest of
// 2026-12-07 (0.15.0).
//
// What the call below is given is strict JSON (double quotes, no comments): winqpen-rs parses it as JSON.
WINQPen.addObjects(
{
  "agent": {"d": "M18 34 H82 V84 H18 Z M50 34 V18 M10 50 V68 M90 50 V68", "o": [[50, 13, 5], [37, 55, 7, "hot"], [63, 55, 7, "hot"]], "dim": "M38 72 H62"},
  "model": {"o": [[14, 20, 9], [14, 50, 9], [14, 80, 9], [50, 20, 9], [50, 50, 9], [50, 80, 9], [86, 34, 9], [86, 66, 9]], "dim": "M23 20 L41 20 M23 20 L41 50 M23 20 L41 80 M23 50 L41 20 M23 50 L41 50 M23 50 L41 80 M23 80 L41 20 M23 80 L41 50 M23 80 L41 80 M59 20 L77 34 M59 50 L77 34 M59 80 L77 34 M59 20 L77 66 M59 50 L77 66 M59 80 L77 66"},
  "file": {"d": "M22 6 H62 L80 24 V94 H22 Z M62 6 V24 H80", "dim": "M32 36 H66 M32 46 H66", "hot": "M12 60 H60 V80 H12 Z"},
  "terminal": {"d": "M6 16 H94 V84 H6 Z M6 30 H94", "hot": "M18 44 L30 54 L18 64", "dim": "M38 64 H58"},
  "repo": {"o": [[30, 18, 8], [30, 82, 8], [72, 34, 8]], "d": "M30 26 V74 M72 42 Q72 64 30 66"},
  "window": {"d": "M6 12 H94 V88 H6 Z M6 28 H94", "dim": "M16 42 H50 M16 54 H84 M16 66 H72 M16 78 H60"},
  "binary": {"d": "M14 10 H86 V90 H14 Z M28 25 L32 22 V40 M64 25 L68 22 V40 M46 60 L50 57 V75", "o": [[50, 31, 7], [32, 66, 7], [68, 66, 7]]},
  "sandbox": {"d": "M32 34 H68 V66 H32 Z", "dim": "M6 10 L15 10 M21 10 L30 10 M36 10 L45 10 M51 10 L60 10 M66 10 L75 10 M81 10 L90 10 M94 10 L94 19 M94 25 L94 34 M94 40 L94 49 M94 55 L94 64 M94 70 L94 79 M94 85 L94 90 M94 90 L85 90 M79 90 L70 90 M64 90 L55 90 M49 90 L40 90 M34 90 L25 90 M19 90 L10 90 M6 90 L6 81 M6 75 L6 66 M6 60 L6 51 M6 45 L6 36 M6 30 L6 21 M6 15 L6 10", "hot": "M42 50 H58"},
  "robot": {"d": "M18 92 H62 M28 92 V84 H52 V92 M40 76 L28 44 M28 44 L64 24 M71 20 L86 12 L93 19 M71 28 L86 36 L93 29", "o": [[40, 76, 8], [28, 44, 7], [64, 24, 7]]},
  "gpu": {"d": "M6 28 H94 V74 H6 Z M16 74 V84 M28 74 V84 M40 74 V84 M52 74 V84", "o": [[30, 51, 14], [70, 51, 14]], "hot": "M30 51 V40 M70 51 V40"},
  "browser": {"d": "M6 12 H94 V88 H6 Z M6 30 H94", "dim": "M30 16 H88 V25 H30 Z M18 44 H82 M18 56 H82 M18 68 H60", "hot": "M18 21 L12 21 M15 17 L11 21 L15 25"},
  "shield": {"d": "M50 6 L88 20 V48 Q88 80 50 96 Q12 80 12 48 V20 Z", "dim": "M50 18 V84"},
  "check": {"o": [[50, 50, 40]], "hot": "M30 52 L44 66 L72 36"},
  "certificate": {"d": "M6 14 H94 V70 H6 Z", "dim": "M18 28 H82 M18 40 H70 M18 52 H48", "o": [[72, 64, 12, "hot"]], "hot": "M64 74 L60 94 L70 88 L80 94 L78 74"},
  "badge": {"d": "M8 22 H92 V84 H8 Z M40 22 V12 H60 V22 M16 74 Q30 56 44 74", "o": [[30, 46, 10]], "dim": "M54 42 H84 M54 54 H84 M54 66 H74"},
  "coin": {"o": [[50, 50, 42]], "hot": "M62 36 Q50 28 40 36 Q34 44 50 50 Q66 56 60 64 Q50 72 38 64 M50 22 V78"},
  "bug": {"d": "M50 30 Q74 30 74 60 Q74 92 50 92 Q26 92 26 60 Q26 30 50 30 Z M26 50 L10 42 M26 62 L8 62 M28 76 L12 86 M74 50 L90 42 M74 62 L92 62 M72 76 L88 86 M45 14 L38 4 M55 14 L62 4", "o": [[50, 21, 9]], "dim": "M50 30 V92"},
  "board": {"d": "M6 18 H94 V82 H6 Z M38 34 H62 V58 H38 Z", "dim": "M62 46 H84 M16 46 H38 M50 58 V72 M14 74 H20 M26 74 H32 M68 74 H74 M80 74 H86", "hot": "M80 28 H86"},
  "router": {"o": [[34, 50, 12]], "d": "M4 50 H22 M45 45 L84 20 M46 50 H86 M45 55 L84 80 M75 18 L86 19 L81 29 M78 44 L88 50 L78 56 M75 82 L86 81 L81 71"},
  "power": {"d": "M58 4 L22 56 H48 L40 96 L78 40 H52 Z"},
  "clock": {"o": [[50, 56, 38]], "d": "M50 56 V32 M50 56 L66 66 M42 8 H58 M50 8 V18", "dim": "M50 24 V28 M82 56 H78 M50 88 V84 M18 56 H22"},
  "search": {"o": [[42, 42, 28]], "d": "M62 62 L90 90", "dim": "M28 36 Q32 26 42 24"},
  "package": {"d": "M50 8 L90 28 V72 L50 92 L10 72 V28 Z M10 28 L50 48 L90 28 M50 48 V92", "dim": "M30 18 L70 38"},
  "plug": {"d": "M28 40 H72 V64 Q72 82 50 82 Q28 82 28 64 Z M40 40 V18 M60 40 V18 M50 82 V98"},
  "editor": {"d": "M6 12 H94 V88 H6 Z M6 26 H94 M28 26 V88", "dim": "M12 38 H22 M12 48 H22 M12 58 H22 M36 40 H62 M42 50 H78 M42 60 H70 M36 70 H56", "hot": "M64 66 V78"},
  "api": {"d": "M36 12 Q24 12 24 24 V40 Q24 50 12 50 Q24 50 24 60 V76 Q24 88 36 88 M64 12 Q76 12 76 24 V40 Q76 50 88 50 Q76 50 76 60 V76 Q76 88 64 88", "hot": "M40 50 H60 M53 43 L60 50 L53 57"},
  "globe": {"o": [[50, 50, 42]], "d": "M8 50 H92 M50 8 Q20 50 50 92 Q80 50 50 8", "dim": "M16 30 H84 M16 70 H84"},
  "molecule": {"o": [[28, 28, 11, "hot"], [72, 32, 11], [48, 70, 11], [84, 80, 9]], "d": "M39 29 L61 31 M33 38 L44 60 M66 42 L54 61 M59 72 L75 77"},
  "drone": {"d": "M36 46 H64 V62 H36 Z M36 52 L12 44 M64 52 L88 44 M12 44 V38 M88 44 V38 M2 38 H22 M78 38 H98 M42 62 L36 76 H28 M58 62 L64 76 H72", "dim": "M30 36 L40 46 M70 36 L60 46 M22 30 H38 M62 30 H78", "o": [[50, 54, 4, "hot"]]},
  "kernel": {"o": [[50, 50, 44], [50, 50, 28, "dim"], [50, 50, 12, "hot"]]},
  "owl": {"d": "M30 30 Q50 10 70 30 Q86 50 74 80 Q50 96 26 80 Q14 50 30 30 Z M30 30 L26 16 L40 26 M70 30 L74 16 L60 26", "o": [[40, 44, 9], [60, 44, 9], [40, 44, 3, "hot"], [60, 44, 3, "hot"]], "dim": "M22 62 Q50 74 78 62 L80 84 Q50 96 20 84 Z", "hot": "M47 54 L50 60 L53 54"},
  "truck": {"d": "M6 30 H62 V72 H6 Z M62 44 H80 L94 58 V72 H62", "o": [[24, 80, 9], [78, 80, 9]], "dim": "M68 48 H79 L87 58 H68 Z"},
  "book": {"d": "M50 22 Q30 12 8 18 V82 Q30 76 50 86 Q70 76 92 82 V18 Q70 12 50 22 Z M50 22 V86", "dim": "M16 32 Q30 28 42 34 M16 46 Q30 42 42 48 M58 34 Q70 28 84 32 M58 48 Q70 42 84 46"},
  "ship": {"d": "M6 58 H94 L80 82 H20 Z M30 58 V40 H66 V58 M54 40 V24 H64 V40", "dim": "M4 92 Q14 86 24 92 Q34 98 44 92 Q54 86 64 92 Q74 98 84 92 Q90 88 96 92"},
  "bank": {"d": "M8 34 L50 10 L92 34 Z M8 84 H92 M12 92 H88 M20 42 V80 M40 42 V80 M60 42 V80 M80 42 V80", "dim": "M8 40 H92"},
  "galaxy": {"d": "M50 50 Q60 42 52 34 Q36 28 32 46 Q30 70 54 72 Q82 70 84 46 Q82 14 48 12", "o": [[50, 50, 4, "hot"], [14, 80, 2, "dim"], [88, 84, 3, "dim"], [20, 20, 2, "dim"], [86, 16, 2, "dim"]]},
  "money": {"d": "M38 20 L30 8 H70 L62 20 Z M38 20 Q8 46 14 74 Q18 92 50 92 Q82 92 86 74 Q92 46 62 20", "hot": "M58 48 Q50 42 42 48 Q38 56 50 60 Q62 64 58 72 Q50 78 42 72 M50 40 V82"}
}
);
