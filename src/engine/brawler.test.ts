import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { FEATS, meetsPrereq } from './data/feats';
import { canFlurry, flurryOffsets, knockoutDC } from './monk';
import { actionMenu } from './preview';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, seed = 3, posB = { x: 4, y: 3 }): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const pit = (level: number, seed = 9) => generateGladiator({ level, styleId: 'pit_fighter', raceId: 'human', seed, name: 'Brock' });
const mauler = (level: number, seed = 9) => generateGladiator({ level, styleId: 'mauler', raceId: 'human', seed, name: 'Grub' });
const foe = (level = 4, seed = 2) => generateGladiator({ level, styleId: 'sword_board', raceId: 'human', seed, name: `Foe${seed}` });
const fist = (c: { sb: ReturnType<typeof buildStatBlock> }) => c.sb.weapons.find((w) => w.weaponId === 'unarmed')!;

describe('brawler', () => {
  it('unlocks at 11 wins, after the monk', () => {
    expect(unlockedClasses(10)).not.toContain('brawler');
    expect(unlockedClasses(11)).toContain('brawler');
    expect(unlockedClasses(11)).toContain('monk');
  });

  it('stat block: free Improved Unarmed Strike, unarmed 1d6 then 1d8 at 4th, +1 dodge AC at 4th in light or no armor', () => {
    const b1 = buildStatBlock(pit(1)), b4 = buildStatBlock(pit(4));
    expect(b1.feats).toContain('improved_unarmed_strike');
    const u = (sb: typeof b1) => sb.weapons.find((w) => w.weaponId === 'unarmed')!;
    expect(u(b1).dmg.terms[0]).toMatchObject({ count: 1, sides: 6 });
    expect(u(b4).dmg.terms[0]).toMatchObject({ count: 1, sides: 8 });
    expect(u(b1).nonlethal).toBeFalsy();
    // Same sheet a level lower: the AC bonus is the only dodge difference.
    const s4 = pit(4);
    const dodge = (s: CharacterSheet) => buildStatBlock(s).ac.dodge;
    expect(dodge(s4) - dodge({ ...s4, level: 3 })).toBe(1);
    // Not in medium armor, and a mutagenic mauler trades it away.
    expect(dodge({ ...s4, armor: { id: 'breastplate' } })).toBe(dodge({ ...s4, level: 3 }));
    expect(dodge({ ...s4, archetype: 'mutagenic_mauler' })).toBe(dodge({ ...s4, level: 3 }));
  });

  it("brawler's flurry: from 2nd level, two attacks at −2; three at BAB 6 (−2/−7/−2), full-round", () => {
    const b1 = duel(pit(1), foe(1));
    expect(canFlurry(b1.combatants.g1, b1.combatants.g2, fist(b1.combatants.g1)).ok).toBe(false);
    expect(actionMenu(b1).some((e) => e.id.startsWith('flurry:'))).toBe(false);
    const b2 = duel(pit(2), foe(2));
    expect(flurryOffsets(b2.combatants.g1)).toEqual([-2, -2]);
    expect(actionMenu(b2).find((e) => e.id === 'flurry:plain')?.label).toMatch(/^Brawler's flurry \(2 attacks\)/);
    const b6 = duel(pit(6), foe(6));
    expect(b6.combatants.g1.sb.bab).toBe(6);
    expect(flurryOffsets(b6.combatants.g1)).toEqual([-2, -7, -2]);
    const after = act(b6, { type: 'flurry', target: 'g2', weapon: fist(b6.combatants.g1).key });
    expect(after.log.some((l) => l.mech?.[0]?.startsWith("Brawler's flurry (3 attacks"))).toBe(true);
    expect(after.turn.standard).toBe(false);
    expect(after.turn.move).toBe(false);
  });

  it('Knockout (4th, once per bout): a damaging hit forces a Fort save or the foe is knocked out 1d6 rounds', () => {
    let kos = 0, saves = 0, misses = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let b = duel(pit(4), foe(4), seed);
      const g1 = b.combatants.g1;
      expect(g1.knockoutsLeft).toBe(1);
      b = act(b, { type: 'knockout' });
      expect(b.combatants.g1.knockoutsLeft).toBe(0);
      expect(b.turn.standard).toBe(true); // declaring is free
      expect(() => act(b, { type: 'knockout' })).toThrow();
      b = act(b, { type: 'attack', target: 'g2', weapon: fist(b.combatants.g1).key });
      expect(b.combatants.g1.effects.some((e) => e.id === 'knockout_ready')).toBe(false);
      const lines = b.log.flatMap((l) => l.mech ?? []);
      const ko = b.combatants.g2.effects.find((e) => e.name === 'Knocked out');
      if (lines.some((m) => m.includes('Knockout wasted'))) { misses++; expect(ko).toBeUndefined(); continue; }
      const line = lines.find((m) => m.includes('↳ Knockout:'));
      if (!line) continue; // the punch itself dropped the foe
      expect(line).toContain(`DC ${knockoutDC(b.combatants.g1)}`);
      if (ko) { kos++; expect(ko.rounds).toBeGreaterThanOrEqual(1); expect(ko.rounds).toBeLessThanOrEqual(6); expect(ko.flags?.saveEachRound).toBe('fort'); }
      else saves++;
    }
    expect(kos).toBeGreaterThan(0);
    expect(saves + misses).toBeGreaterThan(0);
    // Below 4th level there is no knockout.
    expect(duel(pit(3), foe(3)).combatants.g1.knockoutsLeft).toBeUndefined();
  });

  it('martial flexibility: borrows a combat feat for 1 minute as a move action (swift from 6th), 3 + ½ level uses', () => {
    const b = duel(pit(4), foe(4));
    const c = b.combatants.g1;
    expect(c.flexLeft).toBe(3 + 2);
    expect(c.sb.feats).not.toContain('dodge');
    const after = act(b, { type: 'martialFlex', feat: 'dodge' });
    const c2 = after.combatants.g1;
    expect(c2.sb.feats).toContain('dodge');
    expect(c2.sb.ac.dodge).toBe(c.sb.ac.dodge + 1);
    expect(c2.flexLeft).toBe(4);
    expect(after.turn.move).toBe(false);
    expect(after.turn.standard).toBe(true);
    expect(c2.effects.find((e) => e.id === 'martial_flex_dodge')?.rounds).toBe(10);
    expect(() => act(after, { type: 'martialFlex', feat: 'dodge' })).toThrow(/already have/);
    expect(() => act(b, { type: 'martialFlex', feat: 'weapon_focus' })).toThrow();
    // 6th level: one feat as a swift action keeps the move action.
    const b6 = act(duel(pit(6), foe(6)), { type: 'martialFlex', feat: 'combat_expertise' });
    expect(b6.combatants.g1.sb.feats).toContain('combat_expertise');
    expect(b6.turn.swift).toBe(false);
    expect(b6.turn.move).toBe(true);
  });

  it("Brawler's Cunning: Int counts as 13 for combat feats, so an Int-10 brawler can take Combat Expertise", () => {
    const ce = FEATS.combat_expertise;
    const base = { abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, bab: 1, feats: [], fighterLevel: 0, level: 1 };
    expect(meetsPrereq(ce, { ...base, classId: 'brawler' })).toBe(true);
    expect(meetsPrereq(ce, { ...base, classId: 'fighter' })).toBe(false);
    const s = pit(3);
    expect(buildStatBlock(s).abilities.int).toBeLessThan(13);
    expect(validateSheet({ ...s, feats: [...s.feats.slice(0, -1), 'combat_expertise'] })).toEqual([]);
  });

  it('mutagenic mauler: mutagen instead of martial flexibility; beastmorph +10 ft at 4th, +2 melee damage at 6th', () => {
    for (const level of [2, 4, 6]) {
      let b = duel(mauler(level), foe(level));
      const c = b.combatants.g1;
      expect(c.flexLeft).toBeUndefined();
      expect(actionMenu(b).some((e) => e.id.startsWith('flex:'))).toBe(false);
      expect(actionMenu(b).find((e) => e.id === 'mutagen')?.label).toMatch(/^Drink mutagen/);
      const speed = c.sb.speed, str = c.sb.mod.str, dmg = fist(c).dmg.bonus;
      b = act(b, { type: 'mutagen' });
      const m = b.combatants.g1;
      expect(m.mutagenUsed).toBe(true);
      expect(m.sb.speed - speed).toBe(level >= 4 ? 10 : 0);
      expect(fist(m).dmg.bonus - dmg).toBe(m.sb.mod.str - str + (level >= 6 ? 2 : 0));
      expect(() => act(b, { type: 'mutagen' })).toThrow();
    }
    // The pit fighter has no mutagen.
    expect(actionMenu(duel(pit(4), foe(4))).some((e) => e.id === 'mutagen')).toBe(false);
  });

  it('the forum mauler builds legally, and AI brawlers flurry, use their tricks and finish their bouts', () => {
    const t = forumSheet('torvik');
    expect(validateSheet(t)).toEqual([]);
    expect(t.archetype).toBe('mutagenic_mauler');
    expect(t.preBuffs).toContain('mutagen');
    let flurries = 0;
    for (let i = 0; i < 6; i++) {
      let b = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 70 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: generateGladiator({ level: 1 + i, styleId: i % 2 ? 'mauler' : 'pit_fighter', seed: 5 + i }), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 90 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !b.over; k++) { const a = nextAiAction(b); if (a.type === 'flurry') flurries++; b = act(b, a); }
      expect(b.over).toBeTruthy();
    }
    expect(flurries).toBeGreaterThan(0);
  }, 60000);
});
