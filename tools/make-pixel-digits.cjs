// Digits for the pixel menu font (feedback 2026-12-24: 3, 5 and 8 looked alike in Pixelify Sans).
// Writes src/ui/fonts/PixelDigits.ttf and PixelDigitsBold.ttf: our own 5x7 digits on the same grid, height and widths as
// Pixelify Sans, which keeps the letters (skin.css uses these files for 0-9 only). Run: node tools/make-pixel-digits.cjs
const fs = require('fs'), path = require('path');
const DIGITS = [
  ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
];
const UPM = 1000, ASC = 920, DESC = -280, X0 = 65, Y0 = -7, STEP = 91; // Pixelify Sans' own numbers
const u16 = (...v) => Buffer.concat(v.map((n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n & 0xffff); return b; }));
const u32 = (...v) => Buffer.concat(v.map((n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }));
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);

/** `grow`: how far a pixel reaches past its cell to each side (a little, so corner-to-corner pixels join). */
function font(grow, weight, style) {
  const glyphs = [Buffer.alloc(0)], adv = [586], lsb = [0], boxes = [];
  let maxPts = 0, maxCont = 0;
  for (const rows of DIGITS) {
    const pts = [], ends = [];
    rows.forEach((row, r) => { for (const m of row.matchAll(/#+/g)) { // one box per run of pixels
      const x1 = X0 + m.index * STEP - grow, x2 = X0 + (m.index + m[0].length) * STEP + grow, y2 = Y0 + (7 - r) * STEP + 5, y1 = Y0 + (6 - r) * STEP - 5;
      pts.push([x1, y1], [x1, y2], [x2, y2], [x2, y1]); ends.push(pts.length - 1);
    } });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const delta = (a) => a.map((v, i) => v - (i ? a[i - 1] : 0));
    const flags = Buffer.alloc(pts.length, 0x01); flags[0] |= 0x40; // on the curve; boxes may overlap
    glyphs.push(pad(Buffer.concat([u16(ends.length, ...box), u16(...ends), u16(0), flags, u16(...delta(xs)), u16(...delta(ys))])));
    adv.push(rows[0].length === 3 ? 404 : 586); lsb.push(box[0]); boxes.push(box);
    maxPts = Math.max(maxPts, pts.length); maxCont = Math.max(maxCont, ends.length);
  }
  const loca = [0]; for (const g of glyphs) loca.push(loca[loca.length - 1] + g.length);
  const B = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...boxes.map((b) => b[i])));
  const n = glyphs.length, names = [[1, 'Pathfinder Arena Digits'], [2, style], [3, `Pathfinder Arena Digits ${style}`], [4, `Pathfinder Arena Digits ${style}`], [5, 'Version 1.0'], [6, `PathfinderArenaDigits-${style}`]];
  const strs = names.map(([, s]) => Buffer.from(s, 'utf16le').swap16());
  let off = 0;
  const nameT = Buffer.concat([u16(0, names.length, 6 + 12 * names.length), ...names.map(([id], i) => { const r = u16(3, 1, 0x409, id, strs[i].length, off); off += strs[i].length; return r; }), ...strs]);
  const cmapSub = u16(4, 32, 0, 4, 4, 1, 0, 0x39, 0xffff, 0, 0x30, 0xffff, 1 - 0x30, 1, 0, 0);
  const T = {
    'OS/2': Buffer.concat([u16(4, 560, weight, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), u32(1, 0, 0, 0), Buffer.from('PFAR'), u16(weight > 500 ? 0x20 : 0x40, 0x30, 0x39, ASC, DESC, 0, 922, 289), u32(1, 0), u16(480, 700, 0, 0x20, 1)]),
    cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), cmapSub]),
    glyf: Buffer.concat(glyphs),
    head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(0x000b, UPM), Buffer.alloc(16), u16(...B, weight > 500 ? 1 : 0, 6, 2, 1, 0)]),
    hhea: Buffer.concat([u32(0x10000), u16(ASC, DESC, 0, 586, 0, 0, B[2], 1, 0, 0, 0, 0, 0, 0, 0, n)]),
    hmtx: u16(...adv.flatMap((a, i) => [a, lsb[i]])),
    loca: u32(...loca),
    maxp: Buffer.concat([u32(0x10000), u16(n, maxPts, maxCont, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: nameT,
    post: u32(0x30000, 0, 0, 0, 0, 0, 0, 0),
  };
  const sum = (b) => { let s = 0; const p = pad(b); for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
  const tags = Object.keys(T).sort(), k = Math.floor(Math.log2(tags.length)), sr = 16 * 2 ** k;
  let at = 12 + 16 * tags.length, headAt = 0;
  const dir = [u32(0x10000), u16(tags.length, sr, k, tags.length * 16 - sr)];
  for (const t of tags) { if (t === 'head') headAt = at; dir.push(Buffer.from(t.padEnd(4)), u32(sum(T[t]), at, T[t].length)); at += pad(T[t]).length; }
  const out = Buffer.concat([...dir, ...tags.map((t) => pad(T[t]))]);
  out.writeUInt32BE((0xb1b0afba - sum(out)) >>> 0, headAt + 8);
  return out;
}
const dir = path.join(__dirname, '..', 'src', 'ui', 'fonts');
fs.writeFileSync(path.join(dir, 'PixelDigits.ttf'), font(5, 400, 'Regular'));
fs.writeFileSync(path.join(dir, 'PixelDigitsBold.ttf'), font(28, 700, 'Bold'));
