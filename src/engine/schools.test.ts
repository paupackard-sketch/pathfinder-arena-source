import { describe, expect, it } from 'vitest';
import { act, apprenticeProfile, createBattle, schoolPowerSpell, type BattleState } from './combat';
import { ARENAS, type ArenaDef } from './data/arenas';
import { buildStatBlock } from './character';
import { newCampaign, newGladiator, setSchool } from './campaign';
import { prepareFromPriority } from './generator';
import { SPELLS } from './data/spells';
import { actionMenu } from './preview';
import type { CharacterSheet } from './types';
import { schoolResist } from './data/schools';

// Wizard arcane schools (Core pp. 79-82).
const ARENA = 'school-lane';
ARENAS[ARENA] = {
  id: ARENA, number: 0, name: ARENA, width: 12, height: 5, colOffset: 0, rowOffset: 0,
  cells: Array.from({ length: 5 }, () => Array.from({ length: 12 }, () => 'floor' as const)),
  starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false,
} as ArenaDef;
const wiz = (school?: string, opposition?: string[], schoolOption?: string, level = 3): CharacterSheet => {
  const g = newGladiator({ name: 'Wiz', styleId: 'evoker', raceId: 'human', seed: 4 });
  return { ...g, level, school, opposition, schoolOption };
};
function duel(a: CharacterSheet, bStyle = 'brute', bLevel = 1, dist = 3): BattleState {
  const b = { ...newGladiator({ name: 'Foe', styleId: bStyle, raceId: 'human', seed: 9 }), level: bLevel };
  const st = createBattle({ arenaId: ARENA, seed: 11, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 1 } },
    { sheet: b, team: 'B', controller: 'human', ai: 'brute', pos: { x: 1 + dist, y: 1 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('arcane school slots', () => {
  const pri = [['daze'], ['magic_missile', 'sleep', 'shield']];
  it('a specialist gets one more slot per spell level for a school spell', () => {
    const uni = prepareFromPriority('wizard', 1, 4, pri);
    const evo = prepareFromPriority('wizard', 1, 4, pri, undefined, undefined, { id: 'evocation', opposition: ['necromancy', 'illusion'] });
    expect(evo[1].length).toBe(uni[1].length + 1);
    expect(evo[1].filter((s) => s === 'magic_missile').length).toBe(uni[1].filter((s) => s === 'magic_missile').length + 1);
  });
  it('an opposition spell takes two slots', () => {
    const uni = prepareFromPriority('wizard', 1, 4, [[], ['sleep']]);
    const evo = prepareFromPriority('wizard', 1, 4, [[], ['sleep']], undefined, undefined, { id: 'evocation', opposition: ['enchantment', 'illusion'] });
    expect(SPELLS.sleep.school).toBe('enchantment');
    expect(evo[1].length).toBe(Math.floor(uni[1].length / 2)); // no evocation spell in the list: no school slot
  });
  it('the Exploiter has no school', () => {
    const a = prepareFromPriority('wizard', 1, 4, pri, undefined, 'exploiter', { id: 'evocation', opposition: ['necromancy', 'illusion'] });
    expect(a[1].length).toBe(prepareFromPriority('wizard', 1, 4, pri)[1].length);
  });
  it('Training: setSchool checks the oppositions and re-prepares', () => {
    const st = newCampaign(newGladiator({ name: 'W', styleId: 'evoker', raceId: 'human', seed: 3 }), 'beginner', 3);
    const before = st.gladiator.spells![1].length;
    expect(() => setSchool(st, { school: 'evocation', opposition: ['evocation', 'illusion'] })).toThrow();
    setSchool(st, { school: 'evocation', opposition: ['necromancy', 'illusion'] });
    expect(st.gladiator.spells![1].length).toBe(before + 1);
  });
});

describe('school powers', () => {
  it('Forewarned, Enchanting Smile, Physical Enhancement, Resistance', () => {
    const base = buildStatBlock(wiz());
    expect(buildStatBlock(wiz('divination', ['necromancy', 'illusion'])).init).toBe(base.init + 1);
    expect(buildStatBlock(wiz('enchantment', ['necromancy', 'illusion'])).skills.bluff).toBe(base.skills.bluff + 2);
    expect(buildStatBlock(wiz('transmutation', ['necromancy', 'illusion'], 'str')).abilities.str).toBe(base.abilities.str + 1);
  });
  it('Force Missile never misses and adds Intense Spells', () => {
    const st = duel(wiz('evocation', ['necromancy', 'illusion']));
    const hp = st.combatants.g2.hp;
    const entry = actionMenu(st).find((e) => e.id === 'school:force_missile')!;
    expect(entry.available).toBe(true);
    expect(entry.targets!.find((x) => x.targetId === 'g2')!.dmg).toBe('1d4 force +1 Intense Spells');
    const s2 = act(st, { type: 'schoolPower', target: 'g2' });
    const lost = hp - s2.combatants.g2.hp;
    expect(lost).toBeGreaterThanOrEqual(2); // 1d4 + 1 (½ of 3rd level)
    expect(lost).toBeLessThanOrEqual(5);
    expect(s2.combatants.g1.schoolUses).toBe(st.combatants.g1.schoolUses! - 1);
  });
  it('Dazing Touch does nothing to a foe with more Hit Dice than your level', () => {
    const st = duel(wiz('enchantment', ['necromancy', 'illusion'], undefined, 1), 'brute', 3, 1);
    const entry = actionMenu(st).find((e) => e.id === 'school:dazing_touch')!;
    expect(entry.targets?.find((t) => t.targetId === 'g2')?.ok).toBe(false);
    expect(() => act(st, { type: 'schoolPower', target: 'g2' })).toThrow();
  });
  it('Protective Ward gives deflection AC to you and allies within 10 ft', () => {
    const st = duel(wiz('abjuration', ['necromancy', 'illusion']));
    const ac = st.combatants.g1.sb.ac.base;
    const s2 = act(st, { type: 'schoolPower' });
    expect(s2.combatants.g1.sb.ac.base).toBe(ac + 1);
  });
  it('Hand of the Apprentice attacks with Int instead of Str', () => {
    const st = duel(wiz(), 'brute', 1, 4);
    st.combatants.g1.wielded = st.combatants.g1.sb.weapons.find((w) => w.weaponId === 'quarterstaff')!.key;
    const entry = actionMenu(st).find((e) => e.id === 'school:hand_of_the_apprentice')!;
    expect(entry.available).toBe(true);
    expect(entry.targets!.find((x) => x.targetId === 'g2')!.ok).toBe(true);
    const staff = st.combatants.g1.sb.weapons.find((w) => w.weaponId === 'quarterstaff')!;
    expect(apprenticeProfile(st.combatants.g1)!.bonus).toBe(staff.bonus - st.combatants.g1.sb.mod.str + st.combatants.g1.sb.mod.int);
    act(st, { type: 'schoolPower', target: 'g2' });
  });
  it('Blinding Ray dazzles bigger foes; Grave Touch frightens a shaken smaller one; abjurers resist their energy', () => {
    const st = duel(wiz('illusion', ['necromancy', 'evocation'], undefined, 1), 'brute', 3);
    expect(schoolPowerSpell(st.combatants.g1, 'blinding_ray', st.combatants.g2)).toBe('school_blinding_ray_dazzle');
    const nec = duel(wiz('necromancy', ['illusion', 'evocation'], undefined, 3), 'brute', 1);
    expect(schoolPowerSpell(nec.combatants.g1, 'grave_touch', nec.combatants.g2)).toBe('school_grave_touch');
    nec.combatants.g2.effects.push({ id: 'shaken', name: 'Shaken', source: 'x', mods: [], rounds: 2, total: 2, harmful: true });
    expect(schoolPowerSpell(nec.combatants.g1, 'grave_touch', nec.combatants.g2)).toBe('school_grave_touch_fear');
    expect(schoolResist(wiz('abjuration', ['necromancy', 'illusion'], 'acid'))).toEqual({ energy: 'acid', value: 5 });
  });
});
