// Cartoon fighters drawn in code (VISUAL_PLAN.md V1): a side-view "paper doll" with thick dark outlines and flat
// colours, built from the fighter's race, class, armor, weapon and shield. Original shapes; the cartoon-arena games
// the user named are style inspiration only. Plain SVG strings, so the battle map, portraits and previews can share it.

export type ArmorWeight = 'none' | 'light' | 'medium' | 'heavy';
export interface FigureSpec {
  raceId: string;
  classId: string;
  armor?: ArmorWeight;
  weaponId?: string;
  shieldId?: string;
  /** Team colour (tabard, plume, sash). */
  team: string;
  /** Picks hair and small variations. */
  seed?: number;
  facing?: 'left' | 'right';
  /** Lying on the ground (unconscious or prone). */
  down?: boolean;
}

const OUT = '#1d1522';
const SW = 3.2;
const o = (extra = '') => `stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"${extra}`;

/** Skin, ears, size and extras per race. */
interface RaceLook { skin: string; ears?: 'point' | 'long'; scale?: number; stocky?: boolean; tusks?: boolean; horns?: boolean; beard?: boolean; glow?: string; stone?: boolean; leaves?: boolean }
const RACE: Record<string, RaceLook> = {
  human: { skin: '#f2c49b' },
  half_elf: { skin: '#f4cfa8', ears: 'point' },
  elf: { skin: '#f7dcc0', ears: 'long' },
  drow: { skin: '#5d5a7a', ears: 'long' },
  dwarf: { skin: '#e9b48d', stocky: true, beard: true, scale: 0.86 },
  duergar: { skin: '#9a9aa4', stocky: true, beard: true, scale: 0.86 },
  halfling: { skin: '#f1c29a', scale: 0.74 },
  gnome: { skin: '#f4c7a0', scale: 0.72, ears: 'point' },
  half_orc: { skin: '#9cb77a', tusks: true },
  hobgoblin: { skin: '#d98b52', tusks: true, ears: 'point' },
  goblin: { skin: '#9fc06a', scale: 0.72, ears: 'long' },
  tiefling: { skin: '#d9796b', horns: true },
  aasimar: { skin: '#f7e1c4', glow: '#ffe9a6' },
  oread: { skin: '#b69c84', stone: true },
  gathlain: { skin: '#c9e0a8', scale: 0.74, ears: 'long', leaves: true },
};
const HAIR = ['#3b2618', '#6b4226', '#c98f3c', '#a33a22', '#20181c', '#d9cfb8', '#5a5a64'];

const ARMOR_FILL: Record<ArmorWeight, string> = { none: '', light: '#8a5a34', medium: '#9aa3ad', heavy: '#c9d2dc' };
const METAL = '#dfe6ee';
const WOOD = '#8b5a2b';

/** Class headgear and tunic tint. */
const CLASS_LOOK: Record<string, { hat?: 'pointy' | 'hood' | 'bandana' | 'headband' | 'feather' | 'goggles' | 'fur' | 'helm' | 'halfhelm' | 'none'; robe?: boolean }> = {
  fighter: { hat: 'helm' }, warrior: { hat: 'halfhelm' }, magus: { hat: 'halfhelm' },
  barbarian: { hat: 'fur' }, wizard: { hat: 'pointy', robe: true }, witch: { hat: 'pointy', robe: true },
  cleric: { hat: 'hood', robe: true }, oracle: { hat: 'hood', robe: true }, ranger: { hat: 'hood' },
  rogue: { hat: 'bandana' }, swashbuckler: { hat: 'feather' }, bard: { hat: 'feather' },
  monk: { hat: 'headband' }, brawler: { hat: 'headband' }, alchemist: { hat: 'goggles' }, commoner: { hat: 'none' },
};

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// ---- weapons, drawn pointing up from the grip at (0,0) ----
type WeaponShape = 'blade' | 'bigblade' | 'dagger' | 'curved' | 'rapier' | 'axe' | 'bigaxe' | 'hammer' | 'mace' | 'flail' | 'spear' | 'polearm' | 'staff' | 'bow' | 'crossbow' | 'sling' | 'javelin' | 'fist' | 'gauntlet' | 'club' | 'trident' | 'scythe';
const WEAPON_SHAPE: Record<string, WeaponShape> = {
  dagger: 'dagger', kukri: 'dagger', sickle: 'curved', short_sword: 'blade', longsword: 'blade', rapier: 'rapier', scimitar: 'curved',
  falchion: 'bigblade', greatsword: 'bigblade', battleaxe: 'axe', handaxe: 'axe', throwing_axe: 'axe', greataxe: 'bigaxe',
  warhammer: 'hammer', light_hammer: 'hammer', heavy_mace: 'mace', light_mace: 'mace', morningstar: 'mace', club: 'club', greatclub: 'club',
  flail: 'flail', heavy_flail: 'flail', spear: 'spear', longspear: 'spear', glaive: 'polearm', guisarme: 'polearm', halberd: 'polearm',
  ranseur: 'trident', trident: 'trident', scythe: 'scythe', quarterstaff: 'staff', shortbow: 'bow', longbow: 'bow', composite_shortbow: 'bow',
  composite_longbow: 'bow', light_crossbow: 'crossbow', sling: 'sling', javelin: 'javelin', dart: 'javelin', unarmed: 'fist', spiked_gauntlet: 'gauntlet',
};

function weaponSvg(shape: WeaponShape): string {
  const haft = (len: number, w = 5, fill = WOOD) => `<rect x="${-w / 2}" y="${-len}" width="${w}" height="${len + 12}" rx="2" fill="${fill}" ${o()}/>`;
  switch (shape) {
    case 'dagger': return `<rect x="-2.5" y="-2" width="5" height="12" rx="2" fill="${WOOD}" ${o()}/><rect x="-7" y="-5" width="14" height="4" rx="2" fill="#c8a24a" ${o()}/><path d="M-4 -5 L0 -26 L4 -5 Z" fill="${METAL}" ${o()}/>`;
    case 'blade': return `<rect x="-2.5" y="-2" width="5" height="13" rx="2" fill="${WOOD}" ${o()}/><rect x="-9" y="-6" width="18" height="5" rx="2.5" fill="#c8a24a" ${o()}/><path d="M-4.5 -6 L-4.5 -42 L0 -50 L4.5 -42 L4.5 -6 Z" fill="${METAL}" ${o()}/><path d="M0 -10 V-44" stroke="#aab4c0" stroke-width="1.6"/>`;
    case 'rapier': return `<rect x="-2.5" y="-2" width="5" height="12" rx="2" fill="${WOOD}" ${o()}/><path d="M-8 -4 Q0 6 8 -4" fill="none" stroke="#c8a24a" stroke-width="3"/><rect x="-7" y="-7" width="14" height="4" rx="2" fill="#c8a24a" ${o()}/><path d="M-2 -7 L0 -56 L2 -7 Z" fill="${METAL}" ${o()}/>`;
    case 'curved': return `<rect x="-2.5" y="-2" width="5" height="12" rx="2" fill="${WOOD}" ${o()}/><rect x="-8" y="-6" width="16" height="4.5" rx="2" fill="#c8a24a" ${o()}/><path d="M-4 -6 C-6 -24 2 -38 14 -46 C8 -34 6 -20 4 -6 Z" fill="${METAL}" ${o()}/>`;
    case 'bigblade': return `<rect x="-3" y="-2" width="6" height="18" rx="2" fill="${WOOD}" ${o()}/><rect x="-12" y="-7" width="24" height="6" rx="3" fill="#c8a24a" ${o()}/><path d="M-6 -7 L-6 -56 L0 -66 L6 -56 L6 -7 Z" fill="${METAL}" ${o()}/><path d="M0 -12 V-58" stroke="#aab4c0" stroke-width="2"/>`;
    case 'axe': return `${haft(34)}<path d="M2 -34 C16 -40 20 -24 18 -14 C12 -20 6 -20 2 -18 Z" fill="${METAL}" ${o()}/>`;
    case 'bigaxe': return `${haft(52, 6)}<path d="M3 -52 C24 -62 30 -34 26 -22 C18 -30 9 -30 3 -28 Z" fill="${METAL}" ${o()}/><path d="M-3 -50 C-12 -52 -14 -40 -12 -34 C-8 -38 -5 -38 -3 -38 Z" fill="${METAL}" ${o()}/>`;
    case 'hammer': return `${haft(36)}<rect x="-11" y="-46" width="22" height="13" rx="3" fill="#9aa3ad" ${o()}/>`;
    case 'mace': return `${haft(30)}<circle cx="0" cy="-36" r="9" fill="#9aa3ad" ${o()}/>${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 -36 l${(Math.cos((a * Math.PI) / 180) * 13).toFixed(1)} ${(Math.sin((a * Math.PI) / 180) * 13).toFixed(1)}" stroke="${OUT}" stroke-width="3"/>`).join('')}<circle cx="0" cy="-36" r="9" fill="#9aa3ad" ${o()}/>`;
    case 'club': return `<path d="M-3 10 L-4 -10 Q-8 -36 0 -40 Q8 -36 4 -10 L3 10 Z" fill="${WOOD}" ${o()}/>`;
    case 'flail': return `${haft(16)}<circle cx="4" cy="-22" r="2" fill="#777"/><circle cx="9" cy="-27" r="2" fill="#777"/><circle cx="16" cy="-34" r="9" fill="#9aa3ad" ${o()}/>`;
    case 'spear': return `${haft(68, 5)}<path d="M-5 -66 L0 -84 L5 -66 Z" fill="${METAL}" ${o()}/>`;
    case 'javelin': return `${haft(46, 4)}<path d="M-4 -44 L0 -58 L4 -44 Z" fill="${METAL}" ${o()}/>`;
    case 'polearm': return `${haft(66, 5)}<path d="M2 -66 C14 -70 18 -56 14 -46 C10 -52 6 -52 2 -50 Z" fill="${METAL}" ${o()}/><path d="M-4 -66 L0 -82 L4 -66 Z" fill="${METAL}" ${o()}/>`;
    case 'trident': return `${haft(64, 5)}<path d="M-10 -64 L-10 -78 M0 -64 L0 -84 M10 -64 L10 -78 M-10 -64 H10" fill="none" stroke="${OUT}" stroke-width="7" stroke-linecap="round"/><path d="M-10 -64 L-10 -78 M0 -64 L0 -84 M10 -64 L10 -78 M-10 -64 H10" fill="none" stroke="${METAL}" stroke-width="3" stroke-linecap="round"/>`;
    case 'scythe': return `${haft(64, 5)}<path d="M0 -64 C20 -70 34 -60 38 -48 C28 -56 14 -58 0 -56 Z" fill="${METAL}" ${o()}/>`;
    case 'staff': return `${haft(66, 6)}<circle cx="0" cy="-70" r="7" fill="#6fd0e8" ${o()}/>`;
    case 'bow': return `<path d="M-4 -40 Q22 -4 -4 32" fill="none" stroke="${OUT}" stroke-width="8" stroke-linecap="round"/><path d="M-4 -40 Q22 -4 -4 32" fill="none" stroke="${WOOD}" stroke-width="4" stroke-linecap="round"/><path d="M-4 -40 L-4 32" stroke="#e8e0d0" stroke-width="1.5"/>`;
    case 'crossbow': return `<rect x="-14" y="-5" width="40" height="8" rx="3" fill="${WOOD}" ${o()}/><path d="M22 -20 Q28 -1 22 18" fill="none" stroke="${OUT}" stroke-width="7" stroke-linecap="round"/><path d="M22 -20 Q28 -1 22 18" fill="none" stroke="#9aa3ad" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'sling': return `<path d="M0 0 Q-6 18 4 28" fill="none" stroke="#a07a4a" stroke-width="2.5"/><circle cx="4" cy="28" r="4" fill="#8a7f72" ${o()}/>`;
    case 'gauntlet': return `<circle cx="0" cy="0" r="9" fill="#9aa3ad" ${o()}/><path d="M6 -6 l6 -4 M8 1 l7 0 M6 7 l6 4" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>`;
    case 'fist': return '';
  }
}

function shieldSvg(id: string, team: string): string {
  switch (id) {
    case 'buckler': return `<circle cx="0" cy="0" r="11" fill="#9aa3ad" ${o()}/><circle cx="0" cy="0" r="3.5" fill="#c8a24a" ${o()}/>`;
    case 'light_shield': return `<circle cx="0" cy="0" r="17" fill="${WOOD}" ${o()}/><circle cx="0" cy="0" r="11" fill="${team}" ${o(' stroke-width="2"')}/><circle cx="0" cy="0" r="4" fill="#c8a24a" ${o()}/>`;
    case 'heavy_shield': return `<path d="M-17 -20 H17 V2 Q17 20 0 28 Q-17 20 -17 2 Z" fill="${team}" ${o()}/><path d="M-11 -14 H11 V2 Q11 14 0 20 Q-11 14 -11 2 Z" fill="none" stroke="#f3e3a0" stroke-width="2.5"/>`;
    case 'tower_shield': return `<rect x="-17" y="-30" width="34" height="62" rx="5" fill="${team}" ${o()}/><rect x="-11" y="-24" width="22" height="50" rx="3" fill="none" stroke="#f3e3a0" stroke-width="2.5"/>`;
    default: return '';
  }
}

function hatSvg(kind: string, team: string, hair: string): string {
  switch (kind) {
    case 'pointy': return `<path d="M24 34 Q60 28 96 34 Q82 26 74 10 Q62 -16 42 -22 Q52 0 46 26 Z" fill="${shade(team, 0.75)}" ${o()}/><path d="M28 34 Q60 30 92 34" fill="none" stroke="#f3e3a0" stroke-width="3"/>`;
    case 'hood': return `<path d="M30 62 Q24 30 40 18 Q60 4 80 16 Q90 22 88 32 Q70 24 58 30 Q48 40 50 64 Z" fill="${shade(team, 0.8)}" ${o()}/>`;
    case 'bandana': return `<path d="M34 34 Q58 14 86 30 L84 38 Q60 26 36 42 Z" fill="${team}" ${o()}/><path d="M36 38 L22 44 L28 50 Z" fill="${team}" ${o()}/>`;
    case 'headband': return `<path d="M33 36 Q60 26 87 34 L86 41 Q60 33 34 43 Z" fill="${team}" ${o()}/><path d="M34 40 L24 50 M34 40 L22 42" stroke="${team}" stroke-width="4" stroke-linecap="round"/>`;
    case 'feather': return `<path d="M30 34 Q60 6 90 32 Q60 24 30 34 Z" fill="${shade(team, 0.7)}" ${o()}/><path d="M24 36 Q60 28 98 34" fill="none" stroke="${OUT}" stroke-width="6" stroke-linecap="round"/><path d="M24 36 Q60 28 98 34" fill="none" stroke="${shade(team, 0.7)}" stroke-width="3" stroke-linecap="round"/><path d="M44 22 Q30 0 18 -4 Q26 12 40 26 Z" fill="#f3f0e6" ${o()}/>`;
    case 'goggles': return `<path d="M34 34 Q60 22 86 32" fill="none" stroke="#5a4030" stroke-width="5"/><circle cx="72" cy="31" r="7" fill="#9fe0d8" ${o()}/><circle cx="56" cy="30" r="6" fill="#9fe0d8" ${o()}/>`;
    case 'fur': return `<path d="M30 40 Q26 14 50 10 Q70 6 84 18 Q92 26 88 34 Q74 26 60 28 Q44 30 40 52 Z" fill="#8a6a48" ${o()}/><path d="M40 16 l-4 -6 M54 10 l-2 -7 M70 10 l2 -7" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>`;
    case 'helm': return `<path d="M32 48 Q28 12 60 10 Q92 12 90 40 L90 46 L74 46 L74 36 L50 36 Q46 44 48 60 L36 62 Z" fill="${METAL}" ${o()}/><path d="M60 10 Q52 -6 34 -6 Q46 2 46 14" fill="${team}" ${o()}/><path d="M74 41 H90" stroke="${OUT}" stroke-width="2.5"/>`;
    case 'halfhelm': return `<path d="M32 40 Q30 12 60 10 Q90 12 88 34 Q60 26 34 44 Z" fill="${METAL}" ${o()}/><path d="M36 36 Q60 22 86 30" fill="none" stroke="#aab4c0" stroke-width="2.5"/>`;
    case 'none': return `<path d="M33 40 Q28 12 58 12 Q86 12 86 30 Q72 22 56 26 Q44 30 42 46 Z" fill="${hair}" ${o()}/>`;
    default: return '';
  }
}

/** One fighter as an SVG string (viewBox -14 -26 148 176: room for hats and big weapons; feet on y = 146, facing right unless told otherwise). */
export function cartoonFigureSvg(f: FigureSpec): string {
  const race = RACE[f.raceId] ?? RACE.human;
  const look = CLASS_LOOK[f.classId] ?? { hat: 'none' };
  const seed = Math.abs(f.seed ?? 0);
  const hair = race.stone ? '#7d6a5a' : HAIR[seed % HAIR.length];
  const armor: ArmorWeight = f.armor ?? 'none';
  const skin = race.skin;
  const team = f.team;
  const bodyFill = look.robe && armor !== 'heavy' ? shade(team, 0.9) : armor === 'none' ? team : ARMOR_FILL[armor];
  const shape = WEAPON_SHAPE[f.weaponId ?? 'unarmed'] ?? 'blade';
  const twoHandLong = ['spear', 'polearm', 'trident', 'scythe', 'staff'].includes(shape);
  const p: string[] = [];

  // ground shadow
  p.push(`<ellipse cx="60" cy="146" rx="30" ry="6" fill="#000" opacity="0.28"/>`);
  // shield (on the far arm, behind the body)
  if (f.shieldId) p.push(`<g transform="translate(32 96)">${shieldSvg(f.shieldId, team)}</g>`);
  // legs and boots
  const legY = race.stocky ? 116 : 112;
  for (const x of [46, 62]) {
    p.push(`<rect x="${x}" y="${legY}" width="13" height="${140 - legY}" rx="5" fill="${armor === 'heavy' ? METAL : shade(bodyFill, 0.6)}" ${o()}/>`);
    p.push(`<path d="M${x - 1} 136 h17 q4 0 4 5 v3 h-21 z" fill="#4a3020" ${o()}/>`);
  }
  // body (robes reach further down)
  const bx = race.stocky ? 32 : 38, bw = race.stocky ? 56 : 44;
  p.push(`<rect x="${bx}" y="70" width="${bw}" height="${look.robe ? 62 : 50}" rx="15" fill="${bodyFill}" ${o()}/>`);
  if (armor === 'medium') for (let y = 80; y < 114; y += 8) p.push(`<path d="M${bx + 6} ${y} h${bw - 12}" stroke="${shade(bodyFill, 0.75)}" stroke-width="2" stroke-dasharray="3 3"/>`);
  if (armor === 'heavy') p.push(`<path d="M${bx + 4} 92 Q60 100 ${bx + bw - 4} 92" fill="none" stroke="#aab4c0" stroke-width="2.5"/><circle cx="${bx + 8}" cy="78" r="10" fill="${METAL}" ${o()}/>`);
  if (armor !== 'none' || look.robe) p.push(`<rect x="56" y="74" width="12" height="${look.robe ? 52 : 40}" rx="4" fill="${team}" ${o(' stroke-width="2"')}/>`);
  p.push(`<rect x="${bx + 2}" y="104" width="${bw - 4}" height="7" rx="3" fill="#5a3a22" ${o(' stroke-width="2"')}/><rect x="58" y="103" width="8" height="9" rx="2" fill="#c8a24a" ${o(' stroke-width="2"')}/>`);
  if (race.glow) p.unshift(`<circle cx="60" cy="46" r="40" fill="${race.glow}" opacity="0.35"/>`);
  // head
  if (race.horns) p.push(`<path d="M44 24 Q34 6 40 -2 Q44 12 54 18 Z" fill="#3a2a2a" ${o()}/><path d="M70 18 Q76 2 88 0 Q80 12 78 24 Z" fill="#3a2a2a" ${o()}/>`);
  if (race.ears === 'long') p.push(`<path d="M40 44 L18 30 L38 56 Z" fill="${skin}" ${o()}/>`);
  if (race.ears === 'point') p.push(`<path d="M40 44 L28 36 L38 54 Z" fill="${skin}" ${o()}/>`);
  p.push(`<circle cx="60" cy="46" r="27" fill="${skin}" ${o()}/>`);
  if (race.stone) p.push(`<path d="M44 34 l6 4 M48 60 l6 -3 M74 58 l4 4" stroke="${shade(skin, 0.7)}" stroke-width="2.5" stroke-linecap="round"/>`);
  if (race.leaves) p.push(`<path d="M40 22 Q50 2 66 10 Q56 14 52 26 Z" fill="#5fa04a" ${o()}/>`);
  // eyes and mouth (Castle-Crashers-like dots, but with brows: our own)
  p.push(`<ellipse cx="68" cy="44" rx="3.3" ry="4.6" fill="${OUT}"/><ellipse cx="81" cy="44" rx="3.3" ry="4.6" fill="${OUT}"/><circle cx="69" cy="42.5" r="1.1" fill="#fff"/><circle cx="82" cy="42.5" r="1.1" fill="#fff"/>`);
  p.push(`<path d="M64 36 l9 1.5 M78 37.5 l8 -1" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>`);
  if (race.beard) p.push(`<path d="M50 54 Q52 84 74 84 Q90 80 88 52 Q80 62 70 60 Q60 60 50 54 Z" fill="${hair}" ${o()}/>`);
  else p.push(`<path d="M72 58 q5 3 10 0" fill="none" stroke="${OUT}" stroke-width="2.2" stroke-linecap="round"/>`);
  if (race.tusks) p.push(`<path d="M71 57 l1 -6 l3 6 Z M81 57 l1 -6 l3 6 Z" fill="#fff8e8" ${o(' stroke-width="1.6"')}/>`);
  p.push(hatSvg(look.hat ?? 'none', team, hair));
  // weapon arm: weapon, then the arm, then the hand over the grip
  const hand = twoHandLong ? { x: 82, y: 94 } : shape === 'bow' ? { x: 90, y: 90 } : shape === 'crossbow' ? { x: 80, y: 92 } : { x: 88, y: 96 };
  const angle = shape === 'bow' || shape === 'crossbow' || shape === 'fist' || shape === 'gauntlet' || shape === 'sling' ? 0 : twoHandLong ? 8 : 24; // lean forward, away from the face
  p.push(`<g transform="translate(${hand.x} ${hand.y}) rotate(${angle})">${weaponSvg(shape)}</g>`);
  const sleeve = armor === 'heavy' ? METAL : bodyFill;
  p.push(`<path d="M64 80 Q76 86 ${hand.x} ${hand.y}" fill="none" stroke="${OUT}" stroke-width="${11 + SW * 2}" stroke-linecap="round"/><path d="M64 80 Q76 86 ${hand.x} ${hand.y}" fill="none" stroke="${sleeve}" stroke-width="11" stroke-linecap="round"/>`);
  if (shape !== 'gauntlet') p.push(`<circle cx="${hand.x}" cy="${hand.y}" r="${shape === 'fist' ? 8 : 6.5}" fill="${armor === 'heavy' ? METAL : skin}" ${o()}/>`);
  else p.push(`<g transform="translate(${hand.x} ${hand.y})">${weaponSvg('gauntlet')}</g>`);

  const s = race.scale ?? 1;
  let inner = p.join('');
  if (s !== 1 || race.stocky) inner = `<g transform="translate(60 146) scale(${race.stocky ? 1.06 : s} ${s}) translate(-60 -146)">${inner}</g>`;
  if (f.facing === 'left') inner = `<g transform="translate(120 0) scale(-1 1)">${inner}</g>`;
  if (f.down) inner = `<g transform="translate(60 120) rotate(${f.facing === 'left' ? -90 : 90}) scale(0.62) translate(-60 -80)">${inner}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -26 148 176" width="148" height="176">${inner}</svg>`;
}
