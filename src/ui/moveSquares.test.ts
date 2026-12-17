import { describe, expect, it } from 'vitest';
import { anchorFor, coveredSquares } from './moveSquares';

// M1 (playtest 2026-12-17): Bram, Large, at F1 (x 5, y 1) in Tiny; his 5-foot steps include one down (anchor F2),
// which sits under his own token. Every covered square must be lit, and pointing at F3 must pick that step.
describe('move squares for a Large figure', () => {
  const at = { x: 5, y: 1 };
  const reach = new Map([
    ['4,0', { cost: 5, provokes: 0 }], ['5,0', { cost: 5, provokes: 0 }], ['4,1', { cost: 5, provokes: 0 }],
    ['4,2', { cost: 5, provokes: 1 }], ['5,2', { cost: 5, provokes: 0 }],
  ]);
  it('lights every square a 2×2 end space covers, including under the figure', () => {
    const c = coveredSquares(reach, 2);
    for (const k of ['5,3', '6,3', '4,3', '6,2', '6,0', '4,0']) expect(c.has(k)).toBe(true);
    expect(c.get('5,3')).toEqual({ cost: 5, provokes: 0 }); // covered by a safe space (F2) and a provoking one (E2)
  });
  it('a medium figure keeps its own squares', () => {
    expect(coveredSquares(reach, 1)).toBe(reach);
    expect(anchorFor(reach, { x: 6, y: 3 }, 1, at)).toBeNull();
  });
  it('pointing at a covered square picks the cheapest space that covers it, the smallest shift first', () => {
    expect(anchorFor(reach, { x: 5, y: 3 }, 2, at)).toEqual({ x: 5, y: 2 }); // F3 → one step down
    expect(anchorFor(reach, { x: 6, y: 3 }, 2, at)).toEqual({ x: 5, y: 2 });
    expect(anchorFor(reach, { x: 4, y: 0 }, 2, at)).toEqual({ x: 4, y: 0 }); // an anchor stays itself
    expect(anchorFor(reach, { x: 9, y: 9 }, 2, at)).toBeNull();
  });
});
