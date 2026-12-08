import { describe, expect, it } from 'vitest';
import { act, createBattle } from './combat';
import { nextAiAction } from './ai';
import { generateGladiator } from './generator';

describe('team bouts', () => {
  it('3v3 finishes in every arena, with everyone placed on a free square', () => {
    for (const arenaId of ['colosseum', 'medium_rare', 'tiny', 'wide_enough']) {
      let b = createBattle({ arenaId, seed: 7, settings: { lion: false, autoAoO: true }, fighters: [0, 1, 2, 3, 4, 5].map((i) => ({
        sheet: generateGladiator({ level: 3, seed: 100 + i }), team: (i % 2 ? 'B' : 'A') as 'A' | 'B', controller: 'ai' as const, ai: 'tactician' as const,
      })) });
      const spots = Object.values(b.combatants).map((c) => `${c.pos.x},${c.pos.y}`);
      expect(new Set(spots).size).toBe(spots.length);
      for (let k = 0; k < 8000 && !b.over; k++) b = act(b, nextAiAction(b));
      expect(b.over, arenaId).toBeTruthy();
    }
  }, 60000);
});
