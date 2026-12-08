// Rules text from aonprd.com (PF1 Archives of Nethys).
// Class archetypes the forum sheets use that change more than one class's data table (alchemist archetypes are in
// alchemy.ts; the oracle's Spirit Guide in oracle.ts). Each entry says what it changes; the engine reads the ids.

export interface ArchetypeDef { id: string; name: string; classId: string; desc: string }

export const ARCHETYPES: Record<string, ArchetypeDef> = {
  // Ultimate Combat p. 40 (aonprd.com). Bonus feats at 1st and 5th from a fixed list (Heavy Armor Proficiency, Improved
  // Shield Bash, Martial Weapon Proficiency, Saving Shield, Shield Focus, Tower Shield Proficiency, Weapon Focus with the
  // deity's favored weapon); prerequisites waived. The roster lists the chosen ones as feats.
  crusader: { id: 'crusader', name: 'Crusader', classId: 'cleric',
    desc: 'A cleric who fights for the faith: bonus feats at 1st and 5th level (heavy armor, shields, martial weapons, or Weapon Focus with the deity’s favored weapon), but only one domain and one fewer spell of each level per day. A spell level left at 0 can still hold its domain spell and Wisdom bonus spells.' },
  // Advanced Class Guide p. 133 (aonprd.com): arcane reservoir replaces arcane bond; an exploit at 1st, 5th… replaces
  // the arcane school. No Consume Spells.
  exploiter: { id: 'exploiter', name: 'Exploiter Wizard', classId: 'wizard',
    desc: 'A wizard who bends magic with an arcanist’s reservoir: 3 + ½ level points a day. When casting a wizard spell (free action, once per spell) spend 1 point for +1 caster level or +1 save DC. An arcanist exploit at 1st and 5th level (Potent Magic: +2 instead; Familiar: a familiar). No arcane bond and no arcane school.' },
  // Ultimate Combat p. 32 (aonprd.com). Council ruling: no bardic performance at all (BARD_PLAN §2).
  archaeologist: { id: 'archaeologist', name: 'Archaeologist', classId: 'bard',
    desc: 'A treasure-hunting bard. No bardic performance: instead Archaeologist’s luck (swift action, 4 + Cha rounds a day): +1 luck on attack rolls, saves, skill checks and weapon damage (+2 at 5th level). Clever Explorer (2nd): + half level on Perception. Uncanny Dodge (2nd) instead of well-versed. Trap sense (3rd) and a rogue talent (4th) don’t matter in the arena yet. Evasion at 6th.' },
  // Ultimate Combat p. 72.
  knife_master: { id: 'knife_master', name: 'Knife Master', classId: 'rogue',
    desc: 'A rogue who lives by the knife. Sneak stab: sneak attack dice are d8 with daggers and other knives (kukri, punching dagger, starknife), but only d4 with any other weapon or attack. (Hidden Blade, for hiding knives, doesn’t matter in the arena; Blade Sense from 3rd level is not in the game yet.)' },
};

/** Arcanist exploits an exploiter wizard can take (Advanced Class Guide p. 11, aonprd.com). Only the ones the forum's
 *  exploiters used are in the game. */
export const EXPLOITS: Record<string, { id: string; name: string; desc: string }> = {
  potent_magic: { id: 'potent_magic', name: 'Potent Magic', desc: 'A reservoir point spent on a spell raises its caster level or its DC by 2 instead of 1.' },
  familiar: { id: 'familiar', name: 'Familiar', desc: 'A familiar, as the wizard’s arcane bond, using your wizard level.' },
};
/** Exploiter wizard arcane reservoir (ACG p. 133, the arcanist's with wizard level): starts each day with 3 + ½ level
 *  points (maximum 3 + level, which matters only for regaining points: nothing in the game regains them yet). */
export const reservoirStart = (level: number) => 3 + Math.floor(level / 2);
export const reservoirMax = (level: number) => 3 + level;

/** Knife Master (Ultimate Combat rogue archetype; the forum uses it on the unchained rogue too): the blades whose
 *  sneak attack dice are d8 (sneak stab). With every other weapon or attack the dice are d4. */
export const KNIFE_MASTER_BLADES = ['dagger', 'kukri', 'punching_dagger', 'starknife', 'kerambit', 'swordbreaker_dagger'];
/** Sneak attack die size for this attacker and weapon (6 unless the rogue is a Knife Master). */
export function sneakSidesFor(archetype: string | undefined, weaponId: string): number | undefined {
  if (archetype !== 'knife_master') return undefined;
  return KNIFE_MASTER_BLADES.includes(weaponId) ? 8 : 4;
}

/** Crusader: one fewer spell of each level (never below 0; bonus spells are added on top). */
export function archetypePerDay(archetype: string | undefined, perDay: number[]): number[] {
  return archetype === 'crusader' ? perDay.map((n) => Math.max(0, n - 1)) : perDay;
}
