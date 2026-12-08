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

export type PerformanceId = 'countersong' | 'distraction' | 'fascinate' | 'inspire_courage' | 'inspire_competence' | 'suggestion';

export interface PerformanceDef {
  id: PerformanceId; name: string; minLevel: number;
  components: ('audible' | 'visual')[];
  /** Feet. Inspire Courage has no range in the rules; 60 ft is the arena default until ruled (RULES_REVIEW 11, D4). */
  range: number;
  desc: string;
}

export const PERFORMANCES: Record<PerformanceId, PerformanceDef> = {
  countersong: {
    id: 'countersong', name: 'Countersong', minLevel: 1, components: ['audible'], range: 30,
    desc: 'Each round you roll a Perform check. Creatures within 30 ft (you, your allies and your foes) who save against a sonic or language-dependent effect may use your check instead of the save, if it is higher.',
  },
  distraction: {
    id: 'distraction', name: 'Distraction', minLevel: 1, components: ['visual'], range: 30,
    desc: 'Each round you roll a Perform check. Creatures within 30 ft who can see you and save against an illusion (pattern) or illusion (figment) effect may use your check instead of the save, if it is higher.',
  },
  fascinate: {
    id: 'fascinate', name: 'Fascinate', minLevel: 1, components: ['audible', 'visual'], range: 90,
    desc: 'One foe within 90 ft (one more per 3 levels after 1st) must save (Will) or stand and watch you, taking no actions. Works only on a foe that is not yet in the fight. Any attack, hostile spell or damage breaks it. A foe that saves cannot be fascinated again this bout.',
  },
  inspire_courage: {
    id: 'inspire_courage', name: 'Inspire Courage', minLevel: 1, components: ['audible'], range: 60,
    desc: 'You and allies who hear you: +1 competence on attack and weapon damage rolls, +1 morale on saves against charm and fear (+2 at 5th level).',
  },
  inspire_competence: {
    id: 'inspire_competence', name: 'Inspire Competence', minLevel: 3, components: ['audible'], range: 30,
    desc: 'One ally within 30 ft (never you) gets +2 competence (+3 at 7th) on checks with one skill: Acrobatics, Bluff, Perception or Sense Motive (not Stealth).',
  },
  suggestion: {
    id: 'suggestion', name: 'Suggestion', minLevel: 6, components: ['audible'], range: 90,
    desc: 'Standard action on a creature you are fascinating (no performance round). Will save or it follows a short suggestion until it is harmed. Language-dependent: no effect on creatures with Intelligence 2 or less.',
  },
};

/** PF1 Core: 4 + Cha modifier rounds per day at 1st level, +2 for each level after 1st. */
export const performanceRounds = (level: number, chaMod: number) => Math.max(0, 4 + chaMod + 2 * (Math.max(1, level) - 1));
export const inspireCourageBonus = (level: number) => (level >= 5 ? 2 : 1);
/** The Archaeologist archetype replaces bardic performance (Advanced Player's Guide; council ruling, BARD_PLAN §2). */
export const hasPerformance = (sheet?: { classId: string; archetype?: string }) => sheet?.classId === 'bard' && sheet.archetype !== 'archaeologist';
export const performancesAt = (level: number) => Object.values(PERFORMANCES).filter((p) => level >= p.minLevel);

/** Suggestion (6th) is used on top of Fascinate, not started as a performance: it is not offered as a "perf:" card. */
export const STARTABLE = (level: number) => performancesAt(level).filter((p) => p.id !== 'suggestion');
export const inspireCompetenceBonus = (level: number) => (level >= 7 ? 3 : 2);
/** Skills Inspire Competence can boost: the ones the arena models, minus Stealth (D7: infeasible). */
export const COMPETENCE_SKILLS = ['acrobatics', 'bluff', 'perception', 'senseMotive'] as const;
export type CompetenceSkill = (typeof COMPETENCE_SKILLS)[number];
/** Fascinate targets: 1 at 1st, +1 per three levels after 1st. */
export const fascinateTargets = (level: number) => 1 + Math.floor((Math.max(1, level) - 1) / 3);
/** Fascinate and Suggestion save DC: 10 + 1/2 bard level + Charisma modifier. */
export const performanceDC = (level: number, chaMod: number) => 10 + Math.floor(level / 2) + chaMod;
/** Simplified Perform check: ranks = level, Cha, +3 class skill (the game has no Perform skill). */
export const performBonus = (level: number, chaMod: number) => Math.max(1, level) + chaMod + 3;
/** Well-versed (2nd): +4 on saves against bardic performance, sonic and language-dependent effects (not archaeologists). */
export const hasWellVersed = (sheet?: { classId: string; archetype?: string; level: number }) => hasPerformance(sheet) && (sheet?.level ?? 0) >= 2;
export const WELL_VERSED = 4;

/** Canned suggestions (BARD_PLAN D2): short, reasonable requests. Each lasts until the creature is harmed. */
export const SUGGESTIONS = {
  stand_down: { id: 'stand_down', name: 'Stand down', desc: 'It lowers its weapon and takes no hostile actions until it is harmed.' },
} as const;
export type SuggestionId = keyof typeof SUGGESTIONS;

// ---------------- Archaeologist's luck (Ultimate Combat p. 32) ----------------

export const isArchaeologist = (sheet?: { classId: string; archetype?: string }) => sheet?.classId === 'bard' && sheet.archetype === 'archaeologist';
/** 4 + Cha modifier rounds a day, with no increase per level. */
export const luckRounds = (chaMod: number) => Math.max(0, 4 + chaMod);
/** +1 luck, +2 at 5th level (E6 stops there); the Fate's Favored trait adds 1. */
export const luckBonus = (sheet: { level: number; traits?: string[] }) => (sheet.level >= 5 ? 2 : 1) + (sheet.traits?.includes('fates_favored') ? 1 : 0);
