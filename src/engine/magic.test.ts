import { describe, expect, it } from 'vitest';
import { buildStatBlock } from './character';
import { act, createBattle, current, isConscious, isDead, type BattleState } from './combat';
import { areaSquares, castableSpells, planSpell } from './magic';
import { generateGladiator } from './generator';
import { nextAiAction } from './ai';
import { SPELLS } from './data/spells';
import type { CharacterSheet } from './types';

const base = (over: Partial<CharacterSheet>): CharacterSheet => ({
  id: 'x', name: 'X', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 1,
  baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 12, cha: 10 }, levelUps: ['str'], feats: [],
  weapons: [{ id: 'greatsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const wizard = (level: number, spells: string[][], over: Partial<CharacterSheet> = {}) => base({
  name: 'Mage', classId: 'wizard', level, flexibleAbility: 'int', baseAbilities: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
  weapons: [{ id: 'quarterstaff' }], spells, ...over,
});
const cleric = (level: number, spells: string[][], over: Partial<CharacterSheet> = {}) => base({
  name: 'Priest', classId: 'cleric', level, flexibleAbility: 'wis', baseAbilities: { str: 14, dex: 10, con: 14, int: 10, wis: 17, cha: 12 },
  weapons: [{ id: 'heavy_mace' }], armor: { id: 'chainmail' }, spells, ...over,
});

function duel(a: CharacterSheet, b: CharacterSheet, seed = 3, posA = { x: 3, y: 3 }, posB = { x: 6, y: 3 }, bTeam: 'A' | 'B' = 'B'): BattleState {
  const fighters = [
    { sheet: a, team: 'A' as const, controller: 'human' as const, ai: 'tactician' as const, pos: posA },
    { sheet: b, team: bTeam, controller: 'human' as const, ai: 'tactician' as const, pos: posB },
  ];
  if (bTeam === 'A') fighters.push({ sheet: base({ name: 'Far foe' }), team: 'B', controller: 'human', ai: 'tactician', pos: { x: 13, y: 6 } });
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters });
  // force A's turn
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('spell slots', () => {
  it('cleric 1 with Wis 19: 3 orisons, 1 + 1 bonus + 1 domain first-level slots', () => {
    const g = generateGladiator({ level: 1, styleId: 'battle_priest', raceId: 'human', seed: 1 });
    expect(g.spells?.[0].length).toBe(3);
    expect(g.spells?.[1].length).toBe(3);
    expect(g.spells?.[1]).toContain('enlarge_person'); // Strength domain slot
  });
  it('wizard 5 with Int 20: magic missile shoots 3 missiles; slots per level 4/3+2/2+1/1+1', () => {
    const g = generateGladiator({ level: 5, styleId: 'evoker', raceId: 'human', seed: 2 });
    expect(g.spells?.map((l) => l.length)).toEqual([4, 3 + 2, 2 + 1, 1 + 1]);
  });
});

describe('buffs flow into stats', () => {
  it('Enlarge Person: Large, +2 Str, −2 Dex, 3d6 greatsword, 10-ft reach, −1 size to attack/AC', () => {
    const sheet = base({});
    const before = buildStatBlock(sheet);
    const st = duel(cleric(1, [[], ['enlarge_person']]), sheet, 3, { x: 3, y: 3 }, { x: 6, y: 3 }, 'A');
    let s2 = act(st, { type: 'cast', spell: 'enlarge_person', level: 1, target: 'g2' });
    const big = s2.combatants.g2.sb;
    expect(big.size).toBe('large');
    expect(big.abilities.str).toBe(before.abilities.str + 2);
    expect(big.weapons[0].dmg.terms[0]).toEqual({ count: 3, sides: 6 });
    expect(big.weapons[0].reach).toBe(10);
    expect(big.weapons[0].bonus).toBe(before.weapons[0].bonus + 1 - 1); // +1 Str mod (19→21: +4→+5), −1 size
    s2 = act(s2, { type: 'endTurn' });
    expect(s2.combatants.g2.effects.length).toBe(1);
  });
  it('Mage Armor does not stack with worn armor (both armor bonuses: highest wins)', () => {
    const st = duel(wizard(1, [[], ['mage_armor']]), base({ armor: { id: 'chain_shirt' } }), 3, { x: 3, y: 3 }, { x: 4, y: 3 }, 'A');
    const before = st.combatants.g2.sb.ac.armor;
    const s2 = act(st, { type: 'cast', spell: 'mage_armor', level: 1, target: 'g2' });
    expect(before).toBe(4);
    expect(s2.combatants.g2.sb.ac.armor).toBe(4);
  });
});

describe('spell resolution', () => {
  it('magic missile never misses and uses a slot', () => {
    const st = duel(wizard(5, [[], ['magic_missile']]), base({}));
    const hp = st.combatants.g2.hp;
    const s2 = act(st, { type: 'cast', spell: 'magic_missile', level: 1, target: 'g2' });
    expect(s2.combatants.g2.hp).toBeLessThan(hp);
    expect(hp - s2.combatants.g2.hp).toBeGreaterThanOrEqual(6); // 3 × (1d4+1) ≥ 6
    expect(castableSpells(s2.combatants.g1).find((k) => k.spell.id === 'magic_missile')?.left).toBe(0);
  });
  it('fireball: 20-ft burst catches creatures within range of the point', () => {
    const st = duel(wizard(5, [[], [], [], ['fireball']]), base({}), 3, { x: 1, y: 1 }, { x: 12, y: 3 });
    const sq = areaSquares(st, st.combatants.g1, SPELLS.fireball, { x: 12, y: 3 });
    expect(sq.length).toBeGreaterThan(20);
    const plan = planSpell(st, st.combatants.g1, 'fireball', undefined, { x: 12, y: 3 });
    expect(plan.targets.map((t) => t.id)).toEqual(['g2']);
  });
  it('cantrips are at-will', () => {
    let st = duel(wizard(1, [['ray_of_frost']]), base({}));
    st = act(st, { type: 'cast', spell: 'ray_of_frost', level: 0, target: 'g2' });
    expect(castableSpells(st.combatants.g1)[0].left).toBe(1);
  });
  it('hold person paralyzes (helpless) and enables a coup de grace', () => {
    // Weak-willed target, many seeds until the save fails
    for (let seed = 1; seed < 40; seed++) {
      let st = duel(cleric(3, [[], [], ['hold_person']]), base({ baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 10, cha: 10 } }), seed, { x: 3, y: 3 }, { x: 4, y: 3 });
      st.combatants.g1.toggles.castDefensively = true;
      st = act(st, { type: 'cast', spell: 'hold_person', level: 2, target: 'g2' });
      const held = st.combatants.g2.effects.some((e) => e.id === 'paralyzed');
      if (!held) continue;
      expect(st.combatants.g2.effects.find((e) => e.id === 'paralyzed')?.flags?.helpless).toBe(true);
      // next turn: coup de grace
      st.turn = { ...st.turn, standard: true, move: true, movedFt: 0 };
      const ready = st;
      st = act(ready, { type: 'coupDeGrace', target: 'g2', weapon: 'w0' });
      expect(st.log.some((e) => e.mech?.some((m) => m.includes('automatic critical')))).toBe(true);
      // House-rule variant: full (maximum) damage
      const maxed = act({ ...ready, settings: { ...ready.settings, cdgMaxDamage: true } }, { type: 'coupDeGrace', target: 'g2', weapon: 'w0' });
      const line = maxed.log.flatMap((e) => e.mech ?? []).find((m) => m.includes(' max '));
      expect(line).toBeDefined();
      expect(maxed.log.some((e) => e.mech?.some((m) => m.includes('full damage')))).toBe(true);
      return;
    }
    throw new Error('hold person never landed in 40 seeds');
  });
  it('pre-buffs: cast in rounds −N…0 with durations reduced by elapsed rounds', () => {
    const g = generateGladiator({ level: 5, styleId: 'evoker', raceId: 'human', seed: 5 });
    const st = createBattle({ arenaId: 'colosseum', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: g, team: 'A', controller: 'ai', ai: 'tactician' }, { sheet: base({}), team: 'B', controller: 'ai', ai: 'brute' },
    ] });
    const fxs = st.combatants.g1.effects;
    expect(fxs.length).toBeGreaterThanOrEqual(3);
    const ma = fxs.find((e) => e.id === 'mage_armor')!;
    expect(ma.total - ma.rounds).toBe(g.preBuffs!.length - 1); // first cast, most elapsed
    expect(st.log.some((e) => e.text.startsWith('Pre-buff round'))).toBe(true);
  });
});

function runAI(st: BattleState) {
  let steps = 0, perTurn = 0, last = '';
  while (!st.over && steps++ < 5000) {
    const c = current(st);
    if (c.id !== last) { perTurn = 0; last = c.id; }
    let a = nextAiAction(st);
    if (++perTurn > 15) a = { type: 'endTurn' };
    try { st = act(st, a); } catch { st = act(st, { type: 'endTurn' }); }
  }
  return st;
}

it('mixed-class AI duels (all four starter classes) finish, and casters actually cast', () => {
  const wins: Record<string, number> = {};
  let casts = 0;
  for (let s = 0; s < 48; s++) {
    const level = 1 + (s % 6);
    const classes = ['fighter', 'rogue', 'cleric', 'wizard'];
    const a = generateGladiator({ level, classId: classes[s % 4], seed: 100 + s });
    const b = generateGladiator({ level, classId: classes[(s + 1 + (s >> 2)) % 4], seed: 900 + s });
    const st = runAI(createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][s % 3], seed: s, settings: { lion: s % 5 === 0, autoAoO: true }, fighters: [
      { sheet: a, team: 'A', controller: 'ai', ai: 'tactician' }, { sheet: b, team: 'B', controller: 'ai', ai: 'mastermind' },
    ] }));
    expect(st.over, `seed ${s}`).toBeTruthy();
    casts += st.log.filter((e) => / casts /.test(e.text) && !e.text.startsWith('Pre-buff')).length;
    const w = st.over!.winner === 'A' ? a : st.over!.winner === 'B' ? b : null;
    if (w) wins[w.classId] = (wins[w.classId] ?? 0) + 1;
    expect(Object.values(st.combatants).filter((c) => c.team !== 'beast' && !c.companionOf && isConscious(c) && !isDead(c)).length).toBeLessThanOrEqual(2);
  }
  console.log('mixed-class wins', JSON.stringify(wins), 'in-combat casts', casts);
  expect(casts).toBeGreaterThan(20);
});
