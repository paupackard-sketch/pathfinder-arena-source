import { describe, expect, it } from 'vitest';
import { makeOffers, newCampaign, newGladiator } from './campaign';

// The queue always offers an NPC at your level and one a level above you (user, 2026-12-20); the forum allowed duels
// within one level and paid them like equal-level bouts.
describe('queue levels', () => {
  it('offers the difficulty level, your level and one above', () => {
    const st = newCampaign(newGladiator({ name: 'Q', styleId: 'brute', raceId: 'human', seed: 3 }), 'beginner', 3);
    st.gladiator.level = 3;
    const offers = makeOffers(st);
    expect(offers.map((o) => o.level)).toEqual([2, 3, 4]);
    expect(offers[1].pick).toBe('same');
    expect(offers[2].pick).toBe('up');
    expect(offers[2].npcIds.length).toBe(1);
  });
  it('never above 6th', () => {
    const st = newCampaign(newGladiator({ name: 'Q', styleId: 'brute', raceId: 'human', seed: 3 }), 'beginner', 3);
    st.gladiator.level = 6;
    expect(Math.max(...makeOffers(st).map((o) => o.level))).toBe(6);
  });
});
