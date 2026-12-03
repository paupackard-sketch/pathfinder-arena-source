import { describe, expect, it } from 'vitest';
import { act, attackContext, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { favoredBonus } from './data/ranger';
import { spellsPerDay } from './data/spells';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, posB = { x: 8, y: 3 }, extra: CharacterSheet[] = []): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
    ...extra.map((s, i) => ({ sheet: s, team: 'A' as const, controller: 'ai' as const, ai: 'tactician' as const, pos: { x: 3, y: 4 + i } })),
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const human = (seed = 2) => newGladiator({ name: `H${seed}`, styleId: 'brute', raceId: 'human', seed });
const dwarf = (seed = 2) => newGladiator({ name: `D${seed}`, styleId: 'brute', raceId: 'dwarf', seed });
const ranger = (level: number, styleId = 'ranger_archer') => generateGladiator({ level, styleId, raceId: 'human', seed: 8, name: 'Tamsin' });

describe('ranger', () => {
  it('unlocks at 17 wins; favored enemy +2 (one rises to +4 at 5th, with a second type)', () => {
    expect(unlockedClasses(16)).not.toContain('ranger');
    expect(unlockedClasses(17)).toContain('ranger');
    const r1 = ranger(1), r5 = ranger(5);
    expect(favoredBonus(r1, ['humanoid:human'])).toBe(2);
    expect(favoredBonus(r1, ['humanoid:elf'])).toBe(0); // second favored enemy only from 5th
    expect(favoredBonus(r5, ['humanoid:human'])).toBe(4);
    expect(favoredBonus(r5, ['humanoid:elf'])).toBe(2);
    // in an attack: +2 to hit and damage against a human, nothing against a dwarf
    const b = duel(r1, human()), b2 = duel(r1, dwarf());
    const bow = b.combatants.g1.sb.weapons[0];
    const vsHuman = attackContext(b, b.combatants.g1, b.combatants.g2, bow), vsDwarf = attackContext(b2, b2.combatants.g1, b2.combatants.g2, bow);
    expect(vsHuman.parts.some((p) => p.label === 'favored enemy' && p.value === 2)).toBe(true);
    expect(vsHuman.dmgBonus - vsDwarf.dmgBonus).toBe(2);
    expect(validateSheet(forumSheet('corwen'))).toEqual([]);
  });

  it('combat style feats at 2nd and 6th ignore prerequisites; spells from 4th at caster level −3', () => {
    expect(ranger(2).feats).toContain('point_blank_shot');
    const twin = generateGladiator({ level: 2, styleId: 'ranger_twin', raceId: 'human', seed: 1, name: 'T' });
    expect(twin.feats).toContain('two_weapon_fighting');
    expect(spellsPerDay('ranger', 3)).toEqual([]);
    expect(spellsPerDay('ranger', 5)).toEqual([0, 1]);
    expect(buildStatBlock(ranger(3)).caster).toBeUndefined();
    expect(buildStatBlock(ranger(5)).caster?.cl).toBe(2);
  });

  it('gravity bow: arrows deal damage as one size larger', () => {
    let b = duel(ranger(5), human(), { x: 12, y: 3 });
    const before = b.combatants.g1.sb.weapons[0].dmg.terms[0];
    b = act(b, { type: 'cast', spell: 'gravity_bow', level: 1 });
    const after = b.combatants.g1.sb.weapons[0].dmg.terms[0];
    expect(`${before.count}d${before.sides}`).toBe('1d8');
    expect(`${after.count}d${after.sides}`).toBe('2d6');
  });

  it("hunter's bond shares half the favored enemy bonus with nearby allies against the marked foe", () => {
    let b = duel(ranger(5), human(), { x: 12, y: 3 }, [dwarf(5)]);
    b = act(b, { type: 'huntersBond', target: 'g2' });
    const ally = b.combatants.g3;
    expect(ally.effects.some((e) => e.favoredShare?.bonus === 2)).toBe(true); // half of +4
    const ctx = attackContext(b, ally, b.combatants.g2, ally.sb.weapons.find((w) => w.kind !== 'melee') ?? ally.sb.weapons[0], { ignoreRange: true });
    expect(ctx.parts.some((p) => p.label === 'favored enemy' && p.value === 2)).toBe(true);
  });

  it('AI rangers finish their bouts', () => {
    for (let i = 0; i < 6; i++) {
      let s = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 10 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: ranger(1 + i, i % 2 ? 'ranger_twin' : 'ranger_archer'), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 60 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !s.over; k++) s = act(s, nextAiAction(s));
      expect(s.over).toBeTruthy();
    }
  }, 60000);
});
