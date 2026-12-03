import { describe, expect, it } from 'vitest';
import { act, createBattle, fx, type BattleState } from './combat';
import { newGladiator } from './campaign';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { activeRevelations } from './data/oracle';
import { actionMenu } from './preview';
import { nextAiAction } from './ai';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, seed = 3, gap = 1): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'mastermind', pos: { x: 3, y: 3 } },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 3 + gap, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = () => newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 });

describe('Corleth, from his profiler sheet (84653)', () => {
  const cor = forumSheet('corleth');
  const sb = buildStatBlock(cor);

  it('is a level-3 human Whimsy oracle (Deep One, Spirit Guide) with the human +2 on Str, as on his sheet', () => {
    expect(cor.name).toBe('Corleth');
    expect(cor.level).toBe(3);
    expect(cor.mystery).toBe('whimsy');
    expect(cor.curse).toBe('deep_one');
    expect(cor.archetype).toBe('spirit_guide');
    expect(cor.flexibleAbility).toBe('str');
    expect(sb.abilities.str).toBe(19);
    expect(sb.abilities.cha).toBe(16);
    expect(sb.speed).toBe(25); // 30 − 5 (Deep One); a chain shirt doesn't slow
    expect(cor.feats).toEqual(['abundant_revelations', 'power_attack', 'abundant_revelations:2']);
    expect(validateSheet(cor)).toEqual([]);
  });

  it('Spirit Guide: Bonded Spirit replaces the 3rd-level revelation (only Flicker)', () => {
    expect(activeRevelations(cor)).toEqual(['flicker']);
    expect(activeRevelations({ ...cor, archetype: undefined, revelations: ['flicker'] })).toEqual(['flicker']); // only one Whimsy revelation in the game
  });

  it('two-handed morningstar: 1½ × Str to damage and the two-handed Power Attack step', () => {
    const ms = sb.weapons.find((w) => w.weaponId === 'morningstar')!;
    expect(ms.twoHanded).toBe(true);
    expect(ms.paDamagePerStep).toBe(3);
    expect(ms.dmg.bonus - (cor.weapons[0].enh ?? 0)).toBe(6); // Str 19 → +4 × 1.5 = 6, as on his sheet (1d8+6); +enhancement bought with wealth
    const withShield = buildStatBlock({ ...cor, shield: { id: 'heavy_shield' } }).weapons.find((w) => w.weaponId === 'morningstar')!;
    expect(withShield.twoHanded).toBe(false);
  });

  it('Flicker: swift action, invisible 3 rounds, 3 uses (½ level + 2 Abundant Revelations); the next swing breaks it', () => {
    let st = duel(cor, foe());
    expect(st.combatants.g1.revelationUses?.flicker).toBe(3);
    const entry = actionMenu(st).find((e) => e.id === 'flicker')!;
    expect(entry.cost).toBe('swift');
    st = act(st, { type: 'flicker' });
    const me = st.combatants.g1;
    expect(fx(me, 'invisible')).toBe(true);
    expect(me.revelationUses?.flicker).toBe(2);
    expect(st.turn.swift).toBe(false);
    expect(st.turn.standard).toBe(true);
    expect(() => act(st, { type: 'flicker' })).toThrow();
    st = act(st, { type: 'attack', target: 'g2', weapon: me.wielded });
    expect(fx(st.combatants.g1, 'invisible')).toBe(false);
    expect(st.log.some((l) => (l.mech ?? []).some((m) => m.includes('becomes visible')))).toBe(true);
  });

  it('the AI flickers before swinging at a foe in reach', () => {
    const st = duel(cor, foe());
    st.combatants.g1.controller = 'ai';
    expect(nextAiAction(st).type).toBe('flicker');
  });
});
