import { describe, expect, it } from 'vitest';
import { createBattle, current, type BattleState } from './combat';
import { cloudCovers, nextAiAction } from './ai';
import { coach, stalemateAdvice } from './coach';
import { newGladiator } from './campaign';
import { generateGladiator } from './generator';
import type { Zone } from './zones';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
const fogAround = (cx: number, cy: number, r: number, spell = 'obscuring_mist'): Zone => {
  const squares: string[] = [];
  for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) squares.push(`${x},${y}`);
  return { id: 'z1', spell, name: 'Obscuring Mist', kind: 'fog', casterId: 'g1', squares, rounds: 8, dc: 11, cl: 5, spellLevel: 1 };
};
function duel(): BattleState {
  const a = generateGladiator({ level: 5, styleId: 'tide_oracle', raceId: 'human', seed: 4, name: 'Nerith' });
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 }), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 9, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}

describe('fog spells are not stacked (defect 5a)', () => {
  it('cloudCovers: standing in the same kind of fog counts; no fog does not', () => {
    const st = duel();
    const me = st.combatants.g1;
    expect(cloudCovers(st, me, 'obscuring_mist')).toBe(false);
    st.zones = [fogAround(3, 3, 2)];
    expect(cloudCovers(st, me, 'obscuring_mist')).toBe(true);
    expect(cloudCovers(st, me, 'fireball')).toBe(false);
  });
  it('cloudCovers: a target area mostly inside a cloud is covered, a mostly empty one is not', () => {
    const st = duel();
    st.zones = [fogAround(3, 3, 2)];
    const me = st.combatants.g1;
    expect(cloudCovers(st, me, 'obscuring_mist', ['2,2', '3,3', '4,4', '9,9'])).toBe(true);
    expect(cloudCovers(st, me, 'obscuring_mist', ['9,9', '9,8', '9,7', '3,3'])).toBe(false);
  });
  it('the AI inside its own mist never casts Obscuring Mist again', () => {
    const st = duel();
    st.zones = [fogAround(3, 3, 2)];
    for (let i = 0; i < 3; i++) {
      const a = nextAiAction(st);
      expect(a.type === 'cast' && a.spell === 'obscuring_mist').toBe(false);
    }
  });
});

describe('coach with nobody to attack (defect 5b)', () => {
  it('in fog: suggests stepping out of the mist, in plain words', () => {
    const st = duel();
    st.zones = [fogAround(3, 3, 1)];
    const adv = stalemateAdvice(st, current(st))!;
    expect(adv.action.type).toBe('move');
    expect(adv.say).toMatch(/step out of the mist/);
    if (adv.action.type === 'move') {
      const end = adv.action.path[adv.action.path.length - 1];
      expect(st.zones[0].squares).not.toContain(`${end.x},${end.y}`);
    }
  });
  it('out of fog with the move action left: walks toward the foe', () => {
    const st = duel();
    const adv = stalemateAdvice(st, current(st))!;
    expect(adv.action.type).toBe('move');
    expect(adv.say).toMatch(/last seen/);
  });
  it('move used: total defense; nothing left: null', () => {
    const st = duel();
    st.turn.move = false;
    expect(stalemateAdvice(st, current(st))!.action.type).toBe('totalDefense');
    st.turn.standard = false;
    expect(stalemateAdvice(st, current(st))).toBeNull();
  });
  it('coach() never answers "End your turn" while a useful action is left and a foe is alive', () => {
    const st = duel();
    st.zones = [fogAround(3, 3, 1)];
    const adv = coach(structuredClone(st))!;
    expect(adv.action.type).not.toBe('endTurn');
  });
});
