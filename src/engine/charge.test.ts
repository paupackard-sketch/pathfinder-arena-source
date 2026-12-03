import { describe, expect, it } from 'vitest';
import { chargePlan, createBattle } from './combat';
import { ARENAS, type ArenaDef, type Terrain } from './data/arenas';
import { newGladiator } from './campaign';

// A test room: rows of '.' floor and '#' wall.
function room(id: string, rows: string[]): string {
  const cells = rows.map((r) => [...r].map((ch): Terrain => (ch === '#' ? 'wall' : ch === ':' ? 'difficult' : 'floor')));
  ARENAS[id] = { id, number: 0, name: id, width: rows[0].length, height: rows.length, colOffset: 0, rowOffset: 0, cells,
    starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
  return id;
}
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });
function plan(arenaId: string, a: { x: number; y: number }, b: { x: number; y: number }, extra?: { x: number; y: number }) {
  const st = createBattle({ arenaId, seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'ai', ai: 'brute', pos: a },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: b },
    ...(extra ? [{ sheet: brute(3), team: 'A' as const, controller: 'ai' as const, ai: 'brute' as const, pos: extra }] : []),
  ] });
  const c = st.combatants.g1;
  return chargePlan(st, c, st.combatants.g2, c.sb.weapons[0]);
}

describe('charge (PF1 Core: clear path, any line, line of sight)', () => {
  it('open floor: a straight or diagonal charge is fine', () => {
    const id = room('open', ['........', '........', '........', '........', '........']);
    expect(plan(id, { x: 0, y: 2 }, { x: 6, y: 2 }).ok).toBe(true);
    expect(plan(id, { x: 0, y: 0 }, { x: 4, y: 4 }).ok).toBe(true);
  });

  it('a wall corner between the two fighters blocks the charge (no cutting corners)', () => {
    // Charger at (0,0) heading diagonally to a foe at (4,4); a wall block's corner sits on the diagonal at (2,1)/(1,2) side.
    const id = room('corner', ['......', '..#...', '......', '......', '......']);
    const r = plan(id, { x: 0, y: 0 }, { x: 4, y: 4 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/wall|corner|line of sight/i);
  });

  it('an L-shaped wall that hides the foe: no line of sight, no charge', () => {
    const id = room('ell', ['......', '......', '###...', '..#...', '..#...']);
    const r = plan(id, { x: 0, y: 4 }, { x: 4, y: 0 });
    expect(r.ok).toBe(false);
  });

  it('a creature in the way (even an ally) blocks the charge', () => {
    const id = room('lane', ['........', '........', '........']);
    expect(plan(id, { x: 0, y: 1 }, { x: 6, y: 1 }, { x: 3, y: 1 }).ok).toBe(false);
  });

  it('difficult terrain on the line blocks the charge', () => {
    const id = room('mud', ['........', '...:....', '........']);
    expect(plan(id, { x: 0, y: 1 }, { x: 6, y: 1 }).ok).toBe(false);
  });
});
