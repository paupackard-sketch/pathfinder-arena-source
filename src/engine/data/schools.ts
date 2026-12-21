// Wizard arcane schools (PF1 Core Rulebook pp. 79-82). A specialist gets one extra spell slot per spell level for a
// spell of the school, two opposition schools (preparing one of their spells takes two slots), and the school's
// powers. A universalist has no extra slot and no opposition schools. Only the powers of levels 1-6 matter (E6).
// The Exploiter wizard (Arcanist Exploiter archetype) gives up the arcane school.

import type { CharacterSheet, Modifier } from '../types';

export type SchoolId = 'abjuration' | 'conjuration' | 'divination' | 'enchantment' | 'evocation' | 'illusion' | 'necromancy' | 'transmutation' | 'universalist';
export const SPECIALIST_SCHOOLS: SchoolId[] = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'];
export const ENERGIES = ['acid', 'cold', 'electricity', 'fire', 'sonic'] as const;
export const PHYSICAL = ['str', 'dex', 'con'] as const;

/** The school's power used from the battle menu (3 + Int modifier uses per day). */
export type SchoolPowerId = 'protective_ward' | 'acid_dart' | 'diviners_fortune' | 'dazing_touch' | 'force_missile' | 'blinding_ray' | 'grave_touch' | 'telekinetic_fist' | 'hand_of_the_apprentice';

export interface SchoolDef {
  id: SchoolId; name: string; blurb: string;
  /** The battle power (none of the passive ones need a menu entry). */
  power: SchoolPowerId;
  powers: { name: string; desc: string }[];
  /** The power's own choice, made when preparing spells (energy for Resistance, ability for Physical Enhancement). */
  option?: 'energy' | 'ability';
}

export const SCHOOLS: Record<SchoolId, SchoolDef> = {
  universalist: { id: 'universalist', name: 'Universalist', power: 'hand_of_the_apprentice',
    blurb: 'No extra slot and no opposition schools.',
    powers: [{ name: 'Hand of the Apprentice (Su)', desc: 'Standard action: your melee weapon flies up to 30 ft, strikes, and returns. A thrown-weapon attack using Int instead of Dex on the roll (damage still uses Str). 3 + Int uses a day.' }] },
  abjuration: { id: 'abjuration', name: 'Abjuration', power: 'protective_ward', option: 'energy',
    blurb: 'Wards and defences.',
    powers: [
      { name: 'Resistance (Ex)', desc: 'Resistance 5 to one energy type, chosen when you prepare spells.' },
      { name: 'Protective Ward (Su)', desc: 'Standard action: you and allies within 10 ft get +1 deflection to AC (+2 from 5th level) for Int modifier rounds. 3 + Int uses a day.' },
      { name: 'Energy Absorption (Su, 6th)', desc: 'Absorbs 3 × wizard level points of energy damage a day, after resistance.' },
    ] },
  conjuration: { id: 'conjuration', name: 'Conjuration', power: 'acid_dart',
    blurb: 'Summoning and creation.',
    powers: [
      { name: 'Acid Dart (Sp)', desc: 'Standard action: ranged touch, 30 ft, 1d6 acid + 1 per two wizard levels. 3 + Int uses a day.' },
      { name: 'Summoner\'s Charm (Su)', desc: 'Longer summons. No effect in the game yet (no summoning spells).' },
    ] },
  divination: { id: 'divination', name: 'Divination', power: 'diviners_fortune',
    blurb: 'Foresight.',
    powers: [
      { name: 'Forewarned (Su)', desc: '+½ wizard level (min +1) on initiative. (You also act in a surprise round; the arena has none.)' },
      { name: 'Diviner\'s Fortune (Sp)', desc: 'Standard action, touch: +½ wizard level (min +1) insight on attacks, saves and skill checks for 1 round. 3 + Int uses a day.' },
    ] },
  enchantment: { id: 'enchantment', name: 'Enchantment', power: 'dazing_touch',
    blurb: 'Minds and wills.',
    powers: [
      { name: 'Enchanting Smile (Su)', desc: '+2 enhancement on Bluff (+3 from 5th level).' },
      { name: 'Dazing Touch (Sp)', desc: 'Melee touch: a living creature with no more Hit Dice than your wizard level is dazed for 1 round (no save). 3 + Int uses a day.' },
    ] },
  evocation: { id: 'evocation', name: 'Evocation', power: 'force_missile',
    blurb: 'Raw energy.',
    powers: [
      { name: 'Intense Spells (Su)', desc: 'Evocation spells that deal damage deal +½ wizard level (min +1), once per spell.' },
      { name: 'Force Missile (Sp)', desc: 'Standard action: a missile that never misses, 1d4 force + your Intense Spells bonus. 3 + Int uses a day.' },
    ] },
  illusion: { id: 'illusion', name: 'Illusion', power: 'blinding_ray',
    blurb: 'Tricks of the eye.',
    powers: [
      { name: 'Blinding Ray (Sp)', desc: 'Standard action: ranged touch, 30 ft: blinded 1 round (dazzled instead if it has more Hit Dice than your wizard level). 3 + Int uses a day.' },
      { name: 'Extended Illusions (Su)', desc: 'Concentration illusions linger. No effect in the game yet.' },
    ] },
  necromancy: { id: 'necromancy', name: 'Necromancy', power: 'grave_touch',
    blurb: 'Death and fear.',
    powers: [
      { name: 'Grave Touch (Sp)', desc: 'Melee touch: shaken for ½ wizard level rounds (min 1); a creature already shaken with fewer Hit Dice than your wizard level is frightened for 1 round instead. 3 + Int uses a day.' },
      { name: 'Power over Undead (Su)', desc: 'Command or turn undead. No effect in the arena (no undead).' },
    ] },
  transmutation: { id: 'transmutation', name: 'Transmutation', power: 'telekinetic_fist', option: 'ability',
    blurb: 'Change and force.',
    powers: [
      { name: 'Physical Enhancement (Su)', desc: '+1 enhancement to Str, Dex or Con (+2 from 5th level), chosen when you prepare spells.' },
      { name: 'Telekinetic Fist (Sp)', desc: 'Standard action: ranged touch, 30 ft, 1d4 bludgeoning + 1 per two wizard levels. 3 + Int uses a day.' },
    ] },
};

/** The wizard's school: undefined for non-wizards and Exploiter wizards (no arcane school). */
export function schoolOf(s?: Pick<CharacterSheet, 'classId' | 'archetype' | 'school'>): SchoolId | undefined {
  if (!s || s.classId !== 'wizard' || s.archetype === 'exploiter') return undefined;
  return (s.school as SchoolId | undefined) ?? 'universalist';
}
export const isSpecialist = (s?: Pick<CharacterSheet, 'classId' | 'archetype' | 'school'>) => { const k = schoolOf(s); return !!k && k !== 'universalist'; };
export const oppositionOf = (s?: CharacterSheet): string[] => (isSpecialist(s) ? s!.opposition ?? [] : []);
/** What's wrong with a specialist's choice (two different opposition schools, not the school itself). */
export function schoolProblem(school: SchoolId, opposition: string[] = []): string | undefined {
  if (school === 'universalist') return undefined;
  if (opposition.length !== 2 || opposition[0] === opposition[1]) return 'Pick two different opposition schools.';
  if (opposition.includes(school)) return 'Your own school can\'t be an opposition school.';
  if (opposition.some((o) => !SPECIALIST_SCHOOLS.includes(o as SchoolId))) return 'Unknown school.';
  return undefined;
}
/** Two opposition schools a new specialist starts with (the player can change them). */
export const defaultOpposition = (school: SchoolId): string[] => SPECIALIST_SCHOOLS.filter((x) => x !== school && x !== 'divination').slice(-2);

export const halfLevel = (level: number) => Math.max(1, Math.floor(level / 2));
export const schoolPowerUses = (intMod: number) => Math.max(1, 3 + intMod);

/** Passive school bonuses as modifiers on the stat block. */
export function schoolMods(s: CharacterSheet): Modifier[] {
  const k = schoolOf(s);
  const lvl = s.level;
  if (k === 'divination') return [{ target: 'init', value: halfLevel(lvl), type: 'untyped', source: 'Forewarned' }];
  if (k === 'enchantment') return [{ target: 'skill:bluff', value: 2 + Math.floor(lvl / 5), type: 'enhancement', source: 'Enchanting Smile' }];
  if (k === 'transmutation') {
    const ab = (PHYSICAL as readonly string[]).includes(s.schoolOption ?? '') ? s.schoolOption as 'str' | 'dex' | 'con' : 'con';
    return [{ target: `ability:${ab}`, value: 1 + Math.floor(lvl / 5), type: 'enhancement', source: 'Physical Enhancement' }];
  }
  return [];
}
/** Abjuration Resistance: 5 to the chosen energy (fire if none chosen). */
export function schoolResist(s?: CharacterSheet): { energy: string; value: number } | undefined {
  if (schoolOf(s) !== 'abjuration') return undefined;
  const e = (ENERGIES as readonly string[]).includes(s!.schoolOption ?? '') ? s!.schoolOption! : 'fire';
  return { energy: e, value: 5 };
}
/** Abjuration Energy Absorption (6th): points a day. */
export const energyAbsorption = (s?: CharacterSheet) => (schoolOf(s) === 'abjuration' && s!.level >= 6 ? 3 * s!.level : 0);
/** Evocation Intense Spells: + damage on an evocation damage spell, once per spell. */
export function intenseBonus(s: CharacterSheet | undefined, spellSchool: string): number {
  return schoolOf(s) === 'evocation' && spellSchool === 'evocation' ? halfLevel(s!.level) : 0;
}

/** Arcane bond with a bonded object (Core p.78): the wizard's bonded weapon, if any (masterwork or magic, not lost).
 *  Exploiters have no arcane bond. */
export function bondedWeaponOf(s?: CharacterSheet): number | undefined {
  if (!s || s.classId !== 'wizard' || s.archetype === 'exploiter' || s.bondedWeapon === undefined) return undefined;
  const w = s.weapons[s.bondedWeapon];
  return w && (w.mw || (w.enh ?? 0) > 0) && !w.destroyed ? s.bondedWeapon : undefined;
}
