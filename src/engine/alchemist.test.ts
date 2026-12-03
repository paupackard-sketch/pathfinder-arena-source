import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { activeDiscoveries, bombDC, bombsPerDay, EXTRACTS_PER_DAY } from './data/alchemy';
import { spellsPerDay } from './data/spells';
import { forumSheet } from './data/roster';
import { bombProfile, splashVictims } from './alchemy';
import { buildStatBlock } from './character';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, posB = { x: 6, y: 3 }, extra: CharacterSheet[] = [], seed = 3): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 2, y: 3 } },
    { sheet: b, team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
    ...extra.map((s, i) => ({ sheet: s, team: 'B' as const, controller: 'ai' as const, ai: 'tactician' as const, pos: { x: posB.x + 1, y: posB.y + i } })),
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = (seed = 2) => newGladiator({ name: `Foe${seed}`, styleId: 'brute', raceId: 'human', seed });
const alch = (level: number, styleId = 'bomber', raceId = 'human') => generateGladiator({ level, styleId, raceId, seed: 11, name: 'Fizz' });

describe('alchemist', () => {
  it('class data: unlocks at 5 wins; extracts per day follow the APG table', () => {
    expect(unlockedClasses(4)).not.toContain('alchemist');
    expect(unlockedClasses(5)).toContain('alchemist');
    expect(spellsPerDay('alchemist', 1)).toEqual([0, 1]);
    expect(spellsPerDay('alchemist', 4)).toEqual([0, 3, 1]);
    expect(spellsPerDay('alchemist', 6)).toEqual(EXTRACTS_PER_DAY[6]);
  });

  it('bombs: level + Int per day, Xd6 + Int, ranged touch with 20-ft increments, one per round', () => {
    const g = alch(3);
    const sb = buildStatBlock(g);
    let b = duel(g, foe());
    const c = b.combatants.g1;
    expect(c.bombsLeft).toBe(bombsPerDay(3, sb.mod.int));
    const p = bombProfile(c);
    expect(p.rangeInc).toBe(20);
    expect(p.dmg.terms[0]).toMatchObject({ count: 2, sides: 6 });
    const hp0 = b.combatants.g2.hp;
    b = act(b, { type: 'bomb', target: 'g2' });
    expect(b.combatants.g1.bombsLeft).toBe(bombsPerDay(3, sb.mod.int) - 1);
    expect(b.combatants.g2.hp).toBeLessThan(hp0); // a hit, or the splash of a miss that lands next to them
    b.turn.standard = true; // even with a second standard action (hero point), only one bomb per round
    expect(() => act(b, { type: 'bomb', target: 'g2' })).toThrow(/one bomb per round/i);
  });

  it('splash hits creatures next to the target — but Precise Bombs spares allies', () => {
    const g = alch(4); // discoveries: tanglefoot, precise (2 known at 4th)
    expect(activeDiscoveries(g)).toEqual(['tanglefoot_bomb', 'precise_bombs']);
    const ally = foe(7);
    const st = createBattle({ arenaId: 'medium_rare', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: g, team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 2, y: 3 } },
      { sheet: ally, team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 7, y: 3 } },
      { sheet: foe(2), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 6, y: 3 } },
      { sheet: foe(3), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 6, y: 4 } },
    ] });
    const v = splashVictims(st, st.combatants.g1, [st.combatants.g3.pos], st.combatants.g3).map((o) => o.id);
    expect(v).toEqual(['g4']);
    const plain = { ...g, discoveries: ['tanglefoot_bomb'] };
    const st2 = createBattle({ arenaId: 'medium_rare', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: plain, team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 2, y: 3 } },
      { sheet: ally, team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 7, y: 3 } },
      { sheet: foe(2), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 6, y: 3 } },
    ] });
    expect(splashVictims(st2, st2.combatants.g1, [st2.combatants.g3.pos], st2.combatants.g3).map((o) => o.id)).toEqual(['g2']);
  });

  it('discoveries need their prerequisite first (stink bomb after smoke bomb)', () => {
    const g = alch(6, 'smoker');
    expect(activeDiscoveries(g)).toEqual(['smoke_bomb', 'stink_bomb', 'tanglefoot_bomb']);
    expect(activeDiscoveries({ ...g, discoveries: ['stink_bomb', 'smoke_bomb'] })).toEqual(['smoke_bomb']);
    expect(activeDiscoveries({ ...g, level: 1 })).toEqual([]);
  });

  it('stink bomb leaves a stinking cloud at the bomb DC', () => {
    const g = alch(6, 'smoker');
    let b = duel(g, foe());
    b = act(b, { type: 'bomb', target: 'g2', variant: 'stink' });
    const z = (b.zones ?? []).find((x) => x.kind === 'stinking');
    expect(z).toBeTruthy();
    expect(z!.dc).toBe(bombDC(6, b.combatants.g1.sb.mod.int));
    expect(() => act(b, { type: 'bomb', target: 'g2', variant: 'acid' })).toThrow();
  });

  it('mutagen: +4 to the chosen score, −2 to its partner, +2 natural armor; once per day; usable as a pre-buff', () => {
    const g = { ...alch(2), preBuffs: [] as string[] };
    let b = duel(g, foe(), { x: 12, y: 3 });
    const c0 = b.combatants.g1;
    const dex = c0.sb.abilities.dex, wis = c0.sb.abilities.wis, nat = c0.sb.ac.natural;
    b = act(b, { type: 'mutagen' });
    const c = b.combatants.g1;
    expect(c.sb.abilities.dex).toBe(dex + 4);
    expect(c.sb.abilities.wis).toBe(wis - 2);
    expect(c.sb.ac.natural).toBe(nat + 2);
    b.turn.standard = true;
    expect(() => act(b, { type: 'mutagen' })).toThrow();
    // the generated bomber pre-buffs it (forum: mutagen counts as a buff)
    const pre = duel(alch(2), foe(), { x: 12, y: 3 });
    expect(pre.combatants.g1.effects.some((e) => e.id === 'mutagen')).toBe(true);
  });

  it('extracts: self only, no concentration; barkskin stacks with mutagen natural armor and not with touch AC', () => {
    const g = { ...alch(4), preBuffs: [] as string[] };
    let b = duel(g, foe(), { x: 12, y: 3 });
    expect(() => act(b, { type: 'cast', spell: 'barkskin', level: 2, target: 'g2' })).toThrow(/only affect you/i);
    const touch = b.combatants.g1.sb.ac.touchBase;
    b = act(b, { type: 'cast', spell: 'barkskin', level: 2 });
    expect(b.combatants.g1.sb.ac.natural).toBe(2);
    expect(b.combatants.g1.sb.ac.touchBase).toBe(touch);
    expect(b.log.some((l) => /extract/.test(l.text))).toBe(true);
    b.turnIdx = b.order.indexOf('g1');
    b.turn = T('g1');
    b = act(b, { type: 'mutagen' });
    expect(b.combatants.g1.sb.ac.natural).toBe(4);
  });

  it('the AI alchemist throws bombs', () => {
    const b = duel(foe(), alch(3), { x: 8, y: 3 });
    b.turnIdx = b.order.indexOf('g2');
    b.turn = T('g2');
    const seen: string[] = [];
    let s = b;
    for (let i = 0; i < 6 && st(s).turn.actorId === 'g2'; i++) { const a = nextAiAction(s); seen.push(a.type); if (a.type === 'endTurn') break; s = act(s, a); }
    expect(seen).toContain('bomb');
  });

  it('Xaphan (the DM\'s own alchemist) builds with his stink and tanglefoot bombs', () => {
    const x = forumSheet('xaphan');
    expect(x.name).toBe('Xaphan');
    expect(x.raceId).toBe('tiefling');
    // Grenadier: Precise Bombs free at 2nd, plus two picked discoveries at 5th; proficient with his longbow.
    expect(activeDiscoveries(x)).toEqual(['precise_bombs', 'smoke_bomb', 'stink_bomb']);
    expect(x.martialWeapon).toBe('longbow');
    const b = duel(x, foe(), { x: 12, y: 3 });
    expect(b.combatants.g1.effects.map((e) => e.id)).toEqual(expect.arrayContaining(['mutagen', 'mage_armor', 'shield']));
  });

  it('alchemist bouts finish (AI vs AI)', () => {
    for (let i = 0; i < 6; i++) {
      let b = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 40 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: alch(1 + i, ['bomber', 'smoker', 'mutagenic'][i % 3]), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 90 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !b.over; k++) b = act(b, nextAiAction(b));
      expect(b.over).toBeTruthy();
    }
  }, 60000);
});

const st = (b: BattleState) => b;
