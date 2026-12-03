import { describe, expect, it } from 'vitest';
import { act, createBattle, current, type BattleState } from './combat';
import { ARENAS, type ArenaDef, type Terrain } from './data/arenas';
import { newGladiator } from './campaign';
import { canUndoMove } from './undo';

function room(id: string, rows: string[]): string {
  const cells = rows.map((r) => [...r].map((ch): Terrain => (ch === '#' ? 'wall' : 'floor')));
  ARENAS[id] = { id, number: 0, name: id, width: rows[0].length, height: rows.length, colOffset: 0, rowOffset: 0, cells,
    starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
  return id;
}
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

/** A 10×5 room; whoever acts first stands at (1,2), the other at `foe`. */
function setup(foe: { x: number; y: number }): BattleState {
  const id = room('undo-room', ['..........', '..........', '..........', '..........', '..........']);
  const st = createBattle({ arenaId: id, seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 2 } },
    { sheet: brute(2), team: 'B', controller: 'human', ai: 'brute', pos: { x: 8, y: 2 } },
  ] });
  const me = current(st);
  const other = Object.values(st.combatants).find((c) => c.id !== me.id)!;
  me.pos = { x: 1, y: 2 };
  other.pos = foe;
  return st;
}

describe('Undo move (BATTLE_UI_TACTICS_PLAN step 2)', () => {
  it('a plain move far from any foe can be undone', () => {
    const st = setup({ x: 8, y: 2 });
    const a = { type: 'move' as const, path: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }] };
    const after = act(st, a);
    expect(current(after).pos).toEqual({ x: 3, y: 2 });
    expect(canUndoMove(st, after, a)).toEqual({ ok: true });
  });

  it('a 5-foot step can be undone', () => {
    const st = setup({ x: 8, y: 2 });
    const a = { type: 'step' as const, to: { x: 1, y: 1 } };
    expect(canUndoMove(st, act(st, a), a).ok).toBe(true);
  });

  it('moving out of a threatened square provokes: the attack of opportunity was rolled, so the move stands', () => {
    const st = setup({ x: 0, y: 2 });
    const a = { type: 'move' as const, path: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }] };
    const after = act(st, a);
    const r = canUndoMove(st, after, a);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/rolled|happened|changed/);
  });

  it('only moves can be undone', () => {
    const st = setup({ x: 2, y: 2 });
    const me = current(st);
    const foe = Object.values(st.combatants).find((c) => c.id !== me.id)!;
    const a = { type: 'attack' as const, target: foe.id, weapon: me.wielded };
    expect(canUndoMove(st, act(st, a), a)).toMatchObject({ ok: false, reason: 'Only a move can be undone.' });
  });

  it('a move that changed anyone else (here: a foe’s HP) stands', () => {
    const st = setup({ x: 8, y: 2 });
    const a = { type: 'move' as const, path: [{ x: 1, y: 2 }, { x: 2, y: 2 }] };
    const after = act(st, a);
    const foe = Object.values(after.combatants).find((c) => c.id !== current(after).id)!;
    foe.hp -= 1;
    expect(canUndoMove(st, after, a).ok).toBe(false);
  });
});
