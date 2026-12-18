import { describe, expect, it } from 'vitest';
import { act, createBattle, runSpeed, runSquares, targetAC, type BattleState } from './combat';
import { actionMenu } from './preview';
import { ARENAS, type ArenaDef } from './data/arenas';
import { newGladiator } from './campaign';

// M2 / M3 (playtest 2026-12-17): double move and Run (Core p.188).
const ARENA = 'run-lane';
ARENAS[ARENA] = {
  id: ARENA, number: 0, name: ARENA, width: 30, height: 7, colOffset: 0, rowOffset: 0,
  cells: Array.from({ length: 7 }, () => Array.from({ length: 30 }, () => 'floor' as const)),
  starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false,
} as ArenaDef;

function setup(armor?: string): BattleState {
  const a = newGladiator({ name: 'Runner', styleId: 'brute', raceId: 'human', seed: 1 });
  a.armor = armor ? { id: armor } : undefined;
  const st = createBattle({ arenaId: ARENA, seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'brute', pos: { x: 0, y: 3 } },
    { sheet: newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 }), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 29, y: 0 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  st.combatants.g1.sb.speed = 30;
  return st;
}
const row = (x0: number, x1: number) => Array.from({ length: x1 - x0 + 1 }, (_, i) => ({ x: x0 + i, y: 3 }));

describe('double move', () => {
  it('moves up to twice your speed in one go and uses the whole turn', () => {
    const st = act(setup(), { type: 'doubleMove', path: row(0, 12) });
    expect(st.combatants.g1.pos).toEqual({ x: 12, y: 3 });
    expect(st.turn.move || st.turn.standard).toBe(false);
  });
  it('no farther than twice your speed', () => {
    expect(() => act(setup(), { type: 'doubleMove', path: row(0, 13) })).toThrow(/costs 65 ft/);
  });
  it('is on the menu only with both actions left', () => {
    const st = setup();
    expect(actionMenu(st).find((e) => e.id === 'doubleMove')?.available).toBe(true);
    st.turn.standard = false;
    expect(actionMenu(st).find((e) => e.id === 'doubleMove')?.available).toBe(false);
  });
});

describe('run', () => {
  it('×4 speed in a straight line, ×3 in heavy armour', () => {
    const st = setup();
    expect(runSpeed(st.combatants.g1)).toBe(120);
    const after = act(st, { type: 'run', to: { x: 24, y: 3 } });
    expect(after.combatants.g1.pos).toEqual({ x: 24, y: 3 });
    const heavy = setup('full_plate');
    expect(runSpeed(heavy.combatants.g1)).toBe(90);
  });
  it('loses Dex to AC until the next turn', () => {
    const st = act(setup(), { type: 'run', to: { x: 10, y: 3 } });
    expect(targetAC(st, null, st.combatants.g1, null).deniedDex).toBe(true);
  });
  it('not after a 5-foot step, and not across difficult terrain', () => {
    const st = act(setup(), { type: 'step', to: { x: 1, y: 3 } });
    expect(() => act(st, { type: 'run', to: { x: 10, y: 3 } })).toThrow();
    const mud = setup();
    ARENAS[ARENA].cells[3][5] = 'difficult' as never;
    try {
      expect(() => act(mud, { type: 'run', to: { x: 10, y: 3 } })).toThrow(/difficult/);
      expect(runSquares(mud, mud.combatants.g1).has('10,3')).toBe(false);
    } finally { ARENAS[ARENA].cells[3][5] = 'floor'; }
  });
});

describe('the AI runs to a far foe (M3)', () => {
  it('a brute 145 ft away runs instead of walking, and stops outside the foe\'s reach', async () => {
    const { nextAiAction } = await import('./ai');
    let st = setup();
    const me = st.combatants.g1;
    me.controller = 'ai'; me.ai = 'brute';
    st.combatants.g2.pos = { x: 29, y: 3 };
    let a = nextAiAction(st);
    while (a.type === 'toggle') { st = act(st, a); a = nextAiAction(st); }
    expect(a.type).toBe('run');
    const after = act(st, a);
    expect(after.combatants.g1.pos.x).toBeGreaterThan(12); // farther than a double move
    expect(after.combatants.g1.pos.x).toBeLessThan(28); // not next to the foe
  });
  it('close foes: no running', async () => {
    const { nextAiAction } = await import('./ai');
    const st = setup();
    st.combatants.g1.controller = 'ai'; st.combatants.g1.ai = 'brute';
    st.combatants.g2.pos = { x: 10, y: 3 };
    let s2 = st, a = nextAiAction(s2);
    while (a.type === 'toggle') { s2 = act(s2, a); a = nextAiAction(s2); }
    expect(a.type).not.toBe('run');
  });
});
