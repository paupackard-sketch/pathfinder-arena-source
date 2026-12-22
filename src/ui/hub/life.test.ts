import { describe, expect, it } from 'vitest';
import { GROUNDS, isFree, solidGrid, type Cell } from './groundsMap';
import { SWEEP_STEPS, STUCK_STEPS, TIMES, WALKERS, cells, initWalkers, routeCells, stepWalkers, timeOfDay, walkerAt, walkerCell, walkersFor, type WalkerDef } from './life';

const FAR: Cell = [0, 27];
const run = (defs: WalkerDef[], n: number, player: Cell = FAR, frozen?: string) => {
  let s = initWalkers(defs);
  for (let i = 0; i < n; i++) s = stepWalkers(defs, s, player, frozen);
  return s;
};

describe('life on the grounds (HUB_PLAN H4)', () => {
  it('moves the day on with every bout', () => {
    expect([0, 1, 2, 3, 4, 7].map(timeOfDay)).toEqual(['morning', 'afternoon', 'evening', 'night', 'morning', 'night']);
  });

  it('walks every route on free squares, along rows and columns', () => {
    const solid = solidGrid();
    for (const w of WALKERS) {
      for (let k = 1; k < w.route.length; k++) {
        const [a, b] = [w.route[k - 1], w.route[k]];
        expect(a[0] === b[0] || a[1] === b[1], `${w.id} leg ${k}`).toBe(true);
      }
      for (const [x, y] of cells(w)) expect(isFree(solid, x, y), `${w.id} at ${x},${y}`).toBe(true);
    }
  });

  it('brings the crowd in through the south gate and up to the arches of the stands', () => {
    for (const w of WALKERS.filter((d) => !d.loop)) {
      const cs = cells(w), [sx, sy] = cs[0], [ex, ey] = cs[cs.length - 1];
      expect(sy, w.id).toBe(GROUNDS.rows - 1);
      expect(sx >= 12 && sx <= 16, w.id).toBe(true);
      expect(ey, w.id).toBe(5); // the walk in front of the facade; the arch is just above
      expect(solidGrid()[4][ex], w.id).toBe(true);
    }
  });

  it('has sweepers out at night and no crowd; the crowd goes home in the evening', () => {
    const night = walkersFor('night');
    expect(night.length).toBeGreaterThan(0);
    expect(night.every((w) => w.loop && w.sweep)).toBe(true);
    const evening = walkersFor('evening').filter((w) => !w.loop);
    expect(evening.length).toBeGreaterThan(0);
    for (const w of evening) expect(cells(w)[0][1]).toBe(5); // they start at the arches
    for (const t of TIMES) expect(walkersFor(t).length).toBeGreaterThan(0);
  });

  it('closes a loop route without repeating its first square', () => {
    const cs = routeCells([[0, 0], [2, 0], [2, 1], [0, 1]], true);
    expect(cs).toEqual([[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]]);
  });

  it('sweeps at each turning point, then walks on', () => {
    const d = WALKERS.find((w) => w.id === 'sweeper1')!;
    const len = d.route[1][0] - d.route[0][0];
    let s = run([d], len);
    expect(walkerCell(d, s[0])).toEqual(d.route[1]);
    expect(s[0].sweeping).toBe(true);
    s = run([d], len + SWEEP_STEPS);
    expect(s[0].sweeping).toBe(false);
    s = run([d], len + SWEEP_STEPS + 1);
    expect(walkerCell(d, s[0])).toEqual([d.route[1][0], d.route[1][1] + 1]);
  });

  it('lets a spectator in after its delay, walks it to the arch, and takes it out of sight', () => {
    const d = WALKERS.find((w) => w.id === 'fan1')!, delay = d.delay ?? 0, len = cells(d).length;
    expect(run([d], delay)[0].hidden).toBe(true);
    const s = run([d], delay + 1);
    expect(s[0].hidden).toBe(false);
    expect(walkerCell(d, s[0])).toEqual(cells(d)[0]);
    expect(walkerAt([d], s, ...cells(d)[0])?.id).toBe('fan1');
    expect(walkerCell(d, run([d], delay + len)[0])).toEqual(cells(d)[len - 1]);
    const gone = run([d], delay + len + 1);
    expect(gone[0].hidden).toBe(true);
    expect(walkerAt([d], gone, ...cells(d)[len - 1])).toBeUndefined();
  });

  it('never walks into you, and stops while you talk to it', () => {
    const d = WALKERS.find((w) => w.id === 'sweeper2')!;
    const blockAt = cells(d)[1];
    expect(walkerCell(d, run([d], 5, blockAt)[0])).toEqual(cells(d)[0]);
    expect(walkerCell(d, run([d], 5, FAR, d.id)[0])).toEqual(cells(d)[0]);
  });

  it('walks through another walker that blocks it for too long', () => {
    const a: WalkerDef = { ...WALKERS[0], id: 'a', route: [[9, 16], [12, 16]], loop: false, sweep: false, delay: 0 };
    const b: WalkerDef = { ...WALKERS[0], id: 'b', route: [[10, 16], [10, 20]], loop: false, sweep: false, delay: 0 };
    // you stand in b's way, so b stays put on a's path
    expect(walkerCell(a, run([a, b], 1 + STUCK_STEPS, [10, 17])[0])).toEqual([9, 16]);
    expect(walkerCell(a, run([a, b], 2 + STUCK_STEPS, [10, 17])[0])).toEqual([10, 16]);
  });

  it('puts the pen bars over the pacing lion', () => {
    expect(GROUNDS.props.some((p) => p.s === 'ironFence' && (p as { over?: boolean }).over)).toBe(true);
  });
});
