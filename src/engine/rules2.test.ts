import { describe, expect, it } from 'vitest';
import { act, applyDamage, checkVictory, createBattle, describeHp, isConscious, isHelpless, knockedOut, roundCap, type BattleState } from './combat';
import { channelEnergy, domainPowers } from './magic';
import { Rng } from './rng';
import type { CharacterSheet } from './types';

const base = (over: Partial<CharacterSheet>): CharacterSheet => ({
  id: 'x', name: 'X', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 1,
  baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 12, cha: 10 }, levelUps: ['str'], feats: [],
  weapons: [{ id: 'greatsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const cleric = (over: Partial<CharacterSheet> = {}) => base({
  name: 'Priest', classId: 'cleric', level: 4, flexibleAbility: 'wis', baseAbilities: { str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 14 },
  weapons: [{ id: 'heavy_mace' }], spells: [['guidance'], ['bless']], domains: ['strength', 'war'], ...over,
});

function battle(fighters: { sheet: CharacterSheet; team: 'A' | 'B'; pos: { x: number; y: number }; controller?: 'human' | 'ai' }[]): BattleState {
  const st = createBattle({
    arenaId: 'medium_rare', seed: 7, settings: { lion: false, autoAoO: true },
    fighters: fighters.map((f) => ({ sheet: f.sheet, team: f.team, controller: f.controller ?? 'human', ai: 'tactician', pos: f.pos })),
  });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('nonlethal damage', () => {
  it('unarmed strikes without Improved Unarmed Strike are nonlethal; with it, lethal', () => {
    const st = battle([
      { sheet: base({ name: 'Brawler', weapons: [{ id: 'unarmed' }] }), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'Monkish', weapons: [{ id: 'unarmed' }], feats: ['improved_unarmed_strike'] }), team: 'B', pos: { x: 4, y: 3 } },
    ]);
    expect(st.combatants.g1.sb.weapons[0].nonlethal).toBe(true);
    expect(st.combatants.g2.sb.weapons[0].nonlethal).toBeUndefined();
  });

  it('staggered at nonlethal = HP, knocked out (not dying) above it, and a KO loses the bout', () => {
    const st = battle([
      { sheet: base({ name: 'A' }), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'B' }), team: 'B', pos: { x: 4, y: 3 } },
    ]);
    const b = st.combatants.g2;
    applyDamage(st, b, b.hp, undefined, { nonlethal: true });
    expect(isConscious(b)).toBe(true);
    expect(b.hp).toBe(b.sb.hpMax); // lethal HP untouched
    applyDamage(st, b, 1, undefined, { nonlethal: true });
    expect(knockedOut(b)).toBe(true);
    expect(isHelpless(b)).toBe(true);
    expect(describeHp(b)).toBe('knocked out');
    checkVictory(st);
    expect(st.over?.winner).toBe('A');
  });

  it('nonlethal beyond max HP becomes lethal damage', () => {
    const st = battle([
      { sheet: base({ name: 'A' }), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'B' }), team: 'B', pos: { x: 4, y: 3 } },
    ]);
    const b = st.combatants.g2;
    applyDamage(st, b, b.sb.hpMax + 3, undefined, { nonlethal: true });
    expect(b.nonlethal).toBe(b.sb.hpMax);
    expect(b.hp).toBe(b.sb.hpMax - 3);
  });

  it('council ruling: orc ferocity is knocked out by nonlethal only at negative Con', () => {
    const st = battle([
      { sheet: base({ name: 'A' }), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'Orc', raceId: 'half_orc' }), team: 'B', pos: { x: 4, y: 3 } },
    ]);
    const o = st.combatants.g2;
    expect(o.sb.flags.ferocity).toBe(true);
    applyDamage(st, o, o.hp + 2, undefined, { nonlethal: true });
    expect(isConscious(o)).toBe(true);
    applyDamage(st, o, o.sb.conScore, undefined, { nonlethal: true });
    expect(knockedOut(o)).toBe(true);
  });
});

describe('Selective Channeling', () => {
  it('positive channel skips enemies (up to Cha mod)', () => {
    const st = battle([
      { sheet: cleric({ feats: ['selective_channeling'] }), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'Foe' }), team: 'B', pos: { x: 4, y: 3 } },
      { sheet: base({ name: 'Friend' }), team: 'A', pos: { x: 3, y: 4 } },
    ]);
    const [foe, friend] = [st.combatants.g2, st.combatants.g3];
    foe.hp -= 10; friend.hp -= 10;
    const r = new Rng(st.rng);
    channelEnergy(st, r, st.combatants.g1);
    expect(foe.hp).toBe(foe.sb.hpMax - 10);
    expect(friend.hp).toBeGreaterThan(friend.sb.hpMax - 10);
  });
});

describe('domain powers', () => {
  it('Strength and War clerics get Strength Surge and Battle Rage, 3 + Wis uses, lasting until the cleric\'s next turn', () => {
    let st = battle([
      { sheet: cleric(), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'Friend' }), team: 'A', pos: { x: 3, y: 4 } },
      { sheet: base({ name: 'Foe' }), team: 'B', pos: { x: 12, y: 3 } },
    ]);
    const c = st.combatants.g1;
    expect(domainPowers(c).map((p) => p.id).sort()).toEqual(['battle_rage', 'strength_surge']);
    expect(c.powerUses?.battle_rage).toBe(7); // 3 + Wis 18 (16 + human +2) = +4
    const dmgBefore = st.combatants.g2.sb.weapons[0].dmg.bonus;
    st = act(st, { type: 'domainPower', power: 'battle_rage', target: 'g2' });
    expect(st.combatants.g1.powerUses?.battle_rage).toBe(6);
    expect(st.combatants.g2.sb.weapons[0].dmg.bonus).toBe(dmgBefore + 2); // ½ of level 4
    // run turns until the cleric's next turn begins: the bonus is gone
    for (let i = 0; i < 6 && !(st.turn.actorId === 'g1' && st.round > 1); i++) st = act(st, { type: 'endTurn' });
    expect(st.combatants.g2.effects.some((e) => e.id === 'battle_rage')).toBe(false);
  });
});

describe('familiars', () => {
  it('a wizard\'s familiar joins next to its master, acts on the master\'s initiative, and does not decide the bout', () => {
    const wiz = base({ name: 'Mage', classId: 'wizard', flexibleAbility: 'int', baseAbilities: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 }, weapons: [{ id: 'quarterstaff' }], spells: [['daze'], ['sleep']], familiar: 'toad' });
    const st = battle([
      { sheet: wiz, team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'Foe' }), team: 'B', pos: { x: 10, y: 3 } },
    ]);
    const fam = st.combatants.g1f;
    expect(fam).toBeDefined();
    expect(fam.sb.size).toBe('tiny');
    expect(fam.companionOf).toBe('g1');
    expect(st.order.indexOf('g1f')).toBe(st.order.indexOf('g1') + 1);
    // toad: +3 HP to the master; familiar has half the master's max HP
    const plain = battle([{ sheet: { ...wiz, familiar: undefined }, team: 'A', pos: { x: 3, y: 3 } }, { sheet: base({}), team: 'B', pos: { x: 10, y: 3 } }]);
    expect(st.combatants.g1.sb.hpMax).toBe(plain.combatants.g1.sb.hpMax + 3);
    expect(fam.sb.hpMax).toBe(Math.floor(st.combatants.g1.sb.hpMax / 2));
    // master down, familiar standing: the master's side has lost
    st.combatants.g1.hp = -1;
    checkVictory(st);
    expect(st.over?.winner).toBe('B');
  });

  it('wake action ends magical sleep', () => {
    let st = battle([
      { sheet: base({ name: 'A' }), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({ name: 'Sleepy' }), team: 'A', pos: { x: 4, y: 3 } },
      { sheet: base({ name: 'Foe' }), team: 'B', pos: { x: 12, y: 3 } },
    ]);
    st.combatants.g2.effects.push({ id: 'asleep', name: 'Asleep', source: 'Sleep', mods: [], rounds: 10, total: 10, flags: { helpless: true, wakeOnDamage: true } });
    st = act(st, { type: 'wake', target: 'g2' });
    expect(st.combatants.g2.effects.length).toBe(0);
  });
});

describe('round cap', () => {
  it('AI-only bouts cap at 100 rounds; human bouts use the setting (0 = none)', () => {
    const ai = battle([
      { sheet: base({}), team: 'A', pos: { x: 3, y: 3 }, controller: 'ai' },
      { sheet: base({}), team: 'B', pos: { x: 9, y: 3 }, controller: 'ai' },
    ]);
    expect(roundCap(ai)).toBe(100);
    const human = battle([
      { sheet: base({}), team: 'A', pos: { x: 3, y: 3 } },
      { sheet: base({}), team: 'B', pos: { x: 9, y: 3 }, controller: 'ai' },
    ]);
    expect(roundCap(human)).toBe(0);
    human.settings.humanRoundCap = 50;
    expect(roundCap(human)).toBe(50);
  });
});
