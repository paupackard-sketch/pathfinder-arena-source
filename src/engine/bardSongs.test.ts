// The other bardic performances (BARD_PLAN §6.7 tests 7-13): Countersong, Distraction, Fascinate, Inspire Competence,
// Suggestion and Well-versed. The framework (rounds, start/maintain/end, Inspire Courage) is tested in bardPerformance.test.ts.
import { describe, expect, it } from 'vitest';
import { act, canBeWoken, createBattle, fascinateBlock, hostileAct, performanceOf, refreshStats, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { generateGladiator } from './generator';
import { actionMenu } from './preview';
import { rollSave, saveChance, songCheck, spellVs } from './magic';
import { Rng } from './rng';
import { SPELLS } from './data/spells';
import { fascinateTargets, inspireCompetenceBonus, performanceDC } from './data/bard';
import { condition } from './effects';
import { cardIdForMenu, allCards } from '../ui/cards';
import { entryForAction } from '../ui/deck';
import type { CharacterSheet } from './types';

const T = (id: string) => ({ actorId: id, standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false });
const bard = (level: number) => generateGladiator({ level, styleId: 'warsinger', raceId: 'human', seed: 8, name: 'Lirael' });
const fighter = (seed: number, name: string) => generateGladiator({ level: 3, styleId: 'brute', raceId: 'human', seed, name });

/** g1 bard and g2 ally on team A; foes g3 (and g4 when `foes` is 2) on team B, far away. It's the bard's turn. */
function party(b: CharacterSheet, foes = 1, foePos = [{ x: 12, y: 3 }, { x: 12, y: 6 }]): BattleState {
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...b, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: fighter(4, 'Ally'), team: 'A', controller: 'ai', ai: 'tactician', pos: { x: 4, y: 3 } },
    ...Array.from({ length: foes }, (_, i) => ({ sheet: fighter(5 + i, `Foe${i + 1}`), team: 'B' as const, controller: 'ai' as const, ai: 'tactician' as const, pos: foePos[i] })),
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = T('g1');
  return st;
}
function nextBardTurn(st: BattleState): BattleState {
  st = act(st, { type: 'endTurn' });
  for (let k = 0; k < 10 && st.turn.actorId !== 'g1'; k++) st = act(st, { type: 'endTurn' });
  return st;
}
/** Makes a creature fail (or pass) every Will save but a natural 20 / 1 (tests are seeded, so this is deterministic). */
const willMod = (st: BattleState, id: string, v: number) => {
  const c = st.combatants[id];
  c.effects.push({ id: 'test_will', name: 'test', source: 'test', rounds: 99, total: 99, mods: [{ target: 'will', value: v, type: 'untyped', source: 'test' }] });
  refreshStats(st, c);
};

describe('countersong and distraction', () => {
  it('spells carry the descriptors (command: language, color spray: pattern, distressing tone: sonic)', () => {
    expect(spellVs(SPELLS.command).language).toBe(true);
    expect(spellVs(SPELLS.color_spray).pattern).toBe(true);
    expect(spellVs(SPELLS.distressing_tone).sonic).toBe(true);
    expect(spellVs(SPELLS.mirror_image).figment).toBe(true);
    expect(spellVs(SPELLS.flare).sonic).toBeUndefined();
  });

  it('countersong: the Perform check replaces a save against a language-dependent effect, for allies, the bard and foes within 30 ft; a verbal spell is not helped', () => {
    let st = party(bard(2), 1, [{ x: 8, y: 3 }]); // foe 25 ft away
    st = act(st, { type: 'perform', id: 'countersong' });
    expect(performanceOf(st.combatants.g1)).toBe('countersong');
    const marker = st.combatants.g1.effects.find((e) => e.id === 'performance')!;
    expect(marker.perf?.check).toBeGreaterThan(0);
    marker.perf!.check = 60;
    expect(songCheck(st, st.combatants.g2, { language: true })?.check).toBe(60);
    expect(songCheck(st, st.combatants.g1, { sonic: true })?.check).toBe(60); // the bard himself
    expect(songCheck(st, st.combatants.g3, { language: true })?.check).toBe(60); // enemies benefit too (D5)
    expect(songCheck(st, st.combatants.g2, { pattern: true })).toBeUndefined(); // that's Distraction's job
    expect(songCheck(st, st.combatants.g2, { spell: true, school: 'enchantment' })).toBeUndefined(); // verbal components alone don't count
    const rng = new Rng(11);
    let withSong = 0, without = 0;
    for (let i = 0; i < 40; i++) {
      if (rollSave(st, rng, st.combatants.g2, 'will', 30, { spell: true, language: true }).ok) withSong++;
      if (rollSave(st, rng, st.combatants.g2, 'will', 30, { spell: true, school: 'enchantment' }).ok) without++;
    }
    expect(withSong).toBe(40);
    expect(without).toBeLessThan(40);
    st.combatants.g3.pos = { x: 15, y: 6 }; // out of range
    expect(songCheck(st, st.combatants.g3, { language: true })).toBeUndefined();
  });

  it('countersong: a lasting language-dependent effect gets a new save each round, using the check', () => {
    let st = party(bard(2));
    const halted = condition('halted', 8, 'Command');
    halted.flags = { ...halted.flags, songSave: 'will', saveDC: 5, saveVs: { spell: true, school: 'enchantment', language: true } };
    st.combatants.g2.effects.push(halted);
    refreshStats(st, st.combatants.g2);
    expect(st.combatants.g2.effects.some((e) => e.id === 'halted')).toBe(true);
    st = act(st, { type: 'perform', id: 'countersong' }); // starting round: the first new save
    expect(st.combatants.g2.effects.some((e) => e.id === 'halted')).toBe(false);
    // Without the song the effect stays.
    const plain = party(bard(2));
    plain.combatants.g2.effects.push(structuredClone(halted));
    expect(nextBardTurn(plain).combatants.g2.effects.some((e) => e.id === 'halted')).toBe(true);
  });

  it('distraction: the same against a pattern effect (Color Spray), but a blind creature gets nothing', () => {
    let st = party(bard(1));
    st = act(st, { type: 'perform', id: 'distraction' });
    st.combatants.g1.effects.find((e) => e.id === 'performance')!.perf!.check = 55;
    expect(songCheck(st, st.combatants.g2, spellVs(SPELLS.color_spray))?.check).toBe(55);
    expect(songCheck(st, st.combatants.g2, spellVs(SPELLS.command))).toBeUndefined();
    st.combatants.g2.effects.push(condition('blinded', 3, 'test'));
    expect(songCheck(st, st.combatants.g2, { pattern: true })).toBeUndefined();
  });

  it('a Color Spray effect on an ally is shaken off by Distraction at the start of the bard\'s next turn', () => {
    let st = party(bard(1));
    const f = condition('stunned', 5, 'Color Spray');
    f.flags = { ...f.flags, songSave: 'will', saveDC: 5, saveVs: spellVs(SPELLS.color_spray) };
    st.combatants.g2.effects.push(f);
    st = act(st, { type: 'perform', id: 'distraction' });
    expect(st.combatants.g2.effects.some((e) => e.id === 'stunned')).toBe(false);
  });
});

describe('fascinate', () => {
  it('1 target at 1st-3rd level, 2 at 4th; Will DC 10 + half level + Cha; the foe takes no actions and has -4 Perception', () => {
    expect(fascinateTargets(1)).toBe(1);
    expect(fascinateTargets(3)).toBe(1);
    expect(fascinateTargets(4)).toBe(2);
    let st = party(bard(1), 2);
    const perc = st.combatants.g3.sb.skills.perception;
    willMod(st, 'g3', -100); willMod(st, 'g4', -100);
    st = act(st, { type: 'perform', id: 'fascinate', target: 'g3' });
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(true);
    expect(st.combatants.g4.effects.some((e) => e.flags?.fascinated)).toBe(false); // one target at 1st level
    expect(st.combatants.g3.sb.skills.perception).toBe(perc - 4);
    expect(st.log.some((l) => l.mech?.some((m) => m.includes(`Will DC ${performanceDC(1, st.combatants.g1.sb.mod.cha)}`)))).toBe(true);
    let l4 = party(bard(4), 2);
    willMod(l4, 'g3', -100); willMod(l4, 'g4', -100);
    l4 = act(l4, { type: 'perform', id: 'fascinate', target: 'g3' });
    expect(l4.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(true);
    expect(l4.combatants.g4.effects.some((e) => e.flags?.fascinated)).toBe(true);
  });

  it('a fascinated foe loses its turns; the fascination ends with the performance', () => {
    let st = party(bard(1));
    willMod(st, 'g3', -100);
    st = act(st, { type: 'perform', id: 'fascinate', target: 'g3' });
    const before = structuredClone(st.combatants.g3.pos);
    st = nextBardTurn(st);
    expect(st.combatants.g3.pos).toEqual(before);
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(true);
    st = act(st, { type: 'endPerformance' });
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(false);
  });

  it('a saved foe cannot be fascinated again this bout; only an unengaged foe within 90 ft that can see you can be', () => {
    let st = party(bard(1));
    willMod(st, 'g3', 100);
    st = act(st, { type: 'perform', id: 'fascinate', target: 'g3' });
    expect(st.combatants.g3.fascSaved).toContain('g1');
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(false);
    expect(fascinateBlock(st, st.combatants.g1, st.combatants.g3)).toMatch(/Resisted/);
    st = act(st, { type: 'endPerformance' });
    expect(() => act(st, { type: 'perform', id: 'fascinate', target: 'g3' })).toThrow(/Resisted/);

    const fresh = party(bard(1));
    expect(fascinateBlock(fresh, fresh.combatants.g1, fresh.combatants.g3)).toBeUndefined();
    fresh.combatants.g3.engaged = true; // already attacked or targeted
    expect(fascinateBlock(fresh, fresh.combatants.g1, fresh.combatants.g3)).toMatch(/fight/);
    const adj = party(bard(1));
    adj.combatants.g2.pos = { x: 11, y: 3 }; // an enemy right next to it
    expect(fascinateBlock(adj, adj.combatants.g1, adj.combatants.g3)).toMatch(/fight/);
    const far = party(bard(1));
    far.combatants.g3.pos = { x: 15, y: 15 };
    expect(fascinateBlock(far, far.combatants.g1, far.combatants.g3)).toBeDefined(); // beyond 90 ft (or no line)
    expect(() => act(adj, { type: 'perform', id: 'fascinate', target: 'g3' })).toThrow();
  });

  it('an attack, a hostile spell or damage breaks it, and an ally shaking the foe free also works', () => {
    const start = () => {
      let st = party(bard(1), 2);
      willMod(st, 'g3', -100);
      st = act(st, { type: 'perform', id: 'fascinate', target: 'g3' });
      expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(true);
      return st;
    };
    // an attack by the bard's friend (even a miss)
    let st = start();
    st.combatants.g2.pos = { x: 11, y: 3 };
    st.turnIdx = st.order.indexOf('g2'); st.turn = T('g2');
    st = act(st, { type: 'attack', target: 'g3', weapon: st.combatants.g2.sb.weapons[0].key });
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(false);
    expect(st.combatants.g3.engaged).toBe(true);
    // any hostile act
    st = start();
    hostileAct(st, st.combatants.g3);
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(false);
    // a teammate of the foe shakes it free (standard action, adjacent)
    st = start();
    expect(canBeWoken(st.combatants.g3)).toBe(true);
    st.combatants.g4.pos = { x: 13, y: 3 };
    st.turnIdx = st.order.indexOf('g4'); st.turn = T('g4');
    st = act(st, { type: 'wake', target: 'g3' });
    expect(st.combatants.g3.effects.some((e) => e.flags?.fascinated)).toBe(false);
  });

  it('the menu offers Fascinate with a target picker; unfit foes show a reason', () => {
    const st = party(bard(1), 2);
    st.combatants.g4.engaged = true;
    const e = actionMenu(st).find((x) => x.id === 'perf:fascinate')!;
    expect(e.needs).toBe('target');
    expect(e.available).toBe(true);
    expect(e.targets!.find((t) => t.targetId === 'g3')?.ok).toBe(true);
    const t4 = e.targets!.find((t) => t.targetId === 'g4')!;
    expect(t4.ok).toBe(false);
    expect(t4.reason).toBeTruthy();
  });
});

describe('inspire competence', () => {
  it('+2 competence on one skill for one ally within 30 ft (+3 at 7th), never the bard; Stealth is refused', () => {
    expect(inspireCompetenceBonus(3)).toBe(2);
    expect(inspireCompetenceBonus(7)).toBe(3);
    expect(() => act(party(bard(2)), { type: 'perform', id: 'inspire_competence', target: 'g2', skill: 'bluff' })).toThrow(/level 3/);
    const st0 = party(bard(3));
    const bluff = st0.combatants.g2.sb.skills.bluff, sm = st0.combatants.g2.sb.skills.senseMotive;
    let st = act(st0, { type: 'perform', id: 'inspire_competence', target: 'g2', skill: 'bluff' });
    expect(st.combatants.g2.sb.skills.bluff).toBe(bluff + 2);
    expect(st.combatants.g2.sb.skills.senseMotive).toBe(sm);
    expect(st.combatants.g1.effects.some((e) => e.id === 'perf_g1')).toBe(false);
    expect(() => act(st0, { type: 'perform', id: 'inspire_competence', target: 'g1', skill: 'bluff' })).toThrow(/himself/);
    expect(() => act(st0, { type: 'perform', id: 'inspire_competence', target: 'g2', skill: 'stealth' })).toThrow(/Stealth/);
    expect(() => act(st0, { type: 'perform', id: 'inspire_competence', target: 'g3', skill: 'bluff' })).toThrow();
    const far = party(bard(3));
    far.combatants.g2.pos = { x: 15, y: 6 };
    expect(() => act(far, { type: 'perform', id: 'inspire_competence', target: 'g2', skill: 'bluff' })).toThrow(/30 ft/);
    // the bonus follows the ally only while in range at the start of the bard's turns
    st.combatants.g2.pos = { x: 15, y: 6 };
    st = nextBardTurn(st);
    expect(st.combatants.g2.sb.skills.bluff).toBe(bluff);
  });

  it('the menu has one card per modelled skill, with allies as targets (Stealth is not offered)', () => {
    const menu = actionMenu(party(bard(3)));
    const ids = menu.filter((e) => e.id.startsWith('perf:inspire_competence:')).map((e) => e.id);
    expect(ids.sort()).toEqual(['perf:inspire_competence:acrobatics', 'perf:inspire_competence:bluff', 'perf:inspire_competence:perception', 'perf:inspire_competence:senseMotive']);
    expect(menu.find((e) => e.id === 'perf:inspire_competence:bluff')!.targets!.map((t) => t.targetId)).toEqual(['g2']);
  });

  it('leaves the cards out when no ally stands within 30 ft', () => {
    const far = party(bard(3));
    far.combatants.g2.pos = { x: 15, y: 6 };
    expect(actionMenu(far).some((e) => e.id.startsWith('perf:inspire_competence:'))).toBe(false);
  });
});

describe('suggestion (6th level)', () => {
  const fascinated = () => {
    let st = party(bard(6));
    willMod(st, 'g3', -100);
    st = act(st, { type: 'perform', id: 'fascinate', target: 'g3' });
    return nextBardTurn(st);
  };
  it('needs a fascinated target; a failed Will save leaves it standing down; it costs a standard action but no performance round', () => {
    expect(actionMenu(party(bard(5))).some((e) => e.id.startsWith('sug:'))).toBe(false);
    expect(() => act(party(bard(6)), { type: 'suggest', target: 'g3', suggestion: 'stand_down' })).toThrow(/Fascinate/);
    let st = fascinated();
    const e = actionMenu(st).find((x) => x.id === 'sug:stand_down')!;
    expect(e.available).toBe(true);
    expect(e.targets!.map((t) => t.targetId)).toEqual(['g3']);
    const rounds = st.combatants.g1.perfLeft;
    st = act(st, { type: 'suggest', target: 'g3', suggestion: 'stand_down' });
    expect(st.turn.standard).toBe(false);
    expect(st.combatants.g1.perfLeft).toBe(rounds);
    expect(performanceOf(st.combatants.g1)).toBe('fascinate');
    const sug = st.combatants.g3.effects.find((x) => x.id === 'sug_g1')!;
    expect(sug.flags?.noActions).toBe(true);
    // It outlasts the performance, and ends when the creature is harmed.
    st = act(st, { type: 'endPerformance' });
    expect(st.combatants.g3.effects.some((x) => x.id === 'fasc_g1')).toBe(false);
    expect(st.combatants.g3.effects.some((x) => x.id === 'sug_g1')).toBe(true);
    hostileAct(st, st.combatants.g3);
    expect(st.combatants.g3.effects.some((x) => x.id === 'sug_g1')).toBe(false);
  });
  it('a saved Will check leaves no suggestion; language-dependent: no effect on Intelligence 2 or less', () => {
    const st = fascinated();
    willMod(st, 'g3', 300);
    const saved = act(st, { type: 'suggest', target: 'g3', suggestion: 'stand_down' });
    expect(saved.combatants.g3.effects.some((x) => x.id === 'sug_g1')).toBe(false);
    expect(saved.combatants.g3.effects.some((x) => x.id === 'fasc_g1')).toBe(true); // fascination goes on
    const animal = fascinated();
    animal.combatants.g3.sb.mod.int = -4;
    expect(() => act(animal, { type: 'suggest', target: 'g3', suggestion: 'stand_down' })).toThrow(/Intelligence/);
    expect(actionMenu(animal).find((x) => x.id === 'sug:stand_down')!.targets![0].ok).toBe(false);
  });
});

describe('well-versed', () => {
  it('+4 on saves against performance, sonic and language-dependent effects from 2nd level; not at 1st, not for archaeologists', () => {
    const chance = (b: CharacterSheet, vs: Parameters<typeof saveChance>[3]) => { const st = party(b); const dc = 10 + st.combatants.g1.sb.saves.will + 5; return saveChance(st.combatants.g1, 'will', dc, vs); };
    expect(chance(bard(2), { sonic: true }) - chance(bard(2), {})).toBeCloseTo(0.2);
    expect(chance(bard(2), { language: true }) - chance(bard(2), {})).toBeCloseTo(0.2);
    expect(chance(bard(2), { performance: true }) - chance(bard(2), {})).toBeCloseTo(0.2);
    expect(chance(bard(1), { sonic: true })).toBeCloseTo(chance(bard(1), {}));
    const arch = { ...bard(3), archetype: 'archaeologist' };
    expect(chance(arch, { sonic: true })).toBeCloseTo(chance(arch, {}));
  });
});

describe('bard AI and menu mapping', () => {
  it('uses Countersong when a friend is held by a language-dependent effect, and Distraction for a pattern effect', () => {
    const lang = party(bard(2));
    const h = condition('halted', 4, 'Command');
    h.flags = { ...h.flags, songSave: 'will', saveDC: 99, saveVs: { spell: true, language: true } };
    lang.combatants.g2.effects.push(h);
    lang.combatants.g1.controller = 'ai';
    expect(nextAiAction(lang)).toEqual({ type: 'perform', id: 'countersong' });
    const pat = party(bard(2));
    const s = condition('stunned', 4, 'Color Spray');
    s.flags = { ...s.flags, songSave: 'will', saveDC: 99, saveVs: spellVs(SPELLS.color_spray) };
    pat.combatants.g2.effects.push(s);
    expect(nextAiAction(pat)).toEqual({ type: 'perform', id: 'distraction' });
  });

  it('fascinates only a foe that is not yet engaged, and only when there are other foes; otherwise Inspire Courage', () => {
    const two = party(bard(2), 2);
    expect(nextAiAction(two)).toMatchObject({ type: 'perform', id: 'fascinate' });
    const one = party(bard(2), 1);
    expect(nextAiAction(one)).toEqual({ type: 'perform', id: 'inspire_courage' });
    const engaged = party(bard(2), 2);
    engaged.combatants.g3.engaged = true; engaged.combatants.g4.engaged = true;
    expect(nextAiAction(engaged)).toEqual({ type: 'perform', id: 'inspire_courage' });
  });

  it('an AI bard of every level finishes bouts against two foes (using fascinate, suggestion, countersong as the case may be)', () => {
    const used = new Set<string>();
    for (let lvl = 1; lvl <= 6; lvl++) for (const arena of ['colosseum', 'medium_rare']) {
      let s = createBattle({ arenaId: arena, seed: 70 + lvl, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: bard(lvl), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: fighter(50 + lvl, 'Ally'), team: 'A', controller: 'ai', ai: 'tactician' },
        { sheet: fighter(60 + lvl, 'Foe'), team: 'B', controller: 'ai', ai: 'tactician' },
        { sheet: fighter(80 + lvl, 'Foe2'), team: 'B', controller: 'ai', ai: 'tactician' },
      ] });
      for (let k = 0; k < 6000 && !s.over; k++) {
        const a = nextAiAction(s);
        if (a.type === 'perform') used.add(a.id);
        if (a.type === 'suggest') used.add('suggestion');
        s = act(s, a);
      }
      expect(s.over, `level ${lvl} ${arena}`).toBeTruthy();
    }
    expect(used.has('fascinate')).toBe(true);
    expect(used.has('inspire_courage')).toBe(true);
  });

  it('every performance card maps to a Codex card and the coach can point at it', () => {
    const ids = new Set(allCards().map((c) => c.id));
    const st = party(bard(6), 2);
    const menu = actionMenu(st);
    const perf = menu.filter((e) => e.id.startsWith('perf:') || e.id.startsWith('sug:'));
    expect(perf.length).toBeGreaterThan(6);
    for (const e of perf) expect(ids.has(cardIdForMenu(e.id)), e.id).toBe(true);
    for (const e of perf) expect(cardIdForMenu(e.id)).toBe('class:bard');
    expect(entryForAction(menu, { type: 'perform', id: 'fascinate', target: 'g3' })).toBe('perf:fascinate');
    expect(entryForAction(menu, { type: 'perform', id: 'inspire_competence', target: 'g2', skill: 'bluff' })).toMatch(/^perf:inspire_competence:/);
  });
});
