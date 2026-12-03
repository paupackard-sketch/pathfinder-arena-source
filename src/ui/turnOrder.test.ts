import { describe, expect, it } from 'vitest';
import { createBattle, current, type BattleState, type LogEntry } from '../engine/combat';
import { ARENAS, type ArenaDef, type Terrain } from '../engine/data/arenas';
import { newGladiator } from '../engine/campaign';
import { captionFor, endingSoon, turnNumbers } from './turnOrder';

function room(id: string, rows: string[]): string {
  const cells = rows.map((r) => [...r].map((ch): Terrain => (ch === '#' ? 'wall' : 'floor')));
  ARENAS[id] = { id, number: 0, name: id, width: rows[0].length, height: rows.length, colOffset: 0, rowOffset: 0, cells,
    starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
  return id;
}
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

function setup(): BattleState {
  const id = room('turn-order-room', ['..........', '..........', '..........', '..........', '..........']);
  return createBattle({ arenaId: id, seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 1 } },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 8, y: 1 } },
    { sheet: brute(3), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 8, y: 3 } },
  ] });
}

const effect = (id: string, rounds: number) => ({ id, name: id.toUpperCase(), source: 'x', mods: [], rounds, total: rounds });

describe('turn numbers (step 3)', () => {
  it('the actor is 1 and the numbers follow the order', () => {
    const st = setup();
    const nums = turnNumbers(st);
    expect(nums[current(st).id]).toBe(1);
    expect(Object.values(nums).sort()).toEqual([1, 2, 3]);
    expect(nums[st.order[(st.turnIdx + 1) % 3]]).toBe(2);
  });

  it('wraps around the end of the order', () => {
    const st = setup();
    st.turnIdx = 2;
    st.turn.actorId = st.order[2];
    const nums = turnNumbers(st);
    expect(nums[st.order[2]]).toBe(1);
    expect(nums[st.order[0]]).toBe(2);
    expect(nums[st.order[1]]).toBe(3);
  });

  it('a fallen fighter gets no number', () => {
    const st = setup();
    const other = st.combatants[st.order[(st.turnIdx + 1) % 3]];
    other.hp = -20;
    const nums = turnNumbers(st);
    expect(nums[other.id]).toBeUndefined();
    expect(Object.keys(nums)).toHaveLength(2);
  });
});

describe('endingSoon (step 3)', () => {
  it('one line for rounds 1, none for rounds 2', () => {
    const st = setup();
    const c = current(st);
    c.effects.push(effect('bless', 1), effect('shield', 2), effect('x_immune', 1));
    const lines = endingSoon(st);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toBe(`BLESS ends on ${c.sb.name} after their turn`);
  });

  it('says nothing about an invisible foe', () => {
    const st = setup();
    const foe = Object.values(st.combatants).find((c) => c.controller === 'ai')!;
    foe.effects.push({ ...effect('invisibility', 1), flags: { invisible: true } });
    expect(endingSoon(st)).toHaveLength(0);
  });
});

describe('captionFor (step 3)', () => {
  const narr = (...mech: string[]): LogEntry => ({ id: 1, round: 1, actor: 'g1', kind: 'narration', text: 't', mech });
  it('reads the action name from the real mech formats', () => {
    expect(captionFor(narr('Attack (Masterwork Rapier): d20+8 → (14)+8 = 22 vs AC 20 ✔'))).toBe('Attack');
    expect(captionFor(narr('Charge attack (Rapier): d20+7 → (5)+7 = 12 vs AC 18 ✘'))).toBe('Charge attack');
    expect(captionFor(narr('Full attack (1 attack)'))).toBe('Full attack');
    expect(captionFor(narr('Move: G1 → D0 (15 ft)'))).toBe('Move');
    expect(captionFor(narr('Charge: C0 → F0 (15 ft, straight line). +2 attack'))).toBe('Charge');
    expect(captionFor(narr('Spell combat (full-round): cast a spell'))).toBe('Spell combat');
    expect(captionFor(narr('Bomb (ranged touch): d20+6 → (14)+6 = 20'))).toBe('Bomb');
    expect(captionFor(narr('Draw Quarterstaff (move action).'))).toBe('Draw Quarterstaff');
  });
  it('shortens a long name to two words', () => {
    expect(captionFor(narr('5-foot step to B-1 (no AoO)'))).toBe('5-foot step');
  });
  it('gives nothing without mech, for details, or for other entries', () => {
    expect(captionFor({ id: 1, round: 1, kind: 'narration', text: 't' })).toBeUndefined();
    expect(captionFor(narr('  X Will DC 13: (20)+0 = 20 ✔'))).toBeUndefined();
    expect(captionFor({ id: 1, round: 1, kind: 'system', text: 't', mech: ['Move: A → B'] })).toBeUndefined();
  });
});

describe('captionFor skips concentration lines (T-H1)', () => {
  const narr = (...mech: string[]): LogEntry => ({ id: 1, round: 1, actor: 'g1', kind: 'narration', text: 't', mech });
  it('names the spell after a defensive cast', () => {
    expect(captionFor(narr('Cast defensively: concentration d20+4 → (12) = 16 vs DC 15 ✔', 'Sleep: 4 squares, 3 rounds, Will DC 14'))).toBe('Sleep');
  });
  it('names the spell after a concentration check on damage', () => {
    expect(captionFor(narr('Concentration after taking 5 damage: d20+4 → (9) = 13 vs DC 16 ✘ spell lost'))).toBeUndefined();
    expect(captionFor(narr('Concentration after taking 5 damage: d20+4 → (19) = 23 vs DC 16 ✔', 'Magic Missile: 2 missiles'))).toBe('Magic Missile');
  });
  it('gives nothing when only the concentration line is there', () => {
    expect(captionFor(narr('Cast defensively: concentration d20+4 → (3) = 7 vs DC 15 ✘ spell lost'))).toBeUndefined();
  });
});
