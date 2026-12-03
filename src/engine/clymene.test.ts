import { describe, expect, it } from 'vitest';
import { forumSheet } from './data/roster';
import { RACES } from './data/races';
import { oracleKnown } from './data/oracle';

describe("Clymene (the user's own oracle, from her profiler sheet)", () => {
  const s = forumSheet('clymene');
  it('keeps her name and build: level 2 drow oracle of the Waves, Covetous, Water Sight', () => {
    expect(s.name).toBe('Clymene');
    expect(s.level).toBe(2);
    expect(s.raceId).toBe('drow');
    expect(s.mystery).toBe('waves');
    expect(s.curse).toBe('covetous');
    expect(s.revelations).toContain('water_sight');
    expect(s.feats).toContain('improved_initiative');
  });
  it('knows Obscuring Mist and fights with her composite longbow', () => {
    expect(oracleKnown(s).flat()).toContain('obscuring_mist');
    expect(s.weapons.some((w) => w.id === 'composite_longbow')).toBe(true);
  });
  it('drow are immune to sleep and unlock after the oread', () => {
    expect(RACES.drow.immune).toContain('asleep');
    expect(RACES.drow.unlockWins).toBeGreaterThan(RACES.oread.unlockWins!);
  });
});
