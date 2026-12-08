// Bardic performance, step 3 of planning/BARD_PLAN.md: rounds per day, starting/maintaining/ending, Inspire Courage.
import { describe, expect, it } from 'vitest';
import { act, createBattle, performanceOf, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { generateGladiator } from './generator';
import { actionMenu } from './preview';
import { saveChance } from './magic';
import { inspireCourageBonus, luckBonus, luckRounds, performanceRounds } from './data/bard';
import { condition } from './effects';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
const bard = (level: number) => generateGladiator({ level, styleId: 'warsinger', raceId: 'human', seed: 8, name: 'Lirael' });
const fighter = (seed: number, name: string) => generateGladiator({ level: 3, styleId: 'brute', raceId: 'human', seed, name });

/** g1 bard and g2 ally on team A, g3 foe on team B; it's the bard's turn. */
function party(b: CharacterSheet, allyPos = { x: 4, y: 3 }): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...b, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: fighter(4, 'Ally'), team: 'A', controller: 'ai', ai: 'tactician', pos: allyPos },
    { sheet: fighter(5, 'Foe'), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 12, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
/** Ends the current turn and skips the others until it's the bard's turn again. */
function nextBardTurn(st: BattleState): BattleState {
  st = act(st, { type: 'endTurn' });
  for (let k = 0; k < 10 && st.turn.actorId !== 'g1'; k++) st = act(st, { type: 'endTurn' });
  return st;
}

describe('bardic performance', () => {
  it('rounds per day = 4 + Cha modifier + 2 per level after 1st; the Archaeologist has no performances', () => {
    expect(performanceRounds(1, 3)).toBe(7);
    expect(performanceRounds(6, 3)).toBe(17);
    const st = party(bard(3));
    expect(st.combatants.g1.perfLeft).toBe(performanceRounds(3, st.combatants.g1.sb.mod.cha));
    const arch = party({ ...bard(3), archetype: 'archaeologist' });
    expect(arch.combatants.g1.perfLeft).toBe(luckRounds(arch.combatants.g1.sb.mod.cha)); // its rounds are for Archaeologist's luck
    expect(actionMenu(arch).some((e) => e.id.startsWith('perf:'))).toBe(false);
  });

  it('starting is a standard action; the round it starts counts; keeping it up is free; it ends at 0 rounds', () => {
    let st = party(bard(1));
    const start = st.combatants.g1.perfLeft!;
    st = act(st, { type: 'perform', id: 'inspire_courage' });
    expect(st.turn.standard).toBe(false);
    expect(performanceOf(st.combatants.g1)).toBe('inspire_courage');
    expect(() => act(st, { type: 'perform', id: 'inspire_courage' })).toThrow();
    st = nextBardTurn(st);
    expect(st.combatants.g1.perfLeft).toBe(start - 1);
    expect(performanceOf(st.combatants.g1)).toBe('inspire_courage');
    expect(st.turn.standard).toBe(true); // maintaining costs no action
    st.combatants.g1.perfLeft = 1;
    st = nextBardTurn(st);
    expect(st.combatants.g1.perfLeft).toBe(0);
    expect(performanceOf(st.combatants.g1)).toBeUndefined();
    expect(st.combatants.g2.effects.some((e) => e.id === 'perf_g1')).toBe(false);
    expect(() => act(st, { type: 'perform', id: 'inspire_courage' })).toThrow();
  });

  it('Inspire Courage: +1 competence on attack and damage for the bard and allies in range, +2 at 5th; a far ally gets nothing', () => {
    let st = party(bard(1));
    const atk = st.combatants.g2.sb.weapons[0].bonus, dmgBefore = st.combatants.g2.sb.weapons[0].dmg.bonus;
    st = act(st, { type: 'perform', id: 'inspire_courage' });
    expect(st.combatants.g2.sb.weapons[0].bonus).toBe(atk + 1);
    expect(st.combatants.g2.sb.weapons[0].dmg.bonus).toBe(dmgBefore + 1);
    expect(st.combatants.g1.effects.some((e) => e.id === 'perf_g1')).toBe(true);
    expect(st.combatants.g3.effects.some((e) => e.id === 'perf_g1')).toBe(false); // foes don't benefit
    expect(inspireCourageBonus(4)).toBe(1);
    expect(inspireCourageBonus(5)).toBe(2);
    let far = party(bard(1), { x: 3, y: 3 + 0 });
    far.combatants.g2.pos = { x: 15, y: 6 }; // more than 60 ft away
    far = act(far, { type: 'perform', id: 'inspire_courage' });
    expect(far.combatants.g2.effects.some((e) => e.id === 'perf_g1')).toBe(false);
  });

  it('Inspire Courage: +1 morale on saves against fear and charm only; it does not stack with another competence bonus to attack', () => {
    let st = party(bard(1));
    const g2 = () => st.combatants.g2;
    const fearBefore = saveChance(g2(), 'will', 15, { fear: true }), plainBefore = saveChance(g2(), 'will', 15, {});
    st = act(st, { type: 'perform', id: 'inspire_courage' });
    expect(saveChance(g2(), 'will', 15, { fear: true })).toBeCloseTo(fearBefore + 0.05);
    expect(saveChance(g2(), 'will', 15, { charm: true })).toBeCloseTo(plainBefore + 0.05);
    expect(saveChance(g2(), 'will', 15, {})).toBeCloseTo(plainBefore);
    const atk = g2().sb.weapons[0].bonus;
    g2().effects.push({ id: 'test_comp', name: 'Competence +1', source: 'test', rounds: 5, total: 5, mods: [{ target: 'attack', value: 1, type: 'competence', source: 'test' }] });
    st = nextBardTurn(st); // re-applies the aura and rebuilds the stat block
    expect(g2().sb.weapons[0].bonus).toBe(atk);
  });

  it('the performance ends when the bard can take no actions (stunned, asleep, knocked out)', () => {
    let st = party(bard(2));
    st = act(st, { type: 'perform', id: 'inspire_courage' });
    st.combatants.g1.effects.push(condition('stunned', 3, 'test'));
    st = nextBardTurn(st);
    expect(performanceOf(st.combatants.g1)).toBeUndefined();
    expect(st.combatants.g2.effects.some((e) => e.id === 'perf_g1')).toBe(false);
  });

  it('the menu offers Inspire Courage with the rounds left, then End performance; AI bards use it and finish their bouts', () => {
    let st = party(bard(3));
    const menu = actionMenu(st);
    expect(menu.find((e) => e.id === 'perf:inspire_courage')?.available).toBe(true);
    st = act(st, { type: 'perform', id: 'inspire_courage' });
    expect(actionMenu(st).some((e) => e.id === 'perf:end')).toBe(true);
    st = act(st, { type: 'endPerformance' });
    expect(performanceOf(st.combatants.g1)).toBeUndefined();

    let used = 0;
    for (let i = 0; i < 6; i++) {
      let s = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 20 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: bard(1 + i), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: fighter(30 + i, 'Ally'), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: fighter(40 + i, 'Foe'), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !s.over; k++) {
        const a = nextAiAction(s);
        if (a.type === 'perform') used++;
        s = act(s, a);
      }
      expect(s.over).toBeTruthy();
    }
    expect(used).toBeGreaterThan(0);
  });
});

describe("Archaeologist's luck", () => {
  const arch = (level: number, traits: string[] = []) => ({ ...generateGladiator({ level, styleId: 'archaeologist', raceId: 'drow', seed: 9, name: 'Nyxa' }), traits });
  it('4 + Cha rounds a day with no per-level gain; swift action; +1 luck (+2 at 5th, +1 more with Fate\'s Favored) on attack, damage, saves and skills', () => {
    expect(luckRounds(5)).toBe(9); // Nyx: Cha 20
    expect(luckBonus({ level: 3 })).toBe(1);
    expect(luckBonus({ level: 5 })).toBe(2);
    expect(luckBonus({ level: 3, traits: ['fates_favored'] })).toBe(2); // Nyx's "+2 luck" in her posts
    expect(luckBonus({ level: 6, traits: ['fates_favored'] })).toBe(3);
    let st = party(arch(3, ['fates_favored']));
    const g1 = () => st.combatants.g1;
    expect(g1().perfLeft).toBe(luckRounds(g1().sb.mod.cha));
    const atk = g1().sb.weapons[0].bonus, will = g1().sb.saves.will, per = g1().sb.skills.perception;
    st = act(st, { type: 'luck', on: true });
    expect(st.turn.swift).toBe(false);
    expect(st.turn.standard).toBe(true);
    expect(g1().sb.weapons[0].bonus).toBe(atk + 2);
    expect(g1().sb.saves.will).toBe(will + 2);
    expect(g1().sb.skills.perception).toBe(per + 2);
    expect(actionMenu(st).some((e) => e.id === 'perf:inspire_courage')).toBe(false);
    const left = g1().perfLeft!;
    st = nextBardTurn(st);
    expect(g1().perfLeft).toBe(left - 1);
    st = act(st, { type: 'luck', on: false });
    expect(g1().sb.weapons[0].bonus).toBe(atk);
  });

  it('uncanny dodge from 2nd, Clever Explorer + half level on Perception, evasion only at 6th', () => {
    const s1 = party(arch(1)).combatants.g1.sb, s2 = party(arch(2)).combatants.g1.sb, s6 = party(arch(6)).combatants.g1.sb;
    expect(s1.flags.uncannyDodge).toBe(false);
    expect(s2.flags.uncannyDodge).toBe(true);
    expect(s2.flags.evasion).toBe(false);
    expect(s6.flags.evasion).toBe(true);
    const plainBard = party(bard(2)).combatants.g1.sb;
    expect(plainBard.flags.uncannyDodge).toBe(false);
  });

  it('luck ends when the archaeologist is stunned; AI archaeologists use it and finish their bouts', () => {
    let st = party(arch(3));
    st = act(st, { type: 'luck', on: true });
    st.combatants.g1.effects.push(condition('stunned', 3, 'test'));
    st = nextBardTurn(st);
    expect(st.combatants.g1.effects.some((e) => e.id === 'arch_luck')).toBe(false);
    let used = 0;
    for (let i = 0; i < 4; i++) {
      let s = createBattle({ arenaId: ['colosseum', 'medium_rare'][i % 2], seed: 50 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: arch(2 + i), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: fighter(60 + i, 'Foe'), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !s.over; k++) { const a = nextAiAction(s); if (a.type === 'luck') used++; s = act(s, a); }
      expect(s.over).toBeTruthy();
    }
    expect(used).toBeGreaterThan(0);
  });
});
