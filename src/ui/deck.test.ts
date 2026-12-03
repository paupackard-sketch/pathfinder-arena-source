import { describe, expect, it } from 'vitest';
import { act, createBattle, profileOf } from '../engine/combat';
import { nextAiAction } from '../engine/ai';
import { newGladiator } from '../engine/campaign';
import { forumSheet } from '../engine/data/roster';
import { actionMenu } from '../engine/preview';
import { coach } from '../engine/coach';
import { DECK_TABS, deckTab, deckView, defaultTab, entryForAction } from './deck';
import type { CharacterSheet } from '../engine/types';
import { condition } from '../engine/effects';

function battle(a: CharacterSheet, gap = 1) {
  const b = newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 });
  const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 3 + gap, y: 3 } },
  ] });
  st.turnIdx = st.order.indexOf('g1');
  st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('battle action deck', () => {
  it('every menu entry of several classes lands in a known tab (attack, maneuvers, magic all present)', () => {
    const tabs = new Set<string>();
    for (const id of ['ate', 'baba_yaga', 'corleth', 'artemisa', 'clymene']) {
      for (const e of actionMenu(battle(forumSheet(id)))) {
        const t = deckTab(e);
        expect(DECK_TABS.map((x) => x.id)).toContain(t);
        tabs.add(t);
      }
    }
    for (const t of ['attack', 'move', 'maneuver', 'magic']) expect(tabs).toContain(t);
  });

  it('only possible cards show by default; the rest sit behind "show all"', () => {
    const menu = actionMenu(battle(forumSheet('corleth')));
    for (const t of DECK_TABS) {
      const v = deckView(menu, t.id, false);
      expect(v.shown.every((e) => e.available)).toBe(true);
      const all = deckView(menu, t.id, true);
      expect(all.shown.length).toBe(v.shown.length + v.hidden);
    }
    const counts = deckView(menu, 'attack', false).tabs;
    expect(counts.reduce((s, t) => s + t.total, 0)).toBe(menu.length);
  });

  it('the coach’s pick is found in the deck and opens its tab', () => {
    const st = battle(forumSheet('corleth'));
    const menu = actionMenu(st);
    const advice = coach(structuredClone(st))!;
    const id = entryForAction(menu, advice.action);
    expect(id).toBeDefined();
    expect(defaultTab(menu, id)).toBe(deckTab(menu.find((e) => e.id === id)!));
  });
});

describe('coup de grace card on a sleeping foe (playtest 2026-11-30)', () => {
  const sleeper = (moved: boolean) => {
    const st = battle(newGladiator({ name: 'Me', styleId: 'brute', raceId: 'human', seed: 5 }));
    st.combatants.g2.effects.push(condition('asleep', 10, 'Sleep'));
    if (moved) { st.turn.move = false; st.turn.movedFt = 20; }
    return st;
  };
  it('is lit when you have not moved', () => {
    const e = actionMenu(sleeper(false)).find((x) => x.id.startsWith('cdg:'))!;
    expect(e.available).toBe(true);
    expect(e.targets?.[0].ok).toBe(true);
  });
  it('stays visible (dark, with the reason) after you moved', () => {
    const menu = actionMenu(sleeper(true));
    const e = menu.find((x) => x.id.startsWith('cdg:'))!;
    expect(e.available).toBe(false);
    expect(e.reason).toMatch(/full-round/);
    expect(deckView(menu, 'attack', false).shown.map((x) => x.id)).toContain(e.id);
  });
});

describe('coup de grace with a bow or crossbow when adjacent (PF1 Core; ISSUES 2026-12-01)', () => {
  const archer = (gap: number) => {
    const st = battle(newGladiator({ name: 'Archer', styleId: 'ranger_archer', raceId: 'human', seed: 5 }), gap);
    st.combatants.g2.effects.push(condition('asleep', 10, 'Sleep'));
    return st;
  };
  it('the bow in hand can deliver it from the next square', () => {
    const st = archer(1);
    const bow = profileOf(st.combatants.g1, st.combatants.g1.wielded)!;
    expect(bow.kind).toBe('ranged');
    const e = actionMenu(st).find((x) => x.id.startsWith('cdg:'))!;
    expect(e.weapon).toBe(bow.key);
    expect(e.available).toBe(true);
    expect(e.targets?.[0].ok).toBe(true);
    const hp = st.combatants.g2.hp;
    const after = act(st, { type: 'coupDeGrace', target: 'g2', weapon: bow.key });
    expect(after.combatants.g2.hp < hp || after.combatants.g2.conditions.some((c) => c.id === 'dead')).toBe(true);
  });
  it('but not from 10 ft away', () => {
    const st = archer(2);
    const bow = profileOf(st.combatants.g1, st.combatants.g1.wielded)!;
    const e = actionMenu(st).find((x) => x.id.startsWith('cdg:'))!;
    expect(e.targets?.[0].ok).toBe(false);
    expect(e.targets?.[0].reason).toMatch(/next to them/);
    expect(() => act(st, { type: 'coupDeGrace', target: 'g2', weapon: bow.key })).toThrow(/next to the target/);
  });
  it('an AI archer next to a sleeping foe uses it', () => {
    const st = archer(1);
    st.combatants.g1.controller = 'ai';
    expect(nextAiAction(st)).toMatchObject({ type: 'coupDeGrace', target: 'g2' });
  });
});
