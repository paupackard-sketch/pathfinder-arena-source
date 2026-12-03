import { describe, expect, it } from 'vitest';
import { act, attackContext, createBattle, threatens, type BattleState } from './combat';
import { planSpell } from './magic';
import { fogMiss, zonesOn } from './zones';
import { nextAiAction } from './ai';
import type { CharacterSheet } from './types';

const base = (over: Partial<CharacterSheet>): CharacterSheet => ({
  id: 'x', name: 'X', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 1,
  baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 12, cha: 10 }, levelUps: ['str'], feats: [],
  weapons: [{ id: 'greatsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const wizard = (level: number, spells: string[][]) => base({
  name: 'Mage', classId: 'wizard', level, flexibleAbility: 'int', baseAbilities: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
  weapons: [{ id: 'quarterstaff' }], spells,
});
const cleric = (level: number, spells: string[][]) => base({
  name: 'Priest', classId: 'cleric', level, flexibleAbility: 'wis', baseAbilities: { str: 14, dex: 10, con: 14, int: 10, wis: 17, cha: 12 },
  weapons: [{ id: 'heavy_mace' }], spells, domains: ['strength', 'war'],
});

function duel(a: CharacterSheet, b: CharacterSheet, posA = { x: 3, y: 3 }, posB = { x: 6, y: 3 }, seed = 5): BattleState {
  const st = createBattle({
    arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true },
    fighters: [
      { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: posA },
      { sheet: b, team: 'B', controller: 'human', ai: 'tactician', pos: posB },
    ],
  });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('zone spells', () => {
  it('grease: a 10-ft square that knocks foes prone (Ref) and is difficult terrain', () => {
    let fell = false;
    for (let seed = 1; seed < 30 && !fell; seed++) {
      let st = duel(wizard(3, [['daze'], ['grease']]), base({ name: 'Foe' }), { x: 3, y: 3 }, { x: 7, y: 3 }, seed);
      st = act(st, { type: 'cast', spell: 'grease', level: 1, point: { x: 7, y: 3 } });
      expect(st.zones?.length).toBe(1);
      expect(st.zones![0].squares.length).toBe(4);
      fell = st.combatants.g2.conditions.some((k) => k.id === 'prone');
    }
    expect(fell).toBe(true);
  });

  it('web: stuck creatures cannot move and can break free with a standard action', () => {
    for (let seed = 1; seed < 40; seed++) {
      let st = duel(wizard(3, [['daze'], [], ['web']]), base({ name: 'Foe' }), { x: 2, y: 3 }, { x: 9, y: 3 }, seed);
      st = act(st, { type: 'cast', spell: 'web', level: 2, point: { x: 9, y: 3 } });
      const foe = st.combatants.g2;
      if (!foe.effects.some((e) => e.id === 'webbed')) continue;
      st = act(st, { type: 'endTurn' });
      while (st.turn.actorId !== 'g2') st = act(st, { type: 'endTurn' });
      expect(() => act(st, { type: 'move', path: [st.combatants.g2.pos, { x: st.combatants.g2.pos.x - 1, y: st.combatants.g2.pos.y }] })).toThrow(/stuck/);
      const after = act(st, { type: 'escape' });
      expect(after.log.some((e) => e.mech?.some((m) => m.startsWith('Break free')))).toBe(true);
      return;
    }
    throw new Error('web never stuck anyone');
  });

  it('obscuring mist: 20% miss within 5 ft, 50% beyond, and blocks targeted spells', () => {
    let st = duel(wizard(3, [['daze'], ['obscuring_mist', 'magic_missile']]), base({ name: 'Foe' }), { x: 3, y: 3 }, { x: 5, y: 3 });
    st = act(st, { type: 'cast', spell: 'obscuring_mist', level: 1 });
    expect(zonesOn(st, st.combatants.g1).length).toBe(1);
    expect(fogMiss(st, st.combatants.g2, st.combatants.g1)).toBe(50);
    st.combatants.g2.pos = { x: 4, y: 3 };
    expect(fogMiss(st, st.combatants.g2, st.combatants.g1)).toBe(20);
    st.combatants.g2.pos = { x: 8, y: 3 };
    expect(planSpell(st, st.combatants.g1, 'magic_missile', 'g2').ok).toBe(false);
  });

  it('stinking cloud nauseates on a failed Fort save', () => {
    for (let seed = 1; seed < 30; seed++) {
      let st = duel(wizard(5, [['daze'], [], [], ['stinking_cloud']]), base({ name: 'Foe', baseAbilities: { str: 17, dex: 13, con: 10, int: 10, wis: 12, cha: 10 } }), { x: 2, y: 3 }, { x: 10, y: 3 }, seed);
      st = act(st, { type: 'cast', spell: 'stinking_cloud', level: 3, point: { x: 10, y: 3 } });
      if (st.combatants.g2.effects.some((e) => e.id === 'nauseated')) return;
    }
    throw new Error('never nauseated');
  });
});

describe('invisibility', () => {
  it('no AoOs against, +2 and denied Dex when attacking, spells cannot target, ends on attack', () => {
    let st = duel(wizard(3, [['daze'], [], ['invisibility']]), base({ name: 'Foe' }), { x: 3, y: 3 }, { x: 4, y: 3 });
    st.combatants.g1.toggles.castDefensively = true;
    for (let i = 0; i < 20 && !st.combatants.g1.effects.some((e) => e.id === 'invisibility'); i++) {
      const s = duel(wizard(3, [['daze'], [], ['invisibility']]), base({ name: 'Foe' }), { x: 3, y: 3 }, { x: 4, y: 3 }, i + 1);
      s.combatants.g1.toggles.castDefensively = true;
      st = act(s, { type: 'cast', spell: 'invisibility', level: 2, target: 'g1' });
    }
    const me = st.combatants.g1, foe = st.combatants.g2;
    expect(me.effects.some((e) => e.id === 'invisibility')).toBe(true);
    expect(threatens(foe, me)).toBe(false);
    const ctx = attackContext(st, me, foe, me.sb.weapons[0]);
    expect(ctx.parts.some((p) => p.label === 'invisible attacker')).toBe(true);
    expect(ctx.acParts.some((p) => p.label.includes('invisible attacker'))).toBe(true);
    expect(planSpell(st, foe, 'magic_missile', 'g1').ok).toBe(false);
    st.turn.standard = true;
    st = act(st, { type: 'attack', target: 'g2', weapon: me.sb.weapons[0].key });
    expect(st.combatants.g1.effects.some((e) => e.id === 'invisibility')).toBe(false);
  });
});

describe('spiritual weapon', () => {
  it('attacks on casting and again at the start of the cleric\'s next turn', () => {
    let st = duel(cleric(3, [['guidance'], [], ['spiritual_weapon']]), base({ name: 'Foe' }), { x: 2, y: 3 }, { x: 10, y: 3 });
    st = act(st, { type: 'cast', spell: 'spiritual_weapon', level: 2, target: 'g2' });
    const swings = () => st.log.filter((e) => e.mech?.some((m) => m.startsWith('Spiritual weapon:'))).length;
    expect(swings()).toBe(1);
    st = act(st, { type: 'endTurn' });
    while (st.turn.actorId !== 'g1' && !st.over) st = act(st, { type: 'endTurn' });
    expect(swings()).toBe(2);
  });
});

describe('AI with the new spells', () => {
  it('AI-only duels with control mages and war priests still finish', () => {
    for (let s = 1; s <= 12; s++) {
      let st = createBattle({
        arenaId: 'medium_rare', seed: s, settings: { lion: false, autoAoO: true },
        fighters: [
          { sheet: wizard(5, [['daze', 'ray_of_frost'], ['grease', 'obscuring_mist', 'magic_missile'], ['web', 'invisibility'], ['stinking_cloud']]), team: 'A', controller: 'ai', ai: 'mastermind' },
          { sheet: cleric(5, [['guidance'], ['bless', 'shield_of_faith'], ['spiritual_weapon', 'bulls_strength'], ['prayer']]), team: 'B', controller: 'ai', ai: 'tactician' },
        ],
      });
      for (let i = 0; i < 4000 && !st.over; i++) st = act(st, nextAiAction(st));
      expect(st.over).toBeDefined();
    }
  });
});
