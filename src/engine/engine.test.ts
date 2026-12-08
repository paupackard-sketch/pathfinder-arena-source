import { describe, expect, it } from 'vitest';
import { diceAvg, parseDice, scaleWeaponDice } from './dice';
import { sumModifiers } from './modifiers';
import { buildStatBlock, iterativeOffsets, monsterStatBlock, pointBuyTotal, validateSheet } from './character';
import { distanceFt, inReach, isFlanking } from './grid';
import { act, attackContext, attackOdds, chargePlan, createBattle, current, isConscious, profileOf, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { generateGladiator } from './generator';
import { LION, scaleLion } from './data/monsters';
import type { CharacterSheet } from './types';

const fighter = (over: Partial<CharacterSheet> = {}): CharacterSheet => ({
  id: 'f', name: 'Brakka', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 1,
  baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 12, cha: 10 }, levelUps: ['str'],
  feats: ['power_attack', 'weapon_focus:greatsword', 'improved_initiative'],
  weapons: [{ id: 'greatsword' }], armor: { id: 'banded_mail' }, gold: 0, portrait: { hue: 0, glyph: 'sword' },
  xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const rogue = (over: Partial<CharacterSheet> = {}): CharacterSheet => ({
  id: 'r', name: 'Vel', raceId: 'halfling', classId: 'rogue', level: 1,
  baseAbilities: { str: 12, dex: 17, con: 14, int: 13, wis: 12, cha: 10 }, levelUps: ['dex'],
  feats: ['weapon_finesse'], weapons: [{ id: 'rapier' }, { id: 'shortbow' }], armor: { id: 'studded_leather' },
  gold: 0, portrait: { hue: 0, glyph: 'dagger' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});

describe('dice', () => {
  it('parses and averages', () => {
    expect(diceAvg(parseDice('2d6+3'))).toBe(10);
    expect(diceAvg(parseDice('1d8-1'))).toBe(3.5);
  });
  it('scales weapon dice by size (PF1 Table 6-5)', () => {
    expect(scaleWeaponDice('2d6', 'large')).toBe('3d6');
    expect(scaleWeaponDice('1d6', 'small')).toBe('1d4');
  });
});

describe('modifier stacking', () => {
  it('same typed bonuses do not stack, dodge does, penalties always apply', () => {
    expect(sumModifiers([
      { target: 'ac', value: 2, type: 'deflection', source: 'ring' },
      { target: 'ac', value: 1, type: 'deflection', source: 'shield of faith' },
      { target: 'ac', value: 1, type: 'dodge', source: 'Dodge' },
      { target: 'ac', value: 1, type: 'dodge', source: 'haste' },
      { target: 'ac', value: -2, type: 'untyped', source: 'charge' },
    ], 'ac')).toBe(2 + 2 - 2);
  });
});

describe('character derivation', () => {
  it('level 1 human greatsword fighter', () => {
    const sb = buildStatBlock(fighter());
    // Str 17 +2 human = 19 → +4. BAB 1. Weapon Focus +1 → +6. Damage 2d6 + 6 (4 × 1.5).
    const gs = sb.weapons[0];
    expect(gs.bonus).toBe(6);
    expect(gs.dmg.bonus).toBe(6);
    // AC: 10 + banded 7 + Dex min(1, maxDex 1) = 18
    expect(sb.ac.base + sb.ac.dex).toBe(18);
    // HP: max d10 + Con 2 + favored class 1 = 13
    expect(sb.hpMax).toBe(13);
    expect(sb.init).toBe(1 + 4);
    expect(sb.speed).toBe(20); // heavy armor
  });
  it('halfling rogue: finesse, size, sneak attack', () => {
    const sb = buildStatBlock(rogue());
    // Dex 19 → +4, BAB 0, small +1 → rapier +5; Str 10 → +0 dmg; small rapier 1d4
    expect(sb.weapons[0].bonus).toBe(5);
    expect(sb.weapons[0].dmg.terms[0].sides).toBe(4);
    expect(sb.sneakDice).toBe(1);
    expect(sb.saves.ref).toBe(2 + 4 + 1); // good save + Dex + halfling luck
  });
  it('point buy and E6 validation', () => {
    expect(pointBuyTotal(fighter().baseAbilities)).toBe(13 + 3 + 5 + 0 + 2 + 0);
    expect(validateSheet(fighter({ level: 7 }))).toContain('Level must be 1–6 (E6).');
    expect(validateSheet(fighter({ baseAbilities: { str: 18, dex: 18, con: 18, int: 10, wis: 10, cha: 10 } })).some((p) => p.includes('Point buy'))).toBe(true);
  });
  it('iterative attacks', () => {
    expect(iterativeOffsets(6)).toEqual([0, -5]);
    expect(iterativeOffsets(5)).toEqual([0]);
  });
  it('lion matches the PF1 stat block and forum scaling', () => {
    const sb = monsterStatBlock(LION);
    expect(sb.naturals.map((n) => n.bonus)).toEqual([7, 7, 7]);
    expect(sb.naturals[0].dmg.bonus).toBe(5);
    expect(sb.ac.base + sb.ac.dex).toBe(15);
    const lvl5 = monsterStatBlock(scaleLion(5));
    expect(lvl5.naturals[0].bonus).toBe(11);
    expect(lvl5.hpMax).toBe(52);
  });
});

describe('grid geometry', () => {
  it('diagonals alternate 5/10', () => {
    expect(distanceFt({ x: 0, y: 0 }, 'medium', { x: 3, y: 3 }, 'medium')).toBe(20); // 5 + 10 + 5
    expect(distanceFt({ x: 0, y: 0 }, 'medium', { x: 1, y: 1 }, 'medium')).toBe(5); // adjacent
    expect(distanceFt({ x: 0, y: 0 }, 'medium', { x: 2, y: 0 }, 'large')).toBe(10);
  });
  it('10-ft reach threatens the second diagonal, not adjacent with reach weapon', () => {
    expect(inReach({ x: 0, y: 0 }, 'medium', { x: 2, y: 2 }, 'medium', 10, true)).toBe(true);
    expect(inReach({ x: 0, y: 0 }, 'medium', { x: 1, y: 0 }, 'medium', 10, true)).toBe(false);
  });
  it('flanking requires opposite sides', () => {
    const d = { id: 'd', pos: { x: 5, y: 5 }, size: 'medium' as const, team: 'B' };
    const a = (x: number, y: number) => ({ id: 'a', pos: { x, y }, size: 'medium' as const, team: 'A' });
    expect(isFlanking(a(4, 5), a(6, 5), d)).toBe(true); // left/right
    expect(isFlanking(a(4, 4), a(6, 6), d)).toBe(true); // corners
    expect(isFlanking(a(4, 5), a(5, 4), d)).toBe(false); // adjacent sides
    expect(isFlanking(a(4, 4), a(6, 4), d)).toBe(false); // same row above
  });
});

function duel(seed = 7, aSheet = fighter(), bSheet = rogue(), arenaId = 'medium_rare', lion = false): BattleState {
  return createBattle({
    arenaId, seed, settings: { lion, autoAoO: true },
    fighters: [
      { sheet: aSheet, team: 'A', controller: 'ai', ai: 'brute' },
      { sheet: bSheet, team: 'B', controller: 'ai', ai: 'tactician' },
    ],
  });
}

describe('combat rules', () => {
  it('moving out of a threatened square provokes an AoO; a 5-ft step does not', () => {
    let st = duel(3);
    const a = st.combatants.g1, b = st.combatants.g2;
    // place them adjacent, make it A's turn
    a.pos = { x: 5, y: 3 }; b.pos = { x: 6, y: 3 };
    st.turnIdx = st.order.indexOf('g1'); st.turn = { ...st.turn, actorId: 'g1', standard: true, move: true, movedFt: 0, stepped: false, limited: false };
    const before = st.log.length;
    st = act(st, { type: 'step', to: { x: 4, y: 3 } });
    expect(st.log.slice(before).some((e) => e.mech?.some((m) => m.startsWith('AoO')))).toBe(false);
    st.combatants.g1.pos = { x: 5, y: 3 };
    st.turn.stepped = false;
    const b2 = st.log.length;
    st = act(st, { type: 'move', path: [{ x: 5, y: 3 }, { x: 4, y: 3 }, { x: 3, y: 3 }] });
    expect(st.log.slice(b2).some((e) => e.mech?.some((m) => m.startsWith('AoO')))).toBe(true);
  });

  it('flanking gives +2 and enables sneak attack', () => {
    const st = createBattle({
      arenaId: 'medium_rare', seed: 1, settings: { lion: false, autoAoO: true },
      fighters: [
        { sheet: rogue(), team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 5, y: 3 } },
        { sheet: fighter(), team: 'A', controller: 'ai', ai: 'brute', pos: { x: 7, y: 3 } },
        { sheet: fighter({ name: 'Target' }), team: 'B', controller: 'ai', ai: 'brute', pos: { x: 6, y: 3 } },
      ],
    });
    const r = st.combatants.g1, t = st.combatants.g3;
    const ctx = attackContext(st, r, t, profileOf(r, 'w0')!);
    expect(ctx.flanked).toBe(true);
    expect(ctx.sneak).toBe(true);
    expect(ctx.parts.find((p) => p.label.startsWith('flanking'))?.value).toBe(2);
  });

  it('charge: needs 10+ ft straight line, gives +2 and costs the turn', () => {
    let st = duel(5);
    st.combatants.g1.pos = { x: 2, y: 3 };
    st.combatants.g2.pos = { x: 8, y: 3 };
    st.turnIdx = st.order.indexOf('g1'); st.turn = { ...st.turn, actorId: 'g1', standard: true, move: true, movedFt: 0, stepped: false, limited: false };
    const plan = chargePlan(st, st.combatants.g1, st.combatants.g2, profileOf(st.combatants.g1, 'w0')!);
    expect(plan.ok).toBe(true);
    expect(plan.dest).toEqual({ x: 7, y: 3 });
    st = act(st, { type: 'charge', target: 'g2', weapon: 'w0' });
    expect(st.turn.standard || st.turn.move).toBe(false);
    expect(st.log.some((e) => e.mech?.some((m) => m.includes('vs AC')))).toBe(true);
  });

  it('odds math: needing an 11 is 50%; nat 20 always hits', () => {
    const p = buildStatBlock(fighter()).weapons[0];
    const o = attackOdds({ ok: true, bonus: 5, parts: [], ac: 16, acParts: [], flanked: false, sneak: false, touch: false, distance: 5, provokes: false, dmgBonus: 0 }, p, 0);
    expect(o.pHit).toBe(0.5);
    const o2 = attackOdds({ ok: true, bonus: 0, parts: [], ac: 40, acParts: [], flanked: false, sneak: false, touch: false, distance: 5, provokes: false, dmgBonus: 0 }, p, 0);
    expect(o2.pHit).toBe(0.05);
  });
});

function runAI(st: BattleState, maxSteps = 4000): BattleState {
  let steps = 0, perTurn = 0, lastActor = '';
  while (!st.over && steps++ < maxSteps) {
    const c = current(st);
    if (c.id !== lastActor) { perTurn = 0; lastActor = c.id; }
    let a = nextAiAction(st);
    if (++perTurn > 15) a = { type: 'endTurn' };
    try { st = act(st, a); } catch { st = act(st, { type: 'endTurn' }); }
  }
  return st;
}

describe('AI vs AI simulation (smoke + sanity)', () => {
  it('random level 1–6 duels always finish', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const level = 1 + (seed % 6);
      const a = generateGladiator({ level, seed: seed * 11 });
      const b = generateGladiator({ level, seed: seed * 13 + 1 });
      const arena = ['colosseum', 'tiny', 'medium_rare', 'wide_enough'][seed % 4];
      const st = runAI(duel(seed, a, b, arena, seed % 2 === 0));
      expect(st.over, `seed ${seed} did not finish by round ${st.round}`).toBeTruthy();
      // Slow bouts are legal (e.g. a spent wizard vs a light-weapon rogue); they must still end by the 100-round cap.
      expect(st.round).toBeLessThanOrEqual(101);
      const standing = Object.values(st.combatants).filter((c) => c.team !== 'beast' && !c.companionOf && isConscious(c));
      expect(standing.length).toBeLessThanOrEqual(1);
    }
  });
});
