// Bakes the walkable colosseum grounds (HUB_PLAN H1) from src/ui/hub/grounds.json:
//   assets/generated/hub/grounds.png        ground tiles + every prop
//   assets/generated/hub/grounds-front.png  the parts of props above their solid footprint (drawn over the walker)
// Tiles and props are cut from the LPC Tile Atlas 1 and 2 (CC-BY-SA 3.0 / GPL 3.0, see CREDITS.md), kept in the
// Shared Library: ../Shared Library/art/lpc-tile-atlas/files/. Run: node tools/make-hub-map.cjs
const fs = require('fs'), path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const ROOT = path.join(__dirname, '..');
const LIB = process.env.LPC_ATLAS_DIR || path.join(ROOT, '..', 'Shared Library', 'art', 'lpc-tile-atlas', 'files');
const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/ui/hub/grounds.json'), 'utf8'));
const T = map.tile, W = map.cols * T, H = map.rows * T;
const atlases = {};
const atlas = (n) => (atlases[n] ??= decode(path.join(LIB, n + '.png')));
const blank = () => ({ w: W, h: H, data: Buffer.alloc(W * H * 4) });
const DARK = [26, 22, 38];

/** Alpha-blends a region of an atlas onto img at (dx, dy); `rowsFrom..rowsTo` limits the source rows (relative). */
function blit(img, a, sx, sy, w, h, dx, dy, rowsTo = h) {
  for (let y = 0; y < Math.min(h, rowsTo); y++) for (let x = 0; x < w; x++) {
    const tx = Math.round(dx) + x, ty = Math.round(dy) + y;
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
    const i = ((sy + y) * a.w + sx + x) * 4, j = (ty * W + tx) * 4, al = a.data[i + 3] / 255;
    if (!al) continue;
    for (let c = 0; c < 3; c++) img.data[j + c] = Math.round(a.data[i + c] * al + img.data[j + c] * (1 - al));
    img.data[j + 3] = Math.max(img.data[j + 3], a.data[i + 3]);
  }
}

const bg = blank(), front = blank();
map.ground.forEach((row, y) => [...row].forEach((ch, x) => {
  const t = map.tiles[map.legend[ch]];
  if (!t) { for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) { const j = ((y * T + py) * W + x * T + px) * 4; bg.data.set([...DARK, 255], j); } return; }
  blit(bg, atlas(t[0]), t[1], t[2], T, T, x * T, y * T);
}));
for (const p of map.props) {
  const [an, sx, sy, w, h] = map.sprites[p.s];
  const dx = p.x * T, dy = p.y * T;
  blit(bg, atlas(an), sx, sy, w, h, dx, dy);
  if (p.solid) { const above = Math.round(p.solid[1] * T - dy); if (above > 0) blit(front, atlas(an), sx, sy, w, h, dx, dy, above); }
}
const out = path.join(ROOT, 'assets/generated/hub');
fs.mkdirSync(out, { recursive: true });
encode(bg, path.join(out, 'grounds.png'));
encode(front, path.join(out, 'grounds-front.png'));
console.log(`grounds ${W}x${H}: ${map.props.length} props, ${map.places.length} places`);
