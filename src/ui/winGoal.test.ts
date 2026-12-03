import { describe, expect, it } from 'vitest';
import { createBattle, type BattleState } from '../engine/combat';
import { ARENAS, type ArenaDef, type Terrain } from '../engine/data/arenas';
import { newGladiator } from '../engine/campaign';
import { winGoal } from './winGoal';

function room(id: string, rows: string[]): string {
  const cells = rows.map((r) => [...r].map((ch): Terrain => (ch === '#' ? 'wall' : 'floor')));
  ARENAS[id] = { id, number: 0, name: id, width: rows[0].length, height: rows.length, colOffset: 0, rowOffset: 0, cells,
    starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
  return id;
}
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

function setup(): BattleState {
  const id = room('win-goal-room', ['..........', '..........', '..........', '..........', '..........']);
  return createBattle({ arenaId: id, seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 1 } },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 8, y: 1 } },
  ] });
}

describe('winGoal (T-H4)', () => {
  it('a normal bout: bring every foe down or make them give up', () => {
    expect(winGoal(setup())).toBe('Win: bring every foe to 0 HP or below, or make them give up.');
  });

  it('a bout with a beast on the field: last side standing', () => {
    const st = setup();
    const foe = Object.values(st.combatants).find((c) => c.team === 'B')!;
    foe.team = 'beast';
    expect(winGoal(st)).toBe('Win: be the last side standing. The lion attacks anyone.');
  });
});
