// Trip, disarm and sunder in place of an attack inside a full attack (PF1 Core; forum council: these three only).
import { describe, expect, it } from 'vitest';
import { act, createBattle, IllegalAction, type Action, type BattleState } from './combat';
import { actionMenu } from './preview';
import { nextAiAction } from './ai';
import type { CharacterSheet } from './types';

const fighter = (over: Partial<CharacterSheet> = {}): CharacterSheet => ({
  id: 'x', name: 'Brakka', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 6,
  baseAbilities: { str: 18, dex: 13, con: 14, int: 13, wis: 10, cha: 10 }, levelUps: ['str'], feats: ['combat_expertise', 'improved_trip', 'improved_disarm'],
  weapons: [{ id: 'longsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const foe = () => fighter({ name: 'Mark', feats: [], weapons: [{ id: 'dagger' }], baseAbilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 } });

function duel(seed = 1): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: fighter(), team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: foe(), team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}
const weaponOf = (st: BattleState) => st.combatants.g1.wielded;
const full = (st: BattleState, m: 'trip' | 'disarm' | 'sunder', at = 0): Action => ({ type: 'fullAttack', target: 'g2', weapon: weaponOf(st), maneuvers: [{ at, maneuver: m }] });
const mechOf = (s: BattleState, from: number) => s.log.slice(from).flatMap((e) => e.mech ?? []);

describe('maneuvers inside a full attack', () => {
  it('a trip replaces the first attack and the full attack goes on', () => {
    for (let seed = 1; seed < 40; seed++) {
      const st = duel(seed);
      const s = act(st, full(st, 'trip'));
      const mech = mechOf(s, st.log.length);
      expect(mech.some((l) => l.startsWith('Trip:'))).toBe(true);
      expect(mech.some((l) => /Full attack \(2 attacks, 1 as a maneuver\)/.test(l))).toBe(true);
      expect(s.turn.standard).toBe(false);
      if (s.combatants.g2.conditions.some((k) => k.id === 'prone')) return; // found a seed where it lands
    }
    throw new Error('the trip never landed');
  });
  it('a later attack uses its own (iterative) bonus for the maneuver', () => {
    const st = duel(3);
    const s = act(st, full(st, 'disarm', 1));
    expect(mechOf(s, st.log.length).some((l) => l.includes('iterative attack'))).toBe(true);
  });
  it('an impossible maneuver becomes a normal attack', () => {
    const st = duel(2);
    st.combatants.g2.conditions.push({ id: 'prone' });
    const s = act(st, full(st, 'trip'));
    expect(mechOf(s, st.log.length).some((l) => /no trip \(Target is already down\), a normal attack instead/.test(l))).toBe(true);
  });
  it('only trip, disarm and sunder may replace an attack', () => {
    const st = duel(1);
    expect(() => act(st, { type: 'fullAttack', target: 'g2', weapon: weaponOf(st), maneuvers: [{ at: 0, maneuver: 'bullRush' as never }] })).toThrow(IllegalAction);
  });
  it('a trained AI tripper opens its full attack with a trip', () => {
    const st = duel(1);
    st.combatants.g1.controller = 'ai';
    let s = st, a = nextAiAction(s);
    for (let i = 0; i < 4 && a.type === 'toggle'; i++) { s = act(s, a); a = nextAiAction(s); } // free toggles first
    a = a as Extract<Action, { type: 'fullAttack' }>;
    expect(a.type).toBe('fullAttack');
    expect(a.maneuvers).toEqual([{ at: 0, maneuver: 'trip' }]);
  });
  it('"AoOs: trip" makes an attack of opportunity a trip, and a tripped mover stops', () => {
    for (let seed = 1; seed < 40; seed++) {
      const st = duel(seed);
      st.combatants.g1.toggles.aooTrip = true;
      st.turnIdx = st.order.indexOf('g2');
      st.turn = { actorId: 'g2', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
      const s = act(st, { type: 'move', path: [{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 }] });
      expect(mechOf(s, st.log.length).some((l) => l.startsWith('⚡ Attack of opportunity as a trip'))).toBe(true);
      if (s.combatants.g2.conditions.some((k) => k.id === 'prone')) { expect(s.combatants.g2.pos).toEqual({ x: 4, y: 3 }); return; }
      expect(s.combatants.g2.pos).toEqual({ x: 6, y: 3 });
    }
    throw new Error('the AoO trip never landed');
  });
  it('"AoOs: disarm" makes an attack of opportunity a disarm; "AoOs: sunder" a sunder; only one stance at a time', () => {
    for (const [key, word] of [['aooDisarm', 'disarm'], ['aooSunder', 'sunder']] as const) {
      const st = duel(3);
      st.turnIdx = st.order.indexOf('g1');
      let s = act(st, { type: 'toggle', key: 'aooTrip', value: true });
      s = act(s, { type: 'toggle', key, value: true });
      expect(s.combatants.g1.toggles.aooTrip).toBe(false);
      s.turnIdx = s.order.indexOf('g2');
      s.turn = { actorId: 'g2', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
      const s2 = act(s, { type: 'move', path: [{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 }] });
      expect(mechOf(s2, s.log.length).some((l) => l.startsWith(`⚡ Attack of opportunity as a ${word}`)), word).toBe(true);
    }
  });
  it('"AoOs: disarm" against a foe with nothing to disarm is a normal attack', () => {
    const st = duel(3);
    st.combatants.g2.sheet!.weapons = [];
    st.combatants.g2.wielded = 'unarmed';
    st.combatants.g1.toggles.aooDisarm = true;
    st.turnIdx = st.order.indexOf('g2');
    st.turn = { actorId: 'g2', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    const s = act(st, { type: 'move', path: [{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 }] });
    const m = mechOf(s, st.log.length);
    expect(m.some((l) => l.startsWith('⚡ Attack of opportunity:'))).toBe(true);
    expect(m.some((l) => l.includes('as a disarm'))).toBe(false);
  });
  it('a trained AI tripper turns on "AoOs: trip"', () => {
    const st = duel(1);
    st.combatants.g1.controller = 'ai';
    st.combatants.g1.toggles.powerAttack = true;
    const seen: string[] = [];
    let s = st;
    for (let i = 0; i < 4; i++) { const a = nextAiAction(s); seen.push(a.type === 'toggle' ? a.key : a.type); if (a.type !== 'toggle') break; s = act(s, a); }
    expect(seen).toContain('aooTrip');
  });
  it('the menu offers the three swaps as full-attack cards', () => {
    const st = duel(1);
    const ids = actionMenu(st).map((e) => e.id);
    for (const m of ['trip', 'disarm', 'sunder']) expect(ids).toContain(`full:${weaponOf(st)}:${m}`);
    const trip = actionMenu(st).find((e) => e.id.endsWith(':trip') && e.id.startsWith('full:'))!;
    expect(trip.targets?.find((t) => t.targetId === 'g2')?.ok).toBe(true);
  });
});
