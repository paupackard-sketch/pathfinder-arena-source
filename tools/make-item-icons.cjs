// Cuts a 6x5 AI item-icon sheet (PNG converted from the Gemini jpg) into 32x32 palette-quantized icons:
// the item is keyed off the dark slate backdrop, fitted into 24x24, given a 1 px #14121f outline and set on a slate slot.
// Usage: node tools/make-item-icons.cjs <sheet.png> <outDir> [preview.png] [--set 2]
// --set 2 = the second sheet (worn magic items, more potions, axes and polearms; art-drafts/icons/gemini/items2.txt);
// its cells are found from the image size (an even 6x5 grid) instead of the first sheet's measured positions.
// --set 3 = item sheet 3 (BATTLE_VISUALS_PLAN B3: the items that borrowed a picture, natural attacks, scrolls, wand...);
// --set 4, 5, 6 = the spell sheets (art-drafts/icons/gemini/spells1-3.txt), written as spell ids into assets/generated/spells/.
const fs = require('fs'), path = require('path');
const { decode, encode } = require('./png-lite.cjs');
const argv = process.argv.slice(2);
const setIx = argv.indexOf('--set'), SET = setIx >= 0 ? +argv[setIx + 1] : 1;
if (setIx >= 0) argv.splice(setIx, 2);
const [sheet, outDir, preview] = argv;
fs.mkdirSync(outDir, { recursive: true });
const IDS2 = [
  'ring_of_protection', 'amulet_of_natural_armor', 'cloak_of_resistance', 'belt_of_giant_strength', 'belt_of_incredible_dexterity', 'belt_of_mighty_constitution',
  'headband_of_vast_intelligence', 'headband_of_inspired_wisdom', 'headband_of_alluring_charisma', 'potion_invisibility', 'potion_blur', 'potion_enlarge',
  'battleaxe', 'greataxe', 'handaxe', 'throwing_axe', 'falchion', 'scythe',
  'glaive', 'halberd', 'guisarme', 'ranseur', 'spear', 'longspear',
  'flail', 'heavy_flail', 'sickle', 'kukri', 'spiked_gauntlet', 'dart',
];
const IDS1 = [
  'longsword', 'greatsword', 'short_sword', 'rapier', 'dagger', 'quarterstaff',
  'heavy_mace', 'light_mace', 'javelin', 'shortbow', 'light_crossbow', 'sling',
  'leather', 'studded_leather', 'chain_shirt', 'chainmail', 'breastplate', 'full_plate',
  'buckler', 'light_shield', 'heavy_shield', 'tower_shield', 'potion_clw', 'potion_shield_of_faith',
  'potion_mage_armor', 'potion_bulls_strength', 'alchemists_fire', 'tanglefoot_bag', 'smokestick', 'scroll',
];
const IDS3 = [
  'composite_shortbow', 'longbow', 'composite_longbow', 'light_hammer', 'warhammer', 'trident',
  'greatclub', 'club', 'morningstar', 'scimitar', 'unarmed', 'bite',
  'claw', 'padded', 'hide', 'scale_mail', 'splint_mail', 'banded_mail',
  'half_plate', 'potion_vanish', 'scroll_arcane', 'scroll_divine', 'wand', 'spellbook',
  'holy_symbol', 'starknife', 'shuriken', 'light_flail', 'bomb', 'healers_kit',
];
const IDS4 = [
  'resistance', 'shield_of_faith', 'remove_fear', 'shield', 'dispel_magic', 'stabilize',
  'acid_splash', 'cure_light_wounds', 'mage_armor', 'school_acid_dart', 'grease', 'obscuring_mist',
  'web', 'cure_moderate_wounds', 'remove_paralysis', 'glitterdust', 'acid_arrow', 'cure_serious_wounds',
  'stinking_cloud', 'guidance', 'true_strike', 'school_diviners_fortune', 'heightened_awareness', 'anticipate_peril',
  'daze', 'bless', 'command', 'sleep', 'school_dazing_touch', 'aid',
];
const IDS5 = [
  'hold_person', 'daze_monster', 'cacophonous_call', 'prayer', 'heroism', 'ray_of_frost',
  'flare', 'divine_favor', 'magic_missile', 'burning_hands', 'shocking_grasp', 'school_force_missile',
  'moonbeam', 'snowball', 'spiritual_weapon', 'scorching_ray', 'distressing_tone', 'piercing_shriek',
  'searing_light', 'fireball', 'lightning_bolt', 'color_spray', 'school_blinding_ray', 'invisibility',
  'vanish', 'mirror_image', 'blur', 'displacement', 'inflict_light_wounds', 'cause_fear',
];
const IDS6 = [
  'doom', 'ray_of_enfeeblement', 'school_grave_touch', 'inflict_moderate_wounds', 'false_life', 'blindness',
  'scare', 'virtue', 'magic_weapon', 'enlarge_person', 'reduce_person', 'longstrider',
  'gravity_bow', 'lead_blades', 'school_telekinetic_fist', 'bulls_strength', 'bears_endurance', 'cats_grace',
  'barkskin', 'expeditious_retreat', 'eagles_splendor', 'foxs_cunning', 'magic_vestment', 'haste',
  'slow', '_arcane', '_divine', '_nature', '_bard', '_occult',
];
const IDS = [IDS1, IDS1, IDS2, IDS3, IDS4, IDS5, IDS6][SET];
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const PAL = ['#14121f', '#1e2433', '#2f3a52', '#3d4560', '#5b6378', '#6f7587', '#8a90a3', '#b4b9c8', '#dfe6ee',
  '#7a5a3a', '#a9814f', '#c8a96a', '#e6d39a', '#4a3322', '#6b4a2c', '#8b5e34', '#5a3a22',
  '#2bb3a8', '#7fe0d0', '#c8433a', '#ff7a59', '#8a2a2a', '#b8862f', '#f2c14e', '#ffe9a0',
  '#1d4f9a', '#2f7fd0', '#4f9fe8', '#a9d1ff', '#4c9a4a', '#9fd36b', '#2f6a35', '#1a3d24', '#ffffff',
  '#5b3a8a', '#7c56b8', '#8a3a1a', '#c8602a', '#e8a040', '#2a2a30',
  ...(SET >= 3 ? ['#b9a6e8', '#e0d4ff', '#e87a8a', '#b8404f', '#6a1f2a', '#f0b8c0', '#ff9ad8', '#c050a0', '#3a3a48', '#9aa83a', '#c8d060', '#6f7a2a', '#ffd34d', '#fff3b0'] : [])].map(hex); // B3 sheets: violet, pink and flesh tones too
const nearest = (r, g, b) => { let best = 0, bd = 1e9; PAL.forEach((p, i) => { const d = 2 * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + 3 * (b - p[2]) ** 2; if (d < bd) { bd = d; best = i; } }); return PAL[best]; };
const img = decode(sheet), W = img.w, H = img.h;
const px = (x, y) => { const i = (y * W + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
let THR = 74;
const LOW = new Set(['chain_shirt', 'chainmail', 'smokestick', 'spiked_gauntlet', 'bomb', 'spellbook']);
const SPELL = SET >= 4; // spell icons: soft glows stay out (a stricter key), open shapes (webs, halos, rings) keep their holes // dark grey items: lower key threshold
// rings, belts and headbands are hoops: their middle is background, not a hole to fill
const HOOP = (id) => /^(ring_|belt_|headband_)/.test(id);
// per-spell keys: [brightness, (brightness, colourfulness)] that count as the icon rather than its glow or the slot
const SPELL_KEY = { remove_fear: [170, 999, 999], prayer: [200, 999, 999], divine_favor: [215, 999, 999], inflict_light_wounds: [66, 58, 30], shocking_grasp: [150, 999, 999], bless: [150, 140, 90], grease: [75, 60, 30], glitterdust: [120, 90, 60] };
let KEY = [105, 80, 70];
// dark solid spell pictures (skulls, hearts, boots, a robe) are cut like items: the item key and holes filled
const SPELL_SOLID = new Set(['doom', 'ray_of_enfeeblement', 'false_life', 'blindness', 'longstrider', 'cats_grace', 'barkskin', 'expeditious_retreat', 'magic_vestment', 'inflict_moderate_wounds', 'grease']);
let SOLID = false;
const isItem = (x, y) => { const [r, g, b] = px(x, y); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return SPELL && !SOLID ? mx > KEY[0] || (mx > KEY[1] && mx - mn > KEY[2]) : mx > THR || mx - mn > 34; };
const SLOT = hex('#1e2433'), FRAME = hex('#14121f'), HI = hex('#3d4560');
const sheetOut = [];
IDS.forEach((id, n) => {
  THR = LOW.has(id) ? 56 : 74;
  KEY = SPELL_KEY[id] || [105, 80, 70];
  SOLID = SPELL && SPELL_SOLID.has(id);
  const col = n % 6, row = Math.floor(n / 6);
  const cw = W / 6, ch = H / 5;
  const EVEN = SET >= 2;
  const cx = EVEN ? Math.round((col + 0.5) * cw) : Math.round(100 + 166 * col), cy = EVEN ? Math.round((row + 0.5) * ch) : Math.round(100 + 197 * row);
  const hw = EVEN ? Math.floor(cw * 0.4) : 80, hh = EVEN ? Math.floor(ch * 0.4) : 95; // set 2: stay inside the slot, away from the slot borders
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = cy - hh; y < cy + hh; y++) for (let x = cx - hw; x < cx + hw; x++) {
    if (x < 8 || y < 8 || x > W - 9 || y > H - 9) continue;
    if (isItem(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.max(bw, bh) / (SPELL ? 26 : 22); // fit into 22 px, the 1 px outline makes 24
  const ow = Math.max(1, Math.round(bw / s)), oh = Math.max(1, Math.round(bh / s));
  const ox = Math.floor((32 - ow) / 2), oy = Math.floor((32 - oh) / 2);
  const out = Buffer.alloc(32 * 32 * 4), mask = new Uint8Array(32 * 32), col32 = [];
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const i = (y * 32 + x) * 4; const edge = x === 0 || y === 0 || x === 31 || y === 31;
    const c = edge ? FRAME : (x === 1 || y === 1) ? HI : SLOT;
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255;
  }
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    let r = 0, g = 0, b = 0, cnt = 0, tot = 0;
    const sx0 = Math.floor(x0 + x * s), sx1 = Math.max(sx0 + 1, Math.floor(x0 + (x + 1) * s)), sy0 = Math.floor(y0 + y * s), sy1 = Math.max(sy0 + 1, Math.floor(y0 + (y + 1) * s));
    for (let yy = sy0; yy < sy1; yy++) for (let xx = sx0; xx < sx1; xx++) { tot++; if (isItem(xx, yy)) { const p = px(xx, yy); r += p[0]; g += p[1]; b += p[2]; cnt++; } }
    if (cnt * 2 >= tot) { const q = nearest(r / cnt, g / cnt, b / cnt); mask[(oy + y) * 32 + ox + x] = 1; col32[(oy + y) * 32 + ox + x] = q; }
  }
  // fill holes inside the item (flood the outside from the edge; whatever stays unreached is inside)
  const outside = new Uint8Array(1024), stack = [0];
  outside[0] = 1;
  while (stack.length) { const p = stack.pop(), x = p % 32, y = (p - x) / 32; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx > 31 || ny > 31) continue; const q = ny * 32 + nx; if (!outside[q] && !mask[q]) { outside[q] = 1; stack.push(q); } } }
  if (!HOOP(id) && (!SPELL || SOLID)) for (let k = 0; k < 4; k++) for (let i = 0; i < 1024; i++) if (!mask[i] && !outside[i]) { const x = i % 32, y = (i - x) / 32; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => col32[(y + dy) * 32 + x + dx]).find(Boolean); if (nb) { col32[i] = nb; mask[i] = 1; } }
  // outline, then draw
  const set = (x, y, c) => { const i = (y * 32 + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; };
  for (let y = 1; y < 31; y++) for (let x = 1; x < 31; x++) if (!mask[y * 32 + x]) {
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => mask[(y + dy) * 32 + x + dx])) set(x, y, FRAME);
  }
  for (let i = 0; i < 1024; i++) if (mask[i]) set(i % 32, Math.floor(i / 32), col32[i]);
  encode({ w: 32, h: 32, data: out }, path.join(outDir, id + '.png'));
  sheetOut.push({ id, out });
});
if (preview) { // contact sheet at 4x
  const S = 4, pw = 6 * 32 * S, ph = 5 * 32 * S, buf = Buffer.alloc(pw * ph * 4);
  sheetOut.forEach(({ out }, n) => { const bx = (n % 6) * 32 * S, by = Math.floor(n / 6) * 32 * S;
    for (let y = 0; y < 32 * S; y++) for (let x = 0; x < 32 * S; x++) { const si = (Math.floor(y / S) * 32 + Math.floor(x / S)) * 4, di = ((by + y) * pw + bx + x) * 4; for (let k = 0; k < 4; k++) buf[di + k] = out[si + k]; } });
  encode({ w: pw, h: ph, data: buf }, preview);
}
console.log('wrote', IDS.length, 'icons');
