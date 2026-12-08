// PF1 Core Rulebook bard (OGL), levels 1-6 (E6). Spontaneous arcane caster (Cha) from the bard list.
// Step 1 of planning/BARD_PLAN.md: the class tables only. Bardic performance, Archaeologist's luck and the
// other class features come in later steps. This file imports nothing from spells.ts (spells.ts reads BARD_PER_DAY).

/** Spells per day before Charisma bonus spells (index = spell level; cantrips are unlimited, so index 0 is 0). */
export const BARD_PER_DAY: Record<number, number[]> = { 1: [0, 1], 2: [0, 2], 3: [0, 3], 4: [0, 3, 1], 5: [0, 4, 2], 6: [0, 4, 3] };

/** Spells known by level (index = spell level; fixed, they do not depend on Charisma). */
export const BARD_KNOWN: Record<number, number[]> = { 1: [4, 2], 2: [5, 3], 3: [6, 4], 4: [6, 4, 2], 5: [6, 4, 3], 6: [6, 4, 4] };

/** Bard spells known at a level: counts per spell level (clamped to the arena's 1-6). */
export const bardKnownCounts = (level: number) => BARD_KNOWN[Math.max(1, Math.min(6, level))];

// ---------------- bardic performance (step 3 of planning/BARD_PLAN.md) ----------------

export type PerformanceId = 'inspire_courage';

export interface PerformanceDef {
  id: PerformanceId; name: string; minLevel: number;
  components: ('audible' | 'visual')[];
  /** Feet. Inspire Courage has no range in the rules; 60 ft is the arena default until ruled (RULES_REVIEW 11, D4). */
  range: number;
  desc: string;
}

export const PERFORMANCES: Record<PerformanceId, PerformanceDef> = {
  inspire_courage: {
    id: 'inspire_courage', name: 'Inspire Courage', minLevel: 1, components: ['audible'], range: 60,
    desc: 'You and allies who hear you: +1 competence on attack and weapon damage rolls, +1 morale on saves against charm and fear (+2 at 5th level).',
  },
};

/** PF1 Core: 4 + Cha modifier rounds per day at 1st level, +2 for each level after 1st. */
export const performanceRounds = (level: number, chaMod: number) => Math.max(0, 4 + chaMod + 2 * (Math.max(1, level) - 1));
export const inspireCourageBonus = (level: number) => (level >= 5 ? 2 : 1);
/** The Archaeologist archetype replaces bardic performance (Advanced Player's Guide; council ruling, BARD_PLAN §2). */
export const hasPerformance = (sheet?: { classId: string; archetype?: string }) => sheet?.classId === 'bard' && sheet.archetype !== 'archaeologist';
export const performancesAt = (level: number) => Object.values(PERFORMANCES).filter((p) => level >= p.minLevel);

// ---------------- Archaeologist's luck (Ultimate Combat p. 32) ----------------

export const isArchaeologist = (sheet?: { classId: string; archetype?: string }) => sheet?.classId === 'bard' && sheet.archetype === 'archaeologist';
/** 4 + Cha modifier rounds a day, with no increase per level. */
export const luckRounds = (chaMod: number) => Math.max(0, 4 + chaMod);
/** +1 luck, +2 at 5th level (E6 stops there); the Fate's Favored trait adds 1. */
export const luckBonus = (sheet: { level: number; traits?: string[] }) => (sheet.level >= 5 ? 2 : 1) + (sheet.traits?.includes('fates_favored') ? 1 : 0);
