// Bakes the walkable colosseum grounds (HUB_PLAN H1) from src/ui/hub/grounds.json:
//   assets/generated/hub/grounds.png        ground tiles + every prop
//   assets/generated/hub/grounds-front.png  the parts of props above their solid footprint (drawn over the walker)
// Tiles and props are cut from the LPC Tile Atlas 1 and 2 and (H3) TheraHedwig's LPC compatible Ancient Greek
// Architecture (all CC-BY-SA 3.0 / GPL 3.0, see CREDITS.md), kept in the Shared Library: ../Shared Library/art/.
// An atlas name is a file in lpc-tile-atlas/files/, or an alias from the map's "atlases" (a path under art/).
// A sprite is [atlas, x, y, w, h], or {w, h, layers: [[atlas, sx, sy, w, h, dx, dy, clip?], ...]} built from pieces;
// `clip` = a line of [x, y] points (in the piece) above which its pixels are left out. Run: node tools/make-hub-map.cjs
const fs = require('fs'), path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const ROOT = path.join(__dirname, '..');
const ART = process.env.SHARED_ART_DIR || path.join(ROOT, '..', 'Shared Library', 'art');
const LIB = process.env.LPC_ATLAS_DIR || path.join(ART, 'lpc-tile-atlas', 'files');
const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/ui/hub/grounds.json'), 'utf8'));
const T = map.tile, W = map.cols * T, H = map.rows * T;
const atlases = {};
const atlas = (n) => (atlases[n] ??= decode(map.atlases?.[n] ? path.join(ART, map.atlases[n] + '.png') : path.join(LIB, n + '.png')));
const blank = () => ({ w: W, h: H, data: Buffer.alloc(W * H * 4) });
const DARK = [26, 22, 38];

/** Alpha-blends a region of an atlas onto img at (dx, dy); `rowsFrom..rowsTo` limits the source rows (relative). */
const lineY = (pts, x) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; if (x >= a[0] && x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1); } return -Infinity; };
function blit(img, a, sx, sy, w, h, dx, dy, rowsTo = h, clip) {
  const IW = img.w, IH = img.h;
  for (let y = 0; y < Math.min(h, rowsTo); y++) for (let x = 0; x < w; x++) {
    if (clip && y < lineY(clip, x)) continue;
    const tx = Math.round(dx) + x, ty = Math.round(dy) + y;
    if (tx < 0 || ty < 0 || tx >= IW || ty >= IH) continue;
    const i = ((sy + y) * a.w + sx + x) * 4, j = (ty * IW + tx) * 4, al = a.data[i + 3] / 255;
    if (!al) continue;
    for (let c = 0; c < 3; c++) img.data[j + c] = Math.round(a.data[i + c] * al + img.data[j + c] * (1 - al));
    img.data[j + 3] = Math.max(img.data[j + 3], a.data[i + 3]);
  }
}

const bg = blank(), front = blank();
/** A sprite as [image, x, y, w, h]: an atlas region, or a picture built once from its pieces. */
const built = {};
function sprite(name) {
  const s = map.sprites[name];
  if (Array.isArray(s)) return [atlas(s[0]), s[1], s[2], s[3], s[4]];
  if (!built[name]) {
    const img = { w: s.w, h: s.h, data: Buffer.alloc(s.w * s.h * 4) };
    for (const [an, sx, sy, w, h, dx, dy, clip] of s.layers) blit(img, atlas(an), sx, sy, w, h, dx, dy, h, clip);
    built[name] = img;
  }
  return [built[name], 0, 0, s.w, s.h];
}
map.ground.forEach((row, y) => [...row].forEach((ch, x) => {
  const t = map.tiles[map.legend[ch]];
  if (!t) { for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) { const j = ((y * T + py) * W + x * T + px) * 4; bg.data.set([...DARK, 255], j); } return; }
  blit(bg, atlas(t[0]), t[1], t[2], T, T, x * T, y * T);
}));
for (const p of map.props) {
  const [img, sx, sy, w, h] = sprite(p.s);
  const dx = p.x * T, dy = p.y * T;
  blit(bg, img, sx, sy, w, h, dx, dy);
  // the part above the footprint is drawn again over the walker (`front: false` keeps a prop behind, e.g. a building you walk in front of)
  // `over: true` draws the whole prop over the walker and the life (H4: the pen bars in front of the pacing lion)
  if (p.over) blit(front, img, sx, sy, w, h, dx, dy);
  else if (p.solid && p.front !== false) { const above = Math.round(p.solid[1] * T - dy); if (above > 0) blit(front, img, sx, sy, w, h, dx, dy, above); }
}
const out = path.join(ROOT, 'assets/generated/hub');
fs.mkdirSync(out, { recursive: true });
encode(bg, path.join(out, 'grounds.png'));
encode(front, path.join(out, 'grounds-front.png'));
console.log(`grounds ${W}x${H}: ${map.props.length} props, ${map.places.length} places`);
