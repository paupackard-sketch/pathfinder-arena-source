import { describe, expect, it } from 'vitest';
import { createBattle, type BattleState } from '../engine/combat';
import { ARENAS, type ArenaDef, type Terrain } from '../engine/data/arenas';
import { newGladiator } from '../engine/campaign';
import { tileInfo } from './tileInfo';

// '.' floor, '#' wall, ':' difficult, 's' stairs, 'O' pit
function room(id: string, rows: string[]): string {
  const map: Record<string, Terrain> = { '#': 'wall', ':': 'difficult', s: 'stairs', O: 'pit' };
  const cells = rows.map((r) => [...r].map((ch): Terrain => map[ch] ?? 'floor'));
  ARENAS[id] = { id, number: 0, name: id, width: rows[0].length, height: rows.length, colOffset: 0, rowOffset: 0, cells,
    starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false } as ArenaDef;
  return id;
}
const brute = (seed: number) => newGladiator({ name: `B${seed}`, styleId: 'brute', raceId: 'human', seed });

/** me (team A) at (1,1), foe (team B) at (3,1), ally (team A) at (1,3). */
function setup(): BattleState {
  const id = room('tile-room', ['.........', '.........', '..:.s.O.#', '.........', '.........']);
  return createBattle({ arenaId: id, seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 1 } },
    { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 5, y: 0 } },
    { sheet: brute(3), team: 'A', controller: 'ai', ai: 'brute', pos: { x: 1, y: 3 } },
  ] });
}

describe('tileInfo (T-S1)', () => {
  it('plain floor: the square name and the floor type', () => {
    const st = setup();
    const t = tileInfo(st, { x: 7, y: 4 }, st.combatants.g1);
    expect(t.name).toBe('H4');
    expect(t.lines).toEqual(['Stone floor']);
  });

  it('a sand arena calls its floor Sand', () => {
    const st = setup();
    ARENAS['tile-room'].style = 'sand';
    expect(tileInfo(st, { x: 7, y: 4 }, st.combatants.g1).lines).toEqual(['Sand']);
    ARENAS['tile-room'].style = 'stone';
  });

  it('difficult terrain, stairs, pit and wall each say what they do', () => {
    const st = setup();
    const me = st.combatants.g1;
    expect(tileInfo(st, { x: 2, y: 2 }, me).lines[0]).toMatch(/Difficult terrain: each square costs double; no 5-foot step/);
    expect(tileInfo(st, { x: 4, y: 2 }, me).lines[0]).toMatch(/Stairs: .*\+1 to hit/);
    expect(tileInfo(st, { x: 6, y: 2 }, me).lines[0]).toMatch(/Bottomless pit/);
    expect(tileInfo(st, { x: 8, y: 2 }, me).lines[0]).toMatch(/Wall: blocks movement and sight/);
  });

  it('names the occupant as You, Foe or Ally', () => {
    const st = setup();
    const me = st.combatants.g1;
    expect(tileInfo(st, { x: 1, y: 1 }, me).lines).toContain('B1 · You');
    expect(tileInfo(st, { x: 1, y: 3 }, me).lines).toContain('B3 · Ally');
    expect(tileInfo(st, { x: 5, y: 0 }, me).lines).toContain('B2 · Foe');
  });

  it('lists a zone with its rounds left', () => {
    const st = setup();
    st.zones = [{ id: 'z1', spell: 'grease', name: 'Grease', kind: 'grease', casterId: 'g1', squares: ['3,3'], rounds: 4, dc: 12, cl: 1, spellLevel: 1 }];
    const t = tileInfo(st, { x: 3, y: 3 }, st.combatants.g1);
    expect(t.lines[1]).toBe('Grease (Grease): 4 rounds left. Counts as difficult terrain.');
  });

  it('a square next to a foe is threatened by it; a far one is not', () => {
    const st = setup();
    const me = st.combatants.g1;
    expect(tileInfo(st, { x: 4, y: 1 }, me).lines).toContain('Threatened by B2');
    expect(tileInfo(st, { x: 1, y: 4 }, me).lines.join()).not.toMatch(/Threatened/);
  });

  it('an invisible or hidden foe is never named, nor does it threaten', () => {
    const st = setup();
    const me = st.combatants.g1;
    const foe = st.combatants.g2;
    foe.effects.push({ id: 'invisibility', name: 'Invisibility', source: 'g2', mods: [], rounds: 5, total: 5, flags: { invisible: true } });
    expect(tileInfo(st, { x: 5, y: 0 }, me).lines).toEqual(['Stone floor']);
    expect(tileInfo(st, { x: 4, y: 1 }, me).lines).toEqual(['Stone floor']);
    foe.effects = [{ id: 'hide', name: 'Hidden', source: 'g2', mods: [], rounds: Infinity, total: 1, flags: { hidden: true } }];
    expect(tileInfo(st, { x: 5, y: 0 }, me).lines).toEqual(['Stone floor']);
    expect(tileInfo(st, { x: 4, y: 1 }, me).lines).toEqual(['Stone floor']);
  });
});

describe('tileInfo cover (VISUAL_PLAN P4)', () => {
  it('says when a foe has cover from you against ranged attacks', () => {
    const id = room('tile-cover', ['.......', '...#...', '.......']);
    const st = createBattle({ arenaId: id, seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: brute(1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 0, y: 1 } },
      { sheet: brute(2), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 5, y: 1 } },
      { sheet: brute(3), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 2, y: 0 } },
    ] });
    const me = Object.values(st.combatants).find((c) => c.team === 'A')!;
    const foe = Object.values(st.combatants).find((c) => c.team === 'B' && c.pos.x === 5)!;
    const near = Object.values(st.combatants).find((c) => c.team === 'B' && c.pos.x === 2)!;
    expect(tileInfo(st, foe.pos, me).lines.some((l) => /cover from you/i.test(l))).toBe(true);
    expect(tileInfo(st, near.pos, me).lines.some((l) => /cover from you/i.test(l))).toBe(false);
  });
});
