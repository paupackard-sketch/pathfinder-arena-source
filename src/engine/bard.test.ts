import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock } from './character';
import { CLASSES, CLASS_UNLOCKS, babFor, isProficient, saveFor } from './data/classes';
import { RACES } from './data/races';
import { ARMORS } from './data/items';
import { armorProficient } from './data/feats';
import { BARD_KNOWN, BARD_PER_DAY } from './data/bard';
import { spellsKnownFor } from './data/oracle';
import { SPELLS, bonusSpells, spellLevelFor, spellsFor, spellsPerDay } from './data/spells';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, posB = { x: 8, y: 3 }): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const bard = (level: number, styleId = 'warsinger') => generateGladiator({ level, styleId, raceId: 'human', seed: 8, name: 'Lirael' });
/** The same bard with an exact Charisma score (no racial or flexible bonus). */
const withCha = (s: CharacterSheet, cha: number): CharacterSheet => ({ ...s, flexibleAbility: undefined, baseAbilities: { ...s.baseAbilities, cha }, levelUps: [] });
/** The same bard knowing exactly these spells (per spell level, within the table). */
const knowing = (s: CharacterSheet, known: string[][]): CharacterSheet => ({ ...s, spellsKnown: known });
const foe = (seed = 2) => generateGladiator({ level: 1, styleId: 'brute', raceId: 'human', seed, name: `Foe${seed}` });

describe('bard', () => {
  it('unlocks at 21 wins (classes on odd counts); class table: BAB 0..4, Ref and Will good, d8, light armor and shields, no tower shields', () => {
    const c = CLASSES.bard;
    expect(c.unlockWins).toBe(21);
    expect(CLASS_UNLOCKS.find((u) => u.classId === 'bard')?.wins).toBe(21);
    expect(CLASS_UNLOCKS.map((u) => u.wins).every((w) => w % 2 === 1)).toBe(true);
    expect(c.unlockWins).toBeGreaterThan(CLASSES.witch.unlockWins!);
    expect(Object.values(RACES).map((r) => r.unlockWins).filter(Boolean).every((w) => w! % 2 === 0)).toBe(true);
    // Playable since bardic performance exists (2026-12-08): offered from 21 wins.
    expect(c.playable).toBe(true);
    expect(unlockedClasses(20)).not.toContain('bard');
    expect(unlockedClasses(21)).toContain('bard');
    expect(c.hd).toBe(8);
    expect([1, 2, 3, 4, 5, 6].map((l) => babFor(c, l))).toEqual([0, 1, 2, 3, 3, 4]);
    expect([1, 2, 3, 4, 5, 6].map((l) => saveFor(c, 'fort', l))).toEqual([0, 0, 1, 1, 1, 2]);
    expect([1, 2, 3, 4, 5, 6].map((l) => saveFor(c, 'ref', l))).toEqual([2, 3, 3, 4, 4, 5]);
    expect([1, 2, 3, 4, 5, 6].map((l) => saveFor(c, 'will', l))).toEqual([2, 3, 3, 4, 4, 5]);
    // The stat block agrees with the table (BAB and base saves plus ability modifiers).
    const sb = buildStatBlock(bard(6));
    expect(sb.bab).toBe(4);
    expect(sb.caster).toMatchObject({ classId: 'bard', stat: 'cha', cl: 6, maxLevel: 2 });
    expect(sb.hd).toBe(6);
    expect(armorProficient('bard', [], ARMORS.chain_shirt)).toBe(true);
    expect(armorProficient('bard', [], ARMORS.buckler)).toBe(true);
    expect(armorProficient('bard', [], ARMORS.tower_shield)).toBe(false);
    expect(armorProficient('bard', [], ARMORS.breastplate)).toBe(false);
    for (const w of ['dagger', 'longsword', 'rapier', 'short_sword', 'shortbow', 'light_crossbow']) expect(isProficient(c, w, w === 'longsword' || w === 'rapier' || w === 'short_sword' || w === 'shortbow' ? 'martial' : 'simple')).toBe(true);
    expect(isProficient(c, 'greatsword', 'martial')).toBe(false);
    expect(isProficient(c, 'battleaxe', 'martial')).toBe(false);
  });

  it('spells known and per day follow the Core table; slots include Charisma bonus spells; Cha below 10 + level blocks casting', () => {
    expect([1, 2, 3, 4, 5, 6].map((l) => spellsPerDay('bard', l))).toEqual([[0, 1], [0, 2], [0, 3], [0, 3, 1], [0, 4, 2], [0, 4, 3]]);
    expect(BARD_PER_DAY[6]).toEqual([0, 4, 3]);
    expect([1, 2, 3, 4, 5, 6].map((l) => BARD_KNOWN[l])).toEqual([[4, 2], [5, 3], [6, 4], [6, 4, 2], [6, 4, 3], [6, 4, 4]]);
    // Known spells: only bard-list spells, never more than the table allows.
    for (let l = 1; l <= 6; l++) for (const style of ['warsinger', 'enchanter_bard']) {
      const k = spellsKnownFor(bard(l, style));
      expect(k).toHaveLength(BARD_KNOWN[l].length);
      k.forEach((ids, L) => {
        expect(ids.length).toBeLessThanOrEqual(BARD_KNOWN[l][L]);
        for (const id of ids) expect(spellLevelFor(SPELLS[id], 'bard')).toBe(L);
      });
    }
    expect(spellsKnownFor(bard(1)).flat()).toEqual(expect.arrayContaining(['cure_light_wounds', 'cause_fear']));
    // Slots: spells per day + bonus spells for Cha 18 (+4: 1st +1, 2nd +1).
    const a = withCha(bard(4), 18);
    const sb = buildStatBlock(a);
    expect(sb.caster?.statMod).toBe(4);
    const g1 = duel(a, foe()).combatants.g1;
    expect(g1.slots.filter((s) => s.level === 1)).toHaveLength(3 + bonusSpells(4, 1));
    expect(g1.slots.filter((s) => s.level === 2)).toHaveLength(1 + bonusSpells(4, 2));
    expect(g1.slots.every((s) => s.spell === '*')).toBe(true);
    expect(g1.slots.some((s) => s.level === 0)).toBe(true);
    // Cha 11 casts 1st-level spells but not 2nd-level ones (needs 12); Cha 10 casts only cantrips.
    const slotsAt = (cha: number) => duel(withCha(bard(5), cha), foe()).combatants.g1.slots;
    expect(slotsAt(11).filter((s) => s.level === 1)).toHaveLength(4);
    expect(slotsAt(11).filter((s) => s.level === 2)).toHaveLength(0);
    expect(slotsAt(12).filter((s) => s.level === 2)).toHaveLength(2);
    expect(slotsAt(10).filter((s) => s.level >= 1)).toHaveLength(0);
    expect(slotsAt(10).filter((s) => s.level === 0)).toHaveLength(1);
    // A bard with Cha 20 spends a slot to cast a known spell.
    const strong = withCha(bard(3), 20);
    let b = duel(strong, foe(), { x: 6, y: 3 });
    const before = b.combatants.g1.slots.filter((s) => s.level === 1 && !s.used).length;
    expect(before).toBe(3 + 2);
    b = act(b, { type: 'cast', spell: 'cause_fear', level: 1, target: 'g2' });
    expect(b.combatants.g1.slots.filter((s) => s.level === 1 && !s.used)).toHaveLength(before - 1);
  });

  it('the bard spell list has the Core spells already in the game and the new bard spells the engine supports', () => {
    const ids = (L: number) => spellsFor('bard', L).map((s) => s.id);
    expect(ids(0)).toEqual(expect.arrayContaining(['daze', 'resistance', 'flare']));
    expect(ids(1)).toEqual(expect.arrayContaining(['cause_fear', 'sleep', 'vanish', 'grease', 'cure_light_wounds', 'remove_fear', 'expeditious_retreat', 'heightened_awareness', 'anticipate_peril']));
    expect(ids(2)).toEqual(expect.arrayContaining(['blur', 'invisibility', 'mirror_image', 'glitterdust', 'heroism', 'hold_person', 'blindness', 'cure_moderate_wounds', 'cats_grace',
      'eagles_splendor', 'foxs_cunning', 'daze_monster', 'scare', 'cacophonous_call', 'distressing_tone', 'piercing_shriek']));
    expect(spellsFor('bard', 3)).toHaveLength(0);
    // Other classes' lists did not change (Heroism stays 3rd level for the wizard, 2nd for the bard).
    expect(SPELLS.heroism.levels).toMatchObject({ wizard: 3, bard: 2 });
    expect(SPELLS.sleep.levels.wizard).toBe(1);
    expect(spellsFor('wizard', 2).some((s) => s.id === 'scare')).toBe(false);
  });

  it('new bard spells work with the existing engine: buffs, conditions and fear', () => {
    const buffer = knowing(withCha(bard(5), 18), [[], ['expeditious_retreat'], ['eagles_splendor']]);
    let b = duel(buffer, foe(), { x: 12, y: 3 });
    b = act(b, { type: 'cast', spell: 'expeditious_retreat', level: 1 });
    expect(b.combatants.g1.effects.some((e) => e.id === 'expeditious_retreat')).toBe(true);
    expect(b.combatants.g1.sb.speed).toBe(30 + 30);
    b.turn = T('g1'); // a fresh turn: the second spell needs another standard action
    b = act(b, { type: 'cast', spell: 'eagles_splendor', level: 2, target: 'g1' });
    const cha = (c: typeof b.combatants.g1) => c.sb.abilities.cha;
    expect(cha(b.combatants.g1)).toBe(cha(duel(buffer, foe(), { x: 12, y: 3 }).combatants.g1) + 4);
    // Several tries against a weak foe: each save is random, so at least one of these lands on some seed.
    let landed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: { ...knowing(withCha(bard(5), 18), [[], [], ['cacophonous_call', 'distressing_tone', 'piercing_shriek']]), preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
        { sheet: foe(seed), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 7, y: 3 } },
      ] });
      s.turnIdx = s.order.indexOf('g1'); s.turn = T('g1');
      const spell = ['cacophonous_call', 'distressing_tone', 'piercing_shriek'][seed % 3];
      s = act(s, { type: 'cast', spell, level: 2, target: 'g2' });
      if (s.combatants.g2.effects.some((e) => ['nauseated', 'sickened', 'staggered'].includes(e.id) && e.source === SPELLS[spell].name)) landed++;
    }
    expect(landed).toBeGreaterThan(0);
  });

  it('Anticipate Peril as a pre-buff adds its caster level (max +5) to the first initiative check', () => {
    const sheet = knowing(bard(5), [[], ['anticipate_peril'], []]);
    const mk = (pre: string[]) => createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...sheet, preBuffs: pre }, team: 'A', controller: 'ai', ai: 'tactician' },
      { sheet: foe(), team: 'B', controller: 'ai', ai: 'tactician' },
    ] });
    expect(mk(['anticipate_peril']).combatants.g1.initiative - mk([]).combatants.g1.initiative).toBe(5);
  });

  it('AI bards finish their bouts, and a bard can win one', () => {
    let bardWins = 0;
    for (let i = 0; i < 6; i++) {
      let s = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 10 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: bard(1 + i, i % 2 ? 'enchanter_bard' : 'warsinger'), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 60 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !s.over; k++) s = act(s, nextAiAction(s));
      expect(s.over).toBeTruthy();
      if (s.over?.winner === 'A') bardWins++;
    }
    expect(bardWins).toBeGreaterThan(0);
  }, 60000);
});
