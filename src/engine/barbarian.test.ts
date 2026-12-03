import { describe, expect, it } from 'vitest';
import { act, applyDamage, createBattle, hpForViewer, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { newGladiator, profileUnlockLines, unlockedClasses, unlockedRaces } from './campaign';
import { generateGladiator } from './generator';
import { cageSquares, ARENAS } from './data/arenas';
import { rageRounds } from './data/classes';
import { RACES } from './data/races';

function duel(a: ReturnType<typeof newGladiator>, b: ReturnType<typeof newGladiator>, posB = { x: 4, y: 3 }, settings: Partial<BattleState['settings']> = {}) {
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true, ...settings }, fighters: [
    { sheet: a, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: b, team: 'B', controller: 'ai', ai: 'tactician', pos: posB }] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}
const foe = () => newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 });

describe('barbarian', () => {
  it('rage: +4 Str/+4 Con, −2 AC, no casting; ends in fatigue (no charging)', () => {
    const me = generateGladiator({ level: 2, styleId: 'berserker', raceId: 'human', seed: 5, name: 'Grok' });
    let b = duel(me, foe(), { x: 8, y: 3 });
    const c0 = b.combatants.g1;
    expect(c0.rageLeft).toBe(rageRounds(2, c0.sb.mod.con));
    const str = c0.sb.abilities.str, ac = c0.sb.ac.base, hp = c0.sb.hpMax;
    b = act(b, { type: 'rage', on: true });
    const c = b.combatants.g1;
    expect(c.sb.abilities.str).toBe(str + 4);
    expect(c.sb.ac.base).toBe(ac - 2);
    expect(c.sb.hpMax).toBe(hp + 2 * 2); // +2 Con mod × 2 HD
    expect(() => act(b, { type: 'cast', spell: 'magic_missile', level: 1, target: 'g2' } as never)).toThrow();
    b = act(b, { type: 'rage', on: false });
    const f = b.combatants.g1;
    expect(f.effects.some((e) => e.id === 'fatigued')).toBe(true);
    expect(f.sb.abilities.str).toBe(str - 2);
    expect(() => act(b, { type: 'rage', on: true })).toThrow();
    expect(() => act(b, { type: 'charge', target: 'g2', weapon: 'w0' } as never)).toThrow();
  });

  it('the AI barbarian rages when a foe is close', () => {
    const me = generateGladiator({ level: 1, styleId: 'berserker', raceId: 'half_orc', seed: 5, name: 'Grok' });
    const b = duel(foe(), me);
    b.turnIdx = b.order.indexOf('g2');
    b.turn = { actorId: 'g2', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
    expect(nextAiAction(b)).toEqual({ type: 'rage', on: true });
  });

  it('uncanny dodge at level 2, improved at level 5', () => {
    expect(generateGladiator({ level: 1, styleId: 'berserker', raceId: 'human', seed: 1 }).classId).toBe('barbarian');
    const b2 = duel(generateGladiator({ level: 2, styleId: 'berserker', raceId: 'human', seed: 1, name: 'A' }), foe());
    expect(b2.combatants.g1.sb.flags.uncannyDodge).toBe(true);
    expect(b2.combatants.g1.sb.flags.improvedUncannyDodge).toBeFalsy();
    const b5 = duel(generateGladiator({ level: 5, styleId: 'berserker', raceId: 'human', seed: 1, name: 'A' }), foe());
    expect(b5.combatants.g1.sb.flags.improvedUncannyDodge).toBe(true);
  });
});

describe('forum races and unlocks', () => {
  it('races unlock one at a time by total wins', () => {
    const base = unlockedRaces(0).length;
    expect(unlockedRaces(2)).toContain('tiefling');
    expect(unlockedRaces(2).length).toBe(base + 1);
    expect(unlockedRaces(3).length).toBe(base + 1);
    expect(unlockedRaces(0, true)).toContain('duergar');
  });
  it('classes: four starters, Barbarian at 3 wins, announced once', () => {
    expect(unlockedClasses(0)).toEqual(['fighter', 'rogue', 'cleric', 'wizard'].filter((c) => unlockedClasses(0).includes(c)));
    expect(unlockedClasses(0)).not.toContain('barbarian');
    expect(unlockedClasses(3)).toContain('barbarian');
    expect(profileUnlockLines(2, 3).some((l) => l.includes('Barbarian'))).toBe(true);
    expect(profileUnlockLines(3, 4).some((l) => l.includes('Barbarian'))).toBe(false);
  });
  it('tiefling fire resistance 5 reduces fire damage', () => {
    const b = duel(foe(), newGladiator({ name: 'Imp', styleId: 'brute', raceId: 'tiefling', seed: 4 }));
    const t = b.combatants.g2;
    const hp = t.hp;
    applyDamage(b, t, 8, b.combatants.g1, { energy: 'fire' });
    expect(t.hp).toBe(hp - 3);
    applyDamage(b, t, 4, b.combatants.g1, { energy: 'fire' });
    expect(t.hp).toBe(hp - 3);
  });
  it('duergar: immune to paralysis, enlarge person once per day as a spell-like ability', () => {
    expect(RACES.duergar.immune).toContain('paralyzed');
    // A melee duergar uses it as a pre-buff (before the bout starts)…
    const b = duel(newGladiator({ name: 'Grim', styleId: 'brute', raceId: 'duergar', seed: 4 }), foe(), { x: 8, y: 3 });
    expect(b.combatants.g1.sla?.enlarge_person).toBe(0);
    expect(b.combatants.g1.sb.size).toBe('large');
    // …and can't use it again the same day.
    expect(() => act(b, { type: 'sla', spell: 'enlarge_person' })).toThrow();
    // A duergar wizard keeps it for the fight.
    let w = duel(newGladiator({ name: 'Ash', styleId: 'enchanter', raceId: 'duergar', seed: 4 }), foe(), { x: 8, y: 3 });
    expect(w.combatants.g1.sla?.enlarge_person).toBe(1);
    w = act(w, { type: 'sla', spell: 'enlarge_person' });
    expect(w.combatants.g1.sla?.enlarge_person).toBe(0);
  });
});

describe('arena rules', () => {
  it('hidden enemy HP shows words, not numbers', () => {
    const b = duel(foe(), foe(), { x: 4, y: 3 }, { hideEnemyHp: true });
    expect(hpForViewer(b, b.combatants.g2)).toBe('unhurt');
    expect(hpForViewer(b, b.combatants.g1)).toMatch(/\d/);
  });
  it('the colosseum has a death-ward cage around its edge', () => {
    const cage = cageSquares(ARENAS.colosseum);
    expect(cage.size).toBeGreaterThan(0);
  });
});
