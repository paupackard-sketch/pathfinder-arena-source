import type { Ability } from '../types';

// The PF1 skills the arena engine uses (others are flavor until a system needs them).
// Ranks are assigned automatically: each level's skill points go to the class's priority list,
// one rank per skill per level (max ranks = level). Class skills with ranks get +3.
export type SkillId = 'acrobatics' | 'bluff' | 'perception' | 'senseMotive' | 'stealth' | 'useMagicDevice';

export const SKILLS: Record<SkillId, { name: string; ability: Ability; acp: boolean; size?: number; trainedOnly?: boolean }> = {
  acrobatics: { name: 'Acrobatics', ability: 'dex', acp: true },
  bluff: { name: 'Bluff', ability: 'cha', acp: false },
  perception: { name: 'Perception', ability: 'wis', acp: false },
  senseMotive: { name: 'Sense Motive', ability: 'wis', acp: false },
  stealth: { name: 'Stealth', ability: 'dex', acp: true, size: 4 }, // ±4 per size step (Small +4, Tiny +8, Large −4)
  // Scrolls v2 (2026-12-23, Core p.108): read a scroll that isn't on your list (DC 20 + its caster level). Trained only.
  useMagicDevice: { name: 'Use Magic Device', ability: 'cha', acp: false, trainedOnly: true },
};
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** Skill points per level (before Int) and class skills, PF1 Core. */
export const CLASS_SKILLS: Record<string, { points: number; classSkills: SkillId[]; priority: SkillId[] }> = {
  fighter: { points: 2, classSkills: ['acrobatics'], priority: ['perception', 'acrobatics', 'senseMotive'] },
  rogue: { points: 8, classSkills: ['acrobatics', 'bluff', 'perception', 'senseMotive', 'stealth', 'useMagicDevice'], priority: ['stealth', 'perception', 'bluff', 'acrobatics', 'senseMotive', 'useMagicDevice'] },
  cleric: { points: 2, classSkills: ['senseMotive'], priority: ['senseMotive', 'perception'] },
  wizard: { points: 2, classSkills: [], priority: ['perception', 'senseMotive', 'stealth'] },
  barbarian: { points: 4, classSkills: ['acrobatics', 'perception'], priority: ['perception', 'acrobatics', 'stealth'] },
  // Added 2026-12-01 (step-by-step creator): skill points per level and the class skills among the five modelled.
  alchemist: { points: 4, classSkills: ['perception', 'useMagicDevice'], priority: ['perception', 'useMagicDevice'] },
  magus: { points: 2, classSkills: ['useMagicDevice'], priority: ['perception', 'useMagicDevice'] },
  monk: { points: 4, classSkills: ['acrobatics', 'perception', 'senseMotive', 'stealth'], priority: ['acrobatics', 'perception', 'senseMotive', 'stealth'] },
  brawler: { points: 4, classSkills: ['acrobatics', 'perception', 'senseMotive'], priority: ['acrobatics', 'perception', 'senseMotive'] },
  oracle: { points: 4, classSkills: ['senseMotive'], priority: ['senseMotive', 'perception'] },
  swashbuckler: { points: 4, classSkills: ['acrobatics', 'bluff', 'perception', 'senseMotive'], priority: ['acrobatics', 'perception', 'bluff', 'senseMotive'] },
  ranger: { points: 6, classSkills: ['perception', 'stealth'], priority: ['perception', 'stealth', 'acrobatics'] },
  witch: { points: 2, classSkills: ['useMagicDevice'], priority: ['perception', 'useMagicDevice'] },
  // Bard: 6 + Int skill points; Acrobatics, Bluff, Perception, Sense Motive and Stealth are all bard class skills (Core Rulebook).
  bard: { points: 6, classSkills: ['acrobatics', 'bluff', 'perception', 'senseMotive', 'stealth', 'useMagicDevice'], priority: ['perception', 'bluff', 'acrobatics', 'useMagicDevice'] },
  warrior: { points: 2, classSkills: [], priority: ['perception'] },
  commoner: { points: 2, classSkills: ['perception'], priority: ['perception'] },
};
