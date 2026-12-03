import { describe, expect, it } from 'vitest';
import { act, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { arcanePoolSize } from './data/classes';
import { spellsPerDay } from './data/spells';
import { forumSheet } from './data/roster';
import { buildStatBlock } from './character';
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
const magus = (level: number) => generateGladiator({ level, styleId: 'spellblade', raceId: 'human', seed: 5, name: 'Vex' });

describe('magus', () => {
  it('unlocks at 7 wins; spells per day follow Ultimate Magic', () => {
    expect(unlockedClasses(6)).not.toContain('magus');
    expect(unlockedClasses(7)).toContain('magus');
    expect(spellsPerDay('magus', 1)).toEqual([3, 1]);
    expect(spellsPerDay('magus', 4)).toEqual([4, 3, 1]);
    expect(spellsPerDay('magus', 6)).toEqual([5, 4, 3]);
  });

  it('arcane pool: ½ level + Int points; a swift action gives the blade +1 (stacking), once', () => {
    const g = magus(2);
    const sb = buildStatBlock(g);
    let b = duel(g, foe(), { x: 10, y: 3 });
    expect(b.combatants.g1.arcanePool).toBe(arcanePoolSize(2, sb.mod.int));
    const w0 = b.combatants.g1.sb.weapons[0];
    b = act(b, { type: 'arcaneEnhance' });
    const w1 = b.combatants.g1.sb.weapons[0];
    // +1 enhancement: +1 damage; +1 attack too unless it only replaces a masterwork bonus (they don't stack)
    expect(w1.dmg.bonus).toBe(w0.dmg.bonus + 1);
    expect(w1.bonus).toBe(w0.bonus + (g.weapons[0].mw ? 0 : 1));
    expect(w1.name).toMatch(/^\+1 /);
    expect(b.turn.swift).toBe(false);
    expect(b.combatants.g1.arcanePool).toBe(arcanePoolSize(2, sb.mod.int) - 1);
    expect(() => act(b, { type: 'arcaneEnhance' })).toThrow();
  });

  it('spellstrike: Shocking Grasp goes through the scimitar (a hit deals both, a miss holds the charge)', () => {
    let hits = 0, held = 0, struck = 0;
    for (let seed = 1; seed <= 16; seed++) {
      let b = duel(magus(2), foe(), { x: 4, y: 3 }, seed);
      b.combatants.g1.toggles.castDefensively = false; // provoke instead (no fizzle from a failed concentration check)…
      b.combatants.g2.aooLeft = 0; // …and the foe has used its AoO, so the cast always goes off
      const hp = b.combatants.g2.hp;
      b = act(b, { type: 'cast', spell: 'shocking_grasp', level: 1, target: 'g2' });
      if (b.log.some((l) => /spellstrike/i.test(l.text))) struck++;
      const c = b.combatants.g1;
      if (c.effects.some((e) => e.id === 'held_charge')) held++;
      else if (b.combatants.g2.hp < hp - 4) hits++; // weapon + 2d6 electricity
    }
    expect(struck).toBe(16);
    expect(hits).toBeGreaterThan(0);
    expect(held).toBeGreaterThan(0);
  });

  it('spell combat: one round, a spell plus the full attack at −2; needs a one-handed weapon and a free hand', () => {
    let b = duel(magus(3), foe(), { x: 4, y: 3 }, 7);
    const w = b.combatants.g1.sb.weapons[0].key;
    b = act(b, { type: 'spellCombat', target: 'g2', weapon: w, spell: 'shocking_grasp', level: 1 });
    expect(b.turn.standard).toBe(false);
    expect(b.turn.move).toBe(false);
    expect(b.combatants.g1.slots.some((s) => s.spell === 'shocking_grasp' && s.used)).toBe(true);
    expect(b.log.some((l) => /spell combat/i.test(l.text))).toBe(true);
    expect(b.combatants.g1.effects.some((e) => e.id === 'spell_combat')).toBe(false);
    // two-handed weapon: no
    const big = { ...magus(3), weapons: [{ id: 'greatsword' }] };
    const b2 = duel(big, foe(), { x: 4, y: 3 });
    expect(() => act(b2, { type: 'spellCombat', target: 'g2', weapon: 'w0', spell: 'shocking_grasp', level: 1 })).toThrow(/one-handed/);
  });

  it('spell recall (4th): spend pool points equal to the spell level to prepare it again', () => {
    let b = duel(magus(4), foe(), { x: 12, y: 3 });
    b = act(b, { type: 'cast', spell: 'shield', level: 1 });
    expect(b.combatants.g1.slots.find((s) => s.spell === 'shield' && s.level === 1)!.used).toBe(true);
    const pool = b.combatants.g1.arcanePool!;
    b = act(b, { type: 'spellRecall', spell: 'shield', level: 1 });
    expect(b.combatants.g1.slots.find((s) => s.spell === 'shield' && s.level === 1)!.used).toBe(false);
    expect(b.combatants.g1.arcanePool).toBe(pool - 1);
  });

  it('Ganon (the DM\'s own magus) builds and fights; AI magi finish their bouts', () => {
    const g = forumSheet('ganon');
    expect(g.name).toBe('Ganon');
    expect(g.classId).toBe('magus');
    for (let i = 0; i < 6; i++) {
      let b = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 60 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: i === 0 ? g : magus(1 + i), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: i === 0 ? 4 : 1 + i, seed: 70 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      let usedSpellCombat = false;
      for (let k = 0; k < 4000 && !b.over; k++) { const a = nextAiAction(b); if (a.type === 'spellCombat') usedSpellCombat = true; b = act(b, a); }
      expect(b.over).toBeTruthy();
      if (i === 0) expect(usedSpellCombat).toBe(true);
    }
  }, 60000);
});
