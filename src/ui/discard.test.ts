import { describe, expect, it } from 'vitest';
import { createBattle } from '../engine/combat';
import { newCampaign, newGladiator, type CampaignState } from '../engine/campaign';
import { boutRecord, campaignFingerprint, discardChoices, type BoutContext } from './boutSave';

// QUESTIONS 0d (user, 2026-12-01): at Normal or easier a saved campaign bout can be thrown away (doesn't count) or
// given up (counts as a loss); at harder levels giving up, a loss, is the only way to set it aside.
const hero = (d: 'beginner' | 'veteran'): CampaignState => newCampaign(newGladiator({ name: 'Rook', styleId: 'brute', raceId: 'human', seed: 11 }), d, 5);
const battle = () => createBattle({ arenaId: 'tiny', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
  { sheet: newGladiator({ name: 'A', styleId: 'brute', raceId: 'human', seed: 1 }), team: 'A', controller: 'human', ai: 'brute' },
  { sheet: newGladiator({ name: 'B', styleId: 'brute', raceId: 'human', seed: 2 }), team: 'B', controller: 'ai', ai: 'brute' },
] });
function saved(c: CampaignState, opts: { practice?: boolean; over?: boolean; changed?: boolean } = {}) {
  const st = battle();
  if (opts.over) st.over = { winner: 'B', reason: 'test' };
  const ctx: BoutContext = { kind: 'campaign', slotId: 'h', offer: { ...c.offers[0], practice: opts.practice }, fingerprint: opts.changed ? 'other' : campaignFingerprint(c) };
  return boutRecord('p1', ctx, st, null);
}

describe('setting a saved bout aside (QUESTIONS 0d)', () => {
  it('Sandbox bouts are simply thrown away', () => {
    const st = battle();
    expect(discardChoices(boutRecord('p1', { kind: 'sandbox', setup: { arenaId: 'tiny', lion: false, fighters: [] } }, st, null), {})).toEqual({ free: true, giveUp: false });
  });
  it('Normal (beginner): both choices', () => {
    const c = hero('beginner');
    expect(discardChoices(saved(c), { h: c })).toEqual({ free: true, giveUp: true });
  });
  it('a harder level: only Give up, which counts as a loss', () => {
    const c = hero('veteran');
    expect(discardChoices(saved(c), { h: c })).toEqual({ free: false, giveUp: true });
  });
  it('practice bouts and a missing hero: thrown away, nothing to bank', () => {
    const c = hero('veteran');
    expect(discardChoices(saved(c, { practice: true }), { h: c })).toEqual({ free: true, giveUp: false });
    expect(discardChoices(saved(c), {})).toEqual({ free: true, giveUp: false });
  });
  it('a finished bout is collected with Resume; at a harder level Give up only appears when it can no longer be resumed', () => {
    const c = hero('veteran');
    expect(discardChoices(saved(c, { over: true }), { h: c })).toEqual({ free: false, giveUp: false });
    expect(discardChoices(saved(c, { over: true, changed: true }), { h: c })).toEqual({ free: false, giveUp: true });
    const easy = hero('beginner');
    expect(discardChoices(saved(easy, { over: true }), { h: easy })).toEqual({ free: true, giveUp: false });
  });
});
