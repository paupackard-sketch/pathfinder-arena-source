import { describe, expect, it } from 'vitest';
import { allCards, cardIdForMenu, gladiatorDeck, searchCards } from './cards';
import { createBattle } from '../engine/combat';
import { newGladiator } from '../engine/campaign';
import { FORUM_ROSTER, forumSheet } from '../engine/data/roster';
import { actionMenu } from '../engine/preview';
import { SPELLS } from '../engine/data/spells';
import { WEAPONS } from '../engine/data/items';
import { FEATS } from '../engine/data/feats';
import { CLASSES } from '../engine/data/classes';
import { RACES } from '../engine/data/races';
import { ARENAS } from '../engine/data/arenas';
import { CONSUMABLES } from '../engine/data/consumables';

describe('card codex', () => {
  const cards = allCards();

  it('has a card for every spell, feat, class, race, arena and consumable in the data', () => {
    const ids = new Set(cards.map((c) => c.id));
    for (const id of Object.keys(SPELLS)) expect(ids.has(`spell:${id}`)).toBe(true);
    for (const id of Object.keys(FEATS)) expect(ids.has(`feat:${id}`)).toBe(true);
    for (const id of Object.keys(CLASSES)) expect(ids.has(`class:${id}`)).toBe(true);
    for (const id of Object.keys(RACES)) expect(ids.has(`race:${id}`)).toBe(true);
    for (const id of Object.keys(ARENAS)) expect(ids.has(`arena:${id}`)).toBe(true);
    for (const id of Object.keys(CONSUMABLES)) expect(ids.has(`item:${id}`)).toBe(true);
  });

  it('card ids are unique and every card has a title and text', () => {
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    for (const c of cards) {
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.text.length).toBeGreaterThan(0);
      expect(c.text).not.toMatch(/undefined|NaN/);
      for (const [, v] of c.stats) expect(v).not.toMatch(/undefined|NaN/);
    }
  });

  it('rule cards include the charge corner ruling', () => {
    const charge = cards.find((c) => c.id === 'rule:charge')!;
    expect(charge.text).toMatch(/line of sight/);
    expect(charge.note).toMatch(/corner/);
  });

  it('search finds cards across kinds and filters by kind', () => {
    expect(searchCards(cards, 'all', 'fire').length).toBeGreaterThan(1);
    expect(searchCards(cards, 'spell', '').every((c) => c.kind === 'spell')).toBe(true);
    expect(searchCards(cards, 'all', 'zzzz-no-such-card')).toHaveLength(0);
  });

  it('every battle action of every forum gladiator opens a real rule card (right-click in the deck)', () => {
    const ids = new Set(cards.map((c) => c.id));
    const foe = newGladiator({ name: 'Foe', styleId: 'brute', raceId: 'human', seed: 2 });
    const unknown = new Set<string>();
    for (const g of FORUM_ROSTER) for (const level of [1, 6]) {
      const me = forumSheet(g.id, 32, level);
      const st = createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
        { sheet: { ...me, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
        { sheet: { ...foe, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
      ] });
      st.turnIdx = st.order.indexOf('g1');
      st.turn = { actorId: 'g1', standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
      for (const e of actionMenu(st)) {
        const card = cardIdForMenu(e.id);
        expect(ids.has(card), `${e.id} → ${card}`).toBe(true);
        if (card === 'rule:turn') unknown.add(e.id.split(':')[0]);
      }
    }
    expect([...unknown]).toEqual([]);
  });

  it('a gladiator deck holds a card for their class, race, every feat, spell and piece of gear', () => {
    for (const g of FORUM_ROSTER) {
      const sb = forumSheet(g.id, 32, 6);
      const ids = new Set(gladiatorDeck(sb).map((c) => c.id));
      expect(ids.has('class:' + sb.classId), g.id).toBe(true);
      expect(ids.has('race:' + sb.raceId), g.id).toBe(true);
      for (const f of sb.feats) expect(ids.has('feat:' + f.split(':')[0]), g.id + ' ' + f).toBe(true);
      for (const w of sb.weapons) if (w.id !== 'unarmed' && WEAPONS[w.id]?.prof !== 'natural') expect(ids.has('weapon:' + w.id), g.id + ' ' + w.id).toBe(true);
      for (const sp of [...(sb.spells ?? []).flat(), ...(sb.spellsKnown ?? []).flat()]) expect(ids.has('spell:' + sp), g.id + ' ' + sp).toBe(true);
      if (sb.armor) expect(ids.has('armor:' + sb.armor.id), g.id).toBe(true);
    }
  });
});
