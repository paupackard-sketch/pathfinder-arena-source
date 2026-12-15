import { describe, expect, it } from 'vitest';
import { act, chargePlan, chargeDrawProblem, createBattle, drawCost, type Action, type BattleState } from './combat';
import { actionMenu } from './preview';
import { ARENAS, type ArenaDef } from './data/arenas';
import { newGladiator } from './campaign';

// Action economy: drop / draw / pick up / charge / 5-foot step (PF1 Core).

const ARENA = 'econ-lane';
ARENAS[ARENA] = {
  id: ARENA, number: 0, name: ARENA, width: 24, height: 5, colOffset: 0, rowOffset: 0,
  cells: Array.from({ length: 5 }, () => Array.from({ length: 24 }, () => 'floor' as const)),
  starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false,
} as ArenaDef;

const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

interface Opts { weapons: string[]; bab?: number; foeX?: number; foeY?: number }
/** g1 (A) at (0,2) with the given weapons (w0 in hand), g2 (B) in the same row; it is g1's fresh turn. Speed 30 ft. */
function setup(o: Opts): BattleState {
  const a = brute(1);
  a.weapons = o.weapons.map((id) => ({ id }));
  const st = createBattle({ arenaId: ARENA, seed: 7, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'brute', pos: { x: 0, y: 2 } },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: o.foeX ?? 20, y: o.foeY ?? 2 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  const c = st.combatants.g1;
  c.sb.speed = 30;
  c.sb.bab = o.bab ?? 1;
  c.wielded = 'w0';
  st.combatants.g2.hp = st.combatants.g2.sb.hpMax = 500; // survives any charge hit
  return st;
}
const run = (st: BattleState, ...as: Action[]) => as.reduce((s, a) => act(s, a), st);
const line = (x0: number, x1: number, y = 2) => {
  const p = [];
  for (let x = x0; x <= x1; x++) p.push({ x, y });
  return p;
};
const logText = (st: BattleState, from = 0) => st.log.slice(from).map((l) => `${l.text} ${(l.mech ?? []).join(' ')}`).join('\n');

describe('drop a held weapon (free action)', () => {
  it('is free, provokes nothing even when threatened, and leaves the weapon in the square', () => {
    const st0 = setup({ weapons: ['light_crossbow', 'longsword'], foeX: 1 }); // foe adjacent: g1 is threatened
    const n = st0.log.length;
    const st = act(st0, { type: 'drop', weapon: 'w0' });
    expect(st.turn.standard).toBe(true);
    expect(st.turn.move).toBe(true);
    expect(st.combatants.g2.aooLeft).toBe(st0.combatants.g2.aooLeft);
    expect(st.log.length - n).toBe(1);
    expect(logText(st, n)).not.toMatch(/attack of opportunity.*(roll|d20|hit)/i);
    expect(st.combatants.g1.sheet!.weapons[0].dropped).toEqual({ x: 0, y: 2 });
    expect(st.turn.free?.some((f) => /Drop/.test(f))).toBe(true);
    expect(st.combatants.g1.hp).toBe(st0.combatants.g1.hp);
  });

  it('can be picked up again with a move action', () => {
    const st = run(setup({ weapons: ['light_crossbow', 'longsword'] }), { type: 'drop', weapon: 'w0' }, { type: 'pickUp', kind: 'weapon', index: 0 });
    expect(st.turn.move).toBe(false);
    expect(st.turn.standard).toBe(true);
    expect(st.combatants.g1.sheet!.weapons[0].dropped).toBeUndefined();
    expect(st.combatants.g1.wielded).toBe('w0');
  });

  it('throws for something not in hand, or dropped twice', () => {
    const st = setup({ weapons: ['light_crossbow', 'longsword'] });
    expect(() => act(st, { type: 'drop', weapon: 'w1' })).toThrow();
    const dropped = act(st, { type: 'drop', weapon: 'w0' });
    expect(() => act(dropped, { type: 'drop', weapon: 'w0' })).toThrow();
  });
});

// BUG (combat.ts:411 refreshStats, called from the 'drop' handler): after dropping the only wielded weapon the engine
// silently wields weapons[0] (here the longsword) for free, instead of leaving the hands empty.
it('after a drop nothing is wielded (c.wielded is empty)', () => {
  const st = act(setup({ weapons: ['light_crossbow', 'longsword'] }), { type: 'drop', weapon: 'w0' });
  expect(st.combatants.g1.wielded).toBe('');
});

describe('drawing a weapon', () => {
  it('BAB 0: costs the move action', () => {
    const st0 = setup({ weapons: ['light_crossbow', 'longsword'], bab: 0 });
    const c = st0.combatants.g1;
    expect(drawCost(c, st0.turn)).toBe('move');
    const st = act(st0, { type: 'draw', weapon: 'w1' });
    expect(st.turn.move).toBe(false);
    expect(st.turn.standard).toBe(true);
    expect(st.combatants.g1.wielded).toBe('w1');
  });

  it('BAB 0 after moving: still costs a move action (here the standard action)', () => {
    const st0 = run(setup({ weapons: ['light_crossbow', 'longsword'], bab: 0 }), { type: 'move', path: line(0, 1) });
    expect(drawCost(st0.combatants.g1, st0.turn)).toBe('move');
    const st = act(st0, { type: 'draw', weapon: 'w1' });
    expect(st.turn.standard).toBe(false);
  });

  it('BAB 1 before moving: moveThenWalk, and a regular move is still allowed once', () => {
    const st0 = setup({ weapons: ['light_crossbow', 'longsword'] });
    expect(drawCost(st0.combatants.g1, st0.turn)).toBe('moveThenWalk');
    const st1 = act(st0, { type: 'draw', weapon: 'w1' });
    expect(st1.turn.move).toBe(false);
    expect(st1.turn.standard).toBe(true);
    expect(st1.turn.moveAfterDraw).toBe(true);
    const st2 = act(st1, { type: 'move', path: line(0, 3) });
    expect(st2.turn.standard).toBe(true); // the walk cost no standard action
    expect(st2.combatants.g1.pos).toEqual({ x: 3, y: 2 });
    expect(st2.turn.moveAfterDraw).toBe(false);
    // the walk was already used: a second move now needs the standard action
    const st3 = act(st2, { type: 'move', path: line(3, 4) });
    expect(st3.turn.standard).toBe(false);
  });

  it('BAB 1: a second draw in the same turn costs a normal move (the standard action)', () => {
    const st1 = act(setup({ weapons: ['light_crossbow', 'longsword'] }), { type: 'draw', weapon: 'w1' });
    expect(drawCost(st1.combatants.g1, st1.turn)).toBe('move');
    const st2 = act(st1, { type: 'draw', weapon: 'w0' });
    expect(st2.turn.standard).toBe(false);
    expect(st2.combatants.g1.wielded).toBe('w0');
  });

  it('BAB 1 after a regular move: withMove, free, only once', () => {
    const st1 = run(setup({ weapons: ['light_crossbow', 'longsword'] }), { type: 'move', path: line(0, 2) });
    expect(drawCost(st1.combatants.g1, st1.turn)).toBe('withMove');
    const st2 = act(st1, { type: 'draw', weapon: 'w1' });
    expect(st2.turn.standard).toBe(true);
    expect(st2.turn.move).toBe(false);
    expect(st2.turn.free?.some((f) => /Draw/.test(f))).toBe(true);
    expect(drawCost(st2.combatants.g1, st2.turn)).toBe('move');
    const st3 = act(st2, { type: 'draw', weapon: 'w0' });
    expect(st3.turn.standard).toBe(false);
  });
});

describe('charge and 5-foot step', () => {
  it("can't charge after a 5-foot step", () => {
    const st = act(setup({ weapons: ['longsword'], foeX: 10 }), { type: 'step', to: { x: 1, y: 2 } });
    expect(() => act(st, { type: 'charge', target: 'g2', weapon: 'w0' })).toThrow(/5-foot step/);
  });

  it("can't take a 5-foot step after charging", () => {
    const st = act(setup({ weapons: ['longsword'], foeX: 10 }), { type: 'charge', target: 'g2', weapon: 'w0' });
    expect(st.turn.charged).toBe(true);
    expect(st.over).toBeFalsy();
    expect(() => act(st, { type: 'step', to: { x: st.combatants.g1.pos.x, y: 3 } })).toThrow();
  });

  it('minimum 10 ft and maximum 2x speed', () => {
    const plan = (foeX: number) => { const st = setup({ weapons: ['longsword'], foeX }); return chargePlan(st, st.combatants.g1, st.combatants.g2, st.combatants.g1.sb.weapons[0]); };
    const near = plan(2); // lands on x=1: 5 ft
    expect(near.ok).toBe(false);
    expect(near.reason).toMatch(/Too close/);
    expect(plan(3).ok).toBe(true); // 10 ft
    expect(plan(3).dist).toBe(10);
    expect(plan(13).ok).toBe(true); // 60 ft
    expect(plan(13).dist).toBe(60);
    const far = plan(14); // 65 ft
    expect(far.ok).toBe(false);
    expect(far.reason).toMatch(/Too far/);
    expect(() => act(setup({ weapons: ['longsword'], foeX: 14 }), { type: 'charge', target: 'g2', weapon: 'w0' })).toThrow(/Too far/);
  });
});

describe('charging while drawing', () => {
  it('BAB 1, distance <= speed: the weapon is drawn on the way', () => {
    const st0 = setup({ weapons: ['light_crossbow', 'longsword'], foeX: 7 }); // 30 ft
    const n = st0.log.length;
    const st = act(st0, { type: 'charge', target: 'g2', weapon: 'w1' });
    expect(st.combatants.g1.wielded).toBe('w1');
    expect(st.combatants.g1.pos).toEqual({ x: 6, y: 2 });
    expect(logText(st, n)).toMatch(/draw/i);
    expect(st.combatants.g1.wielded).toBe('w1');
    expect(st.turn.charged).toBe(true);
  });

  it('distance > speed: throws, naming the speed', () => {
    const st = setup({ weapons: ['light_crossbow', 'longsword'], foeX: 8 }); // 35 ft
    expect(() => act(st, { type: 'charge', target: 'g2', weapon: 'w1' })).toThrow(/speed/i);
    expect(chargeDrawProblem(st.combatants.g1, 35, false)).toMatch(/speed/);
  });

  it('BAB 0: throws, naming the base attack bonus', () => {
    const st = setup({ weapons: ['light_crossbow', 'longsword'], foeX: 5, bab: 0 });
    expect(() => act(st, { type: 'charge', target: 'g2', weapon: 'w1' })).toThrow(/base attack bonus/i);
  });

  it('player scenario: fighter drops the crossbow (free), then charges drawing the melee weapon (charge within speed)', () => {
    // after the drop the stats are rebuilt, so the fighter's real speed applies (20 ft in medium armour): 10, 15, 20 ft charges
    for (const foeX of [3, 4, 5]) {
      const st0 = setup({ weapons: ['light_crossbow', 'longsword'], foeX });
      const st = run(st0, { type: 'drop', weapon: 'w0' }, { type: 'charge', target: 'g2', weapon: 'w1' });
      expect(st.combatants.g1.sheet!.weapons[0].dropped).toEqual({ x: 0, y: 2 });
      expect(st.combatants.g1.wielded).toBe('w1');
      expect(st.combatants.g1.pos).toEqual({ x: foeX - 1, y: 2 });
      expect(st.turn.charged).toBe(true);
    }
  });
  it('player scenario: the same charge-and-draw is refused when it is longer than the real speed', () => {
    const st0 = setup({ weapons: ['light_crossbow', 'longsword'], foeX: 8 });
    const st = run(st0, { type: 'drop', weapon: 'w0' });
    expect(() => act(st, { type: 'charge', target: 'g2', weapon: 'w1' })).toThrow(/speed/);
  });
});

describe('restricted charge (staggered / disabled)', () => {
  const limited = (foeX: number, weapons = ['longsword', 'light_crossbow']) => {
    const st = setup({ weapons, foeX });
    st.turn.limited = true;
    return st;
  };

  it('can charge up to its speed with its one action', () => {
    const st = act(limited(7), { type: 'charge', target: 'g2', weapon: 'w0' }); // 30 ft = speed
    expect(st.turn.standard).toBe(false);
    expect(st.turn.move).toBe(false);
    expect(st.combatants.g1.pos).toEqual({ x: 6, y: 2 });
  });

  it('cannot charge farther than its speed (not 2x)', () => {
    expect(() => act(limited(8), { type: 'charge', target: 'g2', weapon: 'w0' })).toThrow();
  });

  it('cannot draw during the restricted charge', () => {
    expect(() => act(limited(5, ['light_crossbow', 'longsword']), { type: 'charge', target: 'g2', weapon: 'w1' })).toThrow(/restricted/i);
    expect(chargeDrawProblem(limited(5).combatants.g1, 20, true)).toMatch(/restricted/i);
  });
});

describe('action menu', () => {
  const entry = (st: BattleState, id: string) => actionMenu(st).find((e) => e.id === id);

  it('holding a crossbow: free drop entry, and a charge entry that draws the melee weapon', () => {
    const st = setup({ weapons: ['light_crossbow', 'longsword'], foeX: 7 });
    const drop = entry(st, 'drop:w0');
    expect(drop?.cost).toBe('free');
    expect(drop?.available).toBe(true);
    const ch = entry(st, 'charge:w1');
    expect(ch).toBeDefined();
    expect(ch!.label).toContain('(draw while charging)');
    expect(ch!.available).toBe(true);
    expect(ch!.targets![0].ok).toBe(true);
  });

  it('the draw-while-charging entry marks a too-long charge or BAB 0 as not ok', () => {
    const far = entry(setup({ weapons: ['light_crossbow', 'longsword'], foeX: 8 }), 'charge:w1');
    expect(far!.targets![0].ok).toBe(false);
    expect(far!.targets![0].reason).toMatch(/speed/);
    const zero = entry(setup({ weapons: ['light_crossbow', 'longsword'], foeX: 5, bab: 0 }), 'charge:w1');
    expect(zero!.targets![0].ok).toBe(false);
    expect(zero!.targets![0].reason).toMatch(/base attack bonus/i);
  });

  it('after a 5-foot step the charge entry is present but unavailable', () => {
    const st = act(setup({ weapons: ['longsword', 'light_crossbow'], foeX: 10 }), { type: 'step', to: { x: 1, y: 2 } });
    const ch = entry(st, 'charge:w0');
    expect(ch).toBeDefined();
    expect(ch!.available).toBe(false);
    expect(ch!.reason).toMatch(/5-foot step/);
  });

  it("draw entry says '(free with your move)' after moving with BAB +1, and not before or with BAB 0", () => {
    const base = setup({ weapons: ['longsword', 'light_crossbow'], foeX: 20 });
    expect(entry(base, 'draw:w1')!.label).not.toContain('(free with your move)');
    const moved = act(base, { type: 'move', path: line(0, 2) });
    const d = entry(moved, 'draw:w1')!;
    expect(d.label).toContain('(free with your move)');
    expect(d.cost).toBe('free');
    const zero = act(setup({ weapons: ['longsword', 'light_crossbow'], foeX: 20, bab: 0 }), { type: 'move', path: line(0, 2) });
    expect(entry(zero, 'draw:w1')!.label).not.toContain('(free with your move)');
    expect(entry(zero, 'draw:w1')!.cost).toBe('move');
  });
});

describe('charge preview carries the path for the map (D8 phase 2)', () => {
  it('an allowed charge target has a straight path ending on the attack square', () => {
    const st = setup({ weapons: ['longsword'], foeX: 5 });
    const e = actionMenu(st).find((x) => x.id === 'charge:w0')!;
    const t = e.targets!.find((x) => x.targetId === 'g2')!;
    expect(t.ok).toBe(true);
    expect(t.dest).toEqual({ x: 4, y: 2 });
    expect(t.path![t.path!.length - 1]).toEqual(t.dest);
    expect(t.path!.every((p) => p.y === 2)).toBe(true);
  });
  it('a target that cannot be charged keeps its reason and has no path', () => {
    const st = setup({ weapons: ['longsword'], foeX: 1 });
    const t = actionMenu(st).find((x) => x.id === 'charge:w0')!.targets!.find((x) => x.targetId === 'g2')!;
    expect(t.ok).toBe(false);
    expect(t.reason).toBeTruthy();
    expect(t.path).toBeUndefined();
  });
});
