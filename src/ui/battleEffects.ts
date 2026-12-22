// Battle effects on the map (BATTLE_VISUALS_PLAN B1): turns an engine cue (an attack, a cast, an item used) into the
// effect the map draws: what flies from the actor to the target (arrows, bolts, stones, thrown weapons, flasks on an
// arc, magic darts), beams for rays, and what plays where it lands (energy bursts over the spell's squares, a healing
// glow, a buff shimmer, an enchantment swirl, clouds, glue, potion bubbles, a slash streak). Picked from the spell's own
// data (damage energy, effect kind, area, attack, school), the weapon and the item, so every spell gets one.
// Pure: no DOM; BattleFx.tsx draws the parts.
import type { Combatant, Cue } from '../engine/combat';
import type { Pos } from '../engine/types';
import { SPELLS, type SpellDef } from '../engine/data/spells';

/** How a part looks. Flying looks travel from `from` to `to`; the rest play on squares. */
export type FxStyle =
  // flying
  | 'arrow' | 'bolt' | 'stone' | 'spin' | 'javelin' | 'flask' | 'dart' | 'orb' | 'beam'
  // on squares
  | 'flame' | 'frost' | 'acid' | 'spark' | 'ring' | 'force' | 'light' | 'glow' | 'drain' | 'shimmer' | 'swirl'
  | 'cloud' | 'web' | 'slick' | 'glue' | 'bubbles' | 'slash' | 'glitter' | 'prism';

export interface FxPart {
  style: FxStyle;
  /** Colours, light to dark. */
  palette: string[];
  /** Flying parts: start and end squares (the actor's and the target's). */
  from?: Pos; to?: Pos;
  /** Parts on squares: the squares (area spells) or the one square of the target. */
  squares?: Pos[];
  /** Start, after the cue, and length, in ms. */
  delay: number; dur: number;
  /** Several of the same (magic missile darts). */
  count?: number;
}

export const PALETTES = {
  fire: ['#fff3b0', '#ffb347', '#ff5e2b', '#a8200d'],
  cold: ['#ffffff', '#bfefff', '#6fc8ff', '#2a6fd1'],
  acid: ['#eaffb0', '#9be35a', '#3fa82c', '#1d5e1a'],
  electricity: ['#ffffff', '#fff57a', '#ffd21f', '#8a7cff'],
  sonic: ['#ffffff', '#f3d9ff', '#c48cff', '#7a4fc2'],
  force: ['#ffffff', '#d6c4ff', '#9a6bff', '#5a2fc2'],
  light: ['#ffffff', '#fff6c8', '#ffe27a', '#e0a92b'],
  moonlight: ['#ffffff', '#e6ecff', '#a9b8ff', '#5f6fc9'],
  heal: ['#ffffff', '#d6ffd8', '#7dee8b', '#2fae4a'],
  negative: ['#d9c2ff', '#9a6bd1', '#5a2f8a', '#24103e'],
  buff: ['#ffffff', '#fff2b0', '#ffd34d', '#c99a1e'],
  enchant: ['#ffe6fa', '#ff9ae6', '#d15fd1', '#7d2a8a'],
  illusion: ['#ffffff', '#d0f0ff', '#b8a8ff', '#7a6fd1'],
  divination: ['#ffffff', '#d8ecff', '#8fc4ff', '#3f7fd1'],
  abjuration: ['#ffffff', '#cfeaff', '#7fd4ff', '#2f8fc9'],
  smoke: ['#f0f0f0', '#c4c4c4', '#8f8f8f', '#5a5a5a'],
  stink: ['#f4ffc8', '#cfe07a', '#97a83f', '#5e6b22'],
  glue: ['#e8d3a8', '#c49a5a', '#8a6233', '#4f3518'],
  steel: ['#ffffff', '#e6eef5', '#a9b8c6', '#5f6f7d'],
  wood: ['#f2dcb0', '#c9a06a', '#8a6233', '#4f3518'],
  stone: ['#e8e2d6', '#b9b1a2', '#7d7566', '#4a443a'],
} as const satisfies Record<string, readonly string[]>;
const P = (k: keyof typeof PALETTES) => [...PALETTES[k]];

/** Squares between two positions, Chebyshev (5-ft steps), for travel times. */
const dist = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** Travel time of a projectile: quick, a little longer over more squares. */
export const flightMs = (a: Pos, b: Pos) => Math.max(140, Math.min(480, 60 * dist(a, b)));
/** Flying parts leave after the wind-up of the attack animation (P2). */
export const LAUNCH_MS = 220;

const BOWS = /bow$|^shortbow|^longbow/;
const CROSSBOWS = /crossbow/;
const SPIN = /dagger|axe|hammer|club|starknife|shuriken|light_mace|throwing|chakram|boomerang|sickle/;
const SPEARS = /javelin|spear|trident|pilum|harpoon/;

/** What a weapon looks like in flight (ranged and thrown attacks). */
export function flightLook(weaponId: string): FxStyle {
  if (CROSSBOWS.test(weaponId)) return 'bolt';
  if (BOWS.test(weaponId)) return 'arrow';
  if (/sling/.test(weaponId)) return 'stone';
  if (/dart/.test(weaponId)) return 'dart';
  if (SPEARS.test(weaponId)) return 'javelin';
  if (SPIN.test(weaponId)) return 'spin';
  return 'spin';
}
const flightPalette = (look: FxStyle): string[] => (look === 'stone' ? P('stone') : look === 'arrow' || look === 'javelin' ? P('wood') : P('steel'));

/** The look of a spell's energy or kind, and its colours. */
export function spellLook(s: SpellDef): { style: FxStyle; palette: string[] } {
  const e = s.effect;
  const energy = e.kind === 'damage' || e.kind === 'dot' ? e.energy : undefined;
  if (s.id === 'glitterdust') return { style: 'glitter', palette: P('buff') };
  if (e.kind === 'colorSpray') return { style: 'prism', palette: ['#ff5e5e', '#ffd34d', '#7dee8b', '#6fc8ff', '#c48cff'] };
  if (e.kind === 'missiles') return { style: 'force', palette: P('force') };
  if (energy === 'fire') return { style: 'flame', palette: P('fire') };
  if (energy === 'cold') return { style: 'frost', palette: P('cold') };
  if (energy === 'acid') return { style: 'acid', palette: P('acid') };
  if (energy === 'electricity') return { style: 'spark', palette: P('electricity') };
  if (energy === 'force' || energy === 'bludgeoning') return { style: 'force', palette: P('force') };
  if (energy === 'light') return { style: 'light', palette: P('light') };
  if (energy === 'moonlight') return { style: 'light', palette: P('moonlight') };
  if (s.descriptors?.includes('sonic')) return { style: 'ring', palette: P('sonic') };
  if (e.kind === 'zone') {
    if (e.zone === 'grease') return { style: 'slick', palette: ['#f2f0d0', '#c9c27a', '#8a8236', '#4f4a18'] };
    if (e.zone === 'web') return { style: 'web', palette: ['#ffffff', '#e8e8e8', '#b9b9b9', '#7d7d7d'] };
    if (e.zone === 'stinking') return { style: 'cloud', palette: P('stink') };
    return { style: 'cloud', palette: P('smoke') };
  }
  if (e.kind === 'heal' || e.kind === 'stabilize') return { style: 'glow', palette: P('heal') };
  if (s.school === 'necromancy' || e.kind === 'strPenalty') return { style: 'drain', palette: P('negative') };
  if (e.kind === 'sleep' || (s.school === 'enchantment' && e.kind === 'condition')) return { style: 'swirl', palette: P('enchant') };
  if (s.school === 'illusion') return { style: 'shimmer', palette: P('illusion') };
  if (s.school === 'divination') return { style: 'shimmer', palette: P('divination') };
  if (s.school === 'abjuration') return { style: 'shimmer', palette: P('abjuration') };
  if (e.kind === 'buff' || e.kind === 'remove' || e.kind === 'dispel') return { style: 'shimmer', palette: P('buff') };
  if (s.school === 'enchantment') return { style: 'swirl', palette: P('enchant') };
  return { style: 'shimmer', palette: P('buff') };
}

/** What a potion looks like as it is drunk: bubbles in a colour of its own. */
const POTION_COLOURS: Record<string, keyof typeof PALETTES> = {
  potion_clw: 'heal', potion_shield_of_faith: 'buff', potion_mage_armor: 'force', potion_enlarge: 'buff',
  potion_invisibility: 'illusion', potion_vanish: 'illusion', potion_blur: 'illusion', potion_bulls_strength: 'fire',
};

/** Where a creature is, for effects (undefined if it is gone). */
export type PosOf = (id: string) => Pos | undefined;

/** The effect parts for one cue. Empty when there is nothing to draw (a self-buff with no position, an unknown spell). */
export function fxFor(q: Cue, posOf: PosOf): FxPart[] {
  const from = posOf(q.by);
  if (!from) return [];
  const to = q.target ? posOf(q.target) : undefined;
  const parts: FxPart[] = [];
  const fly = (style: FxStyle, palette: string[], end: Pos, count?: number): number => {
    const dur = flightMs(from, end);
    parts.push({ style, palette, from, to: end, delay: LAUNCH_MS, dur, count });
    return LAUNCH_MS + dur;
  };

  // items: potions, smokesticks, flasks
  if (q.kind === 'item' && q.item) {
    if (q.item === 'smokestick') { parts.push({ style: 'cloud', palette: P('smoke'), squares: q.squares ?? [q.point ?? from], delay: 0, dur: 900 }); return parts; }
    parts.push({ style: 'bubbles', palette: P(POTION_COLOURS[q.item] ?? 'heal'), squares: [from], delay: 0, dur: 800 });
    if (q.spell && SPELLS[q.spell]) { const l = spellLook(SPELLS[q.spell]); parts.push({ ...l, squares: [from], delay: 380, dur: 600 }); }
    return parts;
  }
  if ((q.kind === 'ranged' || q.kind === 'melee') && to) {
    // bombs and flasks fly on an arc and burst where they land
    const bomb = q.use?.startsWith('bomb:') ? q.use.slice(5) : undefined;
    const flask = q.item === 'alchemists_fire' ? 'fire' : q.item === 'tanglefoot_bag' ? 'tanglefoot' : undefined;
    const kind = bomb ?? flask;
    if (kind) {
      const at = fly('flask', kind === 'tanglefoot' ? P('glue') : kind === 'acid' ? P('acid') : kind === 'stink' ? P('stink') : kind === 'smoke' ? P('smoke') : P('fire'), to);
      const land: { style: FxStyle; palette: string[] } =
        kind === 'tanglefoot' ? { style: 'glue', palette: P('glue') } : kind === 'acid' ? { style: 'acid', palette: P('acid') }
        : kind === 'stink' ? { style: 'cloud', palette: P('stink') } : kind === 'smoke' ? { style: 'cloud', palette: P('smoke') } : { style: 'flame', palette: P('fire') };
      parts.push({ ...land, squares: [to], delay: at, dur: 650 });
      return parts;
    }
    if (q.kind === 'ranged') { const look = flightLook(q.use ?? ''); fly(look, flightPalette(look), to); return parts; }
    parts.push({ style: 'slash', palette: P('steel'), squares: [to], delay: 160, dur: 260 });
    return parts;
  }
  if (q.kind === 'cast' && q.spell) {
    const s = SPELLS[q.spell];
    if (!s) return [];
    const look = spellLook(s);
    // a gather of light at the caster's hands
    parts.push({ style: 'shimmer', palette: look.palette, squares: [from], delay: 0, dur: 420 });
    if (s.effect.kind === 'missiles') {
      if (!to) return parts;
      const at = fly('dart', P('force'), to, 3);
      parts.push({ style: 'force', palette: P('force'), squares: [to], delay: at, dur: 380 });
      return parts;
    }
    if (s.area && q.squares?.length) {
      // cones and lines sweep out from the caster; bursts from a point land after a bolt flies there
      let delay = 300;
      if (s.area.origin === 'point' && q.point && look.style === 'flame') delay = fly('orb', look.palette, q.point);
      else if (s.area.origin === 'point' && q.point && s.area.shape === 'burst' && look.style !== 'cloud' && look.style !== 'slick' && look.style !== 'web') delay = fly('orb', look.palette, q.point);
      parts.push({ ...look, squares: q.squares, delay, dur: look.style === 'cloud' || look.style === 'slick' || look.style === 'web' ? 900 : 700 });
      return parts;
    }
    if (to && q.target !== q.by) {
      if (s.attack === 'rangedTouch') {
        parts.push({ style: 'beam', palette: look.palette, from, to, delay: LAUNCH_MS, dur: 380 });
        parts.push({ ...look, squares: [to], delay: LAUNCH_MS + 120, dur: 520 });
        return parts;
      }
      if (s.attack !== 'meleeTouch' && s.who === 'enemy' && look.style !== 'swirl' && look.style !== 'drain' && look.style !== 'shimmer') {
        const at = fly('orb', look.palette, to);
        parts.push({ ...look, squares: [to], delay: at, dur: 560 });
        return parts;
      }
      parts.push({ ...look, squares: [to], delay: 300, dur: 620 });
      return parts;
    }
    // self spells
    parts.push({ ...look, squares: [from], delay: 260, dur: 640 });
    return parts;
  }
  return parts;
}

/** How long the effect of a cue lasts, in ms (when the map can drop it). */
export const fxLength = (parts: FxPart[]) => parts.reduce((m, p) => Math.max(m, p.delay + p.dur + Math.max(0, ...waves(p.squares ?? []))), 0);

/** An area ripples out from its middle: how much later each square starts, in ms (45 ms a square). */
export function waves(squares: Pos[]): number[] {
  if (squares.length < 2) return squares.map(() => 0);
  const mx = squares.reduce((t, s) => t + s.x, 0) / squares.length, my = squares.reduce((t, s) => t + s.y, 0) / squares.length;
  return squares.map((s) => Math.round(Math.hypot(s.x - mx, s.y - my) * 45));
}

// ---------------- B5: magic weapons glow ----------------

/** How a fighter's weapon in hand glows: its own enhancement (+1 to +5, pale blue) or a spell or arcane pool on it
 *  (Magic Weapon, the magus's pool: violet, which wins when both apply). Undefined for a plain weapon or none. */
export interface WeaponGlow { level: number; colour: string; source: 'weapon' | 'magic' }
export function weaponGlow(c: Combatant): WeaponGlow | undefined {
  const p = c.sb.weapons.find((w) => w.key === c.wielded);
  if (!p || p.natural || p.weaponId === 'unarmed') return undefined;
  const own = +(/^\+(\d)/.exec(p.name)?.[1] ?? 0);
  let spell = 0;
  for (const e of c.effects) for (const m of e.mods ?? []) {
    if (m.target === 'weaponEnh' || (m.target === 'weaponEnhPool' && p.kind === 'melee')) spell = Math.max(spell, m.value);
  }
  if (spell > 0) return { level: Math.min(5, Math.max(own, spell)), colour: '#c08aff', source: 'magic' };
  if (own > 0) return { level: own, colour: '#9fdcff', source: 'weapon' };
  return undefined;
}
