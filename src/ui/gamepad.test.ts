import { describe, expect, it } from 'vitest';
import { padFire, padKeys } from './gamepad';

const btns = (...on: number[]) => Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) }));

describe('gamepad → keys', () => {
  it('maps the standard buttons', () => {
    expect([...padKeys(btns(0), [0, 0])]).toEqual(['A']);
    expect([...padKeys(btns(1, 12), [0, 0])].sort()).toEqual(['ArrowUp', 'Escape']);
    expect([...padKeys(btns(2), [])]).toEqual(['1']);
  });
  it('reads the left stick as arrows past the dead zone', () => {
    expect([...padKeys(btns(), [0.3, 0.2])]).toEqual([]);
    expect([...padKeys(btns(), [-0.9, 0.2])]).toEqual(['ArrowLeft']);
    expect([...padKeys(btns(), [0.1, 0.8])]).toEqual(['ArrowDown']);
  });
  it('fires a press once, and repeats only held arrows', () => {
    const held = new Map<string, number>();
    expect(padFire(new Set(['A']), held, 0)).toEqual(['A']);
    expect(padFire(new Set(['A']), held, 1000)).toEqual([]);
    const h2 = new Map<string, number>(); let n = 0;
    for (let t = 0; t <= 1000; t += 16.7) n += padFire(new Set(['ArrowRight']), h2, t).length;
    expect(n).toBeGreaterThanOrEqual(5); // 1 at once + repeats from 320 ms every 120 ms
    expect(n).toBeLessThanOrEqual(8);
    expect(padFire(new Set(), h2, 1100)).toEqual([]);
    expect(padFire(new Set(['ArrowRight']), h2, 1200)).toEqual(['ArrowRight']);
  });
});
