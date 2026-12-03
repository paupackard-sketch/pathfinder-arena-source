import type { CharacterSheet, MonsterDef } from '../types';

// PF1 Core Rulebook ranger, levels 1–6 (E6).

/** Favored enemy types that matter in the arena (PF1 type + subtype). */
export const FAVORED_ENEMIES: Record<string, string> = {
  'humanoid:human': 'Humanoid (human)', 'humanoid:elf': 'Humanoid (elf)', 'humanoid:dwarf': 'Humanoid (dwarf)',
  'humanoid:halfling': 'Humanoid (halfling)', 'humanoid:gnome': 'Humanoid (gnome)', 'humanoid:orc': 'Humanoid (orc)',
  'humanoid:goblinoid': 'Humanoid (goblinoid)', 'outsider:native': 'Outsider (native)', animal: 'Animal',
  'magical beast': 'Magical beast', undead: 'Undead',
};

/** A gladiator's PF1 type/subtypes from its race (half-elves and half-orcs count as both parents). */
const RACE_TYPES: Record<string, string[]> = {
  human: ['humanoid:human'], elf: ['humanoid:elf'], half_elf: ['humanoid:human', 'humanoid:elf'], dwarf: ['humanoid:dwarf'],
  duergar: ['humanoid:dwarf'], halfling: ['humanoid:halfling'], gnome: ['humanoid:gnome'], half_orc: ['humanoid:human', 'humanoid:orc'],
  goblin: ['humanoid:goblinoid'], hobgoblin: ['humanoid:goblinoid'], tiefling: ['outsider:native'], aasimar: ['outsider:native'], oread: ['outsider:native'],
};
export function creatureTypes(sheet?: CharacterSheet, monster?: MonsterDef): string[] {
  if (monster) return [monster.creatureType];
  return sheet ? RACE_TYPES[sheet.raceId] ?? ['humanoid:human'] : [];
}

/**
 * Favored enemy bonus against a creature: +2 for the first type (1st level); at 5th a second type at +2 and one of
 * them rises by +2. The sheet lists them in order; `favoredBoost` names the one raised at 5th (default: the first).
 */
export function favoredBonus(sheet: CharacterSheet | undefined, targetTypes: string[]): number {
  if (!sheet || sheet.classId !== 'ranger') return 0;
  const fe = (sheet.favoredEnemies ?? []).slice(0, sheet.level >= 5 ? 2 : 1);
  let best = 0;
  fe.forEach((t, i) => {
    if (!targetTypes.includes(t)) return;
    const boosted = sheet.level >= 5 && (sheet.favoredBoost ?? fe[0]) === t;
    best = Math.max(best, 2 + (boosted ? 2 : 0));
    void i;
  });
  return best;
}

/** Combat style feats (chosen at 2nd and 6th, ignoring prerequisites). */
export const COMBAT_STYLES: Record<'archery' | 'twf', { name: string; l2: string[]; l6: string[] }> = {
  archery: { name: 'Archery', l2: ['point_blank_shot', 'precise_shot', 'rapid_shot'], l6: ['point_blank_shot', 'precise_shot', 'rapid_shot'] },
  twf: { name: 'Two-weapon combat', l2: ['two_weapon_fighting'], l6: ['two_weapon_fighting', 'improved_two_weapon_fighting'] },
};

/** Ranger spells per day by level (4th–6th: one 1st-level slot from 5th; bonus spells from Wis apply from 4th). */
export const RANGER_PER_DAY: Record<number, number[]> = { 4: [0, 0], 5: [0, 1], 6: [0, 1] };
