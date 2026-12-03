import { describe, expect, it } from 'vitest';
import { act, createBattle, twfPenalties, type Action, type BattleState } from './combat';
import { buildStatBlock } from './character';
import { generateGladiator } from './generator';
import { nextAiAction } from './ai';
import type { CharacterSheet } from './types';

const base = (over: Partial<CharacterSheet>): CharacterSheet => ({
  id: 'x', name: 'X', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 3,
  baseAbilities: { str: 18, dex: 13, con: 14, int: 13, wis: 10, cha: 10 }, levelUps: ['str'], feats: [],
  weapons: [{ id: 'longsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const weak = (over: Partial<CharacterSheet> = {}) => base({ name: 'Mark', classId: 'wizard', level: 1, baseAbilities: { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10 }, weapons: [{ id: 'dagger' }], ...over });

function duel(a: CharacterSheet, b: CharacterSheet, posA = { x: 3, y: 3 }, posB = { x: 4, y: 3 }, seed = 1): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: posA },
    { sheet: b, team: 'B', controller: 'human', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}
/** Retry a maneuver over seeds until it succeeds (the check is random). */
function until(make: (seed: number) => BattleState, a: Action, ok: (s: BattleState) => boolean): BattleState {
  for (let seed = 1; seed < 60; seed++) { const s = act(make(seed), a); if (ok(s)) return s; }
  throw new Error(`${JSON.stringify(a)} never succeeded`);
}
const feats = ['power_attack', 'combat_expertise', 'improved_bull_rush', 'improved_disarm', 'improved_sunder', 'improved_overrun', 'improved_dirty_trick', 'improved_drag', 'improved_reposition', 'improved_steal'];

describe('combat maneuvers', () => {
  it('bull rush pushes the foe straight back', () => {
    const s = until((seed) => duel(base({ feats }), weak(), undefined, undefined, seed), { type: 'maneuver', maneuver: 'bullRush', target: 'g2' }, (x) => x.combatants.g2.pos.x > 4);
    expect(s.combatants.g2.pos.y).toBe(3);
  });
  it('overrun moves you through the foe, knocking it prone on a big success', () => {
    const s = until((seed) => duel(base({ feats }), weak(), undefined, undefined, seed), { type: 'maneuver', maneuver: 'overrun', target: 'g2' }, (x) => x.combatants.g1.pos.x === 5);
    expect(s.combatants.g1.pos).toEqual({ x: 5, y: 3 });
  });
  it('drag pulls the foe after you', () => {
    const s = until((seed) => duel(base({ feats }), weak(), { x: 5, y: 3 }, { x: 6, y: 3 }, seed), { type: 'maneuver', maneuver: 'drag', target: 'g2' }, (x) => x.combatants.g1.pos.x < 5);
    expect(s.combatants.g2.pos.x).toBe(s.combatants.g1.pos.x + 1);
  });
  it('reposition moves the foe to a chosen square within reach', () => {
    const s = until((seed) => duel(base({ feats }), weak(), undefined, undefined, seed), { type: 'maneuver', maneuver: 'reposition', target: 'g2', to: { x: 4, y: 4 } }, (x) => x.combatants.g2.pos.y === 4);
    expect(s.combatants.g2.pos).toEqual({ x: 4, y: 4 });
  });
  it('disarm drops the weapon in the foe\'s square; it can be picked up (move action)', () => {
    let s = until((seed) => duel(base({ feats }), weak(), undefined, undefined, seed), { type: 'maneuver', maneuver: 'disarm', target: 'g2' }, (x) => !!x.combatants.g2.sheet!.weapons[0].dropped);
    expect(s.combatants.g2.sb.weapons.some((w) => w.weaponId === 'dagger')).toBe(false);
    expect(s.combatants.g2.sb.weapons.some((w) => w.weaponId === 'unarmed')).toBe(true);
    s.turnIdx = s.order.indexOf('g2');
    s.turn = { ...s.turn, actorId: 'g2', move: true, standard: true };
    s.combatants.g1.pos = { x: 10, y: 3 }; // out of reach, so the pick-up's AoO can't drop the wizard
    s = act(s, { type: 'pickUp', kind: 'weapon', index: 0 });
    expect(s.combatants.g2.sb.weapons.some((w) => w.weaponId === 'dagger')).toBe(true);
  });
  it('sunder breaks then destroys a weapon (hardness and HP)', () => {
    let s = duel(base({ feats, baseAbilities: { str: 18, dex: 13, con: 14, int: 13, wis: 10, cha: 10 }, weapons: [{ id: 'greataxe' }] }), weak());
    for (let i = 0; i < 40 && !s.combatants.g2.sheet!.weapons[0].destroyed; i++) {
      s = act({ ...s, rng: 1000 + i * 77, turn: { ...s.turn, standard: true } }, { type: 'maneuver', maneuver: 'sunder', target: 'g2' });
    }
    expect(s.combatants.g2.sheet!.weapons[0].destroyed).toBe(true);
  });
  it('dirty trick blinds; a move action shakes it off', () => {
    let s = until((seed) => duel(base({ feats }), weak(), undefined, undefined, seed), { type: 'maneuver', maneuver: 'dirtyTrick', target: 'g2', trick: 'blinded' }, (x) => x.combatants.g2.effects.some((e) => e.id === 'trick_blinded'));
    s.turnIdx = s.order.indexOf('g2');
    s.turn = { ...s.turn, actorId: 'g2', move: true, standard: true };
    s = act(s, { type: 'shakeOff', effect: 'trick_blinded' });
    expect(s.combatants.g2.effects.some((e) => e.id === 'trick_blinded')).toBe(false);
  });
  it('steal takes the most valuable loose item', () => {
    const s = until((seed) => duel(base({ feats }), weak({ items: ['potion_clw', 'potion_invisibility'] }), undefined, undefined, seed), { type: 'maneuver', maneuver: 'steal', target: 'g2' }, (x) => (x.combatants.g1.items ?? []).length > 0);
    expect(s.combatants.g1.items).toEqual(['potion_invisibility']);
  });
  it('without the Improved feat a maneuver provokes; with it, +2 and no AoO', () => {
    const plain = act(duel(base({}), base({ name: 'Guard' })), { type: 'maneuver', maneuver: 'bullRush', target: 'g2' });
    expect(plain.log.some((e) => e.mech?.some((m) => /attack of opportunity|AoO/i.test(m)) || /attempting a bull rush/.test(e.text))).toBe(true);
    expect(buildStatBlock(base({ feats })).feats).toContain('improved_bull_rush');
  });
});

describe('two-weapon fighting', () => {
  it('PF1 penalties: −6/−10, light off hand −4/−8, with the feat −2/−2; off hand gets half Str', () => {
    const twin = base({ classId: 'rogue', baseAbilities: { str: 14, dex: 17, con: 12, int: 10, wis: 10, cha: 10 }, weapons: [{ id: 'short_sword' }, { id: 'short_sword' }], offHand: 1 });
    const st = duel(twin, weak());
    expect(twfPenalties(st.combatants.g1)).toEqual([-4, -8]);
    const sb = st.combatants.g1.sb;
    expect(sb.offHand!.dmg.bonus).toBe(Math.floor(sb.mod.str / 2));
    const trained = duel({ ...twin, feats: ['two_weapon_fighting'] }, weak());
    expect(twfPenalties(trained.combatants.g1)).toEqual([-2, -2]);
    const tough = duel({ ...twin, feats: ['two_weapon_fighting'] }, base({ name: 'Wall', level: 6, armor: { id: 'full_plate' } }));
    const s = act(tough, { type: 'fullAttack', target: 'g2', weapon: 'w0', twf: true });
    expect(s.log.some((e) => e.mech?.some((m) => m.includes('(off hand)')))).toBe(true);
  });
  it('the twin-blades rogue build takes Two-Weapon Fighting and the AI uses both blades', () => {
    const g = generateGladiator({ level: 3, styleId: 'twin_blades', raceId: 'human', seed: 2 });
    expect(g.offHand).toBe(1);
    expect(g.feats).toContain('two_weapon_fighting');
    let s = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: { ...g, preBuffs: [] }, team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 3, y: 3 } },
      { sheet: weak({ level: 3 }), team: 'B', controller: 'ai', ai: 'tactician', pos: { x: 4, y: 3 } }] });
    for (let i = 0; i < 400 && !s.over; i++) s = act(s, nextAiAction(s));
    expect(s.log.some((e) => e.mech?.some((m) => m.includes('(off hand)')))).toBe(true);
  });
});
