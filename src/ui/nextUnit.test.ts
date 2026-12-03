import { describe, expect, it } from 'vitest';
import { createBattle, current, type BattleState } from '../engine/combat';
import { ARENAS, type ArenaDef } from '../engine/data/arenas';
import { newGladiator } from '../engine/campaign';
import { nextUnit, sideTag, steppable } from './nextUnit';

const rows = ['........', '........', '........'];
ARENAS['next-room'] = { id: 'next-room', number: 0, name: 'next-room', width: 8, height: 3, colOffset: 0, rowOffset: 0,
  cells: rows.map((r) => [...r].map(() => 'floor' as const)), starts: { A: [], B: [], beast: [] }, lighting: 'Normal',
  description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

function three(): BattleState {
  return createBattle({ arenaId: 'next-room', seed: 4, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 0, y: 0 } },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 4, y: 0 } },
    { sheet: brute(3), team: 'A', controller: 'ai', ai: 'brute', pos: { x: 0, y: 2 } },
  ] });
}

describe('nextUnit (T-S3)', () => {
  it('steps through every figure in turn order and wraps round', () => {
    const st = three();
    const seen: string[] = [];
    let id: string | undefined = current(st).id;
    for (let i = 0; i < 3; i++) { id = nextUnit(st, id); seen.push(id!); }
    expect(new Set(seen).size).toBe(3);
    expect(seen[2]).toBe(current(st).id);
    expect(nextUnit(st)).toBe(st.order[(st.order.indexOf(current(st).id) + 1) % 3]);
  });

  it('skips a fallen figure and an invisible foe', () => {
    const st = three();
    const me = st.combatants.g1;
    st.combatants.g2.hp = -5;
    expect(steppable(st, st.combatants.g2)).toBe(false);
    st.combatants.g2.hp = 10;
    st.combatants.g2.effects.push({ id: 'invisibility', name: 'Invisibility', source: 'g2', mods: [], rounds: 5, total: 5, flags: { invisible: true } });
    expect(steppable(st, st.combatants.g2)).toBe(false);
    for (let i = 0, id: string | undefined = me.id; i < 4; i++) { id = nextUnit(st, id); expect(id).not.toBe('g2'); }
  });

  it('with nobody else to step to it comes back to the same figure', () => {
    const st = three();
    st.combatants.g2.hp = -5; st.combatants.g3.hp = -5;
    expect(nextUnit(st, 'g1')).toBe('g1');
  });
});

describe('sideTag (T-S3)', () => {
  it('You, Ally and Foe from the viewer\'s side', () => {
    const st = three();
    const me = st.combatants.g1;
    expect(sideTag(me, me)).toBe('You');
    expect(sideTag(st.combatants.g3, me)).toBe('Ally');
    expect(sideTag(st.combatants.g2, me)).toBe('Foe');
    expect(sideTag({ ...st.combatants.g2, team: 'beast' }, { ...me, team: 'beast' })).toBe('Foe');
  });
});
