import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState, type Cue } from '../engine/combat';
import { SPELLS } from '../engine/data/spells';
import type { CharacterSheet, Pos } from '../engine/types';
import { flightLook, fxFor, fxLength, spellLook, weaponGlow } from './battleEffects';

const A: Pos = { x: 2, y: 2 }, B: Pos = { x: 6, y: 2 };
const posOf = (id: string) => (id === 'a' ? A : id === 'b' ? B : undefined);
const q = (c: Partial<Cue>): Cue => ({ id: 1, by: 'a', kind: 'melee', ...c });

describe('battle effects (BATTLE_VISUALS_PLAN B1)', () => {
  it('gives every spell an effect, at a target, an area or the caster', () => {
    for (const s of Object.values(SPELLS)) {
      const cue = s.area ? q({ kind: 'cast', spell: s.id, point: B, squares: [B, { x: 7, y: 2 }] }) : q({ kind: 'cast', spell: s.id, target: s.who === 'self' || s.range === 'personal' ? 'a' : 'b' });
      const parts = fxFor(cue, posOf);
      expect(parts.length, s.id).toBeGreaterThan(0);
      expect(fxLength(parts), s.id).toBeLessThan(2000);
      for (const p of parts) expect(p.palette.length, s.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('picks the look from the spell data', () => {
    expect(spellLook(SPELLS.fireball).style).toBe('flame');
    expect(spellLook(SPELLS.ray_of_frost).style).toBe('frost');
    expect(spellLook(SPELLS.cure_light_wounds).style).toBe('glow');
    expect(spellLook(SPELLS.sleep).style).toBe('swirl');
    expect(spellLook(SPELLS.grease).style).toBe('slick');
    expect(spellLook(SPELLS.stinking_cloud).style).toBe('cloud');
  });

  it('flies a projectile for ranged attacks, by weapon', () => {
    expect(flightLook('longbow')).toBe('arrow');
    expect(flightLook('light_crossbow')).toBe('bolt');
    expect(flightLook('sling')).toBe('stone');
    expect(flightLook('javelin')).toBe('javelin');
    expect(flightLook('dagger')).toBe('spin');
    const parts = fxFor(q({ kind: 'ranged', target: 'b', use: 'shortbow' }), posOf);
    expect(parts).toMatchObject([{ style: 'arrow', from: A, to: B }]);
  });

  it('throws bombs and flasks on an arc and bursts where they land', () => {
    expect(fxFor(q({ kind: 'ranged', target: 'b', use: 'bomb:fire' }), posOf).map((p) => p.style)).toEqual(['flask', 'flame']);
    expect(fxFor(q({ kind: 'ranged', target: 'b', use: 'thrown', item: 'tanglefoot_bag' }), posOf).map((p) => p.style)).toEqual(['flask', 'glue']);
    const [fly, land] = fxFor(q({ kind: 'ranged', target: 'b', use: 'bomb:acid' }), posOf);
    expect(land.delay).toBe(fly.delay + fly.dur);
  });

  it('shows potions as bubbles and smoke as a cloud, a melee hit as a slash', () => {
    expect(fxFor(q({ kind: 'item', item: 'potion_clw', spell: 'cure_light_wounds' }), posOf).map((p) => p.style)).toEqual(['bubbles', 'glow']);
    expect(fxFor(q({ kind: 'item', item: 'smokestick', squares: [A, B] }), posOf)[0]).toMatchObject({ style: 'cloud', squares: [A, B] });
    expect(fxFor(q({ kind: 'melee', target: 'b', use: 'longsword' }), posOf)[0]).toMatchObject({ style: 'slash', squares: [B] });
  });

  it('draws nothing for someone it cannot place (a hidden foe)', () => {
    expect(fxFor(q({ by: 'ghost', kind: 'ranged', target: 'b', use: 'longbow' }), posOf)).toEqual([]);
  });
});

describe('engine cues carry what was used (display only)', () => {
  const sheet = (o: Partial<CharacterSheet>): CharacterSheet => ({
    id: 'x', name: 'X', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 5,
    baseAbilities: { str: 14, dex: 14, con: 14, int: 18, wis: 12, cha: 10 }, levelUps: ['int'], feats: [],
    weapons: [{ id: 'longbow' }], gold: 0, portrait: { hue: 0, glyph: 'x' }, xp: 0, record: { wins: 0, losses: 0 }, ...o,
  });
  const duel = (a: CharacterSheet): BattleState => {
    const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 1, y: 1 } },
      { sheet: sheet({ name: 'Foe' }), team: 'B', controller: 'human', ai: 'tactician', pos: { x: 12, y: 3 } },
    ] });
    st.turnIdx = st.order.indexOf('g1');
    st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    return st;
  };
  it('a fireball cue names the spell, its point and squares', () => {
    const st = duel(sheet({ classId: 'wizard', flexibleAbility: 'int', weapons: [{ id: 'quarterstaff' }], spells: [[], [], [], ['fireball']] }));
    const s2 = act(st, { type: 'cast', spell: 'fireball', level: 3, point: { x: 12, y: 3 } });
    const c = s2.cues!.at(-1)!;
    expect(c).toMatchObject({ kind: 'cast', spell: 'fireball', point: { x: 12, y: 3 } });
    expect(c.squares!.length).toBeGreaterThan(4);
  });
  it('an arrow cue names the weapon', () => {
    const st = duel(sheet({}));
    const s2 = act(st, { type: 'attack', target: 'g2', weapon: st.combatants.g1.wielded });
    expect(s2.cues!.at(-1)).toMatchObject({ kind: 'ranged', use: 'longbow', target: 'g2' });
  });
});

describe('magic weapons glow (BATTLE_VISUALS_PLAN B5)', () => {
  const fighter = (name: string, effects: { mods: { target: string; value: number }[] }[] = [], kind = 'melee') =>
    ({ wielded: 'w0', effects, sb: { weapons: [{ key: 'w0', name, weaponId: 'longsword', kind }] } }) as unknown as import('../engine/combat').Combatant;
  it('a plain weapon does not glow; a +N weapon glows pale blue by its bonus', () => {
    expect(weaponGlow(fighter('Longsword'))).toBeUndefined();
    expect(weaponGlow(fighter('+2 Longsword'))).toMatchObject({ level: 2, source: 'weapon' });
  });
  it('Magic Weapon or the arcane pool glows violet, at the higher bonus', () => {
    expect(weaponGlow(fighter('Longsword', [{ mods: [{ target: 'weaponEnh', value: 1 }] }]))).toMatchObject({ level: 1, source: 'magic' });
    expect(weaponGlow(fighter('+2 Longsword', [{ mods: [{ target: 'weaponEnhPool', value: 2 }] }]))).toMatchObject({ level: 2, source: 'magic' });
    expect(weaponGlow(fighter('Longbow', [{ mods: [{ target: 'weaponEnhPool', value: 2 }] }], 'ranged'))).toBeUndefined(); // the pool is melee only
  });
});
