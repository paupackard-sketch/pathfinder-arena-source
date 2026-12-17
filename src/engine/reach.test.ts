import { describe, expect, it } from 'vitest';
import { inReach } from './grid';

// Reach rules (PLAYTEST_2026-12-17 §2; Core p.194, Table 8-4; forum: 10-ft reach threatens the 2nd diagonal).
describe('reach', () => {
  const M = 'medium' as const, L = 'large' as const;
  it('Medium, normal weapon: adjacent only', () => {
    expect(inReach({ x: 0, y: 0 }, M, { x: 1, y: 1 }, M, 5, false)).toBe(true);
    expect(inReach({ x: 0, y: 0 }, M, { x: 2, y: 0 }, M, 5, false)).toBe(false);
  });
  it('Medium, reach weapon: 10 ft and the 2nd diagonal, never adjacent', () => {
    expect(inReach({ x: 0, y: 0 }, M, { x: 1, y: 0 }, M, 10, true)).toBe(false);
    expect(inReach({ x: 0, y: 0 }, M, { x: 2, y: 0 }, M, 10, true)).toBe(true);
    expect(inReach({ x: 0, y: 0 }, M, { x: 2, y: 2 }, M, 10, true)).toBe(true);
    expect(inReach({ x: 0, y: 0 }, M, { x: 3, y: 0 }, M, 10, true)).toBe(false);
  });
  it('Large (tall), natural reach 10: adjacent and 10 ft', () => {
    expect(inReach({ x: 0, y: 0 }, L, { x: 2, y: 0 }, M, 10, false)).toBe(true); // adjacent to the 2x2 space
    expect(inReach({ x: 0, y: 0 }, L, { x: 3, y: 0 }, M, 10, false)).toBe(true); // 10 ft
    expect(inReach({ x: 0, y: 0 }, L, { x: 4, y: 0 }, M, 10, false)).toBe(false); // 15 ft
  });
  it('Large with a reach weapon: 15–20 ft only, not at its natural reach (10 ft) or less', () => {
    expect(inReach({ x: 0, y: 0 }, L, { x: 2, y: 0 }, M, 20, true)).toBe(false); // adjacent
    expect(inReach({ x: 0, y: 0 }, L, { x: 3, y: 0 }, M, 20, true)).toBe(false); // 10 ft
    expect(inReach({ x: 0, y: 0 }, L, { x: 4, y: 0 }, M, 20, true)).toBe(true); // 15 ft
    expect(inReach({ x: 0, y: 0 }, L, { x: 5, y: 0 }, M, 20, true)).toBe(true); // 20 ft
    expect(inReach({ x: 0, y: 0 }, L, { x: 6, y: 0 }, M, 20, true)).toBe(false); // 25 ft
  });
});
