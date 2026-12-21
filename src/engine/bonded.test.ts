import { describe, expect, it } from 'vitest';
import { act, bondSpells, createBattle, type BattleState } from './combat';
import { ARENAS, type ArenaDef } from './data/arenas';
import { bondCost, newCampaign, newGladiator, setBond } from './campaign';
import { hasFamiliar } from './data/familiars';
import { actionMenu } from './preview';
import type { CharacterSheet } from './types';

// Wizard arcane bond as a bonded object (Core p.78); arena: it must be bought (the weapon made masterwork).
const ARENA = 'bond-lane';
ARENAS[ARENA] = {
  id: ARENA, number: 0, name: ARENA, width: 12, height: 5, colOffset: 0, rowOffset: 0,
  cells: Array.from({ length: 5 }, () => Array.from({ length: 12 }, () => 'floor' as const)),
  starts: { A: [], B: [], beast: [] }, lighting: 'Normal', description: '', rules: [], style: 'stone', approximate: false,
} as ArenaDef;
function bondedWiz(): CharacterSheet {
  const g = newGladiator({ name: 'Wiz', styleId: 'evoker', raceId: 'human', seed: 4 });
  return { ...g, bondedWeapon: 0, weapons: g.weapons.map((w, i) => (i === 0 ? { ...w, mw: true } : w)),
    spells: [['daze'], ['magic_missile', 'magic_missile']], spellbook: [['daze'], ['magic_missile', 'grease', 'sleep']] };
}
function duel(a: CharacterSheet): BattleState {
  const b = newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 9 });
  const st = createBattle({ arenaId: ARENA, seed: 11, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 1 } },
    { sheet: b, team: 'B', controller: 'human', ai: 'brute', pos: { x: 6, y: 1 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('bonded object', () => {
  it('costs the masterwork upgrade (and no familiar comes with it)', () => {
    const st = newCampaign(newGladiator({ name: 'W', styleId: 'evoker', raceId: 'human', seed: 4 }), 'beginner', 1);
    const g = st.gladiator;
    g.gold = 500;
    const gold = g.gold;
    expect(bondCost(st, 0)).toBe(0); // the crossbow is already masterwork
    expect(bondCost(st, 1)).toBe(300);
    setBond(st, 1);
    expect(g.bondedWeapon).toBe(1);
    expect(g.weapons[1].mw).toBe(true);
    expect(gold - g.gold).toBe(300);
    expect(hasFamiliar(g)).toBe(false);
    setBond(st, undefined, g.familiar ?? 'toad');
    expect(g.bondedWeapon).toBeUndefined();
  });
  it('casts one unprepared spellbook spell once a bout', () => {
    const st0 = duel(bondedWiz());
    const ids = bondSpells(st0.combatants.g1).map((k) => k.spell.id);
    expect(ids).toContain('sleep');
    expect(actionMenu(st0).some((e) => e.id === 'cast:sleep:1:bonded')).toBe(true);
    const st = act(st0, { type: 'cast', spell: 'grease', level: 1, point: { x: 6, y: 1 }, bonded: true });
    const c = st.combatants.g1;
    expect(c.bondUses).toBe(0);
    expect(c.slots.filter((s) => s.spell === 'grease')).toEqual([]);
    expect(c.slots.filter((s) => s.spell === 'magic_missile' && !s.used).length).toBe(2);
    expect(bondSpells(c)).toEqual([]);
    expect(st.log.some((l) => /bonded object/.test(l.text))).toBe(true);
  });
  it('casting without the bonded object in hand needs concentration DC 20 + level', () => {
    const st0 = duel(bondedWiz());
    st0.combatants.g1.wielded = 'w1';
    const st = act(st0, { type: 'cast', spell: 'magic_missile', level: 1, target: 'g2' });
    expect(st.log.some((l) => (l.mech ?? []).some((m) => /Bonded object not in hand: .*DC 21/.test(m)))).toBe(true);
  });
});
