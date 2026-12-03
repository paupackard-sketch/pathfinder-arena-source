// Polish pass over the arena tiles made by make-arena-tiles.cjs (run it AFTER that script; safe to run again).
// Redraws by hand: sand_pebbles (round outlined pebbles), wall_front (sandstone cap + bricks), barricade (full width);
// adds a 2-step warm glow around the brazier flame. Usage: node tools/polish-arena-tiles.cjs [tilesDir]
const path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const dir = process.argv[2] || path.join(__dirname, '..', 'assets', 'generated', 'tiles');
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const load = (n) => decode(path.join(dir, n + '.png'));
const save = (n, img) => encode(img, path.join(dir, n + '.png'));
const put = (img, x, y, c, a = 255) => { if (x < 0 || y < 0 || x > 31 || y > 31) return; const i = (y * 32 + x) * 4; const h = hex(c); img.data[i] = h[0]; img.data[i + 1] = h[1]; img.data[i + 2] = h[2]; img.data[i + 3] = a; };

// --- pebbles: sand_a with 5 round pebbles (dark outline, 3 shades, highlight, ground shadow)
{
  const img = load('sand_a');
  const pebbles = [[9, 9, 4.2, 3.4], [23, 15, 3.2, 2.6], [12, 24, 3.6, 2.8]];
  for (const [cx, cy, rx, ry] of pebbles) {
    const inside = (x, y) => ((x - cx) / (rx + 0.2)) ** 2 + ((y - cy) / (ry + 0.2)) ** 2 <= 1;
    for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 3); y++) for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 3); x++) {
      if (!inside(x, y) && inside(x - 1, y - 1) && !inside(x - 1, y) ) put(img, x, y, '#7a5a3a'); // ground shadow, down-right
    }
    const pts = [];
    for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) if (inside(x, y)) pts.push([x, y]);
    const has = (x, y) => inside(x, y);
    for (const [x, y] of pts) {
      const edge = !has(x - 1, y) || !has(x + 1, y) || !has(x, y - 1) || !has(x, y + 1);
      const t = ((x - cx) + (y - cy)) / (rx + ry);
      put(img, x, y, edge ? '#2f3a52' : t > 0.15 ? '#5b6378' : '#8a90a3');
    }
    put(img, Math.round(cx - rx / 2), Math.round(cy - ry / 2), '#d4d8e4');
    put(img, Math.round(cx - rx / 2) + 1, Math.round(cy - ry / 2), '#b4b9c8');
  }
  save('sand_pebbles', img);
}

// --- wall_front: light sandstone cap on top, sandstone brick face below (same family as wall_top)
{
  const img = { w: 32, h: 32, data: Buffer.alloc(32 * 32 * 4) };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let c;
    if (y < 2) c = '#f3e6c0';
    else if (y < 7) c = ((y < 4 ? x + 8 : x) % 16 === 0) ? '#c8a96a' : '#e6d39a'; // cap with a couple of joints
    else if (y === 7) c = '#c8a96a';
    else if (y === 8) c = '#4a3322'; // shadow line under the cap
    else {
      const row = Math.floor((y - 9) / 7), ry = (y - 9) % 7, off = row % 2 ? 8 : 0;
      const bx = (x + off) % 16;
      if (ry === 6) c = '#4a3322'; // mortar
      else if (bx === 0) c = '#4a3322';
      else if (ry === 0) c = '#c8a96a'; // brick top highlight
      else c = y > 27 ? '#8b5e34' : '#a9814f';
      if (y > 29 && c === '#8b5e34') c = '#6b4a2c';
    }
    put(img, x, y, c);
  }
  save('wall_front', img);
}

// --- barricade: a row of pointed stakes on two rails, filling the tile width
{
  const img = { w: 32, h: 32, data: Buffer.alloc(32 * 32 * 4) };
  for (let y = 26; y <= 29; y++) for (let x = 1; x <= 30; x++) { const dx = (x - 15.5) / 15, dy = (y - 27.5) / 2; if (dx * dx + dy * dy <= 1) put(img, x, y, '#14121f', 90); }
  for (const sx of [1, 6, 11, 16, 21, 26]) {
    put(img, sx + 1, 5, '#ffffff'); put(img, sx + 2, 5, '#b4b9c8'); put(img, sx, 6, '#b4b9c8'); put(img, sx + 1, 6, '#ffffff'); put(img, sx + 2, 6, '#b4b9c8'); put(img, sx + 3, 6, '#6f7587');
    for (let y = 8; y <= 25; y++) { put(img, sx, y, '#c8a96a'); put(img, sx + 1, y, '#a9814f'); put(img, sx + 2, y, '#8b5e34'); put(img, sx + 3, y, '#6b4a2c'); }
    for (let k = 0; k < 4; k++) put(img, sx + k, 26, '#14121f');
  }
  for (const ry of [12, 20]) for (let x = 0; x < 32; x++) {
    put(img, x, ry, '#14121f'); put(img, x, ry + 1, '#c8a96a'); put(img, x, ry + 2, '#a9814f'); put(img, x, ry + 3, '#6b4a2c'); put(img, x, ry + 4, '#14121f');
  }
  save('barricade', img);
}

// --- brazier: warm glow rings around the flame, only on transparent pixels
{
  const img = load('brazier');
  const fx = 16, fy = 12;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const i = (y * 32 + x) * 4; if (img.data[i + 3] !== 0) continue;
    const d = Math.hypot(x - fx, (y - fy) * 1.1);
    if (d <= 8) put(img, x, y, '#f2c14e', 85); else if (d <= 14) put(img, x, y, '#ff7a59', 48);
  }
  save('brazier', img);
}
console.log('polished: sand_pebbles wall_front barricade brazier');

// --- sand_a / sand_b: a few grain specks so the flat floor is not dead plain (fixed spots, so re-running changes nothing)
for (const [n, spots] of [['sand_a', [[5, 4, 0], [19, 9, 1], [27, 21, 0], [11, 26, 1], [23, 3, 1], [3, 17, 0], [14, 14, 0]]], ['sand_b', [[8, 8, 1], [24, 12, 0], [16, 22, 1], [4, 28, 0], [29, 5, 0], [12, 3, 0], [21, 27, 1]]]]) {
  const img = load(n);
  for (const [x, y, light] of spots) { put(img, x, y, light ? '#d4b878' : '#b48a58'); if (!light) put(img, x + 1, y, '#b48a58'); }
  save(n, img);
}
