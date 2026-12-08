// PF1 Core Rulebook bard (OGL), levels 1-6 (E6). Spontaneous arcane caster (Cha) from the bard list.
// Step 1 of planning/BARD_PLAN.md: the class tables only. Bardic performance, Archaeologist's luck and the
// other class features come in later steps. This file imports nothing from spells.ts (spells.ts reads BARD_PER_DAY).

/** Spells per day before Charisma bonus spells (index = spell level; cantrips are unlimited, so index 0 is 0). */
export const BARD_PER_DAY: Record<number, number[]> = { 1: [0, 1], 2: [0, 2], 3: [0, 3], 4: [0, 3, 1], 5: [0, 4, 2], 6: [0, 4, 3] };

/** Spells known by level (index = spell level; fixed, they do not depend on Charisma). */
export const BARD_KNOWN: Record<number, number[]> = { 1: [4, 2], 2: [5, 3], 3: [6, 4], 4: [6, 4, 2], 5: [6, 4, 3], 6: [6, 4, 4] };

/** Bard spells known at a level: counts per spell level (clamped to the arena's 1-6). */
export const bardKnownCounts = (level: number) => BARD_KNOWN[Math.max(1, Math.min(6, level))];
