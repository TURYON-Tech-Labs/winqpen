// A QR code for a short link, so a phone opens it by pointing its camera (tools/serve.mjs prints the remote's).
// Byte mode, error correction L, versions 1 to 9 (up to 230 bytes): enough for a link with a token. No dependencies.
// qr(text) -> rows of booleans (true: dark); terminal(text) -> the code drawn with half blocks, dark on light.

import { pathToFileURL } from 'node:url'

const L = [, [26, 7, 1], [44, 10, 1], [70, 15, 1], [100, 20, 1], [134, 26, 1], [172, 18, 2], [196, 20, 2], [242, 24, 2], [292, 30, 2]]      // per version: codewords, EC per block, blocks
const ALIGN = [, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]]
const EXP = new Array(512), LOG = new Array(256)
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)

function ecc(data, n) {      // Reed-Solomon: the remainder of data * x^n divided by the generator of degree n
  let g = [1]
  for (let i = 0; i < n; i++) { const next = new Array(g.length + 1).fill(0); g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]) }); g = next }
  const r = data.concat(new Array(n).fill(0))
  for (let i = 0; i < data.length; i++) { const c = r[i]; if (c) for (let j = 1; j < g.length; j++) r[i + j] ^= mul(g[j], c) }
  return r.slice(data.length)
}
const bch = (v, poly, bits) => { let r = v << bits; const top = Math.floor(Math.log2(poly)); for (let i = Math.floor(Math.log2(r)); i >= top; i--) if (r >> i & 1) r ^= poly << (i - top); return v << bits | r }
const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => (r * c) % 2 + (r * c) % 3 === 0, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0]

export function qr(text, force) {      // force: a mask number, for the check below
  const bytes = [...Buffer.from(text, 'utf8')], ver = L.findIndex((v) => v && (v[0] - v[1] * v[2]) * 8 >= 12 + bytes.length * 8)
  if (ver < 1) throw new Error('qr: text too long for versions 1 to 9')
  const [total, ecn, blocks] = L[ver], dataN = total - ecn * blocks, size = ver * 4 + 17
  // the bit stream: mode 0100, an 8-bit count, the bytes, a terminator, then padding
  const bits = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1) }
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, dataN * 8 - bits.length)); while (bits.length % 8) bits.push(0)
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  for (let p = 0; data.length < dataN; p++) data.push(p % 2 ? 0x11 : 0xec)
  const per = dataN / blocks, bs = Array.from({ length: blocks }, (_, b) => data.slice(b * per, (b + 1) * per)), es = bs.map((b) => ecc(b, ecn))
  const words = []; for (let i = 0; i < per; i++) bs.forEach((b) => words.push(b[i])); for (let i = 0; i < ecn; i++) es.forEach((e) => words.push(e[i]))

  // the fixed patterns; fn marks the modules data may not use
  const m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false))
  const set = (r, c, d) => { m[r][c] = d; fn[r][c] = true }
  const finder = (r0, c0) => { for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { const R = r0 + r, C = c0 + c; if (R < 0 || C < 0 || R >= size || C >= size) continue; set(R, C, r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))) } }
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0)
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  // alignment patterns: every centre pair, but those on the finders
  const A = ALIGN[ver]; A.forEach((r) => A.forEach((c) => { if (r < 9 && (c < 9 || c > size - 10) || r > size - 10 && c < 9) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(r + y, c + x, Math.max(Math.abs(y), Math.abs(x)) !== 1) }))
  set(size - 8, 8, true)      // the dark module
  for (let i = 0; i < 9; i++) { fn[8][i] = fn[i][8] = true } for (let i = 0; i < 8; i++) { fn[8][size - 1 - i] = fn[size - 1 - i][8] = true }      // format info, written later
  if (ver >= 7) { const v = bch(ver, 0x1f25, 12); for (let i = 0; i < 18; i++) { const d = !!(v >> i & 1), a = Math.floor(i / 3), b = size - 11 + i % 3; set(a, b, d); set(b, a, d) } }

  // the data, two columns at a time, up and down from the bottom right, around the timing column
  let k = 0; const at = []
  for (let c = size - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < size; i++) { const r = up ? size - 1 - i : i; for (const cc of [c, c - 1]) if (!fn[r][cc]) at.push([r, cc]) } }
  at.forEach(([r, c]) => { m[r][c] = k < words.length * 8 && !!(words[k >> 3] >> (7 - (k & 7)) & 1); k++ })

  const format = (mk) => { const f = bch(1 << 3 | mk, 0x537, 10) ^ 0x5412, out = m.map((row) => row.slice())      // L is 01
    for (const [r, c] of at) if (MASKS[mk](r, c)) out[r][c] = !out[r][c]
    for (let i = 0; i < 15; i++) { const d = !!(f >> i & 1)
      if (i < 6) out[i][8] = d; else if (i < 8) out[i + 1][8] = d; else out[size - 15 + i][8] = d
      if (i < 8) out[8][size - 1 - i] = d; else if (i < 9) out[8][15 - i] = d; else out[8][14 - i] = d }
    return out }
  const penalty = (g) => {      // the standard's four rules: runs, 2x2 blocks, finder look-alikes, balance
    let p = 0, dark = 0; const line = (get) => { for (let a = 0; a < size; a++) { let run = 1; for (let b = 1; b <= size; b++) { if (b < size && get(a, b) === get(a, b - 1)) run++; else { if (run >= 5) p += run - 2; run = 1 } } } }
    line((a, b) => g[a][b]); line((a, b) => g[b][a])
    for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) { const d = g[r][c]; if (d === g[r][c + 1] && d === g[r + 1][c] && d === g[r + 1][c + 1]) p += 3 }
    const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], rev = pat.slice().reverse()
    for (let a = 0; a < size; a++) for (let b = 0; b + 11 <= size; b++) for (const get of [(i) => g[a][b + i], (i) => g[b + i][a]]) if (pat.every((x, i) => !!x === get(i)) || rev.every((x, i) => !!x === get(i))) p += 40
    g.forEach((row) => row.forEach((d) => { if (d) dark++ })); return p + 10 * Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5)
  }
  if (force !== undefined) return format(force)
  let best = null; for (let mk = 0; mk < 8; mk++) { const g = format(mk), s = penalty(g); if (!best || s < best.s) best = { g, s } }
  return best.g
}

export function terminal(text) {      // two rows of modules per line; a quiet zone of 2; black on white whatever the terminal's colours
  const g = qr(text), q = 2, n = g.length + 2 * q, dark = (r, c) => r >= q && c >= q && r < n - q && c < n - q && g[r - q][c - q]
  const lines = []
  for (let r = 0; r < n; r += 2) { let s = ''; for (let c = 0; c < n; c++) s += `\x1b[${dark(r, c) ? 30 : 97};${dark(r + 1, c) ? 40 : 107}m▀`; lines.push(s + '\x1b[0m') }
  return lines.join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(terminal(process.argv[2] || 'https://turyon-tech-labs.github.io/winqpen/'))
