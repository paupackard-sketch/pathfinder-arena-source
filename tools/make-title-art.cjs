// A7: title screen art. Builds assets/generated/title/{title-bg.png, logo.png, logo-small.png, mark-32.png, mark-16.png}
//   - title-bg.png: Gemini sunset arena scene, halved with a box filter, median-cut to 64 colours (indexed PNG)
//   - logo.png: Ideogram logo keyed off its black backdrop (halo removed), cropped, pixelated to 1/3, median-cut to 24 colours
//   - logo-small.png: the same logo at 1/2 the size for phones
//   - mark-32/16.png: crossed gladius swords + laurel, drawn here in code (no letters), used as top-bar mark and favicon
// Usage: node tools/make-title-art.cjs <scene.png> <logo.png> <outDir>
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { decode } = require('./png-lite.cjs');
const [scenePath, logoPath, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

function crc32(b) { let c, t = crc32.t; if (!t) { t = crc32.t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
/** Indexed PNG: pal = [[r,g,b]...], alpha optional per palette entry, idx = Uint8Array w*h. */
function writeIndexed(file, w, h, pal, alpha, idx) {
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = idx[y * w + x]; }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 3;
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('PLTE', Buffer.from(pal.flat()))];
  if (alpha) parts.push(chunk('tRNS', Buffer.from(alpha)));
  parts.push(chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)));
  fs.writeFileSync(file, Buffer.concat(parts));
  console.log(path.basename(file), w + 'x' + h, fs.statSync(file).size + ' bytes');
}

/** Median cut on a list of [r,g,b] pixels -> palette of n colours. */
function medianCut(pixels, n) {
  let boxes = [pixels];
  while (boxes.length < n) {
    let bi = 0, bs = -1;
    boxes.forEach((b, i) => { if (b.length < 2) return; const s = b.length * range(b).span; if (s > bs) { bs = s; bi = i; } });
    if (bs < 0) break;
    const b = boxes[bi], { axis } = range(b);
    b.sort((p, q) => p[axis] - q[axis]);
    const m = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  }
  return boxes.map((b) => [0, 1, 2].map((a) => Math.round(b.reduce((s, p) => s + p[a], 0) / b.length)));
}
function range(b) { let best = 0, axis = 0; for (let a = 0; a < 3; a++) { let lo = 255, hi = 0; for (const p of b) { if (p[a] < lo) lo = p[a]; if (p[a] > hi) hi = p[a]; } if (hi - lo > best) { best = hi - lo; axis = a; } } return { span: best, axis }; }
const nearestIdx = (pal, r, g, b) => { let best = 0, bd = 1e9; for (let i = 0; i < pal.length; i++) { const p = pal[i]; const d = 2 * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + 3 * (b - p[2]) ** 2; if (d < bd) { bd = d; best = i; } } return best; };

/** Box-filter downscale of an RGBA image by integer factor f (alpha-weighted). */
function down(img, f) {
  const w = Math.floor(img.w / f), h = Math.floor(img.h / f), out = new Float64Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const k = ((y * f + j) * img.w + x * f + i) * 4, al = img.data[k + 3]; r += img.data[k] * al; g += img.data[k + 1] * al; b += img.data[k + 2] * al; a += al; }
    const o = (y * w + x) * 4; if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; } out[o + 3] = a / (f * f);
  }
  return { w, h, f: out };
}

// ---------- scene ----------
{
  const s = decode(scenePath), d = down(s, 2), px = [];
  for (let i = 0; i < d.w * d.h; i += 3) px.push([d.f[i * 4], d.f[i * 4 + 1], d.f[i * 4 + 2]]);
  const pal = medianCut(px, 64), idx = new Uint8Array(d.w * d.h);
  for (let i = 0; i < d.w * d.h; i++) idx[i] = nearestIdx(pal, d.f[i * 4], d.f[i * 4 + 1], d.f[i * 4 + 2]);
  writeIndexed(path.join(outDir, 'title-bg.png'), d.w, d.h, pal, null, idx);
}

// ---------- logo ----------
function logoVariant(factor, name, T = 70) {
  const s = decode(logoPath), W = s.w, H = s.h, mx = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) mx[i] = Math.max(s.data[i * 4], s.data[i * 4 + 1], s.data[i * 4 + 2]) > T ? 1 : 0;
  // drop tiny specks, dilate by 4 px for the dark outline, then fill enclosed holes
  const dil = (m, r) => { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H && i * i + j * j <= r * r + 1) o[Y * W + X] = 1; } return o; };
  let m = dil(mx, 5);
  const outside = new Uint8Array(W * H), stack = [];
  for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); } for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) { const p = stack.pop(); if (outside[p] || m[p]) continue; outside[p] = 1; const x = p % W, y = (p / W) | 0; if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1); if (y > 0) stack.push(p - W); if (y < H - 1) stack.push(p + W); }
  // shrink the keyed region back by 3 px so the outline is thin; fill holes
  const filled = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) filled[i] = outside[i] ? 0 : 1;
  const inv = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) inv[i] = filled[i] ? 0 : 1;
  const grown = dil(inv, 3); const keep = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) keep[i] = filled[i] && !grown[i] ? 1 : 0;
  // bbox
  let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (keep[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const pad = 2, bw = Math.ceil((x1 - x0 + 1 + pad * 2) / factor) * factor, bh = Math.ceil((y1 - y0 + 1 + pad * 2) / factor) * factor;
  const img = { w: bw, h: bh, data: Buffer.alloc(bw * bh * 4) };
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const sx = x0 - pad + x, sy = y0 - pad + y; if (sx < 0 || sy < 0 || sx >= W || sy >= H || !keep[sy * W + sx]) continue; const k = (sy * W + sx) * 4, o = (y * bw + x) * 4; img.data[o] = s.data[k]; img.data[o + 1] = s.data[k + 1]; img.data[o + 2] = s.data[k + 2]; img.data[o + 3] = 255; }
  const d = down(img, factor), px = [];
  for (let i = 0; i < d.w * d.h; i++) if (d.f[i * 4 + 3] > 127) px.push([d.f[i * 4], d.f[i * 4 + 1], d.f[i * 4 + 2]]);
  const pal = medianCut(px, 23); pal.push([0, 0, 0]); // last entry transparent
  const idx = new Uint8Array(d.w * d.h);
  for (let i = 0; i < d.w * d.h; i++) idx[i] = d.f[i * 4 + 3] > 127 ? nearestIdx(pal.slice(0, 23), d.f[i * 4], d.f[i * 4 + 1], d.f[i * 4 + 2]) : 23;
  writeIndexed(path.join(outDir, name), d.w, d.h, pal, new Array(24).fill(255).map((v, i) => (i === 23 ? 0 : 255)), idx);
}
logoVariant(3, 'logo.png');
logoVariant(5, 'logo-small.png');

// ---------- crossed-swords mark ----------
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const C = { ink: hex('#14121f'), blade: hex('#b4b9c8'), bladeHi: hex('#e8ecf4'), bladeLo: hex('#6f7587'), gold: hex('#f2c14e'), goldLo: hex('#b8862f'), grip: hex('#8b5e34'), leaf: hex('#4c9a4a'), leafHi: hex('#9fd36b'), leafLo: hex('#2f6a35') };
function mark(n) {
  const g = Array.from({ length: n * n }, () => null), big = n >= 32;
  const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < n && y < n) g[y * n + x] = c; };
  // laurel wreath: an open ring (gap at the top) of leaves on a thin vine
  const cx = (n - 1) / 2, cy = n * 0.52, r = n * 0.44, leaves = big ? 11 : 6;
  for (const side of [-1, 1]) for (let i = 0; i < leaves; i++) {
    const th = (Math.PI / 2) + side * (0.10 + (i / (leaves - 1)) * 2.55); // from bottom up the sides
    const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
    set(x, y, C.leafLo);
    const ox = Math.cos(th) * (big ? 1.6 : 1), oy = Math.sin(th) * (big ? 1.6 : 1);
    set(x + ox, y + oy, C.leaf); if (big) { set(x + ox + 1, y + oy, C.leaf); set(x + ox, y + oy - 1, C.leafHi); set(x - ox * 0.8, y - oy * 0.8, C.leafLo); }
  }
  // two crossed swords (tip up, pommel down), the right one drawn over the left one
  const sword = (flip) => {
    const fx = (x) => (flip ? n - 1 - x : x), put = (x, y, c) => set(fx(x), y, c);
    const T = [n * 0.92, n * 0.04], P = [n * 0.10, n * 0.94], dx = P[0] - T[0], dy = P[1] - T[1], len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const at = (t, o) => [T[0] + dx * t + px * o, T[1] + dy * t + py * o];
    const steps = Math.ceil(len * 2), guardT = 0.70;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, [x, y] = at(t, 0);
      if (t <= guardT) { put(Math.floor(x), Math.floor(y), t < 0.06 ? C.blade : C.bladeHi); if (big) put(Math.floor(x) + 1, Math.floor(y), C.bladeLo); }
      else if (t < 0.95) put(Math.floor(x), Math.floor(y), C.grip);
    }
    const gl = big ? 3 : 2;
    for (let o = -gl; o <= gl; o += 0.5) { const [x, y] = at(guardT, o); put(Math.floor(x), Math.floor(y), C.gold); if (big && Math.abs(o) < gl) put(Math.floor(x), Math.floor(y) + 1, C.goldLo); }
    const [qx, qy] = at(0.97, 0); put(Math.floor(qx), Math.floor(qy), C.gold); if (big) put(Math.floor(qx) + 1, Math.floor(qy), C.goldLo);
  };
  sword(false); sword(true);
  const out = g.slice();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!g[y * n + x]) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < n && Y < n && g[Y * n + X]) { out[y * n + x] = C.ink; break; } } }
  return out;
}
for (const n of [32, 16]) {
  const g = mark(n), pal = [C.ink, C.blade, C.bladeHi, C.bladeLo, C.gold, C.goldLo, C.grip, C.leaf, C.leafHi, C.leafLo, [0, 0, 0]];
  const idx = new Uint8Array(n * n);
  g.forEach((c, i) => { idx[i] = c ? pal.findIndex((p) => p === c) : 10; });
  writeIndexed(path.join(outDir, `mark-${n}.png`), n, n, pal, pal.map((_, i) => (i === 10 ? 0 : 255)), idx);
}
