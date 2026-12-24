import { describe, expect, it } from 'vitest';
import { spendItems } from './teamSave';
import { applyBout, newCampaign, newGladiator } from '../../engine/campaign';
import { teamOffers } from '../../net/teamBout';

describe('team bout rewards', () => {
  it('things used in the bout are gone, things bought meanwhile stay', () => {
    expect(spendItems(['a', 'a', 'b', 'new'], ['a', 'a', 'b'], ['a'])).toEqual(['a', 'new']);
    expect(spendItems(undefined, undefined, undefined)).toEqual([]);
    expect(spendItems([], ['a'], [])).toEqual([]); // sold meanwhile
  });
  it('a team win pays and counts like a solo win, but leaves the Auto difficulty alone', () => {
    const solo = newCampaign(newGladiator({ name: 'T', styleId: 'sword_board', raceId: 'human', seed: 3 }), 'auto', 5), team = structuredClone(solo);
    const offer = teamOffers(solo)[0];
    applyBout(solo, offer, true, []); applyBout(team, offer, true, [], ['Lia', 'Max']);
    expect([team.gladiator.xp, team.gladiator.gold, team.gladiator.record, team.bouts]).toEqual([solo.gladiator.xp, solo.gladiator.gold, solo.gladiator.record, solo.bouts]);
    expect(solo.skill).toBeGreaterThan(0); expect(team.skill ?? 0).toBe(0);
    expect(team.history[0].team).toEqual(['Lia', 'Max']);
  });
});
