import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { newGladiator } from './campaign';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { activeDomainPowers, domainPowers } from './magic';
import { actionMenu } from './preview';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, seed = 3): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = () => newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 });

describe('Ate, rebuilt from her profiler sheet (62370)', () => {
  const ate = forumSheet('ate');
  it('is a level-4 duergar cleric of Trickery and Love with a two-handed spear, breastplate and no shield', () => {
    expect(ate.level).toBe(4);
    expect(ate.domains).toEqual(['trickery', 'love']);
    expect(ate.channel).toBe('negative');
    expect(ate.weapons[0].id).toBe('spear');
    expect(ate.armor?.id).toBe('breastplate');
    expect(ate.shield).toBeFalsy();
    expect(ate.feats).toContain('improved_initiative');
    const sb = buildStatBlock(ate);
    expect(sb.abilities.wis).toBe(20); // 18 + 2 duergar
    expect(sb.abilities.con).toBe(18); // 15 + 2 duergar + 1 at 4th level (her sheet's choice)
    expect(validateSheet(ate)).toEqual([]);
  });

  it('prepares only spells that exist in the game; Invisibility fills her 2nd-level domain slot', () => {
    const all = (ate.spells ?? []).flat();
    expect(all).toContain('invisibility');
    expect(all).not.toContain('disguise_self');
    expect(all).not.toContain('charm_person');
  });

  it('Copycat: a move action that gives her one mirror image; Adoration never shows in the menu', () => {
    const st = duel(ate, foe());
    const me = st.combatants.g1;
    expect(domainPowers(me).map((p) => p.id)).toEqual(['copycat', 'adoration']);
    expect(activeDomainPowers(me).map((p) => p.id)).toEqual(['copycat']);
    const menu = actionMenu(st);
    expect(menu.some((e) => e.id === 'power:adoration')).toBe(false);
    const entry = menu.find((e) => e.id === 'power:copycat')!;
    expect(entry.cost).toBe('move');
    const s2 = act(st, { type: 'domainPower', power: 'copycat', target: 'g1' });
    const me2 = s2.combatants.g1;
    expect(me2.effects.find((e) => e.id === 'copycat')?.images).toBe(1);
    expect(s2.turn.standard).toBe(true); // only the move action was spent
    expect(me2.powerUses?.copycat).toBe(me.powerUses!.copycat - 1);
  });

  it('Adoration: a foe attacking her must save or lose the attack, at most once per round', () => {
    let thwarted = 0, triggered = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let st = duel(foe(), ate, seed); // the foe (g1) attacks Ate (g2)
      const before = st.combatants.g2.powerUses!.adoration;
      st = act(st, { type: 'attack', target: 'g2', weapon: st.combatants.g1.wielded });
      const used = before - st.combatants.g2.powerUses!.adoration;
      expect(used).toBeLessThanOrEqual(1);
      if (used) triggered++;
      if (st.log.some((l) => (l.mech ?? []).some((m) => m.includes('Adoration')) && (l.mech ?? []).some((m) => m.includes('✘')) && !(l.mech ?? []).some((m) => m.includes('vs AC')))) thwarted++;
    }
    expect(triggered).toBe(30);
    expect(thwarted).toBeGreaterThan(0);
  });
});
