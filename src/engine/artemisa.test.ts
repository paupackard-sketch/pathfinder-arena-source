import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { newGladiator } from './campaign';
import { buildStatBlock, validateSheet } from './character';
import { forumSheet } from './data/roster';
import { activeRevelations } from './data/oracle';
import { COMPANIONS, companionMonster } from './data/companions';
import { planSpell } from './magic';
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
const foe = () => newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 });

describe('Artemisa, from her profiler sheet (84865), and Calisto the bear (84868)', () => {
  const art = forumSheet('artemisa');
  it('is a level-2 gathlain Lunar oracle with Primal Companion and Moonbeam (Extra Revelation)', () => {
    expect(art.name).toBe('Artemisa');
    expect(art.level).toBe(2);
    expect(art.raceId).toBe('gathlain');
    expect(art.mystery).toBe('lunar');
    expect(art.curse).toBe('covetous');
    expect(art.feats).toEqual(['extra_revelation']);
    expect(activeRevelations(art)).toEqual(['primal_companion', 'moonbeam']);
    expect(validateSheet(art)).toEqual([]);
    const sb = buildStatBlock(art);
    expect(sb.abilities.cha).toBe(20); // 18 + 2 gathlain, as on the sheet
    expect(sb.creatureType).toBe('fey');
  });

  it('without Extra Revelation a 2nd-level oracle has only one revelation', () => {
    expect(activeRevelations({ ...art, feats: [] })).toEqual(['primal_companion']);
  });

  it('Calisto matches the PF1 companion table at effective druid level 2 (and his sheet)', () => {
    const m = companionMonster(COMPANIONS.bear, { name: 'Artemisa', level: 2 }, { armor: 3, name: 'Calisto' });
    expect(m.name).toBe('Calisto');
    expect(m.size).toBe('small');
    expect(m.hd).toBe('3d8');
    expect(m.hp).toBe(15); // (4 + 1 Con) × 3, as on his sheet
    expect(m.bab).toBe(2);
    expect(m.saves).toEqual({ fort: 4, ref: 5, will: 2 }); // his sheet: +4 / +5 / +2
    expect(m.feats).toEqual(['power_attack', 'improved_initiative']);
    // 4th level: Medium, Str +4, Dex −2, Con +2 (+1 Str/Dex at 3rd, +1 ability increase at 4th)
    const m4 = companionMonster(COMPANIONS.bear, { name: 'A', level: 4 });
    expect(m4.size).toBe('medium');
    expect(m4.abilities.str).toBe(15 + 4 + 1 + 1);
  });

  it('Calisto enters next to her, acts on her initiative, and fights (unlike a familiar)', () => {
    const st = duel(art, foe(), 3, 2);
    const bear = Object.values(st.combatants).find((c) => c.companionOf === 'g1')!;
    expect(bear.sb.name).toBe('Calisto');
    expect(bear.sb.ac.base).toBe(10 + 3 + 1 + 1); // armor 3, natural 1 (RAW Core bear), small +1 → his sheet shows nat 2
    expect(st.order.indexOf(bear.id)).toBe(st.order.indexOf('g1') + 1);
    const s2 = { ...st, turnIdx: st.order.indexOf(bear.id), turn: T(bear.id) };
    const a = nextAiAction(s2);
    expect(['attack', 'fullAttack', 'move', 'charge', 'toggle']).toContain(a.type); // toggle: Power Attack on first
    expect(a.type).not.toBe('totalDefense');
  });

  it('Moonbeam: a standard action, no AoO, 30 ft, Cha-mod uses; Fort or blinded', () => {
    const st = duel(art, foe(), 3, 4);
    const me = st.combatants.g1;
    expect(me.revelationUses?.moonbeam).toBe(5);
    const entry = actionMenu(st).find((e) => e.id === 'moon:moonbeam')!;
    expect(entry.cost).toBe('standard');
    expect(entry.hint).toMatch(/Fort DC 16/); // 10 + ½(2) + 5, as on her sheet
    expect(planSpell(st, me, 'moonbeam', 'g2').ok).toBe(true);
    const far = duel(art, foe(), 3, 8); // 40 ft away
    expect(planSpell(far, far.combatants.g1, 'moonbeam', 'g2').ok).toBe(false);
    let blinded = 0, hits = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s2 = act(duel(art, foe(), seed, 4), { type: 'moonbeam', target: 'g2' });
      expect(s2.combatants.g1.revelationUses?.moonbeam).toBe(4);
      expect(s2.turn.standard).toBe(false);
      if (s2.combatants.g2.hp < s2.combatants.g2.sb.hpMax) hits++;
      if (s2.combatants.g2.effects.some((e) => e.flags?.blind)) blinded++;
    }
    expect(hits).toBeGreaterThan(10);
    expect(blinded).toBeGreaterThan(0);
  });

  it('gathlain: fey (Hold Person can’t target her), DR 1/cold iron against weapons', () => {
    const cleric = forumSheet('kesra');
    const st = duel(cleric, art, 3, 2);
    expect(planSpell(st, st.combatants.g1, 'hold_person', 'g2').ok).toBe(false);
    let reduced = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const s = duel(foe(), art, seed, 1);
      const s2 = act(s, { type: 'attack', target: 'g2', weapon: s.combatants.g1.wielded });
      if (s2.log.some((l) => (l.mech ?? []).some((m) => m === 'DR 1/cold iron'))) reduced++;
    }
    expect(reduced).toBeGreaterThan(0);
  });

  it('tieflings and aasimar are native outsiders now (Hold Person doesn’t affect them, RAW)', () => {
    const tief = buildStatBlock(forumSheet('xaphan'));
    expect(tief.creatureType).toBe('outsider');
  });
});
