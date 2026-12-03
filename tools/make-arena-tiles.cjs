// Turns the Ideogram tile sheet (cut into 128 px cells by a System.Drawing step) into 32x32 palette-quantized game tiles.
// Usage: node tools/make-arena-tiles.cjs <raw.png> <raw_mud.png> <raw_wallface.png> <raw_walltop.png> <raw_water.png> <outDir>
const fs = require('fs'), path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const [rawF, mudF, faceF, topF, waterF, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const PAL = ['#14121f', '#1e2433', '#2f3a52', '#3d4560', '#5b6378', '#6f7587', '#8a90a3', '#b4b9c8',
  '#7a5a3a', '#a9814f', '#c8a96a', '#e6d39a', '#4a3322', '#6b4a2c', '#8b5e34', '#5a3a22',
  '#2bb3a8', '#7fe0d0', '#c8433a', '#ff7a59', '#8a2a2a', '#b8862f', '#f2c14e', '#ffe9a0',
  '#1d4f9a', '#2f7fd0', '#4f9fe8', '#a9d1ff', '#4c9a4a', '#9fd36b', '#2f6a35', '#1a3d24', '#ffffff'].map(hex);
const SAND = ['#7a5a3a', '#a9814f', '#c8a96a', '#e6d39a'].map(hex);
const MUD = ['#4a3322', '#6b4a2c', '#8b5e34', '#a9814f'].map(hex), STONE = ['#a9814f', '#c8a96a', '#e6d39a', '#f3e6c0'].map(hex);
const ramp = (R, T) => (r, g, b) => { const l = 0.3 * r + 0.59 * g + 0.11 * b; return R[l < T[0] ? 0 : l < T[1] ? 1 : l < T[2] ? 2 : 3]; };
const RAMPS = { sand: ramp(SAND, [100, 150, 200]), mud: ramp(MUD, [60, 95, 130]), sandstone: ramp(STONE, [120, 175, 215]) };
const raw = decode(rawF);
const cell = (r, c) => { const d = Buffer.alloc(128 * 128 * 4); for (let y = 0; y < 128; y++) raw.data.copy(d, y * 512, ((r * 128 + y) * 512 + c * 128) * 4, ((r * 128 + y) * 512 + c * 128 + 128) * 4); return d; };
const hsv = (r, g, b) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let h = 0; if (d) { h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, M ? d / M : 0, M / 255]; };
const nearest = (r, g, b) => { let best = 0, bd = 1e9; PAL.forEach((p, i) => { const d = 2 * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + 3 * (b - p[2]) ** 2; if (d < bd) { bd = d; best = i; } }); return PAL[best]; };
const sandRamp = (r, g, b) => { const l = 0.3 * r + 0.59 * g + 0.11 * b; return SAND[l < 100 ? 0 : l < 150 ? 1 : l < 200 ? 2 : 3]; };
// make a 128 px tile seamless: blend with its half-shifted copy, weight 0 on the edges
function seamless(d) {
  const o = Buffer.alloc(d.length);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const w = Math.sin(Math.PI * (x + 0.5) / 128) * Math.sin(Math.PI * (y + 0.5) / 128), wq = w * w;
    const i = (y * 128 + x) * 4, j = (((y + 64) % 128) * 128 + (x + 64) % 128) * 4;
    for (let k = 0; k < 3; k++) o[i + k] = Math.round(d[i + k] * wq + d[j + k] * (1 - wq));
    o[i + 3] = 255;
  }
  return o;
}
// object tiles: remove the orange background (flood from the border); darker orange next to objects becomes a soft shadow
function key(d) {
  const cls = new Uint8Array(128 * 128); // 0 object, 1 bg, 2 shadow
  const isBg = (i) => { const [h, s, v] = hsv(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); if (h > 18 && h < 55 && s > 0.45 && v > 0.35) return v > 0.78 ? 1 : 2; return 0; };
  const seen = new Uint8Array(128 * 128), st = [];
  const push = (x, y) => { const i = y * 128 + x; if (x < 0 || y < 0 || x > 127 || y > 127 || seen[i]) return; const c = isBg(i); if (!c) return; seen[i] = 1; cls[i] = c; st.push(i); };
  for (let k = 0; k < 128; k++) { push(k, 0); push(k, 127); push(0, k); push(127, k); }
  while (st.length) { const i = st.pop(), x = i % 128, y = (i / 128) | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  return cls;
}
function down(d, cls, mode) {
  const out = Buffer.alloc(32 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let n = 0, sh = 0, cl = 0, r = 0, g = 0, b = 0;
    for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) {
      const i = (y * 4 + yy) * 128 + x * 4 + xx, c = cls ? cls[i] : 0;
      if (c === 1) cl++; else if (c === 2) sh++; else { n++; r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; }
    }
    const o = (y * 32 + x) * 4;
    if (n >= 8) {
      r /= n; g /= n; b /= n;
      const c = (() => { const [h, sat] = hsv(r, g, b); if (mode === 'mud') return RAMPS.mud(r, g, b); if (mode === 'sandstone') return h > 20 && h < 60 && sat > 0.2 ? RAMPS.sandstone(r, g, b) : nearest(r, g, b); return mode === 'sand' && h > 18 && h < 55 && sat > 0.4 ? sandRamp(r, g, b) : nearest(r, g, b); })();
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
    } else if (n + sh >= 8) { out[o] = 20; out[o + 1] = 18; out[o + 2] = 31; out[o + 3] = 90; }
  }
  return out;
}
const shift = (d, dx, dy, flip) => { const o = Buffer.alloc(d.length); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const sx = (flip ? 127 - x : x), i = (y * 128 + x) * 4, j = (((y + dy) % 128) * 128 + (sx + dx) % 128) * 4; d.copy(o, i, j, j + 4); } return o; };
const tiles = {};
const sandA = seamless(cell(0, 0));
tiles.sand_a = down(sandA, null, 'sand');
tiles.sand_b = down(shift(sandA, 53, 29, true), null, 'sand');
tiles.sand_pebbles = down(seamless(cell(0, 1)), null, 'sand');
tiles.sand_cracked = down(seamless(cell(0, 2)), null, 'sand');
const stone = seamless(cell(0, 3)); for (let i = 0; i < stone.length; i += 4) for (let k = 0; k < 3; k++) stone[i + k] *= 0.78;
tiles.stone_paving = down(stone, null);
tiles.water = down(seamless(decode(waterF).data), null);
tiles.mud = down(seamless(decode(mudF).data), null, 'mud');
tiles.wall_front = down(decode(faceF).data, null, 'sandstone');
tiles.wall_top = down(decode(topF).data, null, 'sandstone');
for (const [name, r, c] of [['pillar', 2, 0], ['barricade', 2, 1], ['brazier', 2, 2], ['rubble', 2, 3], ['stairs', 3, 0], ['bush', 3, 1], ['caltrops', 3, 2], ['pit', 3, 3]]) {
  const d = cell(r, c); tiles[name] = down(d, key(d));
}
for (const [n, d] of Object.entries(tiles)) encode({ w: 32, h: 32, data: d }, path.join(outDir, n + '.png'));
console.log(Object.keys(tiles).join(' '));
