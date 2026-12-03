import { describe, expect, it } from 'vitest';
import { createBattle, type BattleState } from '../engine/combat';
import { ARENAS, type ArenaDef } from '../engine/data/arenas';
import { newGladiator } from '../engine/campaign';
import { areaCatch, catchNames } from './areaWarn';

const rows = Array.from({ length: 9 }, () => '..............');
ARENAS['area-room'] = { id: 'area-room', number: 0, name: 'area-room', width: 14, height: 9, colOffset: 0, rowOffset: 0,
  cells: rows.map((r) => [...r].map(() => 'floor' as const)), starts: { A: [], B: [], beast: [] }, lighting: 'Normal',
  description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

/** g1 (you, A) at (1,4); g2 foe (B) at (8,4); g3 ally (A) at (9,4); g4 foe (B) at (12,0), far from the others. */
function setup(): BattleState {
  return createBattle({ arenaId: 'area-room', seed: 2, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 4 } },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 8, y: 4 } },
    { sheet: brute(3), team: 'A', controller: 'ai', ai: 'brute', pos: { x: 9, y: 4 } },
    { sheet: brute(4), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 12, y: 0 } },
  ] });
}

describe('areaCatch (T-S4)', () => {
  it('a burst on the foe also catches the ally beside it, and splits foes from allies', () => {
    const st = setup();
    const r = areaCatch(st, st.combatants.g1, 'fireball', { x: 8, y: 4 });
    expect(r.harmful).toBe(true);
    expect(r.foes.map((c) => c.id)).toEqual(['g2']);
    expect(r.allies.map((c) => c.id)).toEqual(['g3']);
  });

  it('a burst that misses every ally catches only foes', () => {
    const st = setup();
    const r = areaCatch(st, st.combatants.g1, 'fireball', { x: 13, y: 0 });
    expect(r.foes.map((c) => c.id)).toEqual(['g4']);
    expect(r.allies).toEqual([]);
  });

  it('the caster counts as an ally when caught', () => {
    const st = setup();
    st.combatants.g1.pos = { x: 6, y: 4 };
    const r = areaCatch(st, st.combatants.g1, 'fireball', { x: 8, y: 4 });
    expect(r.allies.map((c) => c.id).sort()).toEqual(['g1', 'g3']);
    expect(catchNames(r.allies, st.combatants.g1)).toMatch(/you/);
  });

  it('an invisible foe is left out of the list (rule 11)', () => {
    const st = setup();
    st.combatants.g2.effects.push({ id: 'invisibility', name: 'Invisibility', source: 'g2', mods: [], rounds: 5, total: 5, flags: { invisible: true } });
    const r = areaCatch(st, st.combatants.g1, 'fireball', { x: 8, y: 4 });
    expect(r.foes).toEqual([]);
    expect(r.allies.map((c) => c.id)).toEqual(['g3']);
  });

  it('out of range or an unknown spell catches nobody', () => {
    const st = setup();
    expect(areaCatch(st, st.combatants.g1, 'nope', { x: 8, y: 4 })).toEqual({ foes: [], allies: [], harmful: false });
    const far = areaCatch(st, st.combatants.g1, 'sleep', { x: 100, y: 100 });
    expect(far.foes).toEqual([]);
    expect(far.reason).toMatch(/range/i);
  });
});
