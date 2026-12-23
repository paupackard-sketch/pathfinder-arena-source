import { describe, expect, it } from 'vitest';
import { act, cmdFor, createBattle, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, unlockedClasses } from './campaign';
import { generateGladiator } from './generator';
import { buildStatBlock, validateSheet } from './character';
import { castableSpells } from './magic';
import { fogMiss } from './zones';
import { activeRevelations, oracleKnown } from './data/oracle';
import { bonusSpells, spellsPerDay } from './data/spells';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
function duel(a: CharacterSheet, b: CharacterSheet, posB = { x: 8, y: 3 }, seed = 3): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'ai', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
const foe = (seed = 2) => newGladiator({ name: `Foe${seed}`, styleId: 'brute', raceId: 'human', seed });
const oracle = (level: number, styleId = 'tide_oracle') => generateGladiator({ level, styleId, raceId: 'human', seed: 4, name: 'Nerith' });

describe('oracle', () => {
  it('unlocks at 13 wins; spells per day and known follow the APG tables; cure spells are known for free', () => {
    expect(unlockedClasses(12)).not.toContain('oracle');
    expect(unlockedClasses(13)).toContain('oracle');
    expect(spellsPerDay('oracle', 1)).toEqual([0, 3]);
    expect(spellsPerDay('oracle', 6)).toEqual([0, 6, 5, 3]);
    const o1 = oracle(1);
    const k1 = oracleKnown(o1);
    expect(k1[0]).toHaveLength(4);
    expect(k1[1]).toHaveLength(3); // 2 chosen + cure light wounds
    expect(k1[1]).toContain('cure_light_wounds');
    const k6 = oracleKnown(oracle(6));
    expect(k6[2]).toContain('cure_moderate_wounds');
    expect(k6[3]).toContain('cure_serious_wounds');
    expect(buildStatBlock(o1).caster?.stat).toBe('cha');
    expect(validateSheet(o1)).toEqual([]);
  });

  it('spontaneous casting: any known spell uses any free slot of its level; slots are shared', () => {
    let b = duel(oracle(1), foe());
    const c = b.combatants.g1;
    const l1 = c.slots.filter((s) => s.level === 1).length;
    expect(l1).toBe(3 + bonusSpells(c.sb.mod.cha, 1)); // 3 per day + bonus spells from Cha
    const known = castableSpells(c).filter((k) => k.level === 1);
    expect(known.length).toBe(3);
    expect(known.every((k) => k.left === l1)).toBe(true);
    b = act(b, { type: 'cast', spell: 'bless', level: 1 });
    b.turn = T('g1');
    b = act(b, { type: 'cast', spell: 'shield_of_faith', level: 1, target: 'g1' });
    expect(castableSpells(b.combatants.g1).find((k) => k.spell.id === 'cure_light_wounds')!.left).toBe(l1 - 2);
    // a spell it doesn't know can't be cast
    b.turn = T('g1');
    expect(() => act(b, { type: 'cast', spell: 'divine_favor', level: 1 })).toThrow();
  });

  it('Waves revelations: Water Sight ignores obscuring mist (not smoke); Ice Armor +4 armor; Fluid Nature +4 CMD vs trip', () => {
    const mist = oracle(3, 'mist_oracle');
    expect(activeRevelations(mist)).toEqual(['water_sight', 'ice_armor']);
    let b = duel(mist, foe(), { x: 9, y: 3 });
    b = act(b, { type: 'cast', spell: 'obscuring_mist', level: 1 });
    const me = b.combatants.g1, them = b.combatants.g2;
    expect(fogMiss(b, me, them)).toBe(0);
    // Ice armor: +4 armor bonus (better than worn chain shirt +4? equal — use an unarmored copy)
    let b2 = duel({ ...oracle(3), armor: undefined, shield: undefined }, foe(), { x: 12, y: 3 });
    const ac0 = b2.combatants.g1.sb.ac.base;
    b2 = act(b2, { type: 'revelation', id: 'ice_armor' });
    expect(b2.combatants.g1.sb.ac.base).toBe(ac0 + 4);
    // Fluid nature (tide oracle at 3rd: ice armor + fluid nature)
    const tide = oracle(3);
    const b3 = duel(tide, foe());
    const plain = duel({ ...tide, revelations: ['ice_armor'] }, foe());
    expect(cmdFor(b3.combatants.g1, 'trip').cmd).toBe(cmdFor(plain.combatants.g1, 'trip').cmd + 4);
  });

  it('pre-buffs use free slots and Ice Armor; AI oracles finish their bouts', () => {
    const b = createBattle({ arenaId: 'colosseum', seed: 2, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: oracle(3), team: 'A', controller: 'ai', ai: 'tactician' },
      { sheet: foe(), team: 'B', controller: 'ai', ai: 'tactician' },
    ] });
    const ids = b.combatants.g1.effects.map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['ice_armor', 'shield_of_faith', 'bless']));
    for (let i = 0; i < 6; i++) {
      let s = createBattle({ arenaId: ['colosseum', 'medium_rare', 'tiny'][i % 3], seed: 30 + i, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: oracle(1 + i, i % 2 ? 'mist_oracle' : 'tide_oracle'), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: generateGladiator({ level: 1 + i, seed: 50 + i }), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 4000 && !s.over; k++) s = act(s, nextAiAction(s));
      expect(s.over).toBeTruthy();
    }
  }, 60000);
});

describe('mist-walker oracle stays in its fog (bot playtest 2026-12-23)', () => {
  const inMist = (posB: { x: number; y: number }) => {
    let st = duel(oracle(3, 'mist_oracle'), foe(), posB);
    st = act(st, { type: 'cast', spell: 'obscuring_mist', level: 1 });
    st.combatants.g1.controller = 'ai';
    st.turn = T('g1');
    return st;
  };
  it('shoots from inside the mist instead of walking out to melee', () => {
    const st = inMist({ x: 9, y: 3 });
    expect(st.zones?.some((z) => z.kind === 'fog')).toBe(true);
    let s = st;
    for (let i = 0; i < 3; i++) {
      const a = nextAiAction(s);
      expect(a.type).not.toBe('move');
      if (a.type === 'attack') { expect(a.weapon).toBe(s.combatants.g1.sb.weapons.find((w) => w.kind === 'ranged')!.key); return; }
      s = act(s, a);
    }
    throw new Error('never shot');
  });
  it('steps away inside the mist from a foe in reach', () => {
    const st = inMist({ x: 4, y: 3 });
    const a = nextAiAction(st);
    expect(a.type).toBe('step');
  });
});
