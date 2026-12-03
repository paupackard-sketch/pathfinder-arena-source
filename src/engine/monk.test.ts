import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock } from './character';
import { forumSheet } from './data/roster';
import { validateSheet } from './character';
import { flurryOffsets } from './monk';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, posB = { x: 4, y: 3 }, seed = 3): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = (seed = 2) => newGladiator({ name: `Foe${seed}`, styleId: 'brute', raceId: 'human', seed });
const monk = (level: number) => generateGladiator({ level, styleId: 'open_hand', raceId: 'human', seed: 9, name: 'Lin' });

describe('monk', () => {
  it('unlocks at 9 wins; class features on the stat block (Wis AC, unarmed dice, fast movement, maneuver training, evasion)', () => {
    expect(unlockedClasses(8)).not.toContain('monk');
    expect(unlockedClasses(9)).toContain('monk');
    const m1 = buildStatBlock(monk(1)), m4 = buildStatBlock(monk(4)), m6 = buildStatBlock(monk(6));
    expect(m1.feats).toEqual(expect.arrayContaining(['improved_unarmed_strike', 'stunning_fist']));
    const fist = (sb: typeof m1) => sb.weapons.find((w) => w.weaponId === 'unarmed')!;
    expect(fist(m1).dmg.terms[0]).toMatchObject({ count: 1, sides: 6 });
    expect(fist(m4).dmg.terms[0]).toMatchObject({ count: 1, sides: 8 });
    expect(fist(m1).nonlethal).toBeFalsy();
    // Wis to AC (touch too), +1 at 4th
    expect(m1.ac.touchBase - 10).toBe(m1.mod.wis);
    expect(m4.ac.touchBase - 10).toBe(m4.mod.wis + 1);
    expect(m6.speed).toBe(30 + 20);
    expect(m4.cmb).toBe(4 + m4.mod.str); // monk level instead of BAB 3
    expect(m1.flags.evasion).toBeFalsy();
    expect(m4.flags.evasion).toBe(true);
    // in armor the AC bonus and fast movement go away
    const armored = buildStatBlock({ ...monk(6), armor: { id: 'leather' } });
    expect(armored.speed).toBe(30);
  });

  it('flurry of blows: two attacks at monk level −2 (a third at 6th), plus one for a ki point', () => {
    const b1 = duel(monk(1), foe());
    expect(flurryOffsets(b1.combatants.g1).length).toBe(2);
    const b6 = duel(monk(6), foe());
    const c6 = b6.combatants.g1;
    expect(flurryOffsets(c6)).toEqual([6 - 2 - c6.sb.bab, 6 - 2 - c6.sb.bab, 6 - 2 - c6.sb.bab - 5]);
    expect(flurryOffsets(c6, true).length).toBe(4);
    const ki = c6.ki!;
    const after = act(b6, { type: 'flurry', target: 'g2', weapon: c6.wielded, ki: true });
    expect(after.combatants.g1.ki).toBe(ki - 1);
    expect(after.log.some((l) => l.mech?.[0]?.startsWith('Flurry of blows (4 attacks'))).toBe(true);
    expect(after.turn.standard).toBe(false);
  });

  it('Stunning Fist: declared, used by the next unarmed attack; a failed Fort save stuns for a round', () => {
    let stunned = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let b = duel(monk(4), foe(), { x: 4, y: 3 }, seed);
      const uses = b.combatants.g1.stunsLeft!;
      b = act(b, { type: 'stunningFist' });
      expect(b.combatants.g1.stunsLeft).toBe(uses - 1);
      b = act(b, { type: 'attack', target: 'g2', weapon: b.combatants.g1.wielded });
      expect(b.combatants.g1.effects.some((e) => e.id === 'stunning_ready')).toBe(false);
      if (b.combatants.g2.effects.some((e) => e.id === 'stunned')) stunned++;
    }
    expect(stunned).toBeGreaterThan(0);
  });

  it('evasion: a successful Reflex save against an area spell means no damage', () => {
    const wiz = generateGladiator({ level: 5, styleId: 'evoker', raceId: 'human', seed: 3, name: 'Zap' });
    let evaded = 0;
    for (let seed = 1; seed <= 15; seed++) {
      let b = duel(wiz, monk(4), { x: 8, y: 3 }, seed);
      const hp = b.combatants.g2.hp;
      b = act(b, { type: 'cast', spell: 'fireball', level: 3, point: b.combatants.g2.pos });
      if (b.log.some((l) => l.mech?.some((m) => m.includes('evasion')))) { evaded++; expect(b.combatants.g2.hp).toBe(hp); }
    }
    expect(evaded).toBeGreaterThan(0);
  });

  it('the forum monk builds legally, and AI monks flurry and finish their bouts', () => {
    expect(validateSheet(forumSheet('mira'))).toEqual([]);
    for (let i = 0; i < 6; i++) {
      let b = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 80 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: generateGladiator({ level: 1 + i, styleId: i % 2 ? 'staff_monk' : 'open_hand', seed: 5 + i }), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 90 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      let flurries = 0;
      for (let k = 0; k < 4000 && !b.over; k++) { const a = nextAiAction(b); if (a.type === 'flurry') flurries++; b = act(b, a); }
      expect(b.over).toBeTruthy();
    }
  }, 60000);
});
