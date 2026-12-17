import { describe, expect, it } from 'vitest';
import { levelUpStatus, newCampaign, newGladiator, pendingFeats } from './campaign';

// T5 (playtest 2026-12-17): "Last bout" said "pick a feat and prepare spells" even after both were done.
describe('last-bout level-up reminders follow the hero', () => {
  const lines = ['Level 3! Max HP and attack bonuses rise (max HP every level, arena rule).', '1 new feat to choose.', 'New spell level unlocked — prepare your spells.'];
  it('a pending feat and an empty new spell level are still to do; done once chosen', () => {
    const g = newGladiator({ name: 'Bram', styleId: 'battle_priest', raceId: 'dwarf', seed: 3 });
    g.level = 3; g.xp = 3000;
    const st = newCampaign(g, 'gladiator', 1);
    st.spellPriority = [['guidance'], ['bless']];
    const before = levelUpStatus(lines, st);
    expect(before.map((l) => l.done)).toEqual([false, pendingFeats(st.gladiator) === 0, false]);
    st.spellPriority[2] = ['bears_endurance'];
    st.gladiator.feats = [...st.gladiator.feats, ...Array(pendingFeats(st.gladiator)).fill('toughness')];
    expect(levelUpStatus(lines, st).map((l) => l.done)).toEqual([false, true, true]);
  });
});
