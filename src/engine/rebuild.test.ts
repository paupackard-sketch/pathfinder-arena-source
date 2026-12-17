import { describe, expect, it } from 'vitest';
import { newCampaign, newGladiator, rebuildAbilities } from './campaign';
import { abilityRebuild } from './creation';

// T1 (playtest 2026-12-17): "I can't find where to do the point buy for Bram the Mighty" (a Quick-start hero).
describe('ability-score rebuild', () => {
  const make = (createdWith?: 'quick' | 'custom') => ({ ...newCampaign(newGladiator({ name: 'Bram', styleId: 'battle_priest', raceId: 'human', seed: 4 }), 'beginner', 4), createdWith });
  const fought = <T extends ReturnType<typeof make>>(st: T) => { st.gladiator.record = { wins: 1, losses: 0 }; st.history.push({} as never); return st; };
  const scores = { str: 16, dex: 12, con: 14, int: 10, wis: 14, cha: 10 } as const;
  it('free before the first bout, for every hero', () => {
    const st = make('custom');
    expect(abilityRebuild(st)).toBe('free');
    expect(rebuildAbilities(st, { ...scores })).toBeUndefined();
    expect(st.gladiator.baseAbilities.str).toBe(16);
    expect(abilityRebuild(st)).toBe('free');
  });
  it('once after bouts for a Quick-start hero (old saves count as Quick start), never for a custom one', () => {
    const quick = fought(make('quick'));
    expect(abilityRebuild(quick)).toBe('quick');
    expect(rebuildAbilities(quick, { ...scores })).toBeUndefined();
    expect(abilityRebuild(quick)).toBeNull();
    expect(rebuildAbilities(quick, { ...scores, str: 15 })).toMatch(/used/);
    expect(abilityRebuild(fought(make(undefined)))).toBe('quick');
    expect(abilityRebuild(fought(make('custom')))).toBeNull();
  });
  it('keeps to the 32-point buy and 7–18', () => {
    const st = make('quick');
    expect(rebuildAbilities(st, { ...scores, str: 18, dex: 18 })).toMatch(/32/);
    expect(rebuildAbilities(st, { ...scores, cha: 6 })).toMatch(/between 7 and 18/);
  });
});
