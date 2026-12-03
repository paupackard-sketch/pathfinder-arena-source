import { describe, expect, it } from 'vitest';
import { act, createBattle, cmbFor, cmdFor, IllegalAction, type BattleState } from './combat';
import { generateGladiator } from './generator';
import { LION } from './data/monsters';
import { monsterStatBlock } from './character';
import type { CharacterSheet } from './types';

const wrestler = () => generateGladiator({ level: 4, styleId: 'wrestler', raceId: 'human', seed: 4, name: 'Grappler' });
const mage = (): CharacterSheet => ({ ...generateGladiator({ level: 4, styleId: 'evoker', raceId: 'elf', seed: 9, name: 'Mage' }), preBuffs: [] });

function setup(seed: number): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: wrestler(), team: 'A', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
    { sheet: mage(), team: 'B', controller: 'human', ai: 'tactician', pos: { x: 5, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}
const giveTurn = (st: BattleState, id: string) => { st.turnIdx = st.order.indexOf(id); st.turn = { actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false }; };

describe('grapple', () => {
  it('Improved Grapple: +2, unarmed (two free hands), no AoO; success links both and blocks movement', () => {
    let st = setup(1);
    const { parts } = cmbFor(st.combatants.g1, 'grapple');
    expect(parts.some((p) => p.label === 'Improved Grapple')).toBe(true);
    expect(parts.some((p) => p.label === 'no two free hands')).toBe(false);
    for (let seed = 1; seed < 30; seed++) {
      st = setup(seed);
      st = act(st, { type: 'grapple', target: 'g2' });
      expect(st.log.some((e) => e.mech?.some((m) => m.startsWith('AoO')))).toBe(false);
      if (!st.combatants.g1.grapple) continue;
      expect(st.combatants.g2.grapple?.role).toBe('target');
      expect(st.combatants.g2.effects.some((e) => e.id === 'grappled')).toBe(true);
      giveTurn(st, 'g2');
      expect(() => act(st, { type: 'move', path: [{ x: 5, y: 3 }, { x: 6, y: 3 }] })).toThrow(IllegalAction);
      return;
    }
    throw new Error('never grappled');
  });

  it('pin: pinned target loses Dex, −4 AC, can only escape; one escape frees fully', () => {
    for (let seed = 1; seed < 60; seed++) {
      let st = setup(seed);
      st = act(st, { type: 'grapple', target: 'g2' });
      if (!st.combatants.g1.grapple) continue;
      giveTurn(st, 'g1');
      const acBefore = st.combatants.g2.sb.ac.base;
      st = act(st, { type: 'grappleAction', mode: 'pin' });
      if (!st.combatants.g2.grapple?.pinned) continue;
      expect(st.combatants.g2.sb.ac.base).toBe(acBefore - 4);
      expect(st.combatants.g2.effects.some((e) => e.id === 'pinned' && e.flags?.deniedDex)).toBe(true);
      expect(st.combatants.g2.effects.some((e) => e.id === 'grappled')).toBe(false); // don't stack
      giveTurn(st, 'g2');
      expect(() => act(st, { type: 'cast', spell: 'magic_missile', level: 1, target: 'g1' })).toThrow(/pinned/);
      // keep trying to escape across turns
      for (let i = 0; i < 20 && st.combatants.g2.grapple; i++) { giveTurn(st, 'g2'); st = act(st, { type: 'escape' }); }
      expect(st.combatants.g2.grapple).toBeUndefined();
      expect(st.combatants.g1.grapple).toBeUndefined();
      return;
    }
    throw new Error('never pinned');
  });

  it('casting while grappled needs concentration DC 10 + grappler CMB + spell level', () => {
    for (let seed = 1; seed < 30; seed++) {
      let st = setup(seed);
      st = act(st, { type: 'grapple', target: 'g2' });
      if (!st.combatants.g1.grapple) continue;
      giveTurn(st, 'g2');
      st = act(st, { type: 'cast', spell: 'magic_missile', level: 1, target: 'g1' });
      const line = st.log.flatMap((e) => e.mech ?? []).find((m) => m.startsWith('Casting while grappled'));
      expect(line).toContain(`DC ${10 + st.combatants.g1.sb.cmb + 1}`);
      return;
    }
    throw new Error('never grappled');
  });

  it('lion: grab on a bite hit (+4), then maintains and rakes', () => {
    const lion = monsterStatBlock(LION);
    expect(lion.naturals[0].weaponId).toBe('bite');
    for (let seed = 1; seed < 80; seed++) {
      let st = createBattle({ arenaId: 'colosseum', seed, settings: { lion: true, autoAoO: true }, fighters: [
        { sheet: mage(), team: 'A', controller: 'human', ai: 'tactician', pos: { x: 10, y: 12 } },
        { sheet: wrestler(), team: 'B', controller: 'human', ai: 'tactician', pos: { x: 2, y: 8 } },
      ] });
      st.round = 2; st.combatants.lion.dormantUntilRound = undefined;
      st.combatants.lion.pos = { x: 10, y: 13 };
      giveTurn(st, 'lion');
      expect(cmbFor(st.combatants.lion, 'grapple').parts.some((p) => p.label === 'grab')).toBe(true);
      st = act(st, { type: 'fullAttack', target: 'g1', weapon: 'n0' });
      if (!st.combatants.lion.grapple) continue;
      giveTurn(st, 'lion');
      st = act(st, { type: 'grappleAction', mode: 'damage' });
      const rake = st.log.some((e) => e.mech?.some((m) => m.startsWith('Rake')));
      if (!st.combatants.lion.grapple && !rake) continue; // maintain failed
      expect(rake).toBe(true);
      return;
    }
    throw new Error('lion never grabbed');
  });

  it('CMD vs grapple includes Improved Grapple +2', () => {
    const st = setup(1);
    const w = st.combatants.g1;
    expect(cmdFor(w, 'grapple').cmd).toBe(cmdFor(w, 'trip').cmd - w.sb.cmdTripBonus + 2);
  });
});
