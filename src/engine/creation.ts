// The step-by-step creator's rules (planning/FEEDBACK_2026-11-30_PLAN.md part 2), kept out of the UI so they can be
// tested: alignment limits, skill budgets, "Choose later" (open choices) and "recommended" picks.
//
// - Optional steps left for later give no bonus until made: no alignment, no trained skills, no feats, no traits,
//   and only a weapon from the recommended kit (the rest of the 500 gp stays to spend in the Market).
// - Required steps (class choices, spells, a weapon) are filled from the recommended build when left for later, and
//   marked "recommended": they can be changed for free until the first bout.

import type { CampaignState } from './campaign';
import type { CharacterSheet } from './types';
import { CLASS_SKILLS, SKILL_IDS, type SkillId } from './data/skills';
import { WEAPONS, weaponPrice } from './data/items';
import { finalAbilities, abilityMod, pointBuyTotal } from './character';
import { WEALTH_BY_LEVEL } from './generator';
import { traitProblem } from './data/traits';

export type StepId = 'class' | 'race' | 'abilities' | 'alignment' | 'classChoices' | 'skills' | 'feats' | 'traits' | 'spells' | 'gear' | 'summary';
export const STEPS: { id: StepId; title: string; optional?: boolean; required?: boolean }[] = [
  { id: 'class', title: 'Class' },
  { id: 'race', title: 'Race' },
  { id: 'abilities', title: 'Ability scores' },
  { id: 'alignment', title: 'Alignment', optional: true },
  { id: 'classChoices', title: 'Class choices', required: true },
  { id: 'skills', title: 'Skills', optional: true },
  { id: 'feats', title: 'Feats', optional: true },
  { id: 'traits', title: 'Traits', optional: true },
  { id: 'spells', title: 'Spells', required: true },
  { id: 'gear', title: 'Gear', optional: true },
  { id: 'summary', title: 'Name and summary' },
];
export type OpenChoice = 'alignment' | 'skills' | 'feats' | 'traits' | 'gear';
export type RecommendedPick = 'classChoices' | 'spells';
export const OPEN_LABEL: Record<OpenChoice, string> = { alignment: 'Alignment', skills: 'Skills', feats: 'Feats', traits: 'Traits', gear: 'Gear (shop in the Market)' };

// ---------------- alignment ----------------

export const ALIGNMENTS: { id: string; name: string }[] = [
  { id: 'LG', name: 'Lawful good' }, { id: 'NG', name: 'Neutral good' }, { id: 'CG', name: 'Chaotic good' },
  { id: 'LN', name: 'Lawful neutral' }, { id: 'N', name: 'Neutral' }, { id: 'CN', name: 'Chaotic neutral' },
  { id: 'LE', name: 'Lawful evil' }, { id: 'NE', name: 'Neutral evil' }, { id: 'CE', name: 'Chaotic evil' },
];
const lawful = (a: string) => a.startsWith('L');

/** Why a class can't have this alignment (PF1 Core class requirements), or undefined. */
export function alignmentProblem(classId: string, al: string): string | undefined {
  if (classId === 'monk' && !lawful(al)) return 'A monk must be lawful.';
  if (classId === 'barbarian' && lawful(al)) return 'A barbarian can’t be lawful.';
  return undefined;
}
/** The alignments a class may choose. */
export const alignmentsFor = (classId: string) => ALIGNMENTS.filter((a) => !alignmentProblem(classId, a.id));

// ---------------- skills ----------------

/** Skills trained per level: class points + Int modifier (at least 1), +1 for humans, +1 for a favored class bonus
 *  taken as skill ranks (PF1 Core). */
export function skillBudget(s: CharacterSheet): number {
  const cs = CLASS_SKILLS[s.classId];
  const int = abilityMod(finalAbilities(s).int);
  return Math.max(1, (cs?.points ?? 2) + int) + (s.raceId === 'human' ? 1 : 0) + (s.favoredBonus === 'skill' ? 1 : 0);
}
/** Sets the favored class bonus; trained skills past the new budget are dropped (last picked first). */
export function setFavoredBonus(s: CharacterSheet, v: 'hp' | 'skill') {
  s.favoredBonus = v === 'skill' ? 'skill' : undefined;
  if (s.trainedSkills) s.trainedSkills = s.trainedSkills.slice(0, skillChoices(s).usable);
}
/** Whether a skill rank per level would still train another skill that matters in the arena. */
export const favoredSkillUseful = (s: CharacterSheet) => skillChoices({ ...s, favoredBonus: undefined }).budget < SKILL_IDS.length;
/** The arena engine models only five skills; points beyond them go to skills with no effect in the arena. */
export const skillChoices = (s: CharacterSheet) => {
  const budget = skillBudget(s);
  return { budget, usable: Math.min(budget, SKILL_IDS.length), extra: Math.max(0, budget - SKILL_IDS.length) };
};
/** The recommended trained skills: the class's priority list, then the other modelled skills, up to the budget. */
export function recommendedSkills(s: CharacterSheet): SkillId[] {
  const pri = CLASS_SKILLS[s.classId]?.priority ?? ['perception'];
  return [...new Set([...pri, ...SKILL_IDS])].slice(0, skillChoices(s).usable);
}

// ---------------- choose later ----------------

/** Leaves an optional step open: the hero gets no benefit from it until the choice is made in Training. */
export function chooseLater(s: CharacterSheet, step: OpenChoice): CharacterSheet {
  const open = [...new Set([...(s.open ?? []), step])];
  switch (step) {
    case 'alignment': return { ...s, alignment: undefined, open };
    case 'skills': return { ...s, trainedSkills: [], open };
    case 'feats': return { ...s, feats: [], open };
    case 'traits': return { ...s, traits: [], open };
    case 'gear': {
      // A weapon is needed to fight: keep the recommended main weapon, give back the rest of the 500 gp.
      const main = s.weapons.find((w) => WEAPONS[w.id]?.kind === 'melee') ?? s.weapons[0];
      const weapons = main ? [{ ...main }] : [];
      return { ...s, weapons, offHand: undefined, armor: undefined, shield: undefined, items: [], worn: [], gold: WEALTH_BY_LEVEL[1] - weapons.reduce((t, w) => t + weaponPrice(w), 0), open };
    }
  }
}
/** Marks a choice as made. */
export const closeChoice = (s: CharacterSheet, step: OpenChoice) => { s.open = (s.open ?? []).filter((x) => x !== step); if (!s.open.length) s.open = undefined; };
export const isOpen = (s: CharacterSheet, step: OpenChoice) => !!s.open?.includes(step);

/** Free changes: until the first bout (no bout fought yet), creator choices can be changed without retraining costs. */
export const freeChanges = (st: CampaignState) => st.history.length === 0 && st.gladiator.record.wins + st.gladiator.record.losses === 0;
/** After the first bout the "recommended" marks are just history. */
export function afterFirstBout(st: CampaignState) { if (!freeChanges(st)) st.gladiator.recommended = undefined; }

/** The choices still waiting, for the badge ("2 choices waiting"). Feats count only while a feat slot is free. */
export function waitingChoices(s: CharacterSheet, pendingFeats: number): OpenChoice[] {
  return (s.open ?? []).filter((c): c is OpenChoice => c in OPEN_LABEL && (c !== 'feats' || pendingFeats > 0));
}

// ---------------- Training: making an open choice ----------------

export function setAlignment(s: CharacterSheet, al: string) {
  const p = alignmentProblem(s.classId, al);
  if (p) throw new Error(p);
  s.alignment = al;
  // a cleric channels positive energy if good, negative if evil (a neutral cleric keeps the current choice)
  if (s.classId === 'cleric' && al.endsWith('G')) s.channel = 'positive';
  if (s.classId === 'cleric' && al.endsWith('E')) s.channel = 'negative';
  closeChoice(s, 'alignment');
}
export function setTraits(s: CharacterSheet, ids: string[]) {
  const p = traitProblem(ids);
  if (p) throw new Error(p);
  s.traits = [...ids];
  closeChoice(s, 'traits');
}
export function setSkills(s: CharacterSheet, ids: SkillId[]) {
  const { usable } = skillChoices(s);
  if (ids.length > usable) throw new Error(`You can train ${usable} skills.`);
  if (ids.some((id) => !SKILL_IDS.includes(id))) throw new Error('Unknown skill.');
  s.trainedSkills = [...new Set(ids)];
  closeChoice(s, 'skills');
}

// ---------------- recommendations ----------------

/** Recommended alignment: good for everyone, lawful good for monks (they must be lawful), chaotic good for barbarians. */
export const recommendedAlignment = (classId: string, channel?: 'positive' | 'negative') =>
  channel === 'negative' ? 'NE' : classId === 'monk' ? 'LG' : classId === 'barbarian' ? 'CG' : 'NG';
/** Recommended traits: faster initiative, plus a stronger will (fighters) or steadier casting (spellcasters). */
export const recommendedTraits = (caster: boolean) => (caster ? ['reactionary', 'focused_mind'] : ['reactionary', 'indomitable_faith']);

// ---------------- ability-score rebuild (T1, playtest 2026-12-17) ----------------

/**
 * When the ability scores can be redone in Training: free before the first bout (like every creator choice), and once at
 * any time for a Quick-start hero, whose scores were picked for them. Older saves don't say how the hero was made, so they
 * count as Quick start. A house aid, not a forum rule: drop the 'quick' case to remove it.
 */
export function abilityRebuild(st: CampaignState): 'free' | 'quick' | null {
  if (freeChanges(st)) return 'free';
  if (st.createdWith !== 'custom' && !st.rebuildUsed) return 'quick';
  return null;
}

/** Why a set of base scores can't be used (32-point buy, 7–18 before racial modifiers), or undefined. */
export function rebuildProblem(base: Record<string, number>): string | undefined {
  if (Object.values(base).some((v) => v < 7 || v > 18)) return 'Scores must stay between 7 and 18 before racial modifiers.';
  const pb = pointBuyTotal(base as CharacterSheet['baseAbilities']);
  if (pb > 32) return `That costs ${pb} points; the arena allows 32.`;
  return undefined;
}

/** Feats the new scores would lose (their prerequisites no longer hold), in the order taken. */
export function featsLostBy(st: CampaignState, base: CharacterSheet['baseAbilities'], recheck: (s: CharacterSheet) => CharacterSheet): string[] {
  const kept = recheck({ ...st.gladiator, baseAbilities: base }).feats;
  const left = [...kept];
  return st.gladiator.feats.filter((f) => { const i = left.indexOf(f); if (i < 0) return true; left.splice(i, 1); return false; });
}
