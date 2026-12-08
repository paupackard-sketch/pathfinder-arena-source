import { describe, expect, it } from 'vitest';
import { ARENAS, parseSquare, squareLabel } from './data/arenas';

describe('arena 3: Wide enough for you?', () => {
  const a = ARENAS.wide_enough;
  it('loads with the forum numbering and walled edges', () => {
    expect(a.number).toBe(3);
    expect(a.approximate).toBe(true);
    expect(a.cells.length).toBe(a.height);
    expect(a.cells.every((r) => r.length === a.width)).toBe(true);
    expect(a.cells[0].every((c) => c === 'wall') && a.cells[a.height - 1].every((c) => c === 'wall')).toBe(true);
    expect(squareLabel(a, { x: 1, y: 3 })).toBe('C3');
    expect(parseSquare(a, 'T9')).toEqual({ x: 18, y: 9 });
  });
  it('has legal start squares on both sides', () => {
    for (const side of ['A', 'B'] as const) {
      expect(a.starts[side].length).toBeGreaterThanOrEqual(4);
      for (const p of a.starts[side]) expect(a.cells[p.y][p.x]).toBe('floor');
    }
    expect(a.starts.A[0].x).toBeLessThan(a.width / 2);
    expect(a.starts.B[0].x).toBeGreaterThan(a.width / 2);
  });
});
