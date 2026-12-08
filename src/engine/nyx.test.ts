import { describe, expect, it } from 'vitest';
import { forumSheet } from './data/roster';
import { buildStatBlock, validateSheet } from './character';
import { luckBonus, luckRounds } from './data/bard';
import { spellsKnownFor } from './data/oracle';

describe("Nyx (the user's own Archaeologist bard, profiler sheet 84864)", () => {
  const s = forumSheet('nyx');
  const sb = buildStatBlock(s);
  it('keeps her name and build: level 3 drow Archaeologist with Cha 20, Fate\'s Favored and Reactionary', () => {
    expect(s.name).toBe('Nyx');
    expect(s.level).toBe(3);
    expect(s.raceId).toBe('drow');
    expect(s.classId).toBe('bard');
    expect(s.archetype).toBe('archaeologist');
    expect(s.traits).toEqual(['fates_favored', 'reactionary']);
    expect(sb.abilities.cha).toBe(20);
    expect(sb.weapons[0].weaponId).toBe('composite_shortbow');
  });
  it('9 rounds of +2 Archaeologist\'s luck (her forum posts), uncanny dodge, Sleep / Cause Fear / Vanish known', () => {
    expect(luckRounds(sb.mod.cha)).toBe(9);
    expect(luckBonus(s)).toBe(2);
    expect(sb.flags.uncannyDodge).toBe(true);
    const known = spellsKnownFor(s);
    for (const id of ['sleep', 'cause_fear', 'vanish']) expect(known[1]).toContain(id);
  });
  it('is a legal sheet', () => {
    expect(validateSheet(s)).toEqual([]);
  });
});
