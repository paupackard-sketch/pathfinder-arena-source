import type { CharacterSheet } from '../types';
import { SPELLS, spellLevelFor } from './spells';
import { bardKnownCounts } from './bard';

// PF1 Advanced Player's Guide oracle (OGL), levels 1–6 (E6). The oracle casts spontaneously from the cleric list.

// Spells per day: see ORACLE_PER_DAY in spells.ts (spellsPerDay('oracle', level)).
/** Spells known by level (index = spell level). */
export const ORACLE_KNOWN: Record<number, number[]> = { 1: [4, 2], 2: [5, 2], 3: [5, 3], 4: [6, 3, 1], 5: [6, 4, 2], 6: [7, 4, 2, 1] };

/** Classes that cast spontaneously (spells known + free slots). */
export const SPONTANEOUS = new Set(['oracle', 'bard']);
export const isSpontaneous = (classId?: string) => !!classId && SPONTANEOUS.has(classId);
/** Which class list a spontaneous caster uses. */
export const SPELL_LIST_OF: Record<string, string> = { oracle: 'cleric', bard: 'bard' };
/** Spells known per spell level (index = spell level) for a spontaneous class at a level. */
export const knownCountsFor = (classId: string, level: number): number[] => (classId === 'bard' ? bardKnownCounts(level) : ORACLE_KNOWN[Math.max(1, Math.min(6, level))]);

/** Cure or inflict spells the oracle knows for free (chosen at 1st level: `channel` positive = cure, negative = inflict). */
const CURE = ['cure_light_wounds', 'cure_moderate_wounds', 'cure_serious_wounds'];
const INFLICT = ['inflict_light_wounds', 'inflict_moderate_wounds', 'inflict_serious_wounds'];

export interface RevelationDef { id: string; name: string; desc: string; minLevel?: number }
export interface MysteryDef { id: string; name: string; desc: string; classSkills: string[]; revelations: Record<string, RevelationDef> }

export const MYSTERIES: Record<string, MysteryDef> = {
  waves: {
    id: 'waves', name: 'Waves', desc: 'Water and ice answer you (APG). Class skills: Acrobatics, Escape Artist, Knowledge (nature), Swim.',
    classSkills: ['acrobatics'],
    revelations: {
      water_sight: { id: 'water_sight', name: 'Water Sight', desc: 'See through fog and mist without penalty (no concealment against you from fog, mist or smoke clouds).' },
      ice_armor: { id: 'ice_armor', name: 'Ice Armor', desc: 'Conjure armor of ice: +4 armor bonus (no armor check penalty or spell failure), up to 1 hour per oracle level per day. Usable as a pre-buff.' },
      fluid_nature: { id: 'fluid_nature', name: 'Fluid Nature', desc: '+4 CMD against bull rush, drag, grapple, reposition and trip; foes take −4 to confirm critical hits on you. Dodge as a bonus feat at 5th.' },
    },
  },
  whimsy: {
    id: 'whimsy', name: 'Whimsy', desc: 'Pranks, luck and fey caprice (Ultimate Wilderness). Class skills: Acrobatics, Bluff, Escape Artist, Sleight of Hand. Mystery spells (faerie fire, hideous laughter, shamefully overdressed) are not in the game yet.',
    classSkills: ['acrobatics', 'bluff'],
    revelations: {
      flicker: { id: 'flicker', name: 'Flicker', desc: 'Swift action (Sp): you turn invisible for 1 round per oracle level (as invisibility: it ends when you attack). Uses per day: ½ oracle level (min 1), +1 per Abundant Revelations.' },
    },
  },
  lunar: {
    id: 'lunar', name: 'Lunar', desc: 'The moon and the beasts of the night answer you (Inner Sea Gods). Class skills: Bluff, Intimidate, Knowledge (nature), Survival. Mystery spells (fumbletongue, dust of twilight, rage) are not in the game yet.',
    classSkills: ['bluff', 'intimidate'],
    revelations: {
      moonbeam: { id: 'moonbeam', name: 'Moonbeam', desc: 'Standard action (Su): a ray of moonlight, ranged touch, 30 ft: 1d6 + 1 per two oracle levels, and Fort (DC 10 + ½ oracle level + Cha) or blinded 1 round. Cha modifier uses per day (min 1). No attack of opportunity.' },
      primal_companion: { id: 'primal_companion', name: 'Primal Companion', desc: 'A faithful animal of the night (bear, boar, crocodile, shark, tiger or wolf; the game has the bear) fights beside you as a druid’s animal companion of your oracle level.' },
    },
  },
};

export interface CurseDef { id: string; name: string; desc: string }
/** Curses with arena effects modelled; others can be added as data. */
export const CURSES: Record<string, CurseDef> = {
  tongues: { id: 'tongues', name: 'Tongues', desc: 'In battle you speak only one strange language (no effect on the arena rules here).' },
  lame: { id: 'lame', name: 'Lame', desc: 'Base speed −10 ft (−5 ft if 20 ft or less). From 5th level you are never fatigued.' },
  deep_one: { id: 'deep_one', name: 'Deep One', desc: 'Base speed −5 ft; you gain a 25-ft swim speed (no water in the arenas yet). Its later benefits are beyond 4th level here.' },
  covetous: { id: 'covetous', name: 'Covetous', desc: 'You must wear fine clothes and jewelry worth 50 gp + 100 gp per level beyond 1st, or be sickened. Use Magic Device is a class skill; +4 on Appraise, Spellcraft to identify items and Use Magic Device from 5th (no arena effect here).' },
};

/** Revelations in effect: 1st and 3rd level (7th, 11th… are beyond E6), from the sheet's ordered list. */
export function activeRevelations(sheet?: CharacterSheet): string[] {
  if (!sheet || sheet.classId !== 'oracle') return [];
  // Extra Revelation (feat): one more revelation per time taken.
  // Spirit Guide archetype: Bonded Spirit replaces the 3rd-level revelation.
  const third = sheet.level >= 3 && sheet.archetype !== 'spirit_guide' ? 1 : 0;
  const n = 1 + third + (sheet.feats ?? []).filter((f) => f === 'extra_revelation' || f.startsWith('extra_revelation:')).length;
  const m = MYSTERIES[sheet.mystery ?? ''];
  return (sheet.revelations ?? []).filter((id) => m?.revelations[id] && (m.revelations[id].minLevel ?? 1) <= sheet.level).slice(0, n);
}
/** Flicker uses per day: ½ oracle level (min 1), +1 per Abundant Revelations (taken for Flicker). */
export const flickerUses = (sheet: CharacterSheet) => Math.max(1, Math.floor(sheet.level / 2)) + (sheet.feats ?? []).filter((f) => f === 'abundant_revelations' || f.startsWith('abundant_revelations:')).length;
export const hasRevelation = (sheet: CharacterSheet | undefined, id: string) => activeRevelations(sheet).includes(id);

/**
 * All spells known per spell level for a spontaneous caster (oracle or bard): the chosen spells (only those on the
 * class's own list at that level, trimmed to the table). The oracle also knows a free cure/inflict spell per level.
 */
export function spellsKnownFor(sheet: CharacterSheet): string[][] {
  const counts = knownCountsFor(sheet.classId, sheet.level);
  const oracle = sheet.classId === 'oracle';
  const free = sheet.channel === 'negative' ? INFLICT : CURE;
  return counts.map((n, L) => {
    // Only spells on the class's list at this level count.
    const chosen = [...new Set(sheet.spellsKnown?.[L] ?? [])].filter((id) => SPELLS[id] && spellLevelFor(SPELLS[id], sheet.classId) === L).slice(0, n);
    const bonus = oracle && L >= 1 && free[L - 1] && SPELLS[free[L - 1]] ? [free[L - 1]] : [];
    return [...new Set([...chosen, ...bonus])];
  });
}
/** Kept under its old name for the oracle's call sites. */
export const oracleKnown = spellsKnownFor;
