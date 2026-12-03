import { describe, expect, it } from 'vitest';
import { AUTO_RUNGS, DIFFICULTIES } from '../engine/campaign';
import { canRestartBout, normalOrEasier } from './restart';

describe('canRestartBout (T-S5)', () => {
  it('Sandbox with one human: yes; two humans or none: no', () => {
    expect(canRestartBout({ humans: 1, family: false, campaign: false })).toBe(true);
    expect(canRestartBout({ humans: 2, family: false, campaign: false })).toBe(false);
    expect(canRestartBout({ humans: 0, family: false, campaign: false })).toBe(false);
  });

  it('family bouts: never, even against the computer', () => {
    expect(canRestartBout({ humans: 1, family: true, campaign: false })).toBe(false);
  });

  it('campaign: Normal and the gentle Auto rungs yes; Hard and everything above no', () => {
    const ok = (p: Parameters<typeof normalOrEasier>[0]) => canRestartBout({ humans: 1, family: false, campaign: true, params: p });
    expect(ok(DIFFICULTIES.beginner)).toBe(true);
    expect(ok(DIFFICULTIES.auto)).toBe(true);
    for (const i of [0, 1, 2]) expect(ok({ ...AUTO_RUNGS[i], desc: '' })).toBe(true);
    for (const i of [3, 4, 5, 6, 7]) expect(ok({ ...AUTO_RUNGS[i], desc: '' })).toBe(false);
    for (const d of ['rookie', 'gladiator', 'veteran', 'champion', 'legend'] as const) expect(ok(DIFFICULTIES[d])).toBe(false);
  });

  it('campaign with no levers known: no', () => {
    expect(canRestartBout({ humans: 1, family: false, campaign: true })).toBe(false);
  });
});
