import { describe, expect, it } from 'vitest';
import { generateGladiator } from './generator';
import { asAllAi, median, simulate } from './simulate';

describe('simulation mode', () => {
  it('runs a 2v2 setup many times (humans become AI) and totals wins, rounds and damage', () => {
    const g = (i: number, styleId: string) => generateGladiator({ level: 3, styleId, seed: 10 + i, name: `G${i}` });
    const setup = { arenaId: 'colosseum', lion: false, fighters: [
      { sheet: g(1, 'sword_board'), team: 'A' as const, controller: 'human' as const, ai: 'tactician' as const },
      { sheet: g(2, 'battle_priest'), team: 'A' as const, controller: 'ai' as const, ai: 'tactician' as const },
      { sheet: g(3, 'brute'), team: 'B' as const, controller: 'ai' as const, ai: 'brute' as const },
      { sheet: g(4, 'bomber'), team: 'B' as const, controller: 'ai' as const, ai: 'tactician' as const },
    ] };
    expect(asAllAi(setup).fighters.every((f) => f.controller === 'ai')).toBe(true);
    const r = simulate(setup, 12, 5);
    expect(r.bouts).toBe(12);
    expect((r.teamWins.A ?? 0) + (r.teamWins.B ?? 0) + r.draws).toBe(12);
    expect(r.fighters).toHaveLength(4);
    expect(r.fighters.reduce((s, f) => s + f.dealt, 0)).toBeGreaterThan(0);
    expect(median(r.rounds)).toBeGreaterThan(0);
    // same seed, same results (deterministic engine)
    expect(simulate(setup, 3, 9).teamWins).toEqual(simulate(setup, 3, 9).teamWins);
  }, 60000);
});
