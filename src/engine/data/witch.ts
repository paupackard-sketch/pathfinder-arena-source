import type { CharacterSheet } from '../types';

// PF1 Advanced Player's Guide witch (OGL), levels 1–6 (E6). Prepared arcane caster (Int) who keeps her spells in her
// familiar; hexes at 1st, 2nd, 4th and 6th level; a patron adds spells at 2nd, 4th and 6th.
// The witch spell list is marked with `witch:` levels in spells.ts.

export interface HexDef {
  id: string;
  name: string;
  desc: string;
  /** Range in feet (0 = self / no target). */
  range: number;
  save?: 'fort' | 'will';
  /** "Whether or not the save is successful, a creature cannot be the target of this hex again for 1 day." */
  oncePerDay?: boolean;
  /** Major hex: 10th level by RAW ("Starting at 10th level ... a witch can choose one of the following major hexes"), so out of reach in E6. Allowed here only because Baba Yaga's sheet took it at 4th (never reviewed or used in a bout; the user chose to keep it, 2026-11-27). */
  major?: boolean;
  /** No arena effect yet (listed for the sheet; e.g. Flight's feather fall). */
  passive?: boolean;
  mindAffecting?: boolean;
}

export const HEXES: Record<string, HexDef> = {
  slumber: {
    id: 'slumber', name: 'Slumber', range: 30, save: 'will', oncePerDay: true, mindAffecting: true,
    desc: 'Standard action (Su), 30 ft: Will or fall asleep for 1 round per witch level (any HD; damage or an ally’s standard action wakes it). Once per creature per day.',
  },
  evil_eye: {
    id: 'evil_eye', name: 'Evil Eye', range: 30, save: 'will', mindAffecting: true,
    desc: 'Standard action (Su), 30 ft: −2 on AC, attack rolls or saving throws (your choice) for 3 + Int modifier rounds; a Will save shortens it to 1 round.',
  },
  agony: {
    id: 'agony', name: 'Agony', range: 60, save: 'fort', oncePerDay: true, major: true,
    desc: 'Major hex (Su), 60 ft: Fort or nauseated for 1 round per witch level; a new save each round ends it. Once per creature per day.',
  },
  flight: {
    id: 'flight', name: 'Flight', range: 0, passive: true,
    desc: 'Feather fall at will and +4 on Swim; levitate 1/day from 3rd, fly from 5th (not modelled in the arena yet).',
  },
};

export interface PatronDef { id: string; name: string; spells: Record<number, string> }
/** Patron spells by witch level (spell level = level / 2). Only the ones the game has are listed. */
export const PATRONS: Record<string, PatronDef> = {
  trickery: { id: 'trickery', name: 'Trickery', spells: { 4: 'mirror_image' } }, // 2nd: animate rope (not in the game), 6th: major image (not in the game)
};

/** Hexes in effect: one at 1st, one more at 2nd, 4th and 6th. */
export function activeHexes(sheet?: CharacterSheet): string[] {
  if (!sheet || sheet.classId !== 'witch') return [];
  const n = 1 + [2, 4, 6].filter((l) => sheet.level >= l).length;
  return (sheet.hexes ?? []).filter((h) => HEXES[h]).slice(0, n);
}
export const hasHex = (sheet: CharacterSheet | undefined, id: string) => activeHexes(sheet).includes(id);

/** Hex DC: 10 + ½ witch level + Int modifier (+2 with Ability Focus for that hex). */
export function hexDC(sheet: CharacterSheet, intMod: number, hex: string): number {
  const focus = (sheet.feats ?? []).includes(`ability_focus:${hex}`) ? 2 : 0;
  return 10 + Math.floor(sheet.level / 2) + intMod + focus;
}
