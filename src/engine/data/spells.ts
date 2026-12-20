import type { Modifier } from '../types';
import type { ConditionId, EffectFlags } from '../effects';
import { EXTRACTS_PER_DAY } from './alchemy';
import { RANGER_PER_DAY } from './ranger';
import { BARD_PER_DAY } from './bard';
import { archetypePerDay } from './archetypes';
// Oracle per-day table (inlined to avoid a circular import with data/oracle.ts, which reads SPELLS).
const ORACLE_PER_DAY: Record<number, number[]> = { 1: [0, 3], 2: [0, 4], 3: [0, 5], 4: [0, 6, 3], 5: [0, 6, 4], 6: [0, 6, 5, 3] };

// PF1 Core Rulebook spells (OGL), levels 0–3 (the E6 ceiling). Each spell is data: the
// casting engine (magic.ts) only knows a handful of effect kinds, so adding a spell rarely
// needs engine code.

export type SpellRange = 'personal' | 'touch' | 'close' | 'medium' | 'long' | 'ft30';
export type Who = 'self' | 'ally' | 'any' | 'enemy';

export type SpellEffect =
  /** capped: the dice grow with caster level up to a cap, which Intensified Spell raises by 5 levels (capUp = 5). */
  | { kind: 'damage'; dice: (cl: number, capUp?: number) => string; capped?: boolean; energy: string; rider?: { cond: ConditionId; rounds: number; save: 'fort' | 'ref' | 'will' } }
  | { kind: 'missiles' } // magic missile
  | { kind: 'heal'; dice: (cl: number) => string }
  | { kind: 'buff'; mods?: (cl: number) => Modifier[]; flags?: EffectFlags; sizeStep?: number; images?: (cl: number) => string; tempHp?: (cl: number) => string }
  | { kind: 'condition'; cond: ConditionId; rounds: (cl: number) => number | string; onSave?: { cond: ConditionId; rounds: number }; eachRound?: boolean }
  | { kind: 'colorSpray' }
  | { kind: 'sleep'; hdTotal: number }
  | { kind: 'dot'; first: string; then: string; extraRounds: (cl: number) => number; energy: string }
  | { kind: 'strPenalty'; dice: (cl: number) => string }
  | { kind: 'stabilize' }
  | { kind: 'dispel' }
  /** Ends listed effects on an ally (remove fear, remove paralysis); `source` limits an id to one origin (Slow's staggered). */
  | { kind: 'remove'; ends: { id: string; source?: string; magic?: boolean }[] }
  /** A lingering area on the map (grease, web, fog, stinking cloud): see zones.ts. */
  | { kind: 'zone'; zone: 'grease' | 'web' | 'fog' | 'stinking' }
  | { kind: 'spiritualWeapon' };

export interface SpellDef {
  id: string;
  name: string;
  school: string;
  /** Spell level per class list (alchemist = extract formula level). */
  levels: { cleric?: number; wizard?: number; alchemist?: number; magus?: number; ranger?: number; witch?: number; bard?: number };
  cast: 'standard' | 'full';
  range: SpellRange;
  who: Who;
  area?: { shape: 'burst' | 'cone' | 'line' | 'square'; ft: number; origin: 'caster' | 'point'; affects?: 'all' | 'allies' | 'enemies' };
  attack?: 'meleeTouch' | 'rangedTouch';
  save?: { type: 'fort' | 'ref' | 'will'; on: 'negates' | 'half' | 'partial' };
  /** Rounds: base + perLevel × CL, times unit (minute = 10 rounds, hour = 600). */
  duration?: { base?: number; perLevel?: number; unit: 'round' | 'minute' | 'hour'; max?: number };
  effect: SpellEffect;
  humanoidOnly?: boolean;
  maxHd?: number;
  /** After being affected, the target is immune to this spell for N rounds (Daze: 1 minute). */
  immunityRounds?: number;
  /** A fear effect (Fearless: halflings get +2 on the save). */
  fear?: boolean;
  /** Descriptors that matter to bardic performance: countersong (sonic, language), distraction (pattern, figment). */
  descriptors?: ('sonic' | 'language' | 'pattern' | 'figment')[];
  tags: ('damage' | 'buff' | 'heal' | 'control' | 'debuff' | 'utility')[];
  desc: string;
}

const m = (target: Modifier['target'], value: number, type: Modifier['type'], source: string): Modifier => ({ target, value, type, source });

/** Metamagic a prepared caster can put on a spell (the spell takes a slot `levelUp` levels higher; its save DC is unchanged). */
export type Metamagic = 'intensify';
export const METAMAGIC: Record<Metamagic, { feat: string; name: string; levelUp: number }> = {
  intensify: { feat: 'intensify_spell', name: 'Intensified', levelUp: 1 },
};
/** A prepared-slot entry: "shocking_grasp", or "shocking_grasp+intensify" (listed one spell level higher). */
export function parsePrepared(entry: string): { spell: string; meta?: Metamagic } {
  const [spell, meta] = entry.split('+');
  return meta && meta in METAMAGIC ? { spell, meta: meta as Metamagic } : { spell };
}
/** Intensified Spell works on spells whose damage dice are capped by caster level. */
export const canIntensify = (s?: SpellDef) => !!s && s.effect.kind === 'damage' && !!s.effect.capped;
export const capUp = (meta?: Metamagic) => (meta === 'intensify' ? 5 : 0);
/** Display name of a prepared-slot entry ("Intensified Shocking Grasp"). */
export function preparedName(entry: string): string {
  const p = parsePrepared(entry);
  return `${p.meta ? `${METAMAGIC[p.meta].name} ` : ''}${SPELLS[p.spell]?.name ?? p.spell}`;
}
const minCl = (cl: number, max: number) => Math.min(cl, max);

const S: SpellDef[] = [
  // ---------------- level 0 ----------------
  { id: 'guidance', name: 'Guidance', school: 'divination', levels: { cleric: 0, witch: 0 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { base: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 1, 'competence', 'Guidance'), m('fort', 1, 'competence', 'Guidance'), m('ref', 1, 'competence', 'Guidance'), m('will', 1, 'competence', 'Guidance')], flags: { dischargeOnAttack: true, dischargeOnSave: true } },
    desc: '+1 competence on your next attack roll or saving throw (1 min or until used).' },
  { id: 'resistance', name: 'Resistance', school: 'abjuration', levels: { cleric: 0, wizard: 0, witch: 0, bard: 0 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { base: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('fort', 1, 'resistance', 'Resistance'), m('ref', 1, 'resistance', 'Resistance'), m('will', 1, 'resistance', 'Resistance')] },
    desc: '+1 resistance bonus on saves for 1 minute.' },
  { id: 'virtue', name: 'Virtue', school: 'transmutation', levels: { cleric: 0 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { base: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', tempHp: () => '1' }, desc: '+1 temporary hit point for 1 minute.' },
  { id: 'stabilize', name: 'Stabilize', school: 'conjuration', levels: { cleric: 0, witch: 0 }, cast: 'standard', range: 'close', who: 'any', tags: ['heal'],
    effect: { kind: 'stabilize' }, desc: 'A dying creature becomes stable.' },
  { id: 'daze', name: 'Daze', school: 'enchantment', levels: { wizard: 0, magus: 0, witch: 0, bard: 0 }, cast: 'standard', range: 'close', who: 'enemy', humanoidOnly: true, maxHd: 4,
    save: { type: 'will', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'dazed', rounds: () => 1 }, immunityRounds: 10,
    desc: 'A humanoid of 4 HD or less is dazed for 1 round (Will negates); then immune to Daze for 1 minute.' },
  { id: 'ray_of_frost', name: 'Ray of Frost', school: 'evocation', levels: { wizard: 0, magus: 0 }, cast: 'standard', range: 'close', who: 'enemy', attack: 'rangedTouch',
    tags: ['damage'], effect: { kind: 'damage', dice: () => '1d3', energy: 'cold' }, desc: 'Ranged touch: 1d3 cold.' },
  { id: 'acid_splash', name: 'Acid Splash', school: 'conjuration', levels: { wizard: 0, magus: 0 }, cast: 'standard', range: 'close', who: 'enemy', attack: 'rangedTouch',
    tags: ['damage'], effect: { kind: 'damage', dice: () => '1d3', energy: 'acid' }, desc: 'Ranged touch: 1d3 acid.' },
  { id: 'flare', name: 'Flare', school: 'evocation', levels: { wizard: 0, magus: 0, bard: 0 }, cast: 'standard', range: 'close', who: 'enemy', save: { type: 'fort', on: 'negates' },
    tags: ['debuff'], effect: { kind: 'condition', cond: 'dazzled', rounds: () => 10 }, desc: 'Dazzled (−1 attack) for 1 minute (Fort negates).' },

  // ---------------- level 1 ----------------
  { id: 'bless', name: 'Bless', school: 'enchantment', levels: { cleric: 1 }, cast: 'standard', range: 'personal', who: 'ally',
    area: { shape: 'burst', ft: 50, origin: 'caster', affects: 'allies' }, duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 1, 'morale', 'Bless')] }, desc: 'You and allies within 50 ft: +1 morale on attack rolls (1 min/level).' },
  { id: 'shield_of_faith', name: 'Shield of Faith', school: 'abjuration', levels: { cleric: 1 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: (cl) => [m('ac', 2 + Math.min(3, Math.floor(cl / 6)), 'deflection', 'Shield of Faith')] }, desc: '+2 deflection bonus to AC (+1 per 6 levels).' },
  { id: 'divine_favor', name: 'Divine Favor', school: 'evocation', levels: { cleric: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { base: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: (cl) => { const b = Math.max(1, Math.min(3, Math.floor(cl / 3))); return [m('attack', b, 'luck', 'Divine Favor'), m('damage', b, 'luck', 'Divine Favor')]; } },
    desc: '+1 luck on attack and weapon damage per 3 levels (min +1, max +3) for 1 minute.' },
  { id: 'cure_light_wounds', name: 'Cure Light Wounds', school: 'conjuration', levels: { cleric: 1, alchemist: 1, witch: 1, bard: 1 }, cast: 'standard', range: 'touch', who: 'ally', tags: ['heal'],
    effect: { kind: 'heal', dice: (cl) => `1d8+${minCl(cl, 5)}` }, desc: 'Heal 1d8 + CL (max +5).' },
  { id: 'inflict_light_wounds', name: 'Inflict Light Wounds', school: 'necromancy', levels: { cleric: 1, witch: 1 }, cast: 'standard', range: 'touch', who: 'enemy', attack: 'meleeTouch',
    save: { type: 'will', on: 'half' }, tags: ['damage'], effect: { kind: 'damage', dice: (cl) => `1d8+${minCl(cl, 5)}`, energy: 'negative energy' },
    desc: 'Melee touch: 1d8 + CL (max +5) negative energy, Will half.' },
  { id: 'remove_fear', name: 'Remove Fear', school: 'abjuration', levels: { cleric: 1, bard: 1 }, cast: 'standard', range: 'close', who: 'ally', tags: ['utility'],
    effect: { kind: 'remove', ends: [{ id: 'frightened' }, { id: 'shaken' }] },
    desc: 'Ends fear on one ally (shaken, frightened). The +4 morale bonus against later fear is not in the game yet.' },
  { id: 'cause_fear', name: 'Cause Fear', school: 'necromancy', levels: { cleric: 1, wizard: 1, witch: 1, bard: 1 }, cast: 'standard', range: 'close', who: 'enemy', maxHd: 5, fear: true,
    save: { type: 'will', on: 'partial' }, tags: ['control'],
    effect: { kind: 'condition', cond: 'frightened', rounds: () => '1d4', onSave: { cond: 'shaken', rounds: 1 } },
    desc: 'A creature of 5 HD or less is frightened 1d4 rounds; on a save, shaken 1 round.' },
  { id: 'command', name: 'Command (Halt)', school: 'enchantment', levels: { cleric: 1, witch: 1 }, descriptors: ['language'], cast: 'standard', range: 'close', who: 'enemy',
    save: { type: 'will', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'halted', rounds: () => 1 },
    desc: '"Halt!" — the target takes no actions on its next turn (Will negates).' },
  { id: 'doom', name: 'Doom', school: 'necromancy', levels: { cleric: 1 }, fear: true, cast: 'standard', range: 'medium', who: 'enemy', save: { type: 'will', on: 'negates' },
    tags: ['debuff'], effect: { kind: 'condition', cond: 'shaken', rounds: (cl) => cl * 10 }, desc: 'Shaken (−2 attack, saves) for 1 min/level (Will negates).' },
  { id: 'magic_weapon', name: 'Magic Weapon', school: 'transmutation', levels: { cleric: 1, wizard: 1 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('weaponEnh', 1, 'enhancement', 'Magic Weapon')] },
    desc: 'Weapon gains +1 enhancement (doesn\'t stack with a better one).' },
  { id: 'magic_missile', name: 'Magic Missile', school: 'evocation', levels: { wizard: 1, magus: 1 }, cast: 'standard', range: 'medium', who: 'enemy', tags: ['damage'],
    effect: { kind: 'missiles' }, desc: '1 missile +1 per two levels above 1st (max 5), 1d4+1 force each. Never misses.' },
  { id: 'shield', name: 'Shield', school: 'abjuration', levels: { wizard: 1, alchemist: 1, magus: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ac', 4, 'shield', 'Shield')] }, desc: '+4 shield bonus to AC.' },
  { id: 'mage_armor', name: 'Mage Armor', school: 'conjuration', levels: { wizard: 1, witch: 1 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'hour' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ac', 4, 'armor', 'Mage Armor')] }, desc: '+4 armor bonus to AC.' },
  { id: 'burning_hands', name: 'Burning Hands', school: 'evocation', levels: { wizard: 1, magus: 1, witch: 1 }, cast: 'standard', range: 'personal', who: 'enemy',
    area: { shape: 'cone', ft: 15, origin: 'caster' }, save: { type: 'ref', on: 'half' }, tags: ['damage'],
    effect: { kind: 'damage', dice: (cl, up = 0) => `${minCl(cl, 5 + up)}d4`, capped: true, energy: 'fire' }, desc: '15-ft cone: 1d4 fire per level (max 5d4), Reflex half.' },
  { id: 'color_spray', name: 'Color Spray', school: 'illusion', levels: { wizard: 1, magus: 1 }, descriptors: ['pattern'], cast: 'standard', range: 'personal', who: 'enemy',
    area: { shape: 'cone', ft: 15, origin: 'caster' }, save: { type: 'will', on: 'negates' }, tags: ['control'], effect: { kind: 'colorSpray' },
    desc: '15-ft cone. ≤2 HD: unconscious 2d4 rounds; 3–4 HD: blinded & stunned 1d4 rounds; 5+ HD: stunned 1 round. Will negates. Blind creatures are immune.' },
  { id: 'sleep', name: 'Sleep', school: 'enchantment', levels: { wizard: 1, witch: 1, bard: 1 }, cast: 'full', range: 'medium', who: 'enemy',
    area: { shape: 'burst', ft: 10, origin: 'point' }, save: { type: 'will', on: 'negates' }, maxHd: 4, tags: ['control'],
    effect: { kind: 'sleep', hdTotal: 4 }, desc: '4 HD of creatures (≤4 HD each) in a 10-ft burst fall asleep for 1 min/level. Full-round to cast.' },
  { id: 'enlarge_person', name: 'Enlarge Person', school: 'transmutation', levels: { wizard: 1, alchemist: 1, magus: 1, witch: 1 }, cast: 'full', range: 'close', who: 'ally', humanoidOnly: true,
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', sizeStep: 1, mods: () => [m('ability:str', 2, 'size', 'Enlarge Person'), m('ability:dex', -2, 'size', 'Enlarge Person')] },
    desc: 'Humanoid grows one size: +2 Str, −2 Dex, bigger weapon dice, 10-ft reach (Large), −1 attack/AC. 1 round to cast.' },
  { id: 'reduce_person', name: 'Reduce Person', school: 'transmutation', levels: { wizard: 1, alchemist: 1, magus: 1, witch: 1 }, cast: 'full', range: 'close', who: 'ally', humanoidOnly: true,
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', sizeStep: -1, mods: () => [m('ability:dex', 2, 'size', 'Reduce Person'), m('ability:str', -2, 'size', 'Reduce Person')] },
    desc: 'Humanoid shrinks one size: +2 Dex, −2 Str, smaller weapon dice, +1 attack/AC. 1 round to cast.' },
  { id: 'longstrider', name: 'Longstrider', school: 'transmutation', levels: { ranger: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 1, unit: 'hour' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('speed', 10, 'enhancement', 'Longstrider')] },
    desc: '+10 ft enhancement bonus to your speed.' },
  { id: 'gravity_bow', name: 'Gravity Bow', school: 'transmutation', levels: { ranger: 1, wizard: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('weaponSizeRanged', 1, 'untyped', 'Gravity Bow')] },
    desc: 'Your arrows and bolts deal damage as if the bow were one size larger (1d8 → 2d6).' },
  { id: 'lead_blades', name: 'Lead Blades', school: 'transmutation', levels: { ranger: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('weaponSizeMelee', 1, 'untyped', 'Lead Blades')] },
    desc: 'Your melee weapons deal damage as if one size larger (1d8 → 2d6).' },
  { id: 'ray_of_enfeeblement', name: 'Ray of Enfeeblement', school: 'necromancy', levels: { wizard: 1 }, cast: 'standard', range: 'close', who: 'enemy', attack: 'rangedTouch',
    save: { type: 'fort', on: 'half' }, duration: { perLevel: 1, unit: 'round' }, tags: ['debuff'],
    effect: { kind: 'strPenalty', dice: (cl) => `1d6+${Math.min(5, Math.floor(cl / 2))}` }, desc: 'Ranged touch: Strength penalty 1d6 + 1 per two levels (max +5), Fort half.' },
  { id: 'shocking_grasp', name: 'Shocking Grasp', school: 'evocation', levels: { wizard: 1, magus: 1 }, cast: 'standard', range: 'touch', who: 'enemy', attack: 'meleeTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: (cl, up = 0) => `${minCl(cl, 5 + up)}d6`, capped: true, energy: 'electricity' }, desc: 'Melee touch: 1d6 electricity per level (max 5d6); +3 to hit vs metal armor.' },
  { id: 'true_strike', name: 'True Strike', school: 'divination', levels: { wizard: 1, alchemist: 1, magus: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { base: 2, unit: 'round' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 20, 'insight', 'True Strike')], flags: { trueStrike: true, dischargeOnAttack: true } },
    desc: '+20 insight on your next attack; ignores concealment and mirror images (forum ruling).' },
  // Wizard arcane school powers (Core pp. 79-82), not spells: cast through the 'schoolPower' action at caster level =
  // wizard level (levels: none, so nobody learns them). Variants pick the result for the target's Hit Dice or state.
  { id: 'school_acid_dart', name: 'Acid Dart', school: 'conjuration', levels: {}, cast: 'standard', range: 'ft30', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: (cl) => `1d6+${Math.floor(cl / 2)}`, energy: 'acid' }, desc: 'Ranged touch, 30 ft: 1d6 acid + 1 per two wizard levels.' },
  { id: 'school_force_missile', name: 'Force Missile', school: 'evocation', levels: {}, cast: 'standard', range: 'medium', who: 'enemy', tags: ['damage'],
    effect: { kind: 'damage', dice: () => '1d4', energy: 'force' }, desc: 'Never misses: 1d4 force + your Intense Spells bonus.' },
  { id: 'school_telekinetic_fist', name: 'Telekinetic Fist', school: 'transmutation', levels: {}, cast: 'standard', range: 'ft30', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: (cl) => `1d4+${Math.floor(cl / 2)}`, energy: 'bludgeoning' }, desc: 'Ranged touch, 30 ft: 1d4 bludgeoning + 1 per two wizard levels.' },
  { id: 'school_blinding_ray', name: 'Blinding Ray', school: 'illusion', levels: {}, cast: 'standard', range: 'ft30', who: 'enemy', attack: 'rangedTouch', tags: ['control'],
    effect: { kind: 'condition', cond: 'blinded', rounds: () => 1 }, desc: 'Ranged touch, 30 ft: blinded for 1 round.' },
  { id: 'school_blinding_ray_dazzle', name: 'Blinding Ray', school: 'illusion', levels: {}, cast: 'standard', range: 'ft30', who: 'enemy', attack: 'rangedTouch', tags: ['debuff'],
    effect: { kind: 'condition', cond: 'dazzled', rounds: () => 1 }, desc: 'Ranged touch, 30 ft: dazzled for 1 round (more Hit Dice than your wizard level).' },
  { id: 'school_dazing_touch', name: 'Dazing Touch', school: 'enchantment', levels: {}, cast: 'standard', range: 'touch', who: 'enemy', attack: 'meleeTouch', tags: ['control'],
    effect: { kind: 'condition', cond: 'dazed', rounds: () => 1 }, desc: 'Melee touch: dazed for 1 round (no more Hit Dice than your wizard level).' },
  { id: 'school_grave_touch', name: 'Grave Touch', school: 'necromancy', levels: {}, cast: 'standard', range: 'touch', who: 'enemy', attack: 'meleeTouch', tags: ['debuff'], fear: true,
    effect: { kind: 'condition', cond: 'shaken', rounds: (cl) => Math.max(1, Math.floor(cl / 2)) }, desc: 'Melee touch: shaken for ½ wizard level rounds (min 1).' },
  { id: 'school_grave_touch_fear', name: 'Grave Touch', school: 'necromancy', levels: {}, cast: 'standard', range: 'touch', who: 'enemy', attack: 'meleeTouch', tags: ['control'], fear: true,
    effect: { kind: 'condition', cond: 'frightened', rounds: () => 1 }, desc: 'Melee touch on a shaken foe with fewer Hit Dice than your wizard level: frightened for 1 round.' },
  { id: 'school_diviners_fortune', name: 'Diviner\'s Fortune', school: 'divination', levels: {}, cast: 'standard', range: 'touch', who: 'ally', tags: ['buff'],
    duration: { base: 1, unit: 'round' },
    effect: { kind: 'buff', mods: (cl) => { const b = Math.max(1, Math.floor(cl / 2)); return (['attack', 'fort', 'ref', 'will', 'skill:acrobatics', 'skill:bluff', 'skill:perception', 'skill:senseMotive', 'skill:stealth'] as const).map((k) => m(k, b, 'insight', 'Diviner\'s Fortune')); } },
    desc: 'Touch: +½ wizard level (min +1) insight on attacks, saves and skill checks for 1 round.' },
  // Lunar oracle revelation (Su), not a spell: used through the 'revelation' action (levels: none, so nobody learns it).
  { id: 'moonbeam', name: 'Moonbeam', school: 'evocation', levels: {}, cast: 'standard', range: 'ft30', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: (cl) => `1d6+${Math.floor(cl / 2)}`, energy: 'moonlight', rider: { cond: 'blinded', rounds: 1, save: 'fort' } },
    desc: 'Ranged touch, 30 ft: 1d6 + 1 per two oracle levels; Fort or blinded 1 round.' },
  { id: 'snowball', name: 'Snowball', school: 'evocation', levels: { wizard: 1, magus: 1, witch: 1 }, cast: 'standard', range: 'close', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: (cl, up = 0) => `${minCl(cl, 5 + up)}d6`, capped: true, energy: 'cold', rider: { cond: 'staggered', rounds: 1, save: 'fort' } },
    desc: 'Ranged touch: 1d6 cold per level (max 5d6); Fort or staggered 1 round.' },

  { id: 'grease', name: 'Grease', school: 'conjuration', levels: { wizard: 1, magus: 1, bard: 1 }, cast: 'standard', range: 'close', who: 'enemy',
    area: { shape: 'square', ft: 10, origin: 'point' }, save: { type: 'ref', on: 'negates' }, duration: { perLevel: 1, unit: 'minute' }, tags: ['control'],
    effect: { kind: 'zone', zone: 'grease' },
    desc: '10-ft square of slick grease (1 min/level): creatures there fall prone (Reflex negates); difficult terrain; entering it means another Reflex save or fall.' },
  { id: 'obscuring_mist', name: 'Obscuring Mist', school: 'conjuration', levels: { cleric: 1, wizard: 1, magus: 1, witch: 1 }, cast: 'standard', range: 'personal', who: 'self',
    area: { shape: 'burst', ft: 20, origin: 'caster' }, duration: { perLevel: 1, unit: 'minute' }, tags: ['utility'],
    effect: { kind: 'zone', zone: 'fog' },
    desc: '20-ft fog around you (1 min/level): concealment (20%) within 5 ft, total concealment (50%, can\'t be targeted by spells) beyond.' },

  // ---------------- level 2 ----------------
  { id: 'invisibility', name: 'Invisibility', school: 'illusion', levels: { wizard: 2, alchemist: 2, magus: 2, bard: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', flags: { invisible: true } },
    desc: 'Invisible (1 min/level): attacks against you have 50% miss chance, no AoOs against you, spells can\'t target you; your attacks get +2 and deny Dex. Ends when you attack.' },
  { id: 'vanish', name: 'Vanish', school: 'illusion', levels: { wizard: 1, bard: 1 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'round', max: 5 }, tags: ['buff'], effect: { kind: 'buff', flags: { invisible: true } },
    desc: 'As invisibility, but only 1 round/level (max 5). Ends when you attack.' },
  { id: 'web', name: 'Web', school: 'conjuration', levels: { wizard: 2, magus: 2, witch: 2 }, cast: 'standard', range: 'medium', who: 'enemy',
    area: { shape: 'burst', ft: 20, origin: 'point' }, save: { type: 'ref', on: 'negates' }, duration: { perLevel: 10, unit: 'minute' }, tags: ['control'],
    effect: { kind: 'zone', zone: 'web' },
    desc: '20-ft spread of sticky webs (10 min/level): creatures are stuck (grappled: can\'t move, −2 attack, −4 Dex; Reflex negates); escape with CMB vs the spell DC; difficult terrain.' },
  { id: 'spiritual_weapon', name: 'Spiritual Weapon', school: 'evocation', levels: { cleric: 2 }, cast: 'standard', range: 'medium', who: 'enemy',
    duration: { perLevel: 1, unit: 'round' }, tags: ['damage'], effect: { kind: 'spiritualWeapon' },
    desc: 'A force weapon attacks the target now and on each of your turns (1 round/level): BAB + Wis, 1d8 + 1 per 3 levels (max +5) force. Jumps to a new foe if its target falls.' },
  { id: 'bulls_strength', name: "Bull's Strength", school: 'transmutation', levels: { cleric: 2, wizard: 2, alchemist: 2, magus: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ability:str', 4, 'enhancement', "Bull's Strength")] }, desc: '+4 enhancement to Strength.' },
  { id: 'bears_endurance', name: "Bear's Endurance", school: 'transmutation', levels: { cleric: 2, wizard: 2, alchemist: 2, magus: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ability:con', 4, 'enhancement', "Bear's Endurance")] }, desc: '+4 enhancement to Constitution (+2 HP/level).' },
  { id: 'cats_grace', name: "Cat's Grace", school: 'transmutation', levels: { wizard: 2, alchemist: 2, magus: 2, bard: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ability:dex', 4, 'enhancement', "Cat's Grace")] }, desc: '+4 enhancement to Dexterity.' },
  { id: 'barkskin', name: 'Barkskin', school: 'transmutation', levels: { alchemist: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 10, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: (cl) => [m('ac', Math.min(5, 2 + Math.max(0, Math.floor((cl - 3) / 3))), 'naturalEnh', 'Barkskin')] },
    desc: '+2 enhancement bonus to natural armor (+1 per three levels above 3rd, max +5). Stacks with a mutagen\'s natural armor; no help vs touch.' },
  { id: 'aid', name: 'Aid', school: 'enchantment', levels: { cleric: 2 }, cast: 'standard', range: 'touch', who: 'ally', duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 1, 'morale', 'Aid')], tempHp: (cl) => `1d8+${minCl(cl, 10)}` }, desc: '+1 morale on attacks and 1d8 + CL temporary HP.' },
  { id: 'cure_moderate_wounds', name: 'Cure Moderate Wounds', school: 'conjuration', levels: { cleric: 2, alchemist: 2, witch: 2, bard: 2 }, cast: 'standard', range: 'touch', who: 'ally', tags: ['heal'],
    effect: { kind: 'heal', dice: (cl) => `2d8+${minCl(cl, 10)}` }, desc: 'Heal 2d8 + CL (max +10).' },
  { id: 'inflict_moderate_wounds', name: 'Inflict Moderate Wounds', school: 'necromancy', levels: { cleric: 2, witch: 2 }, cast: 'standard', range: 'touch', who: 'enemy', attack: 'meleeTouch',
    save: { type: 'will', on: 'half' }, tags: ['damage'], effect: { kind: 'damage', dice: (cl) => `2d8+${minCl(cl, 10)}`, energy: 'negative energy' },
    desc: 'Melee touch: 2d8 + CL (max +10) negative energy, Will half.' },
  { id: 'remove_paralysis', name: 'Remove Paralysis', school: 'conjuration', levels: { cleric: 2 }, cast: 'standard', range: 'close', who: 'ally', tags: ['utility'],
    effect: { kind: 'remove', ends: [{ id: 'paralyzed' }, { id: 'staggered', magic: true }] },
    desc: 'Frees one creature from temporary paralysis (hold person) or magic that staggers it (slow, snowball). (Two to four targets with new saves is not in the game.)' },
  { id: 'hold_person', name: 'Hold Person', school: 'enchantment', levels: { cleric: 2, wizard: 3, witch: 2, bard: 2 }, cast: 'standard', range: 'medium', who: 'enemy', humanoidOnly: true,
    save: { type: 'will', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'paralyzed', rounds: (cl) => cl, eachRound: true },
    desc: 'Humanoid paralyzed (helpless) 1 round/level; new Will save each round (full-round action).' },
  { id: 'scorching_ray', name: 'Scorching Ray', school: 'evocation', levels: { wizard: 2, magus: 2 }, cast: 'standard', range: 'close', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: () => '4d6', energy: 'fire' }, desc: 'Ranged touch ray: 4d6 fire (a second ray needs CL 7 — beyond E6).' },
  { id: 'mirror_image', name: 'Mirror Image', school: 'illusion', levels: { wizard: 2, magus: 2, bard: 2 }, descriptors: ['figment'], cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', images: (cl) => `1d4+${Math.min(8, Math.floor(cl / 3))}` },
    desc: '1d4 + 1 per three levels illusory doubles; attacks may strike an image instead.' },
  { id: 'blur', name: 'Blur', school: 'illusion', levels: { wizard: 2, alchemist: 2, magus: 2, bard: 2 }, cast: 'standard', range: 'touch', who: 'ally', duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', flags: { concealment: 20 } }, desc: '20% concealment (miss chance).' },
  { id: 'glitterdust', name: 'Glitterdust', school: 'conjuration', levels: { wizard: 2, magus: 2, bard: 2 }, cast: 'standard', range: 'medium', who: 'enemy',
    area: { shape: 'burst', ft: 10, origin: 'point' }, save: { type: 'will', on: 'negates' }, tags: ['control'],
    effect: { kind: 'condition', cond: 'blinded', rounds: (cl) => cl, eachRound: true }, desc: 'Creatures in a 10-ft spread blinded 1 round/level (Will negates; new save each round).' },
  { id: 'acid_arrow', name: 'Acid Arrow', school: 'conjuration', levels: { wizard: 2, magus: 2 }, cast: 'standard', range: 'long', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'dot', first: '2d4', then: '2d4', extraRounds: (cl) => Math.floor(cl / 3), energy: 'acid' }, desc: 'Ranged touch: 2d4 acid now and for 1 more round per three levels.' },
  { id: 'false_life', name: 'False Life', school: 'necromancy', levels: { wizard: 2, alchemist: 2, witch: 2 }, cast: 'standard', range: 'personal', who: 'self', duration: { perLevel: 1, unit: 'hour' },
    tags: ['buff'], effect: { kind: 'buff', tempHp: (cl) => `1d10+${minCl(cl, 10)}` }, desc: '1d10 + CL temporary hit points.' },
  { id: 'blindness', name: 'Blindness/Deafness', school: 'necromancy', levels: { cleric: 3, wizard: 2, witch: 2, bard: 2 }, cast: 'standard', range: 'medium', who: 'enemy',
    save: { type: 'fort', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'blinded', rounds: () => Infinity }, desc: 'Blinded for the rest of the bout (Fort negates).' },

  // ---------------- bard spells (Core Rulebook, Advanced Player's Guide, Ultimate Magic, Ultimate Combat) ----------------
  // Only the bard has these in the game so far. Spells that hit several targets in the rules (Scare, Distressing Tone,
  // Cacophonous Call) affect one creature here, as most of the game's single-target spells do.
  { id: 'expeditious_retreat', name: 'Expeditious Retreat', school: 'transmutation', levels: { bard: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('speed', 30, 'enhancement', 'Expeditious Retreat')] },
    desc: '+30 ft enhancement bonus to your base land speed (1 min/level).' },
  { id: 'heightened_awareness', name: 'Heightened Awareness', school: 'divination', levels: { bard: 1 }, cast: 'standard', range: 'personal', who: 'self',
    duration: { perLevel: 10, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('skill:perception', 2, 'competence', 'Heightened Awareness')] },
    desc: '+2 competence bonus on Perception checks (10 min/level). The Knowledge bonus and the +4 initiative option are not in the game.' },
  { id: 'anticipate_peril', name: 'Anticipate Peril', school: 'divination', levels: { bard: 1 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: (cl) => [m('init', Math.min(5, cl), 'insight', 'Anticipate Peril')] },
    desc: 'Insight bonus on your first initiative check equal to caster level (max +5): cast it before the bout.' },
  { id: 'eagles_splendor', name: "Eagle's Splendor", school: 'transmutation', levels: { bard: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ability:cha', 4, 'enhancement', "Eagle's Splendor")] }, desc: '+4 enhancement to Charisma.' },
  { id: 'foxs_cunning', name: "Fox's Cunning", school: 'transmutation', levels: { bard: 2 }, cast: 'standard', range: 'touch', who: 'ally',
    duration: { perLevel: 1, unit: 'minute' }, tags: ['buff'], effect: { kind: 'buff', mods: () => [m('ability:int', 4, 'enhancement', "Fox's Cunning")] }, desc: '+4 enhancement to Intelligence.' },
  { id: 'daze_monster', name: 'Daze Monster', school: 'enchantment', levels: { bard: 2 }, cast: 'standard', range: 'medium', who: 'enemy', maxHd: 6,
    save: { type: 'will', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'dazed', rounds: () => 1 },
    desc: 'Any one creature of 6 HD or less is dazed for 1 round (Will negates). Like Daze, but not only humanoids.' },
  { id: 'scare', name: 'Scare', school: 'necromancy', levels: { bard: 2 }, cast: 'standard', range: 'medium', who: 'enemy', maxHd: 5, fear: true,
    save: { type: 'will', on: 'partial' }, tags: ['control'],
    effect: { kind: 'condition', cond: 'frightened', rounds: (cl) => cl, onSave: { cond: 'shaken', rounds: 1 } },
    desc: 'A creature of 5 HD or less is frightened for 1 round/level; on a save, shaken 1 round. (One target here, the rules allow one per three levels.)' },
  { id: 'cacophonous_call', name: 'Cacophonous Call', school: 'enchantment', levels: { bard: 2 }, cast: 'standard', range: 'close', who: 'enemy',
    save: { type: 'will', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'nauseated', rounds: (cl) => cl },
    desc: 'A blaring cacophony in the mind: nauseated (a move action only) for 1 round/level (Will negates).' },
  { id: 'distressing_tone', name: 'Distressing Tone', school: 'evocation', levels: { bard: 2 }, descriptors: ['sonic'], cast: 'standard', range: 'close', who: 'enemy',
    save: { type: 'fort', on: 'negates' }, tags: ['debuff'], effect: { kind: 'condition', cond: 'sickened', rounds: (cl) => cl },
    desc: 'A tone that vibrates living flesh: sickened for 1 round/level (Fort negates). (One target here, the rules allow 1d4.)' },
  { id: 'piercing_shriek', name: 'Piercing Shriek', school: 'evocation', levels: { bard: 2 }, descriptors: ['sonic'], cast: 'standard', range: 'medium', who: 'enemy',
    save: { type: 'fort', on: 'negates' }, tags: ['control'], effect: { kind: 'condition', cond: 'staggered', rounds: (cl) => cl },
    desc: 'A shriek only the target hears: staggered (one move or standard action a turn) for 1 round/level (Fort negates).' },

  // ---------------- level 3 ----------------
  { id: 'magic_vestment', name: 'Magic Vestment', school: 'transmutation', levels: { cleric: 3 }, cast: 'standard', range: 'touch', who: 'ally', duration: { perLevel: 1, unit: 'hour' },
    tags: ['buff'], effect: { kind: 'buff', mods: (cl) => [m('armorEnh', Math.max(1, Math.min(5, Math.floor(cl / 4))), 'enhancement', 'Magic Vestment')] }, desc: 'Armor gains +1 enhancement per four levels.' },
  { id: 'prayer', name: 'Prayer', school: 'enchantment', levels: { cleric: 3 }, cast: 'standard', range: 'personal', who: 'ally',
    area: { shape: 'burst', ft: 40, origin: 'caster', affects: 'all' }, duration: { perLevel: 1, unit: 'round' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 1, 'luck', 'Prayer'), m('damage', 1, 'luck', 'Prayer'), m('fort', 1, 'luck', 'Prayer'), m('ref', 1, 'luck', 'Prayer'), m('will', 1, 'luck', 'Prayer')] },
    desc: 'Allies within 40 ft +1 luck on attack, damage and saves; enemies −1.' },
  { id: 'searing_light', name: 'Searing Light', school: 'evocation', levels: { cleric: 3 }, cast: 'standard', range: 'medium', who: 'enemy', attack: 'rangedTouch', tags: ['damage'],
    effect: { kind: 'damage', dice: (cl, up = 0) => `${Math.floor(Math.min(cl, 10 + up) / 2)}d8`, capped: true, energy: 'light' }, desc: 'Ranged touch: 1d8 per two levels (max 5d8).' },
  { id: 'cure_serious_wounds', name: 'Cure Serious Wounds', school: 'conjuration', levels: { cleric: 3, witch: 3 }, cast: 'standard', range: 'touch', who: 'ally', tags: ['heal'],
    effect: { kind: 'heal', dice: (cl) => `3d8+${minCl(cl, 15)}` }, desc: 'Heal 3d8 + CL (max +15).' },
  { id: 'dispel_magic', name: 'Dispel Magic', school: 'abjuration', levels: { cleric: 3, wizard: 3, witch: 3 }, cast: 'standard', range: 'medium', who: 'any', tags: ['utility'],
    effect: { kind: 'dispel' }, desc: 'Targeted dispel: caster level check (d20 + CL vs 11 + CL) against each spell on the target, best first; ends one.' },
  { id: 'stinking_cloud', name: 'Stinking Cloud', school: 'conjuration', levels: { wizard: 3, witch: 3 }, cast: 'standard', range: 'medium', who: 'enemy',
    area: { shape: 'burst', ft: 20, origin: 'point' }, save: { type: 'fort', on: 'negates' }, duration: { perLevel: 1, unit: 'round' }, tags: ['control'],
    effect: { kind: 'zone', zone: 'stinking' },
    desc: '20-ft cloud (1 round/level): living creatures inside are nauseated 1d4+1 rounds (Fort negates, save again each turn inside); obscures vision like fog.' },
  { id: 'fireball', name: 'Fireball', school: 'evocation', levels: { wizard: 3 }, cast: 'standard', range: 'long', who: 'enemy',
    area: { shape: 'burst', ft: 20, origin: 'point' }, save: { type: 'ref', on: 'half' }, tags: ['damage'],
    effect: { kind: 'damage', dice: (cl, up = 0) => `${minCl(cl, 10 + up)}d6`, capped: true, energy: 'fire' }, desc: '20-ft-radius burst: 1d6 fire per level (max 10d6), Reflex half.' },
  { id: 'lightning_bolt', name: 'Lightning Bolt', school: 'evocation', levels: { wizard: 3, witch: 3 }, cast: 'standard', range: 'personal', who: 'enemy',
    area: { shape: 'line', ft: 120, origin: 'caster' }, save: { type: 'ref', on: 'half' }, tags: ['damage'],
    effect: { kind: 'damage', dice: (cl, up = 0) => `${minCl(cl, 10 + up)}d6`, capped: true, energy: 'electricity' }, desc: '120-ft line: 1d6 electricity per level (max 10d6), Reflex half.' },
  { id: 'haste', name: 'Haste', school: 'transmutation', levels: { wizard: 3 }, cast: 'standard', range: 'close', who: 'ally', duration: { perLevel: 1, unit: 'round' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 1, 'untyped', 'Haste'), m('ac', 1, 'dodge', 'Haste'), m('ref', 1, 'dodge', 'Haste'), m('speed', 30, 'enhancement', 'Haste')], flags: { haste: true } },
    desc: '+1 attack, +1 dodge AC and Reflex, +30 ft speed, one extra attack on a full attack.' },
  { id: 'slow', name: 'Slow', school: 'transmutation', levels: { wizard: 3 }, cast: 'standard', range: 'close', who: 'enemy', save: { type: 'will', on: 'negates' }, tags: ['control'],
    effect: { kind: 'condition', cond: 'staggered', rounds: (cl) => cl }, desc: 'Staggered with −1 attack, AC and Reflex for 1 round/level (Will negates).' },
  { id: 'heroism', name: 'Heroism', school: 'enchantment', levels: { wizard: 3, witch: 3, bard: 2 }, cast: 'standard', range: 'touch', who: 'ally', duration: { perLevel: 10, unit: 'minute' }, tags: ['buff'],
    effect: { kind: 'buff', mods: () => [m('attack', 2, 'morale', 'Heroism'), m('fort', 2, 'morale', 'Heroism'), m('ref', 2, 'morale', 'Heroism'), m('will', 2, 'morale', 'Heroism')] },
    desc: '+2 morale on attack rolls and saves.' },
  { id: 'displacement', name: 'Displacement', school: 'illusion', levels: { wizard: 3 }, cast: 'standard', range: 'touch', who: 'ally', duration: { perLevel: 1, unit: 'round' }, tags: ['buff'],
    effect: { kind: 'buff', flags: { concealment: 50 } }, desc: '50% miss chance against you (1 round/level).' },
];

export const SPELLS: Record<string, SpellDef> = Object.fromEntries(S.map((s) => [s.id, s]));

/** A spell's level for a class. Oracles use the cleric list. */
export const spellLevelFor = (s: SpellDef, classId: string): number | undefined => (s.levels as Record<string, number | undefined>)[classId === 'oracle' ? 'cleric' : classId];

export function spellsFor(classId: string, level: number): SpellDef[] {
  return S.filter((s) => spellLevelFor(s, classId) === level);
}

// Spells per day (PF1 Core, cleric & wizard share the table up to 6th level).
const PER_DAY: Record<number, number[]> = { 1: [3, 1], 2: [4, 2], 3: [4, 2, 1], 4: [4, 3, 2], 5: [4, 3, 2, 1], 6: [4, 3, 3, 2] };

/** Magus spells per day (Ultimate Magic), levels 1–6. */
const MAGUS_PER_DAY: Record<number, number[]> = { 1: [3, 1], 2: [4, 2], 3: [4, 3], 4: [4, 3, 1], 5: [4, 4, 2], 6: [5, 4, 3] };

/** Slots per spell level (index 0 = cantrips/orisons) before bonus spells. */
export function spellsPerDay(classId: string, level: number, archetype?: string): number[] {
  return archetypePerDay(archetype, basePerDay(classId, level));
}
function basePerDay(classId: string, level: number): number[] {
  if (classId === 'alchemist') return EXTRACTS_PER_DAY[Math.max(1, Math.min(6, level))];
  if (classId === 'magus') return MAGUS_PER_DAY[Math.max(1, Math.min(6, level))];
  if (classId === 'oracle') return ORACLE_PER_DAY[Math.max(1, Math.min(6, level))];
  if (classId === 'bard') return BARD_PER_DAY[Math.max(1, Math.min(6, level))];
  if (classId === 'ranger') return level >= 4 ? RANGER_PER_DAY[Math.min(6, level)] : [];
  if (classId !== 'cleric' && classId !== 'wizard' && classId !== 'witch') return [];
  return PER_DAY[Math.max(1, Math.min(6, level))];
}

/** Bonus spells from a high casting stat (PF1 Table 1-3). */
export function bonusSpells(statMod: number, spellLevel: number): number {
  if (spellLevel === 0 || statMod < spellLevel) return 0;
  return 1 + Math.floor((statMod - spellLevel) / 4);
}

export function rangeFt(r: SpellRange, cl: number): number {
  switch (r) {
    case 'personal': return 0;
    case 'touch': return 5;
    case 'close': return 25 + 5 * Math.floor(cl / 2);
    case 'medium': return 100 + 10 * cl;
    case 'long': return 400 + 40 * cl;
    case 'ft30': return 30;
  }
}

export function durationRounds(s: SpellDef, cl: number): number {
  if (!s.duration) return 0;
  const unit = s.duration.unit === 'minute' ? 10 : s.duration.unit === 'hour' ? 600 : 1;
  return ((s.duration.base ?? 0) + (s.duration.perLevel ?? 0) * cl) * unit;
}

/** Cleric domains: one extra slot per spell level, filled from the domain list. Domain powers arrive later. */
/** A cleric domain's 1st-level granted power: a standard-action touch (supernatural, no AoO), 3 + Wis mod uses per day, lasting 1 round. */
export interface DomainPower {
  id: string; name: string; desc: string; mods: (level: number) => Modifier[];
  /** touch (default): standard-action touch buff for 1 round. copycat: move action, one mirror image on yourself.
   *  adoration: immediate-action reaction to an attack on you (resolved automatically, like a riposte). */
  kind?: 'touch' | 'copycat' | 'adoration' | 'liberation';
}

export const DOMAINS: Record<string, { name: string; spells: string[]; blurb: string; power?: DomainPower }> = {
  war: { name: 'War', spells: ['magic_weapon', 'spiritual_weapon', 'magic_vestment'], blurb: 'Domain spells: Magic Weapon, Spiritual Weapon, Magic Vestment.',
    power: { id: 'battle_rage', name: 'Battle Rage', desc: 'Touch: +½ cleric level (min +1) on melee damage rolls for 1 round.',
      mods: (lvl) => [m('meleeDamage', Math.max(1, Math.floor(lvl / 2)), 'untyped', 'Battle Rage')] } },
  strength: { name: 'Strength', spells: ['enlarge_person', 'bulls_strength', 'magic_vestment'], blurb: 'Domain spells: Enlarge Person, Bull\'s Strength, Magic Vestment.',
    power: { id: 'strength_surge', name: 'Strength Surge', desc: 'Touch: +½ cleric level (min +1) enhancement bonus on melee attacks and combat maneuvers for 1 round.',
      mods: (lvl) => { const b = Math.max(1, Math.floor(lvl / 2)); return [m('meleeAttack', b, 'enhancement', 'Strength Surge'), m('cmb', b, 'enhancement', 'Strength Surge')]; } } },
  // APG/Core domains for Ate (Alex1983's cleric of Lyvalia). Spells not yet in the game are skipped by the generator.
  trickery: { name: 'Trickery', spells: ['disguise_self', 'invisibility', 'nondetection'], blurb: 'Domain spells: Disguise Self, Invisibility, Nondetection. Bluff, Disguise and Stealth are class skills.',
    power: { id: 'copycat', name: 'Copycat', kind: 'copycat', mods: () => [],
      desc: 'Move action: an illusory double of yourself, as Mirror Image with a single image, for 1 round per cleric level (or until hit). One at a time; doesn’t stack with Mirror Image.' } },
  love: { name: 'Love (Charm subdomain)', spells: ['charm_person', 'enthrall', 'suggestion'], blurb: 'Domain spells: Charm Person, Enthrall, Suggestion.',
    power: { id: 'adoration', name: 'Adoration', kind: 'adoration', mods: () => [],
      desc: 'Immediate action when a foe attacks you: as Sanctuary against that one attack. The attacker makes a Will save (DC 10 + ½ cleric level + Wis) or the attack is lost. Mind-affecting. Used automatically.' } },
  // Liberation domain (Core Rulebook p. 45; Perrine). Remove Curse has nothing to lift in the arena (no curses), so it isn't in the game.
  liberation: { name: 'Liberation', spells: ['remove_fear', 'remove_paralysis', 'remove_curse'], blurb: 'Domain spells: Remove Fear, Remove Paralysis, Remove Curse (not in the game: no curses in the arena).',
    power: { id: 'liberation', name: 'Liberation', kind: 'liberation', mods: () => [],
      desc: 'Rounds per day equal to your cleric level: you move normally despite magic that impedes movement (paralysis, web, slow, entangling spells), as if under freedom of movement. Starts automatically as soon as it applies; the rounds need not be consecutive.' } },
  healing: { name: 'Healing', spells: ['cure_light_wounds', 'cure_moderate_wounds', 'cure_serious_wounds'], blurb: 'Domain spells: Cure Light/Moderate/Serious Wounds.' },
  destruction: { name: 'Destruction', spells: ['true_strike', 'inflict_moderate_wounds', 'searing_light'], blurb: 'Domain spells: True Strike, Inflict Moderate (stand-in for Shatter), Searing Light (stand-in for Rage).' },
};
