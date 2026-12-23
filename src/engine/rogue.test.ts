import { describe, expect, it } from 'vitest';
import { act, attackContext, createBattle, feintOdds, threatens, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { buildStatBlock } from './character';
import { generateGladiator } from './generator';
import { canHide } from './stealth';
import type { CharacterSheet } from './types';

const base = (over: Partial<CharacterSheet>): CharacterSheet => ({
  id: 'x', name: 'X', raceId: 'human', flexibleAbility: 'str', classId: 'fighter', level: 1,
  baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 12, cha: 10 }, levelUps: ['str'], feats: [],
  weapons: [{ id: 'greatsword' }], gold: 0, portrait: { hue: 0, glyph: 'sword' }, xp: 0, record: { wins: 0, losses: 0 }, ...over,
});
const rogue = (over: Partial<CharacterSheet> = {}) => base({
  name: 'Rogue', classId: 'rogue', level: 3, flexibleAbility: 'dex', baseAbilities: { str: 10, dex: 17, con: 14, int: 13, wis: 12, cha: 14 },
  weapons: [{ id: 'rapier' }, { id: 'light_crossbow' }], feats: ['weapon_finesse', 'combat_expertise', 'improved_feint'], ...over,
});

function duel(a: CharacterSheet, b: CharacterSheet, posA = { x: 3, y: 3 }, posB = { x: 4, y: 3 }, seed = 5, arenaId = 'medium_rare'): BattleState {
  const st = createBattle({ arenaId, seed, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: posA },
    { sheet: b, team: 'B', controller: 'human', ai: 'tactician', pos: posB },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('skills', () => {
  it('rogues get class skills at full ranks; small size helps Stealth; armor check penalty hurts', () => {
    const r = buildStatBlock(rogue());
    // Stealth: 3 ranks + 3 class + Dex(+4 with the human +2 → 19) − ACP 0
    expect(r.skills.stealth).toBe(3 + 3 + 4);
    const halfling = buildStatBlock(rogue({ raceId: 'halfling', flexibleAbility: undefined }));
    expect(halfling.skills.stealth).toBeGreaterThan(r.skills.stealth); // +4 size
    const plated = buildStatBlock(base({ armor: { id: 'full_plate' } }));
    expect(plated.skills.acrobatics).toBeLessThan(buildStatBlock(base({})).skills.acrobatics);
  });
});

describe('feint', () => {
  it('a successful feint denies Dex to the next melee attack (sneak attack) and is used up', () => {
    for (let seed = 1; seed < 30; seed++) {
      let st = duel(rogue(), base({ name: 'Brute', baseAbilities: { str: 17, dex: 16, con: 14, int: 10, wis: 8, cha: 10 } }), undefined, undefined, seed);
      expect(feintOdds(st.combatants.g1, st.combatants.g2).dc).toBe(10 + 1 + (-1));
      st = act(st, { type: 'feint', target: 'g2' });
      expect(st.turn.move).toBe(false); // Improved Feint: a move action
      if (!st.combatants.g2.feint) continue;
      const ctx = attackContext(st, st.combatants.g1, st.combatants.g2, st.combatants.g1.sb.weapons[0]);
      expect(ctx.sneak).toBe(true);
      st = act(st, { type: 'attack', target: 'g2', weapon: 'w0' });
      expect(st.combatants.g2.feint).toBeUndefined();
      return;
    }
    throw new Error('feint never landed');
  });
});

describe('stealth', () => {
  it('cannot hide in the open; can hide in smoke; hidden = no AoOs and sneak attack, revealed by attacking', () => {
    let st = duel(rogue({ items: ['smokestick'] }), base({ name: 'Watcher' }), { x: 3, y: 3 }, { x: 9, y: 3 });
    expect(canHide(st, st.combatants.g1).ok).toBe(false);
    st = act(st, { type: 'useItem', item: 'smokestick' });
    expect(st.zones?.some((z) => z.kind === 'fog')).toBe(true);
    expect(canHide(st, st.combatants.g1).ok).toBe(true);
    let hidden: BattleState | null = null;
    for (let seed = 1; seed < 40 && !hidden; seed++) {
      const s = { ...st, rng: seed * 7919 };
      const after = act(s, { type: 'hide' });
      if (after.combatants.g1.effects.some((e) => e.flags?.hidden)) hidden = after;
    }
    expect(hidden).not.toBeNull();
    const me = hidden!.combatants.g1, foe = hidden!.combatants.g2;
    expect(threatens(foe, me)).toBe(false);
    hidden!.combatants.g2.pos = { x: 5, y: 3 };
    hidden!.turn.standard = true;
    const ctx = attackContext(hidden!, me, foe, me.sb.weapons[1]);
    expect(ctx.sneak).toBe(true);
  });

  it('search: a successful Perception check reveals the hider', () => {
    const st = duel(rogue(), base({ name: 'Seeker', baseAbilities: { str: 17, dex: 13, con: 14, int: 10, wis: 18, cha: 10 } }), { x: 3, y: 3 }, { x: 6, y: 3 });
    st.combatants.g1.effects.push({ id: 'hidden', name: 'Hidden', source: 'Stealth', mods: [], rounds: Infinity, total: Infinity, flags: { hidden: true, invisible: true }, check: 1 });
    st.turnIdx = st.order.indexOf('g2');
    st.turn = { ...st.turn, actorId: 'g2', move: true, standard: true };
    const after = act(st, { type: 'search' });
    expect(after.combatants.g1.effects.some((e) => e.flags?.hidden)).toBe(false);
  });
});

describe('consumables', () => {
  it('potion of invisibility as a pre-buff; tanglefoot bag entangles', () => {
    const g = generateGladiator({ level: 3, styleId: 'skulker', raceId: 'halfling', seed: 3 });
    expect(g.items).toContain('potion_invisibility');
    expect(g.preBuffs).toContain('item:potion_invisibility');
    const st = createBattle({ arenaId: 'colosseum', seed: 2, settings: { lion: false, autoAoO: true }, fighters: [
      { sheet: g, team: 'A', controller: 'ai', ai: 'tactician' }, { sheet: base({}), team: 'B', controller: 'ai', ai: 'tactician' }] });
    expect(st.combatants.g1.effects.some((e) => e.id === 'invisibility')).toBe(true);
    expect(st.combatants.g1.items).not.toContain('potion_invisibility');

    for (let seed = 1; seed < 30; seed++) {
      let s = duel(rogue({ items: ['tanglefoot_bag'] }), base({ name: 'Target' }), { x: 3, y: 3 }, { x: 6, y: 3 }, seed);
      s = act(s, { type: 'useItem', item: 'tanglefoot_bag', target: 'g2' });
      if (s.combatants.g2.effects.some((e) => e.id === 'entangled')) { expect(s.combatants.g1.items).toEqual([]); return; }
    }
    throw new Error('tanglefoot never hit');
  });
});

describe('bot playtest fixes (2026-12-23)', () => {
  it('a sniper hidden in its own smoke shoots instead of drawing a melee weapon and waiting', () => {
    let st = duel(rogue({ items: ['smokestick'], weapons: [{ id: 'light_crossbow' }, { id: 'short_sword' }] }), base({ name: 'Archer', weapons: [{ id: 'longbow' }, { id: 'longsword' }] }), { x: 3, y: 3 }, { x: 7, y: 3 });
    st = act(st, { type: 'useItem', item: 'smokestick' });
    const me = st.combatants.g1;
    me.wielded = me.sb.weapons.find((w) => w.kind === 'ranged')!.key;
    me.effects.push({ id: 'hidden', name: 'Hidden', source: 'Stealth', mods: [], rounds: Infinity, total: Infinity, flags: { hidden: true, invisible: true }, check: 30 });
    st.turn = { ...st.turn, move: false, standard: true, hideTried: true };
    const a = nextAiAction(st);
    expect(a.type).toBe('attack');
    expect((a as { weapon?: string }).weapon).toBe(me.wielded);
  });

  it('the AI stops disarming a foe it has already disarmed twice', () => {
    const disarmer = base({ name: 'Disarmer', level: 3, feats: ['combat_expertise', 'improved_disarm'], baseAbilities: { str: 18, dex: 13, con: 14, int: 13, wis: 10, cha: 10 } });
    const foe = base({ name: 'Foe', weapons: [{ id: 'dagger' }], baseAbilities: { str: 8, dex: 8, con: 10, int: 10, wis: 10, cha: 10 } });
    const pick = (times: number) => {
      const st = duel(disarmer, foe);
      st.combatants.g1.controller = 'ai'; st.combatants.g1.disarmedTimes = 0;
      st.combatants.g2.disarmedTimes = times;
      st.turn = { ...st.turn, move: false };
      let s = st, a = nextAiAction(s);
      for (let i = 0; i < 4 && a.type === 'toggle'; i++) { s = act(s, a); a = nextAiAction(s); } // free toggles first (AoOs: disarm)
      return a;
    };
    expect(pick(0)).toMatchObject({ type: 'maneuver', maneuver: 'disarm' });
    expect(pick(2)).not.toMatchObject({ type: 'maneuver', maneuver: 'disarm' });
  });
});

describe('stuck in a web with nothing to do (bot playtest 2026-12-23)', () => {
  it('a webbed caster with no target in range tries to break free instead of ending its turn', () => {
    const wiz = { ...generateGladiator({ level: 1, styleId: 'enchanter', seed: 3 }), weapons: [{ id: 'dagger' }], preBuffs: [] };
    const st = duel(wiz, base({ name: 'Far' }), { x: 2, y: 8 }, { x: 18, y: 8 }, 5, 'colosseum');
    const me = st.combatants.g1;
    me.controller = 'ai';
    me.slots = me.slots.filter((k) => k.level === 0); // spells spent: only close-range cantrips left
    me.effects.push({ id: 'webbed', name: 'Stuck in a web', source: 'Web', mods: [], rounds: Infinity, total: Infinity, harmful: true, flags: { stuck: true } });
    expect(nextAiAction(st)).toEqual({ type: 'escape' });
  });
});
