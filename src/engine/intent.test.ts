import { describe, expect, it } from 'vitest';
import { createBattle, type BattleState } from './combat';
import { interpret } from './intent';
import type { CharacterSheet } from './types';

const base = (over: Partial<CharacterSheet>): CharacterSheet => ({
  id: 'x', name: 'Kael Ironjaw', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 3,
  baseAbilities: { str: 18, dex: 13, con: 14, int: 13, wis: 10, cha: 10 }, levelUps: ['str'], feats: ['power_attack'],
  weapons: [{ id: 'greataxe' }, { id: 'composite_longbow', compositeRating: 2 }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 },
  items: ['potion_clw', 'tanglefoot_bag'], ...over,
});
const wizard = base({ name: 'Mira Vale', classId: 'wizard', flexibleAbility: 'int', baseAbilities: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 10 }, weapons: [{ id: 'dagger' }], spells: [['ray_of_frost'], ['magic_missile', 'grease'], ['web']], feats: [], items: [] });

function duel(a: CharacterSheet, posB = { x: 6, y: 3 }): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: base({ name: 'Brakka the Red', weapons: [{ id: 'longsword' }] }), team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}
const act = (st: BattleState, s: string) => { const i = interpret(st, s); return i.kind === 'action' ? i.action : i; };

describe('free-text commands', () => {
  const st = duel(base({}));
  it('attacks, with the named foe and weapon', () => {
    expect(act(st, 'I swing my greataxe at Brakka')).toMatchObject({ type: 'attack', target: 'g2', weapon: 'w0' });
    expect(act(st, 'hit him with everything I\'ve got')).toMatchObject({ type: 'fullAttack', target: 'g2' });
    expect(act(st, 'I charge the red one')).toMatchObject({ type: 'charge', target: 'g2' });
    expect(act(st, 'shoot him with my bow')).toMatchObject({ type: 'draw', weapon: 'w1' }); // bow not in hand: draw first
  });
  it('maneuvers, items, toggles, turn control', () => {
    expect(act(st, 'trip Brakka')).toMatchObject({ type: 'trip', target: 'g2' });
    expect(act(st, 'shove him back')).toMatchObject({ type: 'maneuver', maneuver: 'bullRush' });
    expect(act(st, 'throw sand in his eyes')).toMatchObject({ type: 'maneuver', maneuver: 'dirtyTrick', trick: 'blinded' });
    expect(act(st, 'try to disarm his sword')).toMatchObject({ type: 'maneuver', maneuver: 'disarm' });
    expect(act(st, 'drink my healing potion')).toMatchObject({ type: 'useItem', item: 'potion_clw' });
    expect(act(st, 'throw the tanglefoot bag at Brakka')).toMatchObject({ type: 'useItem', item: 'tanglefoot_bag', target: 'g2' });
    expect(act(st, 'power attack on')).toMatchObject({ type: 'toggle', key: 'powerAttack', value: true });
    expect(act(st, "I'm done")).toMatchObject({ type: 'endTurn' });
  });
  it('movement: to a square, or toward a foe', () => {
    expect(act(st, 'move to C5')).toMatchObject({ type: 'move' });
    const toward = act(st, 'close in on Brakka');
    expect(toward).toMatchObject({ type: 'move' });
  });
  it('spells: targets, areas and self', () => {
    const w = duel(wizard, { x: 9, y: 3 });
    expect(act(w, 'cast magic missile at Brakka')).toMatchObject({ type: 'cast', spell: 'magic_missile', target: 'g2' });
    expect(act(w, 'I throw a web over the red one')).toMatchObject({ type: 'cast', spell: 'web' });
    expect(act(w, 'cast grease at K4')).toMatchObject({ type: 'cast', spell: 'grease', point: { x: expect.any(Number), y: expect.any(Number) } });
  });
  it('speech stays speech', () => {
    expect(interpret(st, '"You fight like a goblin!"')).toEqual({ kind: 'speech', text: 'You fight like a goblin!' });
    expect(interpret(st, 'The crowd loves me today')).toMatchObject({ kind: 'speech' });
  });
});
