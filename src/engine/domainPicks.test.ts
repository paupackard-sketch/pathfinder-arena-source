import { describe, expect, it } from 'vitest';
import { newCampaign, newGladiator, reprepare } from './campaign';
import { migrateCampaign } from './saveFormat';

// Feedback 2026-12-23: a Strength cleric's screenshot showed Enlarge Person (domain only) in a normal slot, impossible to remove.
describe('a cleric domain spell only fills the domain slot', () => {
  const hero = () => newCampaign(newGladiator({ name: 'Bram', styleId: 'battle_priest', raceId: 'dwarf', seed: 3 }), 'gladiator', 1);
  const count = (l: string[]) => l.filter((id) => id === 'enlarge_person').length;
  it('new heroes do not get it among their own picks', () => {
    const st = hero();
    expect(st.spellPriority![1]).not.toContain('enlarge_person');
    reprepare(st);
    expect(count(st.gladiator.spells![1])).toBe(1);
  });
  it('an old save with it among the picks is cleaned on load, keeping the other picks', () => {
    const st = hero();
    st.spellPriority![1] = ['enlarge_person', 'bless'];
    const back = migrateCampaign(JSON.parse(JSON.stringify(st)))!;
    expect(back.spellPriority![1]).toEqual(['bless']);
    expect(count(back.gladiator.spells![1])).toBe(1);
    expect(back.gladiator.spells![1].at(-1)).toBe('enlarge_person');
  });
});
