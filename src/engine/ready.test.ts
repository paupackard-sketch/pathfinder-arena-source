// Readied actions (Core p.203) with the forum council's rulings (Mechanics thread): a readied action goes off before
// the foe's move goes on, the foe may then finish moving; against an invisible foe it goes off after; only movement
// sets it off; the readier keeps their initiative.
import { describe, expect, it } from 'vitest';
import { act, createBattle, IllegalAction, type BattleState } from './combat';
import { actionMenu } from './preview';
import { generateGladiator } from './generator';
import type { CharacterSheet } from './types';

const fighter = (over: Partial<CharacterSheet> = {}): CharacterSheet => ({
  id: 'x', name: 'Brakka', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 4,
  baseAbilities: { str: 18, dex: 13, con: 14, int: 10, wis: 10, cha: 10 }, levelUps: ['str'], feats: [],
  weapons: [{ id: 'longsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const mover = () => fighter({ name: 'Mark', weapons: [{ id: 'dagger' }] });

function duel(a: CharacterSheet, b: CharacterSheet, seed = 1, pa = { x: 3, y: 3 }, pb = { x: 9, y: 3 }): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: pa },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: pb },
  ] });
  return turnOf(st, 'g1');
}
function turnOf(st: BattleState, id: string): BattleState {
  st.turnIdx = st.order.indexOf(id);
  st.turn = { actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}
const mechOf = (s: BattleState, from: number) => s.log.slice(from).flatMap((e) => e.mech ?? []);
const walk = (st: BattleState) => act(turnOf(st, 'g2'), { type: 'move', path: [{ x: 9, y: 3 }, { x: 8, y: 3 }, { x: 7, y: 3 }, { x: 6, y: 3 }, { x: 5, y: 3 }, { x: 4, y: 3 }] });

describe('readied actions', () => {
  it('Ready an attack is a standard action and the menu offers it', () => {
    const st = duel(fighter(), mover());
    expect(actionMenu(st).find((e) => e.id === 'ready:attack')?.available).toBe(true);
    const s = act(st, { type: 'ready', what: 'attack' });
    expect(s.turn.standard).toBe(false);
    expect(s.combatants.g1.readied).toMatchObject({ kind: 'attack' });
  });

  it('goes off when a foe moves within reach, before the rest of their move; the foe then finishes moving', () => {
    const st = act(duel(fighter(), mover()), { type: 'ready', what: 'attack' });
    const from = st.log.length;
    const s = walk(st);
    const m = mechOf(s, from);
    const at = m.findIndex((l) => l.startsWith('⏱ Readied action'));
    expect(at).toBeGreaterThanOrEqual(0);
    expect(s.combatants.g1.readied).toBeUndefined();
    // the attack happened when the mover first came within reach (x 4), and they still ended their move there
    if (s.combatants.g2.hp > 0) expect(s.combatants.g2.pos).toEqual({ x: 4, y: 3 });
  });

  it('only fires once, and lapses unused at the readier\'s next turn', () => {
    const st = act(duel(fighter(), mover(), 1, { x: 3, y: 3 }, { x: 15, y: 3 }), { type: 'ready', what: 'attack' });
    const s = act(turnOf(st, 'g2'), { type: 'move', path: [{ x: 15, y: 3 }, { x: 14, y: 3 }] }); // far away: nothing
    expect(s.combatants.g1.readied).toBeDefined();
    const s2 = act(s, { type: 'endTurn' });
    // the order may put another fighter first; run end turns until g1 acts again
    let s3 = s2;
    for (let i = 0; i < 4 && s3.turn.actorId !== 'g1'; i++) s3 = act(s3, { type: 'endTurn' });
    expect(s3.combatants.g1.readied).toBeUndefined();
    expect(s3.log.some((e) => /readied attack lapses unused/.test(e.text))).toBe(true);
  });

  it('against an invisible mover it goes off after their move (council ruling)', () => {
    const st = act(duel(fighter(), mover()), { type: 'ready', what: 'attack' });
    st.combatants.g2.effects.push({ id: 'invisible', name: 'Invisibility', source: 'test', mods: [], rounds: 10, total: 10, flags: { invisible: true } });
    const from = st.log.length;
    const s = walk(st);
    const m = mechOf(s, from);
    const shot = s.log.slice(from).findIndex((e) => (e.mech ?? []).some((l) => l.startsWith('⏱ Readied action, after the invisible')));
    const moved = s.log.slice(from).findIndex((e) => (e.mech ?? []).some((l) => l.startsWith('Move:')));
    expect(m.some((l) => l.startsWith('⏱ Readied action, after the invisible'))).toBe(true);
    expect(shot).toBeGreaterThan(moved);
  });

  it('a readied spell goes off at a foe who moves within range, and spends its slot only then', () => {
    const wiz = { ...generateGladiator({ level: 3, styleId: 'evoker', seed: 2 }), weapons: [{ id: 'dagger' }], preBuffs: [] };
    const st = duel(wiz, mover(), 1, { x: 3, y: 3 }, { x: 12, y: 3 });
    const entry = actionMenu(st).find((e) => e.id.startsWith('ready:spell:magic_missile:'));
    expect(entry, 'menu offers Ready Magic Missile').toBeDefined();
    const level = +entry!.id.split(':')[3];
    const unused = () => st.combatants.g1.slots.filter((k) => k.spell === 'magic_missile' && !k.used).length;
    const before = unused();
    const s = act(st, { type: 'ready', what: 'spell', spell: 'magic_missile', level });
    expect(s.combatants.g1.slots.filter((k) => k.spell === 'magic_missile' && !k.used).length).toBe(before);
    const s2 = act(turnOf(s, 'g2'), { type: 'move', path: [{ x: 12, y: 3 }, { x: 11, y: 3 }] });
    expect(mechOf(s2, s.log.length).some((l) => l.startsWith('⏱ Readied action'))).toBe(true);
    expect(s2.combatants.g1.slots.filter((k) => k.spell === 'magic_missile' && !k.used).length).toBe(before - 1);
  });

  it('only a spell aimed at one foe can be readied', () => {
    const st = duel(fighter(), mover());
    expect(() => act(st, { type: 'ready', what: 'spell', spell: 'burning_hands', level: 1 })).toThrow(IllegalAction);
  });
});
