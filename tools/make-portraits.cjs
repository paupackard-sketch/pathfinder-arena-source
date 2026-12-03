// Turns the Gemini portrait busts (cut and resampled to 96 px / 24 px by a System.Drawing step) into palette-quantized
// pixel portraits: <key>.png (96x96 bust) and <key>_face.png (24x24 turn-order face), each with a 1 px #14121f outline.
// Usage: node tools/make-portraits.cjs <workDir> <outDir>
const fs = require('fs'), path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const [workDir, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const PAL = ['#14121f', '#1e2433', '#2f3a52', '#3d4560', '#5b6378', '#6f7587', '#8a90a3', '#b4b9c8',
  '#7a5a3a', '#a9814f', '#c8a96a', '#e6d39a', '#4a3322', '#6b4a2c', '#8b5e34', '#5a3a22',
  '#2bb3a8', '#7fe0d0', '#c8433a', '#ff7a59', '#8a2a2a', '#b8862f', '#f2c14e', '#ffe9a0',
  '#1d4f9a', '#2f7fd0', '#4f9fe8', '#a9d1ff', '#4c9a4a', '#9fd36b', '#2f6a35', '#1a3d24', '#ffffff',
  // natural skin ramps: fair, tan, ruddy, brown
  '#f2c9a0', '#d9a57c', '#b07a55', '#7a4e38', '#e0a080', '#c27a5c', '#9a5a44',
  // goblin green, fey mint
  '#8fbf4a', '#5f9a3a', '#3d6e2c', '#a8e0c0', '#7ec4a4', '#56a08a', '#3a7a6a',
  // hair: silver, black, brown, auburn
  '#dfe6ee', '#b4bfd0', '#8793aa', '#2a2438', '#3d2b1d', '#a8501f', '#d9772e',
  // cloth: purple, orange, dark leather
  '#5b3a8a', '#7c56b8', '#3a2560', '#8a3a1a', '#c8602a', '#2a2a30', '#18171f'].map(hex);
const nearest = (r, g, b) => { let best = 0, bd = 1e9; PAL.forEach((p, i) => { const d = 2 * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + 3 * (b - p[2]) ** 2; if (d < bd) { bd = d; best = i; } }); return PAL[best]; };
const OUT = hex('#14121f');
let n = 0;
for (const f of fs.readdirSync(workDir).filter((x) => x.endsWith('.png'))) {
  const img = decode(path.join(workDir, f));
  const { w, h, data } = img;
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = nearest(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { const i = (y * w + x) * 4; out[i] = OUT[0]; out[i + 1] = OUT[1]; out[i + 2] = OUT[2]; }
  encode({ w, h, data: out }, path.join(outDir, f)); n++;
}
console.log('wrote', n, 'portraits to', outDir);
