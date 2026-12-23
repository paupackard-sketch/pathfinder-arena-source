import { describe, expect, it } from 'vitest';
import { ARENAS, parseSquare } from './data/arenas';
import { createBattle } from './combat';

describe('arena 4: Au Natural (rebuilt, the forum picture is lost)', () => {
  const a = ARENAS.au_natural;
  const at = (s: string) => { const p = parseSquare(a, s)!; return a.cells[p.y][p.x]; };
  it('uses the forum numbering: columns A–X, rows 1–24, open sky (no outer wall)', () => {
    expect(a.number).toBe(4);
    expect(a.approximate).toBe(true);
    expect(a.cells.length).toBe(24);
    expect(a.cells.every((r) => r.length === 24)).toBe(true);
    expect(parseSquare(a, 'A1')).toEqual({ x: 0, y: 0 });
    expect(parseSquare(a, 'X24')).toEqual({ x: 23, y: 23 });
  });
  it('puts the pieces where the players\' posts put them', () => {
    for (const s of ['F12', 'P8', 'S13', 'T14', 'K20', 'W19', 'M15']) expect(at(s), s).toBe('wall');
    for (const s of ['L18', 'K22', 'L15', 'O14', 'O15', 'V14', 'S5', 'P10', 'X22']) expect(at(s), s).not.toBe('wall');
    expect(at('E12')).toBe('difficult'); // the ruins Worm Food crossed
  });
  it('fighters start in the north-west and south-east corners, and each can reach the other', () => {
    expect(a.starts.A.map((p) => `${p.x},${p.y}`)).toContain('0,0');
    expect(a.starts.B.map((p) => `${p.x},${p.y}`)).toContain('23,23');
    const seen = new Set(['0,0']), q = [[0, 0]];
    while (q.length) {
      const [x, y] = q.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
        if (nx < 0 || ny < 0 || nx >= 24 || ny >= 24 || seen.has(k) || a.cells[ny][nx] === 'wall') continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    expect(seen.has('23,23')).toBe(true);
    const open = a.cells.flat().filter((c) => c !== 'wall').length;
    expect(seen.size).toBe(open); // no sealed-off pockets
  });
  it('a bout starts there', () => {
    const st = createBattle({ arenaId: 'au_natural', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: sheet('Ana'), team: 'A', controller: 'ai', ai: 'tactician', pos: a.starts.A[0] },
      { sheet: sheet('Bo'), team: 'B', controller: 'ai', ai: 'tactician', pos: a.starts.B[0] },
    ] });
    expect(Object.keys(st.combatants)).toHaveLength(2);
  });
});
function sheet(name: string) {
  return { id: name, name, raceId: 'human', flexibleAbility: 'str' as const, classId: 'fighter', level: 2,
    baseAbilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, levelUps: [], feats: [], weapons: [{ id: 'longsword' }],
    gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 } };
}
