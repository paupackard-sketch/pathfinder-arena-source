import { describe, expect, it } from 'vitest';
import { buildStatBlock } from './character';
import { newGladiator } from './campaign';
import { setFavoredBonus, skillChoices, favoredSkillUseful } from './creation';
import { buildDraft } from './draft';

// Favored class bonus (Core p.31): +1 hp or +1 skill rank per level.
describe('favored class bonus', () => {
  it('skill ranks instead of hit points: one hp less per level, one more trained skill', () => {
    const g = newGladiator({ name: 'F', styleId: 'brute', raceId: 'dwarf', seed: 1 });
    g.level = 4;
    const hp = buildStatBlock(g).hpMax, budget = skillChoices(g).budget;
    expect(favoredSkillUseful(g)).toBe(true);
    setFavoredBonus(g, 'skill');
    expect(buildStatBlock(g).hpMax).toBe(hp - 4);
    expect(skillChoices(g).budget).toBe(budget + 1);
  });
  it('switching back to hp drops the extra trained skill', () => {
    const g = newGladiator({ name: 'F', styleId: 'brute', raceId: 'dwarf', seed: 1 });
    setFavoredBonus(g, 'skill');
    const usable = skillChoices(g).usable;
    g.trainedSkills = ['perception', 'stealth', 'acrobatics', 'bluff', 'senseMotive'].slice(0, usable) as typeof g.trainedSkills;
    setFavoredBonus(g, 'hp');
    expect(g.favoredBonus).toBeUndefined();
    expect(g.trainedSkills!.length).toBe(usable - 1);
  });
  it('the creator draft carries the choice', () => {
    const { sheet } = buildDraft({ classId: 'fighter', styleId: 'brute', raceId: 'dwarf', seed: 1, name: 'F', favored: 'skill' });
    expect(sheet.favoredBonus).toBe('skill');
  });
});
