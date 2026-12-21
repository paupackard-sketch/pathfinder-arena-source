import { describe, expect, it } from 'vitest';
import { classChoiceRetrainCost, favoredRetrainCost, newCampaign, newGladiator, retrainClassChoice, retrainFavored, retrainSkill, setSchool, skillRetrainCost, type CampaignState } from './campaign';

// Retraining after the first bout (rules thread, "Normal retraining rules").
function veteran(styleId: string, level = 3, gold = 5000): CampaignState {
  const st = newCampaign(newGladiator({ name: 'V', styleId, raceId: 'human', seed: 2 }), 'beginner', 2);
  st.gladiator.level = level;
  st.gladiator.gold = gold;
  st.gladiator.record.wins = 1; // past the first bout
  return st;
}

describe('retraining', () => {
  it('a skill: 50 gp × level per move of Int-bonus ranks', () => {
    const st = veteran('brute', 3); // fighter, Int 10ish: Int bonus counts as 1 → 3 moves
    st.gladiator.trainedSkills = ['acrobatics'];
    expect(skillRetrainCost(st.gladiator)).toBe(50 * 3 * 3);
    retrainSkill(st, 'acrobatics', 'perception');
    expect(st.gladiator.trainedSkills).toEqual(['perception']);
    expect(st.gladiator.gold).toBe(5000 - 450);
  });
  it('a wizard with Int +4 moves 3 ranks in one go', () => {
    const st = veteran('evoker', 3);
    expect(skillRetrainCost(st.gladiator)).toBe(150);
  });
  it('the favored class bonus: 25 gp × level', () => {
    const st = veteran('brute', 4);
    retrainFavored(st, 'skill');
    expect(st.gladiator.favoredBonus).toBe('skill');
    expect(st.gladiator.gold).toBe(5000 - favoredRetrainCost(st.gladiator));
    expect(favoredRetrainCost(st.gladiator)).toBe(100);
  });
  it('a class choice and the arcane school: 50 gp × level; nothing is charged for no change', () => {
    const st = veteran('evoker', 2);
    setSchool(st, { school: 'evocation', opposition: ['necromancy', 'illusion'] });
    expect(st.gladiator.gold).toBe(4900);
    setSchool(st, { school: 'evocation', opposition: ['necromancy', 'illusion'] });
    expect(st.gladiator.gold).toBe(4900);

    const r = veteran('ranger_archer', 2);
    retrainClassChoice(r, (g) => { g.favoredEnemies = ['animal']; });
    expect(r.gladiator.gold).toBe(5000 - classChoiceRetrainCost(r.gladiator));

  });
  it('not enough gold: refused, nothing changes', () => {
    const st = veteran('brute', 3, 10);
    st.gladiator.trainedSkills = ['acrobatics'];
    expect(() => retrainSkill(st, 'acrobatics', 'perception')).toThrow();
    expect(st.gladiator.trainedSkills).toEqual(['acrobatics']);
  });
  it('free before the first bout', () => {
    const st = veteran('brute', 1);
    st.gladiator.record.wins = 0;
    retrainFavored(st, 'skill');
    expect(st.gladiator.gold).toBe(5000);
  });
});
