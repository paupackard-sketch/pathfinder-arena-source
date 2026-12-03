// Draws the UI skin pieces (9-slice borders) into src/ui/skin/*.png. Run: node tools/make-ui-skin.cjs
// Pieces are 1x pixel art; the CSS shows them at 2x (border-image-width = 2 x slice) with image-rendering: pixelated.
// Palette from art-samples/STYLE_GUIDE.md section 3.
const fs = require('fs'), path = require('path');
const { encode } = require('./png-lite.cjs');
const out = path.join(__dirname, '..', 'src', 'ui', 'skin');
fs.mkdirSync(out, { recursive: true });
const hex = (h) => h === '.' || !h ? [0, 0, 0, 0] : [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
function save(name, rows, pal) {
  const h = rows.length, w = rows[0].length, data = Buffer.alloc(w * h * 4);
  rows.forEach((r, y) => [...r].forEach((c, x) => { const v = hex(c === '.' ? '.' : pal[c]); data.set(v, (y * w + x) * 4); }));
  encode({ w, h, data }, path.join(out, name + '.png'));
}
// Big panel frame: 5 px corners (brass studs), iron outline, brass line, dark inner line, light bevel. 15x15, slice 5.
{
  const pal = { I: '#14121f', B: '#b8862f', H: '#f2c14e', D: '#7a5a1e', S: '#1e2433', L: '#46526e' };
  const corner = ['IIIII', 'IHHBI', 'IHBDS', 'IBDSL', 'ISL..'];
  const rows = [];
  for (let y = 0; y < 15; y++) {
    let row = '';
    for (let x = 0; x < 15; x++) {
      const cx = x < 5 ? x : x >= 10 ? 14 - x : -1, cy = y < 5 ? y : y >= 10 ? 14 - y : -1;
      if (cx >= 0 && cy >= 0) row += corner[cy][cx];
      else if (cx < 0 && cy < 0) row += '.';
      else { const d = cx < 0 ? cy : cx; row += 'IBSL.'[d]; }
    }
    rows.push(row);
  }
  save('panel', rows, pal);
}
// Small well/inset frame (cards inside panels): 7x7, slice 3.
save('well', ['.III...'.replace('...', 'III').slice(0, 7), 'ISSSSSI', 'ISSSSSI', 'ISS' + 'S' + 'SSI', 'ISSSSSI', 'ISSSSSI', 'IIIIIII'].map((r, i) => i === 0 ? '.IIIII.' : i === 6 ? '.IIIII.' : r), { I: '#14121f', S: '#222a3c' });
// Buttons: 9x9 slice 3, outline iron, top-left light, bottom-right dark, then fill. Corner pixel notched.
function btn(name, { hi, lo, fill, line = '#14121f' }) {
  const pal = { I: line, h: hi, l: lo, F: fill };
  const n = 9, rows = [];
  for (let y = 0; y < n; y++) {
    let r = '';
    for (let x = 0; x < n; x++) {
      const ring = Math.min(x, y, n - 1 - x, n - 1 - y);
      if ((x === 0 || x === n - 1) && (y === 0 || y === n - 1)) { r += '.'; continue; }
      if (ring === 0) r += 'I';
      else if (ring === 1) r += (y === 1 || x === 1) && !(y === n - 2 || x === n - 2) ? 'h' : 'l';
      else r += 'F';
    }
    rows.push(r);
  }
  save(name, rows, pal);
}
btn('btn', { hi: '#6a7898', lo: '#252e44', fill: '#3b4766' });
btn('btn-hover', { hi: '#8a9ac0', lo: '#2f3a52', fill: '#4b5a80' });
btn('btn-down', { hi: '#1e2433', lo: '#5b6378', fill: '#2a3349' });
btn('btn-off', { hi: '#3b4256', lo: '#222838', fill: '#2a3040', line: '#1a1828' });
btn('btn-on', { hi: '#f2c14e', lo: '#7a5a1e', fill: '#4d4326' });
btn('btn-primary', { hi: '#f2c14e', lo: '#7a5a1e', fill: '#a8761f' });
btn('btn-danger', { hi: '#ff7a59', lo: '#5a1f1a', fill: '#8e2e28' });
console.log('skin pieces written to', out);
