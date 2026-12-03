import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { FEATS, meetsPrereq } from './data/feats';
import { rollSave } from './magic';
import { Rng } from './rng';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, posB = { x: 4, y: 3 }, seed = 3): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'human', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = (seed = 2) => newGladiator({ name: `Foe${seed}`, styleId: 'brute', raceId: 'human', seed });
const swash = (level: number) => generateGladiator({ level, styleId: 'fencer', raceId: 'human', seed: 6, name: 'Rafe' });

describe('swashbuckler', () => {
  it('unlocks at 15 wins; finesse with a rapier; Cha for combat-feat Int prerequisites; nimble, initiative, weapon training', () => {
    expect(unlockedClasses(14)).not.toContain('swashbuckler');
    expect(unlockedClasses(15)).toContain('swashbuckler');
    const s1 = buildStatBlock(swash(1));
    const rapier = s1.weapons.find((w) => w.weaponId === 'rapier')!;
    expect(rapier.bonus).toBe(1 + s1.mod.dex + (swash(1).weapons[0].mw ? 1 : 0) + (s1.feats.includes('weapon_focus:rapier') ? 1 : 0)); // Dex, not Str
    expect(meetsPrereq(FEATS.combat_expertise, { abilities: { ...s1.abilities, int: 10, cha: 16 }, bab: 1, feats: [], fighterLevel: 0, level: 1, classId: 'swashbuckler' })).toBe(true);
    const s3 = buildStatBlock(swash(3)), s5 = buildStatBlock(swash(5));
    expect(s3.ac.dodge).toBeGreaterThanOrEqual(1); // nimble
    expect(s3.init).toBe(s3.mod.dex + 2 + (s3.feats.includes('improved_initiative') ? 4 : 0));
    expect(s5.weapons.find((w) => w.weaponId === 'rapier')!.critRange).toBe(15); // 18-20 doubled
    expect(validateSheet(swash(4))).toEqual([]);
    expect(validateSheet(forumSheet('willem'))).toEqual([]);
  });

  it('opportune parry: a declared parry spends panache and an AoO; a parried blow misses and may be riposted', () => {
    let parries = 0, ripostes = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let b = duel(foe(), swash(3), { x: 4, y: 3 }, seed); // the foe (g1) attacks the swashbuckler (g2)
      const p0 = b.combatants.g2.panache!, a0 = b.combatants.g2.aooLeft;
      b = act(b, { type: 'attack', target: 'g2', weapon: b.combatants.g1.wielded });
      const sw = b.combatants.g2;
      if (sw.panache! < p0) {
        expect(sw.aooLeft).toBe(a0 - 1); // the parry uses one attack of opportunity (Combat Reflexes gives more)
        if (b.log.some((l) => l.mech?.some((m) => m.includes('PARRIED')))) parries++;
        if (b.log.some((l) => /riposte/i.test(l.text))) ripostes++;
      }
    }
    expect(parries).toBeGreaterThan(0);
    expect(ripostes).toBeGreaterThan(0);
  });

  it('precise strike adds level damage with panache (doubled for 1 panache); charmed life adds Cha to a likely-failed save', () => {
    let b = duel(swash(4), foe());
    const pan = b.combatants.g1.panache!;
    b = act(b, { type: 'preciseDouble' });
    expect(b.combatants.g1.panache).toBe(pan - 1);
    b = act(b, { type: 'attack', target: 'g2', weapon: b.combatants.g1.wielded });
    const hitLog = b.log.find((l) => l.mech?.some((m) => m.includes('precise strike')));
    if (hitLog) expect(hitLog.mech!.some((m) => m.includes('+8 (doubled'))).toBe(true);
    // charmed life: a hard save gets + Cha, once per round
    const s = duel(swash(2), foe());
    const c = s.combatants.g1;
    const before = c.charmedLeft!;
    const line = rollSave(s, new Rng(1), c, 'will', 30).line;
    expect(line).toContain('charmed life');
    expect(c.charmedLeft).toBe(before - 1);
    expect(rollSave(s, new Rng(2), c, 'will', 30).line).not.toContain('charmed life'); // immediate action already used this round
  });

  it('AI swashbucklers finish their bouts', () => {
    for (let i = 0; i < 6; i++) {
      let b = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 20 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: generateGladiator({ level: 1 + i, styleId: i % 2 ? 'knife_dancer' : 'fencer', seed: 3 + i }), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 40 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !b.over; k++) b = act(b, nextAiAction(b));
      expect(b.over).toBeTruthy();
    }
  }, 60000);
});
