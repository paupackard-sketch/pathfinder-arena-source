import { beforeEach, describe, expect, it } from 'vitest';
import { applyFamilyBout, newCampaign } from './campaign';
import { forumSheet } from './data/roster';
import { addPlayer, allHeroes, loadPlayers, readBookOf, writeBookOf, type SaveBook } from '../ui/saves';

const camp = (id: string) => newCampaign(forumSheet(id), 'gladiator', 5);

describe('family bouts', () => {
  it('ranked: the winner and the loser each get the PF bout rewards and a record entry', () => {
    const a = camp('corleth');
    const b = camp('artemisa');
    const [la, lb] = [a.gladiator.level, b.gladiator.level];
    const ra = applyFamilyBout(a, true, 'Artemisa (Kid)', 'colosseum', true, []);
    const rb = applyFamilyBout(b, false, 'Corleth (Dad)', 'colosseum', true, []);
    expect(a.gladiator.record.wins).toBe(1);
    expect(b.gladiator.record.losses).toBe(1);
    expect(a.history[0]).toMatchObject({ family: true, won: true, xp: 1000, gold: 500 * la });
    expect(b.history[0]).toMatchObject({ family: true, won: false, xp: 500, gold: 200 * lb });
    expect(ra.lines[0]).toMatch(/Victory/);
    expect(rb.lines[0]).toMatch(/Defeat/);
  });

  it('friendly: nothing changes but the history line', () => {
    const a = camp('corleth');
    const before = structuredClone(a.gladiator);
    applyFamilyBout(a, false, 'X', 'colosseum', false, []);
    expect(a.gladiator).toEqual(before);
    expect(a.history[0]).toMatchObject({ xp: 0, gold: 0, family: true });
  });

  it('a draw counts for neither record', () => {
    const a = camp('corleth');
    applyFamilyBout(a, null, 'X', 'colosseum', true, []);
    expect(a.gladiator.record).toMatchObject({ wins: 0, losses: 0 });
    expect(a.history[0].xp).toBe(500);
  });
});

describe('family heroes across players', () => {
  beforeEach(() => {
    const mem = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
  });

  it('lists every player’s heroes and writes one player’s book without touching another', () => {
    let l = addPlayer(loadPlayers(), 'Dad', '🦁');
    l = addPlayer(l, 'Kid', '🦊');
    const [dad, kid] = l.players;
    const book = (slot: string, id: string): SaveBook => ({ version: 1, active: slot, slots: { [slot]: camp(id) }, profile: { totalWins: 0 } });
    writeBookOf(dad.id, book('h1', 'corleth'));
    writeBookOf(kid.id, book('h2', 'artemisa'));
    const heroes = allHeroes();
    expect(heroes.map((h) => `${h.playerName}:${h.slotId}`).sort()).toEqual(['Dad:h1', 'Kid:h2']);
    const kb = readBookOf(kid.id)!;
    applyFamilyBout(kb.slots.h2, true, 'Corleth (Dad)', 'colosseum', true, []);
    writeBookOf(kid.id, kb);
    expect(readBookOf(kid.id)!.slots.h2.gladiator.record.wins).toBe(1);
    expect(readBookOf(dad.id)!.slots.h1.gladiator.record.wins).toBe(0);
  });
});
