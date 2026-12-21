// The step-by-step creator's draft: the player's choices on top of a recommended build (a fighting-style template).
// Each step is either untouched (recommended), chosen, or left for later ('later'). See engine/creation.ts.

import { newCampaign, newGladiator, recheckFeats, reprepare, type CampaignState, type DifficultyId } from './campaign';
import { buildStatBlock } from './character';
import { casterStatFor } from './data/classes';
import { isSpontaneous } from './data/oracle';
import { RACES } from './data/races';
import { prepareFromPriority } from './generator';
import { chooseLater, recommendedSkills, recommendedAlignment, recommendedTraits, alignmentProblem, type RecommendedPick } from './creation';
import { traitProblem } from './data/traits';
import { weaponPrice } from './data/items';
import { schoolProblem, type SchoolId } from './data/schools';
import type { SkillId } from './data/skills';
import type { Ability, CharacterSheet } from './types';

export type Later = 'later';
export interface ClassChoice { domains?: string[]; favoredEnemies?: string[]; curse?: string; familiar?: string; mutagen?: 'str' | 'dex' | 'con'; school?: string; opposition?: string[]; schoolOption?: string; bonded?: number }
export interface Draft {
  classId: string; styleId: string; raceId: string; seed: number; name: string;
  flex?: Ability; abilities?: Record<Ability, number>;
  alignment?: string | Later;
  classChoice?: ClassChoice | Later;
  skills?: SkillId[] | Later;
  /** Favored class bonus: +1 hp (default) or +1 skill rank per level. */
  favored?: 'hp' | 'skill';
  feats?: string[] | Later;
  traits?: string[] | Later;
  spells?: string[][] | Later;
  gear?: Later;
}

/** Which class choices exist at 1st level for this class (the step shows "none" for the others). */
export function classChoiceKinds(classId: string): (keyof ClassChoice)[] {
  return ({ cleric: ['domains'], ranger: ['favoredEnemies'], oracle: ['curse'], wizard: ['familiar'], alchemist: ['mutagen'] } as Record<string, (keyof ClassChoice)[]>)[classId] ?? [];
}
const dedupe = (l: string[][] | undefined) => l?.map((x) => [...new Set(x)]);

/** The template (recommended build) for a draft's class, style and race. */
export const draftTemplate = (d: Draft) => newGladiator({ name: d.name || 'Rookie', styleId: d.styleId, raceId: d.raceId, seed: d.seed });

/** Builds the sheet the draft describes, plus the spell priority lists and the picks filled from the recommended build. */
export function buildDraft(d: Draft): { sheet: CharacterSheet; spellPriority?: string[][]; recommended: RecommendedPick[] } {
  const t = draftTemplate(d);
  let s: CharacterSheet = { ...t, baseAbilities: d.abilities ?? t.baseAbilities, flexibleAbility: RACES[d.raceId].flexibleBonus ? (d.flex ?? t.flexibleAbility) : undefined };
  const recommended: RecommendedPick[] = [];
  // class choices
  const cc = d.classChoice;
  if (classChoiceKinds(d.classId).length && (!cc || cc === 'later')) recommended.push('classChoices');
  if (cc && cc !== 'later') {
    if (cc.domains?.length === 2 && cc.domains[0] !== cc.domains[1]) s.domains = [...cc.domains];
    if (cc.favoredEnemies?.length) s.favoredEnemies = [...cc.favoredEnemies];
    if (cc.curse) s.curse = cc.curse;
    if (cc.familiar !== undefined) s.familiar = cc.familiar || undefined;
    if (cc.mutagen) s.mutagen = cc.mutagen;
    if (s.classId === 'wizard' && cc.school && !schoolProblem(cc.school as SchoolId, cc.opposition)) { s.school = cc.school; s.opposition = cc.opposition ? [...cc.opposition] : undefined; s.schoolOption = cc.schoolOption; }
  }
  // alignment (a cleric's channel follows it: good channels positive energy, evil negative)
  if (d.alignment === 'later') s = chooseLater(s, 'alignment');
  else {
    const al = d.alignment && !alignmentProblem(d.classId, d.alignment) ? d.alignment : recommendedAlignment(d.classId, t.channel);
    s.alignment = al;
    if (s.classId === 'cleric') s.channel = al.endsWith('G') ? 'positive' : al.endsWith('E') ? 'negative' : t.channel;
  }
  // skills, traits, feats
  if (d.favored === 'skill') s.favoredBonus = 'skill';
  if (d.skills === 'later') s = chooseLater(s, 'skills'); else s.trainedSkills = d.skills ? [...d.skills] : recommendedSkills(s);
  if (d.traits === 'later') s = chooseLater(s, 'traits');
  else s.traits = d.traits && !traitProblem(d.traits) ? [...d.traits] : recommendedTraits(!!casterStatFor(d.classId) && d.classId !== 'alchemist');
  if (d.feats === 'later') s = chooseLater(s, 'feats'); else if (d.feats) s.feats = [...d.feats];
  s = recheckFeats(s);
  // gear
  if (d.gear === 'later') s = chooseLater(s, 'gear');
  // Arcane bond as a bonded object: that weapon becomes masterwork, paid from the starting gold (arena: nothing is free).
  if (s.classId === 'wizard' && cc && cc !== 'later' && cc.bonded !== undefined && s.weapons[cc.bonded]) {
    const w = { ...s.weapons[cc.bonded] };
    if (!w.mw && !(w.enh ?? 0)) { s.gold -= weaponPrice({ ...w, mw: true }) - weaponPrice(w); w.mw = true; }
    s.weapons = s.weapons.map((x, i) => (i === cc.bonded ? w : x));
    s.bondedWeapon = cc.bonded;
  }
  // spells
  let spellPriority: string[][] | undefined;
  if (casterStatFor(d.classId)) {
    const custom = d.spells && d.spells !== 'later' ? d.spells : undefined;
    if (!custom) recommended.push('spells');
    spellPriority = custom ? custom.map((l) => [...l]) : dedupe(t.spells ?? t.spellsKnown);
    if (isSpontaneous(d.classId)) s.spellsKnown = spellPriority?.map((l) => [...l]);
    else if (spellPriority) {
      s.spells = prepareFromPriority(s.classId, s.level, buildStatBlock(s).caster?.statMod ?? 0, spellPriority, s.domains, s.archetype, { id: s.school, opposition: s.opposition });
      if (s.classId === 'wizard') s.spellbook = spellPriority.map((l) => [...new Set(l)]);
    }
  }
  if (recommended.length) s.recommended = [...recommended];
  return { sheet: s, spellPriority, recommended };
}

/** Starts the campaign from a finished draft. */
export function finishDraft(d: Draft, difficulty: DifficultyId): CampaignState {
  const { sheet, spellPriority } = buildDraft(d);
  const st = newCampaign({ ...sheet, name: d.name.trim() || 'Rookie' }, difficulty, d.seed);
  if (spellPriority) { st.spellPriority = spellPriority.map((l) => [...l]); reprepare(st); }
  return st;
}
