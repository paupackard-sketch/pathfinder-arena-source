import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { newGladiator } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { activeHexes, hexDC } from './data/witch';
import { CLASSES } from './data/classes';
import { planHex } from './magic';
import { actionMenu } from './preview';
import { nextAiAction } from './ai';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, seed = 3, gap = 4): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'mastermind', pos: { x: 3, y: 3 } },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 3 + gap, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = (raceId = 'human') => newGladiator({ name: 'Foe', styleId: 'brute', raceId, seed: 2 });

describe('Witch (APG) and Baba Yaga, from her profiler sheet (61901)', () => {
  const baba = forumSheet('baba_yaga');
  const sb = buildStatBlock(baba);

  it('the witch is a d6 half-BAB Int caster with the wizard spell table, unlocked after the ranger', () => {
    expect(CLASSES.witch.hd).toBe(6);
    expect(CLASSES.witch.unlockWins).toBeGreaterThan(CLASSES.ranger.unlockWins!);
    expect(sb.caster?.stat).toBe('int');
  });

  it('Baba Yaga: level-4 elf witch, Int 20, Trickery patron, compsognathus (+4 initiative), three hexes', () => {
    expect(baba.level).toBe(4);
    expect(sb.abilities.int).toBe(20);
    expect(sb.abilities.con).toBe(14); // 15 − 2 elf + 1 at 4th
    expect(baba.patron).toBe('trickery');
    expect(baba.familiar).toBe('compsognathus');
    expect(activeHexes(baba)).toEqual(['slumber', 'flight', 'agony']);
    expect(sb.init).toBe(3 + 4); // Dex 16 (+3), compsognathus +4; her sheet's +9 adds Reactionary (traits aren't in the game)
    expect(validateSheet(baba)).toEqual([]);
    expect((baba.spells ?? [])[2]).toContain('mirror_image'); // patron spell at 4th
  });

  it('hex DCs: 10 + ½ level + Int (+2 Ability Focus on Slumber) — her sheet’s 20 includes Dreamspeaker (+1), not modelled', () => {
    expect(hexDC(baba, 5, 'slumber')).toBe(19);
    expect(hexDC(baba, 5, 'agony')).toBe(17);
  });

  it('Slumber: standard action, no AoO, 30 ft; once per creature per day; elves are immune to the sleep', () => {
    let asleep = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s2 = act(duel(baba, foe(), seed), { type: 'hex', hex: 'slumber', target: 'g2' });
      expect(s2.turn.standard).toBe(false);
      if (s2.combatants.g2.effects.some((e) => e.id === 'asleep')) asleep++;
      // Can't target the same creature again (no Accursed Hex retry on a failed save)
      if (s2.combatants.g2.hexMarks?.['g1:slumber']?.day) expect(planHex(s2, s2.combatants.g1, 'slumber', s2.combatants.g2).ok).toBe(false);
    }
    expect(asleep).toBeGreaterThan(10);
    const far = duel(baba, foe(), 3, 8);
    expect(planHex(far, far.combatants.g1, 'slumber', far.combatants.g2).ok).toBe(false);
    const elf = act(duel(baba, foe('elf'), 5), { type: 'hex', hex: 'slumber', target: 'g2' });
    expect(elf.combatants.g2.effects.some((e) => e.id === 'asleep')).toBe(false);
  });

  it('Accursed Hex: a foe who saves can be targeted once more, in the next round only', () => {
    let found = false;
    for (let seed = 1; seed <= 40 && !found; seed++) {
      const s2 = act(duel(baba, foe(), seed), { type: 'hex', hex: 'slumber', target: 'g2' });
      const mark = s2.combatants.g2.hexMarks?.['g1:slumber'];
      if (!mark?.retryRound) continue;
      found = true;
      expect(mark.retryRound).toBe(s2.round + 1);
      expect(planHex(s2, s2.combatants.g1, 'slumber', s2.combatants.g2).ok).toBe(false); // not again this round
      expect(planHex({ ...s2, round: s2.round + 1 }, s2.combatants.g1, 'slumber', s2.combatants.g2).ok).toBe(true);
    }
    expect(found).toBe(true);
  });

  it('Agony: Fort or nauseated; in the menu with its DC', () => {
    const st = duel(baba, foe());
    const entry = actionMenu(st).find((e) => e.id === 'hex:agony')!;
    expect(entry.cost).toBe('standard');
    expect(entry.targets?.[0].notes.join(' ')).toMatch(/Fort DC 17/);
    let sick = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s2 = act(duel(baba, foe(), seed), { type: 'hex', hex: 'agony', target: 'g2' });
      if (s2.combatants.g2.effects.some((e) => e.id === 'nauseated')) sick++;
    }
    expect(sick).toBeGreaterThan(0);
  });

  it('Agony: a nauseated target gets a new Fort save each round to end it', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s2 = act(duel(baba, foe(), seed), { type: 'hex', hex: 'agony', target: 'g2' });
      const n = s2.combatants.g2.effects.find((e) => e.id === 'nauseated');
      if (!n) continue;
      expect(n.flags?.saveEachRound).toBe('fort');
      expect(n.flags?.saveDC).toBe(17);
      return;
    }
    throw new Error('no failed save in 20 seeds');
  });

  it('a generic witch’s Evil Eye: −2 on attack rolls (Will shortens it to 1 round)', () => {
    const hag = generateGladiator({ name: 'Hag', classId: 'witch', styleId: 'hag', raceId: 'human', seed: 4, level: 2 });
    expect(activeHexes(hag)).toEqual(['slumber', 'evil_eye']);
    const s2 = act(duel(hag, foe()), { type: 'hex', hex: 'evil_eye', target: 'g2', option: 'attack' });
    const eye = s2.combatants.g2.effects.find((e) => e.id === 'evil_eye')!;
    expect(eye.mods.every((m) => m.target === 'attack' && m.value === -2)).toBe(true);
  });

  it('the AI opens with Slumber on a non-elf, and her familiar comes along', () => {
    const st = duel(baba, foe());
    expect(Object.values(st.combatants).some((c) => c.companionOf === 'g1' && c.sb.name.includes('compsognathus'))).toBe(true);
    st.combatants.g1.controller = 'ai';
    const a = nextAiAction(st);
    expect(a.type === 'hex' && a.hex === 'slumber').toBe(true);
  });
});
