import { describe, expect, it } from 'vitest';
import { applyBout, loadCampaign, newGladiator, npcSheet, pendingFeats, retrainCost, retrainFeat, saveCampaign, DIFFICULTIES } from './campaign';
import { buildStatBlock, validateSheet } from './character';
import { act, createBattle } from './combat';
import { nextAiAction } from './ai';
import { saveChance } from './magic';
import { ALIGNMENTS, alignmentProblem, freeChanges, setAlignment, setSkills, setTraits, skillBudget, waitingChoices } from './creation';
import { buildDraft, finishDraft, type Draft } from './draft';
import { SKILL_IDS } from './data/skills';
import { ARENA_TRAITS, TRAITS, TRAIT_LIST, traitProblem, traitSaveBonus } from './data/traits';
import type { CampaignState } from './campaign';

const draft = (o: Partial<Draft> = {}): Draft => ({ classId: 'fighter', styleId: 'sword_board', raceId: 'human', seed: 7, name: 'Pip', ...o });

/** Plays one ladder bout with the hero driven by the AI; returns the finished battle. */
function fight(st: CampaignState) {
  const o = st.offers[0];
  let b = createBattle({ arenaId: o.arenaId, seed: 3, settings: { lion: o.lion, autoAoO: true }, fighters: [
    { sheet: structuredClone(st.gladiator), team: 'A', controller: 'ai', ai: 'tactician' },
    ...o.npcIds.map((id) => ({ sheet: npcSheet(st.ladder.find((n) => n.id === id)!, o.level, st.difficulty), team: 'B' as const, controller: 'ai' as const, ai: DIFFICULTIES[st.difficulty].ai })),
  ] });
  for (let i = 0; i < 4000 && !b.over; i++) b = act(b, nextAiAction(b));
  return { b, o };
}

describe('traits (APG basic traits, arena bans)', () => {
  it('every trait has a rule text and a type; banned ones are not offered', () => {
    for (const t of TRAIT_LIST) { expect(t.rule.length, t.id).toBeGreaterThan(10); expect(['combat', 'faith', 'magic', 'social']).toContain(t.type); }
    expect(ARENA_TRAITS.some((t) => t.id === 'adopted' || t.id === 'rich_parents')).toBe(false);
  });

  it('up to 2 traits, of different types, no banned ones', () => {
    expect(traitProblem(['reactionary', 'indomitable_faith'])).toBeUndefined();
    expect(traitProblem(['reactionary', 'resilient'])).toMatch(/different types/);
    expect(traitProblem(['reactionary', 'skeptic', 'suspicious'])).toMatch(/At most 2/);
    expect(traitProblem(['rich_parents'])).toMatch(/gold/);
    expect(traitProblem(['adopted'])).toMatch(/Adopted/);
  });

  it('stat traits change the stat block: Reactionary +2 init, Resilient +1 Fort, Suspicious makes Sense Motive a class skill', () => {
    const g = newGladiator({ name: 'T', styleId: 'sword_board', raceId: 'human', seed: 1 });
    const base = buildStatBlock({ ...g, traits: [] });
    const withT = buildStatBlock({ ...g, traits: ['reactionary', 'suspicious'] });
    expect(withT.init - base.init).toBe(2);
    expect(withT.skills.senseMotive - base.skills.senseMotive).toBe(1 + 3); // +1 trait, +3 class skill (fighters train it)
    expect(buildStatBlock({ ...g, traits: ['resilient'] }).saves.fort - base.saves.fort).toBe(1);
  });

  it('Armor Expert lowers the armor check penalty by 1', () => {
    const g = newGladiator({ name: 'T', styleId: 'sword_board', raceId: 'human', seed: 1 });
    const a = buildStatBlock({ ...g, traits: [], shield: undefined });
    const b = buildStatBlock({ ...g, traits: ['armor_expert'], shield: undefined });
    expect(g.armor).toBeDefined();
    expect(b.skills.acrobatics - a.skills.acrobatics).toBe(1);
  });

  it('Courageous, Skeptic and Birthmark add to saves against fear, illusions and charms', () => {
    expect(traitSaveBonus(['courageous'], { fear: true })?.value).toBe(2);
    expect(traitSaveBonus(['skeptic'], { spell: true, school: 'illusion' })?.value).toBe(2);
    expect(traitSaveBonus(['birthmark'], { spell: true, school: 'enchantment' })?.value).toBe(2);
    expect(traitSaveBonus(['courageous'], { spell: true, school: 'evocation' })).toBeUndefined();
    // the battle's save odds include it
    const g = newGladiator({ name: 'T', styleId: 'sword_board', raceId: 'human', seed: 1 });
    const b = createBattle({ arenaId: 'colosseum', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...g, traits: ['skeptic'] }, team: 'A', controller: 'ai', ai: 'tactician' },
      { sheet: { ...g, traits: [] }, team: 'B', controller: 'ai', ai: 'tactician' },
    ] });
    const vs = { spell: true, school: 'illusion' };
    expect(saveChance(b.combatants.g1, 'will', 15, vs) - saveChance(b.combatants.g2, 'will', 15, vs)).toBeCloseTo(0.1);
  });

  it('the trait list includes the combat and magic traits that matter in a fight', () => {
    for (const id of ['reactionary', 'anatomist', 'killer', 'dirty_fighter', 'focused_mind', 'skeptic', 'courageous']) expect(TRAITS[id]?.status, id).toBe('in');
  });
});

describe('step-by-step creator: quick build, recommended picks, choose later', () => {
  it('Quick build (nothing touched) fills every step from the recommended build: a legal hero', () => {
    for (const d of [draft(), draft({ classId: 'wizard', styleId: 'enchanter', raceId: 'elf' }), draft({ classId: 'cleric', styleId: 'battle_priest', raceId: 'dwarf' }), draft({ classId: 'rogue', styleId: 'duelist', raceId: 'halfling' })]) {
      const { sheet, recommended } = buildDraft(d);
      expect(validateSheet(sheet), d.classId).toEqual([]);
      expect(sheet.alignment, d.classId).toBeTruthy();
      expect(traitProblem(sheet.traits ?? []), d.classId).toBeUndefined();
      expect(sheet.traits?.length).toBe(2);
      expect(sheet.open).toBeUndefined();
      expect(sheet.weapons.length).toBeGreaterThan(0);
      if (d.classId === 'wizard' || d.classId === 'cleric') expect(recommended).toContain('spells');
    }
  });

  it('alignment limits: monks are lawful, barbarians are not', () => {
    expect(alignmentProblem('monk', 'CG')).toMatch(/lawful/);
    expect(alignmentProblem('monk', 'LN')).toBeUndefined();
    expect(alignmentProblem('barbarian', 'LG')).toMatch(/lawful/);
    expect(ALIGNMENTS.filter((a) => !alignmentProblem('fighter', a.id)).length).toBe(9);
    // an illegal pick falls back to the recommended alignment
    expect(buildDraft(draft({ classId: 'monk', styleId: 'open_hand', alignment: 'CN' })).sheet.alignment).toBe('LG');
  });

  it('a cleric’s channel follows the alignment', () => {
    expect(buildDraft(draft({ classId: 'cleric', styleId: 'battle_priest', alignment: 'LE' })).sheet.channel).toBe('negative');
    expect(buildDraft(draft({ classId: 'cleric', styleId: 'battle_priest', alignment: 'CG' })).sheet.channel).toBe('positive');
  });

  it('player-chosen skills replace the automatic ones (one rank per level each)', () => {
    const { sheet } = buildDraft(draft({ skills: ['bluff', 'stealth'] }));
    expect(sheet.trainedSkills).toEqual(['bluff', 'stealth']);
    const sb = buildStatBlock(sheet);
    const auto = buildStatBlock(buildDraft(draft()).sheet);
    expect(sb.skills.perception).toBeLessThan(auto.skills.perception); // perception no longer trained
    expect(skillBudget(sheet)).toBe(2 + 0 + 1); // fighter 2 + Int 0 (10) + human 1
  });

  it('the recommended skills fill every skill the hero can train (bug: a 20-Int elf wizard trained only 3 of 5)', () => {
    const { sheet } = buildDraft(draft({ classId: 'wizard', styleId: 'enchanter', raceId: 'elf' }));
    expect(skillBudget(sheet)).toBeGreaterThanOrEqual(5);
    expect(sheet.trainedSkills?.length).toBe(Math.min(skillBudget(sheet), SKILL_IDS.length)); // six skills since Use Magic Device (2026-12-23)
  });

  it('Choose later leaves optional steps open: no alignment, skills, feats or traits; only a weapon, and the rest of the 500 gp', () => {
    const { sheet } = buildDraft(draft({ alignment: 'later', skills: 'later', feats: 'later', traits: 'later', gear: 'later' }));
    expect(sheet.open?.sort()).toEqual(['alignment', 'feats', 'gear', 'skills', 'traits']);
    expect(sheet.alignment).toBeUndefined();
    expect(sheet.feats).toEqual([]);
    expect(sheet.traits).toEqual([]);
    expect(sheet.trainedSkills).toEqual([]);
    expect(sheet.armor).toBeUndefined();
    expect(sheet.shield).toBeUndefined();
    expect(sheet.weapons.length).toBe(1);
    expect(sheet.gold).toBe(500 - 15); // a longsword costs 15 gp
    expect(waitingChoices(sheet, pendingFeats(sheet)).length).toBe(5);
  });

  it('required picks left for later are filled from the recommended build and marked', () => {
    const { sheet, recommended } = buildDraft(draft({ classId: 'cleric', styleId: 'battle_priest', classChoice: 'later', spells: 'later' }));
    expect(recommended.sort()).toEqual(['classChoices', 'spells']);
    expect(sheet.domains?.length).toBe(2);
    expect(sheet.spells?.[1]?.length).toBeGreaterThan(0);
  });

  it('a hero with open choices saves, loads and fights a whole bout', () => {
    const st = finishDraft(draft({ alignment: 'later', skills: 'later', feats: 'later', traits: 'later', gear: 'later' }), 'beginner');
    const loaded = loadCampaign(saveCampaign(st))!;
    expect(loaded.gladiator.open?.length).toBe(5);
    expect(() => buildStatBlock(loaded.gladiator)).not.toThrow();
    const { b, o } = fight(loaded);
    expect(b.over).toBeDefined();
    applyBout(loaded, o, b.over!.winner === 'A', b.combatants.g1.items ?? []);
    expect(loaded.gladiator.open?.length).toBe(5); // still waiting after the bout
  });

  it('a wizard with open choices and recommended spells fights too', () => {
    const st = finishDraft(draft({ classId: 'wizard', styleId: 'enchanter', feats: 'later', traits: 'later', skills: 'later', gear: 'later', classChoice: 'later', spells: 'later' }), 'beginner');
    expect(st.gladiator.spells?.[1]?.length).toBeGreaterThan(0);
    const { b } = fight(loadCampaign(saveCampaign(st))!);
    expect(b.over).toBeDefined();
  });

  it('open choices are made in Training: alignment, traits, skills (same rules)', () => {
    const st = finishDraft(draft({ alignment: 'later', skills: 'later', traits: 'later' }), 'beginner');
    const g = st.gladiator;
    expect(() => setTraits(g, ['reactionary', 'resilient'])).toThrow(/different types/);
    setTraits(g, ['reactionary', 'suspicious']);
    setAlignment(g, 'LN');
    expect(() => setSkills(g, ['bluff', 'stealth', 'perception', 'acrobatics'])).toThrow();
    setSkills(g, ['perception', 'acrobatics']);
    expect(g.open).toBeUndefined();
    expect(buildStatBlock(g).init).toBe(buildStatBlock({ ...g, traits: [] }).init + 2);
  });

  it('changes are free until the first bout, then retraining costs apply and the "recommended" marks go', () => {
    const st = finishDraft(draft({ classChoice: 'later' }), 'beginner');
    expect(freeChanges(st)).toBe(true);
    expect(retrainCost(st)).toBe(0);
    const gold = st.gladiator.gold;
    retrainFeat(st, 0);
    expect(st.gladiator.gold).toBe(gold);
    const { b, o } = fight(st);
    applyBout(st, o, b.over!.winner === 'A', b.combatants.g1.items ?? []);
    expect(freeChanges(st)).toBe(false);
    expect(retrainCost(st)).toBe(50 * st.gladiator.level);
    expect(st.gladiator.recommended).toBeUndefined();
  });
});
