// Renders a sample arena (and 4x4 repeat checks of the floors) from assets/generated/tiles into art-drafts/tiles/ (gitignored).
const fs = require('fs'), path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const dir = path.join(__dirname, '..', 'assets', 'generated', 'tiles'), out = path.join(__dirname, '..', 'art-drafts', 'tiles');
const T = {}; for (const f of fs.readdirSync(dir)) T[f.replace('.png', '')] = decode(path.join(dir, f));
function hash(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const floorFor = (x, y) => { const h = hash(x, y), p = hash((x >> 1) + 97, (y >> 1) + 31); return p < 0.16 ? (h < 0.5 ? 'sand_cracked' : h < 0.8 ? 'sand_pebbles' : 'sand_a') : h < 0.7 ? 'sand_a' : 'sand_b'; };
const S = 2;
function canvas(w, h) { return { w: w * S, h: h * S, data: Buffer.alloc(w * S * h * S * 4) }; }
function blit(cv, name, tx, ty) {
  const t = T[name];
  for (let y = 0; y < 32 * S; y++) for (let x = 0; x < 32 * S; x++) {
    const i = ((y / S | 0) * 32 + (x / S | 0)) * 4, a = t.data[i + 3] / 255; if (!a) continue;
    const o = ((ty * 32 * S + y) * cv.w + tx * 32 * S + x) * 4;
    for (let k = 0; k < 3; k++) cv.data[o + k] = Math.round(t.data[i + k] * a + cv.data[o + k] * (1 - a));
    cv.data[o + 3] = 255;
  }
}
const W = 16, H = 11, cv = canvas(W * 32, H * 32);
const wall = (x, y) => x === 0 || y === 0 || x === W - 1 || y === H - 1;
let sandCount = 0, odd = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (wall(x, y)) { blit(cv, y + 1 < H && !wall(x, y + 1) || (y + 1 < H && y > 0 && x > 0 && x < W - 1 && !wall(x, y + 1)) ? 'wall_front' : 'wall_top', x, y); continue; }
  const f = floorFor(x, y); sandCount++; if (f !== 'sand_a' && f !== 'sand_b') odd++; blit(cv, f, x, y);
}
const obj = [['brazier', 1, 1], ['brazier', 14, 1], ['brazier', 1, 9], ['brazier', 14, 9], ['barricade', 5, 3], ['barricade', 6, 3], ['pillar', 4, 4], ['pillar', 11, 4], ['pillar', 4, 7], ['pillar', 11, 7], ['rubble', 7, 5], ['rubble', 8, 5], ['stairs', 1, 5], ['pit', 7, 8], ['water', 9, 2], ['water', 10, 2], ['mud', 3, 8], ['mud', 2, 8], ['bush', 12, 8], ['caltrops', 10, 7]];
for (const [n, x, y] of obj) { if (['water', 'mud'].includes(n)) blit(cv, n, x, y); else blit(cv, n, x, y); }
encode(cv, path.join(out, 'sample-arena.png'));
// 4x4 repeats
for (const n of ['sand_a', 'sand_b', 'sand_cracked', 'sand_pebbles', 'stone_paving', 'wall_top']) {
  const c = canvas(128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) blit(c, n, x, y); encode(c, path.join(out, 'repeat-' + n + '.png'));
}
console.log('floor squares', sandCount, 'cracked/pebbles', odd, (100 * odd / sandCount).toFixed(1) + '%');
